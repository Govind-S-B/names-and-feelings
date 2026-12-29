import {
  readdir,
  readFile,
  writeFile,
  stat,
  mkdir,
  unlink,
} from "node:fs/promises";
import { createHash } from "node:crypto";
// Node ships different zlib versions across platforms. Use the same
// build-only compressor for the per-file estimates and the reference sizes.
import { gzip } from "pako";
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
const wasm = files.find((p) => /runtime-.*\.wasm$/.test(p));
const worker = files.find((p) => /lookup\.worker-.*\.js$/.test(p));
if (
  worker &&
  wasm &&
  !(await readFile(new URL("index.html", root), "utf8")).includes(worker)
) {
  const path = new URL("index.html", root);
  await writeFile(
    path,
    (await readFile(path, "utf8")).replace(
      "</head>",
      `<link rel="preload" as="fetch" crossorigin href="./${wasm}"><link rel="modulepreload" href="./${worker}"></head>`,
    ),
  );
}
// One small, render-blocking stylesheet. Keep font URLs relative to the
// Pages subdirectory when moving it from assets/ into the document.
const index = new URL("index.html", root);
const document = await readFile(index, "utf8");
const link = document.match(
  /<link rel="stylesheet"[^>]* href="\.\/(assets\/[^"]+\.css)"[^>]*>/,
);
let inlineCssGzip = 0;
if (link) {
  const path = new URL(link[1], root);
  const css = (await readFile(path, "utf8")).replaceAll(
    "url(./",
    "url(./assets/",
  );
  if (/<\/style/i.test(css)) throw Error("Unexpected markup in stylesheet");
  inlineCssGzip = gzip(Buffer.from(css)).length;
  await writeFile(
    index,
    document
      .replace(link[0], "")
      .replace("</head>", () => `<style>${css}</style></head>`),
  );
  await unlink(path);
}
const all = await walk(root);
const precache = all.filter(
  (p) => /\.(js|html|css|svg|wasm)$/.test(p) && p !== "sw.js",
);
const optional = all.filter((p) => /\.(bin|woff2?)$/.test(p));
const hash = createHash("sha256");
for (const file of [...precache, ...optional].sort())
  hash.update(file).update(await readFile(new URL(file, root)));
const version = hash.digest("hex").slice(0, 12);
await writeFile(
  new URL("sw.js", root),
  `
const SHELL='naf-shell-${version}', EXTRA='naf-assets-${version}', SCOPE=self.registration.scope;
const urls=paths=>paths.map(p=>new URL(p,SCOPE).href);
const core=urls(${JSON.stringify(precache)}), extras=urls(${JSON.stringify(optional)});
const indexURL=new URL('index.html',SCOPE).href;
// The HTML has a stable URL across releases. Revalidate it when installing
// a new shell so its script and stylesheet always match the cached assets.
self.oninstall=e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(
  core.map(url=>url===indexURL?new Request(url,{cache:'reload'}):url)
)));
self.onactivate=e=>e.waitUntil(Promise.all([
  self.clients.claim(),
  caches.keys().then(keys=>Promise.all(keys.filter(k=>
    (k.startsWith('naf-shell-') || k.startsWith('naf-assets-')) && k!==SHELL && k!==EXTRA
  ).map(k=>caches.delete(k))))
]));
async function asset(request, cacheName) {
  const hit=await caches.match(request,{cacheName,ignoreVary:true});
  if(hit)return hit;
  const response=await fetch(request);
  if(response.ok)try{await (await caches.open(cacheName)).put(request,response.clone())}catch{}
  return response;
}
self.onmessage=e=>{
  if(e.data!=='offline-pack')return;
  e.waitUntil(caches.open(EXTRA).then(c=>c.addAll(extras)).then(()=>e.ports[0].postMessage(true),()=>e.ports[0].postMessage(false)));
};
async function navigate(request) {
  const cached=await caches.match(indexURL,{cacheName:SHELL,ignoreVary:true});
  if(cached && self.navigator.onLine===false)return cached;
  // Only reuse the matching shell within its advertised freshness window.
  // A query string, an update waiting to activate or an expired copy goes online.
  if(cached && (request.url===SCOPE || request.url===indexURL) && !self.registration.waiting) {
    const policy=cached.headers.get('cache-control')||'';
    const lifetime=Number(/(?:^|,\\s*)max-age=(\\d+)/i.exec(policy)?.[1]);
    const age=Date.now()-Date.parse(cached.headers.get('date'));
    if(!/no-cache|no-store/i.test(policy) && age>=0 && age<Math.min(lifetime,600)*1000)return cached;
  }
  try { return await fetch(request); }
  catch(error) { if(cached)return cached; throw error; }
}
self.onfetch=e=>{
  const r=e.request;
  if(r.method!=='GET'||!r.url.startsWith(SCOPE))return;
  if(r.mode==='navigate')e.respondWith(navigate(r));
  else if(core.includes(r.url))e.respondWith(asset(r,SHELL));
  else if(extras.includes(r.url))e.respondWith(asset(r,EXTRA));
};
`,
);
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
    gzip: gzip(bytes).length,
    initial: initial.includes(path),
  });
}
const summary = {
  version,
  initialJsGzip: sizes
    .filter((x) => x.initial && x.path.endsWith(".js"))
    .reduce((n, x) => n + x.gzip, 0),
  initialCssGzip:
    inlineCssGzip +
    sizes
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
// Compare complete payloads to the last public build (976c59b). Keep the
// original, stricter 68 kB entry budget as well as the five percent guard.
const compressed = (list) => list.reduce((sum, x) => sum + x.gzip, 0);
const shell = sizes.filter((x) => precache.includes(x.path));
const entry = summary.initialJsGzip + summary.initialCssGzip;
const js = compressed(shell.filter((x) => x.path.endsWith(".js")));
const installer = gzip(await readFile(new URL("sw.js", root))).length;
const budgets = [
  ["entry JS + CSS", entry, 65668],
  ["all app JS", js, 77085],
  ["all JS including the installer", js + installer, 78939],
  [
    "both WASM modules",
    compressed(shell.filter((x) => x.path.endsWith(".wasm"))),
    90223,
  ],
  ["offline shell", compressed(shell), 185068],
  [
    "full offline pack",
    compressed([...shell, ...sizes.filter((x) => optional.includes(x.path))]),
    2253549,
  ],
];
for (const [name, current, baseline] of budgets) {
  if (
    current * 100 >= baseline * 105 ||
    (name === "entry JS + CSS" && entry > 68000)
  )
    throw Error(
      `Review ${name} before publishing (${current} bytes gzip vs ${baseline}).`,
    );
}
