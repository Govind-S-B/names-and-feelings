import { FEELINGS, DESCRIPTIONS } from "../../core/feelings";
export const studioShell = () => `
<header class="topbar"><a href="./" class="brand">name<span> & </span>feeling</a><nav aria-label="Main navigation"><button data-tab="explore" aria-current="page">Explore</button><button data-tab="read">Read a word</button><button data-tab="collections">Saved <span id="collection-count">0</span></button></nav></header>
<main>
<div id="notice" role="alert" hidden></div>
<p id="variant-status" class="sr-only" role="status" aria-live="polite"></p>
<section id="explore" class="page">
  <h1 class="sr-only">Explore identities</h1>
  <div class="workspace"><div class="composer">
  <div id="feeling-picker" class="feeling-picker" role="group" aria-label="Feelings">${FEELINGS.map((f) => `<button data-feeling="${f}" aria-pressed="false" title="${DESCRIPTIONS[f]}">${f}</button>`).join("")}</div>
  <div class="composer-actions"><details id="composer-wrap" class="composer-wrap"><summary class="composer-summary"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 6h14M3 14h14"/><circle cx="7" cy="6" r="2" fill="white"/><circle cx="13" cy="14" r="2" fill="white"/></svg>Tune<span id="mix-summary" class="sr-only"></span></summary><div class="composer-panel">
  <div id="mix-controls"></div>
  <div class="field-pair"><label>Letters<select id="letters">${[4,5,6,7,8,9,10,11,12,13,14].map(n=>`<option ${n===7?"selected":""}>${n}</option>`).join("")}</select></label><label>Batch<select id="batch"><option>24</option><option>48</option><option>96</option></select></label></div>
  </div></details><form id="generate-form"><label class="checkline"><input id="available" type="checkbox" checked><span>Available .com</span></label><button class="primary generate-button" type="submit">Explore ↗</button></form></div></div>
  <div class="discovery"><h2 id="results-title" class="sr-only">Identities</h2><div id="target-preview"></div>
  <div id="results-tools" class="list-tools" hidden><p id="results-count"></p><div><button id="rerank-results" class="quiet">Rank for me</button><button id="original-results" class="quiet" hidden>Original order</button></div></div>
  <div id="results" class="name-grid"></div><p id="search-status" class="status" role="status" aria-live="polite"></p>
  <div class="load-row"><button id="load-more" class="secondary" hidden>Load more</button><button id="pause" class="quiet" hidden>Pause</button><button id="resume" class="secondary" hidden>Resume</button></div>
  </div></div>
</section>
<section id="read" class="page" hidden><div class="page-heading"><h1>Read a word</h1></div>
<form id="read-form" class="read-form"><label for="read-word" class="sr-only">Word or name</label><input id="read-word" placeholder="Enter a name or word" maxlength="80" required autocomplete="off"><button class="primary" type="submit">Read ↗</button><details><summary>Pronunciation</summary><div class="field-pair"><label>Source<select id="reading-mode"><option value="dictionary">US English dictionary, then spelling</option><option value="reading">My syllable reading</option><option value="phones">ARPABET sounds</option></select></label><label>Pronunciation<input id="reading-value" placeholder="kler-fee, or K L ER F IY" maxlength="200"></label></div></details></form>
<p id="read-status" class="status" role="status"></p><div id="word-reading"></div></section>
<section id="collections" class="page" hidden><div class="page-heading"><h1>Saved & collections</h1></div>
<div class="collection-toolbar"><label>Collection<select id="collection-select"></select></label><button id="rerank-collection" class="secondary">Rank for me</button><button id="original-collection" class="quiet" hidden>Original order</button><button id="export" class="quiet">Export backup</button><label class="file-button quiet">Import<input id="import" type="file" accept="application/json,.json,.csv,.txt"></label></div>
<div class="taste-panel"><p id="taste-summary"></p><button id="reset-taste" class="quiet">Reset taste</button></div><div class="list-tools"><p id="collection-status" role="status"></p><button id="continue-collection" class="secondary" hidden>Continue search</button></div><div id="collection-results" class="name-grid"></div><button id="collection-more" class="secondary" hidden>Load more</button>
</section>
<footer><button id="about-button" class="text-button">How it works</button></footer>
</main>
<dialog id="name-dialog" aria-labelledby="detail-title"><div class="dialog-top"><span>Identity</span><button class="close" data-close aria-label="Close name details">×</button></div><div id="name-detail"></div></dialog>
<dialog id="about-dialog" aria-labelledby="about-title"><div class="dialog-top"><h2 id="about-title">How it works</h2><button class="close" data-close aria-label="Close explanation">×</button></div><p>Sound readings estimate overlapping qualities from English phonetic cues. Meaning, pronunciation and cultural context can change the reading. These are starting points, not measured emotion probabilities.</p><p>Each word’s pronunciation, letter structure and recognizable associations guide its own palette and font pairing. The color references come from Coolors; their feeling tags and role assignments are our design judgments. Contrast is checked separately on the actual text/background pairs.</p><p>Hearts save the exact identity. Likes and passes teach a local similarity ranking, weighted toward the name. Unrated names stay neutral. Word readings, fonts, palettes and taste ranking run locally. No model calls or analytics. Availability checks use DNS and registry services.</p><p>A .com marked “possibly available” had no registry record when checked. Confirm availability with your registrar.</p><p><a href="https://coolors.co/palettes/trending" target="_blank" rel="noopener">Palette references</a> · <a href="https://discovery.ucl.ac.uk/id/eprint/10147434/" target="_blank" rel="noopener">Sound research</a> · <a href="https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html" target="_blank" rel="noopener">Contrast standard</a></p></dialog>`;
