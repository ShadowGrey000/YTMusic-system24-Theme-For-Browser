(() => {
  "use strict";
  const accents = ["red", "cyan", "green", "purple", "amber"];
  const styles = ["classic", "hud"];
  const controls = {
    borderWidth: { min: 0, max: 4, value: 2, unit: "px", css: "--m24-border-width", group: "style" },
    radius: { min: 0, max: 16, value: 0, unit: "px", css: "--m24-radius", group: "style" },
    fontSize: { min: 11, max: 18, value: 13, unit: "px", css: "--m24-font-size", group: "style" },
    headingSize: { min: 14, max: 26, value: 18, unit: "px", css: "--m24-heading-size", group: "style" },
    glowStrength: { min: 4, max: 28, value: 12, unit: "px", css: "--m24-glow-size", group: "style" },
    mediaHideDelay: { min: 1, max: 6, value: 2, unit: "s", css: null, group: "style" },
    contentWidth: { min: 960, max: 2200, value: 1600, unit: "px", css: "--m24-content-width", group: "layout" },
    spacing: { min: 8, max: 32, value: 20, unit: "px", css: "--m24-spacing", group: "layout" },
    queueWidth: { min: 300, max: 900, value: 520, unit: "px", css: "--m24-queue-width", group: "layout" },
    queueHeight: { min: 45, max: 95, value: 85, unit: "dvh", css: "--m24-queue-height", group: "layout" },
    bottomGap: { min: 12, max: 96, value: 24, unit: "px", css: "--m24-bottom-gap", group: "layout" },
    libraryColumns: { min: 4, max: 14, value: 9, unit: "", css: "--m24-library-columns", group: "layout" },
    libraryGap: { min: 8, max: 40, value: 18, unit: "px", css: "--m24-library-gap", group: "layout" },
    libraryTop: { min: 0, max: 80, value: 16, unit: "px", css: "--m24-library-top", group: "layout" }
  };
  const defaults = {
    enabled: true,
    saver: false,
    style: "classic",
    accent: "red",
    glow: false,
    shelfLegends: true,
    hudMotion: true,
    hudCursor: true,
    hudPause: false,
    mediaFill: false,
    ...Object.fromEntries(Object.entries(controls).map(([key, spec]) => [key, spec.value]))
  };
  function normalize(value) {
    const values = value && typeof value === "object" ? value : {};
    const result = {
      enabled: values.enabled !== false,
      saver: values.saver === true,
      style: styles.includes(values.style) ? values.style : "classic",
      accent: accents.includes(values.accent) ? values.accent : "red",
      glow: values.glow === true,
      shelfLegends: values.shelfLegends !== false,
      hudMotion: values.hudMotion !== false,
      hudCursor: values.hudCursor !== false,
      hudPause: values.hudPause === true,
      mediaFill: values.mediaFill === true
    };
    for (const [key, spec] of Object.entries(controls)) {
      const number = Number(values[key] ?? spec.value);
      result[key] = Number.isFinite(number) ? Math.max(spec.min, Math.min(spec.max, Math.round(number))) : spec.value;
    }
    return result;
  }
  globalThis.M24 = { accents, styles, controls, defaults, normalize };
})();
