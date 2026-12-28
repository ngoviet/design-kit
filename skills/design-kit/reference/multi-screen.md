# Checking on every screen: from 320px phones to 8K

Read this before you say "works on every device", and before you trust a measurement you took yourself. From a full check
of a real app on 24/11/2026 (13 screen sizes × 20 screens, about 230 renders).

## 1. Sizes are CSS pixels, and height counts

| Physical screen | 100% | 125% | 150% | 200% |
| --- | --- | --- | --- | --- |
| Full HD 1920×1080 | 1920×1080 | 1536×864 | 1280×720 | 960×540 |
| 2K 2560×1440 | 2560×1440 | 2048×1152 | 1707×960 | 1280×720 |
| 4K 3840×2160 | 3840×2160 | 3072×1728 | 2560×1440 | 1920×1080 |
| 5K 5120×2880 | 5120×2880 | 4096×2304 | 3413×1920 | 2560×1440 |
| 8K 7680×4320 | 7680×4320 | 6144×3456 | 5120×2880 | 3840×2160 |

"4K" is usually 2560 or 1920 CSS px; a Full HD laptop is usually 1536×864 or 1280×720, so 720 px of height is the one to
test. Phones lose the browser bars: an iPhone 15 shows about 393×659, an iPhone SE 375×553, a small Android 360×640, an iPhone
Duo 382×580 closed, 669×867 open and 951×585 open on its side (as wide as a tablet, as low as a zoomed laptop).
With the keyboard open about 420 px is left (150 px with the phone held sideways). By default (Chrome 108+, Firefox 133+,
Safari) the keyboard only covers the page: a bar fixed to the bottom hides behind it and every field can be scrolled to.
A page that asks for `interactive-widget=resizes-content` (a chat box that should ride above the keyboard) is resized
instead, and then a bar fixed to the bottom sits on the field being typed in: let such bars go static under
`@media (max-height: 30rem)` (or give `html` a matching `scroll-padding`), and let a fixed dialog scroll
(`max-height: calc(100dvh - 1rem); overflow-y: auto`). `check` measures those pages as `virtual-keyboard`.

**Both ends break differently.** A "320p" screen is 320 px wide (portrait) or 320 px tall (landscape 480×320, 568×320):
check both, because a tall dialog, a stuck bar or a pile of toasts only fails on the second. Below that, watches and
keypad phones (KaiOS) show 240×320: `--viewports 240x320` finds what still scrolls sideways, usually a `white-space:
nowrap` button label, a `<select>` as wide as its longest option, a `min-width` in rem, or a grid column left at `auto`
(use `minmax(0, 1fr)`). At 100% scaling, 4K to 8K
shows a 16 px page as a small block in the middle, and so does a 4K screen turned on its side (2160×3840). `tokens/core.css` handles both: above 2560×1440 it grows the root
font size (22 px at 4K, 40 px at 8K) and at `max-height: 30rem` it tightens the large spacing. Size everything in rem so
it follows; hairlines, shadows and pill radii stay in px. A page without the tokens needs its own rule:

```css
/* Browsers that cannot divide a length by a length (Safari, Firefox): steps in percent, which multiply the reader's
   size. 4K and 8K shown; tokens/core.css has nine steps (0.25 + 0.75 × the screen factor). */
@media (min-width: 3840px) and (min-height: 2160px), (min-width: 2160px) and (min-height: 3840px) { :root { font-size: 137.5%; } }
@media (min-width: 7680px) and (min-height: 4320px), (min-width: 4320px) and (min-height: 7680px) { :root { font-size: 250%; } }
/* Chrome, Edge: fluid, and the reader's 200% gives 2x. Keep it after the steps. */
@media (min-width: 2561px) and (min-height: 1441px), (min-width: 1441px) and (min-height: 2561px) {
  @supports (width: calc(1px * (100vw / 1px))) {
    :root { font-size: calc(100% * clamp(1, 0.25 + min(0.46875vmax, 0.8333vmin) / 16px, 2.5)); }
  }
}
```

Add `<meta name="text-scale" content="scale">` after the viewport meta so Chrome and Edge (146+) apply the phone's
text size to `rem`, and leave the font-size of `html` and `:root` unset outside that rule (`text-scale`, soft).

