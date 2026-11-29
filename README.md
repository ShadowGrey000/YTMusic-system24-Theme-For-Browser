# YT Music // system24

A standalone Chrome / Edge extension inspired by [refact0r/system24](https://github.com/refact0r/system24), adapted for YouTube Music. Features square framed panels, terminal-style shelf legends, thin borders, dark neutral surfaces, monospace text, red or cyan accents, customizable layout and Library grid controls, and a distraction-free Media-only view.

This is an independent project, unaffiliated with YouTube, Google, or the original system24 author. Discord's original stylesheet cannot be applied directly to YouTube Music; this extension provides an independent stylesheet and layout controls written for YouTube Music.

![YT Music Home view with the system24 theme](docs/Home%20Page%20After.png)

## Previews

### Before & After

> **[Open interactive Before / After Swipe comparison on GitHub](https://github.com/ShadowGrey000/YTMusic-system24-Theme-For-Browser/commit/8269c759859df256d44145d72d88359c07b4e8b3)** — click **Swipe** or **Onion Skin** below each image to drag between default YouTube Music and **YT Music // system24**.

| View | Before (Default YouTube Music) | After (YT Music // system24) |
| --- | :---: | :---: |
| **Home** | ![Default YouTube Music Home view](docs/Home%20Page%20Before.png) | ![YT Music // system24 Home view](docs/Home%20Page%20After.png) |
| **Player & Queue** | ![Default YouTube Music Player view](docs/Music%20Player%20Before.png) | ![YT Music // system24 Player and Queue view](docs/Music%20Player%20After.png) |

*(Click any screenshot on GitHub to inspect it full-size.)*

### Extension settings popup

<img src="docs/Settings%20list.png" alt="YT Music // system24 extension popup settings" width="360">

## Install

1. Open your local checkout, or download and extract the repository ZIP from GitHub (**Code → Download ZIP**).
2. Open `chrome://extensions` or `edge://extensions`.
3. Enable **Developer mode**, click **Load unpacked**, and select the [`extension/`](extension/) folder containing `manifest.json`.
4. Refresh your YouTube Music tab.

After editing extension files locally, click **Reload** on the extension card and refresh YouTube Music.

## Features and controls

Click the extension's toolbar icon to adjust settings on the fly (preferences save locally and apply immediately to all open YouTube Music tabs without refreshing):

- **Appearance:** Enable/disable the theme, choose from 5 accents (**Red** default, **Cyan**, **Green**, **Purple**, **Amber**), toggle **Border glow**, and switch **Frame edge legends** on or off.
- **Media-only view:** Toggle from the popup or the on-page **Media only** button beside the player bar's three-dot menu after selecting a song or video. Hides all surrounding UI (top nav bar, sidebar, queue, and idle overlays) so only the song artwork (in Song mode) or music video (in Video mode) fills the entire viewport against black. Move your cursor onto the window to fade in the floating **Exit media** button (top-right, zoom-proof at any browser zoom level), **Song / Video** switch (top-left), and bottom playback bar; move the cursor away or leave it idle (configurable 1–6s) and the controls disappear again. Press `Escape` or click **Exit media** to return. State is per tab and resets on refresh.
- **Style & typography sliders:** Panel border thickness (`0–4px`, `0px` hides borders), corner radius (`0–16px`, `0px` sharp square), title text size (`11–18px`), shelf heading size (`14–26px`), glow intensity (`4–28px`), and Media UI auto-hide delay (`1–6s`).
- **Layout sliders:** Content width, panel spacing, queue width (capped at 45% on desktop; narrow windows keep YouTube Music's stacked layout), queue height (viewport percentage), and gap above the player. **Reset layout** restores layout/library sliders while keeping your appearance settings; **Reset all** restores every preference to defaults.
- **Library layout sliders:** Grid columns (capped at 4 on narrow screens), card spacing, and top spacing below Library tabs, scoped to Library grid views so song lists stay intact.

Album artwork, music videos, and YouTube Music's playback controls remain native. Uses locally installed DM Mono when available, with local monospace fallbacks (`Cascadia Mono`, `SFMono-Regular`, `Consolas`, `Liberation Mono`, `monospace`); no remote fonts are downloaded.

## Repository layout

- [`extension/`](extension/) contains the unpacked browser extension (`manifest.json`, theme stylesheet, content scripts, and settings popup).
- [`docs/`](docs/) contains redacted preview screenshots of the Home view, Player/Queue view, and extension settings popup.
- [`scripts/`](scripts/) contains the local verification and security check script.
- [`CHANGELOG.md`](CHANGELOG.md) records the version history (`1.0.1` – `1.5.0`).
- [`SECURITY.md`](SECURITY.md) documents the extension's security boundaries and vulnerability reporting process.
- [`LICENSE`](LICENSE) contains the MIT License.

## Scope and privacy

The extension runs only on `https://music.youtube.com/*`. The only permission is `storage` (`chrome.storage.local`) for saving appearance and layout preferences on this device. There is no background service worker, `host_permissions`, analytics, remote styles, external scripts, font downloads, account access, or browsing-history permission. The extension makes no network requests, and external popup links open only when clicked with `rel="noopener noreferrer"`.

Disable **Theme enabled** to remove the root styling attribute immediately. All theme rules are gated behind opt-in root attributes. Uninstalling the extension and refreshing also restores YouTube Music's original appearance.

## Verification and limits

Run `node scripts/verify.mjs` from the repository root to execute the bundled checks. Local checks verify:

- Manifest V3 least-privilege boundaries and required extension resources
- JavaScript syntax and the absence of network calls, dynamic code execution, and raw HTML sinks
- Popup HTML script/link hygiene and CSS offline self-containment, brace balance, and selector gating
- Preference normalization, storage-area isolation, startup race protection, live updates, layout controls, save error handling, and Media-only view lifecycle/sender validation

YouTube Music's signed-out live component structure and panel markup were inspected during development. Full visual verification across every signed-in Library view and active playback state depends on live usage in Chrome/Edge. YouTube Music can change its markup over time, which may require selector updates. Firefox packaging is not currently included.

See [`CHANGELOG.md`](CHANGELOG.md) for the full release history.

## Customize

Edit the `--m24-*` custom properties at the top of [`extension/theme.css`](extension/theme.css), then reload the unpacked extension and refresh YouTube Music.

## License

Available under the [MIT License](LICENSE). Visual style inspired by [refact0r/system24](https://github.com/refact0r/system24) (MIT); no upstream stylesheet code is bundled.
