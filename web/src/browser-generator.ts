// Browser implementation. The reference TypeScript generator is excluded from web builds.
import { runtime } from "./runtime";
import type { Settings } from "../../core/profile";
import { Shape } from "../../core/generator-shape";
export { Shape } from "../../core/generator-shape";
export * from "../../core/generator-meta";
export { ENGINE_ID, ENGINE_VERSION } from "../../engine/version";
export const CHUNK = 256,
  EXPECT_FREE = 1.5,
  MIN_KEEP = 2,
  MAX_KEEP = 16,
  SPACING = 12;
export class MoodSpace {
  private search;
  readonly capacity;
  readonly profile;
  readonly length;
  constructor(readonly settings: Settings = {}) {
    this.search = runtime().create(settings);
    this.capacity = this.search.capacity;
    this.profile = this.search.profile;
    this.length = this.search.length;
  }
  judge(word: string) {
    return this.search.judge(word);
  }
  logProbability(parts: string[]) {
    return this.search.probability(parts);
  }
  get shapes() {
    const data = this.search.shapes();
    return data.shapes.map(
      (s) =>
        new Shape(
          s.slots.map((slot) => slot.map((i) => data.tokens[i])),
          this.length,
          s.syllables,
          s.prior,
        ),
    );
  }
  *names(): Generator<string> {
    while (true) {
      const next = this.search.next(32);
      yield* next.names;
      if (next.done) return;
    }
  }
  dispose() {
    this.search.dispose();
  }
}
export const spellingBits = (word: string) => runtime().spellingBits(word);
export function generate(
  settings: Settings = {},
  count = 200,
  page = 1,
): string[] {
  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(page * count)
  )
    throw Error("count and page must be at least 1");
  const space = new MoodSpace(settings);
  try {
    const start = (page - 1) * count;
    if (start >= space.capacity)
      throw Error(`Page is past the ${space.capacity} possible names`);
    const names: string[] = [];
    let index = 0;
    for (const name of space.names()) {
      if (index >= start) names.push(name);
      if (++index >= page * count) break;
    }
    if (!names.length) throw Error("Page is past the last selected name");
    return names;
  } finally {
    space.dispose();
  }
}
