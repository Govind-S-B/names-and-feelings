# Reverse, Saved and expanded Details

Reverse uses the board's neutral search capsule and inset action, with Settings-style pronunciation disclosure. Saved uses rounded collection controls and quieter backup actions. Expanded Details groups its contents in one inset panel, with Design first, consistent disclosure rows, and separate sound, interpretation and search sections.

Verified in isolated Chrome at 1280, 390 and 320 pixels: Reverse empty/results, Saved empty/populated, Design controls, and every nested detail disclosure open. No horizontal overflow, page errors or axe violations. Screenshots: `screenshots/details-design-desktop.png`, `details-design-mobile.png`, `saved-mobile.png`, `reverse-desktop.png`.

Passed `npm run build`, `test:detail`, `test:studio` and `test:workbench`. Browser suites use fixture domain responses. Design editing, votes, saved identities, original-search provenance, interpretation, import/export and reverse handoff remain exercised. No generation logic changed or live domain availability verified.
