import { isolatedProfile } from './profile-test-helpers.mjs';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.QA_OUTPUT||'/private/tmp/nf-design-shots';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true});
 await context.addInitScript(()=>localStorage.setItem('names-and-feelings.studio.v4',JSON.stringify({version:4,collections:[],savedIdentities:[],preferences:{randomOnStart:false,autoLoad:false}})));
 let registry=0;const checked=[];
 await context.route('https://**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.hostname==='rdap.verisign.com'){registry++;checked.push(url.pathname);await new Promise(r=>setTimeout(r,100));return route.fulfill({status:404,contentType:'application/rdap+json',headers:{'access-control-allow-origin':'*'},body:'{"errorCode":404}'});}
  if(['dns.google','cloudflare-dns.com'].includes(url.hostname))return route.fulfill({status:200,contentType:'application/dns-json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({Status:3,Question:[{name:url.searchParams.get('name'),type:2}]})});
  return route.abort();
 });
 const page=await context.newPage(),errors=[],violations=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.BASE_URL||'http://127.0.0.1:5194/');await page.waitForFunction(()=>!!window.bne);
  await isolatedProfile(page);
 await page.evaluate(()=>bne.explore({settings:{moodMix:{playful:1},length:8,seed:42},count:12,checked:false}));await page.waitForFunction(()=>!bne.status().busy&&bne.history()[0].items.length===12);
 assert.equal(await page.locator('#rerank-results,#original-results').count(),0);assert.equal(await page.evaluate(()=>typeof bne.rank),'undefined');
 await page.locator('#results .pin-open').first().click();await page.locator('#search-from-name').waitFor();
 assert.equal(await page.locator('#font-pair').isVisible(),true);assert.equal(await page.locator('.color-values').isVisible(),true);
 assert.equal(await page.locator('.contrast-report,.interpretation,#domain-evidence,.search-scope,.search-context').count(),0);
 assert.equal(await page.locator('.spectrum').count(),0);
 const paletteNames=await page.locator('[data-select-palette]').evaluateAll(buttons=>buttons.map(button=>button.getAttribute('aria-label')));
 assert.equal(new Set(paletteNames).size,paletteNames.length);
 assert.equal(await page.locator('.color-values>span').count(),4);
 const originalName=await page.locator('#detail-title').textContent();
 const art=await page.locator('#detail-palette .identity-card').getAttribute('style');
 await page.locator('[data-select-palette="1"]').click();assert.notEqual(await page.locator('#detail-palette .identity-card').getAttribute('style'),art);
 const font=await page.locator('#font-pair').inputValue();await page.locator('[data-select-font]').nth(1).click();assert.notEqual(await page.locator('#font-pair').inputValue(),font);
 await page.locator('#detail-palette [data-save-identity]').click();await page.evaluate(()=>bne.flush());
 const saved=await page.evaluate(()=>bne.library().cards.filter(row=>row.saved).map(row=>row.card)[0]);assert.equal(saved.name,originalName);assert.equal(saved.fontId,await page.locator('#font-pair').inputValue());
 const download=page.waitForEvent('download');await page.locator('#export-identity').click();const file=await download;const {readFile}=await import('node:fs/promises');const exported=JSON.parse(await readFile(await file.path(),'utf8'));assert.ok(exported.checks.every(c=>c.pass));
 await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:out+'/detail-desktop.png'});
 await page.locator('#show-name-details').click();assert.equal(await page.locator('#name-details').evaluate(el=>document.activeElement===el),true);
 assert.ok(await page.locator('#name-details').evaluate(el=>el.getBoundingClientRect().top < innerHeight-200));
 assert.ok(await page.locator('#name-dialog').evaluate(el=>el.scrollTop>0));
 await page.getByText('Fitted settings',{exact:true}).click();assert.match(await page.locator('#detail-fit').innerText(),/100% of recipe/);
 await page.getByText('Sound profile',{exact:true}).click();assert.equal(await page.locator('.spectrum').count(),0);
 await page.screenshot({path:out+'/detail-sections.png'});
 for(const width of [1280,390,320]){
  await page.setViewportSize({width,height:900});assert.equal(await page.locator('#name-dialog').evaluate(el=>el.scrollWidth>el.clientWidth),false);
  violations.push(...(await new AxeBuilder({page}).analyze()).violations.map(v=>({screen:`detail-${width}`,id:v.id,nodes:v.nodes.map(n=>n.target)})));
  if(width!==1280){await page.locator('.design-options').scrollIntoViewIfNeeded();await page.screenshot({path:out+`/design-${width}.png`});}
 }
 await page.locator('#name-dialog [data-close]').click();await page.setViewportSize({width:1280,height:900});
 await page.locator('.topbar [data-tab=read]').click();await page.locator('#read-word').fill('Lumora');
 const first=registry;await page.locator('#read-form button[type=submit]').click();await page.locator('#search-from-name').waitFor();
 assert.equal(await page.evaluate(()=>bne.config().checked),false);
 assert.equal(registry,first,'Reverse stays local with domain checks off');
 assert.equal(await page.locator('#check-domain').textContent(),'Check .com');
 await page.evaluate(()=>bne.configure({...bne.config(),checked:true}));
 await page.locator('#read-form button[type=submit]').click();
 await page.waitForFunction(()=>document.querySelector('#detail-domain').textContent.includes('possibly available'));
 assert.equal(registry,first+1);assert.ok(checked.at(-1).toLowerCase().includes('lumora.com'));
 await page.screenshot({path:out+'/reverse-desktop.png'});
 await page.locator('#read-form button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#detail-domain').textContent.includes('possibly available'));
 assert.equal(registry,first+2,'Reverse submission performs a fresh check when enabled');
 await page.locator('#check-domain').click();await page.waitForFunction(()=>!document.querySelector('#check-domain').disabled);assert.equal(registry,first+3);
 await context.setOffline(true);await page.locator('#read-form button[type=submit]').click();await page.locator('#search-from-name').waitFor();assert.equal(await page.locator('#check-domain').textContent(),'Check when online');await context.setOffline(false);
 await page.evaluate(()=>bne.explore({settings:{moodMix:{calm:1},length:7,seed:9},count:3,checked:true}));
 await page.waitForFunction(()=>!bne.status().busy&&bne.history()[0].items.length===3);
 assert.ok((await page.evaluate(()=>bne.cache.stats())).matches>0);
 await page.evaluate(()=>bne.cache.clear());assert.deepEqual(await page.evaluate(()=>bne.cache.stats()),{domains:0,dns:0,sessions:0,matches:0});
 await page.locator('.topbar [data-tab=settings]').click();await page.locator('.settings-nav a[href="#settings-data"]').click();await page.screenshot({path:out+'/settings-data.png'});
 assert.equal(await page.locator('#reset-data').isVisible(),true);assert.equal(await page.evaluate(()=>bne.backup().version),4);
 assert.equal(await page.evaluate(()=>('feedback' in bne.backup())||('interpretations' in bne.backup())),false);
 violations.push(...(await new AxeBuilder({page}).analyze()).violations.map(v=>({screen:'settings-data',id:v.id,nodes:v.nodes.map(n=>n.target)})));
 assert.deepEqual(errors,[]);assert.deepEqual(violations,[]);
 const result={visiblePaletteAndTypography:true,independentSavedChoices:true,exportedContrastChecks:true,fullWidthDetailsJump:true,separateConfigurationAndAnalysis:true,optInFreshReverseCom:true,completeLookupCacheClear:true,offlineReverse:true,noPersonalRankingOrInterpretation:true,currentSchema:4,widths:[1280,390,320],pageErrors:errors,axeViolations:violations};
 await writeFile(out+'/report.json',JSON.stringify(result,null,2)+'\n');console.log(result);
}finally{await browser.close()}
