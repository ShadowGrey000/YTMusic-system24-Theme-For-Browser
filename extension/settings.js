(() => {
  "use strict";
  const controls = {
    contentWidth: { min: 960, max: 2200, value: 1600, unit: "px", css: "--m24-content-width" },
    spacing: { min: 8, max: 32, value: 20, unit: "px", css: "--m24-spacing" },
    queueWidth: { min: 300, max: 900, value: 520, unit: "px", css: "--m24-queue-width" },
    queueHeight: { min: 45, max: 95, value: 85, unit: "dvh", css: "--m24-queue-height" },
    bottomGap: { min: 12, max: 96, value: 24, unit: "px", css: "--m24-bottom-gap" },
    libraryColumns: { min: 4, max: 14, value: 9, unit: "", css: "--m24-library-columns" },
    libraryGap: { min: 8, max: 40, value: 18, unit: "px", css: "--m24-library-gap" },
    libraryTop: { min: 0, max: 80, value: 16, unit: "px", css: "--m24-library-top" }
  };
  const defaults = { enabled: true, accent: "red", glow: false, ...Object.fromEntries(Object.entries(controls).map(([key, spec]) => [key, spec.value])) };
  function normalize(value) {
    const values = value && typeof value === "object" ? value : {};
    const result = { enabled: values.enabled !== false, accent: values.accent === "cyan" ? "cyan" : "red", glow: values.glow === true };
    for (const [key, spec] of Object.entries(controls)) {
      const value = Number(values[key] ?? spec.value);
      result[key] = Number.isFinite(value) ? Math.max(spec.min, Math.min(spec.max, Math.round(value))) : spec.value;
    }
    return result;
  }
  globalThis.M24 = { controls, defaults, normalize };
})();
