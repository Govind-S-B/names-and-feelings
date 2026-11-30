# Detail layout and Discover consistency

Based on `909bb63`. The LEX-ICON breakdown stays in the existing Research & limits fold; no new research section and no changes to its calculations or coverage rules.

Lower detail groups now form one full-width vertical stack. Opening configuration, sound or research folds cannot create a blank neighboring column. The left visual and visible palette/type controls retain their layout.

The main Discover action and the button inside Fitted settings share the same callback, resolved configuration, reference and seed. Switching a nearby spelling updates both together. Original configuration retains its own explicitly labelled Discover action for replaying that source setup.

Discover replaces Search/Generate/Explore action copy across navigation, Tune, Settings, details and history. Internal API and worker identifiers are unchanged. Reverse's Read action still reads a pronunciation before offering Discover.

Validation:

- Production build and TypeScript check pass.
- Detail browser regression passes: exact and nearby configurations, shared callback and labels, launching from Fitted settings, stale selection protection, keyboard navigation, original domain defaults and offline handling.
- The existing 22 displayed LEX-ICON rows remain present for covered pronunciations.
- At 1280/390/320, expanded sections have the same width and left edge and retain a 28px inter-group gap; no overflow, page errors or axe violations.
- Home Discover regression passes for blank/reference submissions, repeated clicks, explicit seeds, history replay, cancellation and keyboard/mobile layouts. Its initial concurrent run timed out during the cancellation case; an isolated rerun passed without changing application behavior.
- Paired UI regression passes for Settings, Tune, history, Saved, Reverse and details, including keyboard/touch actions and mobile layouts.

Browser tests use isolated profiles with fixture DNS/RDAP responses. Screenshots: `detail-fitted-discover.png`, `detail-lexicon-*.png` and refreshed exact/nearby captures. No personal storage was changed and no live availability claim was tested.
