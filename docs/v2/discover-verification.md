# Discover and product naming

**2026-11-30 correction:** the main Discover button now always chooses a fresh seed, including its first click after reload, configuration edits or history replay. The draft-identity repeat marker was removed. Explicit configuration launches and history replay still preserve their seeds. See [discover-seed-verification.md](discover-seed-verification.md) for the current regression coverage. The original implementation record below describes the superseded first-click policy.

Verified on 2026-11-29 against the isolated `feat/generate-branding` branch based on `feb04e9`.

The input capsule has a visible Discover button and decorative shuffle glyph. The reference is optional. An unchanged setup gets a new seed on repeated Discover clicks, including reference searches; moods, other settings and original/corrected reference provenance remain intact. The first Discover after a configuration edit or history replay uses that configuration's seed. Enter follows the same form handler. A newly entered reference retains the existing reverse-fit behavior, including its fresh seed. Tune's explicit search and history replay retain their exact configuration behavior.

The repeat marker holds the draft object from the last successful Discover. Current configuration and mood handlers replace that object; render-only calls do not mutate it. Existing reference request version checks reject superseded asynchronous results. No mood controls or engine code changed in this branch.

Branding now says **names and feelings** in the lowercase wordmark, document title, application metadata, README, npm package metadata, CLI help, font bundle label and cross-tab messages. Backup downloads use `names-and-feelings-backup.json`. There was no app manifest, so none was introduced.

Internal storage keys, schema versions, the `bne` CLI/browser alias, repository directories, deployment/external URLs and historical provenance remain intact. The unreferenced legacy `social-preview.png` still depicts the historical v1 UI and was intentionally preserved. Existing backups remain compatible; this rename does not migrate or clear data.

Verification:

- `npm test`: 198 passed.
- `npm run build`: passed, including TypeScript and production web/CLI output.
- `BASE_URL=http://127.0.0.1:5197/ npm run test:discover`: passed blank/reference clicks and Enter, fresh seeds and changed names on repetition, explicit same-seed edits, deterministic replay, first Discover after replay, rapid reference submissions, cancellation by configuration edits, corrected-reference provenance, branding and backup filename.
- `BASE_URL=http://127.0.0.1:5197/ npm run test:board`: existing board regression suite passed, including correction, reference clearing, history, responsive Tune and accessibility.
- Chrome at 1280, 768, 390 and 320 pixels: no page overflow, button inside capsule, rounded keyboard rings, no input outline artifact, and no axe violations. Desktop and mobile screenshots were visually inspected. `test:discover` writes screenshots to `/tmp/names-and-feelings-discover`, configurable with `SCREENSHOT_DIR`.

Browser tests use a fresh isolated context and deterministic DNS/RDAP fixtures. No real domain availability claim or live-registry verification was needed for this UI change.
