# Changelog

All notable changes to **YT Music // system24** are documented in this file.

## 2.2.3

- Fixed the freeze on the first mouse movement with the HUD cursor, which also happened each time **Pause when not in focus** paused or resumed. The arrow is now a native cursor image, so it no longer lags when the page is busy. It no longer changes size on hover and click; the trail, sparks, ripples and hover frame are unchanged.
- The background lights hold still while you scroll and continue from the same spot afterwards.
- Made the HUD background lighter: 7 animations instead of 13, with the three accent lights sharing one layer. The cursor trail and pointer light skip every other frame on fast displays.
- Fixed **Media-only view** to follow the active theme: it now uses the theme background in **Classic**, keeps the full-viewport illuminated grid, instrument rails, animations and vector cursor active in **HUD**, and styles the floating **Exit media** button, **Song / Video** switch, and hover player bar to match the chosen style, accent, corner radius, text size, border glow, and **Save resources** settings.
- Added a **Fill window in media view** option (in the popup and via the floating **Fill window** / **Fit window** button next to **Exit media**) that removes outer padding and scales the video or album thumbnail (`object-fit: cover`) to fill the entire window edge to edge. While active in **HUD**, the hidden backdrop animations pause to save resources while the HUD cursor and themed hover controls stay active.

## 2.2.2

- Added a **Pause when not in focus** switch for the HUD style, off by default. While the YouTube Music tab is in the background, minimized or not in focus, the background lights freeze in place and the HUD cursor is removed; everything resumes from the same spot when you return. Opening the extension popup does not pause the page.

## 2.2.1

- Added a **Save resources** switch to the popup, off by default. It freezes the HUD backdrop (light beams, particles, drifting accent light and pointer glow), replaces the HUD cursor with the normal one, stops the blinking title cursor, and removes **Border glow** and the wide panel shadows. The colors, layout and still grid stay.
- Turning it off restores your previous **Animated background**, **HUD cursor** and **Border glow** choices.

## 1.6.0

