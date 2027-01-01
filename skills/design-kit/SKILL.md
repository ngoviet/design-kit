---
name: design-kit
description: Build web or app UI that is beautiful, modern and usable on the first pass, and prove it with a measured gate before calling it done. Use whenever you create or restyle a page, screen, component, dashboard, landing page, form, report page, Home Assistant card or any HTML/CSS/React UI — pick a design direction (DESIGN.md + tokens), reuse gated blocks, then run `design-kit check` (WCAG 2.2 AA, overflow at 320px, text size, motion, focus, states reached by clicking) and show screenshots. Also use when designing any user workflow, sign-up, booking, setup wizard, onboarding or first-run experience: plan a task map and guide the user step by step. Also use for layouts from 320px phones to 8K screens, color themes users can pick, and language-learning apps. Also use to score a logo, icon or illustration (`check-image`); to check or critique an ad, poster, banner or flyer, flat or from Canva, Photoshop, Illustrator or Corel (`check-art`); to check, repair or restyle a Word, PowerPoint, Excel or PDF file (`check-doc`, `fix-doc`). Vietnamese: điện thoại, máy tính bảng, màn 4K, 8K, nhiều bộ màu, giao diện sáng tối, phụ đề karaoke, học ngoại ngữ, chấm điểm logo, icon, góp ý ảnh quảng cáo, tờ rơi, bố cục, màu sắc, soát, sửa, làm đẹp file Word, Excel, PowerPoint, PDF, làm giao diện, thiết kế trang web, kiểm giao diện, quy trình dễ dùng, hướng dẫn từng bước, hướng dẫn người dùng mới.
---

# design-kit: chuẩn + cổng cho giao diện do agent làm

