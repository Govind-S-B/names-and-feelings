import { test } from 'node:test';
import assert from 'node:assert/strict';
import { impression, generatedImpression } from '../core/feelings';
import { wordDesign, TYPE_TRAITS } from '../core/word-design';
import { FONT_PAIRS, identityFor, identityWithReading, cycleIdentity, validIdentity } from '../core/identity';
import { paletteChecks, PALETTE_LIBRARY } from '../core/palette';
import { validVisualReading, type VisualReading } from '../core/visual-reading';
const input = { word: 'Moppura', phones: ['M','AA','P','UW','R','AA'] };
const reading = (w: Pick<VisualReading, "word" | "phones"> = input): VisualReading => ({...w, version:1, qualities:['Bouncy','Cuddly'], summary:'The P interruption adds bounce to the rounded vowels.', caveat:'Mop is a possible echo, not an etymology.', fonts:['fredoka','soft','kalam'], palettes:['Sorbet','Pink lemonade','Apricot sage'], model:'fixture',readAt:123});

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
test('previously saved review selections cycle independently, preserve readings and survive saved snapshot validation', () => {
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
});

test('calm/playful names do not collapse into a shared palette or type treatment', () => {
  const names = ['Sholoma','Pemalla','Linanno','Moppura','Lommira','Linoomo','Nosilan','Mungalo','Mushosa','Loorado','Solloma','Nulazza','Nuphoma','Nolsema','Tunomma','Nowasso','Malunon','Lamomen','Bolinno','Molusha','Melumon','Namillo','Nilammo','Chenolo'];
  const identities = names.map(name => identityFor(generatedImpression(name)));
  const counts = (values:string[]) => [...new Set(values)].map(v=>values.filter(x=>x===v).length);
  assert.ok(new Set(identities.map(i=>i.palette.note)).size >= 7);
  assert.ok(Math.max(...counts(identities.map(i=>i.palette.note))) <= 8);
  assert.ok(new Set(identities.map(i=>FONT_PAIRS.find(f=>f.id===i.fontId)!.tags[0])).size >= 4);
  assert.ok(Math.max(...counts(identities.map(i=>i.fontId))) <= 10);
  for(const identity of identities) assert.ok(validIdentity(identity));
  // Breath and repeated stop letters must yield different visual energy,
  // while merely moving or reloading a card cannot change its recommendation.
  const quiet=identities[0], bouncy=identities[3];
  assert.notEqual(quiet.fontId,bouncy.fontId);
  assert.notEqual(quiet.palette.canvas,bouncy.palette.canvas);
  for(const name of [...names].reverse()) assert.equal(identityFor(generatedImpression(name)).id,identities.find(i=>i.name===name)!.id);
});
