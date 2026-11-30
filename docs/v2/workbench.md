# Settings, reverse lookup and history

The board has an optional starting-name field, active configuration chips, and Tune. Leave the field blank to generate from the current setup. Enter a name to use its exact spelling fit, or automatically use the first nearby spelling when it cannot fit. The field shows the spelling used, with a correction notice and Undo. The separate Reverse page remains available for comparing alternatives. Overflow configuration chips fold into +N; each chip opens the relevant Tune section. Tune folds Mood, Sound & shape, Results and Repeatability, with live values visible when closed. Batch size defaults to 24. Settings holds the remaining controls in nested sections, following the folded controls in the original build and the visual/action hierarchy of [Pinterest on Banani](https://www.banani.co/references/apps/pinterest). The pin and profile-menu references were inspected.

## Capability audit

| Capability | Where it lives |
| --- | --- |
| Ten simultaneous feeling targets | Active board chips; Tune → Mood picker and strengths |
| All 15 original generator recipes, including Regal, Zen, Nordic, Island and Strange | Settings → Generation → Recipe & repeatability |
| Sharpness (`energy`), weight and novelty, 0–10 | Tune → Sound & shape; also Settings → Sound |
| Vowel-group count, vowel/consonant/cluster opening, open/closed ending | Tune → Sound & shape; also Settings → Word shape |
| Actual vowel and consonant inventory | Word shape → Sound inventory; inspectable, fixed |
| Exact seed and starting page | Tune → Repeatability; also Settings → Recipe & repeatability |
| Checks on/off, hide registered, refresh | Domain checks |
| DNS pre-filter, connection/rate/timeout/hedge limits and cache | Domain checks → Lookup tuning |
| Every exposed generator/lookup option as JSON | Configuration JSON; same parser as the console and CLI |
| Reusable combinations | Custom presets |
| Batch size, auto-load and fresh reload behavior | Browsing; batch and auto-load also in Tune |
| Prior configurations and collected names | History, searchable by mood, seed or name |
| Sound reading, spelling fit, nearby spellings | Name detail and Reverse; exact fit first, nearby carousel when needed |
| LEX-ICON dimensions, sound attributes, pronunciation, interpretation | Name detail → About this name → Sound & pronunciation / Your interpretation |
| Manual type and palette, tokens, contrast | Name detail → Design details |

Learned name priors, phonetic coefficients and palette/font scoring remain implementation data, not new runtime editing knobs. No old renderer or alternate appearance mode was restored.

## Search identity and persistence

Every generation request records a new history entry, including repeated searches with the same seed. Configuration searches have no reference word. Name-based searches retain both the entered word and the actual reference spelling. Editing any generation parameter clears the field and detaches that reference for the next search; previous history entries stay intact. Auto-load is a browsing preference and does not detach the reference.

A search records its resolved settings, exact seed (including large integer strings), batch size, starting page, domain flags and lookup limits **before** work starts. Accepted names are persisted as they arrive. Settings changes apply to the next search; Load more continues the active search's recorded configuration. A paused or failed search does not auto-load.

History shows the most recent 100 matching searches from the stored library (up to 500 collections). Open returns the stored board; Run again starts a new collection from the recorded configuration and seed. Subsequent algorithm changes can change a rerun, and registry results can change over time. The stored board remains available. Backups carry the boards, presets, preferences, draft, saved identities, ratings and notes.

Fresh starts choose a new mood mix and seed and reset incompatible shape overrides. They keep batch size and lookup limits, and turn .com checks and registered-name filtering on. Title clicks always start a fresh configuration. With fresh reloads disabled, reloading displays the latest stored board. Auto-load is off by default and requires user scrolling near the end; each arrival loads one batch. It does not drain pages while the user is stationary or in a detail dialog.

## Name details and reverse lookup

The left visual and its Save action stay intact. The right side shows the name, domain status and three sound-character chips, then leads directly to **Search names**. An exact spelling fit supplies the recipe, dials and shape. If the spelling is outside the generator grammar, nearby spellings appear in a horizontal carousel with arrow buttons and keyboard navigation. Selecting a spelling fits it and changes the search handoff; it does not start a search until clicked.

Search names starts a new seeded batch with .com checks and registered-name filtering on, even if the previous board was unchecked. Tune first carries the same fitted configuration to Settings. The original name's visual stays on the left while choosing nearby spellings. Fitting runs locally in the analysis worker; only domain checks use the network. Exact fit means the spelling is representable, not that a dictionary pronunciation or the original settings were recovered.

Fitted settings, original search, name evidence and design controls are folded below the action. Saved identities retain their original configuration independently of the active board. Sound research, pronunciation overrides, personal interpretation and palette/type editing remain available. Personal interpretation changes the visual; it does not alter the exact spelling fit. No additional appearance mode or old detail layout is retained.

## Console and terminal

The in-app **Docs & console** page lists commands and every JSON field. Examples:

```js
bne.configure({
  settings: { feelingTarget: { calm: .8, playful: .4 }, length: 7, seed: 42, opening: 'vowel' },
  count: 24,
  checked: false
})
bne.explore()
bne.status()
bne.next()
await bne.read('Figma')
await bne.reverse('Figma') // Exact fit or nearby spellings
await bne.searchFrom('Figma') // Start a checked search from a fitted spelling
await bne.quickSearch('Claude') // Home flow: exact fit or first nearby spelling
await bne.similar('Figma') // Optional sound-profile search
await bne.fit('Lumora')
await bne.substitute('Figma', { count: 10 })
await bne.judge('Lumora', { mood: 'calm' })
bne.history()
bne.replay('collection-id')
bne.savePreset('Quiet and open')
bne.backup()
```

`configure` accepts a complete configuration or a partial object with defaults for omitted fields; it does not silently merge with a prior preset. Unknown fields and invalid limits are rejected before state changes. QuickSearch reports fitting errors inline and returns a collection ID on success, or undefined on error or cancellation. Console save/vote apply to names on the current board. Presets do not start searches until Explore is used. History Open does not rerun lookups.

```sh
node dist/cli.mjs --config configuration.json --no-check-com
node dist/cli.mjs --config configuration.json --seed 99 --count 48 --explain
```

CLI flags override exported JSON. The CLI's cache is separate from browser storage. Browser-safe lookup limits are used in exported configurations; explicit CLI worker/rate flags retain the Node runtime's larger supported limits.

## Verification

`tests/workbench.test.ts` covers configuration validation, deterministic generation, random fresh starts, reverse transfer, history/preset round trips and saved search origins. CLI tests run actual processes using exported JSON and flag overrides. `web/scripts/verify-workbench.mjs` exercises controls, presets, exact replay, reverse-to-search, title/reload randomization, auto-load off/on, saved origins, responsive layout and axe checks in an isolated browser. The established Studio and offline suites cover saving, manual edits, imports, continuation and domain filtering with provider fixtures. These checks do not claim fresh live domain availability.

`tests/name-search.test.ts` covers exact/fallback branching and fitted configurations with .com checks enabled. `npm run test:detail` verifies automatic fitting, carousel and keyboard selection, rapid selection changes, Tune/search handoffs, offline fitting, mobile layout and axe checks with DNS/RDAP fixtures. Results are in `detail-verification.json`.

`npm run test:board` covers blank and name-based home searches, correction/Undo, clearing the reference after parameter edits, cancelled reverse requests, history replay/import, random starts, overflow chips and responsive Tune with axe checks. Domain responses are fixtures.