Most phones draw 2 or 3 device pixels per CSS px, and many Windows laptops 1.25. `check` loads each page once more at
390x844 ×2 and 1536x864 ×1.25 (`image-density`): an image needs a file at least 0.75 × that ratio × its drawn size (icons
up to 64x64: the full ratio). Give photos `srcset` with `w` widths and a matching `sizes`, icons a file twice their size
or SVG, cover backgrounds `image-set()` after a plain `url()` line (2024 TVs do not know it). A `sizes` smaller than the drawn width makes the browser pick a small file even
when `srcset` has a big one. Images that appear only after a tap (a state in `<page>.steps.json`) are worked out from
`srcset` at 390 (2x) and the widest size (1.25x).

```bash
design-kit check <page> --profile devices --strict     # 320x568 390x844 480x320 768x1024 1280x720 1920x1080 + 34 swept sizes to 8K
design-kit check <page> --viewports 375x553,393x659 --strict   # your own sizes
```

After a fix, `design-kit check <same pages> --recheck <id,id>` measures only those findings (ids are in the output) and `since_last` says what
was fixed and what is new; `marked-*.png` numbers the findings on the page. `--engine webkit` runs Playwright's WebKit when it is installed.

The profile adds: overflow, text painted over and stuck bars at every swept size (with 568×320, 640×360 = 1280×720 zoomed to
200% and 844×390 = a phone on its side), line length from 1536 px, `screen-scale` from 3840×2160, touch targets on a tablet.
Viewport screenshots of the 4K-and-up and under-480-px-tall swept sizes land in `.design-kit/shots/`. The default
320/390/1280 stays for the quick loop.

### Narrow is not touch, Android is not a phone

Split view is standard on the desktop (Chrome 145, Firefox 149): half of a 1536 px window is about 760 px, a pane can shrink to 200,
a Chrome window to 500. Android runs apps in desktop windows down to 386×352, and a Googlebook says `Sec-CH-UA-Platform: "Android"`
with `Sec-CH-UA-Mobile: ?0`. So width decides the layout only; `@media (pointer: coarse)` and `(hover: hover)` decide target size,
hover help and shortcuts, and nothing reads the user agent.

Pages opened inside another app (Zalo, Facebook) run in a WebView: never blur a field on `resize` (the keyboard resizes the page, the
blur closes the keyboard, and so on), and expect non-zero `env(safe-area-inset-*)` there since WebView 144.

### Wall panels: small, low, old, never switched off

A tablet or panel on the wall is wide and low (960×480 and 1024×600 are in `--sweep`): at 1024 px wide the desktop layout switches on
with only 600 px of height.

- **Old engine.** The WebView stops with the Android version: Android 6 at Chromium 106, 7 at 119, 8 and 9 at 138; one never updated is
  far older (61 on Android 8.1). Home Assistant still ships a build for Chrome 67. Ask which device it is, and run `tv-engine` (below) for
  the colors.
- **Keeping it awake** with `navigator.wakeLock` works only over HTTPS: a dashboard on plain `http://` in the home network has to leave
  that to the kiosk app or the device settings.
- **Burn-in on OLED.** Nothing bright stays in one place for hours: after a few minutes without a touch show a black view with a dim
  clock that moves every minute. `nha-minh` with `?cho=5` does all of this:
  - The first touch only wakes it. Fade the black layer at once but keep it on top until 0.4 s after the finger lifts; close it
    right away and the tap lands on the switch underneath.
  - Pause every looping animation below: one that is fully covered still draws 60 frames a second.
  - What must not go unseen (an unlocked door, an alarm) stays on the black view, in color and with an icon.
  - It never starts by itself on a phone or a desktop.

### TV: read from 3 m, driven by four arrows

| Made in | Samsung | LG | Missing |
| --- | --- | --- | --- |
| 2023 | Chromium 94 | 94 | container queries, `:has()`, `dvh`, everything below |
| 2024 | 108 | 108 | `oklch()`, `color-mix()`, popover, CSS nesting |
| 2025 | 120 | 120 | anchor positioning, `light-dark()` |
| 2026 | 130 | 132 | `corner-shape`, `if()` |

