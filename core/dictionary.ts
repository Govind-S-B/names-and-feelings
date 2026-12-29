/** Front-coded blocks, byte phoneme IDs; only the requested reading is expanded. */
export class Dictionary {
  readonly count: number;
  private phones: string[];
  private blockSize: number;
  private offsets: Uint32Array;
  private data: Uint8Array;
  private readings: Uint8Array;
  private decoder = new TextDecoder();
  constructor(bytes: Uint8Array) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (this.decoder.decode(bytes.subarray(0, 4)) !== "BNE2")
      throw new Error("Invalid dictionary format");
    const size = view.getUint32(4, true);
    const header = JSON.parse(this.decoder.decode(bytes.subarray(8, 8 + size)));
    this.phones = header.phones;
    this.count = header.count;
    this.blockSize = header.blockSize;
    if (
      !Number.isInteger(this.count) ||
      this.count < 1 ||
      this.blockSize !== 32 ||
      !Array.isArray(this.phones)
    )
      throw new Error("Invalid dictionary header");
    const blocks = Math.ceil(this.count / this.blockSize);
    this.offsets = new Uint32Array((blocks + 1) * 2);
    for (let i = 0; i < blocks * 2; i++)
      this.offsets[i + 2] =
        this.offsets[i] + view.getUint16(8 + size + i * 2, true);
    const start = 8 + size + blocks * 4;
    this.data = bytes.subarray(start, start + this.offsets[blocks * 2]);
    this.readings = bytes.subarray(start + this.offsets[blocks * 2]);
    if (this.offsets[blocks * 2 + 1] !== this.readings.length)
      throw new Error("Truncated dictionary");
  }
  // Prefix bytes are below 32. Suffixes are printable ASCII, so the
  // next prefix also terminates the current word.
  private wordEnd(at: number) {
    while (this.data[at] >= 32) at++;
    return at;
  }
  *words(): Generator<string> {
    let previous = "";
    for (let at = 0; at < this.data.length;) {
      const prefix = this.data[at++],
        end = this.wordEnd(at);
      previous =
        previous.slice(0, prefix) +
        this.decoder.decode(this.data.subarray(at, end));
      at = end;
      yield previous;
    }
  }
  // Compare a block head directly, without creating strings during binary search.
  private beforeOrEqual(at: number, word: string) {
    let i = 0;
    while (this.data[at] >= 32) {
      if (i === word.length) return false;
      const diff = this.data[at++] - word.charCodeAt(i++);
      if (diff) return diff < 0;
    }
    return true;
  }
  get(word: string): string[][] | undefined {
    let low = 0,
      high = this.offsets.length / 2 - 2;
    while (low <= high) {
      const mid = (low + high) >>> 1;
      if (this.beforeOrEqual(this.offsets[mid * 2] + 1, word)) low = mid + 1;
      else high = mid - 1;
    }
    if (high < 0) return;
    let at = this.offsets[high * 2],
      common = 0;
    const end = this.offsets[high * 2 + 2];
    for (let row = 0; at < end; row++) {
      const prefix = this.data[at++];
      // Previous word sorted before the query. A shorter shared prefix
      // means this row is past it, a longer one keeps the same mismatch.
      if (prefix < common) return;
      if (prefix === common) {
        while (
          this.data[at] >= 32 &&
          this.data[at] === word.charCodeAt(common)
        ) {
          at++;
          common++;
        }
        if (this.data[at] >= 32) {
          if (common === word.length || this.data[at] > word.charCodeAt(common))
            return;
        } else if (common === word.length) return this.expand(high, row);
      }
      at = this.wordEnd(at);
    }
  }
  private expand(block: number, row: number) {
    const result: string[][] = [],
      phones: string[] = [];
    let at = this.offsets[2 * block + 1];
    const end = this.offsets[2 * block + 3];
    // A header below 32 starts a word. Bit five identifies alternates.
    // Each sequence shares its prefix with the preceding pronunciation.
    let current = -1;
    while (at < end) {
      const header = this.readings[at++];
      if (header < 32) current++;
      if (current > row) break;
      phones.length = header & 31;
      while (this.readings[at] >= 64)
        phones.push(this.phones[this.readings[at++] - 64]);
      if (current === row) result.push(phones.slice());
    }
    return result;
  }
}
