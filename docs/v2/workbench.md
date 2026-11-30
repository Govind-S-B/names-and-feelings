# Settings, reverse lookup and history

The board has an optional starting-name field, current search chips, and Tune. Leave the field blank to generate from the current setup. Enter a name to use its exact spelling fit, or the first nearby spelling when it cannot fit. The field shows the actual spelling used, with correction and Undo. Reverse remains available for comparing alternatives.

Tune holds per-search choices: letters, mood and style, with closed Shape and Fine-tune sound folds. Settings holds browsing preferences, domain checks, advanced blending, reproducibility, presets, history and Docs. Controls are not duplicated between the two. The visual reference is [Pinterest on Banani](https://www.banani.co/references/apps/pinterest): neutral search surfaces, compact chips, a dominant pin visual and focused actions.

## Capability map

| Capability | Location |
| --- | --- |
| Ten mixable feelings with strengths | Tune → Mood |
| Regal, Zen, Nordic, Island, Strange | Tune → Styles, in the Mood area |
| Letter count | Tune, always visible |
| Vowel groups, opening, ending | Tune → Shape |
| Sharpness, weight, novelty; inherit or override | Tune → Fine-tune sound |
| New seed | Tune footer |
| Batch size, auto-load, new configuration on reload | Settings → Browsing |
| .com checking, hide registered, refresh, provider limits/cache | Settings → Domain checks |
| Recipe blending, exact seed, page, JSON, sound inventory | Settings → Advanced search |
| Saved configurations and search replay | Settings → Presets / History |
| Commands and complete configuration schema | Settings → Docs & console |

The five styles are learned generator presets, not additional sound-impression axes. Selecting one clears the feeling target and sound-dial overrides while preserving shape, seed and lookup choices. Selecting a feeling replaces the style. Their visual direction comes from the nearest existing feeling; the original preset remains in the configuration and history. Advanced JSON can still select any of the fifteen generator presets directly. Random starts choose from the ten feelings.

## Search identity and persistence

Every generation request records a new history entry, including repeated searches with the same seed. Configuration searches have no reference word. Name-based searches retain both the entered word and the actual reference spelling. Editing any generation parameter clears the field and detaches that reference for the next search; previous history entries stay intact. Auto-load is a browsing preference and does not detach the reference.

A search records its resolved settings, exact seed (including large integer strings), batch size, starting page, domain flags and lookup limits **before** work starts. Accepted names are persisted as they arrive. Settings changes apply to the next search; Load more continues the active search's recorded configuration. A paused or failed search does not auto-load.

History shows the most recent 100 matching searches from the stored library (up to 500 collections). Open returns the stored board; Run again starts a new collection from the recorded configuration and seed. Subsequent algorithm changes can change a rerun, and registry results can change over time. The stored board remains available. Backups carry the boards, presets, preferences, draft, saved identities, ratings and notes.

Fresh starts choose a new mood mix and seed and reset incompatible shape overrides. They keep batch size and lookup limits, and preserve your domain-check preferences (.com checks and filtering default to on). Title clicks always start a fresh configuration. With fresh reloads disabled, reloading displays the latest stored board. Auto-load is off by default and requires user scrolling near the end; each arrival loads one batch. It does not drain pages while the user is stationary or in a detail dialog.

## Name details and reverse lookup

The left visual and Save/Export actions stay intact. The right side shows the name, compact domain status, sound-character chips and one **Search names like X** action. Exact fit supplies the search configuration; otherwise a nearby-spelling carousel lets you select the reference. Search takes you directly to the board, where Tune can refine it. There is no Settings detour.

A quiet source line with Rerun preserves original-search context. One Details disclosure holds fitted settings, original configuration, sound evidence, interpretation and manual design controls. The inferred preset and domain-check timestamp are no longer competing headline information. No variant arrows or alternative card renderer were added.

Fitting runs locally; domain checks use the network and follow Settings. Checks and registered-name filtering are on by default. Exact fit means a spelling is representable, not that its dictionary pronunciation or original settings were recovered. Changing a parameter clears the reference for the next search. Saved identities retain their original configuration independently of the current board.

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
await bne.searchFrom('Figma') // Search from a fitted spelling, using domain settings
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

`tests/name-search.test.ts` covers exact/fallback branching and fitted configurations with default checks and explicit domain preferences. `npm run test:detail` verifies automatic fitting, carousel and keyboard selection, rapid selection changes, direct search handoffs, offline fitting, mobile layout and axe checks with DNS/RDAP fixtures. Results are in `detail-verification.json`.

`npm run test:board` covers blank and name-based home searches, correction/Undo, clearing the reference after parameter edits, cancelled reverse requests, history replay/import, random starts, overflow chips and responsive Tune with axe checks. Domain responses are fixtures.
