import { tone } from './color-tone';
import directions from './mood-directions.json';
import library from './font-library.json';
import metrics from './font-metrics.json';
import { FEELINGS, strongest, validateMix, type Feeling, type FeelingMix, type Impression } from './feelings';
import { base, isVowel } from './pronunciation';
import { PALETTE_LIBRARY, colorCharacter, contrast, type Palette } from './palette';
import type { TypeTraits } from './word-design';

export const CLIMATE_VERSION = 6;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const round = (n: number) => Math.round(n * 1000) / 1000;
export interface Wordmark {
  tracking: number;
  size: number;
  casing: 'natural' | 'upper';
  layout: 'open' | 'band' | 'panel';
  accentShare: number;
}
// Art direction, not listener-study estimates. The brief supplies the climate;
// articulation and letter anatomy control the weather inside it.
const climates: Record<Feeling, {type: number[]; light: number}> = {
  calm: {type:[.15,.25,.7,.2,.25,.8], light:.91},
  airy: {type:[.35,.15,.6,.25,.25,.95], light:.95},
  lyrical: {type:[.3,.3,.85,.35,.85,.65], light:.78},
  playful: {type:[.2,.65,.5,.9,.5,.65], light:.77},
  bold: {type:[.7,.95,.15,.35,.2,.35], light:.32},
  grounded: {type:[.45,.8,.35,.15,.35,.35], light:.58},
  crisp: {type:[.85,.4,.15,.2,.1,.7], light:.88},
  round: {type:[.05,.65,.65,.7,.35,.7], light:.8},
  mystic: {type:[.4,.35,.65,.15,.9,.6], light:.25},
  future: {type:[.85,.55,.15,.45,.4,.8], light:.35},
};
const typeKeys = ['edge','weight','flow','bounce','flourish','openness'] as const;
export function wordWeather(p: Impression) {
  const phones=p.phones.map(base), cons=phones.filter(x=>!isVowel(x)), vowels=phones.filter(isVowel);
  const share=(items:string[],pattern:RegExp)=>items.filter(x=>pattern.test(x)).length/Math.max(1,items.length);
  const stop=(x:string)=>/^(P|B|T|D|K|G|CH|JH)$/.test(x);
  const stops=cons.filter(stop).length/Math.max(1,cons.length), liquids=share(cons,/^(L|R|W|Y)$/), nasals=share(cons,/^(M|N|NG)$/);
  const sustainedOnset=Number(/^(Z|V|L|R|W|Y)$/.test(phones[0]));
  const front=share(vowels,/^(IY|IH|EH|EY|AE)$/), back=share(vowels,/^(OW|UW|UH|AO|AA)$/);
  const hiss=share(cons,/^(S|Z|F|V|SH|ZH|TH)$/), voiced=share(cons,/^(B|D|G|V|Z|JH)$/);
  const letters=p.word.toLowerCase().replace(/[^a-z]/g,'');
  const clusters=phones.slice(1).filter((x,i)=>!isVowel(x)&&!isVowel(phones[i])).length;
  const opening=Number(phones.length>1&&!isVowel(phones[0])&&!isVowel(phones[1])&&(stop(phones[0])||stop(phones[1])));
  const closed=Number(!isVowel(phones.at(-1)!)), finalStop=Number(stop(phones.at(-1)!));
  const angular=(letters.match(/[kvwxyz]/g)?.length??0)/Math.max(1,letters.length);
  const repeated=(cons.length-new Set(cons).size)/Math.max(1,cons.length);
  const doubleStop=Number(/([pbtdkg])\1/.test(letters)), doubleSoft=Number(/([mnlrs])\1/.test(letters));
  const firstVowel=vowels[0], lastVowel=vowels.at(-1)!;
  const vowelFront=(v:string)=>({IY:1,IH:.9,EY:.8,EH:.7,AE:.6,AH:.45,AA:.35,AO:.2,OW:.15,UW:.1,UH:.25,ER:.5,AY:.65,AW:.3,OY:.45}[v]??.5);
  const contour=vowels.reduce((s,v)=>s+vowelFront(v),0)/Math.max(1,vowels.length);
  const lift=.5*contour+.3*vowelFront(lastVowel)+.2*vowelFront(firstVowel);
  const edge=clamp(.65*stops+.55*angular+.3*opening+.15*hiss+.15*finalStop);
  const weight=clamp(.35*back+.45*stops+.25*voiced+.15*closed+.15*opening+.2*doubleStop-.15*liquids);
  const flow=clamp(.7*liquids+.5*nasals+.2*(1-closed)+.25*sustainedOnset-.2*clusters);
  const bounce=clamp(.3*stops+.6*repeated+.4*doubleStop+.3*doubleSoft+.2*Number(/zz/.test(letters))+.15*(1-closed));
  const flourish=clamp(.25*sustainedOnset+.8*liquids+.15*(vowels.length>=3?1:0)+.2*share(vowels,/^(AY|EY|OW)$/)-.2*opening);
  const openness=clamp(.15*sustainedOnset+.25+.5*front+.25*(1-closed)-.15*clusters);
  return {type:{edge,weight,flow,bounce,flourish,openness}, lift,
    warmth:clamp((.5*(1-vowelFront(firstVowel))+.3*(1-vowelFront(lastVowel))+.2*(1-contour)-.1)/.8),
    width:clamp(.4+.35*back+.3*angular+.2*sustainedOnset-.25*clusters),
    opening};
}
export function normalizedBrief(brief:FeelingMix): FeelingMix {
  validateMix(brief);
  const total=FEELINGS.reduce((sum,f)=>sum+(brief[f]??0),0);
  return Object.fromEntries(FEELINGS.filter(f=>(brief[f]??0)>0).map(f=>[f,(brief[f]??0)/total]));
}
function climate(brief:FeelingMix) {
  const mix=normalizedBrief(brief), blend=(get:(f:Feeling)=>number)=>FEELINGS.reduce((s,f)=>s+(mix[f]??0)*get(f),0);
  return { mix, type:Object.fromEntries(typeKeys.map((key,i)=>[key,blend(f=>climates[f].type[i])])) as TypeTraits,
    light:blend(f=>climates[f].light) };
}
interface Direction { fonts:string[]; palettes:string[]; direction:string }
const moodDirections=directions as Record<Feeling,Direction>;
function affinity(id:string, field:'fonts'|'palettes', mix:FeelingMix) {
  return FEELINGS.reduce((s,f)=>s+(moodDirections[f][field].includes(id)?mix[f]??0:0),0);
}
function fontGeometry(id:string, word:string) {
  const m=(metrics as Record<string,{cap:number;glyphs:Record<string,number>}>)[id];
  return {cap:m.cap,width:[...word].reduce((s,c)=>s+(m.glyphs[c]??.7),0)};
}
export function wordmarkFor(p:Impression, fontId:string, brief:FeelingMix):Wordmark {
  const w=wordWeather(p), c=climate(brief);
  const force=(c.mix.bold??0)+(c.mix.future??0);
  const casing=force>.55 && w.type.edge>.68 && p.word.length<=12 ? 'upper':'natural';
  const geometry=fontGeometry(fontId,casing==='upper'?p.word.toUpperCase():p.word);
  const script=library.find(f=>f.id===fontId)!.tags[0]==='Handwritten';
  const tracking=script?0:round(-.025+.065*w.type.openness-.025*w.type.weight);
  const layout:Wordmark['layout']=w.opening || (w.type.weight>.7 && c.light<.6) ? 'panel':
    w.type.bounce>.38 || (c.mix.playful??0)>.45 ? 'band':'open';
  const capHeight=12+5*c.type.weight+2*w.type.weight;
  const availableWidth=layout==='panel'?75:82;
  const size=round(Math.max(1,Math.min(30,capHeight/geometry.cap,availableWidth/(geometry.width+tracking*p.word.length))));
  return {casing,tracking,size,layout,accentShare:round(.15+.2*w.type.bounce+.1*(c.mix.playful??0))};
}
export function climateTreatment(p:Impression, brief:FeelingMix, variant=0, fontOverride?:string) {
  const w=wordWeather(p), c=climate(brief);
  const target=Object.fromEntries(typeKeys.map(k=>[k,clamp(.2*c.type[k]+.8*(.5+1.7*(w.type[k]-.5)))])) as TypeTraits;
  const threshold=Math.min(.2,Math.max(...Object.values(c.mix)));
  const fonts=library.filter(f=>affinity(f.id,'fonts',c.mix)>=threshold || f.id===fontOverride);
  const fontScore=(f:typeof library[number])=> {
    const geometry=fontGeometry(f.id,p.word);
    const width=geometry.width/p.word.length;
    return typeKeys.reduce((s,k)=>s+(target[k]-f.visual[k])**2,0)/6+
      .9*(width-(.43+.3*w.width))**2 + .035*(1-affinity(f.id,'fonts',c.mix));
  };
  const font=fontOverride?library.find(f=>f.id===fontOverride):fonts.reduce((a,b)=>fontScore(b)<fontScore(a)?b:a);
  if(!font)throw new Error('Choose a supported font pairing.');
  // A climate is a range of compatible palettes, ordered by their accent's
  // temperature. Traverse that range with the word's vowel contour instead of
  // letting one average-distance winner swallow the entire pool.
  const pool=PALETTE_LIBRARY.filter(s=>affinity(s.name,'palettes',c.mix)>=threshold)
    .sort((a,b)=>colorCharacter(a.colors[1]).warmth-colorCharacter(b.colors[1]).warmth);
  const total=pool.reduce((sum,s)=>sum+affinity(s.name,'palettes',c.mix),0);
  let cursor=w.warmth*total;
  let source=pool.at(-1)!;
  for(const s of pool) {cursor-=affinity(s.name,'palettes',c.mix);if(cursor<0){source=s;break;}}
  // Palette variation remains an explicit detail-editor action.
  if(variant) source=pool[(pool.indexOf(source)+variant)%pool.length];
  // Keep the curated roles and their pale/deep structure. Word-level tone
  // changes are bounded so a pale canvas cannot become muddy mid-grey.
  const [baseCanvas,accent,support,preferredInk]=source.colors;
  const baseLight=colorCharacter(baseCanvas).lightness;
  const light=Math.max(.14,Math.min(.98,baseLight+.06*(w.lift-.5)-.035*(w.type.weight-.5)));
  const canvas=tone(baseCanvas,light,.94+.16*w.type.bounce);
  const on=(background:string, preferred=preferredInk)=> {
    if(contrast(preferred,background)>=4.5)return preferred;
    const lightBackground=colorCharacter(background).lightness>.65;
    for(const level of (lightBackground?[.25,.18,.1,.04,.97,1]:[.92,.97,1,.18,.1,.04])) {
      const adjusted=tone(preferred,level,.8);
      if(contrast(adjusted,background)>=4.5)return adjusted;
    }
    return contrast('#FFFFFF',background)>=4.5?'#FFFFFF':'#000000';
  };
  const ink=on(canvas);
  const palette:Palette={canvas,ink,accent,support,
    accentText:contrast(accent,canvas)>=4.5?accent:ink,
    onAccent:on(accent),onSupport:on(support),feelings:strongest(c.mix).map(([f])=>f),variant,
    note:`${source.name}: tonal adaptation. ${source.character}`};
  return {fontId:font.id,palette,brief:c.mix,wordmark:wordmarkFor(p,font.id,c.mix)};
}
