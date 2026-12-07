# Local profiles and current card decisions

One local **user** owns several **profiles**. The profile selector chooses the destination for card decisions; it does not switch users. Authentication and deployment are later work.

## What SQLite stores

| Table | Fields |
| --- | --- |
| `users` | `id`, `name` |
| `profiles` | `storage_id`, `id`, `user_id`, `name`, `archived_at`, `next_card` |
| `profile_cards` | `profile_key`, `card_key`, `block_id`, `slot`, `preference`, `saved`, `position` |
| `card_blocks` | `id`, `profile_key`, `data`, `count` |

`profile_key` refers to the shortlist's integer `storage_id`; the public profile ID remains unchanged. Ownership comes from `profiles.user_id`, rather than repeating the same owner in every decision. The server still supplies `local-user` and checks ownership; the client cannot impersonate another user. Authentication remains future work.

`(profile_key, card_key)` is unique. `card_key` is the first 16 bytes of SHA-256 of the original card ID. The complete original ID is preserved in the snapshot and checked on updates: a digest collision rejects the operation instead of merging cards. `profile_cards` uses `WITHOUT ROWID` so the compact primary key is stored once. `position` preserves insertion order even when a freed snapshot slot is reused.

Preference is `liked`, `disliked` or null; saved is independent. Clearing both removes the decision and its snapshot slot. Empty blocks are removed; partially empty blocks reuse their free slots. There is no action history, browsing log or recommendation model. Archiving a shortlist retains all its decisions and snapshots.

Each `card_blocks.data` is a Brotli quality-6 compressed UTF-8 JSON array containing up to **128 complete Identity snapshots**, with nulls for removed slots. `block_id` + `slot` locates the exact snapshot. These are ordinary original JSON values, including ID/version, name, phones, reading source, feelings, brief, wordmark/layout, palette, font ID, variant, creation time and optional `origin` search configuration/seed. No fields are rounded, replaced with library references or regenerated from seeds. Different snapshots of the same ID in different profiles remain independent.

Batches share repeated JSON keys, palettes and configurations through compression. This retains a self-contained storage format without extra component tables. Changing only preference/saved updates the small decision row; an unchanged snapshot does not recompress its block. A new or changed snapshot recompresses at most 128 cards. Each read/transaction decodes a block once, and discards its cache afterward to avoid stale reads across connections. All snapshot and decision mutations commit or roll back together.

### Migration and analysis

SQLite `user_version = 1` identifies the compressed format. The first open of an old database migrates all profiles, including archived profiles, in a single transaction. It preserves full JSON snapshots, owner, state and ordering, then decodes and compares every snapshot before dropping the old tables. Any mismatch rolls back the schema and rows. After commit, a one-time VACUUM reclaims the old JSON/index pages. A future unknown schema version is rejected. Back up a live database with SQLite's backup/VACUUM INTO mechanism (including WAL contents), not by copying only the main file.

For analysis, preferences and ownership remain directly queryable:

```sql
SELECT p.id, p.name, p.user_id, p.archived_at, c.preference, c.saved,
       c.block_id, c.slot
FROM profile_cards c JOIN profiles p ON p.storage_id = c.profile_key;
```

Use `decodeCards(data)` from `server/card-blocks.ts` to read `card_blocks.data`, then select the indicated slot. This works for archived profiles too, without calling the active-profile API. Direct SQL `json_extract(card_data, ...)` is no longer available; decode the block before analyzing name/design fields. No decoder calls the generator or current palette library.

Storage and latency measurements, limitations and the reproducible benchmark are in [sqlite-compression.md](sqlite-compression.md).

## Storage boundaries

- Browsing, opening details and scrolling never insert card rows.
- Like, Dislike and Save are explicit writes; buttons change only after the server confirms them.
- Only current card snapshots go to SQLite. Search history, full boards, presets and preferences remain in browser storage.
- The single card's existing origin config may travel with it. Search history is not uploaded.
- Any remaining saved cards in the current browser transfer automatically once. The transfer is atomic and repeatable; local copies are removed only after successful server storage. There are no migration controls in the interface.
- Backup/import/export controls are absent from the app. Browser reset leaves SQLite alone.
- History automatically keeps the latest 100 searches, on load and on each new search/save. Trimming history never deletes shortlist cards.
- **Saved → Delete shortlist** archives the shortlist after confirmation. Its row, name, owner and all card data remain in SQLite for future analysis; `archived_at` records when it was removed. Archived shortlists are hidden from the app and reject further card reads/writes through the app API. Deleting the last shortlist is allowed; it is not recreated on restart. “My shortlist” is created only when the local user is first created. Existing databases migrate automatically while retaining all archived data.

## Surfaces

Board, Swipe mode, Reverse and card details share Like/Dislike/Save state. Board cards use three icon overlays shown on hover or keyboard focus; touch screens show the icons without hover. Swipe and detail views retain buttons. Saved has Saved/Liked/Disliked filters. Profile switching updates those controls and lists without changing the search or Tune configuration.

Swipe mode is next to Tune and in Settings. Vertical scrolling is native browsing. Deliberate horizontal gestures set a preference and advance to the next card. Buttons and Left/Right arrows on a focused swipe card provide alternatives. Saving never implies liking. Repeating a selected preference button clears it; swiping sets the indicated preference.

## Running and checking

`npm run dev -- --port 5188` serves UI and API from the same process. SQLite defaults to `.local/profiles.sqlite`; `BNE_DB_PATH` overrides the path. `npm run build` and `npm run preview -- --port 5188` also support a local built preview. A plain static-file server cannot serve profile actions.

`npm test` covers SQLite transitions, exact snapshots, restart persistence, profile ownership, invalid writes and HTTP boundaries. `npm run test:profiles` runs an isolated browser/server/database regression. Older browser suites should target a disposable server using a temporary `BNE_DB_PATH`; they create dedicated test profiles.

The app uses Node's built-in SQLite, with foreign keys, WAL and transactions. API responses are not cached. The local API rejects non-local hosts and cross-origin requests. Local profile actions require the server; offline reading/design editing still works, and unsuccessful writes leave current state unchanged.
