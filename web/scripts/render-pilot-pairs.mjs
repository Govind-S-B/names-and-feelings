import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { root, digest } from './identity-pilot.mjs';
const m=JSON.parse(await readFile(`${root}/manifest.json`,'utf8')),c=JSON.parse(await readFile(`${root}/catalogue.json`,'utf8')),p=JSON.parse(await readFile(`${root}/predictions.json`,'utf8'));
const fonts=JSON.parse(await readFile('core/font-library.json','utf8')),metrics=JSON.parse(await readFile(`${root}/font-metrics.json`,'utf8'));
const proposal=n=>{const x=p.find(x=>x.id===n.id);return {font:c.types[x.type[0]],palette:c.palettes[x.structure[0]+x.hue[0]]};};
const current=n=>({font:fonts.find(f=>f.id===n.baseline.fontId),palette:n.baseline.palette});
const same=(a,b)=>a.font.id===b.font.id&&['canvas','ink','accent','support'].every(k=>a.palette[k]===b.palette[k]);
const pairs=[[0,1],[2,3],[6,7],[12,13],[18,19],[20,21],[4,9],[5,10],[8,14],[11,15],[16,22],[17,23]];
assert.equal(new Set(pairs.flat()).size,24);
const swaps=pairs.map(([a,b],i)=>{
  const names=[m.names[a],m.names[b]],t=names.map(proposal),intended=names.map((n,k)=>({name:n.name,...t[k]})),swapped=names.map((n,k)=>({name:n.name,...t[1-k]}));
  return {id:`S${String(i+1).padStart(2,'0')}`,scope:i<6?'within':'across',identical:same(t[0],t[1]),intendedSide:i%2?'B':'A',names:names.map(n=>n.id),sides:i%2?[swapped,intended]:[intended,swapped]};
});
const comparisons=m.names.map((n,i)=>{const a={name:n.name,...proposal(n)},b={name:n.name,...current(n)};return {id:`C${String(i+1).padStart(2,'0')}`,nameId:n.id,proposalSide:i%2?'A':'B',sides:i%2?[[a],[b]]:[[b],[a]]};});
const record={manifest:m.sha256,catalogue:c.sha256,predictions:digest(p),swaps,comparisons};
try {const old=JSON.parse(await readFile(`${root}/pair-manifest.json`,'utf8'));assert.equal(old.sha256,digest(record),'Pairing experiment changed');}catch(e){if(e.code!=='ENOENT')throw e;}
await writeFile(`${root}/pair-manifest.json`,JSON.stringify({...record,sha256:digest(record)},null,2)+'\n');
const style=(await readFile(`${root}/index.html`,'utf8')).match(/<style>([\s\S]*?)<\/style>/)[1];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function card(x){const f=x.font,p=x.palette,cap=metrics[f.id]?.cap||.7;return `<div class="card" style="--canvas:${p.canvas};--ink:${p.ink};--accent:${p.accent};--support:${p.support};--onaccent:${p.onAccent};--face:'${esc(f.display)}';--weight:${f.weight};--size:${Math.min(54,36/cap)}px"><div class="wordarea"><div class="word">${esc(x.name)}</div><div class="copy">An idea taking shape.</div></div><div class="band"><div class="accent">${x.name.toLowerCase()}.com</div><div class="support"></div></div></div>`;}
for(const kind of ['swaps','comparisons']) {
  const entries=record[kind],size=kind==='swaps'?3:6;
  for(let start=0;start<entries.length;start+=size){const batch=entries.slice(start,start+size);await writeFile(`${root}/${kind}-${start/size+1}.html`,`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Word & treatment comparison</title><style>${style}.pair{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:30px}.side{min-width:0}.side .cards{display:grid;grid-template-columns:repeat(${kind==='swaps'?2:1},minmax(0,1fr));gap:10px}.side h3{font:13px Inter;margin:0 0 10px}.pair h2{grid-column:1/-1;font:600 15px Inter;margin:0 0 -10px}.card{height:${kind==='swaps'?220:180}px}.wordarea{padding:16px 18px}.accent{padding:10px 18px}.word{font-size:calc(var(--size)*.9)}</style><header><div><h1>${kind==='swaps'?'Which pairing fits the names?':'Which treatment fits the name?'}</h1><p class="subtitle">Choose A, B, equal, or neither. Judge the word-specific fit.</p></div></header><main>${batch.map(x=>`<section class="pair"><h2>${x.id} · ${x.sides[0].map(y=>esc(y.name)).join(' / ')}</h2>${x.sides.map((side,k)=>`<div class="side"><h3>${'AB'[k]}</h3><div class="cards">${side.map(card).join('')}</div></div>`).join('')}</section>`).join('')}</main></html>`);}
}
if(process.argv.includes('--render')) {
  const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try{const context=await b.newContext({viewport:{width:1320,height:1100}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    for(const kind of ['swaps','comparisons'])for(let i=1;i<=4;i++){
      await page.goto('file://'+process.cwd()+'/'+root+'/'+kind+'-'+i+'.html');await page.evaluate(()=>document.fonts.ready);
      assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.word')].every(e=>e.scrollWidth<=e.clientWidth+1)));
      await page.screenshot({path:`${root}/images/${kind}-${i}.png`,fullPage:true});
    }assert.deepEqual(errors,[]);
  }finally{await b.close();}
}
console.log('12 swap comparisons (including identical controls), 24 baseline comparisons frozen.');
