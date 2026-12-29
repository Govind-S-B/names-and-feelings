// Control for the Blood experiment. Keep the same memory layout, order of
// floating point operations and tie-breaking as engine/blood/main.blood.
// Views are created after the host reserves the six scratch pages.
export function javascript(memory) {
  const views = new Map();
  function view(Type, offset, length) {
    let a = views.get(offset);
    if (!a || a.constructor !== Type || a.length !== length) {
      a = new Type(memory.buffer, offset, length);
      views.set(offset, a);
    }
    return a;
  }
  function partition(pa, pn, wa, wn, ma, mn, width) {
    const program = view(Uint32Array, pa, pn),
      weights = view(Float64Array, wa, wn),
      masses = view(Float64Array, ma, mn);
    masses.fill(1, 0, width);
    let at = 0,
      out = width;
    while (at < pn) {
      const count = program[at++];
      for (let i = 0; i < width; i++) masses[out + i] = 0;
      for (let j = 0; j < count; j++) {
        const token = program[at++] * width,
          child = program[at++] * width;
        for (let i = 0; i < width; i++)
          masses[out + i] += weights[token + i] * masses[child + i];
      }
      out += width;
    }
    return out - width;
  }
  function log_weights(fa, fn, da, dn, oa, on, count) {
    const features = view(Float64Array, fa, fn),
      dials = view(Float64Array, da, dn),
      output = view(Float64Array, oa, on);
    const beta = features[0],
      focus = features[1],
      gain = features[2];
    for (let t = 0; t < count; t++) {
      const p = 3 + 24 * t,
        off = features[p] * 64,
        extra = features[p + 1],
        base = features[p + 2],
        rare = features[p + 3] > 0;
      for (let i = 0; i < 64; i++) {
        let fit = 0,
          style = 0;
        for (let d = 0; d < 7; d++) {
          const mean = features[p + 4 + d];
          fit += dials[d * 64 + i] * mean;
          style += gain * dials[(7 + d) * 64 + i] * mean;
        }
        if (rare) style += gain * 0.5 * dials[9 * 64 + i];
        for (let j = 0; j < extra; j++) style += features[p + 11 + j];
        output[off + i] =
          dials[14 * 64 + i] * base + focus * (beta * fit + style);
      }
    }
    return 0;
  }
  const masks = new Uint32Array(26);
  function score(ra, rn, wa, wn, ca, cn, oa, on) {
    const reference = view(Uint8Array, ra, rn),
      words = view(Uint8Array, wa, wn),
      costs = view(Uint8Array, ca, cn),
      output = view(Uint32Array, oa, on);
    masks.fill(0);
    for (let i = 0; i < rn; i++) masks[reference[i] - 97] |= 1 << i;
    const high = 1 << (rn - 1);
    for (let r = 0; r < on; r++) {
      const start = r * 16,
        n = words[start];
      let pos = -1,
        neg = 0,
        dist = rn,
        prefix = 0,
        sum = 0;
      for (let j = 0; j < n; j++) {
        const k = words[start + 1 + j] - 97,
          eq = masks[k];
        const xv = eq | neg,
          xh = (((eq & pos) + pos) ^ pos) | eq,
          ph = neg | ~(xh | pos),
          mh = pos & xh;
        if (ph & high) dist++;
        if (mh & high) dist--;
        const shifted = (ph << 1) | 1;
        pos = (mh << 1) | ~(xv | shifted);
        neg = shifted & xv;
        const index = prefix * 28 + k + 1;
        sum += costs[index];
        prefix = index % 784;
      }
      output[r] = (dist << 16) | (sum + costs[prefix * 28 + 27]);
    }
    return 0;
  }
  const row = new Uint32Array(41),
    order = new Uint32Array(48),
    text = new Uint32Array(14);
  function beam(da, dn, ca, cn, ba, bn, length, syllables, n) {
    const data = view(Uint32Array, da, dn),
      costs = view(Uint32Array, ca, cn),
      bank = view(Uint32Array, ba, bn);
    let src = 0,
      count = 1;
    bank[2] = bank[3] = 0;
    for (let i = 0; i <= n; i++) bank[20 + i] = 2 * i;
    let at = 0;
    while (at < dn) {
      const dest = 3072 - src,
        size = data[at],
        flags = at + 1,
        first = flags + 128;
      at = first + size * 24;
      const last = at === dn;
      let used = 0;
      for (let parent = 0; parent < count; parent++) {
        const p = src + parent * 64,
          prefix = bank[p + 2];
        for (let i = 0; i < prefix; i++) text[i] = bank[p + 4 + i];
        for (let t = 0; t < size; t++) {
          const tok = first + t * 24,
            letters = prefix + data[tok],
            syl = bank[p + 3] + data[tok + 1];
          if (
            letters > length ||
            syl > syllables ||
            !data[flags + (length - letters) * 8 + syllables - syl]
          )
            continue;
          for (let i = 0; i <= n; i++) row[i] = bank[p + 20 + i];
          for (let j = 0; j < data[tok + 2]; j++) {
            const base = data[tok + 17 + j] * n;
            let diag = row[0];
            row[0] += 2;
            for (let i = 0; i < n; i++) {
              const above = row[i + 1],
                gap = Math.min(row[i], above) + 2,
                sub = diag + costs[base + i];
              row[i + 1] = Math.min(gap, sub);
              diag = above;
            }
          }
          let low = row[n];
          if (!last) for (let i = 0; i < n; i++) low = Math.min(low, row[i]);
          if (used === 48 && low > bank[order[47]]) continue;
          for (let i = prefix; i < letters; i++)
            text[i] = data[tok + 3 + i - prefix];
          let l = 0,
            h = used;
          while (l < h) {
            const mid = (l + h) >>> 1,
              q = order[mid];
            let before = low < bank[q];
            if (low === bank[q]) {
              before = row[n] < bank[q + 1];
              if (row[n] === bank[q + 1]) {
                const m = bank[q + 2];
                before = letters < m;
                for (let k = 0; k < letters && k < m; k++) {
                  if (text[k] !== bank[q + 4 + k]) {
                    before = text[k] < bank[q + 4 + k];
                    break;
                  }
                }
              }
            }
            if (before) h = mid;
            else l = mid + 1;
          }
          if (l === 48) continue;
          const q = used === 48 ? order[47] : dest + used++ * 64;
          for (let k = used - 1; k > l; k--) order[k] = order[k - 1];
          order[l] = q;
          bank[q] = low;
          bank[q + 1] = row[n];
          bank[q + 2] = letters;
          bank[q + 3] = syl;
          for (let i = 0; i < letters; i++) bank[q + 4 + i] = text[i];
          for (let i = 0; i <= n; i++) bank[q + 20 + i] = row[i];
        }
      }
      count = used;
      src = dest;
    }
    for (let i = 0; i < count; i++) bank[6144 + i] = order[i];
    return count;
  }
  return { score, beam, partition, log_weights };
}
