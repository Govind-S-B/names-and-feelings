import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { root, digest } from './identity-pilot.mjs';
const manifest=JSON.parse(await readFile(`${root}/manifest.json`,'utf8'));
const catalogue=JSON.parse(await readFile(`${root}/catalogue.json`,'utf8'));
const predictions=JSON.parse(await readFile(`${root}/predictions.json`,'utf8'));
const review=JSON.parse(await readFile(`${root}/blind-review.json`,'utf8'));
const rawReviewDigest=digest(review);
const correction=JSON.parse(await readFile(`${root}/review-correction.json`,'utf8'));
for(const x of correction.palette_corrections)review.reviews.find(r=>r.name===x.name).palette=x.palette;
review.reviews.find(r=>r.name==='Zumban').type=correction.zumban_type.corrected;
review.repeats.find(r=>r.name==='Larasen').choices=correction.larasen_repeat.choices;
const unique=xs=>[...new Set(xs)];
const valid=(xs,allowed)=>Array.isArray(xs)&&xs.every(x=>allowed.includes(x))&&unique(xs).length===xs.length;
const overlap=(a,b)=>a.length&&b.length?a.filter(x=>b.includes(x)).length/(a.length*b.length):null;
assert.equal(overlap(['R','S'],['S']),.5);assert.equal(overlap(['R','S','G','M'],['S']),.25);
assert.equal(unique(predictions.map(p=>p.id)).length,24);
assert.equal(unique(review.reviews.map(p=>p.name)).length,24);
const decoded=manifest.names.map(n=>{
  const p=predictions.find(p=>p.id===n.id),r=review.reviews.find(r=>r.name===n.name);
  assert.ok(p&&r,`Missing ${n.name}`);
  for(const [key,allowed] of [['type',['R','G','S','M']],['structure',['L','D']],['hue',['O','B']]])assert.ok(valid(p[key],allowed)&&p[key].length,`Invalid prediction ${n.name}/${key}`);
  const decode=factor=>{
    assert.ok(valid(r[factor],['A','B','C','D']),`Invalid review ${n.name}/${factor}`);
    const t=catalogue.trials.find(t=>t.id===factor+'-'+n.id);
    return r[factor].map(letter=>t.options.find(o=>o.letter===letter).code);
  };
  const type=decode('type'),palette=decode('palette'),structure=unique(palette.map(x=>x[0])),hue=unique(palette.map(x=>x[1]));
  return {id:n.id,name:n.name,predicted:p,reviewed:{type,structure,hue,palette,confidence:r.confidence,reason:r.reason},agreement:{type:overlap(p.type,type),structure:overlap(p.structure,structure),hue:overlap(p.hue,hue)}};
});
const factors=Object.fromEntries(['type','structure','hue'].map(f=>{
  const values=decoded.map(n=>n.agreement[f]).filter(x=>x!==null),single=decoded.filter(n=>n.predicted[f].length===1&&n.reviewed[f].length===1);
  const counts={};for(const n of decoded)for(const code of n.reviewed[f])counts[code]=(counts[code]||0)+1/n.reviewed[f].length;
  const predictedCounts={};for(const n of decoded)for(const code of n.predicted[f])predictedCounts[code]=(predictedCounts[code]||0)+1/n.predicted[f].length;
  const shuffledBaseline=Object.keys(counts).reduce((s,k)=>s+(counts[k]/24)*(predictedCounts[k]||0)/24,0);
  return [f,{reviewed:values.length,noFit:24-values.length,predictionTies:decoded.filter(n=>n.predicted[f].length>1).length,reviewTies:decoded.filter(n=>n.reviewed[f].length>1).length,
    fractionalAgreement:values.reduce((a,b)=>a+b,0)/Math.max(1,values.length),uniformBaseline:f==='type'?.25:.5,popularityBaseline:Math.max(...Object.values(counts))/24,shuffledBaseline,
    bothDecisive:single.length,decisiveAgreement:single.filter(n=>n.predicted[f][0]===n.reviewed[f][0]).length,reviewedChoiceCounts:counts}];
}));
const repeated=review.repeats.map(r=>{
  const n=manifest.names.find(n=>n.name===r.name);assert.ok(n);
  const trial=catalogue.trials.find(t=>t.id===r.factor+'-'+n.id+'-repeat');assert.ok(trial);
  assert.ok(valid(r.choices,['A','B','C','D']));
  const codes=r.choices.map(l=>trial.options.find(o=>o.letter===l).code).sort();
  const initial=decoded.find(x=>x.id===n.id).reviewed[r.factor==='type'?'type':'palette'].slice().sort();
  return {name:n.name,factor:r.factor,initial,repeated:codes,exactSame:JSON.stringify(initial)===JSON.stringify(codes)};
});
assert.equal(repeated.length,4);
const result={at:new Date().toISOString(),manifest:manifest.sha256,catalogue:catalogue.sha256,predictions:digest(predictions),rawBlindReview:rawReviewDigest,correction:digest(correction),blindReview:digest(review),
  interpretation:'Agreement between a text proposer and one blind image reviewer from the same model family. Not human validation, not a trained matcher, and not a holdout accuracy claim. Repeats diagnose inconsistency but cannot separate memory from position effects.',factors,repeated,decoded};
await writeFile(`${root}/results.json`,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({factors,repeated},null,2));

const pairManifest=JSON.parse(await readFile(`${root}/pair-manifest.json`,'utf8'));
const pairReview=JSON.parse(await readFile(`${root}/whole-card-review.json`,'utf8'));
const {sha256:pairHash,...pairData}=pairManifest;assert.equal(digest(pairData),pairHash);
const count=xs=>xs.reduce((out,x)=>(out[x]=(out[x]||0)+1,out),{});
const judge=(items,judgments,field)=>items.map(item=>{
  const r=judgments.find(r=>r.id===item.id);assert.ok(r&&['A','B','equal','neither'].includes(r.choice));
  return {...r,...(item.scope?{scope:item.scope,identical:item.identical}:{}),outcome:r.choice==='equal'||r.choice==='neither'?r.choice:r.choice===item[field]?'proposal':'other'};
});
assert.equal(unique(pairReview.swaps.map(x=>x.id)).length,12);assert.equal(unique(pairReview.comparisons.map(x=>x.id)).length,24);
const swaps=judge(pairManifest.swaps,pairReview.swaps,'intendedSide'),comparisons=judge(pairManifest.comparisons,pairReview.comparisons,'proposalSide');
const whole={at:new Date().toISOString(),manifest:manifest.sha256,pairManifest:pairHash,review:digest(pairReview),
  interpretation:'Blind model preference for controlled treatments versus the current app on this development sample. Not a trained selector, human study, or generalization estimate.',
  controls:swaps.filter(x=>x.identical),distinctSwaps:count(swaps.filter(x=>!x.identical).map(x=>x.outcome)),withinSwaps:count(swaps.filter(x=>!x.identical&&x.scope==='within').map(x=>x.outcome)),acrossSwaps:count(swaps.filter(x=>!x.identical&&x.scope==='across').map(x=>x.outcome)),
  baselineComparison:count(comparisons.map(x=>x.outcome)),swaps,comparisons};
await writeFile(`${root}/whole-card-results.json`,JSON.stringify(whole,null,2)+'\n');
console.log(JSON.stringify({distinctSwaps:whole.distinctSwaps,baselineComparison:whole.baselineComparison,identicalControls:whole.controls.map(x=>x.choice)},null,2));
