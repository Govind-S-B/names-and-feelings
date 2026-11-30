import { mountConfigChips } from './studio-config-chips';
import { mountDiscovery } from './studio-discovery';
import { configurationChips, readConfig, freshConfig, similarConfig, searchFromFit, mixForSettings, configTitle, LOOKUP_FIELDS, type SearchConfig } from "../../core/workbench";
import { DIALS, resolveProfile, type Settings } from "../../core/profile";
import { pronunciation } from "../../core/pronunciation";
import { collectionConfig } from "./studio-state";
import {
  FONT_PAIRS,
  fontLabel,
  fontRecommendations,
  identityFor,
  identityId,
  cycleIdentity,
  identityFeedback,
  identityTaste,
  type Identity,
} from "../../core/identity";
import "./studio.css";
import "./font-library.css";
import {
  FEELINGS,
  DESCRIPTIONS,
  strongest,
  generatedImpression,
  impression,
  mixToSettings,
  type Feeling,
  type FeelingMix,
  type Impression,
} from "../../core/feelings";
import { wordmarkFor } from "../../core/climate-treatment";
import { paletteChecks, type Palette } from "../../core/palette";
import { feedbackFor, tasteKey, learnTaste } from "../../core/taste";
import { readWord } from "../../core/reading";
import {
  installDictionary,
  setDictionaryLoader,
} from "../../core/pronunciation";
import { WORD_NOTES } from "../../core/word-notes";
import {
  emptyState,
  validState,
  readState,
  collectionFromText,
  type StudioState,
  type Collection,
  type Entry,
} from "./studio-state";
import { nameFrom } from "./name-row";
import type { DomainRow } from "../../lookup/store";

const $ = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
const h = (s: unknown) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const STORE = "bne.studio.v2";
let state: StudioState = emptyState(),
  storageReadable = true;
function notice(message: string) {
  $("#notice").hidden = !message;
  $("#notice").textContent = message;
}
try {
  const raw = localStorage.getItem(STORE);
  if (raw) {
    state = readState(JSON.parse(raw));
  }
} catch {
  storageReadable = false;
  notice(
    "Saved data could not be read. It has been left untouched. Export any new work before leaving.",
  );
}
function persist() {
  if (!storageReadable) return false;
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
    return true;
  } catch {
    notice(
      "Browser storage is full or unavailable. Export a backup to keep this work.",
    );
    return false;
  }
}
setDictionaryLoader(async () => {
  const response = await fetch(
    new URL("../../data/cmudict.bin", import.meta.url),
  );
  if (!response.ok)
    throw new Error("The pronunciation dictionary is unavailable.");
  installDictionary(new Uint8Array(await response.arrayBuffer()));
});
let draft = state.draft ?? readConfig({settings:mixToSettings({calm:.8,playful:.35})});
const preferences = () => (state.preferences ??= {autoLoad:false,randomOnStart:true});
let mix: FeelingMix = mixForSettings(draft.settings);
let detailCollection: Collection | undefined;
let referenceName: string | undefined;
let referenceInput: string | undefined;
let boardSearchVersion = 0;
let userScrolled = false;
let activeCollection: Collection | undefined,
  selectedCollection = "identities";
let currentPage = 1,
  pageSize = 24,
  busy = false,
  paused = false,
  request = 0,
  activeRequest = 0;
let worker: Worker | undefined;
let resultsOrder: Entry[] | undefined,
  collectionOrder: Entry[] | undefined,
  collectionLimit = 60;
let detailEntry: Entry | undefined,
  detailProfile: Impression | undefined,
  detailHost: HTMLElement | undefined;
let detailMix: FeelingMix = {},
  detailVariant = 0,
  detailEpoch = 0;
let detailIdentity: Identity | undefined, detailFontId: string | undefined;
let detailCardScope: string | undefined;
const profiles = new Map<string, Impression>();
const identityCache = new Map<string, Identity>();
const savedIdentities = () => (state.savedIdentities ??= []);
function effectiveFeedback() {
  return identityFeedback(
    savedIdentities(),
    state.feedback,
    (i) =>
      getProfile({ name: i.name, phones: i.phones, source: i.readingSource })!,
  );
}
const key = (entry: Entry) =>
  `${entry.name.toLowerCase()}|${entry.phones?.join(" ") ?? ""}`;
let tasteModel = learnTaste(effectiveFeedback());
function getProfile(entry: Entry): Impression | undefined {
  const cached = profiles.get(key(entry));
  if (cached) return cached;
  try {
    const p = entry.phones
      ? impression(entry.name, {
          phones: entry.phones,
          source: entry.source ?? "Saved pronunciation",
        })
      : undefined;
    if (p) profiles.set(key(entry), p);
    return p;
  } catch {
    return;
  }
}
async function resolveEntry(entry: Entry) {
  let p = getProfile(entry);
  if (!p) {
    const reading = await readWord(entry.name);
    entry.phones = reading.phones;
    entry.source = reading.source;
    p = impression(entry.name, reading);
    profiles.set(key(entry), p);
  }
  return p;
}
function generatedEntry(name: string, domain?: DomainRow): Entry {
  const p = generatedImpression(name),
    entry = {
      name,
      phones: p.phones,
      source: p.source,
      domain,
      identity: identityFor(p, 0, p.feelings, undefined, activeCollection?.settings ? mixForSettings(activeCollection.settings) : undefined),
    };
  profiles.set(key(entry), p);
  return entry;
}
function download(
  filename: string,
  content: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function showTab(id: string) {
  for (const section of document.querySelectorAll<HTMLElement>("main > .page"))
    section.hidden = section.id !== id;
  document.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((b) => {
    if (b.dataset.tab === id) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  composer.open = false;
  if (id === "collections") renderCollections();
  if (id === "settings") { renderConfiguration(); renderHistory(); renderPresets(); }
  window.scrollTo({top:0});
}
document
  .querySelectorAll<HTMLButtonElement>("[data-tab]")
  .forEach((b) => (b.onclick = () => showTab(b.dataset.tab!)));
document
  .querySelectorAll<HTMLButtonElement>("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest("dialog")!.close()));
$("#about-button").onclick = () =>
  $<HTMLDialogElement>("#about-dialog").showModal();
const composer = $<HTMLDetailsElement>("#composer-wrap");
const renderChips=mountConfigChips($('#configuration-chips'),section=>{
  composer.open=true;
  if(section) {const fold=$<HTMLDetailsElement>('#tune-'+section);fold.open=true;fold.querySelector<HTMLElement>('summary')!.focus();}
  else composer.querySelector<HTMLElement>('summary')!.focus();
});
document.addEventListener("pointerdown", (event) => {
  if (!composer.contains(event.target as Node)) composer.open = false;
});
composer.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    composer.open = false;
    composer.querySelector("summary")!.focus();
  }
});

function sliders(value: FeelingMix, attr: string, all = false) {
  return (all ? FEELINGS : FEELINGS.filter((f) => Object.hasOwn(value, f)))
    .map(
      (f) =>
        `<label class="mix-slider"><span title="${h(DESCRIPTIONS[f])}">${cap(f)}</span><output>${Math.round((value[f] ?? 0) * 100)}</output><input aria-label="${cap(f)} ${attr === "data-mix" ? "strength" : "interpretation"}" type="range" min="0" max="100" step="5" value="${Math.round((value[f] ?? 0) * 100)}" ${attr}="${f}"></label>`,
    )
    .join("");
}
function renderMix() {
  $("#mix-summary").textContent = strongest(mix)
    .map(([f]) => cap(f))
    .join(" + ");
  $("#mix-controls").innerHTML = sliders(mix, "data-mix");
  document
    .querySelectorAll<HTMLElement>("[data-feeling]")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(!!draft.settings.feelingTarget && Object.hasOwn(mix, b.dataset.feeling as Feeling)),
      ),
    );
  renderTarget();
  renderConfiguration();
}
function paletteCard(identity: Identity, cls = "") {
  const {name, palette: p, fontId, wordmark} = identity;
  const font = FONT_PAIRS.find(f => f.id === fontId)!;
  return `<div class="identity-card ${cls} ${name.length > 14 ? "long-name" : ""}" data-casing="${wordmark.casing}" data-font="${font.id}" style="--word-size:${wordmark.size}cqw;--tracking:${wordmark.tracking}em;--display-font:'${font.display}';--display-weight:${font.weight};--canvas:${p.canvas};--ink:${p.ink};--accent:${p.accent};--accent-text:${p.accentText};--on-accent:${p.onAccent};--support:${p.support};--on-support:${p.onSupport}"><div class="identity-copy"><strong class="name-open">${h(name)}</strong></div><div class="identity-blocks" aria-hidden="true"><span class="accent-block"></span><span class="support-block"></span></div></div>`;
}
function renderTarget() {
  $("#target-preview").innerHTML = `<div class="empty-board"><span aria-hidden="true">↗</span><p>Choose a few feelings. Explore names.</p></div>`;
}

