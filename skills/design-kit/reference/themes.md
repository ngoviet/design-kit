# Many color themes, chosen by each person

Apps ship several themes and let each person pick one, with light, dark or follow-the-device (24/11/2026). Start
from the twenty solved themes, or solve your own palette with the same solver. A theme changes colors; the direction
(`data-dk`) keeps deciding shape, type and material.

## Use the twenty themes

| File | What |
| --- | --- |
| `tokens/themes.css` | 20 themes × light/dark, 46 KB, generated; load it **after** `tokens/<direction>.css` |
| `blocks/html/chon-mau.html` | the picker: preview, Theo máy/Sáng/Tối, six styles, themes in groups, less transparency, Undo |
| `data/themes.json` | seeds (edit these, never the CSS) |
| `tokens/NOTICE-themes.txt` | MIT notices of the six open palettes: ship it with the CSS |

```html
<html lang="vi" data-dk="dem" data-chu-de="gomlam" data-theme="dark">   <!-- no data-chu-de: the direction's own colors -->
<body style="background-image: var(--nen-trang, none)">                  <!-- optional gradient and pattern -->
```

Dễ đọc: `rochu` (AAA) `muctau` · Màu Việt: `gomlam` `sonmai` `hoian` `dongho` `sen` `timhue` `halong` `saigon` `luachin` · Quen thuộc:
`flexoki` `rosepine` `kanagawa` `everforest` `catppuccin` `dracula` · Vui: `neon` `sanchoi` (for children) · Theo mùa: `tet`.

- Only a few: `node <kit>/scripts/sinh-themes.mjs --chi rochu,sen,neon --ra themes.css` (three are 10 KB); delete the other cards.
- `sen`, `halong`, `luachin` have a light accent (under 2:1 on white): dark button text, and every line, ring, progress bar or
  selected border uses `var(--accent-border, var(--accent))`.
- `dracula`: accent and "ok" are the same green, so a status needs an icon or a word. Neon dark is a fixed palette: do not re-solve it.
- Headings keep the direction's face, except in themes with `"font": "chan"` (serif) or `"dam"` (display).

## Rules for the picker

1. **Before first paint, on every page**: the picker's head script, before any stylesheet. It ignores unknown values and applies the choice
   again on `pageshow` with `persisted` (Back restores a page without running scripts) and on `storage` (another window).
2. **Per person**: the server stores the choice; `localStorage["giao-dien"]` = `{bo, che, kieu, dac}` is a copy for the next first paint.
   On a change read it again and write **only that field**. Adding themes never changes anyone's current one.
3. **Three modes**, follow-the-device first. Native apps follow the system instead (Apple HIG).
4. **Undo returns to the start of the visit**, not to the theme passed through, only for what this window changed, and stays on screen.
5. Swatches (`[data-mau]`, `--m-*`) show **their own** theme in the mode now applied. A style sample has its own `data-dk`: copy `data-theme`,
   `data-chu-de` and `data-trong-suot` onto it, nothing set on `<html>` reaches it.
6. `theme-color` follows `--bg`; `color-scheme` is set by each theme.
7. No style choice in the app: delete `<fieldset id="kieu-dang">`, nothing else. The head script lists only directions whose CSS the page loads.
8. Change at once: a view transition makes the page deaf to clicks while it runs, and people click through several themes in a row.
9. Gate every theme, not only the default: `design-kit check page.html --query "chu-de=neon,chu-de=sen,…"`; one test compares seeds, CSS and cards.

## One brand color on a direction

The direction gives structure; the hue must fit the domain. In an A/B test a bakery dashboard in the default teal lost to plain warm brown. Food
and craft: accent 25–70, neutrals 50–70; health 145–185; finance, tools 240–260; kids 25–45 or 300–330; a brand hue wins.

```bash
design-kit doi-mau --huong dem --nhan 45 --trung-tinh 60 --ra ./dem.css   # every pair keeps its contrast; link this file instead of tokens/dem.css
design-kit kiem-mau ./dem.css --huong dem                                 # after a hand edit
```

Status colors keep their hues.

## Solve your own palette

Seeds per mode: `bg surface surface2 border text text2 accent ok warn bad info` (`edge`, `border2`, `tren`, `pattern` optional), all `#rrggbb`.
Same shape as `data/themes.json`; `nhom` (picker group) and `font` may be left out.

```bash
node <kit>/scripts/sinh-themes.mjs my-themes.json --ra themes.css     # exit 1 lists the pairs that fail
```

How it works: OKLCH; each role keeps hue and chroma and moves only in lightness, away from **every** background it is used on, until
both measures pass. `prefers-contrast: more` gets a second pass: text 12:1, the rest 7:1.

| Role | WCAG 2 | APCA Lc |
| --- | --- | --- |
| text on bg, edge, surface, surface-2, accent-soft | 7:1 | 75 |
| text-2, accent-text, status text on their backgrounds, on-accent on accent | 4.5:1 | 60 |
| border-strong, focus, accent (or accent-border) as a shape | 3:1 | — |
| karaoke: read vs unread text ≥ 0.12 OKLab; current-word background vs its panel ≥ 0.05 | | |

- Famous palettes usually need 0.04–0.13 of lightness before their accents pass; that is why the values differ from the originals.
- Reduce chroma to stay inside sRGB; tint neutrals slightly with one hue; keep accents in one lightness band per mode.
- Serif headings fall back to Times New Roman, never Georgia (no stacked Vietnamese accents).
- Light cream backgrounds trigger Impeccable's `cream-palette` (soft): with a palette the person chose, write that as the reason.
