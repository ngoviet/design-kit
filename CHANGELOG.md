# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.12.1] - 2027-01-02

### Changed

- **Impeccable engine 0.1.55 → 0.1.59.** Same rules, and the same findings on the kit's blocks and test pages. Run `design-kit setup --download` once after updating.

### Fixed

- **The gate says so when it runs an Impeccable engine other than the pinned one.** On a machine with the Impeccable skill and without the pinned engine, which is what every engine update left behind, `check`
  used the skill's own copy and never mentioned it: engine 0.1.16 read "ok" on a page where the pinned one reports two hard failures. The `renders` line, a note, `design-kit` and `setup` now name that engine and
  the command that fixes it. The verdict and the exit code do not change. An engine you set with `IMPECCABLE_BIN`, or a skill that ships the pinned build, is left alone.
- **A finding the older engine cannot see is no longer called "fixed".** `since_last` and `--recheck` do not compare two runs that used different engines this way.
- **A page that changes its own address while the server is still answering is no longer taken for the next page.** The gate could report "pass (on /other)" for a page that never left (a slow file download, HTTP 204), and
  name a page that did leave after the address it only showed in passing. It depended on how fast the server answered.

## [0.12.0] - 2027-01-01

### Added

- **`view-title`** (soft): after the last click or key of a state opens a new view, its heading has to be on screen. People who press "Send" at the bottom of a long form used to land in the middle of the
  confirmation, and the gate passed it, because the heading was on the page. The finding says why it happens: focus moved with `preventScroll` and nothing scrolled, a view swapped in place, or
  `history.go()` making the browser put the old scroll position back. `data-view-ok="<why>"` marks a deliberate exception.

### Fixed

- **Block `trinh-tu`: the "booked" view could open with its heading out of sight** on a phone with a low screen or held sideways (26 of 60 runs). If you copied this block, add `history.scrollRestoration = "manual"`
  where its script starts; right before `history.go()` it has no effect.
- **A page that sends people elsewhere while it is still downloading is now named where it lands.** The gate measured the page it ended on but reported it under the first address, with nothing to say so; on a fast
  machine with small files it rarely happened.

## [0.11.2] - 2027-01-01

### Changed

- **The skill says which reference files to read before building and which to leave for later.** In 0.11.1 agents opened `gate.md`, `blocks.md` and `themes.md` at the start of nearly every page, so the shorter
  `SKILL.md` saved nothing. `gate.md` is now for a finding that `check --help` does not explain, `blocks.md` for when the list in §2 is not enough, `themes.md` for apps with a theme picker or your own palette. In four
  test pages agents read about a quarter less of the skill; all four passed the gate.

## [0.11.1] - 2027-01-01

### Changed

- **The skill costs about 4,800 tokens each time it is used, down from about 7,000.** The table of blocks moved to `reference/blocks.md`; what a run opens, the profiles, `check-image` and `check-mod` to
  `reference/gate.md`; choosing a brand color to `reference/themes.md`. `SKILL.md` keeps the rules, the steps format and the thresholds, and says when to open each file.

## [0.11.0] - 2026-12-31

Five things `check` used to pass and no longer does. A page that passed `--strict` on 0.10.0 can now exit 1; each line says what to do.

### Changed

- **A hard check that was not measured no longer counts as a pass.** When the Impeccable engine is missing or fails, the status reads `not fully measured` and `--strict` exits 1.
  Run `design-kit setup`, or pass `--no-impeccable` to leave it out on purpose.
- **A page that sends you to its sign-in page is not a pass for the page you asked for.** The verdict names the address that was measured, and `--strict` exits 1. Give steps that sign in and
  end on `expect`, or check the sign-in page under its own address. Any other page that moves by itself is still measured where it lands, and its verdict says where (`pass (on /vi/)`).

### Added

- Steps action **`expect`**: `{ "expect": "#loi" }` or `{ "expect": ["#loi", "Nhập số điện thoại"] }`. It waits up to 5 s for the element (and the words) to show, then fails the state.

### Fixed

- **A click or key that changes nothing** passed, because the earlier view was measured a second time under the state's name. It is now a hard `steps` finding.
- **Text printed over other text** passed when one of the two was positioned absolutely, or when neither had a background. So did a paragraph whose line-height is so small that its own lines collide. It is now a hard `text-covered` finding; `data-overlap-ok="<why>"` marks a
  deliberate effect. Text under an opaque box that is positioned absolutely is still not reported.
- **A label shown as a button for an input the keyboard cannot reach** (`<input type="file" hidden>`) was a soft `keyboard` finding, so `--strict` passed it. It is now hard.

## [0.10.0] - 2026-12-31

### Added

- **`design-kit check-video <file|dir>`**: checks MP4, MOV, WebM, animated GIF and caption files (.srt, .vtt). Pictures are decoded by your own browser, nothing is uploaded and
  ffmpeg is not needed. Hard: flashing that can set off seizures (WCAG 2.3.1, red flashes too), a file that is cut short, QR codes that do not read, captions that can never be shown,
  placeholder text, the rules of the place (`--for reels|shorts|tiktok|youtube|web`). Soft: caption length and speed, stripes or squares that swap light and dark (also listed as not measured), black bars built in,
  the index at the end of the file. It saves one picture per scene, for `check-art` to measure the words in them. Loudness, speech and flashing in HDR video are not measured; HEVC needs
  a graphics card that decodes it.
- **QR codes and barcodes in `check-art`** (`code`, `code-print`): decoded with a bundled zxing (no download). Empty margin, dark on light, size at which it is shown or printed,
  leftover example addresses, the checksum of VietQR and EAN codes, and whether the code holds what the picture says (`codes` in the regions file).
- **Charts** (`chart`, `chart-colour`): in `check-doc`, read from the file: columns, bars and areas that do not start at 0, 3D, slices that do not add up or hold a total, labels typed
  over the data, too many or too similar colours. The newer Office kinds (waterfall, treemap, funnel) are listed as not measured, so `--strict` can now stop on a file that passed before. In `check-art`, measured in the picture once the columns or slices are boxed (`charts` in the regions file).
- Skill reference `reference/video.md`; `reference/artwork.md` and `reference/documents.md` cover codes and charts.

### Fixed

- `check` listed the script errors of one page in the order they arrived, so two runs of the same page could differ.

## [0.9.0] - 2026-12-31

### Added

- **`design-kit check-art <file|dir>`**: checks ads, posts, covers, banners and flyers, and the files they come from: PNG, JPEG, WebP, AVIF, GIF, BMP, Photoshop (.psd,
  .psb), Illustrator (.ai) and PDF, such as an export from Canva. Live text is found in the file. Text that is only pixels is read and boxed by the agent in a small
  regions file, and the command measures it: contrast at the worst spot behind the letters, size on a phone or in print, margins, blur, fonts, print resolution. It names
  the nearest colour that passes. `--for reels|instagram|link|youtube|youtube-banner|zalo|google-play|merchant` adds the size, shape and covered parts of the place. A
  review sheet shows the picture with numbered boxes, at real phone size, in grayscale, blurred, and where colour differs most. CorelDRAW files are only read: fonts,
  linked pictures, leftover placeholder text. No file is changed and no beauty score is given; what could not be measured is said and fails `--strict`.
- Skill reference `reference/artwork.md`: how to box the text, what to change for each finding, how to diagnose layout, colour, order and focus with evidence from the
  sheet, and what to do when only the flat picture is left.

### Fixed

- `check-doc` let faint text pass when it shared a line with strong text: pdf.js joins two colours into one piece of text and only the strongest was measured. Each group
  of letters is now judged by its own colour.
- `check-doc` dropped a correct contrast finding on a long line whose faint part lay beyond the first 1,600 pixels of the enlarged second look.
- A `check-doc` contrast finding on text that runs over two backgrounds named the colour of the good one next to the ratio of the bad one.
- `check-doc` measured text in a PDF page with a `UserUnit` over the wrong width.

## [0.8.0] - 2026-12-30

### Added

- **Criteria for documents, print, graphics and media** (`docs/tieu-chi-tai-lieu-va-hinh.md`, in Vietnamese): Office files, PDF, EPUB, print, product
  labels, QR and barcodes, receipts, signs, charts, diagrams, maps, ads and store images, subtitles, email, README, AI-made content and design files. Each
  row says where it comes from: law, standard, research, vendor or the kit's own convention. Office files and PDF have a command now (below); every other
  row is a manual gate.
