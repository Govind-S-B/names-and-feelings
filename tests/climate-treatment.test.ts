import test from 'node:test';
import assert from 'node:assert/strict';
import directions from '../core/mood-directions.json';
import { FEELINGS, generatedImpression, type FeelingMix } from '../core/feelings';
import { identityFor, identityId, validIdentity, readIdentity } from '../core/identity';
import { normalizedBrief } from '../core/climate-treatment';
import { colorCharacter, PALETTE_LIBRARY, paletteChecks } from '../core/palette';

const names=['Sholoma','Moppura','Clangar','Krottan','Sularon','Luvonar','Sifteca','Tifirex','Zuvenex','Tetivex','Zilivox','Zettivix'];
const design=(name:string,brief:FeelingMix)=>identityFor(generatedImpression(name),0,undefined,undefined,brief);

test('a mood changes the climate while the same word and brief keep their identity',()=>{
  const calm=design('Sularon',{calm:1}), future=design('Sularon',{future:1});
  assert.notEqual(calm.fontId,future.fontId);
  assert.notEqual(calm.palette.canvas,future.palette.canvas);
  const brief={calm:.8,playful:.4};
  const first=names.map(n=>design(n,brief));
  for(const name of [...names].reverse()) {
    const p=generatedImpression(name), expected=first.find(i=>i.name===name)!;
    assert.equal(identityFor(p,0,p.feelings,undefined,brief).id,expected.id);
    assert.equal(design(name,{playful:.2,calm:.4}).id,expected.id);
  }
  assert.deepEqual(normalizedBrief({calm:0,future:.2}),{future:1});
});

test('salient differences within one brief affect type and tone inside one card frame',()=>{
  const brief={calm:.8,playful:.4};
  const quiet=design('Sholoma',brief), bounce=design('Moppura',brief), cluster=design('Clangar',brief);
  assert.notEqual(quiet.fontId,bounce.fontId);
  assert.notEqual(quiet.palette.canvas,bounce.palette.canvas);
  assert.notEqual(cluster.wordmark.size,quiet.wordmark.size);
});

test('every mood and pair stays inside its curation, with safe color roles and restrained tonal changes',()=>{
  const mixes:FeelingMix[]=[Object.fromEntries(FEELINGS.map(f=>[f,1]))];
  for(const [a,f] of FEELINGS.entries()) {
    mixes.push({[f]:1});
    for(const g of FEELINGS.slice(a+1)) mixes.push({[f]:1,[g]:.4});
  }
  for(const brief of mixes) for(const name of names) {
    const i=design(name,brief);
    assert.ok(validIdentity(i),`${name} ${JSON.stringify(brief)}`);
    assert.ok(paletteChecks(i.palette).every(c=>c.pass));
    const allowed=Object.keys(brief) as (keyof typeof directions)[];
    assert.ok(allowed.some(f=>directions[f].fonts.includes(i.fontId)));
    const source=PALETTE_LIBRARY.find(p=>p.name===i.palette.note.split(':')[0])!;
    assert.ok(allowed.some(f=>directions[f].palettes.includes(source.name)));
    assert.equal(i.palette.accent,source.colors[1]);
    assert.equal(i.palette.support,source.colors[2]);
    assert.ok(Math.abs(colorCharacter(i.palette.canvas).lightness-colorCharacter(source.colors[0]).lightness)<.05);
  }
});

test('Future never falls back to a reading serif, including unused or reordered brief keys',()=>{
  for(const name of names) {
    const i=design(name,{calm:0,future:1});
    assert.ok(directions.future.fonts.includes(i.fontId));
    assert.equal(i.id,design(name,{future:1}).id);
  }
});

test('current identity snapshots round-trip without changing saved choices',()=>{
  const stored=design('Moppura',{calm:.8,playful:.4});
  const current=readIdentity(JSON.parse(JSON.stringify(stored)));
  assert.deepEqual(current,stored);
  assert.notEqual(current.palette,stored.palette);
  assert.notEqual(current.wordmark,stored.wordmark);
});

test('identity reads reject incomplete, altered and unsupported snapshots',()=>{
  const good=design('Moppura',{playful:1});
  for(const patch of [{brief:undefined},{wordmark:undefined},{id:'altered'},
    {reading:{}},{designVersion:6},{version:0}, {origin:false},
    {palette:{...good.palette,canvas:'red;display:none'}}]) {
    const bad={...good,...patch};
    assert.equal(validIdentity(bad),false);
    assert.throws(()=>readIdentity(bad),/Invalid identity/);
  }
});

test('untrusted wordmark and brief fields cannot escape snapshot validation',()=>{
  const good=design('Moppura',{playful:1});
  for(const patch of [{size:Infinity},{size:0},{size:31},{tracking:'.02em;color:red'},
    {tracking:-.1},{casing:'uppercase;color:red'},{layout:'legacy'},{accentShare:2}]) {
    const bad={...structuredClone(good),wordmark:{...good.wordmark!,...patch}} as typeof good;
    bad.id=identityId(bad);
    assert.equal(validIdentity(bad),false,JSON.stringify(patch));
  }
  for(const brief of [undefined,{}, {future:NaN}, {other:1}])
    assert.equal(validIdentity({...good,brief}),false);
});
