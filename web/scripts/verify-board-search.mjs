import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
const errors=[];
let externalRequests=0;
try {
  await context.route('https://**/*',route=>{
    externalRequests++;
    const url=new URL(route.request().url());
    if(url.hostname==='rdap.verisign.com')return route.fulfill({status:404,contentType:'application/rdap+json',headers:{'access-control-allow-origin':'*'},body:'{"errorCode":404}'});
    if(['dns.google','cloudflare-dns.com'].includes(url.hostname))return route.fulfill({status:200,contentType:'application/dns-json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({Status:3,Question:[{name:url.searchParams.get('name'),type:2}]})});
    return route.abort();
  });
  await context.addInitScript(()=>{
    if(!localStorage.getItem('names-and-feelings.studio.v4'))localStorage.setItem('names-and-feelings.studio.v4',JSON.stringify({version:4,collections:[],savedIdentities:[],preferences:{autoLoad:false,randomOnStart:false}}));
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5195/');
  await page.waitForFunction(()=>!!window.bne);
  const settled=()=>page.waitForFunction(()=>document.querySelector('#results').dataset.count===String(bne.config().count)&&!bne.status().busy);
  const submit=async word=>{await page.locator('#board-reference').fill(word);await page.locator('.generate-button').click();};
  const tune=async section=>{
    if(!await page.locator('#composer-wrap').evaluate(el=>el.open))await page.locator('.composer-summary').click();
    if(section&&!await page.locator('#tune-'+section).evaluate(el=>el.open))await page.locator('#tune-'+section+' > summary').click();
  };
  // The example from Docs and a partial search cannot opt the visitor in.
  await page.evaluate(()=>bne.configure({settings:{moodMix:{calm:.8,regal:.4},length:7,seed:42},count:24}));
  assert.equal(await page.evaluate(()=>bne.config().checked), false);
  await page.evaluate(()=>bne.explore({settings:{mood:'calm',length:7,seed:42}}));
  await settled();
  assert.equal(await page.evaluate(()=>bne.history()[0].checked), false);
  assert.equal(externalRequests,0);
  await page.evaluate(()=>bne.configure({settings:{mood:'calm',length:7,seed:1234},checked:true}));
  await page.evaluate(()=>bne.configure({settings:{mood:'calm',length:7,seed:1234}}));
  assert.equal(await page.evaluate(()=>bne.config().checked), true);
  // Discover requests a fresh random seed. Pin only that draw so the
  // expected history record is deterministic across browser sessions.
  await page.evaluate(()=>{
    const getRandomValues=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=array=>{
      if(array instanceof Uint32Array && array.length===1){
        crypto.getRandomValues=getRandomValues;
        array[0]=5678;
        return array;
      }
      return getRandomValues(array);
    };
  });
  await submit('');await settled();
  const plain=await page.evaluate(()=>bne.history()[0]);
  assert.equal(plain.reference,undefined);assert.equal(plain.settings.seed,5678);
  assert.ok(externalRequests>0, "the fixture sees explicit domain checks");
  await submit('Lumora');
  await page.waitForFunction(()=>bne.history()[0].reference==='Lumora');await settled();
  const exact=await page.evaluate(()=>bne.history()[0]);
  assert.equal(exact.referenceInput,'Lumora');assert.equal(exact.checked,true);assert.equal(exact.filtered,true);
  await tune('sound');await page.locator('#letters').fill('7');await page.locator('#letters').press("Tab");
  assert.equal(await page.locator('#board-reference').inputValue(),'');
  await page.locator('#tune-search').click();await settled();
  assert.equal(await page.evaluate(()=>bne.history()[0].reference),undefined);
  assert.equal(await page.evaluate(id=>bne.history().find(c=>c.id===id).reference,exact.id),'Lumora');
  await submit('Claude');
  await page.waitForFunction(()=>bne.history()[0].referenceInput==='Claude');await settled();
  const corrected=await page.evaluate(()=>bne.history()[0]);
  const first=await page.evaluate(async()=>{const r=await bne.reverse('Claude');return r.results[0].word;});
  assert.equal(corrected.reference,first);
  assert.equal(await page.locator('#board-reference').inputValue(),first);
  assert.match(await page.locator('#board-search-status').innerText(),/Claude/);
  await page.locator('#undo-reference').click();assert.equal(await page.locator('#board-reference').inputValue(),'Claude');
  await page.evaluate(id=>bne.replay(id),corrected.id);await settled();
  const replay=await page.evaluate(()=>bne.history()[0]);
  assert.equal(replay.referenceInput,'Claude');assert.equal(replay.reference,first);
  assert.deepEqual(replay.settings,corrected.settings);assert.deepEqual(replay.items.map(i=>i.name),corrected.items.map(i=>i.name));
  // Every generation-parameter edit detaches the reference, including deep settings and console changes.
  const edits=[
    async()=>{await tune('moods');await page.locator('[data-mood="playful"]').click();},
    async()=>{await tune('sound');await page.locator('[data-tune-dial="weight"]').evaluate(el=>{el.value='8';el.dispatchEvent(new Event('input',{bubbles:true}));});},
    async()=>{await tune('shape');await page.locator('[data-tune-shape="ending"]').selectOption('open');},
    async()=>{await page.locator('.topbar [data-tab=settings]').click();await page.locator('#settings-count').evaluate(el=>el.closest('details').open=true);await page.locator('#settings-count').fill('48');await page.locator('#settings-count').press('Tab');},
    async()=>{await page.locator('.topbar [data-tab=settings]').click();await page.locator('#config-checked').uncheck();},
    async()=>{await page.locator('.topbar [data-tab=settings]').click();await page.locator('#config-seed').evaluate(el=>el.closest('details').open=true);await page.locator('#config-seed').fill('987');await page.locator('#config-seed').press('Tab');},
    async()=>page.evaluate(()=>bne.configure({...bne.config(),page:2})),
  ];
  for(const edit of edits){
    await page.evaluate(id=>bne.replay(id),corrected.id);await settled();
    await edit();assert.equal(await page.locator('#board-reference').inputValue(),'');
    assert.equal(await page.locator('#board-search-status').isVisible(),false);
  }
  assert.equal(await page.evaluate(()=>bne.flush()),true);
  await page.reload();await page.waitForFunction(()=>!!window.bne);
  assert.equal(await page.locator('#board-reference').inputValue(),'');
  // An in-flight reverse result must not override a subsequent parameter edit.
  const before=await page.evaluate(()=>bne.history().length);
  await page.evaluate(async()=>{const pending=bne.quickSearch('Claude');bne.configure({...bne.config(),settings:{mood:'calm',length:7,seed:987}});await pending;});
  assert.equal(await page.evaluate(()=>bne.history().length),before);
  assert.equal(await page.locator('#board-reference').inputValue(),'');
  await page.locator('.topbar [data-tab=settings]').click();await page.locator('#config-seed').evaluate(el=>el.closest('details').open=true);await page.locator('#config-seed').fill('not-a-seed');await page.locator('#config-seed').press('Tab');
  assert.equal(await page.locator('#config-seed').getAttribute('aria-invalid'),'true');
  assert.match(await page.locator('label:has(#config-seed) .field-error').innerText(),/integer/);
  await page.locator('#config-seed').fill('988');await page.locator('#config-seed').press('Tab');
  assert.equal(await page.locator('#tune-error').innerText(),'');
  // Import collisions preserve original queries even when the reference/config is the same.
  await page.evaluate(async id=>{const imported=bne.backup();imported.collections=[imported.collections.find(c=>c.id===id)];imported.collections[0].referenceInput='Clawd';await bne.importBackup(imported);},corrected.id);
  assert.ok(await page.evaluate(()=>bne.history().some(c=>c.referenceInput==='Clawd')));
  assert.ok(await page.evaluate(()=>bne.history().some(c=>c.referenceInput==='Claude')));
  await page.locator('.topbar [data-tab=settings]').click();
  await page.locator('#history-query').fill('Claude');
  assert.equal(await page.locator(`[data-history-open="${corrected.id}"]`).count(),1);
  assert.match(await page.locator('#history-list').innerText(),/Claude →/);
  await page.locator('#history-query').fill('5678');
  assert.equal(await page.locator(`[data-history-open="${plain.id}"]`).count(),1);
  assert.match(await page.locator('#history-list').innerText(),/seed 5678/);
  await page.locator('.brand').click();await settled();
  assert.equal(await page.locator('#board-reference').inputValue(),'');
  assert.equal(await page.evaluate(()=>bne.history()[0].reference),undefined);
  await page.evaluate(()=>bne.preferences({randomOnStart:true}));assert.equal(await page.evaluate(()=>bne.flush()),true);
  await page.reload();await page.waitForFunction(()=>!!window.bne);await settled();
  assert.equal(await page.locator('#board-reference').inputValue(),'');
  assert.equal(await page.evaluate(()=>bne.history()[0].checked),true);
  // Every preset has equal selection and weight controls; no separate styles.
  await page.evaluate(()=>bne.configure({settings:{moodMix:{calm:1},length:7,seed:321},checked:false}));
  await tune('moods');
  assert.equal(await page.locator('[data-mood]').count(),15);
  assert.equal(await page.locator('[data-style], #recipe-blend, #apply-blend').count(),0);
  for(const mood of ['airy','lyrical','playful','bold','grounded','crisp','round','regal','zen','nordic','future','mystic','island','strange']){
    await page.locator(`[data-mood="${mood}"]`).click();
    assert.ok(await page.evaluate(m=>bne.config().settings.moodMix[m]>0,mood));
    assert.equal(await page.locator(`[data-mix="${mood}"]`).count(),1);
  }
  assert.equal(await page.locator('[data-mood][aria-pressed=true]').count(),15);
  await page.locator('[data-mix="regal"]').evaluate(el=>{el.value='40';el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await page.evaluate(()=>bne.config().settings.moodMix.regal),.4);
  const allMoodsConfig=await page.evaluate(()=>bne.config());
  await page.evaluate(()=>bne.configure({...bne.config(),settings:{moodMix:{regal:1,zen:0},seed:321,length:7}}));
  await page.locator('[data-mood="regal"]').click();
  assert.equal(await page.evaluate(()=>bne.config().settings.moodMix.regal),1);
  await page.locator('[data-mix="regal"]').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await page.evaluate(()=>bne.config().settings.moodMix.regal),.05);
  assert.equal(await page.locator('[data-mood="zen"]').getAttribute('aria-pressed'),'false');
  await page.locator('[data-mood="zen"]').click();
  assert.equal(await page.locator('[data-mood="zen"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-mix="zen"]').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await page.locator('[data-mood="zen"]').getAttribute('aria-pressed'),'false');
  await page.locator('[data-mix="zen"]').dispatchEvent('change');
  assert.equal(await page.locator('#mix-controls input').count(),1);
  assert.equal(await page.evaluate(()=>bne.config().settings.moodMix.zen),undefined);
  await page.evaluate(config=>bne.configure(config),allMoodsConfig);
  // Keep all selected moods, raw weights, and the exact seed through preset, JSON, reload and replay.
  await page.locator('#tune-search').click();await settled();
  const mixed=await page.evaluate(()=>bne.history()[0]);
  await page.evaluate(()=>bne.savePreset('All fifteen'));
  await page.evaluate(()=>bne.configure(JSON.parse(JSON.stringify(bne.config()))));
  await page.evaluate(id=>bne.replay(id),mixed.id);await settled();
  assert.deepEqual(await page.evaluate(()=>bne.history()[0].items.map(i=>i.name)),mixed.items.map(i=>i.name));
  assert.deepEqual(await page.evaluate(()=>bne.presets().find(p=>p.name==='All fifteen').config.settings),mixed.settings);
  assert.equal(await page.locator('#composer-wrap #available, #composer-wrap #batch, #composer-wrap #tune-seed').count(),0);
  await page.locator('.topbar [data-tab=settings]').click();await page.locator('#settings-random').uncheck();
  const historyCount=await page.evaluate(()=>bne.history().length), config=await page.evaluate(()=>bne.config());
  assert.equal(await page.evaluate(()=>bne.flush()),true);
  await page.reload();await page.waitForFunction(()=>!!window.bne);
  assert.equal(await page.evaluate(()=>bne.history().length),historyCount);assert.deepEqual(await page.evaluate(()=>bne.config()),config);
  assert.equal(await page.locator('footer, #about-dialog').count(),0);
  // Mouse clicks do not leave an input-shaped focus box; keyboard users keep a capsule focus ring.
  await page.locator('#board-reference').click();
  assert.equal(await page.locator('#board-reference').evaluate(el=>getComputedStyle(el).outlineStyle),'none');
  assert.equal(await page.locator('#generate-form').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
  await page.locator('.generate-button').click();await settled();
  assert.equal(await page.locator('.generate-button').evaluate(el=>el.matches(':focus-visible')),false);
  // Overflow counts and all folded summaries represent the current configuration.
  await page.evaluate(()=>bne.configure({settings:{moodMix:{regal:.8,zen:.4,island:.3,strange:.2},length:7,seed:1234,weight:8,energy:4,novelty:5,syllables:3,opening:'consonant',ending:'open'},count:48,page:2}));
  const axe=[];
  await mkdir('docs/v2/screenshots',{recursive:true});
  for(const width of [1280,768,390,320]){
    await page.setViewportSize({width,height:900});await page.evaluate(()=>scrollTo(0,0));
    await page.waitForTimeout(150);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow at ${width}`);
    const overflow=page.locator('[data-overflow]');
    assert.equal(await overflow.innerText(),'+'+await page.locator('#configuration-chips [data-section][hidden]').count());
    await overflow.click();assert.equal(await page.locator('#composer-wrap').evaluate(el=>el.open),true);
    for(const fold of ['moods','shape','sound'])assert.ok((await page.locator('#tune-'+fold+'-value').innerText()).length>0);
    const rect=await page.locator('.composer-panel').boundingBox();
    assert.ok(rect.x>=0&&rect.x+rect.width<=width+1,`Tune bounds at ${width}`);
    if(width===1280||width===390)await page.screenshot({path:`docs/v2/screenshots/board-tune-${width}.png`});
    if(width===1280||width===390)axe.push(...(await new AxeBuilder({page}).analyze()).violations.map(v=>({width,id:v.id,nodes:v.nodes.map(n=>n.target)})));
    await page.locator('.composer-summary').press('Escape');
    assert.equal(await page.locator('#composer-wrap').evaluate(el=>el.open),false);
    if(width===1280||width===390)await page.screenshot({path:`docs/v2/screenshots/board-search-${width}.png`});
  }
  assert.deepEqual(axe,[]);assert.deepEqual(errors,[]);
  await writeFile('docs/v2/board-search-verification.json',JSON.stringify({passed:true,widths:[1280,768,390,320],history:true,referenceClearing:true,correction:true,axe,errors},null,2));
  console.log('Home search, correction, reference clearing, history, responsive Tune and accessibility passed.');
} finally {await browser.close();}
