import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { impression, generatedImpression } from '../core/feelings';
import { wordDesign, TYPE_TRAITS } from '../core/word-design';
import { FONT_PAIRS, identityFor, identityWithReading, cycleIdentity, validIdentity } from '../core/identity';
import { paletteChecks, PALETTE_LIBRARY } from '../core/palette';
import { validVisualReading, type VisualReading } from '../core/visual-reading';
import { createWordReader, validWords, type WordInput } from '../web/server/word-readings';
const input = { word: 'Moppura', phones: ['M','AA','P','UW','R','AA'] };
const reading = (w: WordInput = input): VisualReading => ({...w, version:1, qualities:['Bouncy','Cuddly'], summary:'The P interruption adds bounce to the rounded vowels.', caveat:'Mop is a possible echo, not an etymology.', fonts:['fredoka','soft','kalam'], palettes:['Sorbet','Pink lemonade','Apricot sage'], model:'fixture',readAt:123});

test('word structure survives identical broad feelings and reacts to pronunciation', () => {
  const a=generatedImpression('Clangar'), b=generatedImpression('Moppura');
  b.feelings={...a.feelings};
  assert.notEqual(identityFor(a).fontId,identityFor(b).fontId);
  assert.notDeepEqual(identityFor(a).palette,identityFor(b).palette);
  const soft=impression('Sovel',{phones:['S','OW','V','AH','L'],source:'supplied'});
  const hard=impression('Sovel',{phones:['S','AA','V','EH','L'],source:'supplied'});
  assert.notDeepEqual(wordDesign(soft),wordDesign(hard));
  const poison=impression('Poison',{phones:['P','OY','Z','AH','N'],source:'supplied'});
  const nonword=impression('Poyzan',{phones:poison.phones,source:'supplied'});
  assert.deepEqual(poison.research,nonword.research);
  assert.ok(wordDesign(poison).association?.includes('danger'));
  assert.ok(wordDesign(poison).lightness < wordDesign(nonword).lightness);
});
test('font traits are bounded and every complete catalog palette passes actual role contrast', () => {
  for(const f of FONT_PAIRS) for(const k of TYPE_TRAITS) assert.ok(f.visual[k]>=0 && f.visual[k]<=1);
  const i=identityFor(generatedImpression(input.word));
  for(const p of PALETTE_LIBRARY) assert.ok(paletteChecks(identityWithReading(i,{...reading({word:i.name,phones:i.phones}),palettes:[p.name]}).palette).every(c=>c.pass));
});
test('AI selections cycle independently, preserve readings and survive saved snapshot validation', () => {
  const original=identityFor(impression(input.word,{phones:input.phones,source:'supplied'}));
  const refined=identityWithReading(original,reading());
  const saved=structuredClone(refined), font=cycleIdentity(refined,'font'), palette=cycleIdentity(refined,'palette');
  assert.equal(font.fontId,'soft');
  assert.deepEqual(font.palette,refined.palette);
  assert.equal(palette.fontId,refined.fontId);
  assert.equal(palette.palette.note.split(':')[0],'Pink lemonade');
  for(const i of [refined,font,palette]) {assert.ok(validIdentity(i));assert.deepEqual(i.reading,reading());}
  let wrapped=refined;for(let n=0;n<3;n++)wrapped=cycleIdentity(wrapped,'palette');
  assert.equal(wrapped.id,refined.id);
  assert.deepEqual(refined,saved);
  assert.equal(original.reading,undefined);
});
test('untrusted readings reject mismatches and unsupported metadata', () => {
  for(const patch of [{fonts:['made-up']},{palettes:['bad']},{phones:['BAD']},{qualities:['a','a']},{model:'\n'},{summary:'x'.repeat(601)}])
    assert.equal(validVisualReading({...reading(),...patch}),false);
  const i=identityFor(generatedImpression(input.word));
  assert.throws(()=>identityWithReading(i,{...reading(),word:'Another'}));
  assert.throws(()=>identityWithReading(i,{...reading(),phones:['B','IY']}));
  assert.equal(validWords(Array(25).fill(input)),false);
  assert.equal(validWords([{word:'<script>',phones:input.phones}]),false);
});
test('reader reuses cached word/pronunciation results, repairs corrupt cache and does no inference in cache-only mode', async () => {
  const dir=await mkdtemp(join(tmpdir(),'word-cache-'));let calls=0;
  const run=async(words:WordInput[])=>{calls++;return words.map(reading)};
  try {
    const read=createWordReader(dir,run);
    assert.deepEqual(await read([input]),{readings:[null],missing:1});assert.equal(calls,0);
    await read([input],true);assert.equal(calls,1);
    const restored=await createWordReader(dir,run)([input],true);assert.equal(calls,1);assert.deepEqual(restored.readings,[reading()]);
    await writeFile(join(dir,(await readdir(dir))[0]),'{bad');
    await read([input],true);assert.equal(calls,2);
    await read([{...input,phones:['M','OW','P','UW','R','AA']}],true);assert.equal(calls,3);
  } finally {await rm(dir,{recursive:true,force:true});}
});
test('invalid or failed batches never poison the cache and the in-flight lock releases', async () => {
  const dir=await mkdtemp(join(tmpdir(),'word-cache-'));let finish!:(value:VisualReading[])=>void;
  try {
    const read=createWordReader(dir,()=>new Promise(resolve=>{finish=resolve}));
    const first=read([input],true);
    while(!finish) await new Promise(r=>setTimeout(r,1));
    await assert.rejects(read([input],true),/already running/);
    finish([{...reading(),word:'Wrong'}]);await assert.rejects(first,/did not match/);
    assert.equal((await readdir(dir)).length,0);
    const second=read([input],true);
    await new Promise(r=>setTimeout(r,10));finish([reading()]);await second;
    assert.equal((await readdir(dir)).length,1);
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('local endpoint rejects cross-origin generation and oversized batches before inference', async () => {
  const {createServer}=await import('node:http');
  const {wordReadingsPlugin}=await import('../web/server/word-readings');
  const dir=await mkdtemp(join(tmpdir(),'word-api-'));
  let handle:any;
  wordReadingsPlugin(dir).configureServer({middlewares:{use(m){handle=m}}});
  const server=createServer((req,res)=>void handle(req,res,()=>{res.statusCode=404;res.end()}));
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const address=server.address() as {port:number};const base=`http://127.0.0.1:${address.port}`;
  const request=(origin:string,body:object)=>fetch(base+'/api/word-readings',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
  try {
    assert.equal((await request('https://example.com',{words:[input],generate:true})).status,403);
    assert.equal((await request(base,{words:Array(25).fill(input),generate:true})).status,400);
    assert.equal((await request(base,{words:[input],generate:'yes'})).status,400);
    assert.equal((await request(base,{words:[input],generate:false,padding:'x'.repeat(17000)})).status,413);
    const response=await request(base,{words:[input],generate:false});
    assert.equal(response.status,200);assert.deepEqual(await response.json(),{readings:[null],missing:1});
    assert.equal(response.headers.get('access-control-allow-origin'),null);
  } finally {await new Promise<void>(r=>server.close(()=>r()));await rm(dir,{recursive:true,force:true});}
});
