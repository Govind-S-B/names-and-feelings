import { FEELINGS, mixToSettings, validateMix, type Impression, type FeelingMix } from './feelings';
import { DIALS, DIAL_LABELS, MOODS, MOOD_NAMES, moodWeights, strongestMoods, resolveProfile, type MoodMix, type Settings } from './profile';
import { pronunciation } from './pronunciation';
import { DEFAULT_LOOKUP, type LookupOptions } from '../lookup/engine';
import type { SpellingFit } from './name-search';

export interface SearchConfig {
  settings: Settings;
  count: number;
  page: number;
  checked: boolean;
  filtered: boolean;
  refresh: boolean;
  lookup: LookupOptions;
}
export interface Preferences { autoLoad: boolean; randomOnStart: boolean; }
export interface Preset { id: string; name: string; config: SearchConfig; }
export function configurationChips(config: SearchConfig) {
  const s=config.settings, cap=(value:string)=>value[0].toUpperCase()+value.slice(1);
  const chips: {label:string; section:'moods'|'letters'|'shape'|'sound'}[] =
    strongestMoods(mixForSettings(s)).map(([m])=>({label:cap(m),section:'moods'}));
  chips.push({label:`${s.length} letters`,section:'letters'});
  for(const d of DIALS) if(s[d]!==undefined) chips.push({label:`${DIAL_LABELS[d]} ${s[d]}`,section:'sound'});
  if(s.syllables) chips.push({label:`${s.syllables} vowel groups`,section:'shape'});
  if(s.opening && s.opening!=='any') chips.push({label:`${cap(s.opening)} opening`,section:'shape'});
  if(s.ending && s.ending!=='either') chips.push({label:`${cap(s.ending)} ending`,section:'shape'});
  return chips;
}
export function searchFromFit(fit: SpellingFit, base: SearchConfig): SearchConfig {
  return readConfig({ ...base, page: 1, refresh: false,
    settings: { ...fit.structure, ...fit.dials, mood: fit.mood, seed: base.settings.seed } });
}
export const LOOKUP_FIELDS = [
  ['rdapConcurrency','Registry connections',1,6], ['rdapRate','Registry attempts / sec',1,160],
  ['dnsConcurrency','DNS slots / provider',1,24], ['dnsRate','DNS queries / sec',1,160],
  ['dnsTimeout','DNS timeout (ms)',100,30000], ['rdapTimeout','Registry timeout (ms)',100,30000],
  ['hedgeDelay','Idle registry fallback (ms)',0,30000],
] as const;
const settingsKeys = ['moodMix','feelingTarget','mood','blend','energy','weight','novelty','length','seed','syllables','ending','opening'];
function object(value: unknown): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Use a JSON object.');
  return value as Record<string, any>;
}
function keys(value: object, allowed: readonly string[]) {
  const extra = Object.keys(value).filter(k=>!allowed.includes(k));
  if (extra.length) throw new Error(`Unknown option: ${extra.join(', ')}`);
}
function integer(value: unknown, min: number, max: number, label: string) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max)
    throw new Error(`${label}: choose ${min}–${max}.`);
}
export function validateSettings(value: unknown): asserts value is Settings {
  const s=object(value); keys(s,settingsKeys); resolveProfile(s);
  integer(s.length,3,14,'Letters');
  if (!((typeof s.seed==='number' && Number.isSafeInteger(s.seed)) ||
    (typeof s.seed==='string' && s.seed.length<=2000 && /^-?\d+$/.test(s.seed)))) throw new Error('Seed must be an integer.');
  if (s.syllables!==undefined && s.syllables!==null) integer(s.syllables,1,5,'Vowel groups');
  if (s.opening!==undefined && !['any','vowel','consonant','cluster'].includes(s.opening)) throw new Error('Choose a supported opening.');
  if (s.feelingTarget!==undefined) validateMix(s.feelingTarget);
}
export function readConfig(value: unknown = {}): SearchConfig {
  const v=object(value); keys(v,['settings','count','page','checked','filtered','refresh','lookup']);
  const supplied=object(v.settings ?? {});
  const inferred=supplied.feelingTarget ? mixToSettings(supplied.feelingTarget) : {};
  const settings: Settings = {...(supplied.moodMix === undefined ? {mood:'calm'} : {}),length:7,seed:42,...inferred,...supplied};
  validateSettings(settings);
  const config={settings,count:24,page:1,checked:true,filtered:true,refresh:false,...v,
    lookup:{...DEFAULT_LOOKUP,...object(v.lookup ?? {})}} as SearchConfig;
  config.settings=settings;
  integer(config.count,1,100,'Batch size'); integer(config.page,1,100000,'Start page');
  for (const field of ['checked','filtered','refresh'] as const) if(typeof config[field]!=='boolean') throw new Error(`${field} must be true or false.`);
  keys(config.lookup,['dns',...LOOKUP_FIELDS.map(([k])=>k)]);
  if(typeof config.lookup.dns!=='boolean') throw new Error('dns must be true or false.');
  for(const [key,label,min,max] of LOOKUP_FIELDS) integer(config.lookup[key],min,max,label);
  return structuredClone(config);
}
export function validConfig(value: unknown): value is SearchConfig {
  try {
    const v=object(value);readConfig(v);
    return ['settings','count','page','checked','filtered','refresh','lookup'].every(k=>Object.hasOwn(v,k)) &&
      ['dns',...LOOKUP_FIELDS.map(([key])=>key)].every(k=>Object.hasOwn(v.lookup,k));
  }catch{return false;}
}
/** Picker state: preserve preset identities; legacy targets remain editable. */
export function mixForSettings(settings: Settings): MoodMix {
  resolveProfile(settings);
  if (settings.moodMix !== undefined) return {...settings.moodMix};
  if (settings.feelingTarget) return {...settings.feelingTarget};
  const mood = (settings.mood ?? 'calm') as keyof typeof MOODS;
  if (!settings.blend) return {[mood]:1};
  const [other, fraction] = settings.blend.split(':');
  return other === mood ? {[mood]:1} : {[mood]:1-Number(fraction),[other]:Number(fraction)};
}
/** Editorial projection only: the generator never substitutes a feeling for a preset. */
export function visualMixForSettings(settings: Settings): FeelingMix {
  if(settings.feelingTarget) return {...settings.feelingTarget};
  resolveProfile(settings);
  const visualMood=(mood:string)=>{
    if(FEELINGS.includes(mood as any)) return mood;
    const p=MOODS[mood as keyof typeof MOODS];
    const distance=(key:typeof FEELINGS[number])=>
      (['energy','weight','novelty'] as const).reduce((n,d)=>n+(MOODS[key][d]-p[d])**2,0);
    return FEELINGS.reduce((a,b)=>distance(a)<=distance(b)?a:b);
  };
  const mix: FeelingMix = {};
  for (const [mood, share] of moodWeights(mixForSettings(settings))) {
    const direction = visualMood(mood) as typeof FEELINGS[number];
    mix[direction] = Math.min(1, (mix[direction] ?? 0) + share);
  }
  return mix;
}

