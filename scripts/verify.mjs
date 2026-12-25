import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'extension');
const read = name => fs.readFileSync(path.join(dir, name), 'utf8');
const manifest = JSON.parse(read('manifest.json'));

// Manifest least-privilege and scope checks
assert.equal(manifest.manifest_version, 3);
assert.deepEqual(manifest.permissions, ['storage']);
assert.equal(manifest.content_scripts.length, 1);
assert.deepEqual(manifest.content_scripts[0].matches, ['https://music.youtube.com/*']);
assert(!manifest.background, 'No background service worker');
assert(!manifest.host_permissions, 'No host_permissions');
assert(!manifest.optional_permissions, 'No optional_permissions');
assert(!manifest.optional_host_permissions, 'No optional_host_permissions');
assert(!manifest.web_accessible_resources, 'No web_accessible_resources');
assert(!manifest.externally_connectable, 'No externally_connectable');
assert(!manifest.content_security_policy, 'Retain default MV3 CSP');

for (const resource of [
  ...manifest.content_scripts[0].css,
  ...manifest.content_scripts[0].js,
  manifest.action.default_popup,
  'popup.css',
  'popup.js'
]) {
  assert.ok(fs.existsSync(path.join(dir, resource)), `Missing extension resource: ${resource}`);
  assert.ok(read(resource).length > 0, `Empty extension resource: ${resource}`);
}

