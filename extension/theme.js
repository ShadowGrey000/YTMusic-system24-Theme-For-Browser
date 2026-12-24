(() => {
  "use strict";
  const apply = (values) => {
    const settings = M24.normalize(values);
    const root = document.documentElement;
    root.toggleAttribute("data-m24", settings.enabled !== false);
    root.toggleAttribute("data-m24-glow", settings.glow);
    root.toggleAttribute("data-m24-legends", settings.shelfLegends);
    root.setAttribute("data-m24-view", location.pathname.startsWith("/library") ? "library" : "other");
    root.toggleAttribute("data-m24-hud-motion", settings.hudMotion);
    root.toggleAttribute("data-m24-hud-cursor", settings.hudCursor);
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
