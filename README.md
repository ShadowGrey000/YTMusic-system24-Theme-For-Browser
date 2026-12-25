# YT Music // system24

A standalone Chrome / Edge extension inspired by [refact0r/system24](https://github.com/refact0r/system24), adapted for YouTube Music. Features square framed panels, terminal-style shelf legends, thin borders, dark neutral surfaces, monospace text, red or cyan accents, customizable layout and Library grid controls, an optional animated **HUD** style, and a distraction-free Media-only view.

This is an independent project, unaffiliated with YouTube, Google, or the original system24 author. Discord's original stylesheet cannot be applied directly to YouTube Music; this extension provides an independent stylesheet and layout controls written for YouTube Music.

## Previews

### HUD style (new in 1.6.0)

An illuminated grid, moving light beams, bracketed panels and a cursor with a light trail. Shown with the Cyan accent.

**Home page**

![HUD style Home page with the animated grid and cursor](docs/hud-home.webp)

**Player & Queue**

![HUD style Player and Queue with numbered tabs](docs/hud-player.webp)

### Classic style (default)

**Home page, before and after**

![YT Music // system24 Home page — Before and After](docs/home-animation.webp)

**Player & Queue, before and after**

![YT Music // system24 Player and Queue — Before and After](docs/player-animation.webp)

*(Want to drag the divider manually? Open the [interactive GitHub Swipe diff](https://github.com/ShadowGrey000/YTMusic-system24-Theme-For-Browser/commit/8269c759859df256d44145d72d88359c07b4e8b3) and click **Swipe**.)*

### Settings

<img src="docs/Settings%20list.png" alt="YT Music // system24 extension popup settings with the HUD style selected" width="360">

## Install

1. Download `YTMusic-system24-v2.2.3.zip` from the [latest release](https://github.com/ShadowGrey000/YTMusic-system24-Theme-For-Browser/releases/latest) and extract it to a folder you will keep. The browser loads the extension from that folder.
2. Open `chrome://extensions` or `edge://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the extracted folder that contains `manifest.json`.
4. Refresh your YouTube Music tab.

Using the source instead (**Code → Download ZIP**, or a git checkout)? Select the [`extension/`](extension/) folder in step 3.

### Turn on the HUD style

1. Click the extension's toolbar icon.
2. Set **Theme style** to **HUD**.
3. Optional: set **Accent** to **Cyan** to match the previews.

If your computer struggles with the effects, turn on **Save resources**. To keep some of them, turn off **HUD cursor** first, then **Animated background** instead.

### Update from an older version

1. Extract the new ZIP over your existing extension folder, replacing the old files. Keeping the same folder keeps your settings.
2. Click **Reload** on the extension card in `chrome://extensions` or `edge://extensions`.
3. Refresh your YouTube Music tab.

Updating keeps the Classic style until you switch. After editing extension files locally, repeat steps 2 and 3.

## Features and controls

Click the extension's toolbar icon to adjust settings on the fly (preferences save locally and apply immediately to all open YouTube Music tabs without refreshing):

- **Theme style:** **Classic** (default) keeps the flat system24 panels. **HUD** recreates the look of [shadowgrey000.vercel.app](https://shadowgrey000.vercel.app/): an illuminated grid with moving light beams, translucent bracketed panels, badge-style chips, numbered queue tabs, and a vector cursor with a light trail, all in your chosen accent (use **Cyan** for the closest match). Turn off **Animated background** or **HUD cursor** separately if you prefer it calmer.
- **Save resources:** Freezes the HUD background lights and turns off the HUD cursor, blinking, glow and wide shadows in one switch, keeping the colors and layout. Your individual effect settings return when you turn it off.
- **Pause when not in focus:** (HUD) Runs the full effects while you are using the tab, and freezes them while it is in the background, minimized or not in focus.
- **Appearance:** Enable/disable the theme, choose from 5 accents (**Red** default, **Cyan**, **Green**, **Purple**, **Amber**), toggle **Border glow**, and switch **Frame edge legends** on or off.
- **Media-only view:** Toggle from the popup or the on-page **Media only** button beside the player bar's three-dot menu after selecting a song or video. Hides all surrounding UI (top nav bar, sidebar, queue, and idle overlays) so only the song artwork (in Song mode) or music video (in Video mode) fills the viewport while following the active theme (the dark theme surface in Classic, or the full-viewport HUD grid, instrument rails, and HUD cursor in HUD style; black when the theme is off). Enable **Fill window in media view** in the popup — or click the floating **Fill window** / **Fit window** button beside **Exit media** — to scale the video or artwork edge to edge across the entire window. Move your cursor onto the window to fade in the themed floating controls (top-right, zoom-proof at any browser zoom level), **Song / Video** switch (top-left), and bottom playback bar; move the cursor away or leave it idle (configurable 1–6s) and the controls disappear again. Press `Escape` or click **Exit media** to return. State is per tab and resets on refresh.
- **Style & typography sliders:** Panel border thickness (`0–4px`, `0px` hides borders), corner radius (`0–16px`, `0px` sharp square), title text size (`11–18px`), shelf heading size (`14–26px`), glow intensity (`4–28px`), and Media UI auto-hide delay (`1–6s`).
- **Layout sliders:** Content width, panel spacing, queue width (capped at 45% on desktop; narrow windows keep YouTube Music's stacked layout), queue height (viewport percentage), and gap above the player. **Reset layout** restores layout/library sliders while keeping your appearance settings; **Reset all** restores every preference to defaults.
- **Library layout sliders:** Grid columns (capped at 4 on narrow screens), card spacing, and top spacing below Library tabs, scoped to Library grid views so song lists stay intact.

Album artwork, music videos, and YouTube Music's playback controls remain native. Uses locally installed DM Mono when available, with local monospace fallbacks (`Cascadia Mono`, `SFMono-Regular`, `Consolas`, `Liberation Mono`, `monospace`); no remote fonts are downloaded.

## Repository layout

- [`extension/`](extension/) contains the unpacked browser extension (`manifest.json`, theme stylesheet, content scripts, and settings popup).
- [`docs/`](docs/) contains redacted previews of the Home view and Player/Queue view in both styles, and the extension settings popup.
- [`scripts/`](scripts/) contains the local verification and security check script.
- [`CHANGELOG.md`](CHANGELOG.md) records the version history (`1.0.1` – `2.2.3`).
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
- Preference normalization, storage-area isolation, startup race protection, live updates, layout controls, save error handling, Media-only view lifecycle/sender validation, and HUD mounting/cleanup

YouTube Music's signed-out live component structure and panel markup were inspected during development. Full visual verification across every signed-in Library view and active playback state depends on live usage in Chrome/Edge. YouTube Music can change its markup over time, which may require selector updates. Firefox packaging is not currently included.

See [`CHANGELOG.md`](CHANGELOG.md) for the full release history.

## Customize

Edit the `--m24-*` custom properties at the top of [`extension/theme.css`](extension/theme.css), then reload the unpacked extension and refresh YouTube Music.

## License

Available under the [MIT License](LICENSE). Visual style inspired by [refact0r/system24](https://github.com/refact0r/system24) (MIT); no upstream stylesheet code is bundled.