// JavaScript static syntax and security checks
for (const script of ['settings.js', 'theme.js', 'media.js', 'hud.js', 'popup.js']) {
  const code = read(script);
  new vm.Script(code, { filename: script });
  assert.doesNotMatch(
    code,
    /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|EventSource)\s*\(/,
    `${script}: must not make network requests`
  );
  assert.doesNotMatch(
    code,
    /\b(?:eval|Function)\s*\(/,
    `${script}: must not use dynamic code execution`
  );
  assert.doesNotMatch(
    code,
    /\b(?:innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b/,
    `${script}: must not use raw HTML injection sinks`
  );
}

// Popup HTML security and structure checks
const popupHtml = read('popup.html');
assert.doesNotMatch(popupHtml, /<script(?![^>]*\bsrc=)[^>]*>/i, 'popup.html must not contain inline scripts');
assert.doesNotMatch(popupHtml, /\son[a-z]+\s*=/i, 'popup.html must not contain inline event handlers');
assert.doesNotMatch(popupHtml, /<(?:script|link)[^>]+(?:src|href)=["']https?:/i, 'popup.html must not load remote scripts or styles');
for (const match of popupHtml.matchAll(/<a\b[^>]*target=["']_blank["'][^>]*>/gi)) {
  assert.match(match[0], /\brel=["'][^"']*\bnoopener\b[^"']*\bnoreferrer\b[^"']*["']/i, `External link must set rel="noopener noreferrer": ${match[0]}`);
}

// CSS structure, gating, and offline self-containment checks
for (const file of ['theme.css', 'popup.css']) {
  const source = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(source, /@keyframes\s+(?!m24-)/i, 'keyframes must be namespaced');
  // Keyframe steps are not selectors, so leave them out of the gating check.
  const css = source.replace(/@keyframes\s+m24-[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '');
  const stack = [];
  const pairs = { '}': '{', ')': '(', ']': '[' };
  for (const char of css.replace(/"[^"\n]*"|'[^'\n]*'/g, '""')) {
    if ('{(['.includes(char)) stack.push(char);
    if ('})]'.includes(char)) assert.equal(stack.pop(), pairs[char], `${file}: unbalanced CSS`);
  }
  assert.equal(stack.length, 0);
  assert.doesNotMatch(css, /@import|url\(/i, 'styles must be self-contained');
  assert.doesNotMatch(css, /@property\s+--(?!m24-)/i, 'registered properties must be namespaced');
  if (file === 'theme.css') {
    let hasHudMediaBackdrop = false;
    let hasHudTransparentPages = false;
    let hasMediaFillCover = false;
    for (const match of css.matchAll(/([^{}]+)\{/g)) {
      const selector = match[1].trim();
      const ruleBody = css.slice(match.index + match[0].length).split('}')[0];
      if (selector === 'html[data-m24] ytmusic-carousel-shelf-renderer') {
        assert.doesNotMatch(ruleBody, /--ytmusic-content-width\s*:/, 'native tile sizing must retain its original width variable');
      }
      if (selector.includes('data-m24-media') && selector.includes('ytmusic-player-bar')) {
        assert.doesNotMatch(ruleBody, /display\s*:\s*none/, 'media view must keep playback controls visible');
      }
      if (selector.includes('#m24-media-exit') || selector.includes('#m24-media-fill')) {
        assert.doesNotMatch(ruleBody, /cursor\s*:[^;]*!important/i, 'floating media buttons must not override the HUD cursor');
      }
      if (selector === 'html[data-m24-media], html[data-m24-media] body' || selector === 'html[data-m24-media] ytmusic-player-page') {
        assert.match(ruleBody, /var\(--m24-bg,\s*#000\)/, 'media-only backdrop must follow the active theme background');
      }
      if (selector === 'html[data-m24-media][data-m24-media-fill] ytmusic-player :is(video, #song-image img, #thumbnail img)') {
        hasMediaFillCover = true;
        assert.match(ruleBody, /object-fit\s*:\s*cover\b/, 'fill-window media mode must cover the full viewport');
      }
      if (selector === 'html[data-m24][data-m24-style="hud"][data-m24-media] #m24-hud') {
        hasHudMediaBackdrop = true;
        assert.match(ruleBody, /top\s*:\s*0\b/, 'HUD backdrop must span to the top edge in media-only view');
        assert.match(ruleBody, /left\s*:\s*0\b/, 'HUD backdrop must span to the left edge in media-only view');
        assert.match(ruleBody, /bottom\s*:\s*0\b/, 'HUD backdrop must span to the bottom edge in media-only view');
      }
      if (selector.startsWith('html[data-m24][data-m24-style="hud"]') && !selector.includes(':not([data-m24-media])') && selector.includes('ytmusic-player-page') && /background\s*:\s*transparent/i.test(ruleBody)) {
        hasHudTransparentPages = true;
      }
      assert.ok(selector.startsWith('html[data-m24]') || selector.startsWith('html[data-m24-media]') || selector.startsWith('@media'), `ungated theme rule: ${selector}`);
      assert.doesNotMatch(selector, /html(?:\[[^\]]*\]|:not\([^)]*\))*:has\(/, 'root :has() restyles the whole page on every change');
      if (selector.includes('.background-gradient')) {
        assert.doesNotMatch(ruleBody, /opacity\s*:|visibility\s*:|display\s*:/i, 'the gradient wrapper contains music content and must not be hidden');
      }
    }
    assert.ok(hasHudMediaBackdrop, 'HUD backdrop must expand to full viewport in media-only view');
    assert.ok(hasHudTransparentPages, 'HUD player page must stay transparent in media-only view');
    assert.ok(hasMediaFillCover, 'fill-window media mode must scale video and artwork with object-fit: cover');
  }
}

// Runtime preference, storage-area isolation, and startup race checks
let saved = { enabled: false, accent: 'cyan' };
let onChange;
const attrs = new Map();
const properties = new Map();
const rootAttributes = new Map();
const storage = {
  onChanged: { addListener: fn => { onChange = fn; } },
  local: {
    get: async defaults => ({ ...defaults, ...saved }),
    set: async values => { saved = { ...saved, ...values }; }
  }
};
const pageEvents = {};
const listenPage = (type, fn) => { pageEvents[type] = fn; };
let focused = true;
let pauseTimer = null;
let connectPopup;
const themeContext = vm.createContext({
  window: { addEventListener: listenPage },
  setTimeout: fn => { pauseTimer = fn; return 1; },
  clearTimeout: () => { pauseTimer = null; },
  document: { hidden: false, hasFocus: () => focused, addEventListener: listenPage, documentElement: {
    toggleAttribute: (key, value) => value ? attrs.set(key, '') : attrs.delete(key),
    setAttribute: (key, value) => { attrs.set(key, value); rootAttributes.set(key, value); },
    style: { setProperty: (key, value) => properties.set(key, value) }
  } }, location: { pathname: '/library' }, chrome: { storage, runtime: { onConnect: { addListener: fn => { connectPopup = fn; } } } }
});
vm.runInContext(read('settings.js'), themeContext);
assert.equal(themeContext.M24.normalize(null).enabled, true, 'null settings must normalize safely');
assert.equal(themeContext.M24.normalize(undefined).accent, 'red', 'undefined settings must normalize safely');
assert.equal(themeContext.M24.normalize({ accent: 'invalid' }).accent, 'red', 'unknown accent falls back to red');
for (const accentName of ['red', 'cyan', 'green', 'purple', 'amber']) {
  assert.equal(themeContext.M24.normalize({ accent: accentName }).accent, accentName, `accent ${accentName} supported`);
}
assert.equal(themeContext.M24.normalize(undefined).style, 'classic', 'the original style stays the default');
assert.equal(themeContext.M24.normalize({ style: 'hud' }).style, 'hud', 'HUD style supported');
assert.equal(themeContext.M24.normalize({ style: 'invalid' }).style, 'classic', 'unknown style falls back to classic');
assert.equal(themeContext.M24.normalize(undefined).mediaFill, false, 'fill window in media view defaults off');
assert.equal(themeContext.M24.normalize({ mediaFill: true }).mediaFill, true, 'fill window in media view normalizes true');
for (const id of ['enabled', 'saver', 'style', 'hudMotion', 'hudCursor', 'hudPause', 'accent', 'glow', 'shelfLegends', 'mediaFill', 'media-view', 'reset', 'reset-all', ...Object.keys(themeContext.M24.controls)]) {
  assert.ok(popupHtml.includes(`id="${id}"`), `popup.html missing control id="${id}"`);
}
vm.runInContext(read('theme.js'), themeContext);
const flush = () => new Promise(resolve => setImmediate(resolve));
await flush();
assert.equal(attrs.has('data-m24'), false, 'saved off preference must be restored');
assert.equal(attrs.get('data-m24-accent'), 'cyan');
assert.equal(attrs.has('data-m24-legends'), true, 'frame edge legends default on');
assert.equal(attrs.has('data-m24-media-fill'), false, 'fill window in media view defaults off on root');
assert.equal(attrs.get('data-m24-style'), 'classic');
assert.equal(rootAttributes.get('data-m24-view'), 'library');
saved = { enabled: true, accent: 'purple', shelfLegends: false, mediaFill: true, borderWidth: 3, radius: 6, fontSize: 15, headingSize: 22, glowStrength: 20 };
onChange({ enabled: {}, accent: {}, shelfLegends: {}, mediaFill: {}, borderWidth: {}, radius: {}, fontSize: {}, headingSize: {}, glowStrength: {} }, 'local');
await flush();
assert.equal(attrs.has('data-m24'), true, 'storage updates enable the theme without reload');
assert.equal(attrs.get('data-m24-accent'), 'purple', 'purple accent applies cleanly');
assert.equal(attrs.has('data-m24-legends'), false, 'frame edge legends toggle off cleanly');
assert.equal(attrs.has('data-m24-media-fill'), true, 'fill window in media view applies without reload');
assert.equal(properties.get('--m24-border-width'), '3px');
assert.equal(properties.get('--m24-radius'), '6px');
assert.equal(properties.get('--m24-font-size'), '15px');
assert.equal(properties.get('--m24-heading-size'), '22px');
assert.equal(properties.get('--m24-glow-size'), '20px');
saved = { enabled: false, accent: 'cyan' };
onChange({ enabled: {} }, 'sync');
await flush();
assert.equal(attrs.has('data-m24'), true, 'non-local storage areas must be ignored');
onChange({ enabled: {} }, 'local');
await flush();
assert.equal(attrs.has('data-m24'), false, 'storage updates disable the theme without reload');
saved = { enabled: true, accent: 'cyan', style: 'hud', hudCursor: false };
onChange({ style: {}, hudCursor: {} }, 'local');
await flush();
assert.equal(attrs.get('data-m24-style'), 'hud', 'HUD style applies without reload');
assert.equal(attrs.has('data-m24-hud-motion'), true);
assert.equal(attrs.has('data-m24-hud-cursor'), false, 'HUD cursor can be turned off separately');
assert.equal(attrs.has('data-m24-saver'), false, 'saving resources is off by default');
saved = { enabled: true, style: 'hud', glow: true, saver: true };
onChange({ saver: {} }, 'local');
await flush();
assert.equal(attrs.has('data-m24-saver'), true);
for (const name of ['data-m24-hud-motion', 'data-m24-hud-cursor', 'data-m24-glow']) assert.equal(attrs.has(name), false, `saving resources turns off ${name}`);
saved.saver = false;
onChange({ saver: {} }, 'local');
await flush();
for (const name of ['data-m24-hud-motion', 'data-m24-hud-cursor', 'data-m24-glow']) assert.equal(attrs.has(name), true, `${name} returns afterwards`);
// Pausing out of focus: opt-in, immediate when hidden, delayed when visible, held off by the popup
focused = false;
pageEvents.blur();
assert.equal(pauseTimer, null, 'pausing is off by default');
saved = { enabled: true, style: 'hud', hudPause: true };
focused = true;
onChange({ hudPause: {} }, 'local');
await flush();
assert.equal(attrs.has('data-m24-paused'), false, 'a focused page keeps moving');
focused = false;
pageEvents.blur();
assert.equal(attrs.has('data-m24-paused'), false, 'a brief focus loss does not pause');
pauseTimer();
assert.equal(attrs.has('data-m24-paused'), true, 'an unfocused page pauses');
let closePopup;
connectPopup({ name: 'other', onDisconnect: { addListener() { throw Error('unknown ports must be ignored'); } } });
connectPopup({ name: 'm24-popup', onDisconnect: { addListener: fn => { closePopup = fn; } } });
assert.equal(attrs.has('data-m24-paused'), false, 'the open popup keeps the page moving');
closePopup();
pauseTimer();
assert.equal(attrs.has('data-m24-paused'), true, 'closing the popup without returning to the page pauses');
focused = true;
pageEvents.focus();
assert.equal(attrs.has('data-m24-paused'), false, 'focus resumes at once');
themeContext.document.hidden = true;
pageEvents.visibilitychange();
assert.equal(attrs.has('data-m24-paused'), true, 'a hidden page pauses at once');
saved.hudPause = false;
onChange({ hudPause: {} }, 'local');
await flush();
assert.equal(attrs.has('data-m24-paused'), false, 'turning the option off resumes');
themeContext.document.hidden = false;
saved = { enabled: true, accent: 'red', queueWidth: 700, bottomGap: 40 };
onChange({ queueWidth: {}, bottomGap: {} }, 'local');
await flush();
assert.equal(properties.get('--m24-queue-width'), '700px');
assert.equal(properties.get('--m24-bottom-gap'), '40px');

// Startup race: delayed initial read must not overwrite a newer preference change
let resolveInitial;
let raceOnChange;
const raceAttrs = new Map();
const raceContext = vm.createContext({
  window: { addEventListener() {} }, clearTimeout() {},
  document: { addEventListener() {}, documentElement: {
    toggleAttribute: (key, value) => value ? raceAttrs.set(key, '') : raceAttrs.delete(key),
    setAttribute: (key, value) => raceAttrs.set(key, value),
    style: { setProperty() {} }
  } },
  location: { pathname: '/' },
  chrome: { runtime: { onConnect: { addListener() {} } }, storage: {
    onChanged: { addListener: fn => { raceOnChange = fn; } },
    local: {
      get: (() => {
        let calls = 0;
        return () => ++calls === 1
          ? new Promise(resolve => { resolveInitial = resolve; })
          : Promise.resolve({ enabled: false, accent: 'cyan' });
      })()
    }
  } }
});
vm.runInContext(read('settings.js'), raceContext);
vm.runInContext(read('theme.js'), raceContext);
raceOnChange({ enabled: {} }, 'local');
await flush();
assert.equal(raceAttrs.has('data-m24'), false);
resolveInitial({ enabled: true, accent: 'red' });
await flush();
assert.equal(raceAttrs.has('data-m24'), false, 'delayed initial read must not overwrite a newer preference');

// Popup behavior and error handling checks
saved = { enabled: false, accent: 'cyan', borderWidth: 3 };
const popupAttrs = new Map();
const ids = ['enabled', 'saver', 'style', 'hudMotion', 'hudCursor', 'hudPause', 'accent', 'glow', 'shelfLegends', 'mediaFill', 'media-view', 'settings', 'status', 'reset', 'reset-all', ...Object.keys(themeContext.M24.controls).flatMap(key => [key, key + 'Value'])];
const elements = Object.fromEntries(ids.map(id => [id, { disabled: false, addEventListener(type, fn) { this[type] = fn; } }]));
const popupContext = vm.createContext({
  document: {
    documentElement: { setAttribute: (key, value) => popupAttrs.set(key, value) },
    getElementById: id => elements[id]
  },
  chrome: { storage }
});
vm.runInContext(read('settings.js'), popupContext);
vm.runInContext(read('popup.js'), popupContext);
await flush();
assert.equal(elements.enabled.checked, false);
assert.equal(elements.accent.value, 'cyan');
assert.equal(popupAttrs.get('data-p24-accent'), 'cyan');
assert.equal(elements.settings.disabled, false);
elements.enabled.checked = true;
elements.accent.value = 'green';
await elements.enabled.change();
assert.equal(saved.enabled, true);
assert.equal(saved.accent, 'green');
assert.equal(popupAttrs.get('data-p24-accent'), 'green');
assert.match(elements.status.textContent, /saved/i);
assert.equal(elements.hudCursor.disabled, true, 'HUD options are unavailable in the classic style');
elements.style.value = 'hud';
elements.hudMotion.checked = false;
await elements.style.change();
assert.equal(saved.style, 'hud');
assert.equal(saved.hudMotion, false);
assert.equal(elements.hudCursor.disabled, false);
assert.equal(popupAttrs.get('data-p24-style'), 'hud');
elements.glow.checked = true;
await elements.glow.change();
assert.equal(saved.glow, true);
onChange({ glow: {} }, 'local');
await flush();
assert.equal(attrs.has('data-m24-glow'), true);
elements.hudCursor.checked = true;
elements.saver.checked = true;
await elements.saver.change();
assert.equal(saved.saver, true);
assert.ok(elements.hudMotion.disabled && elements.hudCursor.disabled && elements.glow.disabled, 'overridden options are unavailable while saving resources');
assert.ok(saved.glow && saved.hudCursor, 'saving resources keeps the overridden choices');
elements.saver.checked = false;
await elements.saver.change();
assert.ok(!elements.hudMotion.disabled && !elements.hudCursor.disabled && !elements.glow.disabled);
elements.queueWidth.value = '800';
await elements.queueWidth.input();
assert.equal(saved.queueWidth, 800);
assert.equal(elements.queueWidthValue.textContent, '800px');
elements.borderWidth.value = '0';
await elements.borderWidth.input();
assert.equal(saved.borderWidth, 0);
assert.equal(elements.borderWidthValue.textContent, '0px (hidden)');
elements.mediaHideDelay.value = '4';
await elements.mediaHideDelay.input();
assert.equal(saved.mediaHideDelay, 4);
assert.equal(elements.mediaHideDelayValue.textContent, '4s');
elements.mediaFill.checked = true;
await elements.mediaFill.change();
assert.equal(saved.mediaFill, true, 'popup saves fill window in media view');
await elements.reset.click();
assert.equal(saved.queueWidth, 520);
assert.equal(saved.enabled, true, 'reset layout preserves enabled state');
assert.equal(saved.accent, 'green', 'reset layout preserves accent');
assert.equal(saved.style, 'hud', 'reset layout preserves style');
assert.equal(saved.borderWidth, 0, 'reset layout preserves style preferences');
assert.equal(saved.mediaFill, true, 'reset layout preserves media fill preference');
await elements['reset-all'].click();
assert.equal(saved.accent, 'red', 'reset all restores default accent');
assert.equal(saved.style, 'classic', 'reset all restores the classic style');
assert.equal(saved.borderWidth, 2, 'reset all restores default border width');
assert.equal(saved.mediaHideDelay, 2, 'reset all restores default media hide delay');
assert.equal(saved.mediaFill, false, 'reset all restores default media fill off');
assert.equal(themeContext.M24.normalize({ queueWidth: 99999 }).queueWidth, 900);
assert.equal(themeContext.M24.normalize({ spacing: 'invalid' }).spacing, 20);
assert.equal(themeContext.M24.normalize({ mediaHideDelay: 99 }).mediaHideDelay, 6);
storage.local.set = async () => { throw Error('test failure'); };
await elements.accent.change();
assert.match(elements.status.textContent, /Could not save/);
assert.equal(elements.settings.disabled, false);

// Media-only view, zoom-proof Exit media button, hover-reveal controls, and sender validation checks
const mediaAttrs = new Map();
const handlers = {};
const rootHandlers = {};
const winHandlers = {};
const bodyChildren = [];
let mediaAvailable = false;
let messageHandler;
let mediaStorageChanged;
let mountedButton;
let resizeCount = 0;
let expandCount = 0;
let blurCount = 0;
let scheduledHide = null;
let lastDelay = 0;
let timerId = 0;
let middleVisible = true;
let mediaStorageSaved = null;
const menuAnchor = { nextElementSibling: null, insertAdjacentElement(where, button) { assert.equal(where, 'afterend'); this.nextElementSibling = button; mountedButton = button; } };
const mediaControls = { querySelector: () => menuAnchor, append: () => { throw Error('button should be anchored next to the menu'); } };
const rightControls = { querySelector: () => null, append: btn => { btn.parentElement = rightControls; mountedButton = btn; } };
const mockBody = {
  append: el => { el.parentElement = mockBody; if (!bodyChildren.includes(el)) bodyChildren.push(el); }
};
const mediaContext = vm.createContext({
  document: {
    readyState: 'complete',
    activeElement: { blur: () => { blurCount++; } },
    body: mockBody,
    documentElement: {
      toggleAttribute: (key, value) => value ? mediaAttrs.set(key, '') : mediaAttrs.delete(key),
      addEventListener: (type, fn) => { rootHandlers[type] = fn; }
    },
    querySelector: selector => {
      if (selector.includes('.middle-controls-buttons')) return mediaControls;
      if (selector.includes('.right-controls-buttons')) return rightControls;
      if (selector === 'ytmusic-player-page') return {};
      if (selector.includes('.toggle-player-page-button')) return { click: () => { expandCount++; } };
      return selector.includes('video') && mediaAvailable ? { currentSrc: 'fixture-video' } : null;
    },
    createElement: () => ({
      children: [],
      attrs: {},
      setAttribute(name, value) { this.attrs[name] = value; },
      append(...nodes) { for (const node of nodes) { node.parentElement = this; this.children.push(node); } },
      addEventListener(type, fn) { this[type] = fn; },
      remove() {
        const idx = bodyChildren.indexOf(this);
        if (idx !== -1) bodyChildren.splice(idx, 1);
        this.parentElement = null;
      }
    }),
    addEventListener: (type, fn) => { handlers[type] = fn; }
  },
  getComputedStyle: el => (
    el === mediaControls ? { display: middleVisible ? 'flex' : 'none', visibility: 'visible' } :
    el === rightControls ? { display: 'flex', visibility: 'visible' } :
    { visibility: 'hidden' }
  ),
  requestAnimationFrame: callback => callback(),
  setTimeout: (fn, delay) => { scheduledHide = fn; lastDelay = delay; return ++timerId; },
  clearTimeout: () => { scheduledHide = null; },
  window: {
    dispatchEvent: () => { resizeCount++; },
    addEventListener: (type, fn) => { winHandlers[type] = fn; }
  },
  Event: class { constructor(type) { this.type = type; } },
  MutationObserver: class { constructor(callback) { this.callback = callback; } observe() {} },
  chrome: {
    storage: {
      local: {
        get: async () => ({ mediaHideDelay: 2, mediaFill: false }),
        set: async values => { mediaStorageSaved = values; }
      },
      onChanged: { addListener: fn => { mediaStorageChanged = fn; } }
    },
    runtime: { id: 'm24-test-ext', onMessage: { addListener: fn => { messageHandler = fn; } } }
  }
});
vm.runInContext(read('settings.js'), mediaContext);
vm.runInContext(read('media.js'), mediaContext);
assert.equal(mountedButton.id, 'm24-player-media');
messageHandler(null, { id: 'm24-test-ext' }, () => { throw Error('null message must be ignored'); });
messageHandler({ action: 'm24-toggle-media' }, { id: 'other-extension' }, () => { throw Error('mismatched sender.id must be rejected'); });
messageHandler({ action: 'm24-toggle-media' }, { id: 'm24-test-ext' }, () => {});
assert.equal(mediaAttrs.has('data-m24-media'), false, 'empty player cannot enter media-only mode');
mediaAvailable = true;
messageHandler({ action: 'm24-toggle-media' }, { id: 'm24-test-ext' }, () => {});
assert.equal(mediaAttrs.has('data-m24-media'), true);
assert.equal(mediaAttrs.has('data-m24-media-ui'), false, 'entering media-only mode hides UI immediately');
assert.equal(blurCount, 1, 'entering media-only mode blurs click focus so controls do not stay stuck');
assert.equal(expandCount, 1, 'entering media view opens the native player if collapsed');
assert.equal(mountedButton.textContent, 'Exit media');
assert.equal(bodyChildren.length, 1, 'zoom-proof floating media actions container is mounted on document.body');
assert.equal(bodyChildren[0].id, 'm24-media-actions');
const [floatingFill, floatingExit] = bodyChildren[0].children;
assert.equal(floatingFill.id, 'm24-media-fill');
assert.equal(floatingFill.textContent, 'Fill window');
assert.equal(floatingExit.id, 'm24-media-exit');
middleVisible = false;
winHandlers.resize();
assert.equal(mountedButton.parentElement, rightControls, 'player-bar button falls back to visible right controls on narrow/zoomed layout');
assert.equal(bodyChildren[0].id, 'm24-media-actions', 'floating media actions remain mounted across zoom/resize');
const resizeBeforeFill = resizeCount;
floatingFill.click({ stopPropagation() {} });
assert.equal(mediaAttrs.has('data-m24-media-fill'), true, 'floating Fill window button enables full-window media fill');
assert.equal(mediaStorageSaved?.mediaFill, true, 'floating Fill window button persists mediaFill preference');
assert.equal(floatingFill.textContent, 'Fit window', 'floating Fill window button updates label when active');
assert.equal(floatingFill.attrs['aria-pressed'], 'true');
assert.ok(resizeCount > resizeBeforeFill, 'toggling fill window notifies the native player to resize');
mediaStorageChanged({ mediaHideDelay: { newValue: 4 }, mediaFill: { newValue: false } }, 'local');
assert.equal(mediaAttrs.has('data-m24-media-fill'), false, 'storage update toggles mediaFill off live');
assert.equal(floatingFill.textContent, 'Fill window', 'storage update syncs floating Fill window button label');
handlers.mousemove({ target: { closest: () => null } });
assert.equal(mediaAttrs.has('data-m24-media-ui'), true, 'moving cursor onto media reveals controls');
assert.equal(lastDelay, 4000, 'configurable media auto-hide delay updates live');
assert.equal(typeof scheduledHide, 'function', 'idle timer is scheduled when cursor is over media');
handlers.mousemove({ target: { closest: () => ({}) } });
assert.equal(mediaAttrs.has('data-m24-media-ui'), true, 'hovering over controls keeps them revealed');
assert.equal(scheduledHide, null, 'moving cursor onto controls cancels pending auto-hide timer');
handlers.mousemove({ target: { closest: () => null } });
assert.equal(typeof scheduledHide, 'function', 'moving back off controls schedules idle auto-hide');
const fireHide = scheduledHide;
scheduledHide = null;
fireHide();
assert.equal(mediaAttrs.has('data-m24-media-ui'), false, 'controls hide after idle timeout');
rootHandlers.mouseleave();
assert.equal(mediaAttrs.has('data-m24-media-ui'), false, 'moving cursor out of window hides controls immediately');
handlers.mousemove({ target: { closest: () => null } });
assert.equal(mediaAttrs.has('data-m24-media-ui'), true);
winHandlers.blur();
assert.equal(mediaAttrs.has('data-m24-media-ui'), false, 'window blur hides controls immediately');
floatingExit.click({ stopPropagation() {} });
assert.equal(mediaAttrs.has('data-m24-media'), false, 'floating Exit media button exits media-only view');
assert.equal(bodyChildren.length, 0, 'floating media actions are removed when exiting media-only view');
let mediaResponse;
messageHandler({ action: 'm24-toggle-media' }, { id: 'm24-test-ext' }, value => { mediaResponse = value; });
assert.equal(mediaAttrs.has('data-m24-media'), true, 'popup message toggles media view');
assert.match(mediaResponse.message, /on/);
handlers.keydown({ key: 'Escape' });
assert.equal(mediaAttrs.has('data-m24-media'), false, 'Escape restores the interface');
assert.equal(mediaAttrs.has('data-m24-media-ui'), false, 'Escape clears hover-UI state');
mountedButton.click({ stopPropagation() {} });
assert.equal(mediaAttrs.has('data-m24-media'), true, 'player-bar button enters media mode');
assert.ok(resizeCount > 0, 'native player receives a resize after layout changes');

// HUD lifecycle: mounts only for the HUD style, stays active in media view, and cleans up fully
const hudAttrs = new Map([['data-m24', ''], ['data-m24-style', 'classic'], ['data-m24-hud-motion', ''], ['data-m24-hud-cursor', '']]);
const hudBody = [];
const hudProperties = new Map();
const timers = new Map();
const hudListeners = new Map();
const frames = new Map();
let frameId = 0;
const animations = new Set();
const pageObservers = new Set();
const page = { 'ytmusic-app': new Set(['is-guide-persistent']), 'ytmusic-app-layout': new Set(['player-visible']) };
let pageReady = false;
let syncHud;
let resizeHud;
const drawing = new Proxy({}, {
  get: (target, key) => key in target ? target[key] : key.startsWith?.('create') ? () => ({ addColorStop() {} }) : () => {},
  set: (target, key, value) => { target[key] = key === 'fillStyle' && value === '' ? '#000000' : value; return true; }
});
const hudElement = () => ({
  style: {}, classes: new Set(),
  classList: { add() {}, remove() {}, toggle() {} },
  marks: new Set(),
  toggleAttribute(key, value) { value ? this.marks.add(key) : this.marks.delete(key); },
  setAttribute() {}, append(...nodes) { this.children = nodes; }, replaceChildren() { this.children = []; },
  animate() { const animation = { paused: false, pause() { this.paused = true; }, play() { this.paused = false; }, cancel: () => animations.delete(animation) }; animations.add(animation); return animation; }, contains: () => true, getContext: () => drawing,
  toDataURL: () => 'data:image/png;base64,', transferControlToOffscreen() { return { getContext: this.getContext }; },
  getBoundingClientRect: () => ({ left: 72, top: 64, width: 1200, height: 760 }),
  remove() { hudBody.splice(hudBody.indexOf(this), 1); }
});
const listen = {
  addEventListener: (type, fn) => hudListeners.set(fn, type),
  removeEventListener: (type, fn) => hudListeners.delete(fn)
};
const fire = (type, event) => { for (const [fn, name] of [...hudListeners]) if (name === type) fn(event); };
const hudContext = vm.createContext({
  document: {
    ...listen, fullscreenElement: null,
    querySelector: name => pageReady ? { hasAttribute: key => page[name].has(key) } : null,
    body: { append: (...nodes) => hudBody.push(...nodes) },
    documentElement: {
      ...listen,
      style: { setProperty: (key, value) => hudProperties.set(key, value) },
      hasAttribute: key => hudAttrs.has(key),
      getAttribute: key => hudAttrs.get(key) ?? null,
      toggleAttribute: (key, value) => value ? hudAttrs.set(key, '') : hudAttrs.delete(key)
    },
    createElement: hudElement, createElementNS: hudElement
  },
  window: { ...listen, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 900 },
  matchMedia: query => ({ matches: !query.includes('reduced'), addEventListener() {} }),
  getComputedStyle: () => ({ getPropertyValue: () => '#79c7d6' }),
  performance: { now: () => 0 },
  requestAnimationFrame: fn => { frames.set(++frameId, fn); return frameId; },
  cancelAnimationFrame: id => frames.delete(id),
  setTimeout: fn => { timers.set(++frameId, fn); return frameId; },
  clearTimeout: id => timers.delete(id),
  MutationObserver: class { constructor(fn) { this.fn = fn; } observe(node) { if (node === hudContext.document.documentElement) syncHud = this.fn; else pageObservers.add(this); } disconnect() { pageObservers.delete(this); } },
  ResizeObserver: class { constructor(fn) { resizeHud = fn; } observe() {} disconnect() {} }
});
const runTimers = () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()); };
const runFrame = now => { runTimers(); const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(now)); };
vm.runInContext(read('hud.js'), hudContext);
assert.equal(hudBody.length, 0, 'classic style must not mount the HUD');
assert.equal(hudListeners.size, 0, 'classic style must not listen to the pointer');
hudAttrs.set('data-m24-style', 'hud');
syncHud();
assert.deepEqual(hudBody.map(node => node.id), ['m24-hud', 'm24-cursor']);
assert.equal(hudBody[0].marks.size, 0);
pageReady = true;
[...pageObservers][0].fn();
assert.deepEqual([...hudBody[0].marks], ['data-guide', 'data-player'], 'the backdrop follows the page once it is built');
page['ytmusic-app'].add('guide-collapsed');
[...pageObservers][0].fn();
assert.deepEqual([...hudBody[0].marks], ['data-player'], 'collapsing the guide widens the backdrop');
assert.equal(pageObservers.size, 1, 'only one page observer stays active');
resizeHud();
const startedAnimations = animations.size;
assert.ok(startedAnimations > 0, 'the backdrop starts its compositor animations');
resizeHud();
assert.equal(animations.size, startedAnimations, 'resizing replaces animations instead of adding more');
[...animations][1].onfinish(); // The first one is the endless light layer.
assert.equal(animations.size, startedAnimations, 'a finished beam is replaced by a new one');
assert.equal(frames.size, 0, 'the backdrop must not run a frame loop on the page');
assert.equal(hudAttrs.has('data-m24-cursor-live'), true, 'the arrow applies on mount, so the first move does not restyle the page');
assert.match(hudProperties.get('--m24-cursor'), /^image-set\(url\("data:image\/png.* 1x, .* 2x\) \d+ \d+, auto$/, 'the arrow is a native cursor image with a fallback');
const isHeld = () => [...animations].every(animation => animation.paused);
fire('scroll', {});
assert.ok(isHeld(), 'scrolling holds the lights');
assert.equal(animations.size, startedAnimations, 'scrolling keeps the lights in place');
runTimers();
assert.ok([...animations].every(animation => !animation.paused), 'the lights continue after scrolling');
assert.ok(startedAnimations <= 8, 'every animated element slows down page updates');
fire('pointermove', { clientX: 300, clientY: 300, target: { closest: () => null } });
assert.equal(hudAttrs.has('data-m24-cursor-live'), true);
fire('mouseleave', {});
assert.equal(hudAttrs.has('data-m24-cursor-live'), true, 'leaving the page must not restyle it');
hudContext.document.fullscreenElement = { contains: () => false };
fire('fullscreenchange', {});
assert.equal(hudAttrs.has('data-m24-cursor-live'), false, 'the native cursor returns in fullscreen');
hudContext.document.fullscreenElement = null;
fire('fullscreenchange', {});
assert.equal(hudAttrs.has('data-m24-cursor-live'), true, 'leaving fullscreen brings the arrow back');
hudAttrs.set('data-m24-paused', '');
syncHud();
assert.equal(animations.size, startedAnimations, 'pausing keeps the lights in place');
assert.ok(isHeld(), 'pausing stops every animation');
assert.equal(hudAttrs.has('data-m24-cursor-live'), true, 'pausing does not restyle the page');
runFrame(0); // Let the frame queued before the pause finish.
assert.equal(frames.size, 0, 'pausing leaves no frame loop');
fire('pointermove', { clientX: 310, clientY: 300, target: { closest: () => null } });
assert.equal(frames.size + timers.size, 0, 'a paused HUD ignores the pointer');
resizeHud();
fire('scroll', {});
runTimers();
assert.ok(isHeld(), 'scrolling while paused must not restart motion');
assert.ok(isHeld(), 'resizing while paused must not restart motion');
hudAttrs.delete('data-m24-paused');
syncHud();
assert.ok([...animations].every(animation => !animation.paused), 'focus resumes every animation');
fire('pointermove', { clientX: 300, clientY: 300, target: { closest: () => null } });
const motionLayer = hudBody[0].children.find(node => node.children?.length);
assert.ok(motionLayer, 'moving elements are present while animated');
hudAttrs.delete('data-m24-hud-motion');
syncHud();
assert.equal(motionLayer.children.length, 0, 'turning animation off removes the moving elements');
assert.equal(animations.size, 0, 'turning animation off cancels every animation');
for (let now = 0; now < 3000; now += 17) runFrame(now);
assert.equal(frames.size + timers.size, 0, 'an idle cursor schedules no frames');
fire('pointermove', { clientX: 320, clientY: 300, target: { closest: () => null } });
hudAttrs.set('data-m24-media', '');
syncHud();
assert.deepEqual(hudBody.map(node => node.id), ['m24-hud', 'm24-cursor'], 'media-only view keeps the HUD active');
assert.equal(hudAttrs.has('data-m24-cursor-live'), true, 'media-only view keeps the HUD cursor active');
hudAttrs.set('data-m24-hud-motion', '');
syncHud();
resizeHud();
assert.ok(animations.size > 0, 'media-only view animates the HUD backdrop');
hudAttrs.set('data-m24-media-fill', '');
syncHud();
assert.deepEqual(hudBody.map(node => node.id), ['m24-cursor'], 'full-window media fill pauses the hidden HUD backdrop while keeping the HUD cursor');
assert.equal(animations.size, 0, 'full-window media fill cancels hidden backdrop animations');
assert.equal(hudAttrs.has('data-m24-cursor-live'), true, 'full-window media fill keeps the HUD cursor live');
hudAttrs.delete('data-m24-media-fill');
syncHud();
assert.deepEqual(hudBody.map(node => node.id).sort(), ['m24-cursor', 'm24-hud'], 'returning to fit mode restores the HUD backdrop');
hudAttrs.set('data-m24-media-fill', '');
syncHud();
hudAttrs.delete('data-m24-media');
syncHud();
assert.deepEqual(hudBody.map(node => node.id).sort(), ['m24-cursor', 'm24-hud'], 'leaving media-only view restores the HUD backdrop even when fill preference stays on');
hudAttrs.delete('data-m24-media-fill');
syncHud();
hudAttrs.set('data-m24-style', 'classic');
syncHud();
assert.equal(hudBody.length, 0, 'switching to classic removes the HUD');
assert.equal(hudAttrs.has('data-m24-cursor-live'), false, 'switching to classic restores the native cursor');
assert.equal(hudListeners.size, 0, 'unmounting removes every listener');
assert.equal(pageObservers.size, 0, 'unmounting stops watching the page');
assert.equal(frames.size + timers.size, 0, 'unmounting cancels every frame');
hudAttrs.set('data-m24-style', 'hud');
syncHud();
resizeHud();
assert.ok(animations.size > 0);
hudAttrs.delete('data-m24');
syncHud();
assert.equal(animations.size, 0, 'disabling the theme cancels every animation');
assert.equal(hudBody.length, 0, 'disabling the theme removes the HUD');
assert.equal(hudAttrs.has('data-m24-cursor-live'), false, 'disabling the theme restores the native cursor');
assert.equal(hudListeners.size, 0, 'disabling the theme removes every listener');
assert.equal(pageObservers.size, 0, 'disabling the theme stops watching the page');
assert.equal(frames.size + timers.size, 0, 'disabling the theme cancels every frame');

console.log('PASS: manifest boundaries, static security checks, CSS structure, preferences, accents, style/layout controls, startup race, storage isolation, save errors, zoom-proof media-view handling, and HUD lifecycle.');
