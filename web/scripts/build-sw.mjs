import { readdir, readFile, writeFile, stat, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
const root = new URL("../dist/", import.meta.url);
async function walk(dir, prefix = "") {
  const files = [];
  for (const name of await readdir(dir)) {
    const path = new URL(name, dir);
    if ((await stat(path)).isDirectory())
      files.push(
        ...(await walk(new URL(name + "/", dir), prefix + name + "/")),
      );
    else files.push(prefix + name);
  }
  return files;
}
const files = await walk(root);
const wasm = files.find(p => p.endsWith(".wasm"));
const worker = files.find((p) => /lookup\.worker-.*\.js$/.test(p));
if (worker && wasm && !(await readFile(new URL("index.html", root), "utf8")).includes(worker)) {
  const path = new URL("index.html", root);
  await writeFile(
    path,
    (await readFile(path, "utf8")).replace(
      "</head>",
      `<link rel="preload" as="fetch" crossorigin href="./${wasm}"><link rel="modulepreload" href="./${worker}"></head>`,
    ),
  );
}
const all = await walk(root);
const precache = all.filter(p => /\.(js|html|css|svg|wasm)$/.test(p) && p !== 'sw.js');
const optional = all.filter(p => /\.(bin|woff2?)$/.test(p));
const hash = createHash("sha256");
for (const file of [...precache, ...optional].sort())
  hash.update(file).update(await readFile(new URL(file, root)));
const version = hash.digest("hex").slice(0, 12);
await writeFile(new URL("sw.js", root), `
const SHELL='naf-shell-${version}', EXTRA='naf-assets-${version}', SCOPE=self.registration.scope;
const urls=paths=>paths.map(p=>new URL(p,SCOPE).href);
const core=urls(${JSON.stringify(precache)}), extras=urls(${JSON.stringify(optional)});
self.oninstall=e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(core)));
self.onactivate=e=>e.waitUntil(Promise.all([
  self.clients.claim(),
  caches.keys().then(keys=>Promise.all(keys.filter(k=>
    (k.startsWith('naf-shell-') || k.startsWith('naf-assets-')) && k!==SHELL && k!==EXTRA
  ).map(k=>caches.delete(k))))
]));
async function asset(request, cacheName) {
  const cache=await caches.open(cacheName);
  const hit=await cache.match(request,{ignoreVary:true});
  if(hit)return hit;
  const response=await fetch(request);
  if(response.ok)try{await cache.put(request,response.clone())}catch{}
  return response;
}
self.onmessage=e=>{
  if(e.data!=='offline-pack')return;
  e.waitUntil(caches.open(EXTRA).then(c=>c.addAll(extras)).then(()=>e.ports[0].postMessage(true),()=>e.ports[0].postMessage(false)));
};
self.onfetch=e=>{
  const r=e.request;
  if(r.method!=='GET'||!r.url.startsWith(SCOPE))return;
  if(r.mode==='navigate')e.respondWith(fetch(r).catch(()=>caches.open(SHELL).then(c=>c.match(new URL('index.html',SCOPE).href))));
  else if(core.includes(r.url))e.respondWith(asset(r,SHELL));
  else if(extras.includes(r.url))e.respondWith(asset(r,EXTRA));
};
`);
const html = await readFile(new URL("index.html", root), "utf8");
const initial = [...html.matchAll(/<(?:script|link)\b[^>]*>/g)]
  .map((m) => m[0])
  .filter((tag) => !tag.includes("modulepreload"))
  .flatMap((tag) =>
    [...tag.matchAll(/(?:src|href)="\.\/([^"\s]+\.(?:js|css))"/g)].map(
      (m) => m[1],
    ),
  );
const sizes = [];
for (const path of all) {
  const bytes = await readFile(new URL(path, root));
  sizes.push({
    path,
    bytes: bytes.length,
    gzip: gzipSync(bytes).length,
    initial: initial.includes(path),
  });
}
const summary = {
  version,
  initialJsGzip: sizes
    .filter((x) => x.initial && x.path.endsWith(".js"))
    .reduce((n, x) => n + x.gzip, 0),
  initialCssGzip: sizes
    .filter((x) => x.initial && x.path.endsWith(".css"))
    .reduce((n, x) => n + x.gzip, 0),
  assets: sizes,
};
await mkdir(new URL("../docs/", import.meta.url), { recursive: true });
await writeFile(
  new URL("../docs/bundle-size.json", import.meta.url),
  JSON.stringify(summary, null, 2) + "\n",
);
console.log(JSON.stringify(summary, null, 2));
// Include both workers and the engine in the offline shell budget.
const shellGzip = sizes.filter(x => precache.includes(x.path)).reduce((n,x) => n + x.gzip, 0);
if (summary.initialJsGzip + summary.initialCssGzip > 68000 || shellGzip > 200000)
  throw Error(`Review bundle growth before publishing (shell ${shellGzip} bytes gzip).`);
