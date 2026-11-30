import { test } from 'node:test';
import assert from 'node:assert/strict';
import { impression, generatedImpression } from '../core/feelings';
import { wordDesign, TYPE_TRAITS } from '../core/word-design';
import { FONT_PAIRS, identityFor, cycleIdentity, validIdentity } from '../core/identity';
import { paletteChecks, PALETTE_LIBRARY, paletteFromLibrary } from '../core/palette';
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
  const i=identityFor(generatedImpression('Moppura'));
  for(const p of PALETTE_LIBRARY) assert.ok(paletteChecks(paletteFromLibrary(p,i.feelings)).every(c=>c.pass));
});
test('manual font and palette changes stay independent and leave the source identity untouched', () => {
  const original=identityFor(generatedImpression('Moppura'));
  const saved=structuredClone(original), font=cycleIdentity(original,'font'), palette=cycleIdentity(original,'palette');
  assert.notEqual(font.fontId,original.fontId);
  assert.deepEqual(font.palette,original.palette);
  assert.equal(palette.fontId,original.fontId);
  assert.notDeepEqual(palette.palette,original.palette);
  for(const i of [font,palette]) assert.ok(validIdentity(i));
  assert.deepEqual(original,saved);
});

test('calm/playful treatments stay stable and preserve salient sound differences', () => {
  const names = ['Sholoma','Pemalla','Linanno','Moppura','Lommira','Linoomo','Nosilan','Mungalo','Mushosa','Loorado','Solloma','Nulazza','Nuphoma','Nolsema','Tunomma','Nowasso','Malunon','Lamomen','Bolinno','Molusha','Melumon','Namillo','Nilammo','Chenolo'];
  const identities = names.map(name => identityFor(generatedImpression(name)));
  // Quotas are not evidence of fit; related names may share a treatment.
  for(const identity of identities) assert.ok(validIdentity(identity));
  // Breath and repeated stop letters must yield different visual energy,
  // while merely moving or reloading a card cannot change its recommendation.
  const quiet=identities[0], bouncy=identities[3];
  assert.notEqual(quiet.fontId,bouncy.fontId);
  assert.notEqual(quiet.palette.canvas,bouncy.palette.canvas);
  for(const name of [...names].reverse()) assert.equal(identityFor(generatedImpression(name)).id,identities.find(i=>i.name===name)!.id);
});
