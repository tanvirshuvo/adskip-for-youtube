/* Options page: master toggle, wallpaper toggle, counter, allowlist manager. */

const enabledEl = document.getElementById("enabled");
const wallpaperEl = document.getElementById("wallpaper");
const countEl = document.getElementById("count");
const resetBtn = document.getElementById("reset-count");
const allowlistEl = document.getElementById("allowlist");

const entryId = (c) => (typeof c === "string" ? c : c && c.id);
const entryName = (c) => (typeof c === "string" ? c : (c && c.name) || c.id);

// --- Toggles ---------------------------------------------------------------

chrome.storage.sync.get(
  { enabled: true, wallpaper: true },
  ({ enabled, wallpaper }) => {
    enabledEl.checked = enabled;
    wallpaperEl.checked = wallpaper;
  }
);

enabledEl.addEventListener("change", () =>
  chrome.storage.sync.set({ enabled: enabledEl.checked })
);
wallpaperEl.addEventListener("change", () =>
  chrome.storage.sync.set({ wallpaper: wallpaperEl.checked })
);

// --- Counter ---------------------------------------------------------------

function renderCount(n) {
  countEl.textContent = n || 0;
}

chrome.storage.local.get({ adsBlocked: 0 }, (res) => renderCount(res.adsBlocked));

resetBtn.addEventListener("click", () => {
  chrome.storage.local.set({ adsBlocked: 0 }, () => renderCount(0));
});

// --- Allowlist manager -----------------------------------------------------

function renderAllowlist(list) {
  allowlistEl.innerHTML = "";
  if (!list || list.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No allowed channels yet.";
    allowlistEl.appendChild(li);
    return;
  }
  list.forEach((entry) => {
    const li = document.createElement("li");

    const info = document.createElement("div");
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = entryName(entry);
    const id = document.createElement("div");
    id.className = "id";
    id.textContent = entryId(entry);
    info.appendChild(name);
    info.appendChild(id);

    const remove = document.createElement("button");
    remove.className = "remove";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      chrome.storage.sync.get({ allowlist: [] }, (res) => {
        const next = (res.allowlist || []).filter(
          (c) => entryId(c) !== entryId(entry)
        );
        chrome.storage.sync.set({ allowlist: next });
      });
    });

    li.appendChild(info);
    li.appendChild(remove);
    allowlistEl.appendChild(li);
  });
}

chrome.storage.sync.get({ allowlist: [] }, (res) =>
  renderAllowlist(res.allowlist)
);

// Keep everything live if changed elsewhere (popup, another tab).
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.allowlist)
    renderAllowlist(changes.allowlist.newValue || []);
  if (area === "sync" && changes.enabled)
    enabledEl.checked = changes.enabled.newValue;
  if (area === "sync" && changes.wallpaper)
    wallpaperEl.checked = changes.wallpaper.newValue;
  if (area === "local" && changes.adsBlocked)
    renderCount(changes.adsBlocked.newValue);
});
