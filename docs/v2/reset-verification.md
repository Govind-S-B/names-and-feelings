# Full app-data reset

Settings → Data exposes Export backup and Reset all app data. Reset asks for explicit confirmation and removes this app’s library, lookup DB, app-prefixed local/session keys, offline shell/dictionary caches and matching service-worker registration. Other same-origin app data is left alone. A small reset-generation marker remains so already-open stale tabs cannot restore deleted snapshots. After reset, the landing page stays empty for that first load.

The storage schema is v4: no feedback or interpretation fields, no previous-version migration. Current-version backups transfer and save normally. Unreadable prior data remains in its existing source/recovery record until explicit reset.

Verification in isolated Chrome with fixture data (`BASE_URL=http://127.0.0.1:5194/ npm run test:reset`):

- Cancellation preserves the library.
- Confirmed reset clears app keys, lookup database and shell/dictionary caches while preserving unrelated localStorage, IndexedDB and CacheStorage.
- Existing tabs freeze; a stale write rejects and cannot resurrect data after reset.
- New v4 presets save and survive reload after reset.
- Invalid earlier-schema data still allows reaching Reset.
- A blocked database deletion reports close-other-tabs/retry and succeeds after release.
- No page errors.

Current-state unit tests pass (2/2), including rejection of v3 and removed personalization fields. Integrated type checking, production build and all 205 unit tests pass. The detail redesign removes interpretation controls and their runtime accesses.
