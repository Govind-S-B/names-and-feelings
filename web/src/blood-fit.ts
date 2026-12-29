import type { Fit, Parsed } from "../../core/inverter";
import { rareLetters, runs, UNITS, type Position } from "../../core/grammar";
import { MOODS, DIALS, sum } from "../../core/generator-meta";
import type { WasmEngine } from "../../core/wasm-engine";

type Character = {
  sharp: number;
  flow: number;
  bright: number;
  bounce: number;
  focus?: number;
  tags: Record<string, number>;
  accent: Record<string, number>;
  endings: Record<string, number>;
};
type Model = {
  sound: Record<string, number[]>;
  character: Record<string, Character>;
  beta: number;
  dialGain: number;
  base: Record<Position, Record<string, number>>;
};
// These views only live during a synchronous fit. The beam search can
// reuse the same 320 KiB between fits. W matches rank.log_weights.
const W = 64;
export function gridSolver(
  instance: WebAssembly.Instance,
  start: number,
  engine: WasmEngine,
) {
  const memory = instance.exports.memory as WebAssembly.Memory;
  const run = instance.exports.partition as (...args: number[]) => number;
  const program = new Uint32Array(memory.buffer, start, 16384);
  const params = new Float64Array(memory.buffer, start + 65536, 6147);
  const grid = new Float64Array(
    memory.buffer,
    start + 65536 + 6147 * 8,
    15 * W,
  );
  const logs = instance.exports.log_weights as typeof run;
  const weights = new Float64Array(memory.buffer, start + 131072, 256 * W);
  const masses = new Float64Array(memory.buffer, start + 262144, 128 * W);
  // Reuse static token data only. No user names or query results are cached.
  const names = Object.keys(MOODS) as (keyof typeof MOODS)[];
  const recipeWeights = new Map<number, Float64Array>();
  const positions = Object.keys(UNITS) as Position[];
  const tokens = positions.flatMap((position) =>
    UNITS[position].map((t) => ({ ...t, position })),
  );
  const slots = new Map(
    positions.map((pos) => [
      pos,
      tokens.flatMap((t, id) => (t.position === pos ? [id] : [])),
    ]),
  );
  let model: Model | undefined;
  return (parsed: Parsed, mood?: string): Fit[] | undefined => {
    if (mood !== undefined && !Object.hasOwn(MOODS, mood)) return;
    const constants = (model ??= engine.call<Model>({ op: "fit-model" }));
    const { sound, character: characters } = constants;
    // Parsing fixes the slot sequence. Only onset slots need a structural
    // filter, since consonants and clusters share the same vocabulary.
    const shape = runs(parsed.reading).map(({ position }) => {
      const ids = slots.get(position)!;
      if (position !== "o") return ids;
      return ids.filter(
        (id) =>
          (tokens[id].sounds.length === 1) ===
          (parsed.structure.opening === "consonant"),
      );
    });
    if (!shape.length || tokens.length > 256) return;
    const chosen = shape.map((slot, d) =>
      slot.find((t) => tokens[t].text === parsed.parts[d])!,
    );
    if (chosen.some((id) => id === undefined)) return;
    // Build the exact nonzero suffix recurrence once, in the engine's token order.
    const code: number[] = [],
      memo = new Map<number, number>(),
      active = new Set<number>();
    let nodes = 0;
    function visit(depth: number, left: number, syllables: number): number {
      if (left < 0 || syllables < 0) return -1;
      if (depth === shape.length) return left === 0 && syllables === 0 ? 0 : -1;
      const key = (depth * 16 + left) * 8 + syllables;
      if (memo.has(key)) return memo.get(key)!;
      const links: number[] = [];
      for (const id of shape[depth]) {
        const t = tokens[id],
          child = visit(
            depth + 1,
            left - t.text.length,
            syllables - t.syllables,
          );
        if (child >= 0) {
          links.push(id, child);
          active.add(id);
        }
      }
      const id = links.length ? ++nodes : -1;
      if (links.length) code.push(links.length / 2, ...links);
      memo.set(key, id);
      return id;
    }
    if (
      visit(0, parsed.structure.length, parsed.structure.syllables) < 1 ||
      nodes >= 128 ||
      code.length > program.length
    )
      return;
    program.set(code);

    const features = [...active].map((id) => {
      const t = tokens[id],
        rare = rareLetters(t.text) > 0;
      const means = Array.from(
        { length: 7 },
        (_, d) =>
          t.sounds.reduce((v, s) => v + sound[s][d], 0) / t.sounds.length,
      );
      function offsets(c: Character) {
        const add = t.tags.map((tag) => c.tags[tag] ?? 0);
        if (!t.vowel && t.sounds.length > 1) add.push(c.tags.cluster ?? 0);
        if (rare) add.push(c.tags.rareLetter ?? 0);
        if (/^(th|ph|w)$/.test(t.text)) add.push(c.tags.soft ?? -0.8);
        for (const s of new Set(t.sounds)) add.push(c.accent[s] ?? 0);
        add.push(c.accent["=" + t.text] ?? 0);
        if (t.position === "c" || t.position === "f")
          add.push(c.endings[t.text] ?? 0);
        return add;
      }
      return {
        id,
        rare,
        means,
        offsets,
        base: constants.base[t.position][t.text] ?? -1,
      };
    });
    if (!mood) {
      // Evaluate the entire unmodified mood set on one graph. Zero dial
      // offsets make every token's contribution independent of the name.
      const width = names.length;
      if (width > W) return;
      for (const f of features) {
        let fixed = recipeWeights.get(f.id);
        if (!fixed) {
          fixed = Float64Array.from(names, (name) => {
            const c = characters[name],
              r = MOODS[name];
            const target = [
              r.energy,
              r.weight,
              r.novelty,
              c.sharp,
              c.flow,
              c.bright,
              c.bounce,
            ].map((x) => (x - 5) / 5);
            const fit = target.reduce((s, v, i) => s + v * f.means[i], 0);
            const style = f.offsets(c).reduce((s, x) => s + x, 0);
            return Math.exp(
              (1 - 0.5 * Math.max(0, target[2])) * f.base +
                (c.focus ?? 1) * (constants.beta * fit + style),
            );
          });
          recipeWeights.set(f.id, fixed);
        }
        weights.set(fixed, f.id * width);
      }
      const root = run(
        program.byteOffset,
        code.length,
        weights.byteOffset,
        weights.length,
        masses.byteOffset,
        masses.length,
        width,
      );
      if (root !== nodes * width) return;
      let best = -Infinity;
      for (let i = 0; i < width; i++) {
        let value = -Math.log(masses[root + i]);
        for (const id of chosen) value += Math.log(weights[id * width + i]);
        if (value > best) {
          best = value;
          mood = names[i];
        }
      }
      if (!mood) return;
    }
    const c = characters[mood],
      recipe = MOODS[mood as keyof typeof MOODS];
    params.set([constants.beta, c.focus ?? 1, constants.dialGain]);
    for (const [index, f] of features.entries()) {
      const add = f.offsets(c);
      if (add.length > 13) return;
      params.set(
        [f.id, add.length, f.base, Number(f.rare), ...f.means, ...add],
        3 + 24 * index,
      );
    }
    const fits: Fit[] = [];
    for (let start = 0; start < 1331; start += W) {
      const count = Math.min(1331 - start, W);
      for (let i = 0; i < count; i++) {
        const index = start + i,
          energy = Math.floor(index / 121),
          weight = Math.floor(index / 11) % 11,
          novelty = index % 11;
        const dials = { energy, weight, novelty };
        const x = (energy - recipe.energy) / 5,
          y = (weight - recipe.weight) / 5,
          z = (novelty - recipe.novelty) / 5;
        const shift = [x, y, z, 0.8 * x, -0.6 * x, -0.6 * y, 0];
        const target = [
          energy,
          weight,
          novelty,
          c.sharp,
          c.flow,
          c.bright,
          c.bounce,
        ].map((v) => (v - 5) / 5);
        for (let d = 0; d < 7; d++) {
          grid[d * W + i] = target[d];
          grid[(d + 7) * W + i] = shift[d];
        }
        grid[14 * W + i] = 1 - 0.5 * Math.max(0, target[2]);
        fits.push([
          0.5 * sum(DIALS.map((d) => ((dials[d] - recipe[d]) / 5) ** 2)),
          dials,
          mood,
        ]);
      }
      if (
        logs(
          params.byteOffset,
          params.length,
          grid.byteOffset,
          grid.length,
          weights.byteOffset,
          weights.length,
          features.length,
        )
      )
        return;
      for (const id of active) {
        const off = id * W;
        for (let i = off; i < off + count; i++)
          weights[i] = Math.exp(weights[i]);
      }
      const root = run(
        program.byteOffset,
        code.length,
        weights.byteOffset,
        weights.length,
        masses.byteOffset,
        masses.length,
        W,
      );
      if (root !== nodes * W) return;
      for (let i = 0; i < count; i++) {
        let score = -Math.log(masses[root + i]);
        for (const id of chosen) score += Math.log(weights[id * W + i]);
        fits[start + i][0] = score - fits[start + i][0];
      }
    }
    return fits.sort((a, b) => b[0] - a[0]);
  };
}
