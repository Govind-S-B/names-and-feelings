import test from 'node:test';
import assert from 'node:assert/strict';
import examples from '../core/identity-examples.json';
import manifest from '../docs/v2/matching-pilot/manifest.json';
import { impression, generatedImpression } from '../core/feelings';
import { identityFor, originalIdentityFor, FONT_PAIRS, validIdentity, identityForBoard } from '../core/identity';
import { treatmentFor, treatmentPalette } from '../core/identity-treatment';
import { PALETTE_LIBRARY, paletteChecks } from '../core/palette';

test('curated examples use real fonts, intact palette colors and readable text', () => {
  assert.equal(new Set(examples.map(e => e.name)).size, examples.length);
  for (const e of examples) {
    assert.ok(FONT_PAIRS.some(f => f.id === e.fontId), e.name);
    const source = PALETTE_LIBRARY.find(p => p.name === e.paletteName)!;
    assert.ok(source, e.name);
    assert.deepEqual([...e.roleOrder].sort(), [0,1,2,3]);
    const p = impression(e.name, { phones: e.phones, source: 'Example' });
    const treatment = treatmentFor(p), palette = treatmentPalette(treatment, ['calm']);
    assert.equal(treatment.name, e.name);
    assert.ok(paletteChecks(palette).every(c => c.pass));
    for (const role of ['canvas','accent','support','ink'] as const)
      assert.ok(source.colors.includes(palette[role]), `${e.name}: ${role} must belong to the source palette`);
    assert.ok(validIdentity(identityFor(p)));
  }
});
test('original look reproduces the frozen shipped pilot identities', () => {
  for (const row of manifest.names) {
    const p = impression(row.name, { phones: row.descriptor.phones, source: row.descriptor.pronunciationSource });
    const baseline = row.baseline;
    assert.equal(originalIdentityFor(p).id, baseline.id, row.name);
  }
});
test('fresh names have stable, valid complete treatments without list-order input', () => {
  const names = ['Clangar', 'Moppura', 'Krottan', 'Wilmuna', 'Dulumon', 'Luvonar', 'Sifteca', 'Tifirex'];
  const identities = names.map(n => identityFor(generatedImpression(n)));
  for (const name of [...names].reverse()) {
    const p = generatedImpression(name), initial = identities[names.indexOf(name)];
    assert.ok(validIdentity(initial));
    assert.equal(identityForBoard(p, identities).id, initial.id);
    assert.equal(identityFor(p).id, initial.id);
    assert.equal(identityFor(p, 0, {...p.feelings}).id, initial.id);
  }
  assert.notEqual(identities[1].fontId, identities[7].fontId);
});
test('uncovered phonemes and words outside generator grammar remain usable', () => {
  for (const [word, phones] of [['Quiet space', ['K','W','AY1','AH0','T','S','P','EY1','S']], ['Bright', ['B','R','AY1','T']]] as [string,string[]][]) {
    const p = impression(word, {phones,source:'Explicit pronunciation'});
    assert.ok(validIdentity(identityFor(p)));
  }
});
