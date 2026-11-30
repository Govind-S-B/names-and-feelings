import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState, readState} from '../web/src/studio-state';
import {generatedImpression} from '../core/feelings';
import {identityFor} from '../core/identity';

test('only the current backup format is accepted, without repairing old identities',()=>{
  const state=emptyState();
  state.savedIdentities=[identityFor(generatedImpression('Lumora'))];
  assert.equal(state.version,4);
  assert.deepEqual(readState(state),state);
  assert.notEqual(readState(state),state);
  assert.throws(()=>readState({...state,version:2}));
  const missing=structuredClone(state) as any;
  delete missing.savedIdentities[0].brief;
  assert.throws(()=>readState(missing));
  assert.equal(missing.savedIdentities[0].brief,undefined);
  assert.throws(()=>readState({...state,savedIdentities:[...state.savedIdentities,...state.savedIdentities]}));
});


test('current backups reject removed personalization and earlier schema fields',()=>{
  assert.throws(()=>readState({...emptyState(),version:3}));
  assert.throws(()=>readState({...emptyState(),feedback:{}}));
  assert.throws(()=>readState({...emptyState(),interpretations:{}}));
});
