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
for (const script of ['settings.js', 'theme.js', 'media.js', 'popup.js']) {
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
  const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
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
    for (const match of css.matchAll(/([^{}]+)\{/g)) {
      const selector = match[1].trim();
      const ruleBody = css.slice(match.index + match[0].length).split('}')[0];
      if (selector === 'html[data-m24] ytmusic-carousel-shelf-renderer') {
        assert.doesNotMatch(ruleBody, /--ytmusic-content-width\s*:/, 'native tile sizing must retain its original width variable');
      }
      if (selector.includes('data-m24-media') && selector.includes('ytmusic-player-bar')) {
        assert.doesNotMatch(ruleBody, /display\s*:\s*none/, 'media view must keep playback controls visible');
      }
      assert.ok(selector.startsWith('html[data-m24]') || selector.startsWith('html[data-m24-media]') || selector.startsWith('@media'), `ungated theme rule: ${selector}`);
      if (selector.includes('.background-gradient')) {
        assert.doesNotMatch(ruleBody, /opacity\s*:|visibility\s*:|display\s*:/i, 'the gradient wrapper contains music content and must not be hidden');
      }
    }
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
const themeContext = vm.createContext({
  document: { documentElement: {
    toggleAttribute: (key, value) => value ? attrs.set(key, '') : attrs.delete(key),
    setAttribute: (key, value) => { attrs.set(key, value); rootAttributes.set(key, value); },
    style: { setProperty: (key, value) => properties.set(key, value) }
  } }, location: { pathname: '/library' }, chrome: { storage }
});
vm.runInContext(read('settings.js'), themeContext);
assert.equal(themeContext.M24.normalize(null).enabled, true, 'null settings must normalize safely');
assert.equal(themeContext.M24.normalize(undefined).accent, 'red', 'undefined settings must normalize safely');
assert.equal(themeContext.M24.normalize({ accent: 'invalid' }).accent, 'red', 'unknown accent falls back to red');
for (const accentName of ['red', 'cyan', 'green', 'purple', 'amber']) {
  assert.equal(themeContext.M24.normalize({ accent: accentName }).accent, accentName, `accent ${accentName} supported`);
}
for (const id of ['enabled', 'accent', 'glow', 'shelfLegends', 'media-view', 'reset', 'reset-all', ...Object.keys(themeContext.M24.controls)]) {
  assert.ok(popupHtml.includes(`id="${id}"`), `popup.html missing control id="${id}"`);
}
vm.runInContext(read('theme.js'), themeContext);
const flush = () => new Promise(resolve => setImmediate(resolve));
await flush();
assert.equal(attrs.has('data-m24'), false, 'saved off preference must be restored');
assert.equal(attrs.get('data-m24-accent'), 'cyan');
assert.equal(attrs.has('data-m24-legends'), true, 'frame edge legends default on');
assert.equal(rootAttributes.get('data-m24-view'), 'library');
saved = { enabled: true, accent: 'purple', shelfLegends: false, borderWidth: 3, radius: 6, fontSize: 15, headingSize: 22, glowStrength: 20 };
onChange({ enabled: {}, accent: {}, shelfLegends: {}, borderWidth: {}, radius: {}, fontSize: {}, headingSize: {}, glowStrength: {} }, 'local');
await flush();
assert.equal(attrs.has('data-m24'), true, 'storage updates enable the theme without reload');
assert.equal(attrs.get('data-m24-accent'), 'purple', 'purple accent applies cleanly');
assert.equal(attrs.has('data-m24-legends'), false, 'frame edge legends toggle off cleanly');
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
  document: { documentElement: {
    toggleAttribute: (key, value) => value ? raceAttrs.set(key, '') : raceAttrs.delete(key),
    setAttribute: (key, value) => raceAttrs.set(key, value),
    style: { setProperty() {} }
  } },
  location: { pathname: '/' },
  chrome: { storage: {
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
const ids = ['enabled', 'accent', 'glow', 'shelfLegends', 'media-view', 'settings', 'status', 'reset', 'reset-all', ...Object.keys(themeContext.M24.controls).flatMap(key => [key, key + 'Value'])];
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
elements.glow.checked = true;
await elements.glow.change();
assert.equal(saved.glow, true);
onChange({ glow: {} }, 'local');
await flush();
assert.equal(attrs.has('data-m24-glow'), true);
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
await elements.reset.click();
assert.equal(saved.queueWidth, 520);
assert.equal(saved.enabled, true, 'reset layout preserves enabled state');
assert.equal(saved.accent, 'green', 'reset layout preserves accent');
assert.equal(saved.borderWidth, 0, 'reset layout preserves style preferences');
await elements['reset-all'].click();
assert.equal(saved.accent, 'red', 'reset all restores default accent');
assert.equal(saved.borderWidth, 2, 'reset all restores default border width');
assert.equal(saved.mediaHideDelay, 2, 'reset all restores default media hide delay');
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
      setAttribute() {},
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
      local: { get: async () => ({ mediaHideDelay: 2 }) },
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
assert.equal(bodyChildren.length, 1, 'zoom-proof floating Exit media button is mounted on document.body');
assert.equal(bodyChildren[0].id, 'm24-media-exit');
middleVisible = false;
winHandlers.resize();
assert.equal(mountedButton.parentElement, rightControls, 'player-bar button falls back to visible right controls on narrow/zoomed layout');
assert.equal(bodyChildren[0].id, 'm24-media-exit', 'floating Exit media button remains mounted across zoom/resize');
mediaStorageChanged({ mediaHideDelay: { newValue: 4 } }, 'local');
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
bodyChildren[0].click({ stopPropagation() {} });
assert.equal(mediaAttrs.has('data-m24-media'), false, 'floating Exit media button exits media-only view');
assert.equal(bodyChildren.length, 0, 'floating Exit media button is removed when exiting media-only view');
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

console.log('PASS: manifest boundaries, static security checks, CSS structure, preferences, accents, style/layout controls, startup race, storage isolation, save errors, and zoom-proof media-view handling.');
