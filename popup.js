/* Popup logic: on/off toggle, ads-blocked count, and per-channel allowlist. */

const toggle = document.getElementById("toggle");
const status = document.getElementById("status");
const countEl = document.getElementById("count");
const channelBlock = document.getElementById("channel-block");
const chanName = document.getElementById("chan-name");
const allowBtn = document.getElementById("allow-btn");

// --- On/off toggle ---------------------------------------------------------

function renderEnabled(enabled) {
  toggle.checked = enabled;
  status.textContent = enabled ? "Active" : "Disabled";
}

chrome.storage.sync.get({ enabled: true }, (res) => renderEnabled(res.enabled));

toggle.addEventListener("change", () => {
  const enabled = toggle.checked;
  chrome.storage.sync.set({ enabled });
  renderEnabled(enabled);
});

// --- Ads-blocked count -----------------------------------------------------

chrome.storage.local.get({ adsBlocked: 0 }, (res) => {
  countEl.textContent = res.adsBlocked || 0;
});
// Live update if a tab blocks an ad while the popup is open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.adsBlocked) {
    countEl.textContent = changes.adsBlocked.newValue || 0;
  }
});

// --- Per-channel allowlist -------------------------------------------------

let currentChannel = null;

function renderAllow(allowlisted) {
  if (allowlisted) {
    allowBtn.textContent = "✓ Ads allowed here — click to block again";
    allowBtn.classList.add("allowlisted");
  } else {
    allowBtn.textContent = "Allow ads on this channel";
    allowBtn.classList.remove("allowlisted");
  }
}

// Ask the active YouTube tab which channel it's on.
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const tab = tabs && tabs[0];
  if (!tab) return;
  chrome.tabs.sendMessage(tab.id, { type: "getStatus" }, (resp) => {
    if (chrome.runtime.lastError || !resp || !resp.channel) return;
    currentChannel = resp.channel;
    chanName.textContent = resp.channel.name || "this channel";
    channelBlock.style.display = "block";
    renderAllow(resp.allowlisted);
  });
});

const entryId = (c) => (typeof c === "string" ? c : c && c.id);

allowBtn.addEventListener("click", () => {
  if (!currentChannel) return;
  chrome.storage.sync.get({ allowlist: [] }, (res) => {
    let list = res.allowlist || [];
    const has = list.some((c) => entryId(c) === currentChannel.id);
    list = has
      ? list.filter((c) => entryId(c) !== currentChannel.id)
      : list.concat({ id: currentChannel.id, name: currentChannel.name });
    chrome.storage.sync.set({ allowlist: list }, () => renderAllow(!has));
  });
});

// Link to the full settings page.
const settingsLink = document.getElementById("settings-link");
if (settingsLink) {
  settingsLink.addEventListener("click", (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });
}
