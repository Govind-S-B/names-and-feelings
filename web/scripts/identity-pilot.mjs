// Development-only pilot. No new runtime matcher or user-storage mutations.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { MoodSpace, ENGINE_ID } from '../../core/generator.ts';
import { generatedImpression, mixToSettings } from '../../core/feelings.ts';
import { runs, unit, traits } from '../../core/grammar.ts';
import { base, isVowel } from '../../core/pronunciation.ts';
import { LookupEngine } from '../../lookup/engine.ts';
import { NodeStore } from '../../cli/store.ts';

export const root = 'docs/v2/matching-pilot';
export const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
export function distance(a,b) {
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=0;i<a.length;i++) {
    const next=[i+1];
    for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+Number(a[i]!==b[j])));
    row=next;
  }
  return row[b.length];
}
export function describe(name) {
  const p=generatedImpression(name), phones=p.phones.map(base);
  const tokens=runs(name.toLowerCase()).map(({text,position})=>({text,position,...unit(position,text)}));
  const counts={sonorants:0,voicedFricatives:0,voicelessFricatives:0,voicedStops:0,voicelessStops:0,frontMinusBack:0,other:0};
  const groups=[['sonorants',['L','M','N','R','NG','W','Y']],['voicedFricatives',['V','DH','Z','ZH']],['voicelessFricatives',['F','S','SH','TH','HH']],['voicedStops',['B','D','G']],['voicelessStops',['P','T','K']]];
  for(const phone of phones) {
    const g=groups.find(([,xs])=>xs.includes(phone));
    if(g)counts[g[0]]++;
    else if(['IY','EY','IH','EH','AE'].includes(phone))counts.frontMinusBack++;
    else if(['AA','OW','AO','UH','UW'].includes(phone))counts.frontMinusBack--;
    else counts.other++;
  }
  return {name,phones:p.phones,pronunciationSource:p.source,stressKnown:p.phones.some(x=>/[12]$/.test(x)),
    sounds:counts,sequence:tokens.map(t=>({text:t.text,position:t.position,sounds:t.sounds,tags:t.tags})),
    shape:{...traits(tokens),length:name.length,openEnding:isVowel(phones.at(-1)),doubledLetters:[...name.toLowerCase().matchAll(/(.)\1/g)].map(m=>m[0])},
    research:p.research};
}

async function collect() {
  await mkdir(root,{recursive:true});
  const manifestPath=`${root}/manifest.json`;
  try {await access(manifestPath);throw new Error('Manifest already frozen. Reuse it; create a new pilot directory for another sample.');}
  catch(e){if(e.code!=='ENOENT')throw e;}
  const earlier=JSON.parse(await readFile('docs/v2/offline-design-review.json','utf8')).batches.flatMap(b=>b.items);
  const recent=JSON.parse(await readFile('docs/v2/live-verification.json','utf8')).batches.flatMap(b=>b.items);
  const excludedNames=new Set([...earlier,...recent].map(x=>x.name.toLowerCase()));
  for(const row of (await readFile('data/teacher-judgments.tsv','utf8')).split('\n'))excludedNames.add(row.split('\t')[0].toLowerCase());
  const excludedPhones=[...earlier,...recent].map(e=>e.phones.map(base));
  const baselineRoot=resolve(process.env.PILOT_BASELINE||process.cwd());
  const baselineCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:baselineRoot,encoding:'utf8'}).trim();
  const baseline=await import(pathToFileURL(resolve(baselineRoot,'core/identity.ts')).href);
  const store=new NodeStore('/private/tmp/name-matching-pilot.sqlite');
  const engine=new LookupEngine(store,{rdapConcurrency:4,dnsConcurrency:6,rdapRate:12,dnsRate:20},undefined,'node');
  const mixes=[{calm:.8,playful:.35},{grounded:.9,bold:.55},{crisp:.8,airy:.65},{mystic:.9,lyrical:.65}];
  const names=[], attempts=[];
  try {
    for(let b=0;b<mixes.length;b++)for(const length of [6,7,8]) {
      const settings={...mixToSettings(mixes[b]),length,seed:2026112900+b*10+length};
      const space=new MoodSpace(settings);let accepted=0,examined=0;
      for(const name of space.names()) {
        if(++examined>600)throw Error(`No sufficiently distinct sample for ${b}/${length}`);
        if(excludedNames.has(name.toLowerCase()))continue;
        const descriptor=describe(name), phones=descriptor.phones.map(base);
        if([...excludedPhones,...names.map(n=>n.descriptor.phones.map(base))].some(p=>distance(p,phones)<=2))continue;
        const domain=await engine.get(`${name.toLowerCase()}.com`,Date.now());
        attempts.push({name,domain});
        if(domain.status!=='possibly available'||domain.source!=='rdap')continue;
        const p=generatedImpression(name);
        names.push({id:`N${String(names.length+1).padStart(2,'0')}`,name,settings,domain,descriptor,baseline:baseline.identityForBoard(p,[])});
        console.log(`${names.length}/24 ${name} ${domain.status}`);
        if(++accepted===2)break;
      }
      assert.equal(accepted,2);
    }
  } finally {await engine.close();store.close();}
  assert.equal(names.length,24);
  const manifest={version:1,createdAt:new Date().toISOString(),engine:ENGINE_ID,baselineCommit,baselineDesignVersion:names[0].baseline.designVersion,
    filterEnabled:true,exclusion:{exactTeacherAndReviewedNames:excludedNames.size,earlierReviewedPhones:excludedPhones.length,minPhoneEditDistance:3},names,attempts,lookupStats:engine.stats};
  await writeFile(manifestPath,JSON.stringify({...manifest,sha256:digest(manifest)},null,2)+'\n');
  await writeFile(`${root}/word-descriptors.json`,JSON.stringify(names.map(n=>({id:n.id,...n.descriptor})),null,2)+'\n');
  console.log(`Frozen ${manifestPath}`);
}

if(process.argv[2]==='collect')await collect();
if(process.argv[2]==='check') {
  assert.equal(distance(['K','AA','T'],['K','AA','T']),0);
  assert.equal(distance(['K','AA','T'],['AA','T']),1);
  assert.equal(distance([],['K','T']),2);
  const d=describe('Moppura');assert.ok(d.phones.length>0);assert.ok(d.shape.openEnding);assert.ok(d.shape.doubledLetters.includes('pp'));
  console.log('Pilot sampling checks passed.');
}
