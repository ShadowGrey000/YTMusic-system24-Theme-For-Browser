"use strict";
const enabled = document.getElementById("enabled");
const saver = document.getElementById("saver");
const style = document.getElementById("style");
const hudMotion = document.getElementById("hudMotion");
const hudCursor = document.getElementById("hudCursor");
const hudPause = document.getElementById("hudPause");
const accent = document.getElementById("accent");
const glow = document.getElementById("glow");
const shelfLegends = document.getElementById("shelfLegends");
const mediaFill = document.getElementById("mediaFill");
const settings = document.getElementById("settings");
const status = document.getElementById("status");
const reset = document.getElementById("reset");
const resetAll = document.getElementById("reset-all");
const sliders = Object.fromEntries(Object.keys(M24.controls).map(key => [key, document.getElementById(key)]));

function formatValue(key, value) {
  if (key === "queueHeight") return value + "% of screen";
  if (key === "libraryColumns") return value + " columns";
  if (key === "mediaHideDelay") return value + "s";
  if (key === "borderWidth" && Number(value) === 0) return "0px (hidden)";
  if (key === "radius" && Number(value) === 0) return "0px (square)";
  return value + "px";
}

function syncPopupTheme(values) {
  if (document.documentElement?.setAttribute) {
    document.documentElement.setAttribute("data-p24-accent", values.accent);
    document.documentElement.setAttribute("data-p24-style", values.style);
  }
  // Saving resources overrides these, but their saved choices are kept for later.
  hudMotion.disabled = hudCursor.disabled = hudPause.disabled = values.style !== "hud" || values.saver;
  glow.disabled = values.saver;
}

function labels() {
  for (const [key, input] of Object.entries(sliders)) {
    document.getElementById(key + "Value").textContent = formatValue(key, input.value);
  }
}

function render(values) {
  enabled.checked = values.enabled !== false;
  saver.checked = values.saver;
  style.value = values.style;
  hudMotion.checked = values.hudMotion !== false;
  hudCursor.checked = values.hudCursor !== false;
  hudPause.checked = values.hudPause;
  accent.value = values.accent;
  glow.checked = values.glow;
  shelfLegends.checked = values.shelfLegends !== false;
  mediaFill.checked = values.mediaFill;
  for (const [key, input] of Object.entries(sliders)) input.value = values[key];
  syncPopupTheme(values);
  labels();
}

async function load() {
  try {
    const saved = M24.normalize(await chrome.storage.local.get(M24.defaults));
    render(saved);
    settings.disabled = false;
    status.textContent = "Changes apply instantly. Narrow windows limit queue width.";
  } catch {
    status.textContent = "Could not load settings. Reopen this popup.";
  }
}

let pending = Promise.resolve();
function save() {
  labels();
  const values = M24.normalize({
    enabled: enabled.checked,
    saver: saver.checked,
    style: style.value,
    hudMotion: hudMotion.checked,
    hudCursor: hudCursor.checked,
    hudPause: hudPause.checked,
    accent: accent.value,
    glow: glow.checked,
    shelfLegends: shelfLegends.checked,
    mediaFill: mediaFill.checked,
    ...Object.fromEntries(Object.entries(sliders).map(([key, input]) => [key, input.value]))
  });
  syncPopupTheme(values);
  // Serialize rapid slider updates so an older save cannot overwrite a new one.
  pending = pending.then(async () => {
    try {
      await chrome.storage.local.set(values);
      status.textContent = values.enabled ? "Saved // preferences updated." : "Theme off // preferences saved.";
    } catch {
      status.textContent = "Could not save. Adjust a control to retry.";
    }
  });
  return pending;
}

enabled.addEventListener("change", save);
saver.addEventListener("change", save);
style.addEventListener("change", save);
hudMotion.addEventListener("change", save);
hudCursor.addEventListener("change", save);
hudPause.addEventListener("change", save);
accent.addEventListener("change", save);
glow.addEventListener("change", save);
shelfLegends.addEventListener("change", save);
mediaFill.addEventListener("change", save);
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
  for (const [key, spec] of Object.entries(M24.controls)) {
    if (spec.group === "layout") sliders[key].value = M24.defaults[key];
  }
  return save();
});
resetAll.addEventListener("click", () => {
  render(M24.defaults);
  return save();
});
// While this stays connected, the page keeps moving even though the popup has the focus.
async function holdPage() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const port = chrome.tabs.connect(tab.id, { name: "m24-popup" });
    // Reading the error keeps other sites, which have no listener, out of the log.
    port.onDisconnect.addListener(() => void chrome.runtime.lastError);
  } catch {}
}
holdPage();
load();
