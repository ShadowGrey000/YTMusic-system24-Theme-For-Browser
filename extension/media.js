(() => {
  "use strict";
  let active = false;
  let button;
  function setActive(value) {
    if (value) {
      const page = document.querySelector("ytmusic-player-page");
      if (page && getComputedStyle(page).visibility === "hidden") {
        document.querySelector("ytmusic-player-bar .toggle-player-page-button")?.click();
      }
    }
    active = value;
    document.documentElement.toggleAttribute("data-m24-media", active);
    if (button) {
      button.textContent = active ? "Exit media" : "Media only";
      button.setAttribute("aria-pressed", String(active));
      button.title = active ? "Exit media view (Escape)" : "Media-only view";
    }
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
    return { message: active ? "Media view on. Press Escape to return." : "Media view off." };
  }
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && active) {
      setActive(false);
    }
  }, true);
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender && chrome.runtime.id && sender.id && sender.id !== chrome.runtime.id) return;
    if (message && typeof message === "object" && message.action === "m24-toggle-media") respond(toggle());
  });
  function mount() {
    const controls = document.querySelector("ytmusic-player-bar .middle-controls-buttons");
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
    const menu = controls.querySelector("ytmusic-menu-renderer");
    if (menu) {
      if (menu.nextElementSibling !== button) menu.insertAdjacentElement("afterend", button);
    } else if (button.parentElement !== controls) controls.append(button);
  }
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; mount(); });
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
