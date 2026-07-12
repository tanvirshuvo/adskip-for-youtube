/*
 * AdSkip for YouTube — content script
 *
 * Tactics:
 *   1. VIDEO ads: on the reliable `ad-showing` signal, click Skip, mute, and
 *      speed the ad to 16×; when a real ad is positively confirmed, seek it to
 *      the end for an instant skip. A wallpaper cover hides the black frame.
 *   2. OVERLAY / banner / feed ads: removed from the DOM.
 *   3. ANTI-ADBLOCK popup ("Ad blockers are not allowed"): auto-dismissed and
 *      playback resumed.
 *   4. "Video paused. Continue watching?": auto-confirmed.
 *   5. PER-CHANNEL ALLOWLIST: skip blocking on channels you choose to support.
 *   6. COUNTER: each ad break is reported to the service worker for the badge.
 *
 * A MutationObserver + interval keep this working across YouTube's SPA
 * navigation (the page never fully reloads between videos).
 */

(() => {
  "use strict";

  const SETTINGS = { enabled: true, allowlist: [], wallpaper: true };

  // Pull persisted settings. Defaults: enabled, empty allowlist, wallpaper on.
  try {
    chrome.storage?.sync.get(
      { enabled: true, allowlist: [], wallpaper: true },
      (res) => {
        SETTINGS.enabled = res.enabled;
        SETTINGS.allowlist = res.allowlist || [];
        SETTINGS.wallpaper = res.wallpaper;
      }
    );
    chrome.storage?.onChanged.addListener((changes) => {
      if (changes.enabled) SETTINGS.enabled = changes.enabled.newValue;
      if (changes.allowlist)
        SETTINGS.allowlist = changes.allowlist.newValue || [];
      if (changes.wallpaper) SETTINGS.wallpaper = changes.wallpaper.newValue;
    });
  } catch (_) {
    /* storage may be unavailable in some frames; carry on enabled. */
  }

  // Selectors for skip buttons across YouTube's many player variants.
  const SKIP_BUTTON_SELECTORS = [
    ".ytp-ad-skip-button",
    ".ytp-ad-skip-button-modern",
    ".ytp-skip-ad-button",
    ".ytp-ad-skip-button-container button",
    "button.ytp-ad-skip-button-modern",
  ];

  // Overlay/banner ad containers to strip out of the DOM.
  const AD_CONTAINER_SELECTORS = [
    ".ytp-ad-overlay-slot",
    ".ytp-ad-overlay-container",
    ".ytp-ad-image-overlay",
    "#player-ads",
    "#masthead-ad",
    "ytd-display-ad-renderer",
    "ytd-ad-slot-renderer",
    "ytd-in-feed-ad-layout-renderer",
    "ytd-banner-promo-renderer",
    "ytd-statement-banner-renderer",
    "ytd-promoted-sparkles-web-renderer",
    "ytd-companion-slot-renderer",
    "ytd-action-companion-ad-renderer",
    ".ytd-player-legacy-desktop-watch-ads-renderer",
    "#offer-module",
  ];

  // Concrete ad-UI elements. If ANY exist inside the player, an ad is genuinely
  // on screen right now — this is what lets us seek without a transition-race
  // skip of your real video.
  const AD_INDICATOR_SELECTOR = [
    ".ytp-ad-player-overlay",
    ".ytp-ad-player-overlay-layout",
    ".ytp-ad-preview-container",
    ".ytp-ad-skip-button",
    ".ytp-ad-skip-button-modern",
    ".ytp-ad-skip-button-container",
    ".ytp-ad-simple-ad-badge",
    ".ytp-ad-duration-remaining",
    ".ytp-ad-persistent-progress-bar-container",
    ".ad-interrupting",
  ].join(", ");

  // Pleasant CSS gradient "wallpapers" shown over the ad. No network/CSP cost.
  const WALLPAPERS = [
    "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
    "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
    "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)",
    "linear-gradient(135deg, #fa709a 0%, #fee140 100%)",
    "linear-gradient(135deg, #30cfd0 0%, #330867 100%)",
    "linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)",
    "linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)",
    "linear-gradient(120deg, #f6d365 0%, #fda085 100%)",
    "linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)",
  ];

  // ---- Wallpaper cover -------------------------------------------------------

  let coverEl = null;

  function showCover(player, remainingSecs) {
    if (!coverEl) {
      coverEl = document.createElement("div");
      coverEl.id = "yt-adblock-cover";
      // Gradient wallpaper, or a plain dark cover when wallpapers are off.
      coverEl.style.background = SETTINGS.wallpaper
        ? WALLPAPERS[Math.floor(Math.random() * WALLPAPERS.length)]
        : "#0f0f0f";
      coverEl.innerHTML =
        '<div class="yt-adblock-badge">' +
        '<span class="yt-adblock-dot"></span>' +
        '<span class="yt-adblock-badge-text">Ad blocked</span>' +
        "</div>" +
        '<div class="yt-adblock-title">Blocking an ad for you…</div>' +
        '<div class="yt-adblock-sub"></div>';
      player.appendChild(coverEl);
    } else if (coverEl.parentElement !== player) {
      player.appendChild(coverEl);
    }

    const sub = coverEl.querySelector(".yt-adblock-sub");
    if (sub) {
      sub.textContent =
        Number.isFinite(remainingSecs) && remainingSecs > 0
          ? "Muted & fast-forwarding · ~" + Math.ceil(remainingSecs) + "s left"
          : "Muted · skipping as soon as possible";
    }
  }

  function hideCover() {
    if (coverEl) {
      coverEl.remove();
      coverEl = null;
    }
  }

  // ---- Per-channel allowlist -------------------------------------------------

  // Identify the channel of the currently-open watch page, if any.
  function getCurrentChannel() {
    const link = document.querySelector(
      "ytd-watch-metadata ytd-channel-name a, " +
        "#owner ytd-channel-name a, " +
        "ytd-video-owner-renderer a.yt-simple-endpoint, " +
        "#upload-info ytd-channel-name a"
    );
    if (!link) return null;
    const href = link.getAttribute("href");
    if (!href) return null;
    return { id: href, name: (link.textContent || "").trim() };
  }

  // Allowlist entries may be plain id strings (legacy) or {id, name} objects.
  function entryId(c) {
    return typeof c === "string" ? c : c && c.id;
  }

  function isAllowlisted(channel) {
    return !!(
      channel &&
      Array.isArray(SETTINGS.allowlist) &&
      SETTINGS.allowlist.some((c) => entryId(c) === channel.id)
    );
  }

  // ---- Instant mute (prevents ad-audio leaks) --------------------------------

  // Should we be silencing right now? True only while an ad is on screen and
  // blocking is active for this channel.
  function shouldSilence() {
    if (!SETTINGS.enabled) return false;
    if (isAllowlisted(getCurrentChannel())) return false;
    const p = document.getElementById("movie_player");
    return !!p && p.classList.contains("ad-showing");
  }

  // Re-mute the moment a new ad's audio would otherwise play. Polling (every
  // 500ms) is too slow — a fresh ad source resets `muted`, leaking a burst of
  // sound. These media events fire the instant that happens, so we mute first.
  function enforceMute(e) {
    const v = (e && e.target) || boundVideo || document.querySelector("video");
    if (v && shouldSilence() && !v.muted) v.muted = true;
  }

  let boundVideo = null;
  function bindVideo(video) {
    if (!video || video === boundVideo) return;
    boundVideo = video;
    // `loadstart` fires BEFORE the new ad plays → preemptive mute, no leak.
    // `volumechange` catches YouTube resetting mute between back-to-back ads.
    [
      "loadstart",
      "loadedmetadata",
      "play",
      "playing",
      "volumechange",
      "ratechange",
      "timeupdate",
    ].forEach((ev) => video.addEventListener(ev, enforceMute, true));
  }

  // ---- Anti-adblock popup + "still watching" ---------------------------------

  // Dismiss YouTube's "Ad blockers are not allowed" enforcement dialog and
  // resume playback if it paused the video.
  function dismissAntiAdblock() {
    const msg = document.querySelector("ytd-enforcement-message-view-model");
    let removedDialog = false;
    if (msg) {
      const dialog =
        msg.closest("tp-yt-paper-dialog") ||
        msg.closest("ytd-popup-container") ||
        msg;
      dialog.remove();
      removedDialog = true;
    }
    // Kill the modal backdrop that greys out / freezes the page.
    document
      .querySelectorAll("tp-yt-iron-overlay-backdrop")
      .forEach((b) => b.remove());

    if (removedDialog) {
      // YouTube locks scrolling while the dialog is up; unlock it.
      document.documentElement.style.overflow = "";
      if (document.body) document.body.style.overflow = "";
      const v = document.querySelector("video");
      if (v && v.paused) {
        try {
          v.play();
        } catch (_) {
          /* autoplay may reject; ignore */
        }
      }
    }
  }

  // Auto-confirm "Video paused. Continue watching?".
  function confirmStillWatching() {
    const btn = document.querySelector(
      "yt-confirm-dialog-renderer #confirm-button, " +
        "tp-yt-paper-dialog #confirm-button, " +
        "ytmusic-you-there-renderer #button"
    );
    if (btn) btn.click();
  }

  // ---- Core ad handling ------------------------------------------------------

  let rateForcedByUs = false; // did WE speed the video up?
  let wasAd = false; // for counting one increment per ad break

  function killAd() {
    const player = document.getElementById("movie_player");
    const video =
      (player && player.querySelector(".html5-main-video")) ||
      document.querySelector(".html5-main-video") ||
      document.querySelector("video");

    // Attach instant-mute listeners to the current video element.
    bindVideo(video);

    // Respect the global toggle and the per-channel allowlist.
    const effectiveEnabled =
      SETTINGS.enabled && !isAllowlisted(getCurrentChannel());

    if (!effectiveEnabled) {
      hideCover();
      if (rateForcedByUs && video) {
        try {
          video.playbackRate = 1;
        } catch (_) {}
        rateForcedByUs = false;
      }
      wasAd = false;
      return;
    }

    // These run every tick regardless of a video ad being present.
    dismissAntiAdblock();
    confirmStillWatching();

    const adShowing = !!player && player.classList.contains("ad-showing");
    const adConfirmed =
      adShowing && !!player.querySelector(AD_INDICATOR_SELECTOR);

    if (adShowing) {
      // Count one blocked ad per break (rising edge).
      if (!wasAd) {
        wasAd = true;
        try {
          chrome.runtime?.sendMessage({ type: "adBlocked" });
        } catch (_) {
          /* service worker may be asleep; ignore */
        }
      }

      // 1) Click a real Skip button if present.
      for (const sel of SKIP_BUTTON_SELECTORS) {
        const btn = document.querySelector(sel);
        if (btn) {
          btn.click();
          break;
        }
      }

      // 2) Safe actions: mute + 16× speed. No risk to real content.
      let remaining = NaN;
      if (video) {
        video.muted = true;
        try {
          video.playbackRate = 16;
          rateForcedByUs = true;
        } catch (_) {}

        // 3) Instant skip via seek — only when positively confirmed AND finite.
        const d = video.duration;
        if (adConfirmed && Number.isFinite(d) && d > 0) {
          remaining = d - video.currentTime;
          if (video.currentTime < d - 0.15) video.currentTime = d;
        }
      }

      showCover(player, remaining);
    } else {
      wasAd = false;
      hideCover();
      if (rateForcedByUs && video) {
        try {
          video.playbackRate = 1;
        } catch (_) {}
        rateForcedByUs = false;
      }
    }

    // Remove overlay/banner/feed ad containers.
    for (const sel of AD_CONTAINER_SELECTORS) {
      document.querySelectorAll(sel).forEach((el) => el.remove());
    }
  }

  // ---- Popup messaging -------------------------------------------------------

  try {
    chrome.runtime?.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === "getStatus") {
        const channel = getCurrentChannel();
        sendResponse({
          channel,
          allowlisted: isAllowlisted(channel),
          enabled: SETTINGS.enabled,
        });
      }
      return true;
    });
  } catch (_) {
    /* messaging unavailable in some frames */
  }

  // ---- Scheduling ------------------------------------------------------------

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      try {
        killAd();
      } catch (_) {
        /* never let an error kill the observer */
      }
    });
  }

  const observer = new MutationObserver(schedule);

  function start() {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    killAd();
  }

  if (document.documentElement) {
    start();
  } else {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  }

  // Safety net for state changes that aren't DOM mutations we observe.
  setInterval(schedule, 500);
})();
