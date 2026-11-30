# Current library, Saved and full generator settings

The browser library now persists in IndexedDB, avoiding the localStorage quota that previously failed as generation history grew. Current-version localStorage data transfers only after a successful durable write; no older backup formats are converted. Current JSON backups can be exported/imported beyond 10 MB. Failed imports leave the prior library intact, including edits arriving during an import. Existing current saved designs remain unchanged.

Saved is one list of hearted names and their designs. The separate liked/pass UI, stats, dropdown and redundant Saved ranking controls are removed. Explore ranks using saved names. History Open loads the collected board on Explore without generating or adding a history entry. Reverse shares the same page edge as Explore and Saved.

Advanced search exposes all 15 mood weights, length, vowel groups, opening/ending, sharpness/weight/novelty overrides and resets, batch size, seed and starting page. Domain and lookup options remain in their Settings section. Tune and Advanced search edit the same configuration. Presets store and restore the entire configuration.

Combined verification:
- 208/208 unit tests and production build passed.
- Studio, Workbench, Offline, Board, Discover, Detail, Storage and Advanced settings browser suites passed.
- Storage fixture reproduced localStorage quota exhaustion, persisted and reloaded an 11,063,071-byte current backup, and exercised transaction abort, retry rollback, concurrent edits and unavailable storage.
- Saved/Reverse/Advanced controls checked at desktop and 390/320px; no reported page errors, overflow or axe violations.
- Domain responses were fixtures. Personal browser data was not used for tests; no live availability claims or deployment.
