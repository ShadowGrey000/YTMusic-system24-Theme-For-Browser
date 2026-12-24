(() => {
  "use strict";
  const apply = (values) => {
    const settings = M24.normalize(values);
    const root = document.documentElement;
    root.toggleAttribute("data-m24", settings.enabled !== false);
    // Saving resources overrides the costly effects without changing their saved values.
    root.toggleAttribute("data-m24-saver", settings.saver);
    root.toggleAttribute("data-m24-glow", settings.glow && !settings.saver);
    root.toggleAttribute("data-m24-legends", settings.shelfLegends);
    root.setAttribute("data-m24-view", location.pathname.startsWith("/library") ? "library" : "other");
    root.toggleAttribute("data-m24-hud-motion", settings.hudMotion && !settings.saver);
    root.toggleAttribute("data-m24-hud-cursor", settings.hudCursor && !settings.saver);
    root.setAttribute("data-m24-style", settings.style);
    root.setAttribute("data-m24-accent", settings.accent);
    for (const [key, spec] of Object.entries(M24.controls)) {
      if (spec.css) root.style.setProperty(spec.css, settings[key] + spec.unit);
    }
  };
  let revision = 0;
  // Enable before the first paint; saved preferences arrive asynchronously.
  apply({});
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
