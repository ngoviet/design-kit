# Traps already hit (do not repeat)

Every item here broke a real page or passed a broken one through the gate. Read the group that matches what you are
building before you write it, and again when a finding names it.

Contents:

1. [Vietnamese text and fonts](#1-vietnamese-text-and-fonts)
2. [Phones and narrow widths](#2-phones-and-narrow-widths)
3. [Tables and data](#3-tables-and-data)
4. [Focus, keyboard, labels](#4-focus-keyboard-labels)
5. [States, tips and hidden things](#5-states-tips-and-hidden-things)
6. [Pages opened in the Claude app's browser pane](#6-pages-opened-in-the-claude-apps-browser-pane)
7. [Frameworks and tools](#7-frameworks-and-tools)
8. [Web components and host apps](#8-web-components-and-host-apps)
9. [Players, sliders and late loads](#9-players-sliders-and-late-loads)
10. [New platform features and older browsers](#10-new-platform-features-and-older-browsers)
11. [Glass and text over pictures](#11-glass-and-text-over-pictures)

## 1. Vietnamese text and fonts

- **`ch` lies for Vietnamese.** In Be Vietnam Pro, 68ch held ~93 characters per line. Use `em` (`--measure: 32em`).
- **Font `@import` inside a token file vanishes when bundled.** Load `tokens/fonts.css` first (first `<link>` or first
  `@import`).
- **A fallback font without Vietnamese letters breaks words** once the web font is missing: Georgia has no ắ, ế, ữ, so
  the browser borrows each one from Times New Roman and "Ngắn" reads "Ngắ n". Right after the web font, name a fallback
  that has them: `"Times New Roman", "Noto Serif", serif` (Giấy uses this now) or `system-ui, sans-serif`. `standalone`
  names the two fonts when it happens.
- **A web font with `display=swap` moves the page when it arrives** if the text was first drawn in a narrower system
  font: Be Vietnam Pro is 8% wider than Arial and Literata 16% wider than Times New Roman on Vietnamese text, so
  headings and paragraphs gain a line (CLS 0.15–0.16 at 1280 px and 0.31 at 390 px on a long Giấy page). Keep the calibrated block at the
  end of `tokens/fonts.css` / `fonts-local.css` and the `"<font> Fallback"` family right after the web font, as the
  tokens do; copying only the Google Fonts `@import` line drops it.
- **A font can have every Vietnamese letter and still lack ₫.** Geist, Google Sans Flex and Onest do (12/2026): prices show the sign in another
  face. Render "1.250.000 ₫" and "Ổ ế ữ ỵ" before choosing a font. In Archivo the horn of ơ runs into the next t ("lượt").
- **`text-box` trimming is for digits only.** Stacked marks stick out 0.43em above and 0.24em below the trimmed box of Be Vietnam Pro: any
  `overflow` then cuts them. Fine for a big KPI number, wrong for labels and headings.
- **Dates and short numbers.** `dateStyle: "short"` prints a two-digit year in new browsers and four digits in old ones; `notation: "compact"` gives
  "15 N", "2,5 T", which nobody reads. Use `blocks/html/dinh-dang.js` (22/12/2026 · 1,3 triệu · 1.290.000 ₫) and set `timeZone`.
- **Truncation cuts Vietnamese accents.** `truncate` or `overflow:hidden` cuts more than words: stacked marks in Be
  Vietnam Pro rise 0.25em above the font's ascent, so even `line-height:1.5` trims the hook of "Ổ" and `leading-none`
  turns "Ổn định" into "Ön đinh". Give the clipped box `padding-block: 0.25em`, or clip only the inline axis
  (`overflow-x: clip; overflow-y: visible`, ellipsis still works). A fixed-width card whose sub line ends in
  "… 5 phía s…" at 1280 px passes every size and contrast check: let it wrap, widen the box, or keep the full text
  reachable (`text-clip`).

## 2. Phones and narrow widths

- **No viewport meta, no phone layout.** Without `<meta name="viewport" content="width=device-width, initial-scale=1">`
  a phone lays the page out 980px wide and shrinks it: 16px text shows at 6.4px. It is the leading root cause of
  broken AI-made pages (46% in a 2026 study). `viewport` (hard) catches it.
- **`<figure>` keeps 40px side margins.** The browser's default margin left the hero block's product view 208px wide at
  320px, and three grid cells too narrow: "Camera" showed as "Camer" and "23/26" as "23/2", hidden under the next
  cell. Every other check passed. Reset `margin: 0` on figures, give cells room, and shrink padding or numbers with a
  container query below the width where text stops fitting. `text-covered` catches text painted over by the next box.
- **Typing fields under 16px zoom the page on iOS.** Tapping an input, select or textarea with small text zooms the
  whole page in and leaves it there. Use 16px on phones (`font-size: max(16px, 1em)`); `input-zoom` reports them.
- **Scaled SVG text**: 13 px in a 900-wide viewBox renders ~5 px at 390 px. Give the figure a `min-width` inside a
  focusable scroll region, or redraw it vertically.
- **Fit-to-width by `transform: scale()`** (also `scale`, `zoom`) shrinks every label inside: a card diagram at
  `scale(0.55)` turns 12 px into 6.6 px. The gate counts the rendered size; keep the scale floor high enough that the
  smallest label stays ≥ 12 px, or switch to a vertical layout / scroll region below that width.
- **The narrowest width breaks first.** Since 15/11/2026 the gate measures 320px fully (before, only overflow). Look at
  the 320 screenshots, not only 390.
- **A "320p" screen is also 320 px tall.** At 480×320 a `fixed` dialog without `max-height` puts its buttons off screen,
  toasts cover the focused control, and a table of contents or filter block fills the whole first screen. Cap dialogs at
  `calc(100dvh - 1rem)` with `overflow-y: auto` and a sticky action row, and collapse secondary blocks. `sticky bottom-0`
  inside a padded scroll box stops one padding short of the edge: use a negative `bottom` equal to the padding.
- **4K and 8K at 100% scaling** shrink a px page into a small block. Size in rem and grow the root font
  (`reference/multi-screen.md`); `screen-scale` reports a page that does not.

## 3. Tables and data

- **Scrollable regions** (`overflow:auto` tables) need `tabindex="0" role="region" aria-label`.
- **A table can pass the gate yet hide columns** inside its own horizontal scroll (`inner-scroll` soft finding): under
  ~40rem turn rows into labelled stacks, as `bang-du-lieu` does.
- **Stacked rows lose the column headers, and with them sorting.** The kit's `bang-du-lieu` hid `thead` sr-only under
  40rem: on a phone nobody could sort, and Tab landed on invisible sort buttons. The steps file caught it ("click …
  failed" at 320/390). Under 40rem: `thead{display:none}` plus a "Sắp xếp" select.
- **A sort state is a promise.** `aria-sort="ascending"` (or a "A → Z" label) on load means the rows must really be in
  that order: sort on load. The gate passes a lying table; only the screenshot shows it.

## 4. Focus, keyboard, labels

- **A focus ring drawn only with box-shadow vanishes in forced-colors mode** (Windows High Contrast removes
  box-shadow). Add `outline: 2px solid transparent` beside it; the system recolors the outline. Tailwind v4:
  `outline-hidden` (it adds that outline only inside `@media (forced-colors: active)`), not `outline-none`. The kit's
  own shadcn blocks had this until 15/11/2026; `focus` reports it.
- **Any control you hide at some width must leave the Tab order too** (`display:none`, not clipping): sr-only elements
  still take focus.
- **Label in name** (WCAG 2.5.3): a button showing "NV" needs "NV" inside its `aria-label`.

## 5. States, tips and hidden things

- **Without a steps file the gate measures the first render only.** Give every state a URL switch
  (`?trang-thai=tai|loi|quyen`, `?mo=1` for open dialogs/toasts) and pass them with `--query`, and put the clicks
  (error → sending → success, open menu, sort) in `<page>.steps.json`. Both A/B agents who scripted states found bugs
  the default run missed; the kit's own table did too.
- **A tip must not cover the next control.** A floating bubble over the settings below hid a switch and failed
  contrast; put tips in the flow right under the control they explain. Watch CSS inheritance too:
  `.setting p { color: var(--text-2) }` also greys the text inside a tip.
- **`[hidden]` loses to `display:grid/flex`** set by a class: hidden panels show anyway. `_base.css` has
  `[hidden]{display:none!important}`; keep it when you write your own CSS.
- **A state shown only after the page's own timer** (a fake "sending…" for 900 ms) needs a `wait` in the steps file:
  the gate waits for the network to go quiet, not for timers. A note names the states where the page went on by itself.

## 6. Pages opened in the Claude app's browser pane

- **The pane drops every linked stylesheet.** It opens `file:///…/page.html` as `data:text/html,…`, so
  `<link href="core.css">` never resolves: bare Times text, empty `--accent`, while the gate (over http) passed
  (10/11/2026, a Giấy report page). Fix: `design-kit inline <page.html>` puts `core.css`, `<direction>.css` and
  `_base.css` into `<style>` tags in place and keeps the font `<link>` as an extra.
- **Do not embed fonts as base64 for the pane:** it opens a file of at most 512 KiB (524,288 bytes opened, 524,289 did
  not; the encoded URL length does not matter). The `standalone` check catches all of this.

## 7. Frameworks and tools

- **shadcn CLI** once wrote `import { cn } from "cn"` and installed an unrelated npm package `cn`: after `shadcn add`,
  grep for `from "cn"` and fix to `@/lib/utils`; resize inputs/buttons to 44 px (`h-11`); drop the `ring-*`
  and `outline-*` focus classes and let one `:focus-visible` rule draw the ring: `ring-ring/50` reached only 1.38–2.19:1 on light backgrounds
  in the kit's own blocks until 22/12/2026, while the gate said ok.
- **tailwind-merge replaces, not adds**: `className="max-w-md"` on a shadcn dialog drops its `max-w-[calc(100%-2rem)]`
  mobile margin. Use `sm:max-w-md`.
- **A color passed by `className` to an `asChild` button loses.** `AlertDialogAction` wraps `Button asChild`, which joins the
  two class strings without merging, so the default variant's `bg-primary` beat `bg-destructive` and a delete button
  showed as the primary one (until 13/12/2026). Pass `variant="destructive"`.
- **`npx @google/design.md lint`** silently does nothing: use `npx -p @google/design.md designmd lint DESIGN.md`.
- **Fix the finding, not the layout.** In the A/B test an agent cleared `nested-cards` by pushing the stock and delivery
  panels below a long table, and lost the dashboard. Compare the 1280 px screenshot before and after each round.

## 8. Web components and host apps

- **An old Impeccable engine does not see inside shadow DOM** (before 0.1.35 it missed 9.9 px text and 1.55:1 contrast in an open
  shadow root). The kit pins a newer one since 22/12/2026; the `impeccable` skill may still ship an older binary;
  when the gate runs on that one, the `renders` line says so: run `design-kit setup --download`.
- **A component that lives inside a host app** (a Home Assistant card, a widget) needs a test page that provides what
  the host provides: its custom elements (`ha-card` as a block element, `ha-icon` at `--mdc-icon-size`), the data
  (`hass`), `lang="vi"`, the viewport meta and a width that follows the viewport. Findings caused by the test page are
  not the component's: say which ones you set aside and why.

## 9. Players, sliders and late loads

- **A home-made seek bar freezes.** `input` sets a "dragging" flag and `change` clears it, but dragging away and dropping on the starting value
  fires no `change`: the bar and the clock stop. Clear the flag on `pointerup`, `pointercancel` and `blur` too (after one tick).
- **A slow load lands on the wrong screen.** The item opened first arrives after the one opened second, or the previous person's item
  shows on the next person's screen. Number every load and drop the ones that come back late.
- **A type-ahead list takes the item of the old list.** Typing "in ph" and Enter at once runs whatever was highlighted before the results came
  back. On Enter, compare the words the list was built for with what the field holds now; if they differ, search again and take the new match.
- **Parts filled by a script at the end of the page jump on a slow line.** The first half of the HTML is painted, then the script grows an empty list
  or chart and pushes the rest down (CLS 0.15–0.26 in three blocks; zero on a fast machine). Write the first state in the HTML or reserve the
  height with `:empty` / `:not(:has(…))`, and give grid items an explicit cell when their order in the HTML differs from the screen.
- **Lighting words by `audio.currentTime`** must check that the audio is already that item's, or the new text lights up on the old clock.
- **Full-page screenshots change the emulation**: a page taller than the screen loses `any-pointer: coarse` and forced colors in a `fullPage`
  shot. Resize the viewport to the page, then take a normal shot.

## 10. New platform features and older browsers

The kit's floor is Chromium 108 (Samsung and LG TVs of 2024; the React blocks need 111, Tailwind v4 asks for it). A page there must work and look right
without the new feature. `--profile tv` measures the colors (`tv-engine`).

- **`oklch()`, `color-mix()`, `lab()`, gradients `in oklab` need Chromium 111, nested rules 112, `image-set()` 113, `light-dark()` 123.** In a custom property they turn fills transparent on a 2024 TV: the kit's own
  smart home block was black text on black there. A plain line above does not help. Redefine the variables with plain colors right after the last rule that uses
  those functions: `@supports not (color: oklch(0 0 0)) { :root { --bg: #0b1322; } }`. The kit's tokens and `doi-mau` output carry that block already.

- **Never put a new function in a custom property without `@supports`.** An old browser drops an unknown *property*, but it keeps an unknown
  *variable* and fails where it is used: `--bg: light-dark(…)` makes the background transparent and the fallback line above it is lost too;
  `--ease: linear(…)` removes the whole `transition`. Old value outside, new value inside `@supports`, written out (no `var()` in the condition).
- **CSS nesting** below Chrome 120 loses the nested rule *and* the declaration right after it. Write flat CSS.
- **`[popover]`** below Chrome 114 shows its content in the page, and `showPopover()` throws. Keep the `_base.css` rule and `_lui.js`. In every
  browser: set `display: grid/flex` only under `:popover-open`, or the closed menu shows.
- **`position-area` with one word** (`bottom`) or `span-all` overflows the screen in some 2025 versions: use two words, plus `position-try-fallbacks`.
- **`closedby="any"`**: in Chrome before 154 the tap that closes it also hits the button underneath. Never on a dialog that asks a question.
- **`appearance: base-select`**: only with `pointer: fine` (a phone keeps its own picker), with a `min-width` (the box shrinks to the chosen label).
- **`color-mix(in oklch, …)` with a neutral turns the hue**: red mixed with blue-tinted ink goes pink. Mix in `oklab`.
- **`container: x / inline-size scroll-state`** is dropped whole by a browser that does not know `scroll-state`: write the plain line first.
- **View transitions**: move focus at `updateCallbackDone`, not at `finished`. Do not use them where people click many options in a row.
  Between two pages (`@view-transition { navigation: auto }`): leave it off. Going back to a page that called `history.replaceState` and is not cached
  throws "Transition was aborted because of invalid state" in that page, and a `pagereveal` listener does not catch it.
- **Reading a color right after switching the theme** returns the old one when a reduced-motion rule leaves a 0.01 ms transition: wait two frames.
- **A theme forced to light** needs `color-scheme: light only` (Safari 27.3 darkens light pages on a dark machine for people who turned that on).

## 11. Glass and text over pictures

- **Glass is for the floating layer only** (`.bar`, `.pop`), at most three at once, never on cards, never glass in glass, never over a flat color.
- **Judge it at the worst backdrop**: put pure white, then pure black behind it. White at 8% with a 20 px blur drops to 1:1. End the filter with a
  clamp (`contrast(.35) brightness(1.5)` light, `brightness(.5)` dark), keep the tint near .7, use weight 500 or more.
- **The machine's "reduce transparency" reaches only Chrome and Edge**: give the app its own switch (`data-trong-suot="tat"`).
- **A menu inside a glass bar must be a `popover` or a modal dialog.** Those sit in the top layer and still blur the page; an ordinary child of the
  bar reads only the bar, so its own blur does nothing.
- **`backdrop-filter` makes a containing block**: a `position: fixed` child is placed inside the bar, not on the screen. Fading a wrapper
  (`opacity` below 1) empties the blur: animate the glass element itself.
