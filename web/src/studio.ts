import { resetAppData, onDataReset, isDataResetPending, consumeResetStart } from './studio-reset';
import { listProfiles, createProfile, deleteProfile, loadProfileCards, updateProfileCard, importSavedCards } from './profile-library';
import type { LibraryProfile, ProfileCard, Preference } from '../../core/library';
import { clearFieldError, clearFieldErrors, showFieldError, focusFieldError } from './studio-field-errors';
import { bindGeneratorSettings, renderGeneratorSettings } from './studio-generator-settings';
import { loadStudioState, saveStudioState, flushStudioState, closeStudioStorage } from './studio-storage';
import { mountConfigChips } from './studio-config-chips';
import { mountDiscovery } from './studio-discovery';
import { configurationChips, readConfig, freshConfig, similarConfig, searchFromFit, mixForSettings, visualMixForSettings, configTitle, LOOKUP_FIELDS, type SearchConfig } from "../../core/workbench";
import { DIALS, FEEL, MOOD_NAMES, strongestMoods, resolveProfile, type Mood, type MoodMix, type Settings } from "../../core/profile";
import { pronunciation } from "../../core/pronunciation";
import { collectionConfig } from "./studio-state";
import {
  FONT_PAIRS,
  fontLabel,
  fontRecommendations,
  identityFor,
  identityId,
  type Identity,
} from "../../core/identity";
import "./studio.css";
import "./font-library.css";
import {
  strongest,
  generatedImpression,
  impression,
  type FeelingMix,
  type Impression,
} from "../../core/feelings";
import { wordDesign } from '../../core/word-design';
import { wordmarkFor } from "../../core/climate-treatment";
import { paletteChecks, paletteRecommendations, paletteFromLibrary, type Palette } from "../../core/palette";
import { readWord } from "../../core/reading";
import { runs, unit } from "../../core/grammar";
import {
  installDictionary,
  setDictionaryLoader,
} from "../../core/pronunciation";
import { WORD_NOTES } from "../../core/word-notes";
import {
  emptyState,
  trimHistory,
  validState,
  readState,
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
let state: StudioState = emptyState();
let storageNotice = "";
let stateRevision = 0;
let importingBackup: Promise<void> | undefined;
function notice(message: string) {
  $("#notice").hidden = !message;
  $("#notice").textContent = message;
}
async function loadPanels() {
  // Development serves these sections directly in the document.
  const link = document.querySelector<HTMLLinkElement>("#panels");
  if (!link) return "";
  try {
    const response = await fetch(link.href);
    if (!response.ok) throw Error("Missing panels");
    return await response.text();
  } catch (error) {
    notice("The other tabs could not load. Reload the page to try again.");
    throw error;
  }
}
async function restoreStudio() {
  try {
    const loaded = await loadStudioState();
    state = loaded.state;
    if (trimHistory(state)) await saveStudioState(state);
    if (loaded.warning) { storageNotice = loaded.warning; notice(storageNotice); }
  } catch {
    storageNotice = isDataResetPending() ? "A data reset is unfinished. Retry Reset browser data in Settings → Data." : "Browser history is unavailable. New searches are kept for this session.";
    notice(storageNotice);
  }
}
// Start installation alongside the tab markup and the first storage read.
const registration = import.meta.env.PROD && "serviceWorker" in navigator
  ? navigator.serviceWorker.register("./sw.js").then(() => navigator.serviceWorker.ready, () => null)
  : undefined;
// Fetch the static fragment while IndexedDB opens. Attach its hidden
// sections only once both operations finish, before binding controls.
const [panels] = await Promise.all([loadPanels(), restoreStudio()]);
if (panels) $("main").insertAdjacentHTML("beforeend", panels);
async function persist() {
  stateRevision++;
  try {
    if (importingBackup) await importingBackup.catch(() => {});
    await saveStudioState(state);
    if (storageNotice && $("#notice").textContent === storageNotice) notice("");
    storageNotice = "";
    return true;
  } catch (error) {
    storageNotice = (error as DOMException)?.name === "QuotaExceededError"
      ? "Browser storage is full. Clear history in Settings → Data to make space."
      : "Browser history could not be saved. Check storage access before leaving.";
    notice(storageNotice);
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
let draft = state.draft ?? readConfig({checked:false,settings:{moodMix:{calm:.8,playful:.35}}});
const preferences = () => (state.preferences ??= {autoLoad:false,randomOnStart:true});
let mix: MoodMix = mixForSettings(draft.settings);
let detailCollection: Collection | undefined;
let referenceName: string | undefined;
let referenceInput: string | undefined;
let boardSearchVersion = 0;
let userScrolled = false;
let activeCollection: Collection | undefined;
let currentPage = 1,
  pageSize = 24,
  busy = false,
  paused = false,
  request = 0,
  activeRequest = 0;
let worker: Worker | undefined;
let collectionLimit = 60;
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
let libraryProfiles: LibraryProfile[] = [];
let libraryCards: ProfileCard[] = [];
let activeProfileId = '';
let libraryReady = false, libraryBusy = false;
let libraryError = '';
let libraryFilter: 'saved' | 'liked' | 'disliked' = 'saved';
let swipeMode = false;
try { swipeMode = localStorage.getItem('names-and-feelings.swipe-mode') === 'true'; } catch { /* Session-only settings remain usable. */ }
const savedIdentities = () => libraryCards.filter(row => row.saved).map(row => row.card);
const decisions = new Map<string, ProfileCard>();
const profileRow = (id: string) => decisions.get(id);
function cardActions(identity?: Identity) {
  if (!identity) return '';
  const row = profileRow(identity.id);
  return `<div class="card-actions" role="group" aria-label="Decide on ${h(identity.name)}">${(['liked','disliked','saved'] as const).map(action => {
    const pressed = action === 'saved' ? !!row?.saved : row?.preference === action;
    const label = action === 'saved' ? (pressed ? 'Saved' : 'Save') : action === 'liked' ? 'Like' : 'Dislike';
    const path = action === 'liked' ? 'M10 17s-7-4.3-7-9a4 4 0 0 1 7-2.4A4 4 0 0 1 17 8c0 4.7-7 9-7 9Z' : action === 'disliked' ? 'M13 3H5L2 11v2h6l-1 4h2l4-6V3Zm0 0h4v8h-4' : 'M5 3h10v14l-5-3-5 3V3Z';
    const icon = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`;
    return `<button type="button" data-card-action="${action}" data-card-id="${h(identity.id)}" data-card-name="${h(identity.name)}" ${action==='saved'?'data-save-identity':''} aria-pressed="${pressed}" aria-label="${label} ${h(identity.name)}" title="${label} ${h(identity.name)}" ${!libraryReady || !activeProfileId || libraryBusy?'disabled':''}>${icon}<span class="action-label">${label}</span></button>`;
  }).join('')}</div>`;
}
function refreshLibraryUI() {
  const selector = $<HTMLSelectElement>('#active-profile');
  selector.innerHTML = libraryProfiles.length ? libraryProfiles.map(p=>`<option value="${h(p.id)}">${h(p.name)}</option>`).join('') : `<option value="">${libraryReady ? 'No shortlist' : 'Loading…'}</option>`;
  selector.value = activeProfileId;
  selector.disabled = libraryBusy || !libraryProfiles.length;
  $<HTMLButtonElement>('#new-profile').disabled = libraryBusy || !libraryReady;
  $('#profile-status').textContent = libraryError;
  $('#profile-status').hidden = !libraryError;
  $('#retry-profiles').hidden = !libraryError;
  $<HTMLButtonElement>('#delete-profile').disabled = !libraryReady || !activeProfileId || libraryBusy;
  document.querySelectorAll<HTMLButtonElement>('[data-card-action]').forEach(button => {
    const disabled = !libraryReady || !activeProfileId || libraryBusy;
    if (button.disabled !== disabled) button.disabled = disabled;
    if (libraryBusy) return;
    const row = profileRow(button.dataset.cardId!);
    const action = button.dataset.cardAction!;
    const pressed = action === 'saved' ? !!row?.saved : row?.preference === action;
    const label = action === 'saved' ? (pressed ? 'Saved' : 'Save') : action === 'liked' ? 'Like' : 'Dislike';
    if (button.getAttribute('aria-pressed') === String(pressed)) return;
    button.setAttribute('aria-pressed', String(pressed));
    button.setAttribute('aria-label', `${label} ${button.dataset.cardName}`);
    button.title = `${label} ${button.dataset.cardName}`;
    button.querySelector('.action-label')!.textContent = label;
  });
  updateLibrary();
}
async function selectLibraryProfile(id?: string) {
  if (libraryBusy) return;
  libraryBusy = true;
  refreshLibraryUI();
  try {
    const data = await listProfiles();
    libraryProfiles = data.profiles;
    let selected = id ?? activeProfileId;
    if (!selected) try { selected = localStorage.getItem('names-and-feelings.active-profile') ?? ''; } catch { /* Use first profile. */ }
    selected = libraryProfiles.find(p=>p.id===selected)?.id ?? libraryProfiles[0]?.id ?? '';
    // One-time transfer of the current browser's saved cards; no migration controls or backup formats.
    if (state.savedIdentities?.length && !selected) {
      const recovered = await createProfile('Saved names');
      libraryProfiles.push(recovered); selected = recovered.id;
    }
    const cards = state.savedIdentities?.length
      ? await importSavedCards(selected, state.savedIdentities)
      : selected ? await loadProfileCards(selected) : [];
    if (state.savedIdentities !== undefined) { const migrated = state.savedIdentities.length; delete state.savedIdentities; if (migrated) await persist(); }
    decisions.clear();
    for (const row of cards) decisions.set(row.card.id, row);
    activeProfileId = selected; libraryCards = cards; libraryReady = true; libraryError = '';
    try { localStorage.setItem('names-and-feelings.active-profile', selected); } catch { /* Session-only selection. */ }
    collectionLimit = 60;
  } catch (error) {
    libraryError = (error as Error).message;
    libraryReady = false;
    notice(libraryError);
  } finally { libraryBusy = false; refreshLibraryUI(); renderCollections(); }
}
$('#active-profile').onchange = event => void selectLibraryProfile((event.target as HTMLSelectElement).value);
$('#retry-profiles').onclick = () => void selectLibraryProfile();
$('#new-profile').onclick = () => {
  $('#profile-form-status').textContent = '';
  $<HTMLFormElement>('#profile-form').reset();
  $<HTMLDialogElement>('#profile-dialog').showModal();
};
$('#profile-form').onsubmit = async event => {
  event.preventDefault();
  if (libraryBusy) return;
  const button = $<HTMLButtonElement>('#profile-form button[type=submit]');
  button.disabled = true; libraryBusy = true; refreshLibraryUI();
  try {
    const profile = await createProfile($<HTMLInputElement>('#profile-name').value);
    $<HTMLDialogElement>('#profile-dialog').close();
    libraryBusy = false;
    await selectLibraryProfile(profile.id);
  } catch (error) { $('#profile-form-status').textContent = (error as Error).message; }
  finally { button.disabled = false; libraryBusy = false; refreshLibraryUI(); }
};
$('#delete-profile').onclick = () => {
  const profile = libraryProfiles.find(p=>p.id===activeProfileId);
  if (!profile || libraryBusy) return;
  const dialog = $<HTMLDialogElement>('#delete-profile-dialog');
  dialog.dataset.profileId = profile.id;
  $('#delete-profile-title').textContent = `Delete “${profile.name}”?`;
  $('#delete-profile-description').textContent = 'This removes the shortlist from the app. Its liked, disliked and saved cards are kept for future analysis.';
  $('#delete-profile-status').textContent = '';
  dialog.showModal();
};
$('#confirm-delete-profile').onclick = async () => {
  if (libraryBusy) return;
  const dialog = $<HTMLDialogElement>('#delete-profile-dialog');
  const id = dialog.dataset.profileId!;
  const button = $<HTMLButtonElement>('#confirm-delete-profile');
  libraryBusy = true; button.disabled = true; refreshLibraryUI();
  try {
    await deleteProfile(id);
    if (activeProfileId === id) { activeProfileId = ''; libraryCards = []; decisions.clear(); }
    dialog.close();
    libraryBusy = false;
    await selectLibraryProfile();
    $('#new-profile').focus();
  } catch (error) { $('#delete-profile-status').textContent = (error as Error).message; }
  finally { libraryBusy = false; button.disabled = false; refreshLibraryUI(); }
};
document.querySelectorAll<HTMLButtonElement>('[data-library-filter]').forEach(button => button.onclick = () => {
  libraryFilter = button.dataset.libraryFilter as typeof libraryFilter;
  collectionLimit = 60; renderCollections();
});

function setSwipeMode(enabled: boolean) {
  swipeMode = enabled;
  userScrolled = false;
  $('#results').classList.toggle('swipe-grid', enabled);
  $('#swipe-mode').setAttribute('aria-pressed', String(enabled));
  $<HTMLInputElement>('#settings-swipe').checked = enabled;
  document.querySelectorAll<HTMLElement>('#results .pin').forEach(card=>card.tabIndex=enabled?0:-1);
  try { localStorage.setItem('names-and-feelings.swipe-mode', String(enabled)); } catch { /* Session-only view. */ }
}
$('#swipe-mode').onclick = () => setSwipeMode(!swipeMode);
$('#settings-swipe').onchange = event => setSwipeMode((event.target as HTMLInputElement).checked);
const key = (entry: Entry) =>
  `${entry.name.toLowerCase()}|${entry.phones?.join(" ") ?? ""}`;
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
function generatedEntry(name: string, domain?: DomainRow, brief = activeCollection?.settings ? visualMixForSettings(activeCollection.settings) : undefined): Entry {
  const p = generatedImpression(name),
    entry = {
      name,
      phones: p.phones,
      source: p.source,
      domain,
      identity: identityFor(p, 0, p.feelings, undefined, brief),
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
const composer = $<HTMLDetailsElement>("#composer-wrap");
const renderChips=mountConfigChips($('#configuration-chips'),section=>{
  composer.open=true;
  if(section==='letters') {$('#letters').focus();return;}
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

function renderMix() {
  $("#mix-summary").textContent = strongestMoods(mix)
    .map(([f]) => cap(f))
    .join(" + ");
  $("#mix-controls").innerHTML = MOOD_NAMES.filter(m=>(mix[m] ?? 0)>0).map(m=>
    `<label class="mix-slider"><span title="${h(FEEL[m])}">${cap(m)}</span><output>${Math.round((mix[m] ?? 0)*100)}</output><input aria-label="${cap(m)} weight" type="range" min="0" max="100" step="5" value="${Math.round((mix[m] ?? 0)*100)}" data-mix="${m}"></label>`).join('');
  document.querySelectorAll<HTMLElement>('[data-mood]').forEach(b=>
    b.setAttribute('aria-pressed',String((mix[b.dataset.mood as Mood] ?? 0)>0)));
  renderTarget();
  renderConfiguration();
}
function paletteCard(identity: Identity, cls = "") {
  const {name, palette: p, fontId, wordmark} = identity;
  const font = FONT_PAIRS.find(f => f.id === fontId)!;
  return `<div class="identity-card ${cls} ${name.length > 14 ? "long-name" : ""}" data-casing="${wordmark.casing}" data-font="${font.id}" style="--word-size:${wordmark.size}cqw;--tracking:${wordmark.tracking}em;--display-font:'${font.display}';--display-weight:${font.weight};--canvas:${p.canvas};--ink:${p.ink};--accent:${p.accent};--accent-text:${p.accentText};--on-accent:${p.onAccent};--support:${p.support};--on-support:${p.onSupport}"><div class="identity-copy"><strong class="name-open">${h(name)}</strong></div><div class="identity-blocks" aria-hidden="true"><span class="accent-block"></span><span class="support-block"></span></div></div>`;
}
function renderTarget() {
  $("#target-preview").innerHTML = `<div class="empty-board"><span aria-hidden="true">↗</span><p>Choose a few moods. Discover names.</p></div>`;
}

$("#mood-picker").onclick = (event) => {
  const b = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-mood]",
  );
  if (!b) return;
  const f = b.dataset.mood as Mood;
  if ((mix[f] ?? 0) > 0 && !Object.entries(mix).some(([m, weight])=>m !== f && weight > 0)) return;
  else if ((mix[f] ?? 0) > 0) delete mix[f];
  else mix[f] = 0.75;
  applyMood();
  renderMix();
};
$("#mix-controls").oninput = (event) => {
  const input = event.target as HTMLInputElement,
    f = input.dataset.mix as Mood;
  if (!f) return;
  const value = Number(input.value) / 100;
  if (value === 0 && (mix[f] ?? 0) > 0 && Object.values(mix).filter(Boolean).length === 1) {
    input.value = "5";
    mix[f] = 0.05;
  } else mix[f] = value;
  input.closest("label")!.querySelector("output")!.textContent = input.value;
  document
    .querySelectorAll<HTMLElement>("[data-mood]")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String((mix[b.dataset.mood as Mood] ?? 0)>0),
      ),
    );
  $("#mix-summary").textContent = strongestMoods(mix)
    .map(([f]) => cap(f))
    .join(" + ");
  applyMood();
  renderTarget();
  renderConfiguration();
};

$("#mix-controls").onchange = (event) => {
  const input=event.target as HTMLInputElement, mood=input.dataset.mix as Mood;
  if (mood && mix[mood] === 0) {
    delete mix[mood];
    applyMood();
    renderMix();
  }
};

function entryIdentity(entry: Entry, p?: Impression, brief?: FeelingMix) {
  if (entry.identity) return entry.identity;
  if (!p) return undefined;
  return (entry.identity = identityFor(p, 0, p.feelings, undefined, brief));
}
function cardIdentity(entry: Entry, scope: string) {
  if (entry.identity || scope === "saved") return entry.identity;
  const p = getProfile(entry);
  if (!p) return undefined;
  const collection = scope === "results" ? activeCollection : state.collections.find(c => c.id === scope);
  const brief = collection?.settings ? visualMixForSettings(collection.settings) : undefined;
  const feelings = p.feelings;
  const cacheKey = `${key(entry)}|${JSON.stringify(brief)}|${JSON.stringify(feelings)}`;
  if (!identityCache.has(cacheKey)) identityCache.set(cacheKey, identityFor(p,0,feelings,undefined,brief));
  return identityCache.get(cacheKey);
}
function card(entry: Entry, scope = "results") {
  const identity = cardIdentity(entry, scope);
  const domain = nameFrom(entry.name).domain,
    result = entry.domain;
  return `<article class="name-card pin" tabindex="${scope==='results' && swipeMode?0:-1}" data-name="${h(entry.name)}" data-identity="${h(identity?.id ?? '')}" data-preview-scope="${h(scope)}"><div class="pin-art"><button class="pin-open" data-open="${h(entry.name)}" aria-label="Open ${h(entry.name)}">${identity ? paletteCard(identity, "pin-preview") : `<div class="unread-card"><strong class="name-open">${h(entry.name)}</strong></div>`}</button></div>${cardActions(identity)}<div class="pin-meta"><span class="domain-line">${h(domain ?? "Reference word")}</span>${result?`<span class="domain-status ${result?.status === "possibly available" ? "available" : ""}" title="${h(result?.status ?? "not checked")}">${result?.status === "possibly available" ? "Available*" : h(result?.status ?? "")}</span>`:''}</div></article>`;
}
// Only append during paging. Edits, imported state and domain rechecks
// still trigger a complete refresh, even if the number of items is unchanged.
let displayedItems: Entry[] | undefined;
function renderResults(append = false) {
  document.body.classList.toggle("has-results", !!activeCollection);
  $("#target-preview").hidden = !!activeCollection;
  const items = activeCollection?.items ?? [];
  const board = $("#results");
  const existing = board.childElementCount;
  if (append && items === displayedItems && existing <= items.length) {
    if (existing < items.length) {
      board.insertAdjacentHTML("beforeend", items.slice(existing).map(e => card(e)).join(""));
    }
  } else {
    const scrollTop = swipeMode ? board.scrollTop : 0;
    board.innerHTML = items.map(e => card(e)).join("");
    if (swipeMode) board.scrollTop = scrollTop;
    displayedItems = items;
  }
  board.dataset.count = String(items.length);
  const starting = busy && !activeCollection?.checked && !items.length;
  $("#results-tools").hidden = !items.length && !starting;
  $("#results-count").textContent = starting ? "Finding names…" :
    `${items.length} names${activeCollection?` · ${activeCollection.title}`:""}`;
  $("#load-more").hidden =
    busy || paused || !activeCollection || !!activeCollection.exhausted;
  $("#pause").hidden = !busy;
  $("#resume").hidden = !paused;
  maybeAutoLoad();
  $("#results-title").textContent =
    activeCollection?.title ?? "See where it takes you";
}
function updateLibrary() {
  $("#collection-count").textContent = String(savedIdentities().length);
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
        domainErrors.set(msg.domain,msg.error);
        if(detailEntry && nameFrom(detailEntry.name).domain===msg.domain) renderDomain();
        return;
      }
      domainErrors.delete(msg.domain);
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
      renderResults(true);
    } else if (msg.type === "generated") {
      const brief = activeCollection.settings ? visualMixForSettings(activeCollection.settings) : undefined;
      const known = new Set(activeCollection.items.map(e => e.name));
      for (const name of msg.names) {
        if (activeCollection.items.length >= 10000) break;
        if (!known.has(name)) {
          known.add(name);
          activeCollection.items.push(generatedEntry(name, undefined, brief));
        }
      }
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
    for(const pending of workerRequests.values()) pending.reject(new Error('Discovery stopped.'));
    workerRequests.clear();
    busy = false;
    paused = true;
    worker?.terminate();
    worker = undefined;
    $("#search-status").textContent =
      "Discovery stopped. Resume to retry this batch.";
    persist();
    renderResults();
  };
  return worker;
}
const pendingChecks = new Map<number, Entry>();
const domainErrors = new Map<string,string>();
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
  renderResults(true);
}
function runPage() {
  if (!activeCollection?.settings || busy) return;
  if(activeCollection.checked && !navigator.onLine) {
    paused=true; $('#search-status').textContent='Offline. Reconnect to check domains, then Resume.';renderResults();return;
  }
  busy = true;
  paused = false;
  activeRequest = ++request;
  renderResults(true);
  if (!activeCollection.checked && !activeCollection.items.length) {
    // The first page has no cards yet. Keep progress in the reserved
    // count row so the status line never jumps past a full grid.
    $("#search-status").textContent = "";
  } else {
    $("#search-status").textContent = activeCollection.checked
      ? "Finding names and checking .com registrations…"
      : "Finding names…";
  }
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
function stopSearch(reuseIdle = false) {
  if (!reuseIdle || busy || paused || pendingChecks.size || workerRequests.size) {
    worker?.terminate(); worker=undefined;
  }
  for(const pending of workerRequests.values()) pending.reject(new Error('Discovery replaced.'));
  workerRequests.clear(); pendingChecks.clear();
  busy=false; paused=false; activeRequest=++request;
}
function startSearch(value: unknown = draft, reference?: string, originalReference = reference) {
  const config=readConfig(value, draft.checked);
  if (!navigator.onLine) config.checked = false;
  boardSearchVersion++; setBoardBusy(false);
  stopSearch(true);
  applyConfiguration(config, false, false);
  referenceName=reference; referenceInput=originalReference;
  syncBoardReference();
  pageSize=config.count; currentPage=config.page; userScrolled=false;
  activeCollection={id:crypto.randomUUID(),title:configTitle(config),createdAt:Date.now(),items:[],
    settings:config.settings,page:config.page-1,startPage:config.page,count:config.count,checked:config.checked,
    filtered:config.filtered,refresh:config.refresh,lookup:config.lookup,...(reference?{reference}:{}),...(originalReference?{referenceInput:originalReference}:{})};
  state.collections.unshift(activeCollection);
  trimHistory(state);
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
    const name = nameFrom(raw).name;
    // An unsupported group always needs pronunciation. Start its dictionary
    // read alongside worker startup. The worker still decides the exact fit.
    const missing = runs(name.toLowerCase()).some(p => !unit(p.position, p.text));
    const [exact, earlyReading] = await Promise.all([
      analyze('exact-fit', name),
      missing ? readWord(name) : undefined,
    ]);
    if(version!==boardSearchVersion) return;
    let result = exact;
    if (!result) {
      const reading = earlyReading ?? await readWord(name);
      if(version!==boardSearchVersion) return;
      result=await analyze('quick-fit',name,{phones:reading.phones});
    }
    if(version!==boardSearchVersion) return;
    return startSearch(searchFromFit(result.fit,readConfig({...draft,settings:{...draft.settings,seed:nextSeed()}})),result.reference,raw);
  } catch(error) { if(version===boardSearchVersion) {status.textContent=(error as Error).message;status.hidden=false;} }
  finally {if(version===boardSearchVersion)setBoardBusy(false);}
}
$('#board-reference').oninput=()=>{boardSearchVersion++;setBoardBusy(false);$('#board-search-status').hidden=true;};
$('#generate-form').onsubmit=async event=>{
  event.preventDefault();
  if(revealInvalidField())return;
  const query=$<HTMLInputElement>('#board-reference').value.trim();
  if(query && query.toLowerCase()!==referenceName?.toLowerCase()) {
    await quickSearch(query);
    return;
  }
  const config={...draft,settings:{...draft.settings,seed:nextSeed()}};
  try {
    startSearch(config,query?referenceName:undefined,query?referenceInput:undefined);
  } catch(error) { notice((error as Error).message); }
};
$('#tune-search').onclick=()=>{if(!revealInvalidField()) startFromControls();};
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
  const scroller=$('#results');
  const nearEnd=swipeMode ? scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight-120 : button.getBoundingClientRect().top < innerHeight+120;
  if(!button.hidden && nearEnd) nextPage();
}
$('#results').addEventListener('scroll',()=>{if(swipeMode)requestAnimationFrame(maybeAutoLoad);},{passive:true});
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

function collectionItems(all = false): Entry[] {
  if (!libraryCards.length) return [];
  const domains = new Map<string, DomainRow | undefined>();
  for (const board of state.collections) for (const item of board.items) {
    const key = item.name.toLowerCase();
    if (!domains.has(key)) domains.set(key, item.domain);
  }
  return libraryCards.filter(row=>all || (libraryFilter==='saved'?row.saved:row.preference===libraryFilter)).map(({card: identity}) => ({
    name: identity.name,
    phones: identity.phones,
    source: identity.readingSource,
    identity,
    domain: domains.get(identity.name.toLowerCase()),
  }));
}
function renderCollections() {
  updateLibrary();
  const items = collectionItems();
  document.querySelectorAll<HTMLButtonElement>('[data-library-filter]').forEach(button=>button.setAttribute('aria-pressed', String(button.dataset.libraryFilter===libraryFilter)));
  $('#collections h1').textContent = cap(libraryFilter);
  $("#collection-results").innerHTML = items
    .slice(0, collectionLimit)
    .map((e) => card(e, "saved"))
    .join("");
  $("#collection-results").dataset.count = String(items.length);
  $("#collection-status").textContent = items.length
    ? `${items.length} ${libraryFilter}`
    : !libraryReady ? 'Connect to profile storage to see your cards.' : `No ${libraryFilter} cards in this profile yet.`;
  $("#collection-more").hidden = items.length <= collectionLimit;
}
$("#collection-more").onclick = () => {
  collectionLimit += 60;
  renderCollections();
};
function findEntry(name: string, identityId?: string): Entry | undefined {
  if (identityId) {
    const exact = [
      ...(activeCollection?.items ?? []),
      ...collectionItems(true),
      ...(detailEntry ? [detailEntry] : []),
    ].find((e) => e.identity?.id === identityId);
    if (exact) return exact;
  }
  if (detailEntry?.name === name) return detailEntry;
  return (
    activeCollection?.items.find((e) => e.name === name) ??
    collectionItems(true).find((e) => e.name === name) ??
    state.collections.flatMap((c) => c.items).find((e) => e.name === name)
  );
}
document.addEventListener("click", (event) => {
  const target = event.target as HTMLElement,
    open = target.closest<HTMLElement>("[data-open]");
  if (open) {
    const entry = findEntry(
      open.dataset.open!,
      open.closest<HTMLElement>("[data-identity]")?.dataset.identity,
    );
    if (entry) void openEntry(entry, open.closest<HTMLElement>(".pin")!.dataset.previewScope!);
  }
  const action = target.closest<HTMLButtonElement>('[data-card-action]');
  if (action && !action.disabled) {
    const article = action.closest<HTMLElement>('[data-name]');
    const entry = article ? findEntry(article.dataset.name!, article.dataset.identity) : detailEntry;
    if (entry) {
      const scope = article?.dataset.previewScope ?? detailCardScope;
      const snapshot = article ? cardIdentity(entry, scope!) : detailIdentity;
      void changeCard(entry, action.dataset.cardAction as 'liked' | 'disliked' | 'saved', snapshot, scope);
    }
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
function renderReadingMode() {
  const mode=$<HTMLSelectElement>('#reading-mode').value, input=$<HTMLInputElement>('#reading-value');
  $('#reading-custom').hidden=mode==='dictionary';input.disabled=mode==='dictionary';
  $('#reading-label').textContent=mode==='phones'?'ARPABET sounds':'Syllables';
  input.placeholder=mode==='phones'?'K L ER F IY':'kler-fee';
}
$('#reading-mode').onchange=renderReadingMode;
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
    if (draft.checked) checkDetailDomain();
    $("#read-status").textContent = "";
  } catch (error) {
    if (epoch === detailEpoch)
      $("#read-status").textContent = (error as Error).message;
  }
};
let detailPaletteChoices: Palette[]=[];
let detailFontChoices: typeof FONT_PAIRS=[];
function showReading(entry: Entry, p: Impression, host: HTMLElement, identity = entry.identity) {
  detailCardScope = undefined;
  detailEntry = entry;
  detailProfile = p;
  detailHost = host;
  detailVariant = identity?.variant ?? 0;
  detailFontId = identity?.fontId;
  detailIdentity = identity ? structuredClone(identity) : undefined;
  const review = WORD_NOTES[p.word.toLowerCase()];
  detailMix = {...(identity?.feelings ?? p.feelings)};
  const sourceConfig=identity?.origin?.config ?? (detailCollection?.settings?collectionConfig(detailCollection):undefined);
  if(sourceConfig && detailIdentity) detailIdentity.origin={title:identity?.origin?.title ?? detailCollection?.title ?? 'Saved configuration',config:structuredClone(sourceConfig)};
  const shape=pronunciation(p.phones,p.source).structure;
  const headline=strongest(p.feelings,3);
  host.innerHTML = `<div class="reading-columns"><section class="palette-section"><div id="detail-palette"></div></section><section class="reading-info"><div class="reading-head"><h2 id="detail-title">${h(p.word)}</h2></div><div id="detail-domain"></div>
  <section class="word-character"><p class="eyebrow">Sound character</p><div class="trait-pills">${headline.map(([f])=>`<span>${cap(f)}</span>`).join('')}</div></section>
  <section id="name-discovery" aria-label="Discover from this name"></section>
  <section class="design-options" aria-label="Design"><div id="detail-design-options"></div></section>
  <button class="text-button details-jump" id="show-name-details">Details ↓</button></section></div>
  <section id="name-details" class="name-insights" tabindex="-1" aria-label="Name details"><h2>Details</h2><div class="detail-information">
  <section><h3>Configuration</h3><details class="insight-section"><summary>Fitted settings</summary><div id="detail-fit" class="insight-body" aria-live="polite"></div></details>
  ${sourceConfig?`<details class="source-evidence insight-section"><summary>Original configuration · ${h(identity?.origin?.title ?? detailCollection?.title ?? 'Saved configuration')}</summary><div class="insight-body"><div class="trait-pills">${strongestMoods(mixForSettings(sourceConfig.settings)).map(([f,v])=>`<span>${cap(f)} · ${Math.round(v*100)}% of recipe</span>`).join('')}</div><dl class="compact-facts">${DIALS.map(d=>`<div><dt>${d==='energy'?'Sharpness':cap(d)}</dt><dd>${resolveProfile(sourceConfig.settings)[d].toFixed(1)} / 10</dd></div>`).join('')}<div><dt>Letters</dt><dd>${sourceConfig.settings.length}</dd></div><div><dt>Vowel groups</dt><dd>${sourceConfig.settings.syllables ?? 'Automatic'}</dd></div><div><dt>Opening</dt><dd>${h(sourceConfig.settings.opening ?? 'any')}</dd></div><div><dt>Ending</dt><dd>${h(resolveProfile(sourceConfig.settings).ending)}</dd></div><div><dt>Seed</dt><dd>${h(sourceConfig.settings.seed)}</dd></div></dl><button id="replay-detail" class="primary">Discover with original settings ↗</button><details><summary>Configuration JSON</summary><pre>${h(JSON.stringify(sourceConfig,null,2))}</pre></details></div></details>`:''}</section>
  <section><h3>Sound analysis</h3><details class="insight-section"><summary>Pronunciation</summary><div class="insight-body"><p class="phones">${h(p.phones.join(' · '))}</p><p class="tiny">${h(p.source)}</p><p class="shape-line">${shape.syllables} vowel groups · ${shape.opening==='cluster'?'Cluster opening':shape.opening==='vowel'?'Vowel opening':'Consonant opening'} · ${shape.ending==='open'?'Open ending':'Closed ending'}</p><button class="text-button" id="change-reading">Change pronunciation</button></div></details>
  <details class="insight-section"><summary>Sound profile</summary><div class="insight-body"><p class="tiny">Estimates from pronunciation, separate from fitted settings.</p><h4>Sound attributes · score out of 10</h4><dl class="compact-facts">${Object.entries(p.axes).map(([axis,value])=>`<div><dt>${h(({activity:'Quiet ↔ Active',weight:'Light ↔ Heavy',edge:'Soft ↔ Sharp',flow:'Clipped ↔ Flowing',brightness:'Dark ↔ Bright',novelty:'Familiar ↔ Unusual'} as Record<string,string>)[axis])}</dt><dd>${(value*10).toFixed(1)}</dd></div>`).join('')}</dl><h4>Sound cues</h4><ul>${p.cues.map(c=>`<li>${h(c)}</li>`).join('')}</ul></div></details>
  <details class="insight-section" id="lexicon-breakdown"><summary>Research & limits</summary><div class="insight-body"><p class="tiny">${h(p.research.note)}</p><ul>${p.uncertainty.map(c=>`<li>${h(c)}</li>`).join('')}</ul>${p.research.gaps.length?'':`<div class="research-table"><table><thead><tr><th>LEX-ICON dimension</th><th>Sound cue</th></tr></thead><tbody>${p.research.scales.filter(s=>!['Masculine-Feminine','Beautiful-Ugly'].includes(s.dimension)).map(s=>`<tr><td>${h(s.left)} ↔ ${h(s.right)}</td><td>${h(s.leans??'Neutral')} (${s.score!.toFixed(2)})</td></tr>`).join('')}</tbody></table></div>`}<p class="tiny">Sound associations, not meanings or measured emotion probabilities.</p></div></details>
  ${review?`<details class="insight-section"><summary>Associations</summary><div class="insight-body"><p>${h(review.note)}</p><p class="tiny">${h(review.tension)}</p></div></details>`:''}
  </section><section><h3>Design</h3><details class="insight-section"><summary>Design rationale</summary><div id="design-rationale" class="insight-body"></div></details></section></div></section>`;
  detailPaletteChoices=[];
  detailFontChoices=[];
  host.querySelector<HTMLButtonElement>('#show-name-details')!.onclick=()=>{
    const details=host.querySelector<HTMLElement>('#name-details')!;
    details.focus({preventScroll:true});details.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
  renderDomain();
  renderPalette(true);
  $("#change-reading").onclick = () => {
    $<HTMLDialogElement>("#name-dialog").close();
    showTab("read");
    $<HTMLInputElement>("#read-word").value = entry.name;
    $<HTMLSelectElement>("#reading-mode").value = "phones";
    renderReadingMode();
    $<HTMLInputElement>("#reading-value").value = p.phones.join(" ");
    $<HTMLDetailsElement>("#read-form details").open = true;
    $<HTMLInputElement>("#reading-value").focus();
  };
  const search = (config: SearchConfig, reference: string) => {
    try { startSearch(config, reference, p.word); $<HTMLDialogElement>('#name-dialog').close(); }
    catch(error) { notice((error as Error).message); }
  };
  mountDiscovery(host.querySelector<HTMLElement>('#name-discovery')!, p, {
    base: readConfig({...draft, settings:{...draft.settings,seed:nextSeed()}}),
    analyze,
    search,
    details: host.querySelector<HTMLElement>('#detail-fit')!,
  });
  const replay=host.querySelector<HTMLButtonElement>('#replay-detail');
  if(replay) replay.onclick=()=>{startSearch(sourceConfig!,detailCollection?.reference,detailCollection?.referenceInput);$<HTMLDialogElement>('#name-dialog').close();};

}
function renderDomain() {
  if (!detailEntry || !detailHost?.querySelector("#detail-domain")) return;
  const domain = nameFrom(detailEntry.name).domain,
    row = detailEntry.domain;
  const box = detailHost.querySelector("#detail-domain")!;
  box.innerHTML = domain
    ? `<p class="detail-domain-line"><span>${h(domain)}${row?` · ${h(row.status)}`:''}</span><button class="text-button" id="check-domain">${row ? "Recheck" : "Check .com"}</button></p>`
    : '<p class="tiny">This reference is not a single .com label.</p>';
  if(domain) {
    if(domainErrors.has(domain)) {const error=document.createElement('p');error.className='tiny';error.setAttribute('role','status');error.textContent=domainErrors.get(domain)!;box.append(error);}
    detailHost.querySelector<HTMLButtonElement>('#check-domain')!.onclick=checkDetailDomain;
  }
}
function checkDetailDomain() {
  if(!detailEntry || !detailHost)return;
  const domain=nameFrom(detailEntry.name).domain;
  if(!domain)return;
  const button=detailHost.querySelector<HTMLButtonElement>('#check-domain');
  if(!button)return;
  if(!navigator.onLine){button.textContent='Check when online';return;}
  domainErrors.delete(domain);
  // Share a queued request for the same domain; the result updates the current matching detail.
  if(![...pendingChecks.values()].some(entry=>nameFrom(entry.name).domain===domain)) {
    const id=++request;pendingChecks.set(id,detailEntry);
    workerForSearch().postMessage({type:'check',id,domain,fresh:Date.now(),options:draft.lookup});
  }
  button.disabled=true;button.textContent='Checking…';
}
let libraryWrite: Promise<boolean> = Promise.resolve(true);
function changeCard(entry: Entry, action: 'liked' | 'disliked' | 'saved', snapshot?: Identity, scope?: string, explicit?: Preference) {
  if (libraryBusy) return Promise.resolve(false);
  libraryWrite = performCardChange(entry, action, snapshot, scope, explicit);
  return libraryWrite;
}
async function performCardChange(entry: Entry, action: 'liked' | 'disliked' | 'saved', snapshot?: Identity, scope?: string, explicit?: Preference) {
  if (!libraryReady || !activeProfileId || libraryBusy || isDataResetPending()) return false;
  const profileId = activeProfileId;
  libraryBusy = true; refreshLibraryUI();
  try {
    const p = await resolveEntry(entry);
    const identity = structuredClone(snapshot ?? entryIdentity(entry, p)!);
    const source = scope==='results' ? activeCollection : scope ? state.collections.find(c=>c.id===scope) : detailCollection;
    if (source?.settings && !identity.origin) identity.origin = { title: source.title, config: collectionConfig(source) };
    const existing = profileRow(identity.id);
    const change = action === 'saved' ? { saved: !existing?.saved } : { preference: explicit !== undefined ? explicit : existing?.preference === action ? null : action };
    const result = await updateProfileCard(profileId, { card: identity, ...change });
    libraryCards = libraryCards.filter(row=>row.card.id!==identity.id);
    if (result) { libraryCards.unshift(result); decisions.set(identity.id, result); }
    else decisions.delete(identity.id);
    libraryError = '';
    if (!$('#collections').hidden) renderCollections();
    return true;
  } catch (error) { notice((error as Error).message); return false; }
  finally { libraryBusy = false; refreshLibraryUI(); }
}
const saveIdentity = (entry: Entry, snapshot?: Identity, scope?: string) => changeCard(entry, 'saved', snapshot, scope);

// Vertical gestures remain native scrolling. Only a deliberate horizontal gesture records a preference.
let swipeStart: { x: number; y: number; pointerId: number; article: HTMLElement } | undefined;
let suppressCardClickUntil = 0;
const results = $('#results');
results.addEventListener('pointerdown', event => {
  if (!swipeMode || event.button !== 0 || !event.isPrimary || (event.target as HTMLElement).closest('.card-actions')) return;
  const article = (event.target as HTMLElement).closest<HTMLElement>('.pin');
  if (article) swipeStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, article };
});
results.addEventListener('pointermove', event => {
  if (!swipeStart || event.pointerId !== swipeStart.pointerId) return;
  const dx=event.clientX-swipeStart.x, dy=event.clientY-swipeStart.y;
  if (Math.abs(dx)>16 && Math.abs(dx)>Math.abs(dy)*1.5) {
    swipeStart.article.setPointerCapture(event.pointerId);
    swipeStart.article.style.transform=`translateX(${Math.max(-100,Math.min(100,dx))}px)`;
    swipeStart.article.dataset.swipeDirection=dx>0?'liked':'disliked';
  }
});
function clearSwipe() {
  if (swipeStart) {
    swipeStart.article.style.transform=''; delete swipeStart.article.dataset.swipeDirection;
    if(swipeStart.article.hasPointerCapture(swipeStart.pointerId)) swipeStart.article.releasePointerCapture(swipeStart.pointerId);
  }
  swipeStart=undefined;
}
async function swipeCard(article: HTMLElement, preference: 'liked' | 'disliked') {
  const entry=findEntry(article.dataset.name!,article.dataset.identity);
  if (!entry) return;
  if (await changeCard(entry,preference,cardIdentity(entry,'results'),'results',preference)) {
    const next=article.nextElementSibling as HTMLElement | null;
    if (next) { results.scrollTo({top:results.scrollTop+next.getBoundingClientRect().top-results.getBoundingClientRect().top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}); next.focus({preventScroll:true}); }
  }
}
results.addEventListener('pointerup',event=>{
  if(!swipeStart || swipeStart.pointerId!==event.pointerId)return;
  const {x,y,article}=swipeStart, dx=event.clientX-x, dy=event.clientY-y;
  clearSwipe();
  if(Math.abs(dx)<60 || Math.abs(dx)<Math.abs(dy)*1.5)return;
  suppressCardClickUntil=Date.now()+400;
  void swipeCard(article,dx>0?'liked':'disliked');
});
results.addEventListener('pointercancel',clearSwipe);
results.addEventListener('click',event=>{if(Date.now()<suppressCardClickUntil){event.preventDefault();event.stopPropagation();}},true);
results.addEventListener('keydown',event=>{
  const target=event.target as HTMLElement;
  if(!swipeMode || !target.matches('.pin') || !['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();void swipeCard(target,event.key==='ArrowRight'?'liked':'disliked');
});

function fontOptions(selected: string) {
  const ranked=fontRecommendations(detailMix,detailProfile);
  const option=(f:(typeof FONT_PAIRS)[number])=>`<option value="${f.id}" ${f.id===selected?'selected':''}>${h(fontLabel(f))}</option>`;
  const remaining=ranked.slice(6), groups=[...new Set(remaining.map(f=>f.tags[0]))];
  return `<optgroup label="Suggested for this word">${ranked.slice(0,6).map(option).join('')}</optgroup>`+
    groups.map(group=>`<optgroup label="${h(group)}">${remaining.filter(f=>f.tags[0]===group).map(option).join('')}</optgroup>`).join('');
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
    target = detailHost.querySelector("#detail-palette")!;
  if(!detailPaletteChoices.length) {
    const candidates=[p,...paletteRecommendations(detailMix,wordDesign(detailProfile)).map((palette,index)=>paletteFromLibrary(palette,detailMix,index))];
    detailPaletteChoices=candidates.filter((palette,index)=>candidates.findIndex(other=>other.note.split(':')[0]===palette.note.split(':')[0])===index);
    detailFontChoices=[font,...fontRecommendations(detailMix,detailProfile).filter(f=>f.id!==font.id)].slice(0,3);
  }
  target.innerHTML=`${paletteCard(detailIdentity)}<div class="palette-tools">${cardActions(detailIdentity)}<button class="quiet" id="export-identity">Export design</button></div>`;
  detailHost.querySelector('#detail-design-options')!.innerHTML=`<div class="palette-picker"><h3>Palette</h3><div class="palette-choices" role="group" aria-label="Color palettes">${detailPaletteChoices.map((palette,index)=>`<button class="palette-choice" data-select-palette="${index}" aria-label="${h(palette.note.split(':')[0])}" aria-pressed="${palette.canvas===p.canvas && palette.accent===p.accent && palette.ink===p.ink && palette.support===p.support}" title="${h(palette.note.split(':')[0])}">${[palette.canvas,palette.ink,palette.accent,palette.support].map(color=>`<i style="background:${color}"></i>`).join('')}</button>`).join('')}</div><div class="color-values">${(['canvas','ink','accent','support'] as const).map(role=>`<span><i style="background:${p[role]}"></i><span>${cap(role)}</span><code>${p[role]}</code></span>`).join('')}</div></div>
  <div class="type-picker"><h3>Typography</h3><div class="type-choices" role="group" aria-label="Suggested font pairings">${detailFontChoices.map(f=>`<button data-select-font="${h(f.id)}" aria-label="Aa ${h(fontLabel(f))}" aria-pressed="${f.id===font.id}"><span class="type-sample" aria-hidden="true" style="font-family:'${h(f.display)}';font-weight:${f.weight}">Aa</span> <small>${h(f.display==='Funnel'?'Funnel Display':f.display)}</small></button>`).join('')}</div><label class="sr-only" for="font-pair">Font pairing</label><select id="font-pair">${fontOptions(font.id)}</select></div>`;
  detailHost.querySelector('#design-rationale')!.innerHTML=`<p>${h(font.character)}</p><p class="tiny">Display: ${h(font.display==='Funnel'?'Funnel Display':font.display)} · Body: ${h(font.body)}.</p><p class="tiny">${h(p.note)}</p><p class="tiny">Palette and typography are editorial choices guided by the name’s sound and shape.</p>`;
  for(const button of detailHost.querySelectorAll<HTMLButtonElement>('[data-select-palette]')) button.onclick=()=>{
    const index=Number(button.dataset.selectPalette), palette=structuredClone(detailPaletteChoices[index]);
    detailIdentity={...detailIdentity!,palette,variant:palette.variant,createdAt:Date.now()};
    detailIdentity.id=identityId(detailIdentity);detailVariant=palette.variant;
    renderPalette(true);detailHost!.querySelector<HTMLButtonElement>(`[data-select-palette="${index}"]`)!.focus({preventScroll:true});
  };
  const selectFont=(id:string)=>{
    detailFontId=id;
    detailIdentity={...detailIdentity!,fontId:id,createdAt:Date.now()};
    detailIdentity.wordmark=wordmarkFor(detailProfile!,id,detailIdentity.brief);
    detailIdentity.id=identityId(detailIdentity);renderPalette(true);
  };
  for(const button of detailHost.querySelectorAll<HTMLButtonElement>('[data-select-font]')) button.onclick=()=>{
    const id=button.dataset.selectFont!;selectFont(id);
    detailHost!.querySelector<HTMLButtonElement>(`[data-select-font="${id}"]`)!.focus({preventScroll:true});
  };
  detailHost.querySelector<HTMLSelectElement>('#font-pair')!.onchange=event=>{
    selectFont((event.target as HTMLSelectElement).value);
    detailHost!.querySelector<HTMLSelectElement>('#font-pair')!.focus({preventScroll:true});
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

onDataReset(()=>{
  stopSearch();analysisWorker?.terminate();analysisWorker=undefined;
  boardSearchVersion++;detailEpoch++;
  $('#app').inert=true;
  const banner=document.createElement('div');banner.className='storage-reset-banner';banner.setAttribute('role','alert');
  banner.append('App data is being reset in another tab. Reload when it finishes. ');
  const reload=document.createElement('button');reload.className='secondary';reload.textContent='Reload';reload.onclick=()=>location.reload();
  banner.append(reload);document.body.append(banner);reload.focus();
});
$('#reset-data').onclick=async()=>{
  if(!confirm('Reset this browser? History, presets, settings and offline caches will be removed. Your shortlists and cards will stay. This cannot be undone.'))return;
  const button=$<HTMLButtonElement>('#reset-data');button.disabled=true;
  $('#reset-status').textContent='Resetting app data…';
  $('#app').inert=true;
  stopSearch();analysisWorker?.terminate();analysisWorker=undefined;boardSearchVersion++;detailEpoch++;
  // Keep the reset controls usable for a blocked-storage retry, but stop all old callbacks from saving.
  try {await resetAppData(closeStudioStorage);location.reload();}
  catch(error){$('#app').inert=false;$('#reset-status').textContent=(error as Error).message;button.disabled=false;}
};
function mergeBackup(data:StudioState): Promise<void> {
  if (importingBackup) return Promise.reject(new Error("A backup is already being imported."));
  pauseSearch();
  boardSearchVersion++;
  const prior = state;
  const initialDraft = JSON.stringify(state.draft);
  const initialPreferences = structuredClone(state.preferences);
  const initialSaved = new Set((state.savedIdentities ?? []).map(i=>i.id));
  const app = $("#app"), wasInert = app.inert;
  app.inert = true;
  let committed = false;
  const run = async () => {
    try {
      for (;;) {
        const revision = stateRevision;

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
        const merged: StudioState = {
          ...state,
          collections: [...byId.values()],
          savedIdentities: [
            ...new Map(
              [...(state.savedIdentities ?? []), ...(data.savedIdentities ?? [])].map((i) => [
                i.id,
                i,
              ]),
            ).values(),
          ],
        };
        if (!validState(merged))
          throw new Error("The combined library exceeds supported limits.");
        merged.preferences=structuredClone(data.preferences ?? state.preferences);
        if (merged.preferences && state.preferences)
          for (const key of ['autoLoad','randomOnStart'] as const)
            if (state.preferences[key] !== initialPreferences?.[key]) merged.preferences[key]=state.preferences[key];
        merged.draft=JSON.stringify(state.draft)!==initialDraft ? state.draft : data.draft ?? state.draft;
        const currentSaved=new Set((state.savedIdentities ?? []).map(i=>i.id));
        merged.savedIdentities=merged.savedIdentities!.filter(i=>!initialSaved.has(i.id)||currentSaved.has(i.id));
        if (merged.draft) merged.draft=readConfig(merged.draft);
        const presets=new Map((state.presets??[]).map(p=>[p.id,p]));
        for(const preset of data.presets??[]) {
          const own=presets.get(preset.id);
          if(!own) presets.set(preset.id,preset);
          else if(JSON.stringify(own)!==JSON.stringify(preset)) {
            const id=crypto.randomUUID();presets.set(id,{...preset,id,name:(preset.name+' (imported)').slice(0,80)});
          }
        }
        merged.presets=[...presets.values()];
        if (!merged.savedIdentities?.length) delete merged.savedIdentities;
        if(!validState(merged)) throw new Error('The combined library exceeds supported limits.');
        await saveStudioState(merged);
        committed = true;
        if (revision !== stateRevision) continue;
        state = merged;
        if(state.draft) applyConfiguration(state.draft);
        if (activeCollection)
          activeCollection = state.collections.find(
            (c) => c.id === activeCollection!.id,
          );
        renderCollections();
        renderResults();
        refreshLibraryUI();
        notice("Browser data updated.");
        break;
      }
    } catch (error) {
      // A provisional commit may have raced a new edit. Restore the live pre-import library on failure.
      state = prior;
      if (committed) await saveStudioState(prior);
      throw error;
    }
  };
  importingBackup = run().finally(() => { importingBackup = undefined; app.inert = wasInert; });
  return importingBackup;
}

function applyMood() {
  const {mood,moodMix,...rest}=draft.settings;
  draft=readConfig({...draft,settings:{...rest,moodMix:{...mix}}});
  referenceName=undefined; referenceInput=undefined; boardSearchVersion++;setBoardBusy(false);syncBoardReference();
  $('#tune-error').textContent='';
  state.draft=structuredClone(draft); persist();
}
function applyConfiguration(value: unknown, preserveErrors=false, save=true) {
  draft=readConfig(value, draft.checked); if(!preserveErrors) clearFieldErrors(); mix=mixForSettings(draft.settings);
  referenceName=undefined;referenceInput=undefined;boardSearchVersion++;setBoardBusy(false);syncBoardReference();
  $('#tune-error').textContent='';
  state.draft=structuredClone(draft); if (save) persist(); renderMix();
  return structuredClone(draft);
}
function revealInvalidField() {
  return focusFieldError(input=>{
    const page=input.closest<HTMLElement>('main > .page');
    if(page?.hidden) showTab(page.id);
  });
}
function updateConfig(change: Partial<SearchConfig>, source?: HTMLInputElement | HTMLSelectElement) {
  if(source) clearFieldError(source);
  try {
    if(source instanceof HTMLInputElement && (source.validity.rangeOverflow || source.validity.rangeUnderflow)) throw new Error(source.validationMessage);
    applyConfiguration({...draft,...change},true); $('#settings-status').textContent=''; $('#tune-error').textContent=''; }
  catch(error) {
    if(source) showFieldError(source,(error as Error).message);
    else {const target=$('#composer-wrap').contains(document.activeElement)?'#tune-error':'#settings-status'; $(target).textContent=(error as Error).message; renderConfiguration();}
  }
}
function renderConfiguration() {
  const set=(id:string,value:unknown)=> { const input=$<HTMLInputElement>('#'+id); if(!input.hasAttribute('aria-invalid')) input.value=String(value ?? ''); };
  const profile=resolveProfile(draft.settings), overrides=DIALS.filter(d=>draft.settings[d]!==undefined).length;
  set('letters',draft.settings.length);set('settings-count',draft.count);
  $<HTMLButtonElement>('#letters-less').disabled=draft.settings.length!<=3;
  $<HTMLButtonElement>('#letters-more').disabled=draft.settings.length!>=14;
  set('config-seed',draft.settings.seed);set('config-page',draft.page);
  for(const key of ['checked','filtered','refresh'] as const) $<HTMLInputElement>('#config-'+key).checked=draft[key];
  $<HTMLInputElement>('#config-dns').checked=draft.lookup.dns;
  for(const [key] of LOOKUP_FIELDS) {const input=$<HTMLInputElement>(`[data-lookup="${key}"]`);if(!input.hasAttribute('aria-invalid')) input.value=String(draft.lookup[key]);}
  $<HTMLFieldSetElement>('#domain-options').disabled=!draft.checked;
  set('config-json',JSON.stringify(draft,null,2));
  if (!$('#settings').hidden) renderGeneratorSettings($('#generator-settings'),draft.settings);
  markCurrentPresets();
  $<HTMLInputElement>('#settings-auto-load').checked=preferences().autoLoad;
  $<HTMLInputElement>('#settings-random').checked=preferences().randomOnStart;
  renderChips(configurationChips(draft));
  $('#tune-moods-value').textContent=configTitle(draft);
  $('#tune-sound-value').textContent=overrides?`${overrides} custom ${overrides===1?'dial':'dials'}`:'From mood';
  $('#tune-shape-value').textContent=`${draft.settings.syllables ?? 'Auto'} groups · ${draft.settings.opening ?? 'any'} opening · ${draft.settings.ending ?? 'auto'} ending`;
  for(const d of DIALS) {
    const auto=draft.settings[d]===undefined;
    $<HTMLButtonElement>(`[data-tune-reset="${d}"]`).hidden=auto;
    const input=$<HTMLInputElement>(`[data-tune-dial="${d}"]`);input.value=String(profile[d]);
    $('#tune-'+d+'-value').textContent=profile[d].toFixed(1);
  }
  for(const key of ['syllables','opening','ending'] as const) $<HTMLSelectElement>(`[data-tune-shape="${key}"]`).value=String(draft.settings[key] ?? (key==='opening'?'any':''));
}
bindGeneratorSettings($('#generator-settings'),()=>draft.settings,(settings,source)=>updateConfig({settings},source));
$('#letters').onchange=event=>updateConfig({settings:{...draft.settings,length:Number((event.target as HTMLInputElement).value)}},event.target as HTMLInputElement);
$('#settings-count').onchange=event=>updateConfig({count:Number((event.target as HTMLInputElement).value)},event.target as HTMLInputElement);
for(const d of DIALS) {
  $(`[data-tune-reset="${d}"]`).onclick=()=>{const settings={...draft.settings};delete settings[d];clearFieldError($<HTMLInputElement>(`[data-generator-setting="${d}"]`));updateConfig({settings});$<HTMLInputElement>(`[data-tune-dial="${d}"]`).focus();};
  $(`[data-tune-dial="${d}"]`).oninput=event=>updateConfig({settings:{...draft.settings,[d]:Number((event.target as HTMLInputElement).value)}});
}
for(const key of ['syllables','opening','ending'] as const) $(`[data-tune-shape="${key}"]`).onchange=event=>{
  const value=(event.target as HTMLSelectElement).value;
  updateConfig({settings:{...draft.settings,[key]:key==='syllables'?(value?Number(value):undefined):(value||undefined)}});
};
for(const [id,delta] of [['letters-less',-1],['letters-more',1]] as const) $('#'+id).onclick=()=>updateConfig({settings:{...draft.settings,length:Math.max(3,Math.min(14,draft.settings.length!+delta))}},$<HTMLInputElement>('#letters'));
$('#settings-auto-load').onchange=event=>{preferences().autoLoad=(event.target as HTMLInputElement).checked;persist();userScrolled=false;};
$('#settings-random').onchange=event=>{preferences().randomOnStart=(event.target as HTMLInputElement).checked;persist();};
$('#config-seed').onchange=event=>{updateConfig({settings:{...draft.settings,seed:(event.target as HTMLInputElement).value}},event.target as HTMLInputElement);};
$('#config-page').onchange=event=>updateConfig({page:Number((event.target as HTMLInputElement).value)},event.target as HTMLInputElement);
for(const key of ['checked','filtered','refresh'] as const) $('#config-'+key).onchange=event=>updateConfig({[key]:(event.target as HTMLInputElement).checked});
$('#config-dns').onchange=event=>updateConfig({lookup:{...draft.lookup,dns:(event.target as HTMLInputElement).checked}});
for(const [key] of LOOKUP_FIELDS) $(`[data-lookup="${key}"]`).onchange=event=>updateConfig({lookup:{...draft.lookup,[key]:Number((event.target as HTMLInputElement).value)}},event.target as HTMLInputElement);
$('#apply-json').onclick=()=>{
  try {applyConfiguration(JSON.parse($<HTMLTextAreaElement>('#config-json').value));$('#json-status').textContent='Configuration applied.';}
  catch(error){$('#json-status').textContent=(error as Error).message;}
};
$('#export-config').onclick=()=>download('name-configuration.json',JSON.stringify(draft,null,2));
$('#settings-explore').onclick=()=>{if(revealInvalidField())return;try {startSearch(draft,referenceName,referenceInput);}catch(error){$('#settings-status').textContent=(error as Error).message;}};
function renderHistory() {
  const query=$<HTMLInputElement>('#history-query').value.trim().toLowerCase();
  const rows=state.collections.filter(c=>c.settings && (!query ||
    `${c.title} ${c.settings.seed} ${c.reference ?? ''} ${c.referenceInput ?? ''} ${c.items.map(i=>i.name).join(' ')}`.toLowerCase().includes(query))).slice(0,100);
  $('#history-list').innerHTML=rows.length?rows.map(c=>`<article class="history-row"><div><h3><button class="row-title" data-history-open="${h(c.id)}" aria-label="Open ${h(c.title)}">${h(c.title)}</button></h3><p>${c.items.length} names · ${h(new Date(c.createdAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))}</p><small>${c.settings!.length} letters · seed ${h(c.settings!.seed)}${c.reference?` · ${c.referenceInput && c.referenceInput.toLowerCase()!==c.reference.toLowerCase()?`${h(c.referenceInput)} → `:'from '}${h(c.reference)}`:''}</small></div><button class="quiet history-more" popovertarget="history-actions-${h(c.id)}" aria-label="More actions for ${h(c.title)}">⋯</button><div popover id="history-actions-${h(c.id)}" class="history-actions"><button data-history-config="${h(c.id)}">Load settings</button><button data-history-replay="${h(c.id)}">Discover again</button><button data-history-delete="${h(c.id)}">Remove from history</button></div></article>`).join(''):'<p class="section-note">No matching history.</p>';
}
$('#history-query').oninput=renderHistory;
let historyMenuAnchor:{button:HTMLElement;top:number;left:number}|undefined;
const dismissHistoryMenus=()=>document.querySelectorAll<HTMLElement>('.history-actions:popover-open').forEach(menu=>menu.hidePopover());
window.addEventListener('scroll',()=>{
  if(!historyMenuAnchor)return;
  const rect=historyMenuAnchor.button.getBoundingClientRect();
  if(Math.abs(rect.top-historyMenuAnchor.top)>1 || Math.abs(rect.left-historyMenuAnchor.left)>1) dismissHistoryMenus();
},{passive:true});
window.addEventListener('resize',dismissHistoryMenus);
function openCollection(id:string) {
  const c=state.collections.find(c=>c.id===id); if(!c) throw new Error('Board not found.');
  stopSearch();
  boardSearchVersion++; setBoardBusy(false);
  if(c.settings) applyConfiguration(collectionConfig(c));
  activeCollection=c; userScrolled=false;
  pageSize=c.count ?? 24; currentPage=c.page+1;
  referenceName=c.reference;referenceInput=c.referenceInput;syncBoardReference();
  $('#search-status').textContent='';
  showTab('explore');renderResults();return structuredClone(c);
}
function replayCollection(id:string) {
  const c=state.collections.find(c=>c.id===id);if(!c) throw new Error('Board not found.');
  return startSearch(collectionConfig(c),c.reference,c.referenceInput);
}
function savePreset(name:string) {
  if(typeof name!=='string' || !name.trim() || name.length>80) throw new Error('Use a preset name of 1–80 characters.');
  const presets=(state.presets ??=[]); if(presets.length>=100) throw new Error('Remove a preset before adding another.');
  const p={id:crypto.randomUUID(),name:name.trim(),config:structuredClone(draft)};presets.unshift(p);persist();renderPresets();return structuredClone(p);
}
function usePreset(id:string) {
  const p=state.presets?.find(p=>p.id===id);if(!p) throw new Error('Preset not found.');
  const config=applyConfiguration(p.config);$('#settings-status').textContent='';return config;
}
function deletePreset(id:string) {state.presets=state.presets?.filter(p=>p.id!==id);persist();renderPresets();}
const configSignature=(config:SearchConfig)=>JSON.stringify(config,(_key,value)=>
  value && typeof value==='object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))) : value);
function markCurrentPresets() {
  for(const button of document.querySelectorAll<HTMLElement>('[data-preset]')) {
    const preset=state.presets?.find(p=>p.id===button.dataset.preset);
    if(preset && configSignature(preset.config)===configSignature(draft)) button.setAttribute('aria-current','true');
    else button.removeAttribute('aria-current');
  }
}
function renderPresets() {
  $('#preset-list').innerHTML=(state.presets??[]).map(p=>`<div class="preset-row"><div><button class="row-title" data-preset="${h(p.id)}" aria-label="Use ${h(p.name)} preset">${h(p.name)}</button><small>${h(configTitle(p.config))} · ${p.config.settings.length} letters · ${p.config.count} names</small></div><button class="quiet" aria-label="Delete ${h(p.name)} preset" data-delete-preset="${h(p.id)}">×</button></div>`).join('');
  markCurrentPresets();
}
$('#preset-form').onsubmit=event=>{event.preventDefault();if(revealInvalidField())return;$('#preset-status').textContent='';try{savePreset($<HTMLInputElement>('#preset-name').value);$<HTMLInputElement>('#preset-name').value='';}catch(error){$('#preset-status').textContent=(error as Error).message;}};
$('#settings').addEventListener('click',event=>{
  const b=(event.target as HTMLElement).closest<HTMLElement>('button');if(!b)return;
  if(b.hasAttribute('popovertarget')) {
    const menu=document.getElementById(b.getAttribute('popovertarget')!)!, rect=b.getBoundingClientRect();
    historyMenuAnchor={button:b,top:rect.top,left:rect.left};
    menu.style.left=`${Math.max(12,Math.min(rect.right-200,innerWidth-212))}px`;
    const bottomNav=innerWidth<=700?80:16;
    const top=rect.bottom+6+150<=innerHeight-bottomNav?rect.bottom+6:rect.top-150-6;
    menu.style.top=`${Math.max(12,top)}px`;
  }
  b.closest<HTMLElement>('[popover]')?.hidePopover();
  try {
    if(b.dataset.historyOpen) openCollection(b.dataset.historyOpen);
    if(b.dataset.historyReplay) replayCollection(b.dataset.historyReplay);
    if(b.dataset.historyConfig) {const c=state.collections.find(c=>c.id===b.dataset.historyConfig)!;applyConfiguration(collectionConfig(c));referenceName=c.reference;referenceInput=c.referenceInput;syncBoardReference();$('#settings-generation').scrollIntoView();}
    if(b.dataset.historyDelete && confirm('Remove this search from history? Your shortlist cards stay.')) {
      const id=b.dataset.historyDelete;if(activeCollection?.id===id){stopSearch();activeCollection=undefined;renderResults();}
      state.collections=state.collections.filter(c=>c.id!==id);persist();renderHistory();
    }
    if(b.dataset.preset){usePreset(b.dataset.preset);$('#settings-generation').scrollIntoView();}
    if(b.dataset.deletePreset) {
      const index=state.presets!.findIndex(p=>p.id===b.dataset.deletePreset), removed=state.presets![index];
      if(!removed)return;
      deletePreset(removed.id);
      $('#preset-status').innerHTML='Preset removed. <button class="text-button" id="undo-preset">Undo</button>';
      $('#undo-preset').onclick=()=>{
        if((state.presets?.length ?? 0)>=100){$('#preset-status').textContent='Remove a preset before restoring this one.';return;}
        if(!state.presets?.some(p=>p.id===removed.id)) (state.presets ??=[]).splice(index,0,removed);
        persist();renderPresets();$('#preset-status').textContent='Preset restored.';
        document.querySelector<HTMLElement>(`[data-preset="${removed.id}"]`)?.focus();
      };
      $('#undo-preset').focus();
    }
  }catch(error){$('#settings-status').textContent=(error as Error).message;}
});
const workerRequests=new Map<number,{resolve:(value:any)=>void,reject:(error:Error)=>void}>();
function cacheCommand(type:'stats'|'clear') {
  if(busy && type==='clear') return Promise.reject(new Error('Pause discovery before clearing its cache.'));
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
  return {name,reading,impression:p,config:{...similarConfig(p,crypto.getRandomValues(new Uint32Array(1))[0]),checked:draft.checked}};
}
function visibleEntry(name:string) {
  const scope=!$('#collections').hidden?"saved":'results';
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
  save:async(name:string)=>{const {entry,scope}=visibleEntry(name);return saveIdentity(entry,cardIdentity(entry,scope),scope);},
  like:async(name:string)=>{const {entry,scope}=visibleEntry(name);return changeCard(entry,'liked',cardIdentity(entry,scope),scope);},
  dislike:async(name:string)=>{const {entry,scope}=visibleEntry(name);return changeCard(entry,'disliked',cardIdentity(entry,scope),scope);},
  library:()=>structuredClone({profiles:libraryProfiles,activeProfileId,cards:libraryCards,ready:libraryReady}),
  selectProfile:selectLibraryProfile,
  swipe:setSwipeMode,
  fonts:()=>structuredClone(FONT_PAIRS),
  flush:async()=>{if(importingBackup) await importingBackup;await libraryWrite;await flushStudioState();return true;},
  backup:()=>structuredClone(state), importBackup:(value:unknown)=>mergeBackup(readState(value)),
  cache:{stats:()=>cacheCommand('stats'),clear:()=>cacheCommand('clear')},
};
setSwipeMode(swipeMode);
// Start compilation alongside the first library read.
if (preferences().randomOnStart && !isDataResetPending()) workerForSearch().postMessage({type:'warm'});
await selectLibraryProfile();
Object.defineProperty(window,'bne',{value:consoleApi,configurable:true});

if(preferences().randomOnStart && !consumeResetStart() && !isDataResetPending()) { try { randomSearch(); } catch(error) { notice((error as Error).message); } }
else {
  renderMix(); renderResults();
  activeCollection=state.collections.find(c=>c.settings);
  if(activeCollection){pageSize=activeCollection.count ?? 24;currentPage=activeCollection.page || activeCollection.startPage || 1;renderResults();}
}
if (registration) {
  const pack = $<HTMLButtonElement>('#offline-pack');
  pack.hidden = false;
  registration.then(service => { if (!service) pack.hidden = true; });
  pack.onclick = async () => {
    pack.disabled = true;
    pack.textContent = 'Downloading…';
    try {
      const channel = new MessageChannel();
      const worker = (await registration)?.active;
      if (!worker) throw Error();
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(reject, 90000);
        channel.port1.onmessage = e => { clearTimeout(timer); e.data ? resolve() : reject(); };
        worker.postMessage('offline-pack', [channel.port2]);
      });
      pack.textContent = 'Ready offline';
    } catch { pack.textContent = 'Download failed. Retry'; pack.disabled = false; }
  };
}