- **`design-kit check-doc <file|dir>`**: checks Word, PowerPoint, Excel and PDF files without changing them. Read from the file: real headings and slide titles,
  alt text, header rows, numbers and dates stored as text, totals that miss a row or do not add up, amounts without separators, error values, red-only negatives, column width, print setup, fonts,
  proofing language, PDF tags and embedded fonts. Measured on the drawn pages: contrast, against what lies right behind each piece of text. It saves
  page sheets for the human look. A hard check that could not be measured fails `--strict` instead of passing in silence, and so does an old `.doc`, `.xls`
  or `.ppt` in the folder. One file that cannot be read does not cost the others their results. Checking a file contacts no other machine: Office is not used
  on a file that would make it fetch something, and a Word file that imports a web page is not drawn at all.
- **`design-kit fix-doc <file> --ra <new file>`**: writes a repaired copy of a Word, PowerPoint or Excel file. It does what needs no judgement, takes the rest
  from `--answers` (alt text, heading levels, header rows, how to read an ambiguous number), and copies every part it does not touch byte for byte. The copy
  is compared with the original element by element first; a difference no fix declared means nothing is written. Signed, restricted and
  password-locked files are refused.
- **`check-doc <copy> --against <original>`**: after a restyle by an agent, by hand or by another tool, compares the content of the two files and reports each
  word, number, formula, picture, chart and link that was lost or changed, deleted rows and columns, units and currencies that disappeared, and numbers
  hidden or cut by their format. New styles, split paragraphs, text turned into a table and other separators count as the same content.
- `design-kit setup --docs`: downloads the pinned pdf.js (sha512 verified) that `check-doc` draws pages with, and says whether LibreOffice was found.

### Fixed

- **Windows: programs are no longer looked up in the current folder first.** `check-mod` starts `claude` and `taskkill` by name, and Windows would have run a
  file of that name lying in the folder the command was started from, such as an unpacked download.
- `check-image`: a contact sheet for a file deep in long folder names could not be saved, because its name passed 255 bytes. Such names are now shortened.

## [0.7.0] - 2026-12-28

### Added

- **Design philosophies that decide something** (`skills/design-kit/reference/philosophies.md`): honest choice and error-proofing always, then one lead
  and one counterweight per product out of Rams, Gestalt, Norman, Tufte, Cooper, Raskin, Calm, Seamful, Slow, Swiss, emptiness, the AI as an
  accountable delegate, attention on loan, one ink first, and familiar frame with one signature. Each has decisions, a sign to look for in the
  screenshot, what it harms, and how strong its evidence is; the kit's own numbers are marked. It also lists five beliefs the sources do not support.
  Every DESIGN.md has a "Triết lý" section that suggests two and asks which element carries each.
- Soft check `label-gap`: a label stacked above its field but as near to the field before it (`data-label-ok`).
- Soft check `primary-count`: more than two different filled buttons in the first screen or an open dialog (`data-primary-ok`).
- Soft check `consent-default`: consent, advertising or data sharing already switched on when the page opens (`data-consent-ok`).
- Soft check `tv-engine` (`--profile tv`): colors that disappear in the browser of a 2023–2024 TV, which does not know `oklch()`, `color-mix()` or `lab()`
  (`data-tv-ok`). It reads the page's stylesheets and color attributes as that browser would and compares each element with itself, so it needs no old
  browser: fills, text, shapes, layers drawn with `::before`, field borders, focus rings. What gets lost to `image-set()`, gradients mixed `in oklab` and
  nested rules counts too.
- **New screens**: `--sweep` also measures a wide foldable (669x867, 951x585) and wall panels (960x480, 1024x600), `fold` the wide foldable held
  sideways, `safe-inset` the `safe-area-max-inset-*` values. `reference/multi-screen.md` covers in-app browsers, wall panels, TV engines by model year,
  headsets, glasses and HDR.
- **An idle screen for panels that stay on** in `nha-minh`: with `?cho=5` the screen goes black after five minutes without a touch and shows a dim clock that
  moves every minute, so an OLED panel keeps no trace of it. The first touch, key or mouse move only wakes it and never presses what lies under the finger.
  An unlocked door, or a lock that does not answer, stands out in amber there. "Bật màn hình chờ" in the quick panel starts it by hand.
- `node scripts/thu-tv.mjs` puts six blocks on a real TV: it prints an address in the home network, the TV's browser opens each block, and the answers given
  with the remote ("Được", "Hỏng") land in `.design-kit/thu-tv.jsonl` with the browser's version and what it lacks.
- `tokens/fonts/OFL.txt`: the license and copyright lines of the eight self-hosted font families.

### Changed

- **`check` opens a browser for every 4 pages measured at once.** One browser keeps one core busy, so more pages in it only wait. 111 pages on a
  24-core machine: 165 s with `--jobs 12` in one browser, 121 s in three. The default is still 3 pages at once; `--jobs` takes 1 to 16.
- **An installed Edge or Chrome puts pages together on the CPU** (`--disable-gpu-compositing`): every new tab used to set up its own path through the
  graphics card. The same 111 pages with the same findings: 182–209 s instead of 229–256 s. Screenshots differ along the edges of curves and thin lines;
  WebGL still uses the card. With both changes a run takes about 40% less time than 0.6.1 at its fastest (`--jobs 12` against
  `--jobs 8`, same machine): 118 s against 206 s at noon, 165 s against 272 s on a slower night.
- **The floor is Chromium 108, not 111** (2024 Samsung and LG TVs run 108). Tokens, themes, `doi-mau` output and blocks carry plain colors for
  browsers without `oklch()`; on those the fills used to turn transparent. The React blocks still need 111, as Tailwind v4 does.
- A step that timed out while pages were measured together is tried again alone before it counts as a failure; the same broken step on several pages is
  tried again once.
- `tro-chuyen` says in words that it is an AI (Law 134/2025/QH15); `gio-hang` shows tax and the delivery date before the order button (Law
  122/2025/QH15). `nha-minh`: the pause button is outlined, so the filled button is the one to press.
- `SKILL.md` is about 7% shorter: the list of checks is in `check --help`, which now names every one, with the attribute that marks an exception.

### Fixed

- `check` survives a browser that closes or crashes: it opens a new one and measures the pages that were in it again, alone, also when that happens under the
  last page of a run or in a later pass over a page. Only a page that takes the browser down every time fails. An error in the gate itself costs a page one
  more try instead of the verdict.
- **`check` always ends.** A page caught in a script that never ends, a browser killed while it opens a page, or an Impeccable engine that got stuck used to
  leave the run waiting forever with nothing printed. A page that gives no answer for 60 s is now closed and fails `render` ("the page gave no answer"), after a
  second try alone when other pages were measured beside it; those keep their results. The engine gets stuck about once in 65 runs, right after it opens its
  browser: it is stopped after 30 s and asked again, up to three times, and its browser and 20 MB profile go with it.
- Ctrl+C, `kill` and a closed terminal end `check` within seconds (exit 130, 143, 129) and close every browser, the engine's too. `kill` used to go on for half a minute
  and call every page failed; Ctrl+C could leave the engine's browser running.
- A state that ends by itself (a toast, a confirm that expires) is held while it is measured: timers of a second or more still pending when the steps are
  done are dropped. On a busy machine `nha-minh #xin-mo-khoa` failed contrast in the middle of its own six-second cancel, and a toast that had
  already gone read "ok". One load still lets the timers run for up to 3 s: what they throw is a hard `errors`, and a note names the state when the page
  went on to a view nobody measured ("sending…", then "sent", or a QR code), with the `wait` that reaches it, or opened another page.
- `lang` no longer fails a French or Portuguese page, nor an English one with a few Vietnamese addresses, as "Vietnamese text". It looks for letters only
  Vietnamese has, in the accented texts and in the lowercase words. Prices ("199.000đ"), code and lines made of names ("iPhone 17 Pro Max") do not count, a
  label repeated under every product counts once, and text typed with combining marks is read as it looks.
- `focus`: a button that fills a card or the screen is not covered by the text on its middle, as long as its ring shows on all four sides.
- `text-covered` sees a box outside a web component that covers text inside it, and leaves out text that its own scroll box has scrolled out of view.
- `contrast-px` also measures text under a see-through link or button that covers a whole card or screen. `axe` leaves such text open, so near-black text on
  black used to pass.
- `lcp` no longer counts the gate's own picture of the page: on a long page that picture draws text far below the first screen for the first time, and a
  page that was ready after 0.1 s read 10.5 s.
- The fonts Windows 11 and macOS ship (Bahnschrift, Hoefler Text, DIN…) are no longer reported as web fonts that did not load.
- A headline inside an open dialog that fills the screen no longer fails `text-occlusion` (hard) for the card hidden below the dialog.
- `virtual-keyboard`, `glass`: fields and text inside shadow roots and slots are measured. `tv-nav` says so when a page has more than 60 controls.
- `tv-nav` puts a set of tabs back after trying its arrow keys: everything below the tabs used to be reported as out of reach. `tv-safe` and `safe-inset`
  leave out text cut off by its own box, such as a caption for screen readers.
