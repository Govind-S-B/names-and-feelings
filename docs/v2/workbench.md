# Settings, reverse lookup and history

The board has an optional starting-name field, current search chips, and Tune. Leave the field blank to generate from the current setup. Enter a name to use its exact spelling fit, or the first nearby spelling when it cannot fit. The field shows the actual spelling used, with correction and Undo. Reverse remains available for comparing alternatives.

Tune holds per-search choices: letters and a unified mood mix, with closed Shape and Fine-tune sound folds. Settings holds browsing preferences, domain checks, reproducibility, presets, history and Docs. Controls are not duplicated between the two. The visual reference is [Pinterest on Banani](https://www.banani.co/references/apps/pinterest): neutral search surfaces, compact chips, a dominant pin visual and focused actions.

## Capability map

| Capability | Location |
| --- | --- |
| All fifteen tuned presets with relative weights | Tune → Mood |
| Letter count | Tune, always visible |
| Vowel groups, opening, ending | Tune → Shape |
| Sharpness, weight, novelty; inherit or override | Tune → Fine-tune sound |
| New seed | Tune footer |
| Batch size, auto-load, new configuration on reload | Settings → Browsing |
| .com checking, hide registered, refresh, provider limits/cache | Settings → Domain checks |
| Exact seed, page, JSON, sound inventory | Settings → Advanced search |
| Saved configurations and search replay | Settings → Presets / History |
| Commands and complete configuration schema | Settings → Docs & console |

All fifteen moods are the same kind of tuned generator preset. Tune selects any subset with weights from 0 to 1; positive weights are normalized by their total. A zero weight is inactive and releasing its slider removes it; the last positive mood cannot be removed. Thus 0.8 Regal + 0.4 Zen means two-thirds Regal and one-third Zen. A lone Regal is exactly the original Regal generator, regardless of its positive weight. Every selected mood contributes, including the third and later members. Random starts choose from all fifteen.

`settings.moodMix` drives weighted profile dials, character dimensions, tag/ending/accent maps, focus and signature penalties. Teacher log-scores are weighted across every selected mood with learned teacher coverage; absent teacher evidence contributes zero, rather than inflating the other moods. The shared token, spelling and quality priors remain active. Explicit dials and shape rules still override the recipe. All current presets have `either` endings; if future preset endings differ, a mix permits either unless explicitly constrained. Canonical mood ordering makes JSON key order irrelevant to seeded generation.

The ten sound-impression labels are a separate analysis vocabulary. They are not fifteen claimed psychological dimensions. Palette/font climate projects mood weights into these existing editorial directions; it never substitutes a different generator preset. Per-name sound, spelling and lexicon evidence still distinguish cards within that climate.

Legacy `mood`, `blend` and `feelingTarget` configurations remain readable and use their original generation semantics for history, JSON and presets. Existing boards and seeds are retained. A saved target is identified in Tune; changing a mood or weight replaces it with `moodMix`. Sound-profile similarity can still use `feelingTarget` as an evidence target. A `moodMix` cannot be combined with `blend` or `feelingTarget`. There is no second mixing control in Settings. Engine version 3 separates cached searches for the new algorithm; existing single and legacy recipes keep their sequences.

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
  settings: { moodMix: { regal: .8, zen: .4, playful: .2 }, length: 7, seed: 42, opening: 'vowel' },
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

CLI flags override exported JSON. An explicit `--mood` replaces the mix and legacy blend/target; an explicit `--blend` replaces the mix/target with a legacy two-preset recipe. The CLI's cache is separate from browser storage. Browser-safe lookup limits are used in exported configurations; explicit CLI worker/rate flags retain the Node runtime's larger supported limits.

## Verification

`tests/mood-mix.test.ts` covers all fifteen exact singleton sequences, multiway contributions, normalization, key-order independence, deterministic paging, validation and complete persistence. `tests/workbench.test.ts` covers configuration validation, deterministic generation, random fresh starts, reverse transfer, history/preset round trips and saved search origins. CLI tests run actual processes using exported JSON and flag overrides. `web/scripts/verify-workbench.mjs` exercises controls, presets, exact replay, reverse-to-search, title/reload randomization, auto-load off/on, saved origins, responsive layout and axe checks in an isolated browser. The established Studio and offline suites cover saving, manual edits, imports, continuation and domain filtering with provider fixtures. These checks do not claim fresh live domain availability.

`tests/name-search.test.ts` covers exact/fallback branching and fitted configurations with default checks and explicit domain preferences. `npm run test:detail` verifies automatic fitting, carousel and keyboard selection, rapid selection changes, direct search handoffs, offline fitting, mobile layout and axe checks with DNS/RDAP fixtures. Results are in `detail-verification.json`.

`npm run test:board` covers blank and name-based home searches, correction/Undo, clearing the reference after parameter edits, cancelled reverse requests, history replay/import, random starts, overflow chips and responsive Tune with axe checks. Domain responses are fixtures.
