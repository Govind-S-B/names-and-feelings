import test from 'node:test';
import assert from 'node:assert/strict';
import { nameSearch, fitSpelling, firstSearchFit } from '../core/name-search';
import { generatedImpression } from '../core/feelings';
import { parseSpelling } from '../core/inverter';
import { generate } from '../core/generator';
import { readConfig, searchFromFit } from '../core/workbench';

test('representable spelling uses default .com checks and respects explicit domain preferences', async()=>{
  const result=await nameSearch('Lumora',generatedImpression('Lumora').phones);
  assert.equal(result.kind,'exact'); if(result.kind!=='exact')return;
  const base=readConfig({settings:{moodMix:{bold:1},length:12,seed:123,opening:'cluster'},count:24,page:3,checked:false,filtered:false});
  const config=searchFromFit(result.fit,base);
  assert.equal(config.checked,false);assert.equal(config.filtered,false);
  assert.equal(searchFromFit(result.fit,readConfig()).checked,true);assert.equal(config.page,1);
  assert.equal(config.settings.length,6);assert.equal(config.settings.moodMix,undefined);assert.equal(config.settings.mood,result.fit.mood);
  assert.equal(config.settings.seed,123);assert.deepEqual(config.lookup,base.lookup);
  assert.equal(generate(config.settings,24).length,24);
});

test('unrepresentable spelling yields selectable nearby spellings that themselves fit', async()=>{
  const result=await nameSearch('Claude',['K','L','AO','D']);
  assert.equal(result.kind,'nearby');if(result.kind!=='nearby')return;
  assert.ok(result.results.length>1);assert.ok(result.reason.includes('unsupported'));
  for(const item of result.results)assert.doesNotThrow(()=>parseSpelling(item.word));
  const selected=result.results[1], fit=fitSpelling(parseSpelling(selected.word));
  const config=searchFromFit(fit,readConfig());
  assert.equal(config.settings.length,selected.word.length);
  assert.deepEqual(fit.structure,selected.structure);
  assert.equal(generate(config.settings,3).length,3);
});

test('invalid pronunciation in fallback remains an error rather than a fabricated fit',async()=>{
  await assert.rejects(()=>nameSearch('Claude',['NOTAPHONE']));
});


test('home search uses the exact word or the first fitted nearby spelling',async()=>{
  const exact=await firstSearchFit('Lumora',generatedImpression('Lumora').phones);
  assert.equal(exact.reference,'Lumora');assert.equal(exact.correctedFrom,undefined);
  const choices=await nameSearch('Claude',['K','L','AO','D']);
  assert.equal(choices.kind,'nearby');if(choices.kind!=='nearby')return;
  const close=await firstSearchFit('Claude',['K','L','AO','D']);
  assert.equal(close.reference,choices.results[0].word);assert.equal(close.correctedFrom,'Claude');
  assert.deepEqual(close.fit,fitSpelling(parseSpelling(close.reference)));
});