- Blocks with `data-dk-xa`: the side bar of `thanh-ben` and the contents list of `bai-viet` stay out of the 5% a TV may crop, Right reaches the chart of
  `thanh-ben`, and Arrow Down on a row's menu button in `thuc-don` goes to the next row instead of opening the menu.
- **`--sweep` is no longer dropped on a page that shows the time** or scrolls a box to its newest item. The gate compares the resized page with a fresh
  load; the minute had changed between the two, or the box stood elsewhere, so it called the layout different and skipped the in-between sizes. Every width
  is still measured on a fresh load then, and the in-between sizes on a page of their own: the page width first, before anything scrolls, then the checks that
  scroll. When scrolling changes the page, a note says which checks were not measured there. `thanh-ben` had lost its sweep on every run.
- A button half under the field of a stuck bar no longer fails `axe` `target-size` (hard): scrolling clears it. One that stays covered wherever a person
  can scroll still fails.
- **Blocks on a wide foldable held like a book**: `trinh-tu` puts the steps on one half and the current step on the other, `bieu-do` gives each half a column
  of cards. Twenty controls used to sit on the crease. The chart of `thanh-ben` stays at the newest hour when the phone turns or the window is dragged to
  another size, and `nha-minh` lets its top bar go on screens up to 512 px high.
- `kinh` with a color theme, more contrast and the reduce-transparency switch: menus keep the strong border. It was as faint as 1.4:1.
- `gio-hang` with `data-dk-xa` and the reader's text at 200%: the total moves below the items. It used to cover their names, squeezed to 0 px.
- `image-density`: an address with a comma in `srcset`; a state limited to widths other than the default ones; backgrounds at `100%` and the poster of a
  video. A `fixed` background is measured against the screen it fills, a turned photo by its own sides. Each file is read once, six at a time, and a note says
  how many did not answer within 3 s or came after the eightieth instead of leaving them out in silence.
- `check-image`: an icon too small to be measured gets no score for thin strokes instead of a full one.
- `--query "?a=b"`, copied from an address bar, opens the same page as `a=b`.
- The cache no longer hands out screenshots that another run has written over. `inline --ra` into another folder rebases icon, manifest and preload links.
- An Impeccable engine that cannot be started is reported as such instead of ending the run. The stop hook also counts pages already staged with `git add`.
- `check` no longer dies on a page that is both very wide and very tall (one unwrapped line of 6,000 characters on a 24,000 px page). The full-page
  screenshot passed 2 GiB, the browser stopped, and the run ended with `code: UNKNOWN` and no results; the page now gets its hard `overflow`.
  A screenshot stops at 16,384 px a side, past which Chromium repeats the picture, and the overflowing part is cut at 67 megapixels, never narrower
  than the viewport. A note gives the size kept and the size of the page; it replaces "screenshots repeat the top of the page".
- A screenshot that cannot be saved costs that picture only: a note names it and the measurements stay.

## [0.6.1] - 2026-12-22

### Fixed

- Blocks no longer turn on transitions between two pages (`@view-transition` in `_base.css`, new in 0.6.0). Going back to a page that had changed its
  address with `history.replaceState` could throw "Transition was aborted because of invalid state" in that page. If you copied `_base.css` from 0.6.0,
  delete that line. Transitions inside a page (`trinh-tu`) stay.

## [0.6.0] - 2026-12-22

A new edition of the design system: styles that differ in shape, twenty themes, current web platform features with a floor, seven new blocks,
and a gate that no longer says "ok" about something it did not measure.

### Added

- **Material tokens by role** (`tokens/core.css`): `--card-*`, `--pop-*`, `--bar-*`, `--btn-*`, `--r-btn`, `--r-input`, `--r-chip`, `--bw`,
  `--bw-ctl`, `--corner`, `--row-pad`, `--ease-spring`, with the classes `.surface`, `.bar`, `.pop` in `_base.css`. A direction now decides
  shape, material and motion, not only color and font. Moving the three old directions onto them changed no pixel (168 screenshots).
- **Three directions**: `kinh` (glass on the floating layer only, over real pictures, with a brightness clamp so text holds 4.5:1 whatever
  lies behind), `net` (dense and quiet: structure by tone, small radii, ink buttons) and `vui` (chunky shapes, buttons with a lip, springs).
  New self-hosted fonts, chosen for full Vietnamese and the ₫ sign: Hanken Grotesk, IBM Plex Sans, Baloo 2, Nunito, with calibrated fallbacks.
- **High contrast for every direction**: with `prefers-contrast: more` text and status colors reach 7:1, lines 4.5:1
  (`scripts/sinh-tuong-phan.mjs`; `doi-mau` recomputes it for a brand hue).
- **Eleven themes** (twenty in all): Rõ chữ (maximum legibility), Mực tàu (almost no color), Sen Tháp Mười, Đêm Sài Gòn, Vịnh Hạ Long, Tím Huế,
  Lúa chín, Đông Hồ, Mai đào Tết, and Catppuccin and Dracula (MIT). `sinh-themes.mjs --chi id,id` writes only the ones you want.
- **Seven blocks**: `thuc-don` (menus, tabs, accordion, help), `tim-chon` (search with suggestions, command palette), `tro-chuyen` (AI chat),
  `gio-hang` (cart and checkout), `bieu-do` (charts with their table), `bai-hoc` (listening lesson with karaoke subtitles), `nha-minh` (smart
  home panel). Shared helpers: `_lui.js` (popover, command and closedby fallbacks) and `dinh-dang.js` (Vietnamese dates, numbers, money).
- **Platform features in the blocks**, each with a fallback down to Chromium 111: popover with anchor positioning, styled selects, invoker commands,
  view transitions, animated `<details>`, scroll-driven edge fades, container style queries for density, `corner-shape`, `linear()` springs.
- Soft check `glass`: contrast of text on `backdrop-filter` surfaces with pure white and pure black behind them, glass inside glass, more than three
  glass surfaces on a screen. Soft check `word-break`: an ordinary word or a grouped number broken in the middle by a narrow box.
- `copy` also flags text that explains the build to the reader ("localStorage", "mock data", "dữ liệu mẫu").
- `design-kit update` prints the command that installs a release from GitHub. The SDK's own version would have installed whatever package someone
  registers as `design-kit` on npm.

### Changed

- `dam` in dark mode is a deep red-brown instead of near-black; `--lh-tight` 1.2 → 1.25; hover shades are mixed in oklab (red no longer turns pink);
  a chosen light theme declares `color-scheme: light only`.
- A theme without a face of its own keeps the heading font of the direction.
- Impeccable engine 0.1.27 → 0.1.55 (sees shadow DOM, adds `hover-layout-shift`), playwright-core 1.66.1, `@google/design.md` 0.5.0. Node.js 22 or later.
- `hover-only` lists hidden controls as a touch device, then hovers with a mouse, in the normal browser. `text-zoom` also runs at phone width.
  `check-mod`: a run cut short is a hard failure. `kiem-mau` also reads the block that follows the system's dark mode (63 pairs per file).
- `text-min` no longer fails a superscript, subscript or footnote number (`m²`, `H₂O`, `[12]`: up to four characters in `sup` or `sub`, in text of 12 px or
  more, at least half its size). A label such as "New" in a `<sup>` still fails.
- `check-mod` says `nothing to measure`, not `pass`, for a mod that drew nothing of its own in any mount; the checks that need a drawing read "not measured".
- `doi-mau --ra` refuses to replace a file it did not make; add `--force`.
- Finding ids of `hover-only`, `stress` long words and "failed to load" errors change once.

### Fixed

