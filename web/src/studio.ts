import {
  FONT_PAIRS,
  fontLabel,
  fontRecommendations,
  identityFor,
  identityVariant,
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
import { paletteFor, paletteChecks, type Palette } from "../../core/palette";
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
  collectionFromText,
  type StudioState,
  type Collection,
  type Entry,
} from "./studio-state";
import { validSaved, nameFrom } from "./name-row";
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
    const data = JSON.parse(raw);
    if (!validState(data)) throw new Error("invalid");
    state = data;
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
let mix: FeelingMix = { calm: 0.8, playful: 0.35 };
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
const profiles = new Map<string, Impression>();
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
      identity: identityFor(p, identityVariant(name)),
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
  if (id === "collections") renderCollections();
}
document
  .querySelectorAll<HTMLButtonElement>("[data-tab]")
  .forEach((b) => (b.onclick = () => showTab(b.dataset.tab!)));
document
  .querySelectorAll<HTMLButtonElement>("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest("dialog")!.close()));
$("#about-button").onclick = () =>
  $<HTMLDialogElement>("#about-dialog").showModal();

function sliders(value: FeelingMix, attr: string, all = false) {
  return (all ? FEELINGS : FEELINGS.filter((f) => Object.hasOwn(value, f)))
    .map(
      (f) =>
        `<label class="mix-slider"><span>${cap(f)}<small>${h(DESCRIPTIONS[f])}</small></span><output>${Math.round((value[f] ?? 0) * 100)}</output><input aria-label="${cap(f)} ${attr === "data-mix" ? "strength" : "interpretation"}" type="range" min="0" max="100" step="5" value="${Math.round((value[f] ?? 0) * 100)}" ${attr}="${f}"></label>`,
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
        String(Object.hasOwn(mix, b.dataset.feeling as Feeling)),
      ),
    );
  renderTarget();
}
function paletteCard(
  title: string,
  p: Palette,
  tagline: string,
  cls = "",
  fontId = "curious",
) {
  const font = FONT_PAIRS.find((f) => f.id === fontId)!;
  return `<div class="identity-card ${cls} ${title.length > 14 ? "long-name" : ""}" data-font="${font.id}" data-style="${font.tags[0]}" style="--display-font:'${font.display}';--body-font:'${font.body}';--display-weight:${font.weight};--word-scale:${Math.max(0.6, Math.min(1, 7 / title.length))};--canvas:${p.canvas};--ink:${p.ink};--accent:${p.accent};--accent-text:${p.accentText};--on-accent:${p.onAccent};--support:${p.support};--on-support:${p.onSupport}"><div class="identity-copy"><span class="identity-caption">${h(tagline)}</span><strong>${h(title)}</strong><span class="identity-line">Aa Bb Cc · 0123456789</span></div><div class="identity-blocks" aria-hidden="true"><span class="accent-block">Aa <span>↗</span></span><span class="support-block">&</span></div></div>`;
}
function renderTarget() {
  const chosen = strongest(mix),
    p = paletteFor(mix),
    title = chosen.map(([f]) => cap(f)).join(" + ");
  $("#target-preview").innerHTML =
    `<div class="target-board">${paletteCard("Your next idea", p, "THE FEELING YOU ARE AIMING FOR")}<div class="target-copy"><p class="eyebrow">${h(title)}</p><h3>One feeling.<br>And another.</h3><p>This is a direction, not a label. Open a name to see what else it brings.</p><button class="text-button" id="try-clerfi">Read “Clerfi” instead ↗</button></div></div>`;
  $("#try-clerfi").onclick = () => {
    showTab("read");
    $<HTMLInputElement>("#read-word").value = "Clerfi";
    $<HTMLFormElement>("#read-form").requestSubmit();
  };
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
        String(Object.hasOwn(mix, b.dataset.feeling as Feeling)),
      ),
    );
  $("#mix-summary").textContent = strongest(mix)
    .map(([f]) => cap(f))
    .join(" + ");
  renderTarget();
};

