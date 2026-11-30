import { settingsShell, docsShell } from "./studio-settings-shell";
import { DIALS, DIAL_LABELS, FEEL, MOOD_NAMES } from "../../core/profile";
export const studioShell = () => `
<header class="topbar"><a href="./" class="brand">names<span> and </span>feelings</a><nav aria-label="Main navigation"><button data-tab="explore" aria-current="page">Explore</button><button data-tab="read">Reverse</button><button data-tab="collections">Saved <span id="collection-count">0</span></button><button data-tab="settings">Settings</button></nav></header>
<main>
<div id="notice" role="alert" hidden></div>
<section id="explore" class="page">
  <h1 class="sr-only">Explore names</h1>
  <div class="workspace"><div class="composer">
  <form id="generate-form" class="board-search" role="search"><label for="board-reference" class="sr-only">Optional reference name</label><input id="board-reference" type="search" placeholder="Reference (optional)" maxlength="80" autocomplete="off" aria-describedby="board-search-help board-search-status"><button class="primary generate-button" type="submit"><span>Discover</span><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h2c4 0 6 10 10 10h2m-3-3 3 3-3 3M3 15h2c1.5 0 2.8-1.4 4-3.2M11 8.2C12.2 6.4 13.5 5 15 5h2m-3-3 3 3-3 3"/></svg></button><span id="board-search-help" class="sr-only">Leave the reference empty to discover names with your current setup.</span></form>
  <div id="configuration-chips" class="configuration-chips" role="group" aria-label="Current search setup"></div>
  <div class="composer-actions"><details id="composer-wrap" class="composer-wrap"><summary class="composer-summary"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 6h14M3 14h14"/><circle cx="7" cy="6" r="2" fill="white"/><circle cx="13" cy="14" r="2" fill="white"/></svg>Tune<span id="mix-summary" class="sr-only"></span></summary><div class="composer-panel">
  <div class="tune-heading"><h2>Tune</h2><div class="tune-length"><label for="letters">Letters</label><div class="length-stepper"><button id="letters-less" type="button" aria-label="Fewer letters">−</button><input id="letters" type="number" min="3" max="14" step="1" value="7"><button id="letters-more" type="button" aria-label="More letters">+</button></div></div></div>
  <details class="tune-fold" id="tune-moods" open><summary>Mood<span id="tune-moods-value"></span></summary><div class="tune-fold-body"><div id="mood-picker" class="feeling-picker" role="group" aria-label="Mix moods">${MOOD_NAMES.map(m=>`<button data-mood="${m}" aria-pressed="false" title="${FEEL[m]}">${m}</button>`).join('')}</div><div id="mix-controls"></div></div></details>
  <details class="tune-fold" id="tune-shape"><summary>Shape<span id="tune-shape-value"></span></summary><div class="tune-fold-body field-pair"><label>Vowel groups<select data-tune-shape="syllables"><option value="">Automatic</option>${[1,2,3,4,5].map(n=>`<option>${n}</option>`).join('')}</select></label><label>Opening<select data-tune-shape="opening"><option value="any">Any</option><option value="vowel">Vowel</option><option value="consonant">One consonant</option><option value="cluster">Cluster</option></select></label><label>Ending<select data-tune-shape="ending"><option value="">From mood</option><option value="open">Vowel</option><option value="closed">Consonant</option><option value="either">Either</option></select></label></div></details>
  <details class="tune-fold" id="tune-sound"><summary>Fine-tune sound<span id="tune-sound-value"></span></summary><div class="tune-fold-body">${DIALS.map((d,i)=>`<div class="tune-dial"><label for="tune-${d}">${DIAL_LABELS[d]}</label><div class="tune-dial-value"><output id="tune-${d}-value"></output><button data-tune-reset="${d}" type="button" class="quiet" aria-label="Reset ${DIAL_LABELS[d].toLowerCase()}" title="Reset ${DIAL_LABELS[d].toLowerCase()}" hidden>↺</button></div><input id="tune-${d}" data-tune-dial="${d}" type="range" min="0" max="10" step="0.1"></div><div class="dial-ends"><small>${['Soft','Light','Familiar'][i]}</small><small>${['Sharp','Heavy','Unusual'][i]}</small></div>`).join('')}</div></details>
  <div class="tune-footer"><p id="tune-error" role="status"></p><button id="tune-search" class="primary">Search this setup ↗</button></div>
  </div></details></div></div><div id="board-search-status" class="board-search-status" role="status" aria-live="polite" hidden></div>
  <div class="discovery"><h2 id="results-title" class="sr-only">Names</h2><div id="target-preview"></div>
  <div id="results-tools" class="list-tools" hidden><p id="results-count"></p><div><button id="rerank-results" class="quiet">Rank for me</button><button id="original-results" class="quiet" hidden>Original order</button></div></div>
  <div id="results" class="name-grid"></div><p id="search-status" class="status" role="status" aria-live="polite"></p>
  <div class="load-row"><button id="load-more" class="secondary" hidden>Load more</button><button id="pause" class="quiet" hidden>Pause</button><button id="resume" class="secondary" hidden>Resume</button></div>
  </div></div>
</section>
<section id="read" class="page reverse-page" hidden><div class="page-heading"><h1>Find names like…</h1></div>
<form id="read-form" class="read-form"><label for="read-word" class="sr-only">Word or name</label><div class="reverse-search"><input id="read-word" placeholder="Enter a name or word" maxlength="80" required autocomplete="off"><button class="primary" type="submit">Read ↗</button></div><details class="settings-fold"><summary>Pronunciation</summary><div class="field-pair fold-content"><label>Source<select id="reading-mode"><option value="dictionary">US English dictionary, then spelling</option><option value="reading">My syllable reading</option><option value="phones">ARPABET sounds</option></select></label><label>Pronunciation<input id="reading-value" placeholder="kler-fee, or K L ER F IY" maxlength="200"></label></div></details></form>
<p id="read-status" class="status" role="status"></p><div id="word-reading"></div></section>
<section id="collections" class="page" hidden><div class="page-heading"><h1>Saved</h1><div class="library-backup"><button id="export" class="quiet">Export backup</button><label class="file-button quiet">Import<input id="import" type="file" accept="application/json,.json"></label></div></div>

<div class="list-tools"><p id="collection-status" role="status"></p></div><div id="collection-results" class="name-grid"></div><button id="collection-more" class="secondary" hidden>Load more</button>
</section>
${settingsShell()}${docsShell()}
</main>
<dialog id="name-dialog" aria-labelledby="detail-title"><div class="dialog-top"><span>Name</span><button class="close" data-close aria-label="Close name details">×</button></div><div id="name-detail"></div></dialog>
`;
