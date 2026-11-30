# Fresh seed on the first Discover click

The main Discover form previously compared the draft object with the last submitted draft. Reloading, replaying history or applying any configuration reset that identity comparison, so the next click reused the saved seed and reproduced its names.

The form now chooses a fresh seed on every submission. New reference words retain their existing fresh-seed fitting path. Mood weights, other controls and reference provenance stay intact. The repeat marker and its first-click exception are deleted.

Explicit configuration launches (Tune, Settings and detail configuration) and history replay retain their exact seeds. The generator, persisted schema and backup format are unchanged.

The browser regression checks first-click freshness after reloading a saved board, applying a configuration and replaying history, including changed names after reload/replay. It also exercises Enter, repeated blank/reference discoveries, corrected spelling provenance, deterministic history replay, rapid request supersession and cancellation while domain checks are pending.

Verification uses an isolated Chrome profile and fixture domain responses; it does not modify personal browser storage or contact live registries.

Passed: `npm run build` (including TypeScript), and `BASE_URL=http://127.0.0.1:5194/ npm run test:discover`, including 1280/768/390/320 layout and accessibility checks. No page errors or axe violations.
