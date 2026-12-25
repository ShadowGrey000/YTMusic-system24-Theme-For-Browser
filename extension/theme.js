(() => {
  "use strict";
  const PAUSE_DELAY = 1000;
  let pauseWhenAway = false, popups = 0, pauseTimer = 0;
  const setPaused = value => document.documentElement.toggleAttribute("data-m24-paused", value);

  // A hidden page pauses at once. A visible one waits a moment, so a quick switch
  // or opening the popup does not make the lights stutter.
  function followFocus() {
    clearTimeout(pauseTimer);
    if (!pauseWhenAway) return setPaused(false);
    if (document.hidden) return setPaused(true);
    if (document.hasFocus() || popups) return setPaused(false);
    pauseTimer = setTimeout(() => setPaused(true), PAUSE_DELAY);
  }

  const apply = (values) => {
    const settings = M24.normalize(values);
    const root = document.documentElement;
    root.toggleAttribute("data-m24", settings.enabled !== false);
    // Saving resources overrides the costly effects without changing their saved values.
    root.toggleAttribute("data-m24-saver", settings.saver);
    root.toggleAttribute("data-m24-glow", settings.glow && !settings.saver);
    root.toggleAttribute("data-m24-legends", settings.shelfLegends);
    root.toggleAttribute("data-m24-media-fill", settings.mediaFill);
    root.setAttribute("data-m24-view", location.pathname.startsWith("/library") ? "library" : "other");
    root.toggleAttribute("data-m24-hud-motion", settings.hudMotion && !settings.saver);
    root.toggleAttribute("data-m24-hud-cursor", settings.hudCursor && !settings.saver);
    pauseWhenAway = settings.hudPause;
    followFocus();
    root.setAttribute("data-m24-style", settings.style);
    root.setAttribute("data-m24-accent", settings.accent);
    for (const [key, spec] of Object.entries(M24.controls)) {
      if (spec.css) root.style.setProperty(spec.css, settings[key] + spec.unit);
    }
  };
  let revision = 0;
  // Enable before the first paint; saved preferences arrive asynchronously.
  apply({});
  window.addEventListener("focus", followFocus);
  window.addEventListener("blur", followFocus);
  document.addEventListener("visibilitychange", followFocus);
  // The popup takes the focus, but its changes should stay visible on the page.
  chrome.runtime.onConnect.addListener(port => {
    if (port.name !== "m24-popup") return;
    popups++;
    followFocus();
    port.onDisconnect.addListener(() => {
      popups--;
      followFocus();
    });
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && Object.keys(changes).some(key => key in M24.defaults)) {
      const current = ++revision;
      chrome.storage.local.get(M24.defaults).then(values => {
        if (revision === current) apply(values);
      }).catch(() => {});
    }
  });
  const initialRevision = revision;
  chrome.storage.local.get(M24.defaults).then(values => {
    if (revision === initialRevision) apply(values);
  }).catch(() => {});
})();