function entryIdentity(entry: Entry, p?: Impression) {
  if (entry.identity) return entry.identity;
  if (!p) return undefined;
  return (entry.identity = identityFor(p, identityVariant(entry.name)));
}
function card(entry: Entry, ranked = false) {
  const p = getProfile(entry),
    identity = entryIdentity(entry, p);
  const domain = nameFrom(entry.name).domain,
    result = entry.domain,
    saved = !!identity && savedIdentities().some((i) => i.id === identity.id);
  const font = FONT_PAIRS.find((f) => f.id === identity?.fontId),
    height = ["tall", "square", "portrait"][identityVariant(entry.name) % 3];
  return `<article class="name-card pin ${height}" data-name="${h(entry.name)}" data-identity="${h(identity?.id ?? "")}"><div class="pin-art"><button class="pin-open" data-open="${h(entry.name)}" aria-label="Open ${h(entry.name)} identity">${identity ? paletteCard(entry.name, identity.palette, "IDENTITY STUDY", "pin-preview", identity.fontId) : `<div class="unread-card"><strong>${h(entry.name)}</strong><span>Open to find its colors & type</span></div>`}</button><button class="save-identity" data-save-identity aria-pressed="${saved}" aria-label="${saved ? "Unsave" : "Save"} ${h(entry.name)} identity" title="${saved ? "Saved identity" : "Save this identity"}">${saved ? "♥" : "♡"}</button></div><div class="pin-meta"><div class="name-top"><button class="name-open" data-open="${h(entry.name)}">${h(entry.name)}</button><span class="domain-status ${result?.status === "possibly available" ? "available" : ""}">${h(result?.status ?? "not checked")}</span></div><p class="font-pair-label">${h(font ? fontLabel(font) : "Reading pending")}</p><p class="domain-line">${h(domain ?? "Reference word")}</p>${ranked && p ? `<p class="rank-reason">${h(tasteModel.reason(p))}</p>` : ""}</div></article>`;
}
function renderResults() {
  document.body.classList.toggle("has-results", !!activeCollection);
  $("#target-preview").hidden = !!activeCollection;
  const items = resultsOrder ?? activeCollection?.items ?? [];
  $("#results").innerHTML = items.map((e) => card(e, !!resultsOrder)).join("");
  $("#results").dataset.count = String(items.length);
  layoutBoard();
  $("#results-tools").hidden = !items.length;
  $("#results-count").textContent =
    `${items.length} identities · ${resultsOrder ? "your taste" : "discovery order"}`;
  $("#original-results").hidden = !resultsOrder;
  $<HTMLButtonElement>("#rerank-results").disabled =
    busy || !items.length || !tasteModel.count;
  $("#load-more").hidden =
    busy || paused || !activeCollection || !!activeCollection.exhausted;
  $("#pause").hidden = !busy;
  $("#resume").hidden = !paused;
  $<HTMLButtonElement>(".generate-button").disabled = busy;
  $("#results-title").textContent =
    activeCollection?.title ?? "See where it takes you";
}
function updateLibrary() {
  $("#collection-count").textContent = String(state.collections.length);
  const model = (tasteModel = learnTaste(effectiveFeedback()));
  $("#taste-summary").textContent =
    `${savedIdentities().length} identities saved · ${model.likes} names liked · ${model.dislikes} passed. ${model.count < 5 ? "Early days: a few more reactions will make the ranking more useful." : "Ranking puts the name first, then learns from saved colors and type."} Unrated names stay neutral.`;
}
function workerForSearch() {
  if (worker) return worker;
  worker = new Worker(new URL("./lookup.worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = ({ data: msg }) => {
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
        !activeCollection.items.some(
          (e) => e.name.toLowerCase() === name.toLowerCase(),
        )
      )
        activeCollection.items.push(generatedEntry(name, msg.row));
      $("#search-status").textContent =
        `${activeCollection.items.length} names collected. Still checking…`;
      renderResults();
    } else if (msg.type === "generated") {
      for (const name of msg.names)
        if (!activeCollection.items.some((e) => e.name === name))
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
    `${activeCollection!.items.length} names collected.${activeCollection!.checked ? " Availability can change; confirm with a registrar." : " Domains have not been checked."}`;
  persist();
  updateLibrary();
  renderResults();
}
function runPage() {
  if (!activeCollection?.settings || busy) return;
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
    filtered: true,
    refresh: false,
  });
}
$("#generate-form").onsubmit = (event) => {
  event.preventDefault();
  if (busy) return;
  if (state.collections.length >= 500) {
    notice(
      "This library has 500 collections. Export a backup before starting a new library.",
    );
    return;
  }
  const settings = {
    ...mixToSettings(mix),
    length: Number($<HTMLSelectElement>("#letters").value),
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
  };
  pageSize = Number($<HTMLSelectElement>("#batch").value);
  $<HTMLDetailsElement>("#composer-wrap").open = false;
  currentPage = 1;
  activeCollection = {
    id: crypto.randomUUID(),
    title: strongest(mix)
      .map(([f]) => cap(f))
      .join(" + "),
    createdAt: Date.now(),
    items: [],
    settings,
    page: 0,
    count: pageSize,
    checked: $<HTMLInputElement>("#available").checked,
  };
  state.collections.unshift(activeCollection);
  persist();
  updateLibrary();
  runPage();
};
$("#load-more").onclick = () => {
  if (busy || !activeCollection) return;
  currentPage = activeCollection.page + 1;
  runPage();
};
$("#pause").onclick = () => workerForSearch().postMessage({ type: "pause" });
$("#resume").onclick = () => runPage();
window.addEventListener("offline", () => {
  if (busy) {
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
    .map((e) => card(e, !!collectionOrder))
    .join("");
  $("#collection-results").dataset.count = String(items.length);
  layoutBoard();
  $("#collection-status").textContent = items.length
    ? `${items.length} names · ${collectionOrder ? "your taste" : "original order"}`
    : "Heart an identity to keep its exact name, colors and fonts. Every generated list is also kept as a collection.";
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
  pageSize = activeCollection.count ?? 20;
  currentPage = activeCollection.page + 1;
  mix = { ...(activeCollection.settings.feelingTarget ?? { calm: 1 }) };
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
          identity = entryIdentity(item, p);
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
    if (entry) void openEntry(entry);
  }
  const save = target.closest<HTMLElement>("[data-save-identity]");
  if (save) {
    const article = save.closest<HTMLElement>("[data-name]"),
      entry = article
        ? findEntry(article.dataset.name!, article.dataset.identity)
        : detailEntry;
    if (entry)
      void saveIdentity(entry, article ? entry.identity : detailIdentity);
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

async function openEntry(entry: Entry) {
  $("#word-reading").replaceChildren();
  const epoch = ++detailEpoch;
  detailEntry = entry;
  detailHost = $("#name-detail");
  detailHost.innerHTML = '<p role="status">Reading this name…</p>';
  $<HTMLDialogElement>("#name-dialog").showModal();
  try {
    const p = await resolveEntry(entry);
    if (epoch !== detailEpoch) return;
    showReading(entry, p, detailHost);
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
      word,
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
    showReading(entry, p, $("#word-reading"));
    $("#read-status").textContent = "";
  } catch (error) {
    if (epoch === detailEpoch)
      $("#read-status").textContent = (error as Error).message;
  }
};
function readingKey() {
  return tasteKey(detailProfile!.word, detailProfile!.phones);
}
function showReading(entry: Entry, p: Impression, host: HTMLElement) {
  detailEntry = entry;
  detailProfile = p;
  detailHost = host;
  detailVariant = entry.identity?.variant ?? 0;
  detailFontId = entry.identity?.fontId;
  detailIdentity = entry.identity ? structuredClone(entry.identity) : undefined;
  const own = state.interpretations[tasteKey(p.word, p.phones)],
    review = WORD_NOTES[p.word.toLowerCase()];
  detailMix = entry.identity
    ? { ...entry.identity.feelings }
    : own
      ? { ...own.feelings }
      : { ...p.feelings };
  host.innerHTML = `<div class="reading-head"><div><p class="eyebrow">${h(p.source)}</p><h2 id="detail-title">${h(p.word)}</h2><p class="phones">${h(p.phones.join(" · "))}</p><button class="text-button" id="change-reading">Change pronunciation</button></div><div id="detail-votes" class="detail-votes" data-name="${h(entry.name)}"></div></div><div id="detail-domain"></div>
  <div class="reading-columns"><section><p class="eyebrow">THE SOUND SUGGESTS</p><h3>More than one note.</h3>${Math.max(...Object.values(p.feelings)) < 0.65 ? '<p class="muted">No strong sound signal in this reading. Meaning and context may matter more.</p>' : ""}<div class="spectrum">${strongest(
    p.feelings,
    10,
  )
    .map(
      ([f, v]) =>
        `<div><span>${cap(f)}</span><div class="bar" role="meter" aria-label="${cap(f)} sound impression" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v * 100)}"><i style="width:${v * 100}%"></i></div><small>${v > 0.68 ? "stronger" : v > 0.56 ? "present" : v >= 0.44 ? "unclear" : "fainter"}</small></div>`,
    )
    .join(
      "",
    )}</div><p class="tiny">Relative sound cues, not percentages of emotion. Qualities can overlap.</p><details class="evidence"><summary>What in the word suggests this?</summary><ul>${p.cues.map((c) => `<li>${h(c)}</li>`).join("")}</ul><p class="tiny">Activity, weight, edge, flow, brightness and novelty are estimated separately. The adjective mapping is provisional.</p><ul>${p.uncertainty.map((c) => `<li>${h(c)}</li>`).join("")}</ul></details>
  <details class="evidence"><summary>Research dimensions · LEX-ICON</summary><p class="tiny">${h(p.research.note)} Source: Sidhu et al. via LEX-ICON. Positive values lean toward the second word; near-neutral results stay unlabelled.</p>${
    p.research.gaps.length
      ? ""
      : `<table><thead><tr><th>Dimension</th><th>Projection</th></tr></thead><tbody>${p.research.scales
          .filter(
            (s) =>
              !["Masculine-Feminine", "Beautiful-Ugly"].includes(s.dimension),
          )
          .map(
            (s) =>
              `<tr><td>${h(s.left)} ↔ ${h(s.right)}</td><td>${h(s.leans ?? "no clear cue")} (${s.score!.toFixed(2)})</td></tr>`,
          )
          .join("")}</tbody></table>`
  }<p class="tiny">These are sound associations, including for words with opposite meanings. They do not determine whether a name is good, safe, happy, or desirable.</p></details><div class="meaning-note"><p class="eyebrow">MEANING & ASSOCIATIONS</p>${review ? `<p>${h(review.note)}</p><p><strong>The tension:</strong> ${h(review.tension)}</p><small>Blind Claude review · provisional, not a listener study.</small>` : "<p>No independent meaning review for this word yet. A familiar word, brand or personal memory could outweigh its sound.</p>"}</div>
  <details class="interpretation"><summary>Your interpretation ${own ? "· saved" : ""}</summary><p class="muted">Change what you hear. This personal layer steers colors and new names; the original sound reading stays above.</p><div id="interpretation-sliders">${sliders(detailMix, "data-interpretation", true)}</div><label>Your associations<textarea id="association-note" maxlength="2000" rows="3" placeholder="What else does it remind you of?">${h(own?.note ?? "")}</textarea></label><button class="secondary" id="save-interpretation">Save my interpretation</button><button class="quiet" id="reset-interpretation">Use sound reading</button><p id="interpretation-status" role="status"></p></details>
  <button class="primary use-feelings" id="use-feelings">Find names with these feelings ↗</button></section><section class="palette-section"><p class="eyebrow">COLOR & TYPE</p><div id="detail-palette"></div></section></div>`;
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
    showReading({ ...entry, identity: undefined }, p, host);
  };
  $("#use-feelings").onclick = () => {
    $<HTMLDetailsElement>("#composer-wrap").open = true;
    mix = { ...detailMix };
    renderMix();
    $<HTMLDialogElement>("#name-dialog").close();
    showTab("explore");
    $("#mix-controls").scrollIntoView({ block: "center", behavior: "smooth" });
  };
}
function renderVotes() {
  if (!detailProfile || !detailHost?.querySelector("#detail-votes")) return;
  const v = state.feedback[readingKey()]?.vote;
  detailHost.querySelector("#detail-votes")!.innerHTML =
    `<button class="secondary" data-vote="1" aria-pressed="${v === 1}">${v === 1 ? "♥ Name liked" : "♡ Like the name"}</button><button class="quiet" data-vote="-1" aria-pressed="${v === -1}">${v === -1 ? "Passed" : "Not for me"}</button>`;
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
async function saveIdentity(entry: Entry, snapshot?: Identity) {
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
      list.unshift(structuredClone(identity));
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
  const ranked = fontRecommendations(detailMix),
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
      ? `<optgroup label="${search ? "Matching styles" : "Suggested for these feelings"}">${recommended.map(option).join("")}</optgroup>`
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
  if (!preserve || !detailIdentity)
    detailIdentity = identityFor(
      detailProfile,
      detailVariant,
      detailMix,
      detailFontId,
    );
  const p = detailIdentity.palette,
    font = FONT_PAIRS.find((f) => f.id === detailIdentity!.fontId)!,
    checks = paletteChecks(p),
    target = detailHost.querySelector("#detail-palette")!,
    saved = savedIdentities().some((i) => i.id === detailIdentity!.id);
  target.innerHTML = `${paletteCard(detailProfile.word, p, "A POSSIBLE IDENTITY", "", font.id)}<div class="palette-tools"><button class="primary" data-save-identity aria-pressed="${saved}">${saved ? "♥ Saved identity" : "♡ Save identity"}</button><button class="quiet" id="export-identity">Export identity</button></div><div class="identity-controls"><button class="secondary" id="another-palette">Try another palette ↻</button><label>Explore ${FONT_PAIRS.length} free font pairings<input type="search" id="font-search" placeholder="Search serif, mono, playful, Sora…"></label><label>Font pairing<select id="font-pair">${fontOptions(font.id)}</select></label></div><p class="font-tags">${font.tags.map((tag) => `<span>${h(tag)}</span>`).join("")}</p><p class="font-explanation">${h(font.character)}</p><p class="tiny">Display: ${h(font.display === "Funnel" ? "Funnel Display" : font.display)} · Body: ${h(font.body)}. Self-hosted, open-license fonts. Pairings are design judgments.</p><p class="muted">${h(p.note)}</p><div class="color-tokens">${(["canvas", "ink", "accent", "accentText", "onAccent", "support", "onSupport"] as const).map((role) => `<div><i style="background:${p[role]}" aria-hidden="true"></i><span>${role.replace(/([A-Z])/g, " $1").toLowerCase()}<code>${p[role]}</code></span></div>`).join("")}</div><details class="contrast-report"><summary>Readability · ${checks.filter((c) => c.pass).length}/${checks.length} pairs pass</summary><table><caption class="sr-only">Contrast for the roles used in this preview</caption><thead><tr><th>Used pair</th><th>Ratio</th><th>Result</th></tr></thead><tbody>${checks.map((c) => `<tr><td>${c.label}</td><td>${c.ratio.toFixed(2)}:1</td><td>${c.pass ? "Pass" : "Fail"} ≥ ${c.minimum}:1</td></tr>`).join("")}</tbody></table><p class="tiny">Normal text needs 4.5:1; the button border needs 3:1. Other color pairings are not certified. Support blocks are decorative.</p></details>`;
  detailHost.querySelector<HTMLInputElement>("#font-search")!.oninput = (
    event,
  ) => {
    detailHost!.querySelector<HTMLSelectElement>("#font-pair")!.innerHTML =
      fontOptions(font.id, (event.target as HTMLInputElement).value);
  };
  detailHost.querySelector<HTMLButtonElement>("#another-palette")!.onclick =
    () => {
      detailVariant++;
      renderPalette();
    };
  detailHost.querySelector<HTMLSelectElement>("#font-pair")!.onchange = () => {
    detailFontId =
      detailHost!.querySelector<HTMLSelectElement>("#font-pair")!.value;
    renderPalette();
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
      data = /\.(csv|txt)$/i.test(file.name)
        ? {
            ...emptyState(),
            collections: [
              collectionFromText(raw, file.name.replace(/\.[^.]+$/, "")),
            ],
          }
        : JSON.parse(raw);
    if (data.version === 1 && validSaved(data.saved)) {
      const c: Collection = {
        id: crypto.randomUUID(),
        title: "Imported v1 shortlist",
        createdAt: Date.now(),
        items: Object.values(data.saved as Record<string, any>).map((v) => ({
          name: v.name,
          phones: v.reading?.phones,
          source: v.reading?.source,
        })),
        page: 0,
        checked: false,
      };
      const merged = { ...state, collections: [c, ...state.collections] };
      if (!validState(merged))
        throw new Error("The combined library exceeds supported limits.");
      state = merged;
      selectedCollection = c.id;
    } else if (validState(data)) {
      const byId = new Map(state.collections.map((c) => [c.id, c]));
      for (const c of data.collections) {
        const own = byId.get(c.id);
        if (!own) byId.set(c.id, c);
        else if (
          JSON.stringify(own.settings) !== JSON.stringify(c.settings) ||
          own.count !== c.count ||
          own.checked !== c.checked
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
      state = merged;
    } else
      throw new Error(
        "This is not a valid v1 shortlist or v2 backup. Nothing was imported.",
      );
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
  } catch (error) {
    notice((error as Error).message);
  } finally {
    input.value = "";
  }
};
let layoutFrame = 0;
function layoutBoard() {
  if (layoutFrame) return;
  layoutFrame = requestAnimationFrame(() => {
    layoutFrame = 0;
    for (const root of [$("#results"), $("#collection-results")]) {
      if (root.closest<HTMLElement>("[hidden]")) continue;
      const style = getComputedStyle(root),
        row = Number.parseFloat(style.gridAutoRows) || 8,
        gap = Number.parseFloat(style.rowGap) || 16;
      for (const card of root.children) {
        const element = card as HTMLElement,
          span = Math.ceil(
            (element.getBoundingClientRect().height + gap) / (row + gap),
          ),
          value = `span ${span}`;
        if (element.style.gridRowEnd !== value)
          element.style.gridRowEnd = value;
      }
    }
  });
}
const boardResize = new ResizeObserver(layoutBoard);
boardResize.observe($("#results"));
boardResize.observe($("#collection-results"));
document.fonts.addEventListener("loadingdone", layoutBoard);
renderMix();
renderResults();
renderCollections();
updateLibrary();
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
