---
version: alpha
name: "design-kit · Nét"
description: "Hướng thẩm mỹ cho công cụ kỹ thuật, trang quản trị, danh sách công việc, tài liệu API, nhật ký. Sinh từ tokens/core.css + tokens/net.css — sửa CSS rồi chạy lại scripts/tao-design-md.mjs, không sửa tay tệp này."
colors:
  primary: "oklch(0.255 0.005 90)"
  on-primary: "oklch(0.990 0.001 90)"
  primary-text: "oklch(0.470 0.165 262)"
  primary-soft: "oklch(0.935 0.026 262)"
  background: "oklch(0.965 0.002 90)"
  surface: "oklch(0.995 0.001 90)"
  surface-variant: "oklch(0.942 0.003 90)"
  outline: "oklch(0.895 0.004 90)"
  on-surface: "oklch(0.210 0.004 90)"
  on-surface-variant: "oklch(0.445 0.005 90)"
  success: "oklch(0.460 0.110 150)"
  success-soft: "oklch(0.945 0.034 150)"
  warning: "oklch(0.480 0.098 65)"
  warning-soft: "oklch(0.950 0.042 82)"
  error: "oklch(0.500 0.175 27)"
  error-soft: "oklch(0.950 0.022 27)"
  info: "oklch(0.470 0.120 250)"
  info-soft: "oklch(0.945 0.024 250)"
typography:
  display:
    fontFamily: IBM Plex Sans
    fontSize: 2.45rem
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: -0.018em
  headline-lg:
    fontFamily: IBM Plex Sans
    fontSize: 2.45rem
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.018em
  headline-md:
    fontFamily: IBM Plex Sans
    fontSize: 1.95rem
    fontWeight: 650
    lineHeight: 1.2
  title:
    fontFamily: IBM Plex Sans
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: IBM Plex Sans
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: IBM Plex Sans
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: IBM Plex Sans
    fontSize: 0.75rem
    fontWeight: 600
    lineHeight: 1.35
  mono:
    fontFamily: JetBrains Mono
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: 0.25rem
  md: 0.375rem
  lg: 0.625rem
  full: 999px
spacing:
  1: 0.25rem
  2: 0.5rem
  3: 0.75rem
  4: 1rem
  5: 1.5rem
  6: 2rem
  7: 3rem
  8: 4rem
  9: 6rem
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    height: 44px
    padding: 0 20px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    height: 44px
    padding: 0 20px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    height: 44px
    padding: 0 12px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: 24px
  page:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
  muted-panel:
    backgroundColor: "{colors.surface-variant}"
    textColor: "{colors.on-surface-variant}"
  link:
    backgroundColor: "{colors.background}"
    textColor: "{colors.primary-text}"
  badge-primary:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-text}"
    typography: "{typography.label}"
    rounded: 0.25rem
  badge-success:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    typography: "{typography.label}"
    rounded: 0.25rem
  badge-warning:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    typography: "{typography.label}"
    rounded: 0.25rem
  badge-error:
    backgroundColor: "{colors.error-soft}"
    textColor: "{colors.error}"
    typography: "{typography.label}"
    rounded: 0.25rem
  badge-info:
    backgroundColor: "{colors.info-soft}"
    textColor: "{colors.info}"
    typography: "{typography.label}"
    rounded: 0.25rem
  divider:
    backgroundColor: "{colors.outline}"
---

# design-kit · Nét

Dùng cho: công cụ kỹ thuật, trang quản trị, danh sách công việc, tài liệu API, nhật ký. Token gốc ở `tokens/core.css` và `tokens/net.css`; gắn `data-dk="net"` lên `<html>`.

## Overview

Cấu trúc cảm thấy được chứ không phô ra. Khung trang tối hơn vùng làm việc một bậc; viền là một vòng mực rất nhạt, chỉ quanh vùng làm việc và lớp nổi; hàng tách nhau bằng khoảng cách và nền khi rê. Gần như một màu mực, nút chính bằng mực, một màu xanh chỉ cho mục đang chọn, focus và liên kết.

