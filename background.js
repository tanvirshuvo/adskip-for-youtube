/*
 * Service worker.
 *
 *   - Sets the default enabled state on install.
 *   - Maintains the lifetime "ads blocked" counter (chrome.storage.local).
 *   - Keeps the toolbar badge in sync: shows the count, or "OFF" when disabled.
 *   - Enables/disables the static network-blocking ruleset with the toggle.
 */

const DNR_RULESET_ID = "yt_ad_rules";

function updateBadge() {
  chrome.storage.sync.get({ enabled: true }, (s) => {
    if (!s.enabled) {
      chrome.action.setBadgeText({ text: "OFF" });
      chrome.action.setBadgeBackgroundColor({ color: "#888888" });
      return;
    }
    chrome.storage.local.get({ adsBlocked: 0 }, (l) => {
      const n = l.adsBlocked || 0;
      chrome.action.setBadgeText({
        text: n ? (n > 999 ? "999+" : String(n)) : "",
      });
      chrome.action.setBadgeBackgroundColor({ color: "#cc0000" });
    });
  });
}

async function applyRuleset(enabled) {
  try {
    await chrome.declarativeNetRequest.updateEnabledRulesets(
      enabled
        ? { enableRulesetIds: [DNR_RULESET_ID] }
        : { disableRulesetIds: [DNR_RULESET_ID] }
    );
  } catch (_) {
    /* ruleset may already be in the desired state */
  }
}

// Count each blocked ad break reported by the content script.
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "adBlocked") {
    chrome.storage.local.get({ adsBlocked: 0 }, (res) => {
      chrome.storage.local.set({ adsBlocked: (res.adsBlocked || 0) + 1 });
    });
  }
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get({ enabled: true }, (res) => {
    chrome.storage.sync.set({ enabled: res.enabled });
    applyRuleset(res.enabled);
    updateBadge();
  });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.storage.sync.get({ enabled: true }, (res) => {
    applyRuleset(res.enabled);
    updateBadge();
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.enabled) {
    applyRuleset(changes.enabled.newValue);
    updateBadge();
  }
  if (area === "local" && changes.adsBlocked) {
    updateBadge();
  }
});
