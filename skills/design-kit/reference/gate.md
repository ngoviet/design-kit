# The gate in detail

Read this when a finding or a flag is not clear, before you score a logo or an icon, and for a Claude Code mod. `design-kit check --help` lists
every check with its gate and the `data-…-ok` attribute that marks a deliberate exception; `docs/tieu-chi.md` in the kit has every threshold
with its source.

## What one run opens

- Each page at 320, 390 and 1280 px, light and dark, through a local http server; then every state in `<page>.steps.json`, also when you check a
  folder. Checks about the page as a whole (Impeccable, LCP and CLS, `standalone`, text zoom and spacing, tab order, TV) run on the first view only.
- Once more as a real phone (`isMobile`): no `width=device-width` viewport meta is **hard** (`viewport`).
- Each local file once more as the Claude app's browser pane opens it (`data:` URL): `standalone` (soft). A page only ever
  served over http can say so, or pass `--no-standalone`.
- A blank page fails (`render`), and so do uncaught script errors and scripts or stylesheets that fail to load (`errors`).
- A component that lives in a host app (Home Assistant card, widget) needs a test page that provides what the host provides (`traps.md` §8).

## Steps for a URL

A page checked by its address has no folder to hold `<page>.steps.json`: pass `--steps <file.json>` with the same format. To get past a sign-in page,
sign in with a test account in the steps and end on `expect` for something only the page behind it shows. Never write a real password in that file.

## Reading the result

- `status` is the verdict. "not measured" is not a pass: the notes say why.
- Every finding has an id. `--recheck <id,id>` measures only those again, so finish with one full run; `since_last` lists fixed and new;
  `marked-*.png` numbers them on the page.
- `assumed` lists what `data-assumed` marks. `copy` works from the lists in `data/copy-tells.json`: stock phrases, template openers, chatbot residue
  ("Chắc chắn rồi!"), placeholders, markdown shown as text, a stat row under the hero, headings in fragments, a bare "Xem thêm".
- `view-title` (soft): a click opened a new view and its heading is off screen. Moving focus is not enough with `preventScroll`: scroll to the heading too. If the
  page scrolls and still ends at the bottom, `history.go()` or Back put the old position back: set `history.scrollRestoration = "manual"` when the page loads.
- `guide` (soft) flags a bare "Tiếp" or "Next", an empty state with no next action, and a tour or "Chào mừng" modal on load.
- A waiver in `.design-kit/waivers.json`: `[{"page":"index.html","check":"standalone","where":"data: URL","reason":"only ever served over http"}]`. Soft
  findings only, at most 5 per page, a reason of 12 characters or more; the run lists them under `waived`.

## Profiles

- `--profile devices`: 320×568 and 480×320 to 1920×1080, then swept to 8K (7680×4320). Soft: `screen-scale` (from 3840×2160 the text has to
  grow; `tokens/core.css` does it) and `dialog-fit` (the buttons of an open dialog are reachable; with three or fewer, visible).
- `--profile tv`, for a page with `data-dk-xa` on `<html>` (text 24 px at 1920, 5% safe edges, a thicker focus ring). Soft: `tv-text`, `tv-safe`, `tv-nav`
  (no pointer, arrow keys only; rails scroll, nothing only on hover), `tv-engine` (colors that vanish in a 2023–2024 TV's older browser).

More about sizes, zoom, foldables and TVs: `multi-screen.md`.

## Logos, icons, symbols, illustrations

`design-kit check-image <file|dir> --strict` scores each 0–100; the contact sheets are in `.design-kit/shots/images/`. Open them: is it recognisable at
16 px, does it mean the right thing, does it fit the brand and the other icons? UI icons: one color via `currentColor`, strokes ≥ 1 px at their size.
Logos: text outlined, and a reversed version for dark backgrounds.

## A Claude Code mod

A mod (hooks that draw with `ui.render`) has no page. `design-kit check-mod <mod folder> --strict` measures what the mod's own tests mount, so write a
test for each real state. Color text with theme keys, not hex.
