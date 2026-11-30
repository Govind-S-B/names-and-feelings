# Settings, reverse lookup and history

The board keeps its visual focus. Tune contains mood strengths, letter count, batch size (24 by default), and a load-on-scroll switch. Settings holds the remaining controls in nested sections, following the folded controls in the original build and the visual/action hierarchy of [Pinterest on Banani](https://www.banani.co/references/apps/pinterest). The pin and profile-menu references were inspected.

## Capability audit

| Capability | Where it lives |
| --- | --- |
| Ten simultaneous feeling targets | Board chips and Tune strengths |
| All 15 original generator recipes, including Regal, Zen, Nordic, Island and Strange | Settings → Generation → Recipe & repeatability |
| Sharpness (`energy`), weight and novelty, 0–10 | Settings → Sound; each can follow the recipe or be overridden |
| Vowel-group count, vowel/consonant/cluster opening, open/closed ending | Settings → Word shape |
| Actual vowel and consonant inventory | Word shape → Sound inventory; inspectable, fixed |
| Exact seed and starting page | Recipe & repeatability |
| Checks on/off, hide registered, refresh | Domain checks |
| DNS pre-filter, connection/rate/timeout/hedge limits and cache | Domain checks → Lookup tuning |
| Every exposed generator/lookup option as JSON | Configuration JSON; same parser as the console and CLI |
| Reusable combinations | Custom presets |
| Batch size, auto-load and fresh reload behavior | Browsing; batch and auto-load also in Tune |
| Prior configurations and collected names | History, searchable by mood, seed or name |
| Sound reading, spelling fit, nearby spellings | Reverse; additional tools under Sound & pronunciation |
| LEX-ICON dimensions, sound attributes, pronunciation, interpretation | Name detail → Sound & pronunciation / Your interpretation |
| Manual type and palette, tokens, contrast | Name detail → Design details |

Learned name priors, phonetic coefficients and palette/font scoring remain implementation data, not new runtime editing knobs. No old renderer or alternate appearance mode was restored.

## Search identity and persistence

A search records its resolved settings, exact seed (including large integer strings), batch size, starting page, domain flags and lookup limits **before** work starts. Accepted names are persisted as they arrive. Settings changes apply to the next search; Load more continues the active search's recorded configuration. A paused or failed search does not auto-load.

History shows the most recent 100 matching searches from the stored library (up to 500 collections). Open returns the stored board; Run again starts a new collection from the recorded configuration and seed. Subsequent algorithm changes can change a rerun, and registry results can change over time. The stored board remains available. Backups carry the boards, presets, preferences, draft, saved identities, ratings and notes.

Fresh starts choose a new mood mix and seed and reset incompatible shape overrides. They keep batch and lookup preferences. Title clicks always start a fresh configuration. With fresh reloads disabled, reloading displays the latest stored board. Auto-load is off by default and requires user scrolling near the end; each arrival loads one batch. It does not drain pages while the user is stationary or in a detail dialog.

## Name details and reverse lookup

The selected card leads with its visual identity. “From your search” identifies the actual requested mood mix, with the resolved dials and seed one fold deeper. “In this name” reports the name's own sound character. These are different pieces of evidence; a search request is not presented as a measured property of every result.

Saved identities carry their source configuration independently of whichever board is open later. Missing editorial meaning notes no longer produce a blanket “nothing found” message. Existing notes, research, sound uncertainty, pronunciation overrides, interpretation and styling remain available behind disclosures.

Reverse uses the same reading and feeling scale as generation. Find similar names transfers the full sound profile, letter count, opening, ending and supported vowel-group count. Tune before searching opens the inferred configuration in Settings. It is a suggested search, not a claim to recover an original recipe or seed. Exact fit and nearby spelling tools run on the analysis worker so they do not block the interface.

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
await bne.similar('Figma')
await bne.fit('Lumora')
await bne.substitute('Figma', { count: 10 })
await bne.judge('Lumora', { mood: 'calm' })
bne.history()
bne.replay('collection-id')
bne.savePreset('Quiet and open')
bne.backup()
```

`configure` accepts a complete configuration or a partial object with defaults for omitted fields; it does not silently merge with a prior preset. Unknown fields and invalid limits are rejected before state changes. Console save/vote apply to names on the current board. Presets do not start searches until Explore is used. History Open does not rerun lookups.

```sh
node dist/cli.mjs --config configuration.json --no-check-com
node dist/cli.mjs --config configuration.json --seed 99 --count 48 --explain
```

CLI flags override exported JSON. The CLI's cache is separate from browser storage. Browser-safe lookup limits are used in exported configurations; explicit CLI worker/rate flags retain the Node runtime's larger supported limits.

## Verification

`tests/workbench.test.ts` covers configuration validation, deterministic generation, random fresh starts, reverse transfer, history/preset round trips and saved search origins. CLI tests run actual processes using exported JSON and flag overrides. `web/scripts/verify-workbench.mjs` exercises controls, presets, exact replay, reverse-to-search, title/reload randomization, auto-load off/on, saved origins, responsive layout and axe checks in an isolated browser. The established Studio and offline suites cover saving, manual edits, imports, continuation and domain filtering with provider fixtures. These checks do not claim fresh live domain availability.
