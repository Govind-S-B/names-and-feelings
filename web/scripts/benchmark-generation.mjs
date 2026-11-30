/** Chrome CPU benchmark for the current generator. */
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
const source=resolve('core/generator.ts');
const bundle=await build({stdin:{contents:`import {generate} from ${JSON.stringify(source)};globalThis.generate=generate;`,resolveDir:process.cwd()},bundle:true,write:false,minify:true,format:'iife',platform:'browser'});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const page=await browser.newPage();await page.addScriptTag({content:bundle.outputFiles[0].text});
 const result=await page.evaluate(()=>{
   const results=[];
   for(const count of [200,4000,10000]){
     generate({},count);const times=[];
     for(let i=0;i<5;i++){const start=performance.now();const names=generate({},count);times.push(performance.now()-start);if(names.length!==count||new Set(names).size!==count)throw new Error('Wrong generation count');}
     times.sort((a,b)=>a-b);results.push({count,medianMs:times[2],namesPerSecond:count/(times[2]/1000),times});
   }return results;
 });
 console.log(JSON.stringify({browser:await browser.version(),result},null,2));
} finally {await browser.close();}