Run `design-kit` (no arguments) first: it prints the kit's folder (`kit:`), the directions, the blocks and the workflow. `design/`,
`tokens/`, `blocks/` below are inside that folder; `reference/` is beside this file. Not installed → the release tarball
(https://github.com/ngoviet/design-kit, Installation), then `design-kit setup`. Pair it with the `impeccable` skill,
which gives direction and critique; design-kit gives the numbers, tokens, blocks and gate.

## Rules

1. Before markup: pick a direction (§1), one lead philosophy with one counterweight (`reference/philosophies.md`), and write a task map (§2b).
2. Build from the closest gated block (§2). Tokens only: no raw hex, no font outside DESIGN.md.
3. Every fact you filled in yourself gets `data-assumed` (§2c).
4. Run `design-kit check <page|folder|url> --strict` (§3). **hard** = not done. **soft** = fix, or write the reason (a recurring one as a
   waiver in `.design-kit/waivers.json`, max 5 per page). At most 3 fix rounds.
5. Open the screenshots yourself (`.design-kit/shots/<page>/`, 320/390/1280 × light/dark) and judge hierarchy before showing the user.
   Never call a UI task done on "it renders".
6. Your report gives the verdict line, the task map with the pattern for each hesitation point, the `assumed` list for the user to
   confirm, and every soft finding you left with its reason.
7. **Before you build**, read the rows your job matches, and only those:

| Work | In `reference/` |
| --- | --- |
| a new page, app or flow | `ux-patterns.md`: page types, 8 questions, 32 patterns |
| Vietnamese text and fonts, phones and narrow widths, tables, focus, states and tips, the Claude app's browser pane, shadcn/Tailwind, web components and host apps, players and late loads, new platform features and older browsers, glass | that group in `traps.md` |
| "works on every device", 320px to 8K, foldables, TV | `multi-screen.md` |
| an app where people choose the theme; a palette of your own | `themes.md` |
| language learning (subtitles, sound, words, children) | `language-apps.md` |

**Two files are for later.** `gate.md`: **after** a check, when `check --help` does not explain a finding, flag or waiver (also: steps for a
URL, a logo or icon, a Claude Code mod, `check-mod`). `blocks.md`: only when the list in §2 leaves you unsure which block to open.

**Files that are not pages**: read the reference first, and run every `check-…` with `--strict`:

| File | Command | Reference |
| --- | --- | --- |
| Word, PowerPoint, Excel, PDF | `check-doc <file\|dir>`, then `fix-doc <file> --ra <new file>`: a repaired copy plus questions only a reader can answer | `documents.md` |
| ad, post, cover, flyer; PSD, AI, Canva export; QR code or chart as a picture | `check-art <file>`: you read the words and box them, it measures; then judge the sheet and advise, or rebuild when no source is left | `artwork.md` |
| video, GIF, captions | `check-video <file>`, then `check-art` on the pictures it takes out | `video.md` |
| logo, icon, illustration | `check-image <file\|dir>`: 0–100 each; open the contact sheets | `gate.md` |

## 1. Pick the direction (before any markup)

| Surface | Direction (`design/<x>/DESIGN.md`, `tokens/<x>.css`) |
| --- | --- |
| dashboard, monitoring, HA card, numbers read at a glance | **dem**: dark-first, blue-tinted neutrals, one teal accent |
| docs, report, long article, guide | **giay**: light-first, serif body 18px, ink-blue accent |
| landing, marketing, shop front, product intro | **dam**: bold display face, vermilion accent |
| smart home, music, photos, maps, phone-like apps | **kinh**: opaque soft cards, glass only on the floating layer over a picture |
| admin, issue lists, developer tools, API docs, dense work | **net**: structure by tone, small radii, ink buttons, one blue for selection |
| learning, family, children, health, first-run | **vui**: chunky rounded shapes, buttons with a lip, springy feedback |

- The project has a `DESIGN.md` → follow it; the kit's thresholds still apply. Ask only when the surface fits two directions.
- None → copy `design/<x>/DESIGN.md` to the project root and `tokens/fonts.css`, `tokens/core.css`, `tokens/<x>.css`,
  `blocks/html/_base.css` next to the styles, fonts first (home network, Home Assistant, offline: `tokens/fonts-local.css` **and**
  `tokens/fonts/` instead of `fonts.css`). Then `<html lang="vi" data-dk="<x>">`,
  `<meta name="viewport" content="width=device-width, initial-scale=1">` and `<meta name="text-scale" content="scale">`; never set the
  font-size of `html`/`:root` yourself.
- **Fill in "Dấu riêng" in DESIGN.md**: one signature element only this product has. Tokens alone make every page look like the last one.
- Use the role classes `.surface` (resting card), `.bar` (sticky bar), `.pop` (menu, dialog, toast), `.btn`, `.input`, `.badge` and the role
  tokens (`--r-btn`, `--bw-ctl`, `--ease-spring`, `--row-pad`): the same markup then fits all six.
- Text in the accent color uses `--accent-text`; fills use `--accent` with `--on-accent` text.
- **Color comes from the brand, not the surface type.** A brand hue wins; else food and craft 25–70 on neutrals 50–70, health
  145–185, finance and tools 240–260, kids 25–45 or 300–330:
  `design-kit doi-mau --huong <x> --nhan <hue> --trung-tinh <neutral hue> --ra ./<x>.css`, linked instead of `tokens/<x>.css`.
- **A new app ships several themes** to pick from (`tokens/themes.css`, block `chon-mau`, `themes.md`).

## 2. Start from a gated block

`blocks/html/<name>.html` (plain HTML/CSS: static pages, Artifacts, Lit/Home Assistant); those with * also in `blocks/react/src/blocks/`
(React + shadcn/ui, same tokens). Read the closest ones before writing:

- Shell: `dau-trang` app bar · `thanh-ben` sidebar · `thuc-don` menus, tabs, accordion, "?" help · `tim-chon` search, Ctrl+K · `chon-mau` themes
- Data: `bang-du-lieu`* table, no match · `bo-loc` filters, pagination · `chi-so` KPIs · `bieu-do` charts · `trang-thai`* the four states
- Input: `form-dang-nhap`* form · `trinh-tu` step-by-step · `hop-thoai`* confirm · `thong-bao` toasts, Undo · `bat-dau` first run, tips
- Pages: `hero` · `bai-viet` article · `gio-hang` cart, checkout · `tro-chuyen` AI chat · `bai-hoc` lesson · `nha-minh` smart home

Every data region needs all four states: empty, loading, error with retry, no permission. Dates, numbers, money: `dinh-dang.js` beside
the blocks. **Dashboards keep the glance:** today's numbers and what needs action now sit in the first screen at 1280 px, beside or above the
long table.

## 2b. Make every workflow easy: guide like a good game

Teach by playing, one thing at a time, when it is needed. **Write a task map first** (3–6 lines: main tasks, their steps, where a first-time
user hesitates: a field they don't understand, a choice with consequences, an empty screen). Every hesitation point gets a pattern:

- More than 3 steps, or done rarely (sign-up, booking, setup, import) → **step-by-step flow** (`trinh-tu`): named steps, "Bước 2/4", the next
  button says where it goes ("Tiếp: Chọn giờ khám"), Back keeps input, the draft survives reload, a review step with "Sửa".
- First use of an app → **"Bắt đầu" checklist** (`bat-dau`): 3–5 real tasks that tick themselves; hide it, reopen from Help.
- A control new or easy to misread → **tip beside it** (`bat-dau`), the first time only, one at a time, never blocking, with "Đã hiểu" and
  "Tắt mẹo".
- Empty screen or no match → **teach the first action**, or say why nothing matched and offer to clear the filters (`trang-thai`, `bang-du-lieu`).
- Many options, few used → common ones first, the rest collapsed under "Tuỳ chọn nâng cao".
- Reversible action → **Undo** (`thong-bao`) instead of "Are you sure?"; confirm only the irreversible (`hop-thoai`).

**No up-front tour or "Chào mừng" modal**; onboarding can be skipped and shows progress; smart defaults; errors say how to fix; a "?" beside
an unclear field answers inline.

**Measure the guided states, not just the first screen**: URL switches with `--query` (`?lan-dau=1`, `?buoc=3`, `?mo=1`), and
`<page>.steps.json` beside the page, picked up by itself:

```json
[
  { "name": "loi", "do": [{ "click": "button[type=submit]" }, { "expect": "[role=alert]" }] },
  { "name": "buoc-2", "do": [{ "fill": ["#ten", "Hà"] }, { "click": "#tiep" }, { "expect": ["h2", "Chọn giờ"] }] },
  { "name": "menu", "viewports": [320, 390], "do": [{ "click": ".menu-btn" }, { "expect": "[role=menu]" }] }
]
```

Actions: `click`, `fill [sel,text]`, `check`, `select [sel,value]`, `press key|[sel,key]`, `hover`, `wait ms`, `expect sel|[sel,text]`. Each
state starts from a fresh load and gets its own verdict line (`page.html #loi`). End each on `expect`: what must show. A step
that cannot be done, or a click that changes nothing, is **hard**: fix the page, or limit the state with `viewports`.

## 2c. Words on the page: real details, and mark what you made up

Opening hours, prices, phone numbers, addresses, names, counts, ratings, testimonials you filled in yourself get `data-assumed="<reason>"`
on the smallest element that holds them:

```html
<p>Mở cửa <span data-assumed="giờ mẫu, chưa hỏi chủ">7:00–21:00</span> mỗi ngày.</p>
```

`check` lists them under `assumed`: not a finding, but the page is not ready to publish until the user confirms each and you remove the
attribute. Never invent a number just to look specific. The `copy` check (soft) flags text that reads as unedited AI output
(stock phrases, chatbot residue, placeholders, a stat row under the hero, a bare "Xem thêm"): rewrite with the user's real details, or mark
deliberate wording with `data-copy-ok="<reason>"` and say so.

## 3. Gate: measure, fix, show

```bash
design-kit check <file.html|folder|http://localhost:port> --strict
```

- It renders 320/390/1280 px × light/dark, then every state. `check --help` says what each check means and which `data-…-ok` attribute marks a
  deliberate exception.
- `--strict` also exits 1 when a hard check was not measured (no Impeccable engine: `design-kit setup`) or the address only led to a sign-in
  page (write steps that sign in).
- After a fix, the same command with `--recheck <id,id>`: `since_last` lists fixed and new. **Fix the finding, not the layout**: the
  information order in the 1280 screenshot must not change between rounds.
- Before you say it works everywhere: `--profile devices` (320×568 to 8K). A page for a TV: `data-dk-xa` on `<html>`, then `--profile tv`.
- A Vite/React app: check `dist/*.html` or the dev-server URL. A component that lives in a host app needs a test page (`traps.md` §8).
- A page the user opens from disk in the Claude app's browser pane, which drops linked CSS: link the tokens while you build, then
  `design-kit inline <page.html>`; ≤ 400 KB, no embedded fonts.

## Thresholds (all of them: `docs/tieu-chi.md` in the kit)

Every page: `lang="vi"` and the viewport meta · text contrast ≥ 4.5:1 (large 3:1), non-text ≥ 3:1, every theme · targets ≥ 24×24 px, 44 on
touch · body ≥ 16 px, nothing under 12 px as rendered (SVG viewBox, `transform`, `scale`, `zoom` count), typing fields 16 px on phones · body
line-height ≥ 1.5, Vietnamese headings ≥ 1.2 · lines ≤ 75 chars (`--measure`; `em`, never `ch`) · no sideways scroll at 320 px · no text
clipped or painted over · no movement with reduced motion (fades are fine) · one solid `:focus-visible` outline in `--focus`, ≥ 2 px, not
covered, never only a box-shadow · a dialog fits 320 px of height · text on glass or a photo passes over pure white and pure black · LCP ≤
2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 · `oklch()`, `light-dark()`, `linear()` and other new functions inside a custom property only within
`@supports` (floor: Chromium 108).