## Colors

Mọi cặp chữ/nền đã kiểm bằng `node scripts/kiem-cap-mau.mjs`: chữ ≥ 4.5:1, viền ô nhập và vòng focus ≥ 3:1, ở cả sáng lẫn tối, trong gamut sRGB. Dùng màu theo vai trò, không theo sắc:

- `primary` để tô nền nút chính; chữ màu nhấn dùng `primary-text` (đậm hơn một chút để đạt 4.5:1 trên nền).
- `*-soft` là nền nhạt cho huy hiệu và thông báo; chữ trên đó dùng màu đậm cùng tên.
- Màu trạng thái luôn kèm chữ hoặc icon.

Bản tối (khi `prefers-color-scheme: dark` hoặc `data-theme="dark"`):

| Token | Biến CSS | Sáng | Tối |
| --- | --- | --- | --- |
| `primary` | `--accent` | `oklch(0.255 0.005 90)` | `oklch(0.930 0.004 90)` |
| `on-primary` | `--on-accent` | `oklch(0.990 0.001 90)` | `oklch(0.200 0.004 90)` |
| `primary-text` | `--accent-text` | `oklch(0.470 0.165 262)` | `oklch(0.785 0.105 262)` |
| `primary-soft` | `--accent-soft` | `oklch(0.935 0.026 262)` | `oklch(0.320 0.050 262)` |
| `background` | `--bg` | `oklch(0.965 0.002 90)` | `oklch(0.185 0.003 90)` |
| `surface` | `--surface` | `oklch(0.995 0.001 90)` | `oklch(0.222 0.004 90)` |
| `surface-variant` | `--surface-2` | `oklch(0.942 0.003 90)` | `oklch(0.268 0.004 90)` |
| `outline` | `--border` | `oklch(0.895 0.004 90)` | `oklch(0.325 0.005 90)` |
| `on-surface` | `--text` | `oklch(0.210 0.004 90)` | `oklch(0.935 0.003 90)` |
| `on-surface-variant` | `--text-2` | `oklch(0.445 0.005 90)` | `oklch(0.735 0.005 90)` |
| `success` | `--ok` | `oklch(0.460 0.110 150)` | `oklch(0.790 0.135 150)` |
| `success-soft` | `--ok-soft` | `oklch(0.945 0.034 150)` | `oklch(0.290 0.042 150)` |
| `warning` | `--warn` | `oklch(0.480 0.098 65)` | `oklch(0.830 0.120 80)` |
| `warning-soft` | `--warn-soft` | `oklch(0.950 0.042 82)` | `oklch(0.300 0.042 80)` |
| `error` | `--bad` | `oklch(0.500 0.175 27)` | `oklch(0.770 0.125 25)` |
| `error-soft` | `--bad-soft` | `oklch(0.950 0.022 27)` | `oklch(0.300 0.052 25)` |
| `info` | `--info` | `oklch(0.470 0.120 250)` | `oklch(0.785 0.095 250)` |
| `info-soft` | `--info-soft` | `oklch(0.945 0.024 250)` | `oklch(0.295 0.042 250)` |
| `outline-strong (viền ô nhập)` | `--border-strong` | `oklch(0.600 0.005 90)` | `oklch(0.580 0.006 90)` |
| `focus (vòng focus)` | `--focus` | `oklch(0.520 0.180 262)` | `oklch(0.720 0.140 262)` |

## Typography

IBM Plex Sans, tiêu đề 600, tracking −0.018em. Tên cột viết như câu thường, độ đậm 500. JetBrains Mono chỉ cho mã, địa chỉ, phím tắt và số cần thẳng cột.

