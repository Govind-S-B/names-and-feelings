import { fitProfiles, parseSpelling, type Parsed } from './inverter';
import { readReference } from './pronunciation';
import { suggest } from './substitutions';

export function fitSpelling(parsed: Parsed) {
  const [, dials, mood] = fitProfiles(parsed)[0];
  return { word: parsed.reading, structure: parsed.structure, dials, mood };
}
export type SpellingFit = ReturnType<typeof fitSpelling>;

// Only an unrepresentable spelling takes the nearby path. Calculation failures
// remain errors so the UI never mistakes a failed worker for an absent fit.
export async function nameSearch(word: string, phones: string[]) {
  let parsed: Parsed;
  try { parsed = parseSpelling(word); }
  catch (error) {
    return { kind: 'nearby' as const, reason: (error as Error).message,
      ...suggest(await readReference(word, undefined, phones.join(' ')), word, 8) };
  }
  return { kind: 'exact' as const, fit: fitSpelling(parsed) };
}
export type NameSearch = Awaited<ReturnType<typeof nameSearch>>;

export async function firstSearchFit(word: string, phones: string[]) {
  const result = await nameSearch(word, phones);
  if(result.kind==='exact') return {fit:result.fit, reference:word};
  const first=result.results[0];
  if(!first) throw new Error('No close spelling fits. Try another name or use Reverse to change the pronunciation.');
  return {fit:fitSpelling(parseSpelling(first.word)),reference:first.word,correctedFrom:word};
}

