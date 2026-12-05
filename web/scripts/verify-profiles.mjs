import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { identityFor, cycleIdentity } from '../../core/identity.ts';
import { generatedImpression } from '../../core/feelings.ts';
import { generate } from '../../core/generator.ts';
import { readConfig, visualMixForSettings } from '../../core/workbench.ts';

const directory = await mkdtemp(join(tmpdir(), 'bne-profile-browser-'));
process.env.BNE_DB_PATH = join(directory, 'profiles.sqlite');
const server = await createServer({root:resolve('web'),configFile:resolve('web/vite.config.ts'),server:{host:'127.0.0.1',port:0},logLevel:'error'});
let browser;
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const config=readConfig({settings:{moodMix:{calm:.8,playful:.4},seed:42,length:7},count:6,checked:false});
  const items=generate(config.settings,6).map(name=>{
    const p=generatedImpression(name);
    return {name,phones:p.phones,source:p.source,identity:identityFor(p,0,p.feelings,undefined,visualMixForSettings(config.settings))};
  });
  const legacy=cycleIdentity(items[0].identity,'font');
  const board={id:'profile-test-board',title:'Calm + Playful',createdAt:1,items,settings:config.settings,page:1,count:6,checked:false};
  const initial={version:4,collections:[board],savedIdentities:[legacy],preferences:{autoLoad:false,randomOnStart:false}};
  const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.addInitScript(state=>{
    if(!sessionStorage.getItem('profile-test-seeded')){
      localStorage.setItem('names-and-feelings.studio.v4',JSON.stringify(state));
      sessionStorage.setItem('profile-test-seeded','1');
    }
  },initial);
  await context.route('https://**/*',route=>route.abort());
  const page=await context.newPage();const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const cards=async(id='default')=>(await (await fetch(`${base}/api/profiles/${id}/cards`)).json());
  const first=()=>page.locator('#results .pin').first();
  const action=(card,name)=>card.locator(`[data-card-action=${name}]`);
  const idle=()=>page.waitForFunction(()=>!document.querySelector('#active-profile').disabled);
  const waitRows=count=>page.waitForFunction(n=>bne.library().cards.length===n,count);
  await page.goto(base);await page.waitForFunction(()=>!!window.bne);await idle();
  assert.equal(await page.locator('#results .pin').count(),6);
  assert.deepEqual(await cards(),[],'browsing and legacy browser saves must not write profile cards');
  await first().locator('.pin-open').click();await page.locator('#detail-palette .identity-card').waitFor();
  await page.locator('#name-dialog [data-close]').click();
  assert.deepEqual(await cards(),[],'opening details must not store a card');

  await action(first(),'liked').click();await waitRows(1);await idle();
  let rows=await cards();assert.equal(rows[0].saved,false);assert.equal(rows[0].preference,'liked');
  assert.equal(rows[0].userId,'local-user');assert.equal(rows[0].card.id,items[0].identity.id);
  assert.deepEqual(rows[0].card.origin.config,config);
  assert.deepEqual(rows[0].card.palette,items[0].identity.palette);
  await action(first(),'saved').click();await page.waitForFunction(()=>bne.library().cards[0].saved);await idle();
  assert.equal((await cards()).length,1,'like and save share the same card row');
  await action(first(),'disliked').click();await page.waitForFunction(()=>bne.library().cards[0].preference==='disliked');await idle();
  assert.equal((await cards())[0].saved,true);
  await action(first(),'disliked').click();await page.waitForFunction(()=>bne.library().cards[0].preference===null);await idle();
  await action(first(),'saved').click();await waitRows(0);await idle();assert.deepEqual(await cards(),[]);

  // Only the displayed variant is stored, including font, palette, wordmark and originating config.
  await first().locator('.pin-open').click();await page.locator('#detail-palette .identity-card').waitFor();
  await page.locator('[data-select-font][aria-pressed=false]').first().click();
  const variantFont=await page.locator('#detail-palette .identity-card').getAttribute('data-font');
  await page.locator('#detail-palette [data-card-action=saved]').click();await waitRows(1);await idle();
  const variant=(await cards())[0].card;
  assert.equal(variant.fontId,variantFont);assert.notEqual(variant.id,items[0].identity.id);
  await page.locator('#name-dialog [data-close]').click();
  assert.equal(await action(first(),'saved').getAttribute('aria-pressed'),'false','saving a variant does not save a different card design');
  await page.locator('[data-tab=collections]').click();
  assert.equal(await page.locator('#collection-results .pin').count(),1);
  await page.locator('#collection-results .pin-open').click();
  assert.equal(await page.locator('#detail-palette .identity-card').getAttribute('data-font'),variantFont);
  await page.locator('#name-dialog [data-close]').click();

  await page.locator('#new-profile').click();await page.locator('#profile-name').fill('Second brand');
  await page.locator('#profile-form button[type=submit]').click();await page.locator('#profile-dialog').waitFor({state:'hidden'});await idle();
  const secondId=await page.locator('#active-profile').inputValue();assert.notEqual(secondId,'default');
  assert.deepEqual(await cards(secondId),[]);
  await page.locator('[data-tab=explore]').click();
  await action(first(),'disliked').click();await waitRows(1);await idle();
  assert.equal((await cards(secondId))[0].preference,'disliked');assert.equal((await cards('default'))[0].saved,true);
  await page.locator('[data-tab=collections]').click();
  await page.locator('[data-library-filter=disliked]').click();assert.equal(await page.locator('#collection-results .pin').count(),1);
  await page.locator('[data-library-filter=liked]').click();assert.equal(await page.locator('#collection-results .pin').count(),0);
  await page.locator('#move-browser-saves').click();await page.locator('#legacy-saves').waitFor({state:'hidden'});await idle();
  assert.equal((await cards(secondId)).filter(row=>row.saved).length,1);
  assert.deepEqual(await page.evaluate(()=>bne.backup().savedIdentities),[]);
  await page.reload();await page.waitForFunction(()=>!!window.bne);await idle();
  assert.equal(await page.locator('#active-profile').inputValue(),secondId);
  assert.equal((await cards(secondId)).length,2);
  assert.equal(await page.evaluate(()=>bne.history().length),1,'search history remains local');

  // Failed writes never pretend to have succeeded, and leave the existing snapshot intact.
  const beforeFailure=await cards(secondId);
  await context.route('**/api/profiles/*/cards',route=>route.request().method()==='PATCH'
    ?route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'Test storage failure'})}):route.continue());
  await action(page.locator('#results .pin').nth(1),'liked').click();
  await page.getByRole('alert').filter({hasText:'Test storage failure'}).waitFor();await idle();
  assert.deepEqual(await cards(secondId),beforeFailure);
  await context.unroute('**/api/profiles/*/cards');

  await page.locator('#active-profile').selectOption('default');await idle();
  await page.locator('#swipe-mode').click();assert.equal(await page.locator('#settings-swipe').isChecked(),true);
  const beforeScroll=await cards();
  await page.locator('#results').evaluate(el=>el.scrollTo({top:el.clientHeight}));
  assert.deepEqual(await cards(),beforeScroll,'vertical browsing records no preference');
  await page.locator('#results').evaluate(el=>el.scrollTo({top:0}));
  const art=await first().locator('.pin-art').boundingBox();
  await page.mouse.move(art.x+art.width*.35,art.y+art.height*.5);await page.mouse.down();
  await page.mouse.move(art.x+art.width*.75,art.y+art.height*.5,{steps:8});await page.mouse.up();
  await page.waitForFunction(id=>bne.library().cards.some(r=>r.card.id===id&&r.preference==='liked'),items[0].identity.id);await idle();
  assert.equal(await page.locator('#name-dialog').isVisible(),false,'swiping must not open the card');
  const second=page.locator('#results .pin').nth(1);await second.focus();await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(id=>bne.library().cards.some(r=>r.card.id===id&&r.preference==='disliked'),items[1].identity.id);await idle();
  await page.reload();await page.waitForFunction(()=>!!window.bne);assert.equal(await page.locator('#swipe-mode').getAttribute('aria-pressed'),'true');
  await page.locator('.topbar [data-tab=settings]').click();await page.locator('#settings-swipe').uncheck();
  await page.locator('[data-tab=explore]').click();assert.equal(await page.locator('#swipe-mode').getAttribute('aria-pressed'),'false');

  for(const width of [1280,390,320]){
    await page.setViewportSize({width,height:900});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`board overflow at ${width}`);
    assert.deepEqual((await new AxeBuilder({page}).analyze()).violations.map(v=>v.id),[],`board accessibility at ${width}`);
    await page.locator('#swipe-mode').click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`swipe overflow at ${width}`);
    assert.deepEqual((await new AxeBuilder({page}).analyze()).violations.map(v=>v.id),[],`swipe accessibility at ${width}`);
    if(width===390)await page.screenshot({path:'/tmp/name-explorer-swipe-mobile.png'});
    await page.locator('#swipe-mode').click();
  }
  const beforeMore=await cards();
  await page.evaluate(()=>{bne.preferences({autoLoad:true});bne.swipe(true);const scroller=document.querySelector('#results');scroller.dispatchEvent(new WheelEvent('wheel',{bubbles:true}));scroller.scrollTo({top:scroller.scrollHeight});});
  await page.waitForFunction(()=>bne.history()[0].items.length===12&&!bne.status().busy);
  assert.deepEqual(await cards(),beforeMore,'loading another swipe batch must not store browsed cards');
  await page.evaluate(()=>{bne.preferences({autoLoad:false});bne.swipe(false);});
  await page.setViewportSize({width:1280,height:900});await page.screenshot({path:'/tmp/name-explorer-profiles-desktop.png'});
  const mobileContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
  const mobileProfile=await (await fetch(`${base}/api/profiles`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Touch test'})})).json();
  await mobileContext.addInitScript(({state,id})=>{
    localStorage.setItem('names-and-feelings.studio.v4',JSON.stringify({...state,savedIdentities:[]}));
    localStorage.setItem('names-and-feelings.active-profile',id);
    localStorage.setItem('names-and-feelings.swipe-mode','true');
  },{state:initial,id:mobileProfile.id});
  const mobile=await mobileContext.newPage();mobile.on('pageerror',error=>errors.push(error.message));
  await mobile.goto(base);await mobile.waitForFunction(()=>!!window.bne);
  const touch=await mobileContext.newCDPSession(mobile);
  async function gesture(x,y,dx,dy){
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let step=1;step<=10;step++)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*step/10,y:y+dy*step/10}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  let touchArt=await mobile.locator('#results .pin-art').first().boundingBox();
  await gesture(touchArt.x+touchArt.width/2,touchArt.y+touchArt.height*.8,0,-170);
  await mobile.waitForFunction(()=>document.querySelector('#results').scrollTop>0);
  assert.deepEqual(await cards(mobileProfile.id),[],'native vertical touch scrolling stores nothing');
  await mobile.locator('#results').evaluate(el=>el.scrollTo({top:0,behavior:'instant'}));
  await mobile.waitForFunction(()=>document.querySelector('#results').scrollTop<1);
  touchArt=await mobile.locator('#results .pin-art').first().boundingBox();
  await gesture(touchArt.x+touchArt.width*.25,touchArt.y+touchArt.height/2,130,0);
  await mobile.waitForFunction(()=>bne.library().cards.some(r=>r.preference==='liked'));
  await mobile.waitForFunction(()=>!document.querySelector('#active-profile').disabled);
  const secondTouchArt=await mobile.locator('#results .pin-art').nth(1).boundingBox();
  await gesture(secondTouchArt.x+secondTouchArt.width*.75,secondTouchArt.y+secondTouchArt.height/2,-130,0);
  await mobile.waitForFunction(()=>bne.library().cards.some(r=>r.preference==='disliked'));
  assert.equal((await cards(mobileProfile.id)).length,2);
  assert.equal(await mobile.locator('#name-dialog').isVisible(),false);
  await mobileContext.close();
  assert.deepEqual(errors,[]);
  console.log('Profile checks passed: browse-only storage, independent actions, exact variants, profile isolation, legacy saves, reload, failures, swipe and responsive accessibility.');
  await context.close();
} finally {
  await browser?.close();await server.close();await rm(directory,{recursive:true,force:true});
}
