# Design-first details and current app data

Implemented on `feat/design-first`, based on `fe0375c`. No deployment or push.

- Palette choices, four labelled color values and typography controls remain visible beside the name. Details scrolls to the full-width lower section; configuration, sound analysis and design notes have separate groups.
- Removed personal ranking and its engine, interpretation editing/state/visual adjustments, numeric ten-feeling chart, readability UI and domain evidence fold. Contrast validation and exported checks remain.
- Reverse submits a fresh .com lookup even when generation checks are off; offline reads remain usable. Batch caches are retained; Clear lookup cache now also removes sessions and matches.
- Current library schema is v4. Reset clears app data after confirmation, blocks stale-tab writes and preserves unrelated origin data. Current backups persist and restore without backward conversion.

Verification used isolated Chrome profiles and fixture DNS/RDAP responses, never personal browser storage or live registries:

- All 205 unit tests pass; TypeScript, web, CLI and service-worker production build pass.
- `test:design`: palette uniqueness and independent font/palette selection, save/export, contrast export, Details scroll/focus, separated content, automatic fresh Reverse .com checks, offline behavior, full lookup cache clearing; 1280/390/320 widths, no overflow, page errors or axe violations.
- `test:detail`: exact and nearby fits, keyboard selection, racing reads, launch handoff and offline behavior; no overflow, page errors or axe violations.
- `test:discover`: blank/reference repeats, explicit seed and history replay, Enter submission, cancellation/supersession, current backups and 1280/768/390/320 layouts/accessibility pass.
- Paired UI regression passes for Settings validation, preset use/undo, history menus, desktop hover/keyboard actions, touch actions, Reverse and detail views at 1280/390/320 with no page errors or axe violations.
- Studio, Workbench and Offline workflows pass against the integrated preview; reports retained alongside this document.
- Reset and Storage regressions pass, including an 11 MB backup, failed-write recovery, current-schema persistence, blocked deletion/retry, unrelated-data preservation and stale-tab protection.

Claude reviewed the final screenshots and source through Paseo Advisor and found no blocking visual issues. Evidence: `design-first-verification.json` and `screenshots/design-first-*.png`. The sound chips remain descriptive top-three labels, including for near-neutral names; no new strength threshold was introduced.

The meaning of each score and control is documented in [control-hierarchy.md](control-hierarchy.md). Fixed influence percentages are not claimed.
