import { readReference, pronunciation, validatePhones } from "./pronunciation";

// A deliberately labelled fallback, not a grapheme-to-phoneme model.
export function assumedReading(word: string) {
  if (!/^[a-z]{1,40}$/i.test(word))
    throw new Error("Please supply the intended pronunciation for this name.");
  let text = word.toLowerCase(),
    phones: string[] = [];
  const digraph: Record<string, string[]> = {
    sh: ["SH"],
    ch: ["CH"],
    th: ["TH"],
    ph: ["F"],
    ng: ["NG"],
    ck: ["K"],
    qu: ["K", "W"],
    ee: ["IY"],
    oo: ["UW"],
    ai: ["EY"],
    ay: ["EY"],
    ea: ["IY"],
    oa: ["OW"],
    ow: ["OW"],
    ou: ["AW"],
    oi: ["OY"],
    oy: ["OY"],
    au: ["AO"],
    aw: ["AO"],
    er: ["ER"],
  };
  const single: Record<string, string[]> = {
    a: ["AE"],
    e: ["EH"],
    i: ["IH"],
    o: ["OW"],
    u: ["AH"],
    b: ["B"],
    d: ["D"],
    f: ["F"],
    g: ["G"],
    h: ["HH"],
    j: ["JH"],
    k: ["K"],
    l: ["L"],
    m: ["M"],
    n: ["N"],
    p: ["P"],
    r: ["R"],
    s: ["S"],
    t: ["T"],
    v: ["V"],
    w: ["W"],
    x: ["K", "S"],
    z: ["Z"],
    q: ["K"],
  };
  while (text) {
    const pair = digraph[text.slice(0, 2)];
    if (pair) {
      phones.push(...pair);
      text = text.slice(2);
      continue;
    }
    const c = text[0];
    if (
      c === "e" &&
      text.length === 1 &&
      phones.some((p) => /^(AE|EH|IH|OW|AH|IY|UW|EY|AW|OY|AO|ER)$/.test(p))
    ) {
      text = "";
      continue;
    }
    phones.push(
      ...(c === "c"
        ? [/[eiy]/.test(text[1] ?? "") ? "S" : "K"]
        : c === "y"
          ? [text.length === 1 ? "IY" : "Y"]
          : c === "i" && text.length === 1
            ? ["IY"]
            : single[c]),
    );
    text = text.slice(1);
  }
  return pronunciation(
    validatePhones(phones),
    "English spelling assumption — confirm pronunciation",
  );
}
export async function readWord(
  word: string,
  reading?: string,
  phones?: string,
) {
  if (reading !== undefined || phones !== undefined)
    return readReference(word, reading, phones);
  try {
    const result = await readReference(word);
    return result.source.includes("spelling assumption")
      ? assumedReading(word)
      : result;
  } catch (error) {
    const result = assumedReading(word);
    result.notes.push((error as Error).message);
    return result;
  }
}