- Added a **Theme style** option with **Classic** (the unchanged default) and **HUD**, matching [shadowgrey000.vercel.app](https://shadowgrey000.vercel.app/): an illuminated grid backdrop with instrument rails, moving light beams, particles and drifting accent light, translucent bracketed panels, `[BADGE]` filter chips, numbered queue tabs, a block cursor after page titles, and a canvas-drawn cursor with a light trail. It follows the selected accent.
- Added **Animated background** and **HUD cursor** toggles for the HUD style. Both also switch off when the system asks for reduced motion, and the backdrop and cursor are removed entirely in Media-only view.
- The backdrop is drawn locally and animated by the compositor to keep the page responsive. The extension still bundles no images, makes no network requests, and needs no extra permissions.

## 1.5.0

- Upgraded **Media-only view** to remove all surrounding UI (top navigation bar, sidebar, queue, and idle player overlays) so only the song thumbnail (Song mode) or music video (Video mode) fills the full `100vw × 100dvh` viewport against black.
- Added cursor-driven hover reveal for Media-only controls: moving the cursor onto the window fades in a zoom-proof floating **Exit media** button (top-right, outside YouTube's collapsing player bar), the **Song / Video** toggle (top-left), and the bottom playback bar; moving the cursor out of the window or leaving it idle hides them again while hovering or focusing controls keeps them open.
- Fixed the player-bar **Media only** / **Exit media** button disappearing on browser zoom by re-mounting on `resize` and falling back to visible right-side controls when YouTube hides the middle controls.
- Expanded popup adjustment settings with 5 accent themes (**Red**, **Cyan**, **Green**, **Purple**, **Amber**) applied consistently across all panels, chips, queue highlights, and the popup itself; added **Frame edge legends** toggle, collapsible **Style & typography** controls (panel border thickness, corner radius, title text size, shelf heading size, glow intensity, Media UI auto-hide delay), and a **Reset all** button.

## 1.4.0

- Positioned shelf headings on the top frame edge like terminal panel legends while keeping the native heading and links intact, with a panel-colored background interrupting the border.
- Aligned shelf header actions along a shared 36px centerline in `More`, `previous`, `next` order.

## 1.3.5

- Gave notification messages (such as "Saved to liked music") light grey text, set native inverse text variables to light grey, and added a light grey fallback for interface labels and inputs.
- Preserved priority for existing hover, selection, and playing accent rules over the fallback.

## 1.3.4

- Extended accent hover highlights to buttons, links, tabs, inputs, navigation, music cards, queue rows, and menu items using an inset outline to prevent layout shifts.
- Matched keyboard focus feedback and extended **Border glow** to hovered controls and cards.

## 1.3.2

- Fixed Library width controls by overriding YouTube Music's separate native content-width limit on the Library route and applying the adjustable column grid to both direct card lists and nested grids.
- Centered and synchronized the Library page header and collection grid width.

## 1.3.1

- Highlighted currently playing song and album cards with a red outline, dark red fill, and red title, applying the same treatment to playing rows in list views.

## 1.3.0

- Extended layout sliders to the Library tab: content width now controls its grid and filter area, with new controls for grid columns, card spacing, and top spacing below Library tabs.
- Scoped grid layout changes to Library views while leaving song lists intact, capping narrow screens at four columns.

## 1.2.4

- Styled category/filter labels light grey at rest and accent-colored on hover, keyboard focus, press, or selection for both home-page categories and queue filters.
- Supported selection state on both the inner tab anchor and the outer chip.

## 1.2.3

- Styled category-chip labels with accent color, including selected labels.
- Added an on-page **Media only** / **Exit media** button beside the player bar's three-dot menu that persists when YouTube rebuilds its controls.
- Expanded collapsed native players when entering media view, removed aspect-ratio padding from the song-video wrapper, and resized native video/thumbnail layers without overriding their display rules or replacing media sources. Kept the progress bar visible.

## 1.2.2

- Fixed collapsed/blank music tiles caused by a shelf-wide percentage width override by scoping the responsive width override to the header only.
- Media view hides the queue and left navigation while preserving the top navigation, Song/Video choice, and bottom playback/progress bar, with video/artwork filling the remaining viewport against black.

## 1.2.1

- Restored grey panel borders at rest, with accent borders and optional glow only on hover.
- Updated carousel headers to use a flexible title column with trailing action columns.
- Painted native player surfaces black in media view and prevented desktop layout rules from overriding media view's full-width main panel.

## 1.2.0

- Allowed shelf header titles to flex so `More`/arrow controls follow the selected panel width, strengthened panel borders, and added the saved **Border glow** toggle.
- Hid left guide scrollbars while keeping scrolling available.
- Added per-tab **Media-only view** (toggleable from the popup or on-page control; press `Escape` to exit) filling the page viewport with native media without changing Song/Video choice or playback.

## 1.1.0

- Darkened the main background and panels.
- Added saved layout sliders to the popup: content width, panel spacing, queue width (capped at 45% on desktop), queue height (viewport percentage), and gap above the player, plus **Reset layout**.
- Preserved YouTube Music's native stacked layout on narrow windows.

## 1.0.5

- Painted inner queue button labels and chip text in the accent color, including previously black `Save` and `All` labels.
- Reserved a 24px bottom gap and viewport height cap on the right panel, keeping its tabs fixed while only inner content scrolls with contained overscroll.

## 1.0.4

- Highlighted the selected/current queue song with a dark red background, red title, and red left marker (retained while paused).
- Added bottom separators for queue songs, the queue header, and autoplay sections.

## 1.0.3

- Separated the seek bar into a light grey unplayed/buffered track and an accent-colored played segment and knob; removed the full-width red player border.
- Unified the right-side player panel under a single outer frame with duplicate queue borders removed.
- Applied `border-box` sizing to narrow sidebar surfaces and suppressed unintended horizontal overflow.

## 1.0.2

- Set red as the default accent (including migrating legacy purple preferences), with cyan as an optional accent.
- Aligned carousel frames and category rows to a shared responsive centered width, removed nested native gutters inside frames, tightened heading sizes, removed unused chip top padding, and reduced gutters on narrow screens.

## 1.0.1

- Fixed blank browse pages by clearing only the background paint on `.background-gradient` (which wraps headers, chips, and shelves) while fading out only the separate decorative `.immersive-background` layer.