- **The gate said "ok" for checks that did not run.** They now read "not measured", in the table, the status line and `since_last` (#18).
- A page that navigates or reloads itself no longer ends the whole run, and is judged where it lands on a fast machine too; a Vite build with `/assets/` paths and pages outside a repository load
  their files; late content is awaited in every extra load.
- Text that fades in on scroll is measured the way a reader sees it (it was skipped, or caught half way). Dialog focus is asked before the gate's own Tab
  presses; open Radix menus no longer fail `aria-hidden-focus`; text with a shadow is measured; a transparent outline is not a focus ring.
- `measure` counts the longest real line, `long-form` skips fields in a closed `<details>` (#4).
- `check-image`: JPEG and WebP called enlarged, photos failing 1.4.11, animated images called empty, Figma clip paths read as colors, UI icons judged as logos.
- Hook: no repeated block for a page already answered for, sees pages a subagent checked, does not count a check that never ran.
- React blocks: the focus ring was 1.38–2.19:1 on light backgrounds. Blocks: keyboard focus after closing menus, toasts and busy buttons, the booking flow
  that forgot its step, search without accents, the theme restored from the back/forward cache, and about twenty more.
- A part of a page that wears another direction (`data-dk` inside `data-dk`) keeps its own radii, body line height, UI font and springs.
- Blocks no longer jump when their HTML arrives slowly (`bai-hoc`, `bai-viet`, `bieu-do`: CLS 0.15–0.26 → 0).

## [0.5.0] - 2026-12-14

### Added

- Screens from 320 px (wide or tall) to 8K. `check` accepts sizes up to 8192; `--sweep` reaches 7680×4320 and saves
  viewport screenshots of the very large and very short ones; `--profile devices` adds 480×320.
- `--sweep` measures 32 sizes (was 16): the low ends 320×256 (WCAG reflow), 360×400 (a flip phone's cover screen),
  500×495 (the smallest Quest browser window) and 568×320; sizes common in StatCounter 11/2026 (375×667, 800×1280, 1440×900, 1470×956, 1920×1200); a portrait kiosk
  1080×1920; 3440×1440 and 5120×1440; 4K (also on its side), 5K and 8K. A swept size may share its width with a measured
  one (320×256 beside 320×568): findings there read `light/320x256`, and `--recheck` sweeps again for them.
- Soft check `screen-scale`: from 3840×2160, a page whose text stays at desktop size.
- Soft check `dialog-fit`: an open dialog with a button you cannot reach, or, with three or fewer controls, cannot see.
- Soft check `text-scale`: a page whose text all follows the reader's font size but has no
  `<meta name="text-scale" content="scale">` (Chrome and Edge 146+ on Android then ignore the phone's text size), or a
  page with it that fixes the root font size. Every block now carries the tag.
- Soft check `virtual-keyboard`, for pages with `interactive-widget=resizes-content` (by default Chrome 108+, Firefox
  132+ and Safari only lay the keyboard over the page, and a note says so): at phone width with the on-screen keyboard
  open (420 px left, then 150 px with the phone held sideways), each typing field is focused the way a tap does it; one that stays out of view (a fixed dialog taller than what is left) or sits under a
  fixed or sticky bar is reported. A button laid over the field (Show password) does not count; `data-vkeyboard-ok`
  marks a deliberate one.
- Soft check `image-density` and two more loads per page: 390×844 at device pixel ratio 2 and 1536×864 at 1.25. An
  `<img>` or a cover/contain background whose file has fewer pixels than Lighthouse's rule asks (0.75 × the ratio ×
  the drawn size, the full ratio for images up to 64×64) is reported; overflow is measured there too. `--no-density`
  skips the two loads. States after steps (an image viewer that opens on a tap) are worked out without a reload: at
  the phone width for 2x and the widest for 1.25x, the file the browser would pick from `srcset` and the `sizes` it
  computed. A `sizes` smaller than the drawn width is named as the cause.
- Calibrated fallback fonts: `tokens/fonts.css` and `tokens/fonts-local.css` now end with `@font-face` rules for
  `"Be Vietnam Pro Fallback"`, `"Literata Fallback"`, `"Bricolage Grotesque Fallback"` and `"JetBrains Mono Fallback"`
  (one per weight and style of the web font), and every token font stack names them right after the web font. Each is
  a system font scaled with `size-adjust` and given the web font's ascent and descent (`ascent-override`,
  `descent-override`, `line-gap-override`), so text drawn before the web font arrives already takes its room and
  nothing moves on the swap. Sans: Arial, else Liberation Sans (Linux), else Arimo (ChromeOS); serif: Times New Roman,
  Liberation Serif, Tinos; mono: Consolas (Windows only; elsewhere `monospace` is already 0.6em wide). The pairs share
  their metrics, so one set of numbers serves all three. Measured on Vietnamese prose and headings from the repo docs
  with Edge 159 on Windows 11 and Chrome 158 on Ubuntu 24.04 (fonts-liberation 2.1.5, as in the CI image); not
  measured on macOS; Android has none of these fonts and keeps the next font in the stack. CLS of two long Giấy pages
  loading Google Fonts (`check --no-cache`, three runs each, Edge 159): a report page 0.153–0.163 → 0.003–0.037 at
  1280 px and 0.305–0.308 → 0.002 at 390 px; a page built from the docs 0.010–0.012 → 0.027 at 1280 px (a brief state
  while the Latin subset of Be Vietnam Pro has arrived and the Vietnamese one has not) and 0.020 → 0.000 at 390 px.
  With the web fonts blocked, the pages now come out 9–115 px off their final height, instead of 721–1,605 px.
- `data/font-du-phong.json` (the measured numbers), `scripts/do-font-du-phong.mjs` + `.html` (the measurement, `--ghi`
  writes the numbers back; the page also runs headless in Linux Chrome without Node), `scripts/sinh-font-du-phong.mjs`
  (writes the block into both font files, `--kiem` checks). `scripts/tai-font.mjs` keeps the block when it downloads
  the fonts again. Tests check that both files carry the generated block, that the fallback faces mirror the web
  font's weights, that every stack names the fallback right after its web font, and, in a real browser, that the local
  fonts load by name and match the web font's width on Vietnamese text within 1%.
- Soft check `safe-inset`, measured on a page with `viewport-fit=cover` during the phone load: the notch, Dynamic
  Island and home indicator are emulated through `env(safe-area-inset-*)` (59 px top and 34 px bottom upright, 59 px
  each side and 21 px bottom held sideways), and text or a control under them is reported; the sticky header is checked
  after a scroll too. When it runs, the CSS guess `css` safe-area stands aside; WebKit and runs without a phone width
  keep the guess. `data-safe-ok` marks a deliberate one.
- Soft check `fold` in `--profile devices`: a foldable's inner screen (750×832, Galaxy Z Fold7) half folded like a book
  and stood on a table (832×750), emulated through CDP so the page sees `viewport-segments` and `env(viewport-segment-*)`.
  A control across the crease is reported when it is narrower than half the screen, or its text sits on the crease, or
  neither half is 44 px; across a horizontal crease only fixed and sticky bars count. Lines of text across the book
  crease go into a note that names the pages. `data-fold-ok` marks a deliberate one. The blocks keep their column in the
  first half when folded (`_base.css`, React `cot-nua`, `nua-dau`) and `hero` splits into two panes.
- Soft check `hover-only`, one load per page in a browser with no pointer or hover: a control that appears only while
  the pointer is over its container (Edit and Delete on a card, a submenu) is reported, since phones, tablets, TVs and
  headsets (Vision Pro and Android XR give pages no hover) never see it. Hover kept inside `@media (hover: hover)`, a
  region with its own toggle button (`aria-expanded`, `aria-controls`) and `data-hover-ok` pass; `--no-hover` skips it.
- `--profile tv`: 960×540, 1280×720 and 1920×1080 as TV browsers report them, in a second browser with no pointer or
  hover that moves with the arrow keys (Chromium spatial navigation). Soft checks `tv-text` (more than 10% of the
  text under 20 px per 1920 px of width, LG webOS), `tv-safe` (text or a control in the outer 5% a TV may crop; the
  scrolled-away part of a rail and things hidden above the page do not count) and `tv-nav` (a control the arrow keys
  cannot reach from the first one; a key that only scrolls is pressed again). `data-tv-ok` marks a deliberate one.
- Token `data-dk-xa` (for TV) on `<html>`: the root text grows with the width from 1280 (24 px at 1920, times the
  reader's size; the stepped fallback rounds up), `--fs-xs` rises to `--fs-sm`, the body keeps 5% from each edge, the
  focus ring is 4 px, sticky bars use `--dk-xa-top`. Blocks take `?xa`; the React blocks map Tailwind `text-xs` and
  `text-sm` to the tokens. All 18 blocks pass `--profile tv` in the three directions, light and dark.

### Changed

- Tokens and blocks size in rem (hairlines, shadows, pill radii and media queries stay px). Above 2560×1440, landscape or
  portrait, the root font grows to 22 px at 4K and 40 px at 8K; at `max-height: 30rem` the large spacing and type tighten. Apart from the
  fixes below, screens up to 2560×1440 (either way round) and taller than 480 px look as before.
- Without Edge or Chrome (Linux CI, servers), `check`, `check-mod`, `check-image` and `setup` open Playwright's Chromium
  with `--font-render-hinting=none`. Its headless shell otherwise rounds every glyph advance to whole pixels: one-line
  text came out a median 1.3% (p90 4.8%) wider or narrower than in Edge, and lines broke elsewhere. Measured on the CI
  image over every block in 3 directions and 4 widths: 30 of 4,680 text elements wrapped differently and 17 of 216
  renders changed page height; with the flag, 1 and 0 (the one left is `monospace` text, a different system font).
  Gate findings on the blocks did not change.

### Fixed

- Screens 320 px tall: the delete dialog cut off its safe button, the article's table of contents filled the first
  screen, toasts covered the focused button.
- 320 px wide: the app bar wrapped to two rows.
- 240×320 (watches, keypad phones with KaiOS), below WCAG's 320: five blocks scrolled sideways (`bang-du-lieu` 25 px,
  `trang-thai` 33, `trinh-tu` 22, React `bang-du-lieu` 5, React `trang-thai` 15). Under 20rem button labels wrap, the
  sort select and the search field shrink, a plan's price goes under its name, and the hero's diagram becomes a vertical
  tree. A test opens every block at 240×320 in all three directions.
- React: `AlertDialogContent` had no maximum height; the destructive action of the confirm dialog showed in the primary
  color.
- `check`: the reduced-motion pass reloaded a state with the data the page had saved, so a state whose button hides
  itself after the click (`bat-dau #da-lam-1`) was never measured for motion. The reload now starts with empty storage.
- `check --recheck` of an Impeccable finding at 390 px had the engine scan 390x800, while the full run (`--viewports
  390,1280`) had scanned 390x844: the engine's height depended on whether the width was the widest of the run, and
  `--recheck` keeps only the finding's width. Content below the fold at one height and not the other could make a
  finding read as fixed. The engine now scans 390 at 390x844 and 320 at 320x720 in every run, other widths at 800 (the
  run's own height above 2560), so a run whose widest width is 390 (`--viewports 320,390`) also scans 390x844.
- Tokens above 2560×1440: a reader who set the browser's text to 200% got only 1.45× on 4K (22 → 32 px), because the
  screen part of the formula did not follow them. Where the browser can divide a length by a length (Chrome, Edge) the
  screen factor now multiplies the reader's size (22 → 44 px). Other browsers (Safari, Firefox) get steps in percent,
  which multiply the reader's size too: 22 → 44 px at 4K, 40 → 80 px at 8K, at most 3 px under the fluid size between
  steps.
- Impeccable never ran on a machine with only Playwright's Chromium (the CI container): the engine opens its own
  browser and found none, every page got a note "No Chrome, Chromium, Edge, or Brave installation found", and the
  checks table still read `impeccable ok`. When nobody set `IMPECCABLE_BROWSER` (or `PUPPETEER_EXECUTABLE_PATH`,
  `CHROME_PATH`) and the gate runs on `DK_BROWSER` or Playwright's Chromium, the gate now hands that browser to the
  engine: Playwright's full Chromium, not the headless shell, which rounds glyph widths to whole pixels (measured on the
  CI image: the engine's Chromium matches Edge 159 on Windows to 0.04% on 392 Vietnamese text runs, the shell is up to
  5.7% off). On CI the gate now reports the same five soft Impeccable findings as Edge.
- A page where Impeccable fails at every size reads "not measured" in the checks table (`not measured on N of M pages`
  when only some fail), the run's `renders` line says `impeccable not measured` when no page was measured, and one note
  names the pages and the first error. A page where the engine fails at some sizes only reads `some sizes not measured
  on N of M pages`, with a note per size. Comparing with the last run or `--recheck` no longer calls an earlier
  Impeccable finding fixed when the engine did not measure that page or that size this time. `setup` names the browser
  the engine will open (`impeccable_browser`). CI fails when the `impeccable` row has a page or size not measured.

## [0.4.0] - 2026-11-25

### Changed

- Impeccable engine pinned to 0.1.27 (was 0.1.19), and the gate now prefers the pinned engine
  (`~/.impeccable/bin/<version>`, then `~/.design-kit`) over the one bundled with the Impeccable skill: before, a
  machine with the skill installed kept running the skill's older engine whatever the pin said. Its new `side-tab`
  rule caught the `dau-trang` block's left stripe on the current item of the folded menu; the item is now marked by
  background, weight and accent color. The shadow DOM issue (pbakaus/impeccable#1360) is still open upstream.
- axe-core 4.14.1 (fewer false `target-size` and contrast results on absolutely positioned elements). The full gate
  gives the same findings as with 4.14.0.
- `check` loads each page once and resizes it and switches it to dark in place, instead of a fresh load for every
  width and color scheme (7 loads per page become 3). Each page is verified, and measured again with fresh loads (with
  a note saying why) when any check differs: one fresh load at the narrowest width must give the same layout and
  color fingerprint as the resized page, and its script errors are reported; that page resized up to the narrow focus
  width must match the main page there; the main page back at the widest width must match its first load. Elements
  moved by a running animation are left out of the fingerprint, and a page where most of them move is redone fresh.
  A page whose script reads `prefers-color-scheme` once without listening for changes gets one load per color
  scheme. States after steps get one load per width and switch only the color scheme in place (resizing a clicked
  page moves the mouse onto another element). `--fresh` keeps the old way. Full gate on PC1: 105 pages and states,
  same verdicts and findings as `--fresh`.
- A page that does not load (wrong URL, dev server down, HTTP ≥ 400) is a hard `render` finding for that page only;
  the other pages are still checked. The command fails with `LOAD_FAILED` only when no page loads.

### Added

- `check` soft checks: `pause` (WCAG 2.2.2: an animation that runs forever or longer than 5 s, or a video that plays
  itself, with no pause/stop control on the page; spinners under 64 px and anything inside `aria-busy`, `status`,
  `progressbar` or `alert` are left out), `reveal` (text that stays invisible after scrolling the whole page with
  reduced motion: a scroll reveal that only runs when motion is allowed; absolutely positioned tips are left out) and
  `axe-bp` (axe's `best-practice` rules: heading order, one `h1`, a `main` landmark…). On the kit's 105 pages and
  states: `pause` 0, `reveal` 0, `axe-bp` found the `bai-viet` block had no `main` landmark (fixed).
- `check --waivers <file>` (default `.design-kit/waivers.json`): soft findings reviewed as fine, each with a reason of
  12+ characters, at most 5 per page. They are listed under `waived`, never hidden; a waiver on a hard finding is
  refused and one that matches nothing is reported. `--no-waivers` shows everything.
- `check` reuses the result of a local page whose every loaded file is unchanged since its last check with the same
  flags, design-kit code, axe, Impeccable engine and browser (`.design-kit/cache`); the output says how many pages
  were reused. `--no-cache` measures everything again.
- `check --sweep`: horizontal overflow, text painted over, stuck bars, and line length from 1536 px, at 16 more sizes from
  344 to 2560 px wide, with 640×360 (1280×720 zoomed to 200%) and 844×390 (a phone on its side), on the open page.
- `check --viewports` takes `WxH`; `check --profile devices` measures 320×568, 390×844, 768×1024, 1280×720 and 1920×1080 with
  `--sweep`. The default 320/390/1280 (heights 720/844/800) is unchanged.
- `check` soft checks from the 24/11/2026 research, each with a wrong and a right sample page: `sticky` (stuck bars over 30% of the
  screen height, 40% under 480 px), `orientation` (manifest locks the direction), `autoplay` and `permission` (sound or a permission
  asked before the first tap; the attempt is recorded, because the gate's browser blocks the sound), `touch` (targets under 44×44 px on
  a touch screen, `--touch`), `text-zoom` (the reader's font size at 200%, through CDP), `text-spacing` (WCAG 1.4.12), `font-unit`
  (font-size in viewport units only), `nfc` (letters typed as letter + combining mark) and `lang-part` (Han outside zh/ja/ko, English
  sentences inside `lang="vi"`). On the kit's 105 pages and states: `touch` 31 findings, all real targets of 18–40 px; the others 0.
- Nine color themes for people to pick (`tokens/themes.css`, seeds in `data/themes.json`, MIT notices in `tokens/NOTICE-themes.txt`),
  the solver `scripts/sinh-themes.mjs` (OKLCH; 774 pairs against WCAG 2 and APCA, plus karaoke text distances) and the picker block
  `chon-mau`.
- `check` soft checks learned from other tools (ideas and lists from MIT projects, `data/NOTICE-third-party.md`): `stress` (text 50% longer, a
  37-letter word, three more digits), `contrast-px` (text over images, gradients and patterns, which axe leaves incomplete), `keyboard`,
  `tab-trap`, `skip-link`, `dialog-focus`, `contrast-more`, `forced-colors`, `offline`, `aria-state` and `css` (100vh, `transition: all`,
  Vietnamese hyphenation, `color-scheme`, safe area, image size, `theme-color`, blocked paste). `copy` also flags leaked values (`undefined`,
  `NaN`, `[object Object]`) and invented social proof. Axe's `css-orientation-lock` is on, under `orientation`.
- `check` gives every finding an `id`, says what was fixed and what is new since the last run of the same pages, measures chosen findings again
  with `--recheck <id,id>`, and saves a screenshot with the findings numbered (`marked-*.png`).
- `check --sweep` adds the two widths beside each of the page's own `@media` breakpoints. `check --engine webkit` (optional; only `render` and
  `errors` stay hard there).
- Themes: dark text on bright accents instead of darkening them (with `--accent-border` for 3:1 shapes), a `prefers-contrast: more` version of
  each theme, and a check that every theme has every role.
- Skill references: `ux-patterns.md`, `multi-screen.md`, `themes.md`, `language-apps.md`. `docs/tieu-chi.md` has the rules with a
  checked source that the gate does not measure yet, and eleven corrected rows; `docs/nguon.md` lists their 104 sources.

### Fixed

- Follow-up of the same review (suspicions that were only read before, now reproduced):
  - `check --recheck` measures the color schemes of the findings whatever `--schemes` says (a dark-only finding was called "fixed" after a
    light-only run) and says when `--schemes`, `--viewports` or `--profile` is ignored. Pages outside the working folder no longer share a
    screenshot folder with pages inside it (such folders, and names starting with `_` or `.`, change once).
  - `css`: `vh-full` asks the browser which rule wins when `100dvh` and `100vh` come to the same px; `transition-all` names the right
    selector; `theme-color` counts a translucent page background once. `keyboard`: a disabled button inside a clickable block no longer
    excuses the block. `contrast-more` counts rules on pseudo-elements. `contrast-px` measures text whose own `!important` fill color
    beat the gate's. `sticky` sees a bar inside an app shell whose page does not scroll. `guide` sees the button right after an empty
    message placed directly under `body`. `body-lh` and `measure` count lines of text, not a row made tall by `min-height` or a button.
  - `setup`: two downloads at the same time do not break each other, and an engine that is running and already correct is fine. `~` and
    the suggested `cp` command are right for folders with a shared prefix or spaces.
  - `check-mod`: a run stopped at the time limit and drawing lines that came back cut are in `notes`; `overflowX="scroll"` is drawn as the
    app does, so it is not called overflow.
  - `kiem-mau` and `doi-mau` work when the package is installed in a project (npm puts `colorjs.io` beside it), not only globally.
  - `scripts/tao-trang-ab.py` takes a folder with a trailing slash. The React `dark:` variant has a regression test.
- Full-project review of 25/11/2026 (each bug reproduced by a failing test first):
  - `check`: the result cache also covers files loaded only on the phone and touch renders and the web app manifest (an edited
    manifest reused the old result); screenshot folders of pages whose names differ only in Vietnamese accents no longer overwrite each
    other; `--recheck` with nothing left to measure says so and exits 2 instead of an empty `LOAD_FAILED`; a file name with " #" is not
    read as a state; two axe violations without a message get two ids (such ids change once); steps, waivers and manifest files with a
    BOM are read; a page that cannot be reloaded for `motion` or an odd cache file no longer ends the whole run.
  - `text-min` (hard) measures SVG text by its drawn height, so small text in an SVG whose viewBox and box differ in shape is caught and
    scaled-up groups are no longer blamed. `body-lh` and `measure` do not count padding as lines. `focus` sees through nested shadow
    roots. `text-covered` reads the alpha of `oklch()`. `standalone` sees `<style>@import`. `font-unit` no longer stops at a rule on `html`.
  - `touch`, `sticky`, `autoplay`, `copy`, `tab-trap`, `skip-link`, `safe-area`, `aria-state`, `dialog-focus`, `offline`, `keyboard`,
    `vh-full` and the `--sweep` breakpoints: false or missed findings, each with a wrong and a right sample.
  - `inline`: `>` inside a quoted attribute, commented-out `@import`, absolute `@import` in a nested file, `alternate stylesheet`,
    `100%.css`, `url()` when the page moves to another folder; it counts only what it merged. `--ra` creates its folder (also `doi-mau`).
  - `IMPECCABLE_BIN` that names a missing file is an error instead of silently running another engine, and an unknown engine exit code
    is not a clean page. `doi-mau --nhan=` and `kiem-mau --huong` without a file are refused; `doi-mau --trung-tinh` also tints the
    shadows of `giay` and `dam`.
  - `check-mod`: a mod that renders but gives no drawing is a hard `mount` failure, not a pass; checks that did not run say `skipped`;
    wrapped text in a framed box or beside another column is not "cut"; `CLAUDE_BIN` may be a `.cmd`. The 48-row desktop limit in the help
    was never measured and is gone from it.
  - `check-image`: sheets of names that differ only in accents, icons whose width/height disagree with the viewBox, and the message for
    shapes under 50% opacity.
  - Hook: a gate run counts only for the pages it names (not for `cd app`, `--shots app` or `--help`), naming `claude plugin test` in a
    commit message no longer counts, globs and `$PWD` do, and suggested commands quote paths with spaces.
  - Blocks: `trinh-tu` validates the steps in between and cannot be reopened after the last one; `thong-bao` stays while focus is inside;
    the React blocks apply `dark:` classes when the system is dark. `sinh-themes` refuses a seed that would write broken CSS.
- Blocks: touch targets of 44 px on devices with touch (mouse layouts unchanged); the current item keeps a mark in forced-colors mode; `thanh-ben`
  has a skip link; a long name wraps in `bang-du-lieu`; the React button no longer uses `transition: all`.
- `heading-lh` is soft (owner's decision): what has to be stopped is a cut accent, which `text-clip` measures.
- `focus` sees an indicator drawn with border, background or underline, by comparing the style before and during focus.
- `motion` lets through animations of opacity and colors only: a fade that keeps running with reduced motion is no longer a hard failure
  (WCAG 2.3.3 is about motion, and is AAA). Everything else stays hard, also when it does not use `transform`.
- `focus` accepts the browser's own focus ring, and says "thinner than 2px" apart from "no visible focus ring".
- The `input-zoom` row said `skipped` when 320 was the only phone width, while the check ran there and reported
  findings.
- An unexpected error in one page no longer closes the browser under the pages still being checked.
- `check`: axe is injected through `evaluate`, so a page with `script-src 'self'` is checked instead of aborting the
  run; a line-height of exactly 1.2 (1.5 for body text) no longer fails through float error; animations inside open
  shadow roots count for `motion` and for the entrance wait; `.htm`, `.gif`, `.ttf`, `.otf`, `.wasm`, `.mp4`, `.webm`
  get their MIME types; a page in a drive root is served instead of 403; a failed Impeccable scan leaves a note
  instead of looking clean; Impeccable no longer runs twice at 390; `data-assumed` facts are listed once per page,
  not once per `--query`; a step that fails after the reduced-motion reload leaves a note instead of measuring the
  wrong state; the help names the real browser order.
- `inline`: `url()` inside a nested relative `@import` is rewritten once (was `css/css/sub/img.png`).
- `check-mod`: `--shots <dir>` removes only the files it writes, never the folder; when `claude` is a `.cmd` shim
  the run waits for the shell retry instead of reporting a pass with no test run, and a timeout stops the whole
  process tree; a color that only looks like one (`#12345`, `rgb(nope)`) is unknown instead of aborting the run.
- `doi-mau`: chroma is rounded down, so hues 10–35 and 250–285 of `dem` stay inside sRGB; the status says
  "below WCAG or out of sRGB gamut". `kiem-mau` with the wrong `--huong` says which block is missing.
- `check-image`: a folder named like an image is skipped, one unreadable image no longer aborts the run, an SVG
  thinner than about 600:1 is measured from its viewBox, and `../logo.svg` no longer overwrites the sheet of
  `logo.svg`.
- The global `--fields a,b` flag was accepted but did nothing: every table in the output now keeps only those
  columns (a table with none of them is left whole).
- `standalone`: the `data:` URL copy waits up to 5 s for late content like the http render, instead of reporting
  "shows nothing" for a page that draws after a timer.
- Hook: a check counts only when the command runs it (start of a command, after `;`, `&`, `|`, `(` or `time`,
  through `npx` or `node <path>`), not when `echo`, `grep` or a commit message mentions it; the skip list
  (`build`, `dist`, `fixtures`…) is matched on the path inside the session folder, so a project that lives in a
  folder named `build` is still reminded.
- Hook: a check counts for a file only when an argument points at that file or its folder (a similar name in another
  folder used to count); `design-kit check-mod` counts for a mod like `claude plugin test`.

## [0.3.0] - 2026-11-18

### Added

- `design-kit check-image <file|dir>...`: scores logos, icons (symbols, pictograms) and illustrations 0–100 from
  measurements, with a reason per criterion, and compares the icons of one folder as a set. Each image (SVG, PNG,
  JPEG, WebP, AVIF, GIF, ICO, BMP) is drawn on a canvas in the browser: SVG with its shorter side at 512 px, bitmaps at
  their own size, icons also at their native size. Criteria: detail finer than 1 px at 32 and 16 px (a Euclidean
  distance transform opens the shape with a disk one display pixel wide; the outline length of what vanishes is
  counted, sharp tips are not, and color regions inside the shape count too), contrast of the outline's rim on
  `#ffffff` and `#121212` (WCAG 1.4.11: hard for icons, soft for logos, which are exempt), touching colors that merge
  in grayscale, palette and gradients, straight edges between pixels at native size, margins, fill and centering in an
  icon's box, the maskable safe circle, perimetric complexity for icons (Pelli 2006; reported, not scored, for logos),
  edge width for blur (Marziliano 2002), resolution against `--display` (Lighthouse), file format and weight, and SVG
  hygiene (script and `on*` attributes are hard; live `<text>`, embedded bitmaps, external references, no viewBox,
  `preserveAspectRatio="none"` are soft). Hard findings cap the score at 49; `--min-score <n>` exits 1 below n. A
  contact sheet per image (every size on light and dark, grayscale, one color, reversed, the pixel grid at native
  size, where detail is lost at 16 px, a squint view for illustrations) and one per icon set go to
  `.design-kit/shots/images/`. Calibrated on 272 Lucide icons (99% lose under 1% of their outline at 24 and 16 px; a
  0.5 px stroke loses 100%) and on one scene exported directly (edges 2.0 px) and enlarged ×1.5 to ×4 (5.6–12.3 px).
  134 Lucide icons checked as a set: mean score 100, consistency 99, 0.13 s per icon. 43 new sources (s74–s116) and 51
  claims (c79–c129) in `docs/nguon.md`. No new dependencies.
- Plugin hook: an edited logo, icon or illustration (`.svg`, `.png`, `.jpg`, `.webp`, `.avif`, `.ico` whose file or
  folder name says logo, icon, favicon, brand, symbol, …) gets a reminder to run `design-kit check-image`, and Stop
  blocks once until a `check-image` that names the file or its folder ran after the edit.
- `design-kit check-mod <mod folder>`: a gate for Claude Code mods, whose hooks draw with `ui.render` and have no page
  to open. It copies the mod to a temporary folder, points its tests' `claude-code/testing` import at a shim and runs
  `claude plugin test` once per language of the mod's `language` option. Every `$.ui.mount` a test makes is drawn
  again on the terminal and desktop surfaces at 40–200 columns and the tree the surface is handed (`ui.drawn()`) is
  printed; a generic test mounts each component the mod hooks with default props. Terminal trees are laid out with Ink
  6 at the exact column count and measured on a dark and a light terminal (overflow, cut text, rows, WCAG 2 and APCA
  contrast with theme keys from Claude Code's own themes, fixed hex colors); desktop trees become a page close to the
  app's renderer for axe, the text probe (SVG text as drawn) and reduced motion; the engine's limits (Svg source
  131,072 characters and `alt`, AskUserQuestion rows, terminal Image pixels) are checked on the trees. First run on
  claude-kit-axi: session-band failed 12 hard (five hex colors at 2.1–2.9:1 on a light terminal and desktop),
  agents-panel 1 hard (SVG text at 11px); 29 s and 38 s. `data/claude-themes.json` holds the theme colors, refreshed by `node scripts/claude-themes.mjs`.
  New dependencies: `ink` 6.8 (the last line that runs on Node 20), `react` 19, `string-width`.
- CI installs Claude Code 2.1.311 so the `check-mod` test on the fixture mod runs there instead of being skipped;
  `DK_REQUIRE_CLAUDE=1` makes a missing `claude` fail the test. CI also reads the theme colors again from the
  installed Claude Code and checks they match `data/claude-themes.json`. No sign-in or API key is needed.
- `check-mod`: desktop contrast is soft, not hard, when both colors are the app's or a theme key's (text colored
  `warning` on the app background): the desktop page only guesses those, and the mod followed the advice to use theme
  keys. Text the mod colored with a hex, or set on a background it colored, stays hard. session-band had four such
  hard failures (`warning` at 4.46:1 on the guessed `#faf9f5`); it now passes `--strict` with them as soft.

- `text-covered` check (soft): a line of text that another element paints over, typically a word too long for a
  narrow grid cell spilling under the next cell's background. Every other check passed such text: it is big enough,
  contrasted, inside the page and not clipped. Nine points per line are hit-tested in the text's own tree, so it
  works inside shadow roots; intended overlays (fixed, sticky, absolute, dialog, popover), stretched transparent
  links, clipped points (`text-clip`'s job) and `pointer-events: none` text are not reported. Found in the kit's own
  `hero` block at 320–360px ("Camer", "23/2"); tried on 51 pages: 2 real cases, no false positive.
- `viewport` check (hard): each page is opened once more as a phone (`isMobile`, at the widest `--viewports` width
  ≤ 480) and the layout width read back. The other renders only size the window, and Playwright ignores the viewport
  meta then, so a page without `width=device-width` passed with 0 findings while a phone laid it out 980px wide and
  shrank it: 16px text showed at 6.4px. A 2026 study of AI-generated pages found a missing viewport meta to be the
  leading root cause of their cross-device failures (46%).
- `input-zoom` check (soft): a text input, textarea or select whose text is small at phone width, which makes iOS
  Safari zoom the whole page in when it is tapped and leave it zoomed. WebKit scales by 16 / font size, so every
  shipped iOS zooms below 16px; the rule in `src/zoom.ts` reports anything under 16px. WebKit's main branch began
  skipping changes under 10% on 13/11/2026 (15px no longer zooms there), but no iOS release has it yet. Disabled
  fields are skipped (they cannot take focus); read-only fields still count (a tap focuses them). Checkboxes, radios,
  ranges, colors and file inputs are not typing fields. Found in 3 of 12 A/B pages, one of them built with the kit.
- `focus` reports a focus ring that disappears in forced-colors mode (Windows High Contrast). A ring drawn only with
  box-shadow is measured again with forced colors on while the element still has focus: box-shadow is removed there,
  while an outline, even a transparent one, is redrawn in a system color. Reading the CSS in normal mode is not
  enough: Tailwind v4 `outline-hidden` adds its transparent outline only inside `@media (forced-colors: active)`.
  Found in the kit's own React blocks: shadcn's `outline-none` with `ring-[3px]` left buttons, inputs and checkboxes
  with no focus ring there; they now use `outline-hidden`.
- `copy` check (soft): visible text that reads as unedited AI output, Vietnamese first, common English too.
  Generation 1: stock phrases ("Trong thế giới ngày nay", "unlock the power of"), three or more distinct stock
  words on one page, template openers ("Bạn có biết"), chatbot residue ("Chắc chắn rồi!"), placeholders
  (`[Tên công ty]`, `{{name}}`, lorem ipsum, TODO, also in `alt`, `aria-label`, `title` and the tab title) and
  markdown shown as text. Generation 2: a row of 3–4 short stats in or right under the hero, a heading in clipped
  fragments ("Nhanh. Gọn."), a link or button that only says "Xem thêm"/"Learn more". The lists live in
  `data/copy-tells.json` (now shipped in the package) and are validated on load; `data-copy-ok` opts an element
  out, `--no-copy` skips the check. The two-generation frame is borrowed from taste-skill 2.5.1
  `references/copy-tells.md` (MIT); the Vietnamese lists come from the viet-tu-nhien skill. All 13 HTML blocks
  pass with no `copy` finding.
- `data-assumed`: an element holding a fact the agent filled in itself (opening hours, a price, a number) carries
  `data-assumed="<why>"`. `design-kit check` lists each one under `assumed` (where, text, reason), hidden ones
  included, apart from the findings, with a help line to have the owner confirm them before publishing.

- `text-clip` check (soft): text cut off inside its box, which passed every other check because the letters are
  big enough, contrasted and inside the page. Catches an ellipsis or `-webkit-line-clamp` that hides words, and
  `overflow: hidden` or `clip` that cuts letters or whole lines, including Vietnamese accents and descenders cut by
  a tight line height ("Ổn định" shows as "Ön đinh": the glyph ink is measured, not only the line box). Reports
  the element (through shadow roots and slots), the text still shown and the width, e.g. `at 1280px by ellipsis:
  shows "6/10 cổng có link · 5 phía s…"`. Text moved fully outside its box on purpose (a closed drawer, negative
  `text-indent`, sr-only) and absolutely positioned text that escapes the clipping box are not reported. Found
  while checking a Home Assistant card whose sub line was cut at 1280 px and only the screenshot showed it.
- `standalone` check (soft): each local file is also opened the way the Claude app's browser pane opens it, as
  `data:text/html;charset=utf-8,…` with no server, and compared with the http render. It reports linked stylesheets
  and design tokens the page loses there, scripts by path that will not run, a file over 400 KB (the pane opens a
  file of at most 512 KiB, measured: 524,288 bytes opened, 524,289 did not), and Vietnamese letters drawn from a
  second font because the fallback lacks them (read through the Chromium DevTools protocol). Found on 10/11/2026:
  a Giấy report page showed bare Times text in
  the pane while `design-kit check --strict` passed. `--no-standalone` skips it for pages only served over http.
- `design-kit inline <page.html> [--ra <out.html>] [--dry-run]`: puts each relatively linked stylesheet into a
  `<style>` in the same place (relative `@import`s inlined, `url()`s rebased), keeps font stylesheets linked as an
  extra, never embeds fonts. Running it again changes nothing.

### Changed

- The skill is reordered for long sessions. After context compaction Claude Code keeps only the first 5,000 tokens
  of an invoked skill, and SKILL.md cost about 8.2k with its "traps" list at the end. A short "Rules" section now comes
  first (direction and task map, blocks, `data-assumed`, the gate, screenshots, what the report must hold), the full
  traps list moved to `skills/design-kit/reference/traps.md` in eight groups with a table of contents, and the five
  traps that bite most stay in SKILL.md. About 5k tokens per invocation, by Claude Code's own estimate.
- Every width gets every check. 320px used to be checked for horizontal overflow only, so the narrowest width,
  where layouts break first, had no text, axe, clipping or screenshot checks. Impeccable now also runs at 320px.
  The full gate on 13 blocks × 3 directions with every state takes 130.4 s, against 144.9 s before this release's
  speed-up.
- Giấy body font falls back to `"Times New Roman", "Noto Serif", serif` instead of Georgia. Georgia has no ắ, ế, ữ…,
  so when Literata did not load the browser drew those letters from another font and words split ("Ngắ n"). Đêm and
  Đậm fall back to `system-ui` (Segoe UI on Windows) and `monospace` (Consolas), which have the letters.
- `axe-core` floor raised to `^4.14.0`: earlier 4.x releases skipped the color-contrast check without a word when a
  computed color had a CSS Color 4 `none` component (dequelabs/axe-core#5309), which OKLCH tokens can produce.
  `playwright-core` floor raised to `^1.65.1`, and the CI image to `v1.65.1-noble` to match.
- The gate waits for real signals instead of fixed pauses. Each render used `networkidle` (500 ms of silence, which
  Playwright's docs advise against) plus 300 ms: 0.8 s of every 1.05 s render was waiting. Now: `load`, fonts, no
  request in flight for 200 ms, two frames; a page that keeps the network busy (a stream) is measured after 10 s with
  a note. Entrance animations still get up to 1.5 s to finish before text is measured, and the reduced-motion check
  still reads what runs about 0.9 s after load. 13 blocks × 3 directions with every state: 144.9 s → 120.0 s on one
  Windows machine, same findings line for line.
- The hooks tell Claude Code mods apart from web pages. A `.tsx` or `.jsx` file inside the `hooks/` folder of a plugin
  (the nearest parent with `.claude-plugin/plugin.json` and `hooks/hooks.json`) is drawn with `ui.render` in Claude
  Code's terminal and desktop app, so there is no HTML page for `design-kit check`; the Stop hook blocked almost every
  turn in a mod repo and the agent had to explain it each time. For such a file the reminder now asks for
  `claude plugin validate` and `claude plugin test` on the mod, a look at the drawn tree through `ui.drawn()` in the
  tests, and a task map only for a new screen or panel with controls. The Stop hook counts a `claude plugin test` on
  the mod or a parent folder (a bare one after `cd`, a Git Bash `/d/…` path or a shell variable in a loop too), or the
  repository's `tools/check.sh`, run after the edit. Files outside `hooks/` (a web page a plugin ships, the kit's own
  blocks) still need the gate. Mod and web reminders keep separate 15-minute timers.

### Fixed

- The Stop hook saw only files changed with Write or Edit, so a page edited through Bash, PowerShell or an MCP tool
  never triggered it. It now also takes UI files git sees as changed after the session started, and wants a
  `design-kit check` that finished after the change and names the page, its folder or a URL (a source file such as
  `.tsx` is covered by any check). Every unchecked page is listed, not only the last one. Test fixtures and the
  Claude Code scratchpad are skipped.
- The Stop hook named files that no longer exist: a page edited with Write or Edit and then deleted, or a folder
  renamed later in the session (`plugins/savvy-progress/hooks/*.tsx` kept coming back after the folder became
  `agents-panel`). Such files are skipped.
- `hero` block: at 320–360px the product view showed "Camer" and "23/2". The `<figure>` kept the browser's default
  40px side margins, leaving the three-column diagram 208px wide; it now has `margin: 0`, and below 21rem its cells
  use less padding and 16px numbers.
- `standalone`: the check for Vietnamese letters drawn from a second font could come back empty on a busy machine,
  because the text was split into new nodes and the browser was asked for their fonts before laying them out.
- `long-form` no longer counts checkboxes and radios nobody can see. Ones inside a closed `<details>`, a `hidden`
  panel or a `display: none` step were counted, so a page that had already tucked its advanced options away was
  told to tuck them away. A custom checkbox drawn by a sibling (transparent or clipped input) still counts.
- Plugin hook: `design-kit check-image` (and `check-mod`) no longer count as a run of the page gate; the old pattern
  matched `check` followed by any word boundary, a hyphen included.

## [0.2.1] - 2026-11-10

### Fixed

- A blank page no longer passes. Before, a page that rendered nothing (a component whose script failed, or content
  that arrived after the network went idle) passed every check with "0 findings", because there was nothing to
  fail. Found while checking a Home Assistant card outside Home Assistant.
- `text-min` and `body-size` measure text at its rendered size when the element or any ancestor (through slots
  and shadow hosts) is shrunk by `transform`, `scale` or `zoom`: 12 px labels in a diagram scaled to 0.55 render at
  6.6 px and used to pass. Translate, rotate and transforms on inline boxes are not counted, and the page probe
  waits for finite animations first so an opening `scale(.95) → 1` is not read as small text.

### Added

- `render` check (hard): nothing visible (no text, image or graphic, through shadow roots) after load. The gate now
  waits up to 5 s for content that arrives after the network is idle, measures it once it appears, and notes the
  delay. An empty custom element that is never defined is a soft `render` finding; an unregistered one with children
  (an app root, a styling tag) is only a note.
- `errors` check (hard): an uncaught script error, or a script or stylesheet that fails to load (HTTP ≥ 400 or a
  failed request; aborted requests and console messages are ignored).

## [0.2.0] - 2026-11-10

First public release.

### Added

- `design-kit check <file|dir|url>...`: renders each page at 320/390/1280 px in light and dark and runs 18 checks.
  Hard: overflow at 320 px, axe-core WCAG 2.2 AA serious/critical, text < 12 px, Vietnamese heading line height
  < 1.2, `lang="vi"`, reduced motion, steps, Impeccable. Soft: body size and line height, line length, fonts, focus,
  inner scroll, long forms, guidance, LCP, CLS. Measures through open shadow roots. `--query`, `--viewports`,
  `--schemes`, `--shots`, `--jobs`, `--strict`, `--limit`, `--full`.
- States after scripted actions: `--steps <file|json>` and `<page>.steps.json` beside the page (click, fill, check,
  select, press, hover, wait; optional per-state `viewports`). Each state gets its own verdict; a step that cannot
  be done is a hard failure.
- `guide` check: a button whose whole name is "Tiếp"/"Next", an empty state with no next action, a tour or welcome
  modal on load. `design-kit` prints `workflow` reminders and every `check` ends with a "Guide like a game" hint.
- Focus checked at the widest and the narrowest width, including focus landing on invisible elements; custom
  checkbox/radio inputs are judged by the ring on their visible proxy.
- `design-kit setup`: finds a browser and the Impeccable engine; downloads the pinned engine (0.1.19, sha256
  verified) into `~/.design-kit` when missing. The browser falls back to Playwright's Chromium.
- `design-kit doi-mau` / `kiem-mau`: re-hue a direction for a brand while every color pair keeps passing WCAG;
  check any token file.
- Tokens and three directions (Đêm, Giấy, Đậm) with light and dark themes, generated DESIGN.md, self-hosted fonts
  (Latin + Vietnamese subsets, SIL OFL).
- 13 HTML/CSS blocks and 4 React + shadcn/ui blocks, each passing the gate in 3 directions × light/dark, with steps
  files for 12 of them.
- Claude Code plugin: the `design-kit` skill (directions, blocks, task map and guide patterns, the gate, known traps)
  and hooks that remind after UI edits and block one stop when the gate was not run.
- Bilingual README (readme-axi), MIT license, GitHub Actions CI on a clean Linux container.
