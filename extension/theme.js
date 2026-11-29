(() => {
  "use strict";
  const apply = (values) => {
    const settings = M24.normalize(values);
    document.documentElement.toggleAttribute("data-m24", settings.enabled !== false);
    document.documentElement.toggleAttribute("data-m24-glow", settings.glow);
    document.documentElement.setAttribute("data-m24-view", location.pathname.startsWith("/library") ? "library" : "other");
    document.documentElement.setAttribute("data-m24-accent", settings.accent === "cyan" ? "cyan" : "red");
    for (const [key, spec] of Object.entries(M24.controls)) {
      document.documentElement.style.setProperty(spec.css, settings[key] + spec.unit);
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