$("#feeling-picker").onclick = (event) => {
  const b = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-feeling]",
  );
  if (!b) return;
  const f = b.dataset.feeling as Feeling;
  if (Object.hasOwn(mix, f) && Object.keys(mix).length === 1) return;
  if (Object.hasOwn(mix, f)) delete mix[f];
  else mix[f] = 0.75;
  applyMood();
  renderMix();
};
$("#mix-controls").oninput = (event) => {
  const input = event.target as HTMLInputElement,
    f = input.dataset.mix as Feeling;
  if (!f) return;
  const value = Number(input.value) / 100;
  if (value === 0 && Object.values(mix).filter(Boolean).length === 1) {
    input.value = "5";
    mix[f] = 0.05;
  } else mix[f] = value;
  input.closest("label")!.querySelector("output")!.textContent = input.value;
  document
    .querySelectorAll<HTMLElement>("[data-feeling]")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(!!draft.settings.feelingTarget && Object.hasOwn(mix, b.dataset.feeling as Feeling)),
      ),
    );
  $("#mix-summary").textContent = strongest(mix)
    .map(([f]) => cap(f))
    .join(" + ");
  applyMood();
  renderTarget();
  renderConfiguration();
};

function entryIdentity(entry: Entry, p?: Impression, brief?: FeelingMix) {
  if (entry.identity) return entry.identity;
  if (!p) return undefined;
  const own = state.interpretations[tasteKey(p.word, p.phones)];
  return (entry.identity = identityFor(p, 0, own?.feelings ?? p.feelings, undefined, brief));
}
function cardIdentity(entry: Entry, scope: string) {
  if (scope === "identities") return entry.identity;
  const p = getProfile(entry);
  if (!p) return undefined;
  const collection = scope === "results" ? activeCollection : state.collections.find(c => c.id === scope);
  const brief = collection?.settings ? mixForSettings(collection.settings) : entry.identity?.brief;
  const feelings = state.interpretations[tasteKey(p.word,p.phones)]?.feelings ?? p.feelings;
  const cacheKey = `${key(entry)}|${JSON.stringify(brief)}|${JSON.stringify(feelings)}`;
  if (!identityCache.has(cacheKey)) identityCache.set(cacheKey, identityFor(p,0,feelings,undefined,brief));
  return identityCache.get(cacheKey);
}
function card(entry: Entry, ranked = false, scope = "results") {
  const p = getProfile(entry),
    identity = cardIdentity(entry, scope);
  const domain = nameFrom(entry.name).domain,
    result = entry.domain,
    saved = !!identity && savedIdentities().some((i) => i.id === identity.id);
  return `<article class="name-card pin" data-name="${h(entry.name)}" data-identity="${h(entry.identity?.id ?? "")}" data-preview-scope="${h(scope)}"><div class="pin-art"><button class="pin-open" data-open="${h(entry.name)}" aria-label="Open ${h(entry.name)} identity">${identity ? paletteCard(identity, "pin-preview") : `<div class="unread-card"><strong class="name-open">${h(entry.name)}</strong></div>`}</button><button class="save-identity" data-save-identity aria-pressed="${saved}" aria-label="${saved ? "Unsave" : "Save"} ${h(entry.name)} identity" title="${saved ? "Saved" : "Save identity"}">${saved ? "♥" : "♡"}</button></div><div class="pin-meta"><span class="domain-line">${h(domain ?? "Reference word")}</span><span class="domain-status ${result?.status === "possibly available" ? "available" : ""}" title="${h(result?.status ?? "not checked")}">${result?.status === "possibly available" ? "Available*" : h(result?.status ?? "not checked")}</span>${ranked && p ? `<p class="rank-reason">${h(tasteModel.reason(p))}</p>` : ""}</div></article>`;
}
function renderResults() {
  document.body.classList.toggle("has-results", !!activeCollection);
  $("#target-preview").hidden = !!activeCollection;
  const items = resultsOrder ?? activeCollection?.items ?? [];
  $("#results").innerHTML = items.map((e) => card(e, !!resultsOrder)).join("");
  $("#results").dataset.count = String(items.length);
  $("#results-tools").hidden = !items.length;
  $("#results-count").textContent =
    `${items.length} identities${activeCollection?` · ${activeCollection.title}`:""}${resultsOrder ? " · ranked for you" : ""}`;
  $("#original-results").hidden = !resultsOrder;
  $<HTMLButtonElement>("#rerank-results").disabled =
    busy || !items.length || !tasteModel.count;
  $("#load-more").hidden =
    busy || paused || !activeCollection || !!activeCollection.exhausted;
  $("#pause").hidden = !busy;
  $("#resume").hidden = !paused;
  $<HTMLButtonElement>(".generate-button").disabled = busy;
  maybeAutoLoad();
  $("#results-title").textContent =
    activeCollection?.title ?? "See where it takes you";
}
function updateLibrary() {
  $("#collection-count").textContent = String(savedIdentities().length);
  const model = (tasteModel = learnTaste(effectiveFeedback()));
  $("#taste-summary").textContent =
    `${savedIdentities().length} saved · ${model.likes} liked · ${model.dislikes} passed`;
}
function workerForSearch() {
  if (worker) return worker;
  worker = new Worker(new URL("./lookup.worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = ({ data: msg }) => {
    const rpc=workerRequests.get(msg.id);
    if(rpc && ['cache','error'].includes(msg.type)) {
      workerRequests.delete(msg.id);
      if(msg.error) rpc.reject(new Error(msg.error)); else rpc.resolve(msg.stats);
      return;
    }
    if (msg.type === "checked") {
      const entry = pendingChecks.get(msg.id);
      if (!entry) return;
      pendingChecks.delete(msg.id);
      if (msg.error) {
        notice(msg.error);
        renderDomain();
        return;
      }
      entry.domain = msg.row;
      for (const c of state.collections)
        for (const e of c.items)
          if (nameFrom(e.name).domain === msg.domain) e.domain = msg.row;
      persist();
      renderResults();
      if (!$("#collections").hidden) renderCollections();
      if (detailEntry && nameFrom(detailEntry.name).domain === msg.domain) {
        detailEntry.domain = msg.row;
        renderDomain();
      }
      return;
    }
    if (msg.id !== activeRequest || !activeCollection) return;
    if (msg.error && msg.type !== "paused") {
      busy = false;
      paused = true;
      persist();
      $("#search-status").textContent = msg.error;
      renderResults();
      return;
    }
    if (msg.type === "row") {
      const name = cap(msg.row.domain.replace(/\.com$/, ""));
      if (
        activeCollection.items.length < 10000 && !activeCollection.items.some(
          (e) => e.name.toLowerCase() === name.toLowerCase(),
        )
      )
        activeCollection.items.push(generatedEntry(name, msg.row));
      $("#search-status").textContent =
        `${activeCollection.items.length} names collected. Still checking…`;
      persist();
      renderResults();
    } else if (msg.type === "generated") {
      for (const name of msg.names)
        if (activeCollection.items.length < 10000 && !activeCollection.items.some((e) => e.name === name))
          activeCollection.items.push(generatedEntry(name));
      finishPage(msg.names.length);
    } else if (msg.type === "done") finishPage(msg.emitted);
    else if (msg.type === "progress")
      $("#search-status").textContent =
        `Checked ${msg.cursor} candidates · ${activeCollection.items.length} names collected…`;
    else if (msg.type === "paused") {
      busy = false;
      paused = true;
      persist();
      renderResults();
      $("#search-status").textContent =
        "Paused. Your collected names are saved.";
    }
  };
  worker.onerror = () => {
    for(const pending of workerRequests.values()) pending.reject(new Error('Search worker stopped.'));
    workerRequests.clear();
    busy = false;
    paused = true;
    worker?.terminate();
    worker = undefined;
    $("#search-status").textContent =
      "The search worker stopped. Resume to retry this batch.";
    persist();
    renderResults();
  };
  return worker;
}
const pendingChecks = new Map<number, Entry>();
function finishPage(emitted: number) {
  busy = false;
  paused = false;
  activeCollection!.page = currentPage;
  activeCollection!.exhausted =
    emitted < pageSize || activeCollection!.items.length >= 10000;
  $("#search-status").textContent =
    activeCollection!.checked ? "* No registry record found. Confirm with a registrar." : "Domains not checked.";
  persist();
  updateLibrary();
  renderResults();
}
function runPage() {
  if (!activeCollection?.settings || busy) return;
  if(activeCollection.checked && !navigator.onLine) {
    paused=true; $('#search-status').textContent='Offline. Reconnect to check domains, then Resume.';renderResults();return;
  }
  busy = true;
  paused = false;
  resultsOrder = undefined;
  activeRequest = ++request;
  renderResults();
  $("#search-status").textContent = activeCollection.checked
    ? "Finding names and checking .com registrations…"
    : "Finding names…";
  workerForSearch().postMessage({
    type: activeCollection.checked ? "search" : "generate",
    id: activeRequest,
    settings: activeCollection.settings,
    count: pageSize,
    page: currentPage,
    filtered: activeCollection.filtered ?? true,
    refresh: activeCollection.refresh ?? false,
    options: activeCollection.lookup,
  });
}
function stopSearch() {
  worker?.terminate(); worker=undefined;
  for(const pending of workerRequests.values()) pending.reject(new Error('Search replaced.'));
  workerRequests.clear(); pendingChecks.clear();
  busy=false; paused=false; activeRequest=++request;
}
function startSearch(value: unknown = draft, reference?: string, originalReference = reference) {
  const config=readConfig(value);
  if(state.collections.length>=500) throw new Error('500 searches saved. Export a backup and remove unneeded searches in History.');
  boardSearchVersion++; setBoardBusy(false);
  stopSearch();
  applyConfiguration(config);
  referenceName=reference; referenceInput=originalReference;
  syncBoardReference();
  pageSize=config.count; currentPage=config.page; userScrolled=false;
  activeCollection={id:crypto.randomUUID(),title:configTitle(config),createdAt:Date.now(),items:[],
    settings:config.settings,page:config.page-1,startPage:config.page,count:config.count,checked:config.checked,
    filtered:config.filtered,refresh:config.refresh,lookup:config.lookup,...(reference?{reference}:{}),...(originalReference?{referenceInput:originalReference}:{})};
  state.collections.unshift(activeCollection);
  persist(); updateLibrary(); showTab('explore'); runPage();
  return activeCollection.id;
}
function startFromControls() {
  try { startSearch(draft,referenceName,referenceInput); }
  catch(error) { notice((error as Error).message); }
}
function nextSeed() { return crypto.getRandomValues(new Uint32Array(1))[0]; }
function setBoardBusy(value: boolean) {
  $('#generate-form').setAttribute('aria-busy',String(value));
  $<HTMLButtonElement>('.generate-button').disabled=value;
}
function syncBoardReference() {
  $<HTMLInputElement>('#board-reference').value=referenceName ?? '';
  const status=$('#board-search-status');
  status.hidden=!referenceInput || referenceInput.toLowerCase()===referenceName?.toLowerCase();
  status.innerHTML=status.hidden?'':`Using <strong>${h(referenceName)}</strong> for “${h(referenceInput)}”. <button id="undo-reference" class="text-button">Undo</button>`;
  const undo=status.querySelector<HTMLButtonElement>('button');
  if(undo) undo.onclick=()=>{boardSearchVersion++;setBoardBusy(false);$<HTMLInputElement>('#board-reference').value=referenceInput!;status.hidden=true;$('#board-reference').focus();};
}
async function quickSearch(raw: string) {
  raw=raw.trim();
  const version=++boardSearchVersion, status=$('#board-search-status');
  $<HTMLInputElement>('#board-reference').value=raw;
  setBoardBusy(true);status.hidden=false;status.textContent=`Finding a fit for ${raw}…`;
  if(busy) pauseSearch();
  try {
    const reading=await readName(raw);
    if(version!==boardSearchVersion) return;
    const result=await analyze('quick-fit',reading.name,{phones:reading.reading.phones});
    if(version!==boardSearchVersion) return;
    return startSearch(searchFromFit(result.fit,readConfig({...draft,settings:{...draft.settings,seed:nextSeed()}})),result.reference,raw);
  } catch(error) { if(version===boardSearchVersion) {status.textContent=(error as Error).message;status.hidden=false;} }
  finally {if(version===boardSearchVersion)setBoardBusy(false);}
}
$('#board-reference').oninput=()=>{boardSearchVersion++;setBoardBusy(false);$('#board-search-status').hidden=true;};
$('#generate-form').onsubmit=event=>{
  event.preventDefault();
  const query=$<HTMLInputElement>('#board-reference').value.trim();
  if(query && query.toLowerCase()!==referenceName?.toLowerCase()) void quickSearch(query);
  else {if(!query){referenceName=undefined;referenceInput=undefined;}startFromControls();}
};
$('#tune-search').onclick=startFromControls;
function nextPage() {
  if(busy || paused || !activeCollection || activeCollection.exhausted) return;
  userScrolled=false; currentPage=activeCollection.page+1; runPage();
}
$("#load-more").onclick=nextPage;
function pauseSearch() {
  if(!busy) return;
  if(activeCollection?.checked) workerForSearch().postMessage({type:'pause'});
  else stopSearch();
  busy=false;paused=true;activeRequest=++request;persist();renderResults();
  $('#search-status').textContent='Paused. Collected names are saved.';
}
$("#pause").onclick=pauseSearch;
$("#resume").onclick=()=>runPage();
function randomSearch() { referenceName=undefined; return startSearch(freshConfig(draft)); }
$(".brand").onclick=event=>{event.preventDefault();try {randomSearch();} catch(error){notice((error as Error).message);}};
function maybeAutoLoad() {
  if(!preferences().autoLoad || !userScrolled || busy || paused || !activeCollection || activeCollection.exhausted ||
    $('#explore').hidden || document.querySelector('dialog[open]')) return;
  const button=$('#load-more');
  if(!button.hidden && button.getBoundingClientRect().top < innerHeight+120) nextPage();
}
for(const name of ['wheel','touchmove'] as const) window.addEventListener(name,()=>{if($('#explore').hidden || document.querySelector('dialog[open]'))return;userScrolled=true;requestAnimationFrame(maybeAutoLoad);},{passive:true});
window.addEventListener('keydown',event=>{if(['PageDown','End','ArrowDown',' '].includes(event.key) &&
  !(event.target as HTMLElement).closest('input,textarea,select,button,summary')) userScrolled=true;});
window.addEventListener('scroll',()=>{if(scrollY>0) requestAnimationFrame(maybeAutoLoad);},{passive:true});
new IntersectionObserver(()=>maybeAutoLoad(),{rootMargin:'120px'}).observe($('#load-more'));
window.addEventListener("offline", () => {
  if (busy && activeCollection?.checked && !navigator.onLine) {
    pauseSearch();
    workerForSearch().postMessage({ type: "offline" });
    $("#search-status").textContent = "Offline. Your collected names are safe.";
  }
});

function likes(): Entry[] {
  return Object.values(state.feedback)
    .filter((f) => f.vote === 1)
    .sort((a, b) => b.at - a.at)
    .map((f) => ({
      name: f.name,
      phones: f.phones,
      source: "Pronunciation used for your rating",
      domain: state.collections
        .flatMap((c) => c.items)
        .find((e) => e.name.toLowerCase() === f.name.toLowerCase())?.domain,
    }));
}
function collectionItems() {
  if (selectedCollection === "identities")
    return savedIdentities().map((identity) => ({
      name: identity.name,
      phones: identity.phones,
      source: identity.readingSource,
      identity,
      domain: state.collections
        .flatMap((c) => c.items)
        .find((e) => e.name.toLowerCase() === identity.name.toLowerCase())
        ?.domain,
    }));
  return selectedCollection === "likes"
    ? likes()
    : (state.collections.find((c) => c.id === selectedCollection)?.items ?? []);
}
function renderCollections() {
  updateLibrary();
  $("#collection-select").innerHTML =
    `<option value="identities">Saved identities</option><option value="likes">Liked names</option>${state.collections.map((c) => `<option value="${h(c.id)}">${h(c.title)} · ${c.items.length} names · ${h(new Date(c.createdAt).toLocaleDateString())}</option>`).join("")}`;
  if (
    selectedCollection !== "identities" &&
    selectedCollection !== "likes" &&
    !state.collections.some((c) => c.id === selectedCollection)
  )
    selectedCollection = "identities";
  $<HTMLSelectElement>("#collection-select").value = selectedCollection;
  const items = collectionOrder ?? collectionItems();
  $("#collection-results").innerHTML = items
    .slice(0, collectionLimit)
    .map((e) => card(e, !!collectionOrder, selectedCollection))
    .join("");
  $("#collection-results").dataset.count = String(items.length);
  $("#collection-status").textContent = items.length
    ? `${items.length} names · ${collectionOrder ? "your taste" : "original order"}`
    : "Heart an identity to save it here.";
  $("#collection-more").hidden = items.length <= collectionLimit;
  $("#original-collection").hidden = !collectionOrder;
  const collection = state.collections.find((c) => c.id === selectedCollection);
  $("#continue-collection").hidden =
    !collection?.settings || !!collection.exhausted;
  $<HTMLButtonElement>("#continue-collection").disabled = busy;
  $<HTMLButtonElement>("#rerank-collection").disabled =
    !items.length || !tasteModel.count;
}
$("#continue-collection").onclick = () => {
  if (busy) return;
  activeCollection = state.collections.find((c) => c.id === selectedCollection);
  if (!activeCollection?.settings) return;
  applyConfiguration(collectionConfig(activeCollection));
  referenceName=activeCollection.reference;referenceInput=activeCollection.referenceInput;syncBoardReference();
  pageSize = activeCollection.count ?? 24;
  currentPage = activeCollection.page + 1;
  $<HTMLDetailsElement>("#composer-wrap").open = false;
  renderMix();
  showTab("explore");
  runPage();
};
$("#collection-select").onchange = () => {
  selectedCollection = $<HTMLSelectElement>("#collection-select").value;
  collectionOrder = undefined;
  collectionLimit = 60;
  renderCollections();
};
$("#collection-more").onclick = () => {
  collectionLimit += 60;
  renderCollections();
};
async function rerank(where: "results" | "collection") {
  const collectionId =
    where === "results" ? activeCollection?.id : selectedCollection;
  const items =
      where === "results"
        ? [...(activeCollection?.items ?? [])]
        : [...collectionItems()],
    button = $<HTMLButtonElement>(`#rerank-${where}`);
  button.disabled = true;
  button.textContent = "Reading your collection…";
  try {
    for (const item of items) {
      try {
        await resolveEntry(item);
      } catch {
        /* Unreadable names stay last, in their original order. */
      }
    }
    const model = identityTaste(savedIdentities(), effectiveFeedback());
    const sorted = items
      .map((item, index) => {
        const p = getProfile(item),
          identity = cardIdentity(item, where === "results" ? "results" : selectedCollection);
        return {
          item,
          index,
          score: p && identity ? model.score(identity, p) : -3,
        };
      })
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map((r) => r.item);
    if (
      collectionId !==
      (where === "results" ? activeCollection?.id : selectedCollection)
    )
      return;
    if (where === "results") resultsOrder = sorted;
    else collectionOrder = sorted;
    persist();
    renderResults();
    renderCollections();
  } finally {
    button.textContent = "Rank for my taste";
    button.disabled = false;
  }
}
$("#rerank-results").onclick = () => void rerank("results");
$("#rerank-collection").onclick = () => void rerank("collection");
$("#original-results").onclick = () => {
  resultsOrder = undefined;
  renderResults();
};
$("#original-collection").onclick = () => {
  collectionOrder = undefined;
  renderCollections();
};
$("#reset-taste").onclick = () => {
  if (!tasteModel.count) return;
  if (
    !confirm(
      "Reset explicit name likes and passes? Saved identities will still inform your taste. Unsave those separately to remove their signal.",
    )
  )
    return;
  state.feedback = {};
  resultsOrder = undefined;
  collectionOrder = undefined;
  persist();
  renderResults();
  renderCollections();
  if (detailEntry) renderVotes();
};
function findEntry(name: string, identityId?: string): Entry | undefined {
  if (identityId) {
    const exact = [
      ...(activeCollection?.items ?? []),
      ...collectionItems(),
      ...(detailEntry ? [detailEntry] : []),
    ].find((e) => e.identity?.id === identityId);
    if (exact) return exact;
  }
  if (detailEntry?.name === name) return detailEntry;
  return (
    activeCollection?.items.find((e) => e.name === name) ??
    collectionItems().find((e) => e.name === name) ??
    state.collections.flatMap((c) => c.items).find((e) => e.name === name)
  );
}
async function vote(entry: Entry, value: 1 | -1) {
  try {
    const p = await resolveEntry(entry),
      id = tasteKey(p.word, p.phones);
    if (!state.feedback[id] && Object.keys(state.feedback).length >= 10000) {
      notice(
        "The taste model has reached 10,000 ratings. Export a backup before resetting it.",
      );
      return;
    }
    if (state.feedback[id]?.vote === value) delete state.feedback[id];
    else state.feedback[id] = feedbackFor(p, value);
    persist();
    updateLibrary();
    renderResults();
    if (!$("#collections").hidden) renderCollections();
    renderVotes();
  } catch (error) {
    notice((error as Error).message);
  }
}
document.addEventListener("click", (event) => {
  const target = event.target as HTMLElement,
    open = target.closest<HTMLElement>("[data-open]"),
    voting = target.closest<HTMLElement>("[data-vote]");
  if (open) {
    const entry = findEntry(
      open.dataset.open!,
      open.closest<HTMLElement>("[data-identity]")?.dataset.identity,
    );
    if (entry) void openEntry(entry, open.closest<HTMLElement>(".pin")!.dataset.previewScope!);
  }
  const save = target.closest<HTMLElement>("[data-save-identity]");
  if (save) {
    const article = save.closest<HTMLElement>("[data-name]"),
      entry = article
        ? findEntry(article.dataset.name!, article.dataset.identity)
        : detailEntry;
    if (entry) {
      const scope = article?.dataset.previewScope ?? detailCardScope,
        snapshot = article ? cardIdentity(entry, scope!) : detailIdentity;
      void saveIdentity(entry, snapshot, scope);
    }
  }
  if (voting) {
    const entry = findEntry(
      voting.closest<HTMLElement>("[data-name]")?.dataset.name ??
        detailEntry?.name ??
        "",
    );
    if (entry) void vote(entry, Number(voting.dataset.vote) as 1 | -1);
  }
});

async function openEntry(entry: Entry, scope: string) {
  $("#word-reading").replaceChildren();
  const epoch = ++detailEpoch;
  detailEntry = entry;
  detailHost = $("#name-detail");
  detailHost.innerHTML = '<p role="status">Reading this name…</p>';
  $<HTMLDialogElement>("#name-dialog").showModal();
  try {
    const p = await resolveEntry(entry);
    if (epoch !== detailEpoch) return;
    detailCollection=scope === "results" ? activeCollection : state.collections.find(c=>c.id===scope) ?? state.collections.find(c=>c.items.some(e=>e.identity?.id===entry.identity?.id));
    showReading(entry, p, detailHost, cardIdentity(entry, scope));
    detailCardScope = scope;
  } catch (error) {
    detailHost.textContent = (error as Error).message;
  }
}
$("#read-form").onsubmit = async (event) => {
  $("#name-detail").replaceChildren();
  event.preventDefault();
  const epoch = ++detailEpoch,
    word = $<HTMLInputElement>("#read-word").value.trim(),
    mode = $<HTMLSelectElement>("#reading-mode").value,
    supplied = $<HTMLInputElement>("#reading-value").value.trim();
  $("#read-status").textContent = "Reading the word…";
  try {
    if (mode !== "dictionary" && !supplied)
      throw new Error("Enter the pronunciation you want to use.");
    const reading = await readWord(
      nameFrom(word).name,
      mode === "reading" ? supplied : undefined,
      mode === "phones" ? supplied : undefined,
    );
    if (epoch !== detailEpoch) return;
    const entry = {
        name: nameFrom(word).name,
        phones: reading.phones,
        source: reading.source,
      },
      p = impression(entry.name, reading);
    profiles.set(key(entry), p);
    detailCollection=undefined;
    showReading(entry, p, $("#word-reading"), cardIdentity(entry, "read"));
    $("#read-status").textContent = "";
  } catch (error) {
    if (epoch === detailEpoch)
      $("#read-status").textContent = (error as Error).message;
  }
};
function readingKey() {
  return tasteKey(detailProfile!.word, detailProfile!.phones);
}
function showReading(entry: Entry, p: Impression, host: HTMLElement, identity = entry.identity) {
  detailCardScope = undefined;
  detailEntry = entry;
  detailProfile = p;
  detailHost = host;
  detailVariant = identity?.variant ?? 0;
  detailFontId = identity?.fontId;
  detailIdentity = identity ? structuredClone(identity) : undefined;
  const own = state.interpretations[tasteKey(p.word, p.phones)],
    review = WORD_NOTES[p.word.toLowerCase()], wordReading = identity?.reading;
  detailMix = identity
    ? { ...identity.feelings }
    : own
      ? { ...own.feelings }
      : { ...p.feelings };
  const sourceConfig=identity?.origin?.config ?? (detailCollection?.settings?collectionConfig(detailCollection):undefined);
  if(sourceConfig && detailIdentity) detailIdentity.origin={title:identity?.origin?.title ?? detailCollection?.title ?? 'Saved search',config:structuredClone(sourceConfig)};
  const shape=pronunciation(p.phones,p.source).structure;
  const headline=strongest(p.feelings,3);
  host.innerHTML = `<div class="reading-columns"><section class="palette-section"><div id="detail-palette"></div></section><section class="reading-info"><div class="reading-head"><div><h2 id="detail-title">${h(p.word)}</h2></div></div><div id="detail-domain"></div>
  <section class="word-character"><p class="eyebrow">Sound character</p><div class="trait-pills">${headline.map(([f])=>`<span>${cap(f)}</span>`).join('')}</div></section>
  <section id="name-discovery" aria-label="Search from this name"></section>
  ${sourceConfig ? `<details class="search-context"><summary>Original search · ${h(identity?.origin?.title ?? detailCollection?.title ?? "Saved search")}</summary><div class="trait-pills">${Object.entries(sourceConfig.settings.feelingTarget ?? mixForSettings(sourceConfig.settings)).map(([f,v])=>`<span>${cap(f)} ${Math.round(v!*100)}</span>`).join('')}</div><p class="tiny">${sourceConfig.settings.length} letters · ${sourceConfig.settings.syllables ?? 'Auto'} vowel groups${detailCollection?.reference?` · Like ${h(detailCollection.reference)}`:''}</p><dl class="compact-facts">${DIALS.map(d=>`<div><dt>${d==='energy'?'Sharpness':cap(d)}</dt><dd>${resolveProfile(sourceConfig.settings)[d].toFixed(1)} / 10</dd></div>`).join('')}<div><dt>Opening</dt><dd>${h(sourceConfig.settings.opening ?? 'any')}</dd></div><div><dt>Ending</dt><dd>${h(resolveProfile(sourceConfig.settings).ending)}</dd></div><div><dt>Seed</dt><dd>${h(sourceConfig.settings.seed)}</dd></div></dl><details><summary>Full JSON</summary><pre>${h(JSON.stringify(sourceConfig,null,2))}</pre></details><button id="replay-detail" class="secondary">Rerun original search</button></details>` : ''}
  <details class="name-insights"><summary>About this name</summary><p class="shape-line">${shape.syllables} vowel groups · ${shape.opening==='cluster'?'Cluster opening':shape.opening==='vowel'?'Vowel opening':'Consonant opening'} · ${shape.ending==='open'?'Open ending':'Closed ending'}</p>
  <div id="detail-votes" class="detail-votes" data-name="${h(entry.name)}"></div>
  <details class="evidence"><summary>Sound & pronunciation</summary><p class="phones">${h(p.phones.join(' · '))}</p><p class="tiny">${h(p.source)}</p><button class="text-button" id="change-reading">Change pronunciation</button><div class="spectrum">${strongest(p.feelings,10).map(([f,v])=>`<div><span>${cap(f)}</span><div class="bar" role="meter" aria-label="${cap(f)} sound impression" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v*100)}"><i style="width:${v*100}%"></i></div><small>${Math.round(v*100)}</small></div>`).join('')}</div><details><summary>Sound attributes</summary><dl class="compact-facts">${Object.entries(p.axes).map(([axis,value])=>`<div><dt>${h(({activity:'Quiet ↔ Active',weight:'Light ↔ Heavy',edge:'Soft ↔ Sharp',flow:'Clipped ↔ Flowing',brightness:'Dark ↔ Bright',novelty:'Familiar ↔ Unusual'} as Record<string,string>)[axis])}</dt><dd>${(value*10).toFixed(1)} / 10</dd></div>`).join('')}</dl></details><ul>${p.cues.map(c=>`<li>${h(c)}</li>`).join('')}</ul><details><summary>Limits & research</summary><p class="tiny">${h(p.research.note)}</p><ul>${p.uncertainty.map(c=>`<li>${h(c)}</li>`).join('')}</ul>${p.research.gaps.length?'':`<table><thead><tr><th>LEX-ICON dimension</th><th>Sound cue</th></tr></thead><tbody>${p.research.scales.filter(s=>!['Masculine-Feminine','Beautiful-Ugly'].includes(s.dimension)).map(s=>`<tr><td>${h(s.left)} ↔ ${h(s.right)}</td><td>${h(s.leans??'Neutral')} (${s.score!.toFixed(2)})</td></tr>`).join('')}</tbody></table>`}<p class="tiny">Sound associations, not meanings or measured emotion probabilities.</p></details></details>
  ${(wordReading || review)?`<details class="meaning-note"><summary>Associations</summary><p>${h(wordReading?.summary ?? review!.note)}</p><p class="tiny">${h(wordReading?.caveat ?? review!.tension)}</p></details>`:''}
  <details class="interpretation"><summary>Your interpretation ${own?'· saved':''}</summary><div id="interpretation-sliders">${sliders(detailMix,'data-interpretation',true)}</div><label>Your associations<textarea id="association-note" maxlength="2000" rows="3" placeholder="What does it remind you of?">${h(own?.note??'')}</textarea></label><button class="secondary" id="save-interpretation">Save interpretation</button><button class="quiet" id="reset-interpretation">Reset to sound</button><p id="interpretation-status" role="status"></p></details>
  </details><details class="design-options"><summary>Design details</summary><div id="detail-design-options"></div></details></section></div>`;
  renderVotes();
  renderDomain();
  renderPalette(true);
  $("#change-reading").onclick = () => {
    $<HTMLDialogElement>("#name-dialog").close();
    showTab("read");
    $<HTMLInputElement>("#read-word").value = entry.name;
    $<HTMLSelectElement>("#reading-mode").value = "phones";
    $<HTMLInputElement>("#reading-value").value = p.phones.join(" ");
    $<HTMLDetailsElement>("#read-form details").open = true;
    $<HTMLInputElement>("#reading-value").focus();
  };
  $("#interpretation-sliders").oninput = (event) => {
    const input = event.target as HTMLInputElement,
      f = input.dataset.interpretation as Feeling;
    if (!f) return;
    const value = Number(input.value) / 100;
    if (value === 0 && Object.values(detailMix).filter(Boolean).length === 1) {
      input.value = "5";
      detailMix[f] = 0.05;
    } else detailMix[f] = value;
    input.closest("label")!.querySelector("output")!.textContent = input.value;
    detailVariant = 0;
    renderPalette();
  };
  $("#save-interpretation").onclick = () => {
    if (
      !Object.hasOwn(state.interpretations, readingKey()) &&
      Object.keys(state.interpretations).length >= 10000
    ) {
      notice(
        "This library has reached 10,000 interpretations. Export a backup to preserve them.",
      );
      return;
    }
    state.interpretations[readingKey()] = {
      feelings: { ...detailMix },
      note: $<HTMLTextAreaElement>("#association-note").value,
    };
    const saved = persist();
    $("#interpretation-status").textContent = saved
      ? "Your interpretation is saved in this browser."
      : "Kept for this session. Export a backup to save it.";
  };
  $("#reset-interpretation").onclick = () => {
    delete state.interpretations[readingKey()];
    persist();
    const reset=identityFor(p,0,p.feelings,undefined,sourceConfig?mixForSettings(sourceConfig.settings):undefined);
    if(identity?.origin) reset.origin=structuredClone(identity.origin);
    showReading(entry, p, host, reset);
  };
  const search = (config: SearchConfig, reference: string) => {
    try { startSearch(config, reference, p.word); $<HTMLDialogElement>('#name-dialog').close(); }
    catch(error) { notice((error as Error).message); }
  };
  mountDiscovery(host.querySelector<HTMLElement>('#name-discovery')!, p, {
    base: readConfig({...draft, settings:{...draft.settings,seed:nextSeed()}}),
    analyze,
    search,
    tune: (config, reference) => {
      applyConfiguration(config); referenceName=reference;referenceInput=p.word;syncBoardReference();
      $<HTMLDialogElement>('#name-dialog').close(); showTab('settings');
    },
  });
  const replay=host.querySelector<HTMLButtonElement>('#replay-detail');
  if(replay) replay.onclick=()=>{startSearch(sourceConfig!,detailCollection?.reference,detailCollection?.referenceInput);$<HTMLDialogElement>('#name-dialog').close();};

}
function renderVotes() {
  if (!detailProfile || !detailHost?.querySelector("#detail-votes")) return;
  const v = state.feedback[readingKey()]?.vote;
  detailHost.querySelector("#detail-votes")!.innerHTML =
    `<button class="secondary" data-vote="1" aria-pressed="${v === 1}">${v === 1 ? "Name liked" : "Like name"}</button><button class="quiet" data-vote="-1" aria-pressed="${v === -1}">${v === -1 ? "Passed" : "Not for me"}</button>`;
}
function renderDomain() {
  if (!detailEntry || !detailHost?.querySelector("#detail-domain")) return;
  const domain = nameFrom(detailEntry.name).domain,
    row = detailEntry.domain;
  const box = detailHost.querySelector("#detail-domain")!;
  box.innerHTML = domain
    ? `<p class="detail-domain-line"><span>${h(domain)} · ${h(row?.status ?? "not checked")}</span><button class="text-button" id="check-domain">${row ? "Recheck" : "Check .com"}</button></p>${row ? `<p class="tiny">${h(row.source)} · ${h(new Date(row.checkedAt).toLocaleString())}. ${row.status === "possibly available" ? "No registration found; confirm at a registrar." : ""}</p>` : ""}`
    : '<p class="tiny">This reference is not a single .com label.</p>';
  if (domain)
    detailHost.querySelector<HTMLButtonElement>("#check-domain")!.onclick =
      () => {
        detailHost!.querySelector<HTMLButtonElement>(
          "#check-domain",
        )!.disabled = true;
        const id = ++request;
        pendingChecks.set(id, detailEntry!);
        workerForSearch().postMessage({
          type: "check",
          id,
          domain,
          fresh: Date.now(),
        });
        detailHost!.querySelector("#check-domain")!.textContent = "Checking…";
      };
}
async function saveIdentity(entry: Entry, snapshot?: Identity, scope?: string) {
  try {
    const p = await resolveEntry(entry),
      identity = snapshot ?? entryIdentity(entry, p)!;
    const list = savedIdentities(),
      index = list.findIndex((i) => i.id === identity.id);
    if (index >= 0) list.splice(index, 1);
    else {
      if (list.length >= 10000)
        throw new Error(
          "Export a backup before saving more than 10,000 identities.",
        );
      const choice=structuredClone(identity);
      const source=scope==='results'?activeCollection:scope?state.collections.find(c=>c.id===scope):detailCollection;
      if(source?.settings) choice.origin={title:source.title,config:collectionConfig(source)};
      list.unshift(choice);
    }
    persist();
    updateLibrary();
    renderResults();
    if (!$("#collections").hidden) renderCollections();
    if (detailIdentity) renderPalette(true);
  } catch (error) {
    notice((error as Error).message);
  }
}
function fontOptions(selected: string, query = "") {
  const recommendedIds = detailIdentity?.reading?.fonts ?? [];
  const ranked = fontRecommendations(detailMix, detailProfile).sort((a,b) => {
    const rank = (id: string) => recommendedIds.includes(id) ? recommendedIds.indexOf(id) : 99;
    return rank(a.id) - rank(b.id);
  }),
    search = query.trim().toLowerCase();
  const matches = ranked.filter(
    (f) =>
      !search ||
      [f.display, f.body, ...f.tags].join(" ").toLowerCase().includes(search),
  );
  const option = (f: (typeof FONT_PAIRS)[number]) =>
    `<option value="${f.id}" ${f.id === selected ? "selected" : ""}>${h(fontLabel(f))}</option>`;
  const recommended = matches.slice(0, 6),
    remaining = matches.slice(6),
    groups = [...new Set(remaining.map((f) => f.tags[0]))];
  return (
    (matches.some((f) => f.id === selected)
      ? ""
      : `<optgroup label="Current pairing">${option(FONT_PAIRS.find((f) => f.id === selected)!)}</optgroup>`) +
    (matches.length
      ? `<optgroup label="${search ? "Matching styles" : "Suggested for this word"}">${recommended.map(option).join("")}</optgroup>`
      : "<option disabled>No matching styles</option>") +
    groups
      .map(
        (group) =>
          `<optgroup label="${h(group)}">${remaining
            .filter((f) => f.tags[0] === group)
            .map(option)
            .join("")}</optgroup>`,
      )
      .join("")
  );
}
function renderPalette(preserve = false) {
  if (!detailProfile || !detailHost) return;
  if (!preserve || !detailIdentity) {
    const origin=detailIdentity?.origin;
    detailIdentity = identityFor(
      detailProfile,
      detailVariant,
      detailMix,
      detailFontId,
      preserve ? detailIdentity?.brief : detailMix,
    );
    if(origin) detailIdentity.origin=origin;
  }
  const p = detailIdentity.palette,
    font = FONT_PAIRS.find((f) => f.id === detailIdentity!.fontId)!,
    checks = paletteChecks(p),
    target = detailHost.querySelector("#detail-palette")!,
    saved = savedIdentities().some((i) => i.id === detailIdentity!.id);
  const openDesign=[...detailHost.querySelectorAll<HTMLDetailsElement>("#detail-design-options details[open]")].map(d=>d.className);
  const content = `${paletteCard(detailIdentity)}<div class="palette-tools"><button class="primary" data-save-identity aria-pressed="${saved}">${saved ? "♥ Saved identity" : "♡ Save identity"}</button><button class="quiet" id="export-identity">Export identity</button></div><details class="identity-editor"><summary>Edit colors & type</summary><div class="identity-controls"><button class="secondary" id="another-palette">Next palette ↻</button><label>${FONT_PAIRS.length} free font pairings<input type="search" id="font-search" placeholder="Search serif, mono, playful, Sora…"></label><label>Font pairing<select id="font-pair">${fontOptions(font.id)}</select></label></div></details><details class="design-notes"><summary>Why this pairing?</summary>${detailIdentity.reading ? `<p>${h(detailIdentity.reading.summary)}</p><p class="muted">${h(detailIdentity.reading.caveat)}</p><p class="tiny">AI interpretation · ${h(detailIdentity.reading.model)} · not a listener study.</p>` : ""}<p class="font-explanation">Mood sets the direction. Sound and letter shape guide the pairing.</p><p class="tiny">Editorial choices. Stable for this name and mood.</p><p class="font-tags">${font.tags.map((tag) => `<span>${h(tag)}</span>`).join("")}</p><p class="font-explanation">${h(font.character)}</p><p class="tiny">Display: ${h(font.display === "Funnel" ? "Funnel Display" : font.display)} · Body: ${h(font.body)}. Self-hosted, open-license fonts. Pairings are design judgments.</p><p class="muted">${h(p.note)}</p></details><details class="token-details"><summary>Color values</summary><div class="color-tokens">${(["canvas", "ink", "accent", "accentText", "onAccent", "support", "onSupport"] as const).map((role) => `<div><i style="background:${p[role]}" aria-hidden="true"></i><span>${role.replace(/([A-Z])/g, " $1").toLowerCase()}<code>${p[role]}</code></span></div>`).join("")}</div></details><details class="contrast-report"><summary>Readability · ${checks.filter((c) => c.pass).length}/${checks.length} pairs pass</summary><table><caption class="sr-only">Contrast for the roles used in this preview</caption><thead><tr><th>Used pair</th><th>Ratio</th><th>Result</th></tr></thead><tbody>${checks.map((c) => `<tr><td>${c.label}</td><td>${c.ratio.toFixed(2)}:1</td><td>${c.pass ? "Pass" : "Fail"} ≥ ${c.minimum}:1</td></tr>`).join("")}</tbody></table><p class="tiny">Text pairs need 4.5:1; control boundaries need 3:1. Decorative swatches are not text backgrounds.</p></details>`;
  const cut=content.indexOf('<details class="identity-editor">');
  target.innerHTML=content.slice(0,cut);
  detailHost.querySelector('#detail-design-options')!.innerHTML=content.slice(cut);
  for(const d of detailHost.querySelectorAll<HTMLDetailsElement>('#detail-design-options details')) d.open=openDesign.includes(d.className);
  detailHost.querySelector<HTMLInputElement>("#font-search")!.oninput = (
    event,
  ) => {
    detailHost!.querySelector<HTMLSelectElement>("#font-pair")!.innerHTML =
      fontOptions(font.id, (event.target as HTMLInputElement).value);
  };
  detailHost.querySelector<HTMLButtonElement>("#another-palette")!.onclick =
    () => {
      detailIdentity = cycleIdentity(detailIdentity!, "palette");
      detailVariant = detailIdentity.variant;
      renderPalette(true);
    };
  detailHost.querySelector<HTMLSelectElement>("#font-pair")!.onchange = () => {
    detailFontId =
      detailHost!.querySelector<HTMLSelectElement>("#font-pair")!.value;
    detailIdentity = { ...detailIdentity!, fontId: detailFontId, createdAt: Date.now() };
    detailIdentity.wordmark = wordmarkFor(detailProfile!, detailFontId!, detailIdentity.brief);
    detailIdentity.id = identityId(detailIdentity);
    renderPalette(true);
  };
  detailHost.querySelector<HTMLButtonElement>("#export-identity")!.onclick =
    () =>
      download(
        `${detailProfile!.word.replace(/[^a-z0-9-]/gi, "-")}-identity.json`,
        JSON.stringify(
          { ...detailIdentity, typography: font, checks },
          null,
          2,
        ),
      );
}

$("#export").onclick = () =>
  download("name-and-feeling-backup.json", JSON.stringify(state, null, 2));
$("#import").onchange = async (event) => {
  const input = event.target as HTMLInputElement,
    file = input.files?.[0];
  if (!file) return;
  try {
    if (file.size > 10000000)
      throw new Error("Use a backup smaller than 10 MB.");
    const raw = await file.text(),
      data = readState(/\.(csv|txt)$/i.test(file.name)
        ? {
            ...emptyState(),
            collections: [
              collectionFromText(raw, file.name.replace(/\.[^.]+$/, "")),
            ],
          }
        : JSON.parse(raw));
    mergeBackup(data);
  } catch (error) {
    notice((error as Error).message);
  } finally {
    input.value = "";
  }
};
function mergeBackup(data:StudioState) {
    const byId = new Map(state.collections.map((c) => [c.id, c]));
    for (const c of data.collections) {
      const own = byId.get(c.id);
      if (!own) byId.set(c.id, c);
      else if (
        JSON.stringify(own.settings ? collectionConfig(own) : null) !== JSON.stringify(c.settings ? collectionConfig(c) : null) ||
        own.checked !== c.checked || own.reference !== c.reference || own.referenceInput !== c.referenceInput
      ) {
        const id = crypto.randomUUID();
        byId.set(id, {
          ...c,
          id,
          title: (c.title + " (imported)").slice(0, 120),
        });
      } else {
        const items = new Map(
          own.items.map((e) => [e.name.toLowerCase(), e]),
        );
        for (const e of c.items)
          if (!items.has(e.name.toLowerCase()))
            items.set(e.name.toLowerCase(), e);
        byId.set(c.id, {
          ...own,
          items: [...items.values()],
          page: Math.max(own.page, c.page),
        });
      }
    }
    const feedback = { ...state.feedback };
    for (const [id, f] of Object.entries(data.feedback))
      if (!feedback[id] || f.at > feedback[id].at) feedback[id] = f;
    const merged = {
      ...state,
      collections: [...byId.values()],
      feedback,
      interpretations: { ...data.interpretations, ...state.interpretations },
      savedIdentities: [
        ...new Map(
          [...savedIdentities(), ...(data.savedIdentities ?? [])].map((i) => [
            i.id,
            i,
          ]),
        ).values(),
      ],
    };
    if (!validState(merged))
      throw new Error("The combined library exceeds supported limits.");
    merged.preferences=data.preferences ?? state.preferences;
    merged.draft=data.draft ?? state.draft;
    const presets=new Map((state.presets??[]).map(p=>[p.id,p]));
    for(const preset of data.presets??[]) {
      const own=presets.get(preset.id);
      if(!own) presets.set(preset.id,preset);
      else if(JSON.stringify(own)!==JSON.stringify(preset)) {
        const id=crypto.randomUUID();presets.set(id,{...preset,id,name:(preset.name+' (imported)').slice(0,80)});
      }
    }
    merged.presets=[...presets.values()];
    if(!validState(merged)) throw new Error('The combined library exceeds supported limits.');
    state = merged;
    if(state.draft) applyConfiguration(state.draft);
    if (activeCollection)
      activeCollection = state.collections.find(
        (c) => c.id === activeCollection!.id,
      );
    resultsOrder = undefined;
    persist();
    collectionOrder = undefined;
    renderCollections();
    renderResults();
    notice("Backup imported. Existing collections and feedback were kept.");
}
function applyMood() {
  const {mood,blend,feelingTarget,...rest}=draft.settings;
  draft=readConfig({...draft,settings:{...rest,...mixToSettings(mix)}});
  referenceName=undefined; referenceInput=undefined; boardSearchVersion++;setBoardBusy(false);syncBoardReference();
  $('#tune-error').textContent='';
  state.draft=structuredClone(draft); persist();
}
function applyConfiguration(value: unknown) {
  draft=readConfig(value); mix=mixForSettings(draft.settings);
  referenceName=undefined;referenceInput=undefined;boardSearchVersion++;setBoardBusy(false);syncBoardReference();
  $('#tune-error').textContent='';
  state.draft=structuredClone(draft); persist(); renderMix();
  return structuredClone(draft);
}
function updateConfig(change: Partial<SearchConfig>) {
  try { applyConfiguration({...draft,...change}); $('#settings-status').textContent='Saved'; $('#tune-error').textContent=''; }
  catch(error) { $('#settings-status').textContent=(error as Error).message; $('#tune-error').textContent=(error as Error).message; renderConfiguration(); }
}
function renderConfiguration() {
  const set=(id:string,value:unknown)=> { $<HTMLInputElement>('#'+id).value=String(value ?? ''); };
  set('letters',draft.settings.length); set('settings-length',draft.settings.length);
  set('batch',draft.count); set('settings-count',draft.count);
  $<HTMLInputElement>('#available').checked=draft.checked && draft.filtered;
  const overrides=DIALS.filter(d=>draft.settings[d]!==undefined).length;
  $('#tune-context').textContent=[!draft.settings.feelingTarget?cap(draft.settings.mood ?? 'calm')+' recipe':'',overrides?`${overrides} sound override${overrides===1?'':'s'}`:''].filter(Boolean).join(' · ');
  const profile=resolveProfile(draft.settings);
  for(const d of DIALS) {
    set('dial-'+d,profile[d]); $('#dial-'+d+'-value').textContent=profile[d].toFixed(1);
    const auto=draft.settings[d]===undefined;
    $<HTMLInputElement>('#auto-'+d).checked=auto;
    $<HTMLInputElement>('#dial-'+d).disabled=auto;
  }
  set('shape-syllables',draft.settings.syllables); set('shape-opening',draft.settings.opening ?? 'any');
  set('shape-ending',draft.settings.ending); set('recipe-mood',draft.settings.mood ?? 'calm');
  const blend=draft.settings.blend?.split(':'); set('recipe-blend',blend?.[0]); set('recipe-amount',blend?.[1] ?? .3);
  set('config-seed',draft.settings.seed); set('config-page',draft.page);
  set('tune-seed',draft.settings.seed); set('tune-page',draft.page);
  for(const key of ['checked','filtered','refresh'] as const) $<HTMLInputElement>('#config-'+key).checked=draft[key];
  $<HTMLInputElement>('#config-dns').checked=draft.lookup.dns;
  for(const [key] of LOOKUP_FIELDS) $<HTMLInputElement>(`[data-lookup="${key}"]`).value=String(draft.lookup[key]);
  set('config-json',JSON.stringify(draft,null,2));
  for(const id of ['auto-load','settings-auto-load']) $<HTMLInputElement>('#'+id).checked=preferences().autoLoad;
  $<HTMLInputElement>('#settings-random').checked=preferences().randomOnStart;
  renderChips(configurationChips(draft));
  $('#tune-moods-value').textContent=configTitle(draft);
  $('#tune-sound-value').textContent=`${draft.settings.length} letters · ${overrides?'Custom sound':'From mood'} · ${draft.settings.syllables ?? 'Auto'} groups`;
  $('#tune-browsing-value').textContent=`${draft.count} names · ${!draft.checked?'Unchecked':draft.filtered?'Available .com':'All .com'}${preferences().autoLoad?' · Auto-load':''}`;
  $('#tune-repeat-value').textContent=`Seed ${String(draft.settings.seed).slice(0,14)}${String(draft.settings.seed).length>14?'…':''} · Page ${draft.page}`;
  for(const d of DIALS) {
    const auto=draft.settings[d]===undefined;
    $<HTMLInputElement>(`[data-tune-auto="${d}"]`).checked=auto;
    const input=$<HTMLInputElement>(`[data-tune-dial="${d}"]`);input.value=String(profile[d]);input.disabled=auto;
    $('#tune-'+d+'-value').textContent=profile[d].toFixed(1);
  }
  for(const key of ['syllables','opening','ending'] as const) $<HTMLSelectElement>(`[data-tune-shape="${key}"]`).value=String(draft.settings[key] ?? (key==='opening'?'any':''));
}
for(const id of ['letters','settings-length']) $('#'+id).onchange=event=>updateConfig({settings:{...draft.settings,length:Number((event.target as HTMLInputElement).value)}});
for(const id of ['batch','settings-count']) $('#'+id).onchange=event=>updateConfig({count:Number((event.target as HTMLInputElement).value)});
$('#available').onchange=()=>updateConfig({checked:$<HTMLInputElement>('#available').checked,filtered:true});
for(const d of DIALS) {
  $(`[data-tune-auto="${d}"]`).onchange=event=>{const settings={...draft.settings};if((event.target as HTMLInputElement).checked)delete settings[d];else settings[d]=resolveProfile(settings)[d];updateConfig({settings});};
  $(`[data-tune-dial="${d}"]`).oninput=event=>updateConfig({settings:{...draft.settings,[d]:Number((event.target as HTMLInputElement).value)}});
}
for(const key of ['syllables','opening','ending'] as const) $(`[data-tune-shape="${key}"]`).onchange=event=>{
  const value=(event.target as HTMLSelectElement).value;
  updateConfig({settings:{...draft.settings,[key]:key==='syllables'?(value?Number(value):undefined):(value||undefined)}});
};
$('#tune-seed').onchange=event=>updateConfig({settings:{...draft.settings,seed:(event.target as HTMLInputElement).value}});
$('#tune-page').onchange=event=>updateConfig({page:Number((event.target as HTMLInputElement).value)});
for(const id of ['auto-load','settings-auto-load']) $('#'+id).onchange=event=>{
  preferences().autoLoad=(event.target as HTMLInputElement).checked; persist();renderConfiguration();userScrolled=false;
};
$('#settings-random').onchange=event=>{preferences().randomOnStart=(event.target as HTMLInputElement).checked;persist();};
for(const d of DIALS) {
  $('#dial-'+d).oninput=event=>updateConfig({settings:{...draft.settings,[d]:Number((event.target as HTMLInputElement).value)}});
  $('#auto-'+d).onchange=event=>{
    const settings={...draft.settings};
    if((event.target as HTMLInputElement).checked) delete settings[d]; else settings[d]=resolveProfile(settings)[d];
    updateConfig({settings});
  };
}
for(const key of ['syllables','opening','ending'] as const) $('#shape-'+key).onchange=event=>{
  const value=(event.target as HTMLSelectElement).value, settings={...draft.settings};
  if(!value) delete settings[key]; else (settings as any)[key]=key==='syllables'?Number(value):value;
  updateConfig({settings});
};
for(const id of ['recipe-mood','recipe-blend','recipe-amount']) $('#'+id).onchange=()=>{
  const {feelingTarget,blend,energy,weight,novelty,...settings}=draft.settings;
  const other=$<HTMLSelectElement>('#recipe-blend').value;
  updateConfig({settings:{...settings,mood:$<HTMLSelectElement>('#recipe-mood').value,
    ...(other?{blend:other+':'+$<HTMLInputElement>('#recipe-amount').value}:{})}});
};
$('#config-seed').onchange=event=>{updateConfig({settings:{...draft.settings,seed:(event.target as HTMLInputElement).value}});};
$('#config-page').onchange=event=>updateConfig({page:Number((event.target as HTMLInputElement).value)});
for(const key of ['checked','filtered','refresh'] as const) $('#config-'+key).onchange=event=>updateConfig({[key]:(event.target as HTMLInputElement).checked});
$('#config-dns').onchange=event=>updateConfig({lookup:{...draft.lookup,dns:(event.target as HTMLInputElement).checked}});
for(const [key] of LOOKUP_FIELDS) $(`[data-lookup="${key}"]`).onchange=event=>updateConfig({lookup:{...draft.lookup,[key]:Number((event.target as HTMLInputElement).value)}});
$('#apply-json').onclick=()=>{
  try {applyConfiguration(JSON.parse($<HTMLTextAreaElement>('#config-json').value));$('#settings-status').textContent='Configuration applied.';}
  catch(error){$('#settings-status').textContent=(error as Error).message;}
};
$('#export-config').onclick=()=>download('name-configuration.json',JSON.stringify(draft,null,2));
$('#settings-explore').onclick=()=>{try {startSearch(draft,referenceName,referenceInput);}catch(error){$('#settings-status').textContent=(error as Error).message;}};
function renderHistory() {
  const query=$<HTMLInputElement>('#history-query').value.trim().toLowerCase();
  const rows=state.collections.filter(c=>c.settings && (!query ||
    `${c.title} ${c.settings.seed} ${c.reference ?? ''} ${c.referenceInput ?? ''} ${c.items.map(i=>i.name).join(' ')}`.toLowerCase().includes(query))).slice(0,100);
  $('#history-list').innerHTML=rows.length?rows.map(c=>`<article class="history-row"><div><h3>${h(c.title)}</h3><p>${c.reference?'Name-based':'Configuration'} · ${h(new Date(c.createdAt).toLocaleString())} · ${c.items.length} names</p><small>${c.settings!.length} letters · seed ${h(c.settings!.seed)}${c.reference?` · ${c.referenceInput && c.referenceInput.toLowerCase()!==c.reference.toLowerCase()?`${h(c.referenceInput)} → `:'from '}${h(c.reference)}`:''}</small></div><div class="button-row"><button data-history-open="${h(c.id)}" class="secondary">Open</button><button data-history-replay="${h(c.id)}" class="quiet">Run again</button><details><summary aria-label="More actions for ${h(c.title)}">More</summary><button data-history-config="${h(c.id)}">Load settings</button><button data-history-delete="${h(c.id)}">Remove from history</button></details></div></article>`).join(''):'<p class="section-note">No matching searches.</p>';
}
$('#history-query').oninput=renderHistory;
function openCollection(id:string) {
  const c=state.collections.find(c=>c.id===id); if(!c) throw new Error('Search not found.');
  selectedCollection=id;collectionOrder=undefined;collectionLimit=60;showTab('collections');return structuredClone(c);
}
function replayCollection(id:string) {
  const c=state.collections.find(c=>c.id===id);if(!c) throw new Error('Search not found.');
  return startSearch(collectionConfig(c),c.reference,c.referenceInput);
}
function savePreset(name:string) {
  if(typeof name!=='string' || !name.trim() || name.length>80) throw new Error('Use a preset name of 1–80 characters.');
  const presets=(state.presets ??=[]); if(presets.length>=100) throw new Error('Remove a preset before adding another.');
  const p={id:crypto.randomUUID(),name:name.trim(),config:structuredClone(draft)};presets.unshift(p);persist();renderPresets();return structuredClone(p);
}
function usePreset(id:string) {
  const p=state.presets?.find(p=>p.id===id);if(!p) throw new Error('Preset not found.');
  return applyConfiguration(p.config);
}
function deletePreset(id:string) {state.presets=state.presets?.filter(p=>p.id!==id);persist();renderPresets();}
function renderPresets() {
  $('#preset-list').innerHTML=(state.presets??[]).map(p=>`<div class="preset-row"><span>${h(p.name)}</span><button class="secondary" data-preset="${h(p.id)}">Use</button><button class="quiet" aria-label="Delete ${h(p.name)} preset" data-delete-preset="${h(p.id)}">×</button></div>`).join('');
}
$('#preset-form').onsubmit=event=>{event.preventDefault();try{savePreset($<HTMLInputElement>('#preset-name').value);$<HTMLInputElement>('#preset-name').value='';}catch(error){$('#settings-status').textContent=(error as Error).message;}};
$('#settings').addEventListener('click',event=>{
  const b=(event.target as HTMLElement).closest<HTMLElement>('button');if(!b)return;
  try {
    if(b.dataset.historyOpen) openCollection(b.dataset.historyOpen);
    if(b.dataset.historyReplay) replayCollection(b.dataset.historyReplay);
    if(b.dataset.historyConfig) {const c=state.collections.find(c=>c.id===b.dataset.historyConfig)!;applyConfiguration(collectionConfig(c));referenceName=c.reference;referenceInput=c.referenceInput;syncBoardReference();$('#settings-generation').scrollIntoView();}
    if(b.dataset.historyDelete && confirm('Remove this search and its collected board? Saved identities stay. Export a backup to keep the search.')) {
      const id=b.dataset.historyDelete;if(activeCollection?.id===id){stopSearch();activeCollection=undefined;renderResults();}
      state.collections=state.collections.filter(c=>c.id!==id);persist();renderHistory();
    }
    if(b.dataset.preset){usePreset(b.dataset.preset);$('#settings-generation').scrollIntoView();}
    if(b.dataset.deletePreset) deletePreset(b.dataset.deletePreset);
  }catch(error){$('#settings-status').textContent=(error as Error).message;}
});
const workerRequests=new Map<number,{resolve:(value:any)=>void,reject:(error:Error)=>void}>();
function cacheCommand(type:'stats'|'clear') {
  if(busy && type==='clear') return Promise.reject(new Error('Pause the current search before clearing its cache.'));
  return new Promise((resolve,reject)=>{const id=++request;workerRequests.set(id,{resolve,reject});workerForSearch().postMessage({type,id});});
}
for(const [id,mode] of [['cache-stats','stats'],['cache-clear','clear']] as const) $('#'+id).onclick=async()=>{
  try {$('#cache-result').textContent=JSON.stringify(await cacheCommand(mode),null,2);}catch(error){$('#cache-result').textContent=(error as Error).message;}
};
let analysisWorker:Worker|undefined;
const analysisRequests=new Map<number,{resolve:(value:any)=>void,reject:(error:Error)=>void}>();
function analyze(mode:string,word:string,options:Record<string,unknown>={}) {
  if(!analysisWorker) {
    analysisWorker=new Worker(new URL('./analysis.worker.ts',import.meta.url),{type:'module'});
    analysisWorker.onmessage=({data})=>{const p=analysisRequests.get(data.id);if(!p)return;analysisRequests.delete(data.id);data.error?p.reject(new Error(data.error)):p.resolve(data.result);};
    analysisWorker.onerror=()=>{for(const p of analysisRequests.values())p.reject(new Error('Analysis stopped. Try again.'));analysisRequests.clear();analysisWorker?.terminate();analysisWorker=undefined;};
  }
  return new Promise<any>((resolve,reject)=>{const id=++request;analysisRequests.set(id,{resolve,reject});analysisWorker!.postMessage({...options,mode,word,id});});
}
async function readName(word:string,options:{reading?:string;phones?:string}={}) {
  const name=nameFrom(word).name, reading=await readWord(name,options.reading,options.phones), p=impression(name,reading);
  return {name,reading,impression:p,config:similarConfig(p,crypto.getRandomValues(new Uint32Array(1))[0])};
}
function visibleEntry(name:string) {
  const scope=!$('#collections').hidden?selectedCollection:'results';
  const items=scope==='results'?(activeCollection?.items ?? []):collectionItems();
  const entry=items.find(e=>e.name.toLowerCase()===name.toLowerCase());
  if(!entry) throw new Error('Choose a name on the current board.');
  return {entry,scope};
}
const consoleApi={
  quickSearch,
  config:()=>structuredClone(draft), configure:applyConfiguration,
  status:()=>({busy,paused,collectionId:activeCollection?.id,page:activeCollection?.page ?? 0}),
  explore:(value:unknown=draft)=>startSearch(value), next:nextPage, pause:pauseSearch, resume:()=>{if(paused)runPage();}, random:randomSearch,
  read:readName, similar:async(word:string,options:{reading?:string;phones?:string}={})=>{const r=await readName(word,options);return startSearch(r.config,r.name);},
  reverse:async(word:string,options:{reading?:string;phones?:string}={})=>{
    const r=await readName(word,options);
    return analyze('discovery',r.name,{phones:r.reading.phones});
  },
  searchFrom:async(word:string)=>{
    const fit=await analyze('fit-search',nameFrom(word).name);
    return startSearch(searchFromFit(fit,readConfig({...draft,settings:{...draft.settings,seed:nextSeed()}})),cap(fit.word));
  },
  fit:(word:string)=>analyze('inverter',word), substitute:(word:string,options:Record<string,unknown>={})=>analyze('substitutions',word,options),
  judge:(word:string,settings:Settings=draft.settings)=>analyze('judge',word,{settings}),
  history:()=>structuredClone(state.collections), open:openCollection, replay:replayCollection,
  presets:()=>structuredClone(state.presets??[]),savePreset,usePreset,deletePreset,
  preferences:(value?:Partial<ReturnType<typeof preferences>>)=>{
    if(value) {if(Object.entries(value).some(([k,v])=>!['autoLoad','randomOnStart'].includes(k)||typeof v!=='boolean'))throw new Error('Use boolean autoLoad and randomOnStart options.');Object.assign(preferences(),value);persist();renderConfiguration();}
    return {...preferences()};
  },
  rank:(where:'results'|'collection'='results')=>{if(!['results','collection'].includes(where))throw new Error('Choose results or collection.');return rerank(where);},
  save:async(name:string)=>{const {entry,scope}=visibleEntry(name);await saveIdentity(entry,cardIdentity(entry,scope),scope);},
  vote:async(name:string,value:1|-1)=>{if(value!==1&&value!==-1)throw new Error('Use 1 for like or -1 for pass.');const {entry}=visibleEntry(name);await vote(entry,value);},
  fonts:()=>structuredClone(FONT_PAIRS),
  backup:()=>structuredClone(state), importBackup:(value:unknown)=>mergeBackup(readState(value)),
  cache:{stats:()=>cacheCommand('stats'),clear:()=>cacheCommand('clear')},
};
Object.defineProperty(window,'bne',{value:consoleApi,configurable:true});

renderMix();
renderResults();
renderCollections();
updateLibrary();
if(preferences().randomOnStart) { try { randomSearch(); } catch(error) { notice((error as Error).message); } }
else {
  activeCollection=state.collections.find(c=>c.settings);
  if(activeCollection){pageSize=activeCollection.count ?? 24;currentPage=activeCollection.page || activeCollection.startPage || 1;renderResults();}
}
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
