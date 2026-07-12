# AdSkip for YouTube (Chrome Extension)

A lightweight **Manifest V3** Chrome extension that removes ads on YouTube.

> **AdSkip for YouTube** is an independent, unofficial project — not affiliated
> with or endorsed by YouTube or Google. See the [Disclaimer](#disclaimer).

## Features

- **Video ads** (skippable & unskippable) — auto-clicks *Skip*, mutes, and fast-forwards (16×) the ad; instant-skips confirmed ads via seek. A gradient **wallpaper** covers the black ad frame with a live status readout.
- **Overlay & banner ads** — hidden via CSS and removed from the DOM.
- **Feed / masthead / companion ads** — stripped out.
- **Anti-adblock popup** — auto-dismisses YouTube's *"Ad blockers are not allowed"* dialog and resumes playback.
- **"Video paused. Continue watching?"** — auto-confirmed so long sessions don't stall.
- **Per-channel allowlist** — click *Allow ads on this channel* in the popup to support specific creators.
- **Ads-blocked counter** — shown on the toolbar badge and in the popup.
- **Ad network requests** — blocked via `declarativeNetRequest` (doubleclick, googleadservices, googlesyndication, YouTube `pagead` / `ptracking` / ad-stats endpoints).

Works across YouTube's single-page navigation via a `MutationObserver`.

## Installation

This extension is distributed as an **unpacked** Manifest V3 extension (it is not
on the Chrome Web Store). You load the folder directly in your browser's developer
mode. It works in any Chromium-based browser: **Chrome, Edge, Brave, Opera, and
Vivaldi**. Setup takes about a minute and requires no build step or dependencies.

### 1. Get the files

Make sure you have this project folder on disk with all of its files intact:

```
ad-block/
├── manifest.json
├── background.js
├── content.js
├── content.css
├── popup.html / popup.js
├── options.html / options.js
├── rules.json
└── icons/  (icon16.png, icon48.png, icon128.png)
```

If you downloaded a `.zip`, **extract it first** — the browser needs the unpacked
folder, not the archive.

### 2. Load the extension

**Google Chrome**

1. Open a new tab and go to `chrome://extensions`.
2. Toggle **Developer mode** on (top-right corner).
3. Click **Load unpacked**.
4. Select the `ad-block` folder (the one containing `manifest.json`).
5. The **AdSkip for YouTube** card appears and the icon shows in your toolbar.

**Microsoft Edge** — go to `edge://extensions`, turn on **Developer mode** (left
sidebar), click **Load unpacked**, and select the folder.

**Brave** — go to `brave://extensions`, turn on **Developer mode** (top-right),
click **Load unpacked**, and select the folder.

> **Pin the icon:** click the puzzle-piece (Extensions) button in the toolbar,
> then the pin next to **AdSkip for YouTube**, so the popup and badge are always
> visible.

### 3. Verify it works

1. Open [youtube.com](https://www.youtube.com) (refresh the tab if it was already
   open before installing).
2. Play a video that would normally show an ad.
3. You should see a gradient **"Ad blocked"** cover while the ad is muted and
   fast-forwarded, then your video.
4. Click the toolbar icon — the popup shows **Active** and an ads-blocked count.

### 4. Updating to a newer version

1. Replace the folder's files with the new version (keep the same location).
2. Go to your extensions page (`chrome://extensions`).
3. Click the **↻ reload** icon on the **AdSkip for YouTube** card.
4. Refresh any open YouTube tabs.

Your settings, allowlist, and counter persist across updates (they're stored in
the browser, not in the folder).

### 5. Troubleshooting

| Symptom | Fix |
|--------|-----|
| **"Load unpacked" is greyed out / missing** | Make sure **Developer mode** is turned on. |
| **Error: "Manifest file is missing or unreadable"** | You selected the wrong folder — pick the one that directly contains `manifest.json` (not its parent, and not a `.zip`). |
| **Ads still show** | Refresh the YouTube tab. If it persists, reload the extension on the extensions page. YouTube changes its markup often — selectors may need updating (see below). |
| **Extension shows "OFF"** | Open the popup and turn the toggle back on, then refresh the tab. |
| **A specific channel plays ads on purpose** | That channel is on your allowlist — remove it in the Options page or via the popup toggle. |
| **Nothing happens on YouTube** | Confirm the card is enabled and that you're on `*.youtube.com`. Check the card's **service worker → Errors** for details. |

### Removing it

Go to your extensions page, find **AdSkip for YouTube**, and click **Remove** (or
toggle it off to disable without uninstalling).

## Usage

- **Toolbar icon** — click it for the popup: on/off toggle, ads-blocked count, and
  *Allow ads on this channel*. After toggling on/off, refresh the YouTube tab.
- **Options page** — right-click the icon → **Options** (or the *Settings* link in
  the popup) for the master toggle, wallpaper toggle, counter reset, and the full
  allowlist manager.
- **Badge** — the toolbar badge shows the lifetime ads-blocked count, or `OFF`
  when disabled.

## Files

| File | Purpose |
|------|---------|
| `manifest.json` | Extension config (MV3). |
| `content.js` | Core ad-skipping/removal logic injected into YouTube. |
| `content.css` | Instantly hides ad slots (no layout flash). |
| `background.js` | Service worker: default state, toolbar badge, ruleset toggle. |
| `rules.json` | Static network-blocking rules for ad domains/endpoints. |
| `popup.html` / `popup.js` | Toolbar UI: on/off, ads-blocked count, per-channel allow button. |
| `options.html` / `options.js` | Settings page: master toggle, wallpaper toggle, counter reset, allowlist manager. |
| `icons/` | Toolbar icons. |

## How it works

YouTube serves ads through the **same player and domain** as real video, so
blocking network requests alone isn't reliable. This extension's primary
mechanism is the content script:

1. When the player has the `ad-showing` class, it clicks any Skip button, then
   mutes the ad video and speeds it to 16×. When an ad is *positively confirmed*
   (a real ad-UI element is on screen), it seeks the ad to the end
   (`video.currentTime = video.duration`) for an instant skip.
2. Overlay/banner/feed ad containers are removed on sight.
3. `rules.json` blocks known ad/tracking endpoints as a secondary layer.

## Disclaimer

This is an independent, unofficial project. It is **not affiliated with,
endorsed by, or sponsored by YouTube, Google LLC, or any of their subsidiaries**.
"YouTube" and "Google" are trademarks of Google LLC, used here only to describe
what the extension does.

The software is provided for **personal and educational use** and is offered
"as is", without warranty of any kind (see [LICENSE](LICENSE)). Blocking ads may
be contrary to YouTube's Terms of Service — you use this extension at your own
risk and are responsible for your own compliance. Please consider supporting
creators through YouTube Premium or channel memberships.

## Notes & limitations

- YouTube actively changes its markup and occasionally ships anti-adblock
  measures. If ads reappear, the CSS/JS selectors in `content.css` and
  `content.js` may need updating.
- This is for **personal/educational use**. Consider supporting creators via
  YouTube Premium or channel memberships.

## Updating selectors

If an ad type slips through, inspect the element (right-click → Inspect on the
ad) and add its selector to:

- `AD_CONTAINER_SELECTORS` in `content.js`, and
- the matching list in `content.css`.

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Techflakes Software.

Contributions are welcome — open an issue or pull request.
