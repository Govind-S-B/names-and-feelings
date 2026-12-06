# Local profiles and current card decisions

One local **user** owns several **profiles**. The profile selector chooses the destination for card decisions; it does not switch users. Authentication and deployment are later work.

## What SQLite stores

| Table | Fields |
| --- | --- |
| `users` | `id`, `name` |
| `profiles` | `id`, `user_id`, `name`, `archived_at` |
| `profile_cards` | `profile_id`, `card_id`, `user_id`, `card_data`, `preference`, `saved` |

`(profile_id, card_id)` is unique. Preference is `liked`, `disliked` or null. Saved is an independent boolean. If preference is null and saved is false, the row is deleted. There is no action history, impression tracking, browsing log or recommendation model.

`card_data` is the existing validated `Identity` JSON: ID/version, name, phones, reading source, feelings, brief, wordmark/layout, palette, font ID, variant and creation time. When available, its existing `origin` holds the originating search configuration, including seed. It recreates the exact stored design using the local font library. Different font/palette variants have different card IDs and independent states. No parallel snapshot or analysis schema was added.

The `user_id` records who set the current card state. For now the server supplies the fixed `local-user`; the client cannot select or impersonate another user. Profiles are ownership-checked. No public sign-in is implemented.

## Storage boundaries

- Browsing, opening details and scrolling never insert card rows.
- Like, Dislike and Save are explicit writes; buttons change only after the server confirms them.
- Only current card snapshots go to SQLite. Search history, full boards, presets and preferences remain in browser storage.
- The single card's existing origin config may travel with it. Search history is not uploaded.
- Any remaining saved cards in the current browser transfer automatically once. The transfer is atomic and repeatable; local copies are removed only after successful server storage. There are no migration controls in the interface.
- Backup/import/export controls are absent from the app. Browser reset leaves SQLite alone.
- History automatically keeps the latest 100 searches, on load and on each new search/save. Trimming history never deletes shortlist cards.
- **Saved → Delete shortlist** archives the shortlist after confirmation. Its row, name, owner and all card data remain in SQLite for future analysis; `archived_at` records when it was removed. Archived shortlists are hidden from the app and reject further card reads/writes through the app API. Deleting the last shortlist is allowed; it is not recreated on restart. “My shortlist” is created only when the local user is first created. Existing databases gain the nullable archive column automatically without changing their cards.

## Surfaces

Board, Swipe mode, Reverse and card details share Like/Dislike/Save state. Board cards use three icon overlays shown on hover or keyboard focus; touch screens show the icons without hover. Swipe and detail views retain buttons. Saved has Saved/Liked/Disliked filters. Profile switching updates those controls and lists without changing the search or Tune configuration.

Swipe mode is next to Tune and in Settings. Vertical scrolling is native browsing. Deliberate horizontal gestures set a preference and advance to the next card. Buttons and Left/Right arrows on a focused swipe card provide alternatives. Saving never implies liking. Repeating a selected preference button clears it; swiping sets the indicated preference.

## Running and checking

`npm run dev -- --port 5188` serves UI and API from the same process. SQLite defaults to `.local/profiles.sqlite`; `BNE_DB_PATH` overrides the path. `npm run build` and `npm run preview -- --port 5188` also support a local built preview. A plain static-file server cannot serve profile actions.

`npm test` covers SQLite transitions, exact snapshots, restart persistence, profile ownership, invalid writes and HTTP boundaries. `npm run test:profiles` runs an isolated browser/server/database regression. Older browser suites should target a disposable server using a temporary `BNE_DB_PATH`; they create dedicated test profiles.

The app uses Node's built-in SQLite, with foreign keys, WAL and transactions. API responses are not cached. The local API rejects non-local hosts and cross-origin requests. Local profile actions require the server; offline reading/design editing still works, and unsuccessful writes leave current state unchanged.