export function freshConfig(previous?: SearchConfig): SearchConfig {
  const random=crypto.getRandomValues(new Uint32Array(4));
  const prior=previous ? mixForSettings(previous.settings) : {};
  const pool=MOOD_NAMES.filter(f=>!Object.hasOwn(prior,f));
  const first=(pool.length?pool:MOOD_NAMES)[random[0]%(pool.length||MOOD_NAMES.length)];
  const second=MOOD_NAMES.filter(f=>f!==first)[random[1]%(MOOD_NAMES.length-1)];
  const moods:MoodMix={[first]:.8,...(random[2]%2?{[second]:.4}:{})};
  return readConfig({...previous,page:1,refresh:false,settings:{moodMix:moods,length:6+random[2]%3,seed:random[3]}});
}
export function similarConfig(p: Impression, seed: number|string=42): SearchConfig {
  const structure=pronunciation(p.phones,p.source).structure;
  return readConfig({settings:{...mixToSettings(p.feelings),length:Math.max(3,Math.min(14,p.word.replace(/[^a-z]/gi,'').length)),
    seed,opening:structure.opening,ending:structure.ending,
    ...(structure.syllables<=5?{syllables:structure.syllables}:{})}});
}
export function configTitle(config: SearchConfig) {
  const moods=strongestMoods(mixForSettings(config.settings));
  return moods.slice(0,3).map(([m])=>m[0].toUpperCase()+m.slice(1)).join(' + ')+(moods.length>3 ? ` + ${moods.length-3} more` : '');
}
