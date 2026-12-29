import { encodeCommand, decodeReply } from "./engine-wire";
import {
  moodMixOf,
  resolveProfile,
  type Settings,
  type Profile,
} from "./profile";
import type { Unit } from "./grammar";
export type Rating = {
  name: string;
  score: number;
  mood: number;
  prior: number;
  quality: number;
  taken: number;
};
type Exports = {
  memory: WebAssembly.Memory;
  a: (size: number) => number;
  f: (ptr: number, size: number) => void;
  b: (ptr: number, size: number) => number;
  z: () => number;
};
type Created = {
  id: number;
  capacity: number;
  profile: Profile;
  length: number;
};
type Batch = {
  names: string[];
  done: boolean;
};
export function validateSettings(settings: Settings) {
  moodMixOf(settings);
  resolveProfile(settings);
  const { length = 7, syllables = null, opening = "any", seed = 42 } = settings;
  if (!Number.isInteger(length) || length < 3 || length > 14)
    throw Error("mood length must be from 3 to 14 characters");
  if (
    syllables !== null &&
    (!Number.isInteger(syllables) || syllables < 1 || syllables > 5)
  )
    throw Error("syllables must be from 1 to 5");
  if (!["any", "vowel", "consonant", "cluster"].includes(opening))
    throw Error("opening must be vowel, consonant, cluster, or any");
  if (typeof seed === "number" && !Number.isSafeInteger(seed))
    throw Error("Use a decimal string for a large integer seed");
  try {
    BigInt(seed);
  } catch {
    throw Error("Seed must be an integer");
  }
}
declare const __SPELLING_TABLE__: number;
export class WasmEngine {
  private readonly exports: Exports;
  constructor(instance: WebAssembly.Instance) {
    this.exports = instance.exports as unknown as Exports;
  }
  static async load(source: BufferSource | Response | Promise<Response>) {
    const imports = {
      m: {
        e: Math.exp,
        l: Math.log,
        r: (value: number) => Number(value.toFixed(8)),
      },
    };
    const resolved = await source;
    if (
      resolved instanceof Response &&
      resolved.headers.get("content-type")?.split(";")[0] === "application/wasm"
    )
      return new WasmEngine(
        (await WebAssembly.instantiateStreaming(resolved, imports)).instance,
      );
    // Static hosts with generic MIME types still support byte instantiation.
    const bytes =
      resolved instanceof Response ? await resolved.arrayBuffer() : resolved;
    return new WasmEngine(
      (await WebAssembly.instantiate(bytes, imports)).instance,
    );
  }
  call<T>(command: Record<string, unknown>): T {
    const bytes = encodeCommand(command),
      w = this.exports;
    const ptr = w.a(bytes.length);
    try {
      new Uint8Array(w.memory.buffer, ptr, bytes.length).set(bytes);
      const out = w.b(ptr, bytes.length);
      const result = decodeReply(new Uint8Array(w.memory.buffer, out, w.z()));
      if (result.error) throw Error(result.error);
      return result.value as T;
    } finally {
      w.f(ptr, bytes.length);
    }
  }
  create(settings: Settings = {}) {
    validateSettings(settings);
    return new WasmSearch(
      this,
      this.call<Created>({
        op: "create",
        settings: { ...settings, seed: BigInt(settings.seed ?? 42).toString() },
      }),
    );
  }
  get memoryBytes() {
    return this.exports.memory.buffer.byteLength;
  }
  get sessions() {
    return this.call<{
      sessions: number;
    }>({ op: "stats" }).sessions;
  }
  // The caller must copy the view before a runtime allocation can grow memory.
  spellingTable() {
    if (typeof __SPELLING_TABLE__ === "undefined" || __SPELLING_TABLE__ < 0)
      throw Error("Embedded spelling table unavailable");
    return new Uint8Array(this.exports.memory.buffer, __SPELLING_TABLE__, 28 ** 3);
  }
  spellingBits(word: string) {
    if (typeof __SPELLING_TABLE__ === "undefined" || __SPELLING_TABLE__ < 0)
      return this.call<number>({ op: "bits", word });
    // A fresh view stays valid after memory.grow. 0 and 27 are start/end markers.
    const costs = this.spellingTable();
    let a = 0, b = 0, total = 0;
    for (let i = 0; i <= word.length; i++) {
      const c = i === word.length ? 27 : word.charCodeAt(i) - 96;
      if (i < word.length && (c < 1 || c > 26)) throw Error("Expected lowercase ASCII letters");
      total += costs[(a * 28 + b) * 28 + c];
      a = b;
      b = c;
    }
    return total / 16 / (word.length + 1);
  }
}
export class WasmSearch {
  readonly id: number;
  readonly capacity: number;
  readonly profile: Profile;
  readonly length: number;
  private released = false;
  constructor(
    private engine: WasmEngine,
    created: Created,
  ) {
    this.id = created.id;
    this.capacity = created.capacity;
    this.profile = created.profile;
    this.length = created.length;
  }
  next(count = 24) {
    if (this.released) throw Error("Search has been released");
    return this.engine.call<Batch>({ op: "next", id: this.id, count });
  }
  judge(word: string) {
    const value = this.engine.call<Rating | null>({
      op: "judge",
      id: this.id,
      word,
    });
    if (value && value.score === null) value.score = -Infinity;
    return value ?? undefined;
  }
  probability(parts: string[]) {
    return this.engine.call<number>({ op: "probability", id: this.id, parts });
  }
  shapes() {
    return this.engine.call<{
      tokens: (Unit & {
        weight: number;
      })[];
      shapes: {
        slots: number[][];
        syllables: number;
        count: number;
        mass: number;
        prior: number;
      }[];
    }>({ op: "shapes", id: this.id });
  }
  dispose() {
    if (!this.released) {
      this.engine.call({ op: "drop", id: this.id });
      this.released = true;
    }
  }
}
/** One retained stream per worker, with a small replay window for speculative domain checks. */
export class NameStream {
  private search?: WasmSearch;
  private key = "";
  private settings: Settings = {};
  private values: string[] = [];
  private base = 0;
  private done = false;
  constructor(private engine: WasmEngine) {}
  configure(settings: Settings) {
    // Use the complete normalized settings, including the exact integer seed.
    const sorted = (value: unknown): unknown =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(
            Object.entries(value)
              .filter(([, v]) => v !== undefined)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, v]) => [k, sorted(v)]),
          )
        : value;
    const key = JSON.stringify(sorted(settings));
    if (!this.search || key !== this.key) {
      this.dispose();
      this.settings = { ...settings };
      this.key = key;
      this.search = this.engine.create(settings);
    }
    return this.search;
  }
  read(index: number, end = Infinity): {
    value?: string;
    done: boolean;
    pending?: boolean;
  } {
    if (!Number.isSafeInteger(index) || index < 0)
      throw Error("Invalid search cursor");
    if (!this.search) throw Error("Search is not configured");
    if (index < this.base) {
      const settings = this.settings;
      this.dispose();
      this.configure(settings);
    }
    if (index >= this.base + this.values.length && !this.done) {
      const remaining = end - this.base - this.values.length;
      const next = this.search!.next(Math.max(1, Math.min(32, remaining)));
      this.values.push(...next.names);
      this.done = next.done;
      if (this.values.length > 512) {
        const remove = this.values.length - 512;
        this.values.splice(0, remove);
        this.base += remove;
      }
    }
    const value = this.values[index - this.base];
    return value !== undefined
      ? { value, done: false }
      : this.done
        ? { done: true }
        : { done: false, pending: true };
  }
  dispose() {
    this.search?.dispose();
    this.search = undefined;
    this.key = "";
    this.values = [];
    this.base = 0;
    this.done = false;
  }
}
