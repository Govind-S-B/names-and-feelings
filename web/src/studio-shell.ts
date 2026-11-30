import { settingsShell, docsShell } from "./studio-settings-shell";
import { DIALS, DIAL_LABELS } from "../../core/profile";
import { FEELINGS, DESCRIPTIONS } from "../../core/feelings";
export const studioShell = () => `
<header class="topbar"><a href="./" class="brand">name<span> & </span>feeling</a><nav aria-label="Main navigation"><button data-tab="explore" aria-current="page">Explore</button><button data-tab="read">Reverse</button><button data-tab="collections">Saved <span id="collection-count">0</span></button><button data-tab="settings">Settings</button></nav></header>
<main>
<div id="notice" role="alert" hidden></div>
<section id="explore" class="page">
  <h1 class="sr-only">Explore identities</h1>
  <div class="workspace"><div class="composer">
  <form id="generate-form" class="board-search" role="search"><label for="board-reference" class="sr-only">Optional name to search from</label><input id="board-reference" type="search" placeholder="Start from a name (optional)" maxlength="80" autocomplete="off" aria-describedby="board-search-status"><button class="primary generate-button" type="submit" aria-label="Search names"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg></button></form>
  <div id="configuration-chips" class="configuration-chips" role="group" aria-label="Current search setup"></div>
  <div class="composer-actions"><details id="composer-wrap" class="composer-wrap"><summary class="composer-summary"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 6h14M3 14h14"/><circle cx="7" cy="6" r="2" fill="white"/><circle cx="13" cy="14" r="2" fill="white"/></svg>Tune<span id="mix-summary" class="sr-only"></span></summary><div class="composer-panel">
  <div class="tune-heading"><h2>Tune</h2><p class="tiny">Your setup, with or without a starting name.</p></div><p id="tune-context" class="tiny"></p>
  <details class="tune-fold" id="tune-moods" open><summary>Mood<span id="tune-moods-value"></span></summary><div class="tune-fold-body"><div id="feeling-picker" class="feeling-picker" role="group" aria-label="Feelings">${FEELINGS.map((f) => `<button data-feeling="${f}" aria-pressed="false" title="${DESCRIPTIONS[f]}">${f}</button>`).join("")}</div><div id="mix-controls"></div></div></details>
  <details class="tune-fold" id="tune-sound"><summary>Sound & shape<span id="tune-sound-value"></span></summary><div class="tune-fold-body">
  ${DIALS.map(d=>`<label class="tune-dial"><span>${DIAL_LABELS[d]}</span><output id="tune-${d}-value"></output><input data-tune-dial="${d}" type="range" min="0" max="10" step="0.1" aria-label="${DIAL_LABELS[d]}"></label><label class="checkline tune-auto"><input data-tune-auto="${d}" type="checkbox">Follow mood</label>`).join('')}
  <div class="field-pair"><label>Letters<select id="letters">${[3,4,5,6,7,8,9,10,11,12,13,14].map(n=>`<option ${n===7?"selected":""}>${n}</option>`).join("")}</select></label><label>Vowel groups<select data-tune-shape="syllables"><option value="">Automatic</option>${[1,2,3,4,5].map(n=>`<option>${n}</option>`).join('')}</select></label><label>Opening<select data-tune-shape="opening"><option value="any">Any</option><option value="vowel">Vowel</option><option value="consonant">One consonant</option><option value="cluster">Cluster</option></select></label><label>Ending<select data-tune-shape="ending"><option value="">From mood</option><option value="open">Vowel</option><option value="closed">Consonant</option><option value="either">Either</option></select></label></div></div></details>
  <details class="tune-fold" id="tune-browsing"><summary>Results<span id="tune-browsing-value"></span></summary><div class="tune-fold-body"><label>Batch size<input id="batch" type="number" min="1" max="100" value="24"></label><label class="setting-toggle compact"><span>Available .com only</span><input id="available" type="checkbox" checked></label><label class="setting-toggle compact"><span>Load more on scroll</span><input id="auto-load" type="checkbox" role="switch"></label></div></details>
  <details class="tune-fold" id="tune-repeat"><summary>Repeatability<span id="tune-repeat-value"></span></summary><div class="tune-fold-body"><div class="field-pair"><label>Seed<input id="tune-seed" inputmode="numeric"></label><label>Start page<input id="tune-page" type="number" min="1" max="100000"></label></div></div></details>
  <button data-tab="settings" class="settings-link">All settings <span>Recipes, presets, history & lookup limits ↗</span></button><div class="tune-footer"><p id="tune-error" role="status"></p><button id="tune-search" class="primary">Search this setup ↗</button></div>
  </div></details></div></div><div id="board-search-status" class="board-search-status" role="status" aria-live="polite" hidden></div>
  <div class="discovery"><h2 id="results-title" class="sr-only">Identities</h2><div id="target-preview"></div>
  <div id="results-tools" class="list-tools" hidden><p id="results-count"></p><div><button id="rerank-results" class="quiet">Rank for me</button><button id="original-results" class="quiet" hidden>Original order</button></div></div>
  <div id="results" class="name-grid"></div><p id="search-status" class="status" role="status" aria-live="polite"></p>
  <div class="load-row"><button id="load-more" class="secondary" hidden>Load more</button><button id="pause" class="quiet" hidden>Pause</button><button id="resume" class="secondary" hidden>Resume</button></div>
  </div></div>
</section>
<section id="read" class="page" hidden><div class="page-heading"><h1>Find names like…</h1></div>
<form id="read-form" class="read-form"><label for="read-word" class="sr-only">Word or name</label><input id="read-word" placeholder="Enter a name or word" maxlength="80" required autocomplete="off"><button class="primary" type="submit">Read ↗</button><details><summary>Pronunciation</summary><div class="field-pair"><label>Source<select id="reading-mode"><option value="dictionary">US English dictionary, then spelling</option><option value="reading">My syllable reading</option><option value="phones">ARPABET sounds</option></select></label><label>Pronunciation<input id="reading-value" placeholder="kler-fee, or K L ER F IY" maxlength="200"></label></div></details></form>
<p id="read-status" class="status" role="status"></p><div id="word-reading"></div></section>
<section id="collections" class="page" hidden><div class="page-heading"><h1>Saved & collections</h1></div>
<div class="collection-toolbar"><label>Collection<select id="collection-select"></select></label><button id="rerank-collection" class="secondary">Rank for me</button><button id="original-collection" class="quiet" hidden>Original order</button><button id="export" class="quiet">Export backup</button><label class="file-button quiet">Import<input id="import" type="file" accept="application/json,.json,.csv,.txt"></label></div>
<div class="taste-panel"><p id="taste-summary"></p><button id="reset-taste" class="quiet">Reset taste</button></div><div class="list-tools"><p id="collection-status" role="status"></p><button id="continue-collection" class="secondary" hidden>Continue search</button></div><div id="collection-results" class="name-grid"></div><button id="collection-more" class="secondary" hidden>Load more</button>
</section>
${settingsShell()}${docsShell()}
</main>
<dialog id="name-dialog" aria-labelledby="detail-title"><div class="dialog-top"><span>Identity</span><button class="close" data-close aria-label="Close name details">×</button></div><div id="name-detail"></div></dialog>
`;
