(() => {
  "use strict";
  // HUD style: the illuminated grid backdrop and vector cursor. theme.js owns the
  // preferences; this file only follows the attributes it sets on the root element.
  const WATCHED = ["data-m24", "data-m24-style", "data-m24-accent", "data-m24-hud-motion", "data-m24-hud-cursor", "data-m24-paused", "data-m24-media", "data-m24-media-fill"];
  const INTERACTIVE = "a, button, input, select, textarea, [role='button'], [role='tab'], [role='menuitem'], [role='slider'], tp-yt-paper-tab, yt-icon-button, ytmusic-player-queue-item, ytmusic-two-row-item-renderer, ytmusic-guide-entry-renderer, ytmusic-av-toggle .song-button, ytmusic-av-toggle .video-button";
  const GRID = 48;
  const FRAME_MS = 1000 / 60;
  const root = document.documentElement;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  let accent = "121, 199, 214";

  function element(tag, id, className) {
    const node = document.createElement(tag);
    if (id) node.id = id;
    if (className) node.className = className;
    node.setAttribute("aria-hidden", "true");
    return node;
  }

  function fit(canvas, width, height, maxRatio = 2) {
    const ratio = Math.min(window.devicePixelRatio || 1, maxRatio);
    const context = canvas.getContext("2d");
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    return context;
  }

  // An offscreen canvas sends its frames straight to the GPU process. Drawing on a
  // normal one makes the browser rebuild this large page's layers on every frame.
  const direct = canvas => canvas.transferControlToOffscreen();

  // Every painted frame makes the browser update this large page too. Keeping a
  // short gap skips every other frame on fast displays and none at 60 Hz.
  function pacer(paint) {
    const GAP = 9;
    let timer = 0, frame = 0, painted = -GAP;
    function queue() {
      timer = 0;
      frame = requestAnimationFrame(now => {
        frame = 0;
        painted = performance.now();
        paint(now);
      });
    }
    return {
      request() {
        if (timer || frame) return;
        const wait = painted + GAP - performance.now();
        if (wait > 0) timer = setTimeout(queue, wait);
        else queue();
      },
      cancel() {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        timer = frame = 0;
      }
    };
  }

  // Assigning to fillStyle normalizes any CSS color, so edited accents work too.
  function readAccent() {
    const context = document.createElement("canvas").getContext("2d");
    context.fillStyle = getComputedStyle(root).getPropertyValue("--m24-accent").trim();
    const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(context.fillStyle);
    return hex ? hex.slice(1).map(part => parseInt(part, 16)).join(", ") : accent;
  }

  const rgba = alpha => `rgba(${accent}, ${alpha})`;

  const backdrop = (() => {
    let host, frame, topStrip, orbs, motionLayer, glow, observer, pageObserver;
    let left = 0, top = 0, width = 0, height = 0, animated = false;
    let paused = false, scrolling = false, held = false, scrollTimer = 0;
    const glowPacer = pacer(drawGlow);
    let glowX = -999, glowY = -999, pointerX = 0, pointerY = 0;

    function box(g, x, y, w, h) {
      g.fillStyle = "#121212";
      g.fillRect(x, y, w, h);
      g.strokeStyle = "#2b2b2b";
      g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }

    function bar(g, x, y, w, h) {
      g.fillStyle = "#262626";
      g.fillRect(x, y, w, h);
    }

    function light(g, x, y, size) {
      g.fillStyle = rgba(0.9);
      g.fillRect(x, y, size, size);
    }

    // Every piece is drawn at the top left and mirrored into the other corners.
    function mirrored(g, flipX, flipY, paint) {
      g.save();
      g.translate(flipX ? width : 0, flipY ? height : 0);
      g.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      paint(g, flipX !== flipY);
      g.restore();
    }

    function strip(g, alternate) {
      if (width < 760) return;
      box(g, 49, 14, 174, 28);
      light(g, 58, 23, 10);
      bar(g, 77, 22, 78, 12);
      bar(g, 163, 22, 48, 12);
      box(g, 231, 14, 105, 28);
      for (let i = 0; i < 12; i++) {
        if (alternate) {
          const size = 4 + ((i * 7) % 5) * 2;
          bar(g, 241 + i * 7, 34 - size, 4, size);
        } else {
          bar(g, 243 + i * 7, 23, 3, 3);
          bar(g, 243 + i * 7, 30, 3, 3);
        }
      }
      if (!alternate) light(g, 243, 23, 3);
      g.strokeStyle = "#333333";
      g.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        g.moveTo(357.5 + dx * 4, 28.5 + dy * 4);
        g.lineTo(357.5 + dx * 11, 28.5 + dy * 11);
      }
      g.stroke();
    }

    function rail(g, alternate) {
      g.strokeStyle = rgba(0.9);
      g.beginPath();
      g.moveTo(14.5, 24);
      g.lineTo(14.5, 14.5);
      g.lineTo(24, 14.5);
      g.stroke();
      bar(g, 22, 22, 13, 13);
      if (height >= 440) {
        box(g, 14, 50, 28, 134);
        light(g, 23, 59, 10);
        bar(g, 22, 78, 12, 52);
        bar(g, 22, 138, 12, 36);
      }
      if (height >= 640) {
        box(g, 14, 192, 28, 100);
        for (let i = 0; i < 12; i++) {
          if (alternate) {
            bar(g, 23, 202 + i * 7, 3, 3);
            bar(g, 30, 202 + i * 7, 3, 3);
          } else {
            const size = 5 + ((i * 5) % 4) * 3;
            bar(g, 35 - size, 201 + i * 7, size, 4);
          }
        }
        if (alternate) light(g, 23, 202, 3);
      }
    }

    function drawFrame() {
      const g = fit(frame, width, height);
      g.lineWidth = 1;
      g.strokeStyle = "rgba(255, 255, 255, 0.05)";
      g.beginPath();
      for (let x = GRID; x < width; x += GRID) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, height); }
      for (let y = GRID; y < height; y += GRID) { g.moveTo(0, y + 0.5); g.lineTo(width, y + 0.5); }
      g.stroke();
      // Phones have no spare margin for the side instruments; keep only the grid.
      const top = fit(topStrip, width, 56);
      if (width < 620) return;
      top.lineWidth = 1;
      for (const flipX of [false, true]) {
        mirrored(top, flipX, false, strip);
        mirrored(g, flipX, true, strip);
        mirrored(g, flipX, false, rail);
        mirrored(g, flipX, true, rail);
      }
    }

    // Script-started animations outlive their removed elements and would keep
    // ticking on the main thread, so every one is tracked and cancelled.
    const running = new Set();

    function animate(node, keyframes, options, next) {
      const animation = node.animate(keyframes, options);
      running.add(animation);
      if (held) animation.pause();
      animation.onfinish = () => {
        running.delete(animation);
        next?.();
        animation.cancel();
      };
    }

    function updateHold() {
      if (held === (paused || scrolling)) return;
      held = !held;
      for (const animation of running) held ? animation.pause() : animation.play();
    }

    // Moving lights make each page update slower, which shows as stutter while
    // scrolling. Hold them where they are until the scrolling stops.
    function onScroll() {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        scrolling = false;
        updateHold();
      }, 160);
      scrolling = true;
      updateHold();
    }

    function clearMotion() {
      for (const animation of running) animation.cancel();
      running.clear();
      motionLayer.replaceChildren();
      glowPacer.cancel();
      glow = undefined;
    }

    // Beams and particles are moved by the compositor, so an idle page stays idle.
    // Whenever the page does update, the browser also revisits every animated
    // element, so keep their number small.
    function launchBeam(beam, midway) {
      const horizontal = Math.random() > 0.45;
      const forward = Math.random() > 0.5;
      const length = 90 + Math.random() * 140;
      const extent = horizontal ? width : height;
      const lanes = Math.max(1, Math.floor((horizontal ? height : width) / GRID) - 1);
      const lane = (1 + Math.floor(Math.random() * lanes)) * GRID;
      const turn = (horizontal ? 0 : 90) + (forward ? 0 : 180);
      const at = along => `translate(${horizontal ? along : lane}px, ${horizontal ? lane : along}px) rotate(${turn}deg)`;
      beam.style.width = `${length}px`;
      beam.style.opacity = 0.35 + Math.random() * 0.45;
      // The beam turns around its tail, so it starts and ends fully out of view.
      const from = forward ? -length : extent + length;
      const to = forward ? extent : 0;
      const duration = Math.abs(to - from) / (96 + Math.random() * 144) * 1000;
      animate(beam, { transform: [at(from), at(to)] }, { duration, delay: midway ? -Math.random() * duration : 0, fill: "both" }, () => launchBeam(beam, false));
    }

    // Particles share two drifting sheets: animating each one separately costs a
    // style update per particle on every frame. A sheet repeats itself after one
    // backdrop height, so its loop has no visible seam.
    function launchParticles(sheet, count, speed) {
      sheet.style.width = `${width}px`;
      sheet.style.height = `${height * 2}px`;
      const g = fit(sheet, width, height * 2, 1);
      for (let i = 0; i < count; i++) {
        const x = Math.random() * width;
        const y = Math.random() * height;
        const size = 1.2 + Math.random() * 1.8;
        g.fillStyle = rgba(0.3 + Math.random() * 0.7);
        g.fillRect(x, y, size, size);
        g.fillRect(x, y + height, size, size);
      }
      animate(sheet, { transform: ["translateY(0)", `translateY(${-height}px)`] }, { duration: height / speed * 1000, iterations: Infinity });
    }

    function populate() {
      clearMotion();
      if (!animated || !width || !height) return;
      const beams = Array.from({ length: 4 }, () => element("div", "", "m24-hud-beam"));
      const particles = [element("canvas", "", "m24-hud-particles"), element("canvas", "", "m24-hud-particles")];
      const glowCanvas = element("canvas", "", "m24-hud-glow");
      // The light is a soft blur, so a quarter of the resolution looks the same.
      glow = fit(direct(glowCanvas), width, height, 0.25);
      motionLayer.append(glowCanvas, ...beams, ...particles);
      // The offset keeps the lights from jumping back when the window is resized.
      animate(orbs, [
        { transform: "translate(-6%, -4%)", easing: "ease-in-out" },
        { transform: "translate(5%, 1%) scale(1.08)", easing: "ease-in-out" },
        { transform: "translate(-1%, 7%) scale(0.97)" }
      ], { duration: 19000, delay: -performance.now(), iterations: Infinity, direction: "alternate" });
      for (const beam of beams) launchBeam(beam, true);
      launchParticles(particles[0], 20, 13);
      launchParticles(particles[1], 16, 24);
    }

    function resize() {
      const bounds = host.getBoundingClientRect();
      left = bounds.left;
      top = bounds.top;
      width = bounds.width;
      height = bounds.height;
      if (!width || !height) return;
      drawFrame();
      populate();
    }

    function onPointer(event) {
      pointerX = event.clientX - left;
      pointerY = event.clientY - top;
      if (glow && !paused) glowPacer.request();
    }

    // Only the last spot is cleared.
    function drawGlow() {
      glow.clearRect(glowX - 241, glowY - 241, 482, 482);
      glowX = pointerX;
      glowY = pointerY;
      const light = glow.createRadialGradient(glowX, glowY, 0, glowX, glowY, 240);
      light.addColorStop(0, rgba(0.12));
      light.addColorStop(0.5, rgba(0.04));
      light.addColorStop(1, rgba(0));
      glow.fillStyle = light;
      glow.fillRect(glowX - 240, glowY - 240, 480, 480);
    }

    function followPage() {
      const app = document.querySelector("ytmusic-app");
      const layout = document.querySelector("ytmusic-app-layout");
      host.toggleAttribute("data-guide", Boolean(app?.hasAttribute("is-guide-persistent") && !app.hasAttribute("guide-collapsed")));
      host.toggleAttribute("data-player", Boolean(layout?.hasAttribute("player-visible")));
      host.toggleAttribute("data-player-page", Boolean(layout?.hasAttribute("player-page-open")));
      return app && layout;
    }

    // Watch only the few attributes that move the backdrop. Until YouTube Music
    // has built its layout, wait for it to appear.
    function watchPage() {
      pageObserver?.disconnect();
      if (followPage()) {
        pageObserver = new MutationObserver(followPage);
        const attributeFilter = ["is-guide-persistent", "guide-collapsed", "player-visible", "player-page-open"];
        for (const name of ["ytmusic-app", "ytmusic-app-layout"]) pageObserver.observe(document.querySelector(name), { attributes: true, attributeFilter });
      } else {
        pageObserver = new MutationObserver(() => { if (document.querySelector("ytmusic-app-layout")) watchPage(); });
        pageObserver.observe(document.body, { childList: true, subtree: true });
      }
    }

    function mount() {
      host = element("div", "m24-hud");
      frame = element("canvas");
      topStrip = element("canvas", "", "m24-hud-top");
      orbs = element("div", "", "m24-hud-orbs");
      motionLayer = element("div");
      host.append(frame, topStrip, orbs, motionLayer, element("div", "", "m24-hud-scrim"));
      document.body.append(host);
      watchPage();
      // The stylesheet sizes the host around the guide and player bar.
      observer = new ResizeObserver(resize);
      observer.observe(host);
      window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    }

    function unmount() {
      if (!host) return;
      observer.disconnect();
      pageObserver.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onScroll, { capture: true });
      clearTimeout(scrollTimer);
      scrolling = false;
      updateHold();
      clearMotion();
      host.remove();
      host = frame = topStrip = orbs = motionLayer = observer = pageObserver = undefined;
      width = height = 0;
    }

    return {
      sync(enabled, motion, recolor, pause) {
        paused = pause;
        updateHold();
        if (!enabled) return unmount();
        const changed = animated !== motion;
        animated = motion;
        if (!host) return mount();
        if (recolor && width && height) drawFrame();
        if (changed || recolor) populate();
      }
    };
  })();

  // The arrow is a native cursor image, so it never lags behind a busy page. Only
  // the effects around it are painted.
  const cursor = (() => {
    const MAX_TRAIL = 26;
    // Browsers drop cursor images over 32px near the window edges.
    const SPRITE = 32;
    const INSET = 2;
    const OUTLINE = [[2, 2], [2, 24], [8.5, 18.2], [13, 26], [16.4, 24.2], [11.9, 16.5], [21, 16.5]];
    const SHINE = [[4.5, 6.2], [4.5, 18.4], [8.4, 14.8], [15.2, 14.8]];
    let canvas, surface, context, image, paused = false;
    const effects = pacer(render);
    let running = false, last = 0, visible = false, hovering = false;
    let x = 0, y = 0, lagX = 0, lagY = 0, focus = 0;
    let trail = [], sparks = [], ripples = [];

    function trace(g, points) {
      g.beginPath();
      for (const [px, py] of points) g.lineTo(px, py);
      g.closePath();
    }

    function paintArrow(ratio) {
      const sprite = document.createElement("canvas");
      sprite.width = sprite.height = SPRITE * ratio;
      const g = sprite.getContext("2d");
      // 26px arrow in a 28-unit drawing.
      const scale = ratio * 26 / 28;
      g.setTransform(scale, 0, 0, scale, INSET * ratio, INSET * ratio);
      g.lineWidth = 1.8;
      g.strokeStyle = rgba(1);
      g.fillStyle = "#0c0c0c";
      g.shadowColor = rgba(0.75);
      g.shadowBlur = 4 * ratio;
      trace(g, OUTLINE);
      g.fill();
      g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = rgba(0.26);
      trace(g, SHINE);
      g.fill();
      return `url("${sprite.toDataURL()}") ${ratio}x`;
    }

    function paintImage() {
      const tip = Math.round(INSET + 2 * 26 / 28);
      image = `image-set(${paintArrow(1)}, ${paintArrow(2)}) ${tip} ${tip}, auto`;
      root.style.setProperty("--m24-cursor", image);
    }

    function resize() {
      context = fit(surface, window.innerWidth, window.innerHeight);
      if (visible) wake();
    }

    // Switching the cursor image restyles the whole page, so it follows only the
    // settings and fullscreen, never the pointer.
    function setLive(live) {
      if (root.hasAttribute("data-m24-cursor-live") !== live) root.toggleAttribute("data-m24-cursor-live", live);
    }

    function hide() {
      if (!visible) return;
      visible = hovering = false;
      wake();
    }

    function onFullscreen() {
      const fullscreen = document.fullscreenElement;
      const covered = Boolean(fullscreen && !fullscreen.contains(canvas));
      if (covered) hide();
      setLive(!covered);
    }

    function wake() {
      if (running || paused) return;
      running = true;
      last = performance.now();
      effects.request();
    }

    function onMove(event) {
      if (paused) return;
      const fullscreen = document.fullscreenElement;
      if (event.pointerType === "touch" || event.target?.tagName === "IFRAME" || (fullscreen && !fullscreen.contains(canvas))) return hide();
      const travelled = visible ? Math.hypot(event.clientX - x, event.clientY - y) : 0;
      x = event.clientX;
      y = event.clientY;
      if (!visible) {
        lagX = x;
        lagY = y;
        trail = [];
        visible = true;
      }
      trail.push({ x: x + 2, y: y + 2, life: 1 });
      if (trail.length > MAX_TRAIL) trail.shift();
      if (travelled > 8 && sparks.length < 36) {
        sparks.push({
          x: x + 2 + (Math.random() - 0.5) * 4,
          y: y + 2 + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 1.1,
          vy: (Math.random() - 0.5) * 1.1,
          size: 1.5 + Math.random() * 1.8,
          life: 1
        });
      }
      wake();
    }

    function onOver(event) {
      const over = Boolean(event.target?.closest?.(INTERACTIVE));
      if (over === hovering) return;
      hovering = over;
      wake();
    }

    function onDown() {
      if (visible) ripples.push({ x: x + 2, y: y + 2, radius: 4, life: 1 });
      wake();
    }

    function stroke(from, to, style, lineWidth) {
      context.strokeStyle = style;
      context.lineWidth = lineWidth;
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
    }

    function square(centerX, centerY, half, alpha, lineWidth) {
      context.strokeStyle = rgba(alpha.toFixed(3));
      context.lineWidth = lineWidth;
      context.strokeRect(centerX - half, centerY - half, half * 2, half * 2);
    }

    function render(now) {
      const step = Math.min(Math.max(now - last, 0), 50) / FRAME_MS;
      last = now;
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const ease = 1 - Math.pow(0.78, step);
      const targetFocus = visible && hovering ? 1 : 0;
      lagX += (x - lagX) * ease;
      lagY += (y - lagY) * ease;
      focus += (targetFocus - focus) * ease;

      for (const point of trail) point.life -= 0.055 * step;
      trail = trail.filter(point => point.life > 0);
      context.lineCap = context.lineJoin = "round";
      for (let i = 1; i < trail.length; i++) {
        const taper = i / trail.length;
        const alpha = taper * trail[i].life;
        stroke(trail[i - 1], trail[i], rgba((alpha * 0.26).toFixed(3)), Math.max(1, taper * 10));
        stroke(trail[i - 1], trail[i], rgba((alpha * 0.85).toFixed(3)), Math.max(0.8, taper * 3.2));
      }
      for (const spark of sparks) {
        spark.x += spark.vx * step;
        spark.y += spark.vy * step;
        spark.life -= 0.045 * step;
        context.fillStyle = rgba((Math.max(0, spark.life) * 0.85).toFixed(3));
        context.fillRect(spark.x, spark.y, spark.size, spark.size);
      }
      sparks = sparks.filter(spark => spark.life > 0);
      context.lineCap = "butt";
      context.lineJoin = "miter";
      for (const ripple of ripples) {
        ripple.radius += 2.6 * step;
        ripple.life -= 0.055 * step;
        square(ripple.x, ripple.y, ripple.radius, Math.max(0, ripple.life) * 0.85, 1.4);
      }
      ripples = ripples.filter(ripple => ripple.life > 0);
      if (focus > 0.01) square(lagX + 2, lagY + 2, 11 + focus * 4, focus * 0.9, 1);

      // Stop once everything has settled, so an idle pointer costs nothing.
      const settled = Math.abs(x - lagX) < 0.1 && Math.abs(y - lagY) < 0.1 && Math.abs(targetFocus - focus) < 0.01;
      const idle = settled && !trail.length && !sparks.length && !ripples.length;
      running = !idle;
      if (running) effects.request();
    }

    const listeners = [
      [window, "pointermove", onMove],
      [window, "pointerover", onOver],
      [window, "pointerdown", onDown],
      [window, "pointercancel", hide],
      [window, "dragstart", hide],
      [window, "resize", resize],
      [root, "mouseleave", hide],
      [document, "fullscreenchange", onFullscreen]
    ];

    function mount() {
      canvas = element("canvas", "m24-cursor");
      surface = direct(canvas);
      document.body.append(canvas);
      resize();
      for (const [target, type, handler] of listeners) target.addEventListener(type, handler, { passive: true });
      onFullscreen();
    }

    function clear() {
      effects.cancel();
      running = visible = hovering = false;
      focus = 0;
      trail = [];
      sparks = [];
      ripples = [];
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }

    function unmount() {
      if (!canvas) return;
      for (const [target, type, handler] of listeners) target.removeEventListener(type, handler);
      clear();
      setLive(false);
      canvas.remove();
      canvas = surface = context = undefined;
    }

    return {
      sync(enabled, recolor, pause) {
        paused = pause;
        if (!enabled) return unmount();
        if (!image || recolor) paintImage();
        if (!canvas) mount();
        else if (paused) clear();
        else if (recolor) wake();
      }
    };
  })();

  function sync() {
    if (!document.body) return;
    const enabled = root.hasAttribute("data-m24") && root.getAttribute("data-m24-style") === "hud";
    const mediaFilled = root.hasAttribute("data-m24-media") && root.hasAttribute("data-m24-media-fill");
    const previous = accent;
    if (enabled) accent = readAccent();
    const motion = root.hasAttribute("data-m24-hud-motion") && !reducedMotion.matches;
    const paused = root.hasAttribute("data-m24-paused");
    backdrop.sync(enabled && !mediaFilled, motion, accent !== previous, paused);
    cursor.sync(enabled && root.hasAttribute("data-m24-hud-cursor") && finePointer.matches && !reducedMotion.matches, accent !== previous, paused);
  }

  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: WATCHED });
  reducedMotion.addEventListener("change", sync);
  finePointer.addEventListener("change", sync);
  if (document.body) sync();
  else document.addEventListener("DOMContentLoaded", sync, { once: true });
})();
