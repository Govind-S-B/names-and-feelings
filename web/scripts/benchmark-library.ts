import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir, platform, arch, cpus } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { LibraryStore } from '../../server/library-store';
import { LegacyLibraryStore } from '../../tests/fixtures/library-store-v0';
import { CARDS_PER_BLOCK } from '../../server/card-blocks';
import { identityFor, cycleIdentity, type Identity } from '../../core/identity';
import { generatedImpression } from '../../core/feelings';
import { generate } from '../../core/generator';
import { readConfig, visualMixForSettings } from '../../core/workbench';

// Real generator output; the measured data has no repeated card IDs within a profile.
// Generation happens outside all measured sections. No live database is opened.
const cards: Identity[] = [];
for (const mood of ['calm', 'playful', 'bold', 'mystic', 'future']) {
  const config = readConfig({settings:{mood,seed:42,length:7},count:100,checked:false});
  for (const name of generate(config.settings,200)) {
    const p = generatedImpression(name);
    const card = identityFor(p,0,p.feelings,undefined,visualMixForSettings(config.settings));
    card.createdAt = 1700000000000 + cards.length * 1379;
    card.origin = {title:mood,config};
    // Match the JSON HTTP boundary used by both implementations (including -0 -> 0).
    cards.push(JSON.parse(JSON.stringify(card)));
  }
}
assert.equal(new Set(cards.map(c=>c.id)).size,cards.length);
const mixed = cards.map((_,i)=>cards[(i*37)%cards.length]);
const variants = mixed.map((card,i)=>i%3===0?cycleIdentity(card,'font'):i%3===1?cycleIdentity(card,'palette'):structuredClone(card));
variants.forEach((card,i)=>{card.createdAt=1700000000000+i*1379;variants[i]=JSON.parse(JSON.stringify(card));});
const scenarios = [
  {name:'4 cards',groups:[cards.slice(0,4)]},
  {name:'100 cards',groups:[cards.slice(0,100)]},
  {name:'1000 cards, search order',groups:[cards]},
  {name:'1000 cards, interleaved searches',groups:[mixed]},
  {name:'1000 cards, interleaved variants',groups:[variants]},
  {name:'10 shortlists of 100 cards',groups:Array.from({length:10},(_,i)=>mixed.slice(i*100,(i+1)*100))},
];
const median = (values: number[])=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
const percentile = (values: number[],p: number)=>[...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(values.length*p))];
const directory = mkdtempSync(join(tmpdir(),'bne-library-benchmark-'));
const results = [];
try {
  for (const scenario of scenarios) {
    const measured: Record<string,any> = {};
    const expectedCount = scenario.groups.reduce((n,g)=>n+g.length,0);
    for (const [name,Store] of [['baseline',LegacyLibraryStore],['compact',LibraryStore]] as const) {
      const trials = [];
      for (let trial=0;trial<3;trial++) {
        const path=join(directory,`${results.length}-${name}-${trial}.sqlite`);
        const store=new Store(path);
        const profiles=scenario.groups.map((_,i)=>store.createProfile(`Shortlist ${i+1}`));
        const start=performance.now();
        scenario.groups.forEach((group,i)=>store.importSaved(profiles[i].id,group));
        const importMs=performance.now()-start;
        const reads=[];
        for(let r=0;r<5;r++) {
          const start=performance.now();
          const returned=profiles.map(p=>store.cards(p.id));
          reads.push(performance.now()-start);
          returned.forEach((rows,i)=>assert.deepEqual(rows.map(r=>r.card),[...scenario.groups[i]].reverse()));
        }
        const updates=[];
        for(let i=0;i<100;i++) {
          const group=i%profiles.length,card=scenario.groups[group][i%scenario.groups[group].length];
          const start=performance.now();
          store.update(profiles[group].id,{card,preference:i%2===0?'liked':'disliked'});
          updates.push(performance.now()-start);
        }
        const count=store.db.prepare('SELECT count(*) AS n FROM profile_cards').get()!.n;
        assert.equal(count,expectedCount);
        store.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
        const allocatedBytes=statSync(path).size;
        // Compare equally packed files including schema, keys, all snapshots and indexes.
        store.db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE)');
        const bytes=statSync(path).size;
        assert.equal(statSync(path+'-wal').size,0);
        store.close();
        trials.push({bytes,allocatedBytes,importMs,readMs:median(reads),reactionMedianMs:median(updates),reactionP95Ms:percentile(updates,.95)});
      }
      measured[name]=Object.fromEntries(Object.keys(trials[0]).map(k=>[k,median(trials.map(t=>t[k as keyof typeof t]))]));
    }
    results.push({scenario:scenario.name,cards:expectedCount,...measured,storageRatio:measured.baseline.bytes/measured.compact.bytes});
  }
  // Interactive inserts include a transaction and validation per new card, as the UI does.
  const interactive: Record<string,unknown> = {};
  for(const [name,Store] of [['baseline',LegacyLibraryStore],['compact',LibraryStore]] as const) {
    const store=new Store(join(directory,`interactive-${name}.sqlite`));
    const inserts=[];
    for(const card of mixed) {
      const start=performance.now();store.update('default',{card,saved:true});inserts.push(performance.now()-start);
    }
    assert.deepEqual(store.cards('default').map(r=>r.card),[...mixed].reverse());
    interactive[name]={count:mixed.length,medianMs:median(inserts),p95Ms:percentile(inserts,.95),totalMs:inserts.reduce((a,b)=>a+b,0)};
    store.close();
  }
  const report={baselineCommit:'a5c1c1c',node:process.version,platform:platform(),arch:arch(),cpu:cpus()[0]?.model,cardsPerBlock:CARDS_PER_BLOCK,trials:3,
    methodology:'Deterministic generated identities; exact deep equality checked. Entire SQLite files after equal VACUUM and WAL TRUNCATE; allocatedBytes is before VACUUM. No WAL bytes omitted. Latencies include validation and SQL; medians across three trials, interactive insertion one 1000-card run. Generation excluded.',results,interactive};
  const output=resolve(process.argv[2]??'/tmp/bne-library-benchmark.json');
  writeFileSync(output,JSON.stringify(report,null,2)+'\n');
  console.table(results.map((r:any)=>({scenario:r.scenario,oldBytes:r.baseline.bytes,newBytes:r.compact.bytes,smaller:r.storageRatio.toFixed(2)+'x',oldReadMs:r.baseline.readMs.toFixed(2),newReadMs:r.compact.readMs.toFixed(2)})));
  console.log(JSON.stringify(interactive,null,2));console.log('Report:',output);
} finally {rmSync(directory,{recursive:true,force:true});}
