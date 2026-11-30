import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MOODS, MOOD_NAMES, moodWeights, resolveProfile, type MoodMix} from '../core/profile';
import {MoodSpace, generate} from '../core/generator';
import {readConfig, mixForSettings, visualMixForSettings, configTitle} from '../core/workbench';
import {emptyState, readState, collectionConfig} from '../web/src/studio-state';

for (const mood of MOOD_NAMES) test(`${mood}: a weighted singleton is exactly its tuned preset`,()=>{
  const legacy={mood,length:7,seed:'9007199254740993'};
  const mixed={moodMix:{[mood]:.35},length:7,seed:legacy.seed};
  assert.deepEqual(resolveProfile(mixed),resolveProfile(legacy));
  assert.deepEqual(generate(mixed,12,2),generate(legacy,12,2));
  assert.deepEqual(new MoodSpace(mixed).judge('Lumoran'),new MoodSpace(legacy).judge('Lumoran'));
  assert.deepEqual(mixForSettings(mixed),{[mood]:.35});
});

test('multiway weights normalize, ignore zero members and JSON order, and preserve deterministic paging',()=>{
  const first={moodMix:{regal:.5,zen:.25,nordic:.125,strange:0},seed:817};
  const scaled={moodMix:{nordic:.25,zen:.5,regal:1},seed:817};
  assert.deepEqual(moodWeights(first.moodMix),moodWeights(scaled.moodMix));
  assert.deepEqual(resolveProfile(first),resolveProfile(scaled));
  assert.deepEqual(generate(first,12),generate(scaled,12));
  assert.deepEqual(generate(first,12),[...generate(first,6),...generate(first,6,2)]);
  assert.deepEqual(generate(first,12),generate(JSON.parse(JSON.stringify(first)),12));
});

test('third and later presets contribute profile and scored generation, not only the strongest two',()=>{
  const mix: MoodMix={regal:1,zen:.8,nordic:.6,strange:.4};
  const full={moodMix:mix,seed:418};
  const weights=moodWeights(mix), profile=resolveProfile(full);
  for (const dial of ['energy','weight','novelty'] as const)
    assert.ok(Math.abs(profile[dial]-weights.reduce((n,[m,w])=>n+MOODS[m][dial]*w,0))<1e-7);
  const original=generate(full,12);
  const judged=new MoodSpace(full).judge('Lumoran')!;
  for (const mood of Object.keys(mix)) {
    const without={...mix};delete without[mood as keyof MoodMix];
    assert.notDeepEqual(generate({moodMix:without,seed:418},12),original,mood);
    const changed=new MoodSpace({moodMix:without}).judge('Lumoran')!;
    assert.notEqual(changed.mood,judged.mood,mood);
    assert.equal(changed.quality,judged.quality,'shared learned quality stays active');
  }
});

test('invalid and conflicting mixtures are rejected before saving or generating',()=>{
  for(const moodMix of [null,[],{}, {calm:0}, {regal:-1}, {regal:Infinity}, {calm:NaN}, {zen:'1'}, {unknown:1}, {calm:2}]) {
    assert.throws(()=>readConfig({settings:{moodMix}}));
    assert.throws(()=>new MoodSpace({moodMix:moodMix as MoodMix}));
  }
  for(const legacy of [{blend:'calm:0.2'},{feelingTarget:{calm:1}}])
    assert.throws(()=>readConfig({settings:{moodMix:{regal:1},...legacy}}));
});

test('full mix survives config, preset, draft, history and visual handoffs without substituting presets',()=>{
  const config=readConfig({settings:{moodMix:Object.fromEntries(MOOD_NAMES.map(m=>[m,1])),length:7,seed:'9007199254740993',weight:8},checked:false,filtered:false,page:2});
  const state=emptyState();state.draft=config;state.presets=[{id:'p',name:'Three moods',config}];
  state.collections=[{id:'c',title:configTitle(config),createdAt:1,items:[],settings:config.settings,count:config.count,startPage:config.page,page:2,checked:config.checked,filtered:config.filtered,refresh:config.refresh,lookup:config.lookup,reference:'Lumora',referenceInput:'Lumora'}];
  const restored=readState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored,state);
  assert.deepEqual(collectionConfig(restored.collections[0]),config);
  assert.equal(configTitle(config),'Airy + Lyrical + Playful + 12 more');
  const before=structuredClone(config);
  assert.ok(Object.keys(visualMixForSettings(config.settings)).length);
  assert.deepEqual(config,before);
  assert.deepEqual(mixForSettings({mood:'regal'}),{regal:1});
  assert.deepEqual(mixForSettings({mood:'regal',blend:'zen:0.25'}),{regal:.75,zen:.25});
});
