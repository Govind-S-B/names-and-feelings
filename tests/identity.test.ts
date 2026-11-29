import test from 'node:test';
import assert from 'node:assert/strict';
import { impression, generatedImpression } from '../core/feelings';
import { identityFor, validIdentity } from '../core/identity';

test('fresh names have stable, valid complete treatments without list-order input', () => {
  const names = ['Clangar', 'Moppura', 'Krottan', 'Wilmuna', 'Dulumon', 'Luvonar', 'Sifteca', 'Tifirex'];
  const identities = names.map(n => identityFor(generatedImpression(n)));
  for (const name of [...names].reverse()) {
    const p = generatedImpression(name), initial = identities[names.indexOf(name)];
    assert.ok(validIdentity(initial));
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
