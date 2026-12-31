# The gated blocks: what each one shows

Read this when you choose a block, then read the block itself. Each one passed the gate in all six directions, light and dark. They live in
`<kit>/blocks/html/<name>.html`, most with `<name>.steps.json` for the states after a click; the four marked +React are also in
`<kit>/blocks/react/src/blocks/` (React + shadcn/ui on the same tokens).

| Block | Shows |
| --- | --- |
| `dau-trang` | sticky app bar, `aria-current` nav, account menu, container-query collapse to a Menu button, skip link |
| `thuc-don` | menus (popover + anchor), a real `role=menu`, tabs, accordion, "?" help that opens on click |
| `form-dang-nhap` (+React) | labels, `autocomplete`, inline errors with `aria-invalid`, show-password, busy button |
| `bang-du-lieu` (+React) | sortable table, search + filter, labelled stacks with a "Sắp xếp" select under 40rem, no-match state |
| `trang-thai` (+React) | the four states of a data region: empty, loading skeleton, error with retry, no permission |
| `chi-so` | KPI strip in one surface, deltas with arrow + words, sparkline |
| `hop-thoai` (+React) | native `<dialog>` confirm: safe button first, says what is lost |
| `hero` | one idea, one primary CTA, a real product view built in HTML, reasons as a list not 3 cards |
| `bai-viet` | long article: breadcrumb, lead, TOC that marks the current section, reading progress, scrollable table, note |
| `thanh-ben` | app shell: sticky sidebar ≥ 60rem, `<dialog>` drawer below |
| `thong-bao` | toasts in `aria-live`, pause on hover/focus, errors stay, Undo on delete |
| `trinh-tu` | step-by-step flow: named steps, "Bước 2/4", next button names the next step, draft survives reload, review step |
| `bat-dau` | first-run "Bắt đầu" checklist that ticks itself, with progress; just-in-time tip under the control, with "Đã hiểu" and "Tắt mẹo" |
| `bo-loc` | filter chips (`aria-pressed`), live result count, pagination "21–40 of 312" |
| `chon-mau` | appearance page: six styles, 20 themes (`tokens/themes.css`), Theo máy/Sáng/Tối, less transparency, Undo, applied before first paint |
| `tim-chon` | search with suggestions (combobox, accent-free, IME-safe) and a Ctrl+K command palette |
| `tro-chuyen` | AI chat: starter tasks, sentence-by-sentence `role=log`, stop/resume, retry, sources, approval with Undo, offline queue |
| `gio-hang` | cart and checkout without an account: total with shipping, out of stock, price change, payment error keeps the data |
| `bieu-do` | line and bar charts with a table view: loading, empty, gap and stale states, arrow-key and touch reading |
| `bai-hoc` | listening lesson: karaoke subtitles, phonetics and sound per word, one retry with a hint, a still end screen |
| `nha-minh` | smart home panel over a drawn landscape: glass bars, devices on/off/waiting/failed/offline, two-press unlock, idle screen for the wall (`?cho=5`) |

Shared files beside the blocks:

- `_base.css`: the role classes (`.surface`, `.bar`, `.pop`, `.btn`, `.input`, `.badge`) and `[hidden]{display:none!important}`.
- `_lui.js`: fallbacks for older browsers: popover, `command`/`commandfor` on dialogs, `closedby`.
- `dinh-dang.js`: Vietnamese dates, numbers, money, and search without accents.