`tv-engine` (in `--profile tv`) reads the page's colors the way Chromium 108 does and reports fills that turn transparent, text that drops
below 3:1, shapes that turn black, field borders and focus rings that vanish. The kit's tokens carry the fallback; colors you add need one (`traps.md` §10). It sees colors
only, also those lost to nested rules and `image-set()`: layout in a nested rule, a popover or a container query needs its own fallback, or a look on the set.

A TV browser reports the same sizes as a desktop (Samsung and LG 1920×1080, Android TV 960×540 at density 2), so a
page cannot tell it is on a TV. A page meant for one opts in with `data-dk-xa` on `<html>`:

- The root text grows with the width from 1280: 24 px at 1920 (tvOS body text is 29 pt; LG webOS wants all text
  from 20 px, 1.04vw). The smallest size is `--fs-sm`: `--fs-xs` rises to it.
- `rem` in `@media` follows the browser's text size, not this larger root: with text at 200% `min-width: 60rem` matches a page that has
  34rem of room. Let a fixed column wrap (`flex-wrap`, `flex-basis` in `rem`) instead of `1fr 23rem`.
- The body keeps `5vh 5vw` from each edge: a TV may crop up to 5% on every side. Sticky bars use
  `top: var(--dk-xa-top)`.
- The focus ring is 4 px: with a remote the ring is the only cursor.
- Every control is reachable with the arrows and OK: line controls up with their neighbours, let rails scroll
  (`overflow-x: auto`, not `hidden` with arrow buttons), reveal nothing only on hover.
- No control keeps the arrows for itself: a menu button in a list opens with OK only (Arrow Down must reach the next row), a slider
  becomes a few buttons, and a scrolling area does not run under a side bar, where Right cannot find it.

```bash
design-kit check <page> --profile tv --strict   # 960x540 1280x720 1920x1080, no pointer, arrow keys
```

`tv-nav` uses Chromium's own spatial navigation, which Fire TV's WebView (Vega) also has on by default. Samsung and LG app frameworks
(Enact Spotlight) have their own, so try the page on the set before shipping.

### Foldables: two halves and a crease

Two shapes. Open like a book, a Galaxy Z Fold7 is 750×832 CSS px with a crease down the middle; stood on a table half folded, the
crease runs across. The wide ones of 2026 (iPhone Duo, Galaxy Z Fold8) are 951×585 on their side: they get the desktop layout with less
than 600 px of height, so check that the main action is not below the fold there. Safari on the iPhone Duo does not tell the page about
the crease (behind a flag in 27.1), so nothing may depend on knowing it. Chrome 138+ does, only while half folded, one crease at most: `@media (horizontal-viewport-segments: 2)` for
the book, `(vertical-viewport-segments: 2)` for the table, and `env(viewport-segment-width 0 0)`,
`env(viewport-segment-right 0 0)`, `env(viewport-segment-left 1 0)` for where each half starts and ends.

- Keep the reading column in the first half, or lay out two panes with the gap over the crease (`hero`: the pitch on the left, the
  product view on the right; `trinh-tu`: the steps, then the step in hand; `bieu-do`: a column of cards on each half). `_base.css`
  already narrows `.demo`, `.page`, `.flow`, `.article-wrap` to the first half.
- That narrowing alone is a trap on a wide foldable: `min-width` queries still see 951 px and squeeze two columns into 475. Give the
  page both halves there.
- No button or field across the crease: a tap there is unreliable and the label breaks in two. A field wider than half
  the screen counts only when its text or a half under 44 px sits on the crease.

`--profile devices` runs `fold` (soft) at both postures; text across the book crease becomes a note naming the pages.

Headsets (Quest, Vision Pro, Android XR) run the page in a window: Quest opens at 1280×670 and shrinks to 500×495
(in `--sweep`), Android XR at 1024×720 and shrinks to 385×595. Targets are aimed with the eyes or a ray, so give them 48–60 px, and
Vision Pro and Android XR give the page no hover: `hover-only` reports a control that only hover reveals. Vision Pro lights up only
native controls, ARIA roles and elements with `cursor: pointer`. Glasses that show a page (Meta Ray-Ban Display: 600×600, arrow keys,
black is see-through) need a page of their own.

