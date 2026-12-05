import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, trimHistory, HISTORY_LIMIT } from '../web/src/studio-state';

test('history keeps the latest 100 boards, preserves their exact configs, and does not alter saved cards or settings', () => {
  const state = emptyState();
  state.preferences = {autoLoad:false,randomOnStart:false};
  state.collections = Array.from({length:125},(_,i)=>({id:String(i),title:'Board '+i,createdAt:125-i,items:[],page:1,checked:false}));
  const retained = structuredClone(state.collections.slice(0,100));
  const settings = structuredClone(state.preferences);
  assert.equal(trimHistory(state),true);
  assert.equal(state.collections.length,HISTORY_LIMIT);
  assert.deepEqual(state.collections,retained);
  assert.deepEqual(state.preferences,settings);
  assert.equal(trimHistory(state),false);
  assert.deepEqual(state.savedIdentities,[]);
});
