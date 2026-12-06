import type { Unit } from "./grammar";
export type WeightedUnit = Unit & {
  weight: number;
};
export class Shape {
  private memo = new Map<number, [number, number]>();
  count: number;
  mass: number;
  constructor(
    public slots: WeightedUnit[][],
    public length: number,
    public syllables: number,
    public prior: number,
  ) {
    [this.count, this.mass] = this.partition(0, length, syllables);
  }
  /** Count and weight of completions from a slot with letters and syllables left. */
  partition(depth: number, left: number, syllables: number): [number, number] {
    if (depth === this.slots.length)
      return left === 0 && syllables === 0 ? [1, 1] : [0, 0];
    if (left <= 0 || syllables < 0) return [0, 0];
    const key = (depth * 16 + left) * 8 + syllables;
    const saved = this.memo.get(key);
    if (saved) return saved;
    let count = 0,
      mass = 0;
    for (const token of this.slots[depth]) {
      const [n, w] = this.partition(
        depth + 1,
        left - token.text.length,
        syllables - token.syllables,
      );
      count += n;
      mass += token.weight * w;
    }
    const result: [number, number] = [count, mass];
    this.memo.set(key, result);
    return result;
  }
}
