(() => {
  "use strict";
  const UI_SELECTOR = "#m24-media-actions, #m24-media-fill, #m24-media-exit, ytmusic-player-bar, ytmusic-av-toggle, ytmusic-menu-popup-renderer, tp-yt-iron-dropdown, tp-yt-paper-dialog";
  let hideDelayMs = 2000;
  let fillWindow = false;
  let active = false;
  let uiVisible = false;
  let hideTimer = null;
  let button;
  let actionsBar;
  let fillButton;
  let exitButton;

  function syncFillButton() {
    if (!fillButton) return;
    fillButton.textContent = fillWindow ? "Fit window" : "Fill window";
    fillButton.title = fillWindow ? "Fit media inside the window" : "Fill the whole window";
    fillButton.setAttribute("aria-label", fillWindow ? "Fit media inside the window" : "Fill the whole window");
    fillButton.setAttribute("aria-pressed", String(fillWindow));
  }

  function applyFill(value, notifyResize) {
    const next = Boolean(value);
    const changed = fillWindow !== next;
    fillWindow = next;
    document.documentElement.toggleAttribute("data-m24-media-fill", fillWindow);
    syncFillButton();
    if (changed && notifyResize && active) {
      requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    }
  }

  function applySettings(values) {
    if (!values || typeof values !== "object") return;
    if ("mediaHideDelay" in values) {
      const raw = globalThis.M24 ? globalThis.M24.normalize(values).mediaHideDelay : Number(values.mediaHideDelay);
      if (Number.isFinite(raw)) {
        hideDelayMs = Math.max(1, Math.min(6, Math.round(raw))) * 1000;
      }
    }
    if ("mediaFill" in values) {
      applyFill(values.mediaFill === true, true);
    }
  }

  if (chrome?.storage?.local?.get) {
    chrome.storage.local.get({ mediaHideDelay: 2, mediaFill: false }).then(applySettings).catch(() => {});
  }
  if (chrome?.storage?.onChanged?.addListener) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes) return;
      const updated = {};
      if ("mediaHideDelay" in changes) updated.mediaHideDelay = changes.mediaHideDelay.newValue;
      if ("mediaFill" in changes) updated.mediaFill = changes.mediaFill.newValue;
      if (Object.keys(updated).length) applySettings(updated);
    });
  }

  function clearHideTimer() {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function setUiVisible(value) {
    const next = Boolean(active && value);
    if (uiVisible === next) return;
    uiVisible = next;
    document.documentElement.toggleAttribute("data-m24-media-ui", uiVisible);
  }

  function isInsideUi(node) {
    return Boolean(node && typeof node.closest === "function" && node.closest(UI_SELECTOR));
  }

  function isUiHoveredOrFocused() {
    if (isInsideUi(document.activeElement)) return true;
    for (const selector of ["#m24-media-actions", "ytmusic-player-bar", "ytmusic-av-toggle"]) {
      const el = document.querySelector(selector);
      if (el && typeof el.matches === "function" && el.matches(":hover")) return true;
    }
    return false;
  }

  function scheduleHide() {
    clearHideTimer();
    if (!active) return;
    hideTimer = setTimeout(() => {
      hideTimer = null;
      if (!active) return;
      if (!isUiHoveredOrFocused()) setUiVisible(false);
    }, hideDelayMs);
  }

  function mountActions() {
    const host = document.body || document.documentElement;
    if (!host || typeof host.append !== "function") return;
    if (!actionsBar) {
      actionsBar = document.createElement("div");
      actionsBar.id = "m24-media-actions";

      fillButton = document.createElement("button");
      fillButton.id = "m24-media-fill";
      fillButton.type = "button";
      syncFillButton();
      fillButton.addEventListener("click", event => {
        event.stopPropagation();
        const next = !fillWindow;
        applyFill(next, true);
        chrome?.storage?.local?.set?.({ mediaFill: next })?.catch?.(() => {});
      });

      exitButton = document.createElement("button");
      exitButton.id = "m24-media-exit";
      exitButton.type = "button";
      exitButton.textContent = "Exit media";
      exitButton.title = "Exit media view (Escape)";
      exitButton.setAttribute("aria-label", "Exit media-only view");
      exitButton.addEventListener("click", event => {
        event.stopPropagation();
        setActive(false);
      });

      actionsBar.append(fillButton, exitButton);
    }
    if (active) {
      if (actionsBar.parentElement !== host) host.append(actionsBar);
    } else if (actionsBar.parentElement && typeof actionsBar.remove === "function") {
      actionsBar.remove();
    }
  }

  function setActive(value) {
    if (value) {
      const page = document.querySelector("ytmusic-player-page");
      if (page && getComputedStyle(page).visibility === "hidden") {
        document.querySelector("ytmusic-player-bar .toggle-player-page-button")?.click();
      }
    }
    clearHideTimer();
    active = value;
    uiVisible = false;
    if (active && document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    document.documentElement.toggleAttribute("data-m24-media", active);
    document.documentElement.toggleAttribute("data-m24-media-ui", false);
    if (button) {
      button.textContent = active ? "Exit media" : "Media only";
      button.setAttribute("aria-pressed", String(active));
      button.title = active ? "Exit media view (Escape)" : "Media-only view";
    }
    mountActions();
    mount();
    requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
  }

  function toggle() {
    if (!active) {
      const video = document.querySelector("ytmusic-player video");
      const image = document.querySelector("ytmusic-player #song-image img, ytmusic-player img");
      const imageSrc = image?.currentSrc || image?.src || "";
      if (!(video?.currentSrc || video?.src || (imageSrc && !imageSrc.startsWith("data:")))) {
        return { message: "Choose a song or video first." };
      }
    }
    setActive(!active);
    return { message: active ? "Media view on. Hover for controls or press Escape to return." : "Media view off." };
  }

  document.addEventListener("mousemove", event => {
    if (!active) return;
    setUiVisible(true);
    if (isInsideUi(event?.target)) clearHideTimer();
    else scheduleHide();
  }, true);

  document.documentElement.addEventListener?.("mouseleave", () => {
    if (!active) return;
    clearHideTimer();
    setUiVisible(false);
  });

  window.addEventListener?.("blur", () => {
    if (!active) return;
    clearHideTimer();
    setUiVisible(false);
  });

  // Browser zoom triggers resize; keep player-bar and floating exit controls mounted.
  window.addEventListener?.("resize", () => {
    mount();
    if (active) mountActions();
  });

  document.addEventListener("focusin", event => {
    if (!active) return;
    if (isInsideUi(event?.target)) {
      clearHideTimer();
      setUiVisible(true);
    }
  }, true);

  document.addEventListener("focusout", () => {
    if (!active) return;
    scheduleHide();
  }, true);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && active) {
      setActive(false);
    }
  }, true);

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender && chrome.runtime.id && sender.id && sender.id !== chrome.runtime.id) return;
    if (message && typeof message === "object" && message.action === "m24-toggle-media") respond(toggle());
  });

  function isVisibleContainer(el) {
    if (!el) return false;
    try {
      const style = getComputedStyle(el);
      return style?.display !== "none" && style?.visibility !== "hidden";
    } catch {
      return true;
    }
  }

  function mount() {
    const middle = document.querySelector("ytmusic-player-bar .middle-controls-buttons");
    const right = document.querySelector("ytmusic-player-bar .right-controls-buttons");
    const controls = isVisibleContainer(middle) ? middle : (isVisibleContainer(right) ? right : middle);
    if (!controls) return;
    if (!button) {
      button = document.createElement("button");
      button.id = "m24-player-media";
      button.type = "button";
      button.textContent = active ? "Exit media" : "Media only";
      button.title = "Media-only view";
      button.setAttribute("aria-pressed", String(active));
      button.addEventListener("click", event => {
        event.stopPropagation();
        const result = toggle();
        button.title = result.message;
      });
    }
    const menu = controls.querySelector?.("ytmusic-menu-renderer");
    if (menu) {
      if (menu.nextElementSibling !== button) menu.insertAdjacentElement("afterend", button);
    } else if (button.parentElement !== controls) controls.append(button);
  }

  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      mount();
      if (active) mountActions();
    });
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
