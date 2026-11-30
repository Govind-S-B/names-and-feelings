# Paired UI QA

Hands-on QA with a Claude Opus advisor, starting from e81062b. Reviewed Settings, Tune, Explore, Reverse, Saved and expanded details against the existing restrained Pinterest reference. Claude reviewed the before and after screenshots; implementation stayed in the isolated worktree.

## Changes

- History titles open boards; secondary actions use a native popover. Menus stay within mobile bounds, identify the active row, dismiss on Escape/outside click or actual scrolling, and do not resize rows.
- Preset names apply their setup. The current setup gets a checkmark; deletion offers Undo. Config matching ignores JSON key order.
- Unsaved hearts and preset removal reveal on desktop hover or keyboard focus. Saved hearts and touch controls remain visible.
- Removed repetitive helper prose, duplicate action buttons and unchecked badges. Kept consequential reload and cache explanations. Cache tools live in a disclosure.
- Advanced weights use Tune’s 0–100 scale. Domain options disable when checks are off. Invalid input remains visible with an adjacent accessible error; Search and Save preset cannot silently use the previous valid value.
- Dictionary mode hides the unused pronunciation field. Explicit syllable and ARPABET modes retain their own labelled input.
- Detail fitting reserves the search button space. Fitted settings and Original search have distinct labels; removed repeated domain state and the generic Name label.

## Verification

- `npm test`: 208 passing.
- `npm run build`: passing.
- `BASE_URL=http://127.0.0.1:5194/ npm run test:ui`: passing, including menu load/replay, preset Undo, input guards, pronunciation, hover/focus and an actual touch browser context.
- Advanced Settings, Discover and detail browser suites: passing. Complete preset roundtrip, deterministic replay, superseding searches and reverse fit/nearby flows retained.
- 320, 390 and 1280 px layouts inspected; no overflow, page errors or axe violations in tested views. Discover also covers 768 px.

Reports: `paired-qa-verification.json`, `advanced-settings-verification.json`, `detail-verification.json`. Screenshots: `screenshots/paired-qa-*.png` plus refreshed Advanced/detail evidence. Browser checks used isolated profiles and fixture domain responses; no live registry claims or deployment.
