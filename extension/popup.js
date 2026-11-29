"use strict";
const enabled = document.getElementById("enabled");
const accent = document.getElementById("accent");
const glow = document.getElementById("glow");
const settings = document.getElementById("settings");
const status = document.getElementById("status");
const reset = document.getElementById("reset");
const sliders = Object.fromEntries(Object.keys(M24.controls).map(key => [key, document.getElementById(key)]));
function labels() {
  for (const [key, input] of Object.entries(sliders)) {
    document.getElementById(key + "Value").textContent = key === "queueHeight" ? input.value + "% of screen" : key === "libraryColumns" ? input.value + " columns" : input.value + "px";
  }
}
async function load() {
  try {
    const saved = M24.normalize(await chrome.storage.local.get(M24.defaults));
    enabled.checked = saved.enabled !== false;
    accent.value = saved.accent === "cyan" ? "cyan" : "red";
    glow.checked = saved.glow;
    for (const [key, input] of Object.entries(sliders)) input.value = saved[key];
    labels();
    settings.disabled = false;
    status.textContent = "Changes apply instantly. Narrow windows limit queue width.";
  } catch {
    status.textContent = "Could not load settings. Reopen this popup.";
  }
}
let pending = Promise.resolve();
function save() {
  labels();
  const values = M24.normalize({ enabled: enabled.checked, accent: accent.value, glow: glow.checked, ...Object.fromEntries(Object.entries(sliders).map(([key, input]) => [key, input.value])) });
  // Serialize rapid slider updates so an older save cannot overwrite a new one.
  pending = pending.then(async () => {
    try {
      await chrome.storage.local.set(values);
      status.textContent = values.enabled ? "Saved // layout updated." : "Theme off // preferences saved.";
    } catch {
      status.textContent = "Could not save. Adjust a control to retry.";
    }
  });
  return pending;
}
enabled.addEventListener("change", save);
accent.addEventListener("change", save);
glow.addEventListener("change", save);
document.getElementById("media-view").addEventListener("click", async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || typeof tab.id !== "number") throw new Error("No active tab");
    const result = await chrome.tabs.sendMessage(tab.id, { action: "m24-toggle-media" });
    status.textContent = result && typeof result.message === "string" ? result.message : "Updated media view.";
  } catch {
    status.textContent = "Open YouTube Music and refresh its tab, then try again.";
  }
});
for (const input of Object.values(sliders)) input.addEventListener("input", save);
reset.addEventListener("click", () => {
  for (const [key, input] of Object.entries(sliders)) input.value = M24.defaults[key];
  return save();
});
load();
