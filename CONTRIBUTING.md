# Contributing to AdSkip for YouTube

Thanks for your interest in improving the project! Contributions of all
kinds — bug reports, selector fixes, and features — are welcome.

## Reporting bugs

The most common issue is **ads slipping through** after YouTube changes its
markup. When reporting, please include:

- Your browser and version (e.g. Chrome 127).
- The extension version (from `manifest.json`).
- What ad type slipped through (video, overlay, banner, feed, anti-adblock popup).
- A link to a video that reproduces it, if possible.
- If you inspected the ad element, the offending selector.

Open an issue using the bug report template.

## Development setup

No build step or dependencies — it's plain HTML/CSS/JS.

1. Clone the repo.
2. Load it unpacked (see [README → Installation](README.md#installation)).
3. Edit the files, then click **↻ reload** on the extension card and refresh
   your YouTube tab to test changes.

## Fixing / adding ad selectors

When an ad type slips through, right-click → **Inspect** on the ad and add its
selector to the matching lists:

- **Container/overlay/banner ads** → `AD_CONTAINER_SELECTORS` in
  [`content.js`](content.js) **and** the matching rule in
  [`content.css`](content.css).
- **Skip buttons** → `SKIP_BUTTON_SELECTORS` in [`content.js`](content.js).
- **On-screen ad indicators** (used to confirm a real ad before seeking) →
  `AD_INDICATOR_SELECTOR` in [`content.js`](content.js).
- **Network endpoints** → a new rule in [`rules.json`](rules.json) (give it a
  unique `id`).

Keep selectors specific to ad elements so real video content is never affected.

## Code style

- Match the existing style: 2-space indent, `"use strict"`, no external
  dependencies or bundlers.
- Wrap DOM/`chrome.*` calls that can fail in `try/catch` — a thrown error must
  never kill the `MutationObserver` loop.
- Keep the extension Manifest V3 compliant.

## Pull requests

1. Fork and create a branch.
2. Test on real YouTube pages (regular video, ad, Shorts, and an allowlisted
   channel).
3. Describe what you changed and how you verified it.

By contributing, you agree that your contributions are licensed under the
project's [MIT License](LICENSE).