HDR photos and videos can outshine the text around them: `dynamic-range-limit: standard` on thumbnails and lists, `no-limit` in the
viewer (Chrome 136, Safari 26).

## 2. Three layers, all needed

1. **Sizes**: the profile above, then look at the screenshots: at 2560 and 3840 does the extra room show more, or only more
   margin? At 480×320, is what the person came for on the first screen, or a table of contents?
2. **Flows**: walk the real path (`<page>.steps.json`) in the state people are in. Most bugs live between screens: a dialog
   that drifts down, Back that does not close it, a tab switch that loses text. Both first time and returning.
3. **Content, by data**: count what each unit really has; list columns that hold data and no code uses (one app had a spoken
   word for all 840 entries and never played one); check against two dictionaries before calling a word wrong.

## 3. Measuring traps (read before you conclude)

1. **Scrolling to the top before measuring** and reporting "the button is below the fold": measure where the user is.
2. **A clean browser profile is a first-time user.** `localStorage` is empty: say so, or measure the returning state too.
3. **Full-page screenshots over 16,384 px** repeat the top of the page. Count DOM elements before reporting a duplicate.
4. **A metric that picked the wrong element** (a hidden skip link counted as the main button): drop what is off screen first.
5. **A server started before your edit** serves the old code. Restart it, and reset the data before every run.
6. **`page.evaluate` counts as a user gesture** in Playwright: `navigator.userActivation` is already true. Listen for trusted
   events instead.
7. **Autoplay is blocked in the headless browser**, so `paused` after 5 s is the same on a good and a bad page: record the
   attempt (`play()`, Web Audio `start()`), as `autoplay` does.
8. **`transition: all` animates font-size**: wait for animations after changing text size, or 14 px reads as 16 px.
9. **Handy numbers** remembered from a run ("−0.095") must be recomputed from the data before you report them.
10. **Mixed CRLF/LF** makes `diff` report whole blocks: compare with `--strip-trailing-cr`.

## 4. What the machine cannot see

Safari (sound, recording, `100vh`; safe areas are emulated in Chromium, `safe-inset`), a real touch screen, an installed PWA, a screen reader, a person. Say which of
these you did not check. Label every finding: measured, read in code, inferred, needs a real device.

Real-device pass before people use it: iPhone Safari; the installed app on iPhone or iPad, both directions; Android Chrome; a
Full HD laptop at 125%; a 4K screen at 150%. Six tasks: first open, one full task, record or upload, rotate in the middle, lose
the network in the middle, close and reopen.

## 5. Shipping to a machine people are using

Prove both sides run the same code (hash every file) · copy the live database with its backup API and run the migration twice on
the copy · open the new database with the OLD code (that is the way back) · check nobody is in the middle of something · back up on
that machine · deploy only your files · restart, then read-only checks: counts, hashes, the first screen · write the way back
into the report.

## 6. Independent check

Give a fresh session the old and the new code, not your conclusion. Ask it to break the new code on purpose and see which tests
stay green: in one run 8 of 20 deliberate bugs went unnoticed, and it found an Undo that returned to a middle state. Tests that search the source
for a string caught 3 of 14; cutting the whole function out and running it in node with fakes caught 18 of 18.

## Checklist

- [ ] `--profile devices` passes, screenshots at 390, 480×320, 1280×720, 1920 and 3840×2160 opened
- [ ] A page for TV or an old wall panel: `data-dk-xa` on, `--profile tv` passes, the 1920×1080 screenshot opened; nesting, popovers and container
      queries have a fallback (`tv-engine` measures colors only)
- [ ] A panel that stays on: idle view after a few minutes, no loop running, awake by the kiosk app when the page is on plain http
- [ ] `fold` clean in `--profile devices`, and no note about text across the crease (or a reason)
- [ ] Every main flow walked, first-time and returning, at the real scroll position
- [ ] Findings labelled by certainty; what was not checked is written down
- [ ] Content columns with data and no use listed
- [ ] New checks tried against deliberate bugs by someone else
