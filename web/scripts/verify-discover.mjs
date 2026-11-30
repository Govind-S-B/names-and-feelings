import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  let checkGate;
  await context.route('https://**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='rdap.verisign.com' && checkGate)await checkGate;
    if(url.hostname==='rdap.verisign.com')return route.fulfill({status:404,contentType:'application/rdap+json',headers:{'access-control-allow-origin':'*'},body:'{"errorCode":404}'});
    if(['dns.google','cloudflare-dns.com'].includes(url.hostname))return route.fulfill({status:200,contentType:'application/dns-json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({Status:3,Question:[{name:url.searchParams.get('name'),type:2}]})});
    return route.abort();
  });
  await context.addInitScript(()=>localStorage.setItem('names-and-feelings.studio.v3',JSON.stringify({version:3,collections:[],feedback:{},interpretations:{},savedIdentities:[],preferences:{autoLoad:false,randomOnStart:false}})));
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5197/');
  await page.waitForFunction(()=>!!window.bne);
  assert.equal(await page.title(),'Names and feelings');
  assert.equal(await page.locator('.brand').innerText(),'names and feelings');
  assert.equal(await page.locator('meta[name="application-name"]').getAttribute('content'),'names and feelings');
  const button=page.getByRole('button',{name:'Discover',exact:true});
  assert.equal(await button.count(),1);
  assert.equal(await button.locator('svg[aria-hidden=true]').count(),1);
  const input=page.getByRole('searchbox',{name:'Optional reference name'});
  const settled=()=>page.waitForFunction(()=>document.querySelector('#results').dataset.count===String(bne.config().count)&&!bne.status().busy);
  await page.evaluate(()=>bne.configure({settings:{mood:'calm',length:7,seed:1234},checked:true}));
  await button.click();await settled();
  const plain=await page.evaluate(()=>bne.history()[0]);
  assert.equal(plain.reference,undefined);assert.equal(plain.settings.seed,1234);
  await button.click();await settled();
  const repeatPlain=await page.evaluate(()=>bne.history()[0]);
  assert.notEqual(repeatPlain.settings.seed,plain.settings.seed);
  assert.deepEqual({...repeatPlain.settings,seed:plain.settings.seed},plain.settings);
  assert.notDeepEqual(repeatPlain.items.map(i=>i.name),plain.items.map(i=>i.name));
  // Applying even the same explicit seed/config is a deliberate edit.
  await page.evaluate(config=>bne.configure(config),await page.evaluate(()=>bne.config()));
  await button.click();await settled();
  assert.equal(await page.evaluate(()=>bne.history()[0].settings.seed),repeatPlain.settings.seed);
  await input.fill('Lumora');await button.click();await page.waitForFunction(()=>bne.history()[0].reference==='Lumora');await settled();
  const reference=await page.evaluate(()=>bne.history()[0]);
  assert.equal(reference.reference,'Lumora');assert.equal(reference.referenceInput,'Lumora');
  await button.click();await settled();
  const repeatReference=await page.evaluate(()=>bne.history()[0]);
  assert.notEqual(repeatReference.settings.seed,reference.settings.seed);
  assert.notDeepEqual(repeatReference.items.map(i=>i.name),reference.items.map(i=>i.name));
  assert.deepEqual({...repeatReference.settings,seed:reference.settings.seed},reference.settings);
  assert.equal(repeatReference.reference,reference.reference);assert.equal(repeatReference.referenceInput,reference.referenceInput);
  await page.evaluate(id=>bne.replay(id),reference.id);await settled();
  assert.deepEqual(await page.evaluate(()=>bne.history()[0].items.map(i=>i.name)),reference.items.map(i=>i.name));
  await page.evaluate(()=>bne.configure({settings:{mood:'calm',length:7,seed:5678},checked:true}));
  await input.focus();await input.press('Enter');await settled();
  assert.equal(await page.evaluate(()=>bne.history()[0].settings.seed),5678);
  await input.fill('Lumora');await input.press('Enter');await page.waitForFunction(()=>bne.history()[0].reference==='Lumora');await settled();
  assert.equal(await page.evaluate(()=>bne.history()[0].reference),'Lumora');
  // Explicit history replay reproduces the saved seed and names.
  await page.evaluate(id=>bne.replay(id),plain.id);await settled();
  const replay=await page.evaluate(()=>bne.history()[0]);
  assert.deepEqual(replay.settings,plain.settings);
  assert.deepEqual(replay.items.map(i=>i.name),plain.items.map(i=>i.name));
  // A replay/configuration application honors its seed on the first Discover.
  await button.click();await settled();
  assert.equal(await page.evaluate(()=>bne.history()[0].settings.seed),plain.settings.seed);
  await button.click();await settled();
  assert.notEqual(await page.evaluate(()=>bne.history()[0].settings.seed),plain.settings.seed);
  // The latest rapid reference submission wins without creating stale history.
  const historyCount=await page.evaluate(()=>bne.history().length);
  await page.evaluate(()=>{
    const input=document.querySelector('#board-reference'),form=document.querySelector('#generate-form');
    input.value='Claude';form.requestSubmit();
    input.value='Lumora';input.dispatchEvent(new Event('input'));form.requestSubmit();
  });
  await page.waitForFunction(count=>bne.history().length===count+1 && bne.history()[0].reference==='Lumora',historyCount);await settled();
  assert.equal(await page.evaluate(()=>bne.history().length),historyCount+1);
  // Configuration edits also cancel an in-flight reference submission.
  await page.evaluate(()=>{
    document.querySelector('#board-reference').value='Claude';document.querySelector('#generate-form').requestSubmit();
    bne.configure({settings:{mood:'calm',length:7,seed:2468},checked:true});
  });
  await button.click();await settled();
  assert.equal(await page.evaluate(()=>bne.history()[0].settings.seed),2468);
  assert.equal(await page.evaluate(()=>bne.history()[0].reference),undefined);
  await input.fill('Claude');await button.click();
  await page.waitForFunction(()=>bne.history()[0].referenceInput==='Claude');await settled();
  const corrected=await page.evaluate(()=>bne.history()[0]);
  await button.click();await settled();
  const correctedRepeat=await page.evaluate(()=>bne.history()[0]);
  assert.equal(correctedRepeat.reference,corrected.reference);assert.equal(correctedRepeat.referenceInput,'Claude');
  assert.notEqual(correctedRepeat.settings.seed,corrected.settings.seed);
  // A pending registry lookup must not lock Discover or leak results into its replacement.
  let releaseChecks;
  checkGate=new Promise(resolve=>{releaseChecks=resolve;});
  await page.evaluate(()=>bne.configure({settings:{moodMix:{regal:1,zen:.4},length:7,seed:87654321},checked:true,refresh:true}));
  await button.click();
  await page.waitForFunction(()=>bne.status().busy);
  const pending=await page.evaluate(()=>bne.history()[0]);
  assert.equal(await button.isEnabled(),true);
  await button.click();
  const replacement=await page.evaluate(()=>bne.history()[0]);
  assert.notEqual(replacement.id,pending.id);
  assert.notEqual(replacement.settings.seed,pending.settings.seed);
  assert.equal(await button.isEnabled(),true);
  checkGate=undefined;releaseChecks();await settled();
  assert.deepEqual(await page.evaluate(id=>bne.history().find(c=>c.id===id).items,pending.id),pending.items);
  assert.equal(await page.evaluate(()=>bne.status().collectionId),replacement.id);
  await page.evaluate(id=>bne.replay(id),plain.id);await settled();
  const output=process.env.SCREENSHOT_DIR || '/tmp/names-and-feelings-discover';
  await mkdir(output,{recursive:true});
  for(const width of [1280,768,390,320]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(()=>scrollTo(0,0));
    await input.focus();
    assert.equal(await input.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
    assert.equal(await page.locator('#generate-form').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
    assert.equal(await page.locator('#generate-form').evaluate(el=>getComputedStyle(el).borderRadius),'28px');
    await page.screenshot({path:`${output}/input-${width}.png`});
    await input.press('Tab');
    assert.equal(await button.evaluate(el=>el===document.activeElement && el.matches(':focus-visible')),true);
    assert.equal(await button.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
    assert.equal(await button.evaluate(el=>getComputedStyle(el).borderRadius),'24px');
    const form=await page.locator('#generate-form').boundingBox(),rect=await button.boundingBox();
    assert.ok(rect.x>=form.x && rect.x+rect.width<=form.x+form.width,`button outside capsule at ${width}`);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow at ${width}`);
    assert.ok(await input.evaluate(el=>el.clientWidth>=130),`reference too narrow at ${width}`);
    await page.screenshot({path:`${output}/button-${width}.png`});
    const violations=(await new AxeBuilder({page}).analyze()).violations;
    assert.deepEqual(violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);
  }
  await page.locator('.topbar [data-tab=collections]').click();
  const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();
  assert.equal((await downloadPromise).suggestedFilename(),'names-and-feelings-backup.json');
  assert.deepEqual(errors,[]);
  console.log('Discover: blank/reference clicks and repeats, Enter, explicit seed/history, branding/export, keyboard focus, 1280/768/390/320 layouts and axe passed.');
} finally {await browser.close();}
