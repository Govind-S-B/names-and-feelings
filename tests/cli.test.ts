import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readConfig } from '../core/workbench';
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { MoodSpace, generate } from "../core/generator";
const run = (args: string[]) =>
  spawnSync(process.execPath, ["--import", "tsx", "cli/main.ts", ...args], {
    encoding: "utf8",
  });
test("CLI defaults, paging and arbitrarily large integer seeds match the shared engine", () => {
  const r = run([
    "--no-check-com",
    "--count",
    "10",
    "--page",
    "2",
    "--seed",
    "12345678901234567890",
  ]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(
    r.stdout.trim().split("\n"),
    generate({ seed: "12345678901234567890" }, 10, 2),
  );
  const explain = run(["--explain"]);
  assert.equal(explain.status, 0);
  const value = JSON.parse(explain.stdout);
  assert.equal(value.checking, true);
  assert.equal(value.filtered, true);
  assert.equal(value.count, 200);
});
test("CLI rejects removed flags and invalid controls before any lookup", () => {
  for (const args of [
    ["--style", "calm"],
    ["--blend", "playful:0.3"],
    ["--blend=playful:0.3"],
    ["--exclude-registered"],
    ["--length", "15"],
    ["--seed", "2.5"],
    ["--count", "0"],
    ["--energy", "NaN"],
  ]) {
    const r = run(args);
    assert.equal(r.status, 1);
    assert.equal(r.stdout, "");
  }
});

test('CLI runs exported Settings JSON and explicit flags override it',()=>{
  const dir=mkdtempSync(join(tmpdir(),'bne-config-')),path=join(dir,'config.json');
  try {
    const config=readConfig({settings:{moodMix:{calm:.8,playful:.4},seed:'9007199254740993',length:7,weight:6.4,opening:'vowel'},checked:false,count:4,page:2});
    writeFileSync(path,JSON.stringify(config));
    const result=run(['--config',path]);assert.equal(result.status,0,result.stderr);
    assert.deepEqual(result.stdout.trim().split('\n'),generate(config.settings,4,2));
    const overridden=run(['--config',path,'--count','3','--seed','99','--explain']);
    assert.equal(overridden.status,0,overridden.stderr);
    const value=JSON.parse(overridden.stdout);assert.equal(value.count,3);assert.equal(value.settings.seed,'99');
    assert.equal(value.profile.weight,6.4);assert.equal(value.sources.weight,'explicit');assert.equal(value.checking,false);
    writeFileSync(path,JSON.stringify({settings:{unexpected:true}}));
    const bad=run(['--config',path]);assert.equal(bad.status,1);assert.equal(bad.stdout,'');
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('CLI help uses the product name and retains the bne command', () => {
  const result = run(['--help']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Names and feelings —/);
  assert.match(result.stdout, /bne \[options\]/);
});

test('CLI imports multiway moods, preserves dial overrides, and explicit mood replaces the mix',()=>{
  const dir=mkdtempSync(join(tmpdir(),'bne-moods-')),path=join(dir,'config.json');
  try {
    const config=readConfig({settings:{moodMix:{regal:1,zen:.5,island:.25},length:7,seed:'9007199254740993'},checked:false,count:4});
    writeFileSync(path,JSON.stringify(config));
    const result=run(['--config',path]);assert.equal(result.status,0,result.stderr);
    assert.deepEqual(result.stdout.trim().split('\n'),generate(config.settings,4));
    const overridden=run(['--config',path,'--mood','nordic']);assert.equal(overridden.status,0,overridden.stderr);
    assert.deepEqual(overridden.stdout.trim().split('\n'),generate({mood:'nordic',seed:config.settings.seed},4));
    const blend=run(['--config',path,'--mood','regal','--blend','zen:0.3']);
    assert.equal(blend.status,1);assert.match(blend.stderr,/--blend is no longer supported/);
    const judged=run(['judge','Lumoran','--config',path]);assert.equal(judged.status,0,judged.stderr);
    assert.equal(JSON.parse(judged.stdout).score,new MoodSpace(config.settings).judge('Lumoran')!.score);
    const judgeOverride=run(['judge','Lumoran','--config',path,'--mood','nordic']);assert.equal(judgeOverride.status,0,judgeOverride.stderr);
    assert.equal(JSON.parse(judgeOverride.stdout).score,new MoodSpace({moodMix:{nordic:1}}).judge('Lumoran')!.score);
    const explain=run(['--config',path,'--weight','8','--explain']);assert.equal(explain.status,0,explain.stderr);
    const info=JSON.parse(explain.stdout);assert.equal(info.profile.weight,8);assert.equal(info.sources.energy,'moodMix');
  } finally {rmSync(dir,{recursive:true,force:true});}
});
