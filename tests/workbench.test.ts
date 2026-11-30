import test from 'node:test';
import assert from 'node:assert/strict';
import {readConfig,freshConfig,similarConfig,mixForSettings,configurationChips,styleConfig,STYLE_MOODS} from '../core/workbench';
import {generatedImpression} from '../core/feelings';
import {generate} from '../core/generator';
import {identityFor,readIdentity,validIdentity} from '../core/identity';
import {emptyState,readState,collectionConfig} from '../web/src/studio-state';

test('JSON configuration preserves every generation and lookup option and rejects unknown input',()=>{
  const config=readConfig({settings:{feelingTarget:{calm:.8,playful:.3},length:7,seed:'-98765432123456789',energy:2.1,weight:6,novelty:4,opening:'vowel',ending:'open',syllables:3},count:24,page:2,checked:false,lookup:{dns:false,rdapConcurrency:2}});
  assert.equal(config.settings.energy,2.1);assert.equal(config.settings.seed,'-98765432123456789');
  assert.deepEqual(readConfig(JSON.parse(JSON.stringify(config))),config);
  for(const value of [{count:0},{page:0},{settings:{seed:1.5}},{settings:{opening:'something'}},{settings:{weight:11}},{settings:{vowel:'o'}},{lookup:{rdapConcurrency:7}},{lookup:{dns:'no'}},{checked:'yes'},{unknown:true}]) assert.throws(()=>readConfig(value));
  assert.deepEqual(generate(config.settings,5,2),generate(readConfig(config).settings,5,2));
});
test('random reload changes climate and seed without inheriting incompatible shape overrides',()=>{
  const config=readConfig({settings:{feelingTarget:{calm:1},length:7,seed:42,opening:'cluster',syllables:1},count:48,checked:false});
  const random=freshConfig(config);
  assert.equal(random.count,48);assert.equal(random.checked,false);assert.equal(random.filtered,true);assert.equal(random.page,1);
  assert.equal(random.settings.opening,undefined);assert.equal(random.settings.syllables,undefined);
  assert.notEqual(Object.entries(random.settings.feelingTarget!).sort((a,b)=>b[1]-a[1])[0][0],'calm');assert.notEqual(random.settings.seed,42);
});
test('reverse search transfers the full sound reading and word shape while extra recipes remain available',()=>{
  const p=generatedImpression('Lumora'),config=similarConfig(p,123);
  assert.deepEqual(config.settings.feelingTarget,p.feelings);assert.equal(config.settings.length,6);
  assert.equal(config.settings.syllables,3);assert.equal(config.settings.opening,'consonant');assert.equal(config.settings.ending,'open');
  assert.equal(generate(config.settings,3).length,3);
  for(const mood of ['regal','zen','nordic','island','strange'])assert.ok(Object.keys(mixForSettings({mood})).length);
});
test('history and presets round-trip complete configurations and results without touching seeds',()=>{
  const config=readConfig({settings:{mood:'nordic',seed:'9007199254740993',length:7,weight:8},count:24,page:3,checked:false,filtered:false,refresh:true,lookup:{dns:false}});
  const state=emptyState();state.draft=config;state.preferences={autoLoad:true,randomOnStart:false};
  state.presets=[{id:'p',name:'Heavy northern',config}];
  state.collections=[{id:'c',title:'Nordic',createdAt:1,items:[],settings:config.settings,count:config.count,page:2,startPage:3,checked:false,filtered:false,refresh:true,lookup:config.lookup}];
  const restored=readState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored,state);assert.deepEqual(collectionConfig(restored.collections[0]),config);
  assert.throws(()=>readState({...state,presets:[{id:'bad',name:'bad',config:{count:Infinity}}]}));
});

test('saved identity keeps its originating search independently of the current board',()=>{
  const original=identityFor(generatedImpression('Lumora'));
  original.origin={title:'Quiet experiment',config:readConfig({settings:{mood:'calm',seed:'12345678901234567890',weight:4.2,length:6},lookup:{dns:false}})};
  assert.ok(validIdentity(original));
  const restored=readIdentity(JSON.parse(JSON.stringify(original)));
  assert.deepEqual(restored.origin,original.origin);
  assert.equal(validIdentity({...original,origin:{title:'Bad',config:{}}}),false);
});

test('malformed optional settings cannot masquerade as absent backup data',()=>{
  for(const field of ['draft','presets','preferences']) for(const value of [false,null,0,''])
    assert.throws(()=>readState({...emptyState(),[field]:value}));
  const i=identityFor(generatedImpression('Lumora'));
  assert.equal(validIdentity({...i,origin:null}),false);
  assert.throws(()=>readIdentity({...i,origin:false}));
});


test('configuration chips describe the active recipe and explicit constraints',()=>{
  const chips=configurationChips(readConfig({settings:{mood:'nordic',blend:'zen:0.3',weight:8,syllables:3,opening:'vowel'},count:48,page:2,checked:false}));
  assert.deepEqual(chips.slice(0,2),[{label:'Nordic style',section:'moods'},{label:'Zen',section:'moods'}]);
  for(const [label,section] of [['Weight 8','sound'],['3 vowel groups','shape'],['Vowel opening','shape']])
    assert.ok(chips.some(c=>c.label===label&&c.section===section),label);
  assert.ok(!chips.some(c=>c.label.startsWith('Sharpness')));
});

test('history preserves original input and corrected reference independently',()=>{
  const state=emptyState(),config=readConfig();
  state.collections=[{id:'ref',title:'Calm',createdAt:1,items:[],settings:config.settings,count:24,page:0,checked:true,reference:'Clad',referenceInput:'Claude'}];
  assert.deepEqual(readState(JSON.parse(JSON.stringify(state))),state);
  assert.throws(()=>readState({...state,collections:[{...state.collections[0],reference:undefined}]}));
  assert.throws(()=>readState({...state,collections:[{...state.collections[0],referenceInput:123}]}));
});

test('styles keep their learned generator preset and replace the feeling mix',()=>{
  const base=readConfig({settings:{feelingTarget:{calm:.8,playful:.4},weight:8,length:8,seed:987,opening:'vowel'},checked:false});
  for(const style of STYLE_MOODS){
    const config=styleConfig(base,style);
    assert.equal(config.settings.mood,style);assert.equal(config.settings.feelingTarget,undefined);
    assert.equal(config.settings.weight,undefined);assert.equal(config.settings.blend,undefined);
    assert.equal(config.settings.seed,987);assert.equal(config.settings.length,8);assert.equal(config.settings.opening,'vowel');
    assert.equal(config.checked,false);assert.equal(generate(config.settings,3).length,3);
  }
  assert.throws(()=>styleConfig(base,'not-a-style'));
  assert.equal(base.settings.weight,8);
});
