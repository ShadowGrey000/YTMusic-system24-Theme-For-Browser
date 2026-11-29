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
for (const id of ['enabled', 'accent', 'glow', 'media-view', 'reset', ...Object.keys(themeContext.M24.controls)]) {
  assert.ok(popupHtml.includes(`id="${id}"`), `popup.html missing control id="${id}"`);
}
vm.runInContext(read('theme.js'), themeContext);
const flush = () => new Promise(resolve => setImmediate(resolve));
await flush();
assert.equal(attrs.has('data-m24'), false, 'saved off preference must be restored');
assert.equal(attrs.get('data-m24-accent'), 'cyan');
assert.equal(rootAttributes.get('data-m24-view'), 'library');
saved = { enabled: true, accent: 'purple' };
onChange({ enabled: {}, accent: {} }, 'local');
await flush();
assert.equal(attrs.has('data-m24'), true, 'storage updates enable the theme without reload');
assert.equal(attrs.get('data-m24-accent'), 'red', 'legacy purple preference now uses red');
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
saved = { enabled: false, accent: 'cyan' };
const ids = ['enabled', 'accent', 'glow', 'media-view', 'settings', 'status', 'reset', ...Object.keys(themeContext.M24.controls).flatMap(key => [key, key + 'Value'])];
const elements = Object.fromEntries(ids.map(id => [id, { disabled: false, addEventListener(type, fn) { this[type] = fn; } }]));
const popupContext = vm.createContext({ document: { getElementById: id => elements[id] }, chrome: { storage } });
vm.runInContext(read('settings.js'), popupContext);
vm.runInContext(read('popup.js'), popupContext);
await flush();
assert.equal(elements.enabled.checked, false);
assert.equal(elements.accent.value, 'cyan');
assert.equal(elements.settings.disabled, false);
elements.enabled.checked = true;
elements.accent.value = 'red';
await elements.enabled.change();
assert.equal(saved.enabled, true);
assert.equal(saved.accent, 'red');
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
await elements.reset.click();
assert.equal(saved.queueWidth, 520);
assert.equal(saved.enabled, true, 'reset layout preserves enabled state');
assert.equal(saved.accent, 'red', 'reset layout preserves accent');
assert.equal(themeContext.M24.normalize({ queueWidth: 99999 }).queueWidth, 900);
assert.equal(themeContext.M24.normalize({ spacing: 'invalid' }).spacing, 20);
storage.local.set = async () => { throw Error('test failure'); };
await elements.accent.change();
assert.match(elements.status.textContent, /Could not save/);
assert.equal(elements.settings.disabled, false);

// Media-only view and message sender validation checks
const mediaAttrs = new Map();
const handlers = {};
let mediaAvailable = false;
let messageHandler;
let mountedButton;
let resizeCount = 0;
let expandCount = 0;
const menuAnchor = { nextElementSibling: null, insertAdjacentElement(where, button) { assert.equal(where, 'afterend'); this.nextElementSibling = button; mountedButton = button; } };
const mediaControls = { querySelector: () => menuAnchor, append: () => { throw Error('button should be anchored next to the menu'); } };
const mediaContext = vm.createContext({
  document: {
    readyState: 'complete',
    documentElement: { toggleAttribute: (key, value) => value ? mediaAttrs.set(key, '') : mediaAttrs.delete(key) },
    querySelector: selector => {
      if (selector.includes('.middle-controls-buttons')) return mediaControls;
      if (selector === 'ytmusic-player-page') return {};
      if (selector.includes('.toggle-player-page-button')) return { click: () => { expandCount++; } };
      return selector.includes('video') && mediaAvailable ? { currentSrc: 'fixture-video' } : null;
    },
    createElement: () => ({ setAttribute() {}, addEventListener(type, fn) { this[type] = fn; } }),
    addEventListener: (type, fn) => { handlers[type] = fn; }
  },
  getComputedStyle: () => ({ visibility: 'hidden' }),
  requestAnimationFrame: callback => callback(),
  window: { dispatchEvent: () => { resizeCount++; } },
  Event: class { constructor(type) { this.type = type; } },
  MutationObserver: class { constructor(callback) { this.callback = callback; } observe() {} },
  chrome: { runtime: { id: 'm24-test-ext', onMessage: { addListener: fn => { messageHandler = fn; } } } }
});
vm.runInContext(read('media.js'), mediaContext);
assert.equal(mountedButton.id, 'm24-player-media');
messageHandler(null, { id: 'm24-test-ext' }, () => { throw Error('null message must be ignored'); });
messageHandler({ action: 'm24-toggle-media' }, { id: 'other-extension' }, () => { throw Error('mismatched sender.id must be rejected'); });
messageHandler({ action: 'm24-toggle-media' }, { id: 'm24-test-ext' }, () => {});
assert.equal(mediaAttrs.has('data-m24-media'), false, 'empty player cannot enter media-only mode');
mediaAvailable = true;
messageHandler({ action: 'm24-toggle-media' }, { id: 'm24-test-ext' }, () => {});
assert.equal(mediaAttrs.has('data-m24-media'), true);
assert.equal(expandCount, 1, 'entering media view opens the native player if collapsed');
assert.equal(mountedButton.textContent, 'Exit media');
handlers.keydown({ key: 'Escape' });
assert.equal(mediaAttrs.has('data-m24-media'), false, 'Escape restores the interface');
let mediaResponse;
messageHandler({ action: 'm24-toggle-media' }, { id: 'm24-test-ext' }, value => { mediaResponse = value; });
assert.equal(mediaAttrs.has('data-m24-media'), true, 'popup message toggles media view');
assert.match(mediaResponse.message, /on/);
messageHandler({ action: 'm24-toggle-media' }, { id: 'm24-test-ext' }, () => {});
assert.equal(mediaAttrs.has('data-m24-media'), false);
mountedButton.click({ stopPropagation() {} });
assert.equal(mediaAttrs.has('data-m24-media'), true, 'player-bar button enters media mode');
assert.ok(resizeCount > 0, 'native player receives a resize after layout changes');

console.log('PASS: manifest boundaries, static security checks, CSS structure, preferences, startup race, storage isolation, layout controls, glow, save errors, and media-view handling.');