Thang tỉ lệ 1.25: 12 · 14 · 16 · 20 · 25 · 31 · 39 px, các bậc lớn co giãn bằng `clamp()` (xem `--fs-*` trong `tokens/core.css`). Tiêu đề giãn dòng ≥ 1.2 để dấu tiếng Việt không chạm dòng trên. Luôn đặt `lang="vi"`.

## Layout

Mật độ cao: hàng 36–40px với chuột, 44px với chạm (`--row-pad`). Hai vùng là đủ: điều hướng mờ hơn, vùng làm việc sáng hơn. Căn thẳng mép chữ giữa các vùng.

Bề rộng tối thiểu phải chạy được: 320px, không cuộn ngang. Vùng bấm ≥ 24×24px, nút chính ≥ 44px.

## Elevation & Depth

Thẻ nằm yên dùng nhóm token `--card-*` (lớp `.surface`), lớp nổi (menu, hộp thoại, thông báo) dùng `--pop-*` (lớp `.pop`), thanh dính dùng `--bar-*`.

| Vai trò | Nền | Viền | Mờ phía sau |
| --- | --- | --- | --- |
| Thẻ | `var(--surface)` | `color-mix(in oklab, var(--text) 10%, transparent)` | `none` |
| Lớp nổi | `var(--surface)` | `color-mix(in oklab, var(--text) 14%, transparent)` | `none` |

Ở chế độ tối, độ sâu đến từ nền sáng dần (`background` → `surface` → `surface-variant`), bóng chỉ phụ.

## Shapes

Bo góc: nút 6px, ô nhập 4px, thẻ nhỏ 6px, thẻ lớn và hộp thoại 10px, huy hiệu 4px. Không trộn quá hai mức bo trong một thành phần. Viền thẻ 1px, viền điều khiển 1px.

## Components

Khối mẫu đã qua cổng nằm ở `blocks/html/` (HTML/CSS thuần) và `blocks/react/` (React + shadcn/ui). Mỗi vùng dữ liệu có đủ bốn trạng thái: rỗng, đang tải, lỗi (kèm cách khắc phục), không có quyền.

## Triết lý

Một triết lý dẫn, một triết lý giữ thăng bằng (cách chọn: `reference/philosophies.md` của skill). Dưới đây là gợi ý của hướng này; mỗi dòng ghi thêm **phần tử nào
trên trang mang nó**. Không phần tử nào mang thì xoá dòng đó, đừng để lời hứa suông.

- Dẫn: **Cooper và Raskin** (viết kết quả cần đạt trước khi bày màn, lệnh nằm yên một chỗ). Phần tử mang nó: …
- Giữ thăng bằng: **Norman** (thứ bấm được trông ra bấm được, cả lúc đứng yên). Phần tử mang nó: …

## Dấu riêng

Token giúp trang đúng, không giúp trang này khác trang kia. Trước khi dựng, điền một câu: **dấu riêng của sản phẩm này là …** (một cách bày số liệu, một
kiểu ảnh, một cử chỉ, một cặp font, một sắc nhấn lấy từ thương hiệu) và để nó hiện ở đúng một chỗ dễ nhớ. Đổi sắc bằng `design-kit doi-mau`.

## Do's and Don'ts

Nên:
- Phân vùng bằng sắc độ nền (`--bg` với `--surface`) trước, viền sau.
- Phím tắt cho việc lặp lại, hiện cạnh tên lệnh.
- Số căn phải, `tabular-nums`, cùng số chữ số thập phân.
- Tôn trọng `prefers-reduced-motion`; chuyển động 120–320ms, easing ra, không nảy.

Không nên:
- Không góc vuông hàng loạt, nhãn chữ đơn cách, nhãn viết hoa giãn chữ, vạch lưới hay dấu cộng trang trí: đó là dấu hiệu của giao diện do máy sinh.
- Không kẻ vạch dưới mọi hàng rồi còn bọc thẻ quanh bảng.
- Không mũi tên sau mọi liên kết, không đánh số 01 / 02 cho các mục.
- Không dùng Inter / Roboto làm font mặc định.
