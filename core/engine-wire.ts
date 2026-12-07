// Internal tagged values shared with engine/src/value.rs. No generator rules live here.
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
export function encodeCommand(value: unknown): Uint8Array {
  let bytes = new Uint8Array(256),
    offset = 0;
  const reserve = (n: number) => {
    if (offset + n > bytes.length) {
      const grown = new Uint8Array(Math.max(bytes.length * 2, offset + n));
      grown.set(bytes);
      bytes = grown;
    }
  };
  const byte = (n: number) => {
    reserve(1);
    bytes[offset++] = n;
  };
  const length = (n: number) => {
    if (n > 65535) throw Error("Engine value is too long");
    reserve(2);
    new DataView(bytes.buffer).setUint16(offset, n, true);
    offset += 2;
  };
  const write = (v: unknown, depth: number) => {
    if (depth > 32) throw Error("Engine command is nested too deeply");
    if (v === null || v === undefined) byte(0);
    else if (typeof v === "boolean") byte(v ? 2 : 1);
    else if (typeof v === "number") {
      if (!Number.isFinite(v)) {
        byte(0);
        return;
      }
      byte(3);
      reserve(8);
      new DataView(bytes.buffer).setFloat64(offset, v, true);
      offset += 8;
    } else if (typeof v === "string") {
      const text = encoder.encode(v);
      byte(4);
      length(text.length);
      reserve(text.length);
      bytes.set(text, offset);
      offset += text.length;
    } else if (Array.isArray(v)) {
      byte(5);
      length(v.length);
      for (const item of v) write(item, depth + 1);
    } else if (typeof v === "object") {
      const entries = Object.entries(v).filter(
        ([, value]) => value !== undefined,
      );
      byte(6);
      length(entries.length);
      for (const [key, value] of entries) {
        write(key, depth + 1);
        write(value, depth + 1);
      }
    } else throw Error("Unsupported engine value");
  };
  write(value, 0);
  return bytes.subarray(0, offset);
}
export function decodeReply(bytes: Uint8Array): any {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  const take = (n: number) => {
    if (offset + n > bytes.length) throw Error("Truncated engine reply");
    const i = offset;
    offset += n;
    return i;
  };
  const read = (depth: number): any => {
    if (depth > 32) throw Error("Engine reply is nested too deeply");
    const tag = view.getUint8(take(1));
    if (tag === 0) return null;
    if (tag === 1 || tag === 2) return tag === 2;
    if (tag === 3) return view.getFloat64(take(8), true);
    if (tag === 4) {
      const n = view.getUint16(take(2), true),
        i = take(n);
      return decoder.decode(bytes.subarray(i, i + n));
    }
    if (tag === 5 || tag === 6) {
      const n = view.getUint16(take(2), true);
      if (n > bytes.length - offset)
        throw Error("Invalid engine collection length");
      if (tag === 5) return Array.from({ length: n }, () => read(depth + 1));
      const result: Record<string, unknown> = {};
      for (let i = 0; i < n; i++) {
        const key = read(depth + 1);
        if (typeof key !== "string") throw Error("Invalid engine field name");
        Object.defineProperty(result, key, {
          value: read(depth + 1),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
      return result;
    }
    throw Error("Unknown engine value");
  };
  const value = read(0);
  if (offset !== bytes.length) throw Error("Trailing engine reply bytes");
  return value;
}
