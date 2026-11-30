# Current-version browser storage

The library now persists in IndexedDB, outside localStorage's small text quota. Startup awaits the current library. Valid version-4 data already in localStorage is copied without changing its format; the old source is removed only after the IndexedDB transaction commits. Unsupported data is not converted. Unreadable data is retained while new current-format work can save.

Writes coalesce queued snapshots and resolve after commit. Current-version JSON backup import commits the combined library before changing the visible state. Failed transactions preserve the previous durable record. Import no longer rejects exports merely because they exceed 10 MB. Plain CSV/text and old backup versions are not import formats.

`BASE_URL=http://127.0.0.1:5194/ npm run test:storage` passed in isolated Chrome:

- Reproduced localStorage `QuotaExceededError` while preserving unrelated origin storage.
- Saved names, complete presets and search history persisted and survived reload.
- An 11,063,071-byte current backup exported, imported and survived another reload.
- Failed import transaction preserved previous in-memory and durable data; saving recovered.
- Config and preset edits arriving during an import survived its retry; an aborted retry restored current pre-import work after a provisional commit.
- Failed storage transfer retained the original source and loaded its saved work.
- Invalid older data remained untouched; new current state could save; old backup import was rejected.
- Blocked IndexedDB reported failure while retaining and loading current localStorage data.
- No page errors. No personal browser data or live domain services were used.

205 unit tests and the production build passed.
