import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { root, digest } from './identity-pilot.mjs';
import { contrast, colorCharacter } from '../../core/palette.ts';

const manifest=JSON.parse(await readFile(`${root}/manifest.json`,'utf8'));
const {sha256,...frozen}=manifest;assert.equal(digest(frozen),sha256,'Sampling manifest changed');
const fonts=JSON.parse(await readFile('core/font-library.json','utf8'));
const metrics=JSON.parse(await readFile(`${root}/font-metrics.json`,'utf8'));
const typeIds={R:'fredoka',G:'barlow-condensed',S:'eb-garamond',M:'ibm-plex-mono'};
const types=Object.fromEntries(Object.entries(typeIds).map(([k,id])=>[k,{...fonts.find(f=>f.id===id),body:'Inter'}]));

// Controlled stimuli only: matched OKLCH roles isolate hue from tone/chroma.
// These are not a proposed production palette generator or sound-to-hue mapping.
function linear(l,c,h) {
  const a=c*Math.cos(h*Math.PI/180),b=c*Math.sin(h*Math.PI/180);
  const L=(l+.3963377774*a+.2158037573*b)**3,M=(l-.1055613458*a-.0638541728*b)**3,S=(l-.0894841775*a-1.291485548*b)**3;
  return [4.0767416621*L-3.3077115913*M+.2309699292*S,-1.2684380046*L+2.6097574011*M-.3413193965*S,-.0041960863*L-.7034186147*M+1.707614701*S];
}
function matched(l,c) {
  while(![50,260].every(h=>linear(l,c,h).every(v=>v>=0&&v<=1)))c*=.95;
  return Object.fromEntries([['O',50],['B',260]].map(([key,h])=>[key,'#'+linear(l,c,h).map(v=>Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)).toString(16).padStart(2,'0')).join('').toUpperCase()]));
}
const roles={paper:matched(.965,.018),ink:matched(.29,.045),accent:matched(.72,.12),support:matched(.87,.045),deepSupport:matched(.42,.055)};
const palettes={};
for(const structure of ['L','D'])for(const hue of ['O','B']) {
  const canvas=structure==='L'?roles.paper[hue]:roles.ink[hue],ink=structure==='L'?roles.ink[hue]:roles.paper[hue];
  const accent=roles.accent[hue],support=structure==='L'?roles.support[hue]:roles.deepSupport[hue];
  palettes[structure+hue]={canvas,ink,accent,support,onAccent:roles.ink[hue],onSupport:structure==='L'?roles.ink[hue]:roles.paper[hue]};
}
const neutral={canvas:'#F6F4EF',ink:'#252525',accent:'#E9E6DE',support:'#D7D3C9',onAccent:'#252525',onSupport:'#252525'};
for(const p of Object.values(palettes))for(const [fg,bg] of [[p.ink,p.canvas],[p.onAccent,p.accent],[p.onSupport,p.support]])assert.ok(contrast(fg,bg)>=4.5,`${fg}/${bg}`);
for(const structure of ['L','D'])for(const role of ['canvas','ink','accent','support']) {
  const a=colorCharacter(palettes[structure+'O'][role]),b=colorCharacter(palettes[structure+'B'][role]);
  assert.ok(Math.abs(a.lightness-b.lightness)<.004);assert.ok(Math.abs(a.chroma-b.chroma)<.012);
}
const order=(xs,n,reverse=false)=>{const a=[...xs.slice(n%xs.length),...xs.slice(0,n%xs.length)];return reverse?a.reverse():a;};
const trials=[];
for(const factor of ['type','palette'])for(let i=0;i<manifest.names.length;i++) {
  const n=manifest.names[i],codes=order(factor==='type'?Object.keys(types):Object.keys(palettes),i,i%3===0);
  trials.push({id:`${factor}-${n.id}`,nameId:n.id,name:n.name,phones:n.descriptor.phones,factor,
    options:codes.map((code,k)=>({letter:'ABCD'[k],code,font:factor==='type'?types[code]:fonts.find(f=>f.id==='open'),palette:factor==='type'?neutral:palettes[code]}))});
}
// Fixed reversed-order repeats, kept outside the first-pass sheets.
const repeats=trials.filter(t=>['type-N03','type-N11','palette-N16','palette-N22'].includes(t.id)).map(t=>({...t,id:t.id+'-repeat',options:[...t.options].reverse().map((o,i)=>({...o,letter:'ABCD'[i]}))}));
let predictions=[];
try {predictions=JSON.parse(await readFile(`${root}/predictions.json`,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
const catalog={version:1,types,palettes,neutral,measurement:'Hue pairs share OKLCH lightness/chroma per role, within 8-bit conversion tolerance. Pale/deep conditions exchange canvas and ink roles; type screens use a neutral canvas. All pilot type specimens share Inter body text.',trials:[...trials,...repeats]};
const catalogueHash=digest(catalog);
const cataloguePath=`${root}/catalogue.json`;
try {const old=JSON.parse(await readFile(cataloguePath,'utf8'));assert.equal(old.sha256,catalogueHash,'Catalogue or trial order changed after freeze');}catch(e){if(e.code!=='ENOENT')throw e;}
await writeFile(cataloguePath,JSON.stringify({...catalog,sha256:catalogueHash},null,2)+'\n');

let fontCss='';
for(const file of ['web/src/style.css','web/src/studio.css','web/src/font-library.css'])for(let block of (await readFile(file,'utf8')).match(/@font-face\s*\{[^}]*\}/g)??[]) {
  const url=block.match(/url\(["']?\.\/fonts\/([^"')]+)/);if(!url)continue;
  const bytes=await readFile(`web/src/fonts/${url[1]}`);
  block=block.replace(url[0],`url("data:font/woff2;base64,${bytes.toString('base64')}`);
  // Preserve the closing quote/parenthesis from the original declaration.
  fontCss+=block+'\n';
}
const data={manifest,fonts,metrics,catalog,predictions,catalogueHash};
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Name & form — matching pilot</title><style>
${fontCss}
*{box-sizing:border-box}body{margin:0;background:#f7f6f2;color:#252525;font:14px Inter,system-ui,sans-serif}button,select{font:inherit}button{cursor:pointer}header{padding:22px 32px;border-bottom:1px solid #dedcd6;display:flex;align-items:center;justify-content:space-between;gap:16px}h1{font-size:18px;margin:0;font-weight:600}.subtitle{color:#62605b;margin:6px 0 0;line-height:1.5}nav{display:flex;gap:6px}button,select{border:1px solid #cbc8bf;border-radius:24px;background:transparent;padding:10px 16px;color:inherit}button:hover{background:#ece9e1}button:focus-visible,select:focus-visible{outline:3px solid #315bbb;outline-offset:3px}button[aria-pressed=true]{background:#252525;color:white;border-color:#252525}main{padding:28px 32px;max-width:1600px;margin:auto}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.choice{padding:0;border:0;background:transparent;text-align:left;border-radius:14px;min-width:0}.choice:hover{background:transparent}.choice[aria-pressed=true]{background:transparent;color:inherit;outline:3px solid #252525;outline-offset:4px}.card{border-radius:13px;overflow:hidden;height:228px;background:var(--canvas);color:var(--ink);position:relative}.wordarea{height:72%;display:flex;flex-direction:column;justify-content:center;padding:20px 22px;gap:12px}.word{font-family:var(--face);font-weight:var(--weight);font-size:var(--size);line-height:1;white-space:nowrap;font-variant-ligatures:none;font-synthesis:none;letter-spacing:0}.copy{font:12px Inter;line-height:1.5;opacity:.9}.band{height:28%;display:flex}.accent{width:75%;background:var(--accent);color:var(--onaccent);padding:14px 22px;font-size:11px;display:flex;align-items:center}.support{width:25%;background:var(--support)}.label{font:12px Inter;margin:9px 3px 4px;color:#52504b}.trial{margin:0 0 24px}.trial h2{font-size:16px;line-height:1.4;margin:0 0 12px}.phones{font:11px ui-monospace,monospace;font-weight:400;color:#6a6760;margin-left:12px}.actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:24px}.spacer{flex:1}.note{font-size:12px;color:#68645e;line-height:1.6;max-width:720px;margin-top:24px}.board .card{height:245px}.board .label{margin-bottom:16px}#status{font-size:12px;min-height:18px;margin:12px 0;color:#57534d}.sheet main{max-width:none;padding:18px}.sheet header{padding:16px 20px}.sheet .card{height:166px}.sheet .wordarea{padding:13px 18px;gap:9px}.sheet .copy{font-size:11px}.sheet .accent{font-size:10px;padding:9px 18px}.sheet .trial{margin-bottom:20px}.sheet .word{font-size:calc(var(--size)*.82)}.sheet .label{margin-top:6px}.sheet nav,.sheet .actions,.sheet .note,#status:empty{display:none}
@media(max-width:700px){header{padding:18px;align-items:flex-start;flex-direction:column}main{padding:22px 18px}.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.card,.board .card{height:190px}.wordarea,.sheet .wordarea{padding:12px}.word,.sheet .word{font-size:calc(var(--size)*.57)}.copy{font-size:10px}.accent{padding:10px 12px;font-size:10px}.phones{display:block;margin:4px 0 0}.actions button{padding:9px 12px}}
</style><header><div><h1>Name & form</h1><p class="subtitle" id="subtitle">A small comparison of words, type and color.</p></div><nav><button data-view="compare">Compare</button><button data-view="board">Board</button><button id="export">Export choices</button></nav></header><main id="main"></main><script type="application/json" id="data">${JSON.stringify(data).replace(/</g,'\\u003c')}</script><script>
const D=JSON.parse(document.querySelector('#data').textContent),params=new URLSearchParams(location.search),key='bne.matching-pilot.'+D.manifest.sha256;
let answers={};try{answers=JSON.parse(localStorage.getItem(key)||'{}')}catch{}let index=0,view=params.get('view')||'compare';const all=D.catalog.trials;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function card(name,font,palette,label){const cap=D.metrics[font.id]?.cap||.7,size=Math.min(54,36/cap);return '<div class="card" style="--canvas:'+palette.canvas+';--ink:'+palette.ink+';--accent:'+palette.accent+';--support:'+palette.support+';--onaccent:'+palette.onAccent+';--face:\\''+esc(font.display)+'\\';--weight:'+font.weight+';--size:'+size+'px"><div class="wordarea"><div class="word">'+esc(name)+'</div><div class="copy">An idea taking shape.</div></div><div class="band"><div class="accent">'+esc(name.toLowerCase())+'.com</div><div class="support"></div></div></div><div class="label">'+esc(label)+'</div>'}
function trial(t,interactive){return '<section class="trial" data-trial="'+t.id+'"><h2>'+esc(t.name)+' <span class="phones">'+esc(t.phones.join(' '))+'</span></h2><div class="grid">'+t.options.map(o=>interactive?'<button class="choice" data-answer="'+o.letter+'" aria-label="Choose '+o.letter+' for '+esc(t.name)+'" aria-pressed="'+(answers[t.id]?.choice===o.letter)+'">'+card(t.name,o.font,o.palette,o.letter)+'</button>':'<div>'+card(t.name,o.font,o.palette,o.letter)+'</div>').join('')+'</div></section>'}
function render(){document.body.classList.toggle('sheet',params.has('sheet'));for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===view));const main=document.querySelector('#main');if(params.has('sheet')){const factor=params.get('sheet'),start=Number(params.get('start')||0);const batch=factor==='repeat'?all.filter(t=>t.id.endsWith('repeat')):all.filter(t=>t.factor===factor&&!t.id.endsWith('repeat')).slice(start,start+6);main.innerHTML=batch.map(t=>trial(t,false)).join('');document.querySelector('#subtitle').textContent=(factor==='type'?'Which type suits each name?':factor==='palette'?'Which color treatment suits each name?':'A second comparison')+' — choose A–D, equal, or none.';return;}
if(view==='board'){document.querySelector('#subtitle').textContent='Candidate treatments. Colors and fonts remain a proposal.';main.innerHTML='<div class="actions" style="margin-top:0;margin-bottom:22px"><label>Show <select id="board-version"><option value="proposal">Proposed</option><option value="baseline">Current app</option></select></label></div><div class="grid board" id="board"></div><p class="note">24 fresh names passed the .com lookup at the recorded time. Availability can change. Tied candidates use a fixed catalogue order, not a variety rule.</p>';drawBoard('proposal');return;}
const t=all[index];document.querySelector('#subtitle').textContent=(t.factor==='type'?'Which type suits this name?':'Which color treatment suits this name?')+' '+(index+1)+' / '+all.length;main.innerHTML=trial(t,true)+'<div class="actions"><button data-answer="equal">Equal fit</button><button data-answer="none">None fit</button><span class="spacer"></span><button id="back">Back</button><button id="next">Next →</button></div><p id="status" aria-live="polite">'+(answers[t.id]?'Saved: '+esc(answers[t.id].choice):'')+'</p><p class="note">Choose by the word itself. Your choices stay in this browser and are separate from saved brands. “Export choices” downloads them. No model runs here.</p>';}
function drawBoard(version){document.querySelector('#board').innerHTML=D.manifest.names.map(n=>{const pred=D.predictions.find(p=>p.id===n.id);let font,palette;if(version==='baseline'||!pred){font=D.fonts.find(f=>f.id===n.baseline.fontId);palette=n.baseline.palette;}else{font=D.catalog.types[pred.type[0]];palette=D.catalog.palettes[pred.structure[0]+pred.hue[0]];}return '<article>'+card(n.name,font,palette,n.name.toLowerCase()+'.com')+'</article>'}).join('');}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.view){view=b.dataset.view;render();}if(b.dataset.answer){answers[all[index].id]={choice:b.dataset.answer,at:new Date().toISOString()};try{localStorage.setItem(key,JSON.stringify(answers));render();}catch{document.querySelector('#status').textContent='Storage unavailable. Export to keep these choices.';}}if(b.id==='next'){index=Math.min(all.length-1,index+1);render();}if(b.id==='back'){index=Math.max(0,index-1);render();}if(b.id==='export'){const blob=new Blob([JSON.stringify({manifest:D.manifest.sha256,catalogue:D.catalogueHash,answers},null,2)],{type:'application/json'}),a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='name-form-choices.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}});document.addEventListener('change',e=>{if(e.target.id==='board-version')drawBoard(e.target.value)});render();
</script></html>`;
await writeFile(`${root}/index.html`,html);
await mkdir(`${root}/images`,{recursive:true});
if(process.argv.includes('--render')) {
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try {
    const context=await browser.newContext({viewport:{width:1320,height:1100}}),page=await context.newPage(),errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
    const baseUrl='file://'+process.cwd()+'/'+root+'/index.html';
    for(const factor of ['type','palette'])for(let start=0;start<24;start+=6) {
      await page.goto(baseUrl+'?sheet='+factor+'&start='+start);await page.evaluate(()=>document.fonts.ready);
      assert.equal(await page.locator('.trial').count(),6);
      assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.word')].every(e=>e.scrollWidth<=e.clientWidth+1)),'Wordmark overflow');
      await page.screenshot({path:root+'/images/'+factor+'-'+(start/6+1)+'.png',fullPage:true});
    }
    await page.goto(baseUrl+'?sheet=repeat');await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:root+'/images/repeat.png',fullPage:true});
    await page.goto(baseUrl);await page.locator('[data-answer=A]').click();await page.reload();assert.equal(await page.locator('[data-answer=A]').getAttribute('aria-pressed'),'true');
    const accessibility=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(accessibility.violations,[]);
    const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();const download=await downloadPromise;
    const exported=JSON.parse(await readFile(await download.path(),'utf8'));assert.equal(exported.manifest,sha256);assert.equal(exported.answers['type-N01'].choice,'A');
    await page.locator('#next').click();assert.match(await page.locator('#subtitle').textContent(),/2 \/ 52/);
    await page.locator('[data-view=board]').click();assert.equal(await page.locator('.board article').count(),24);
    await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:root+'/images/board.png',fullPage:true});
    const mobile=await context.newPage();await mobile.setViewportSize({width:390,height:844});await mobile.goto(baseUrl+'?view=board');await mobile.evaluate(()=>document.fonts.ready);
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile overflow');
    const clipped=await mobile.locator('.word').evaluateAll(es=>es.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent));assert.deepEqual(clipped,[],'Mobile wordmark clipping');
    await mobile.screenshot({path:root+'/images/mobile.png'});
    for(let start=0;start<24;start+=6){await mobile.goto(baseUrl+'?sheet=type&start='+start);await mobile.evaluate(()=>document.fonts.ready);assert.ok(await mobile.locator('.word').evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)),'Mobile type specimen clipping');}
    await mobile.close();assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    // Load every used font explicitly, so fallback rendering cannot pass unnoticed.
    const used=[...Object.values(types),...manifest.names.map(n=>fonts.find(f=>f.id===n.baseline.fontId))];
    const loaded=await page.evaluate(async fs=>Promise.all(fs.map(async f=>({font:f.display,loaded:(await document.fonts.load(f.weight+' 36px "'+f.display+'"')).some(x=>x.status==='loaded')}))),used);
    assert.ok(loaded.every(x=>x.loaded),JSON.stringify(loaded.filter(x=>!x.loaded)));
    await writeFile(`${root}/verification.json`,JSON.stringify({at:new Date().toISOString(),manifest:sha256,catalogue:catalogueHash,contrastPassed:true,matchedHueCoordinates:true,desktopMobile:true,persistedChoice:true,exportedChoice:true,axeViolations:accessibility.violations,network,loaded,errors},null,2)+'\n');
  } finally {await browser.close();}
}
console.log('Pilot catalogue frozen; self-contained review page written.');
