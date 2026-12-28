---
version: alpha
name: "design-kit · Kính"
description: "Hướng thẩm mỹ cho nhà thông minh, nghe nhạc xem phim, ảnh, bản đồ, ứng dụng kiểu điện thoại, màn treo tường. Sinh từ tokens/core.css + tokens/kinh.css — sửa CSS rồi chạy lại scripts/tao-design-md.mjs, không sửa tay tệp này."
colors:
  primary: "oklch(0.510 0.133 248)"
  on-primary: "oklch(0.990 0.004 248)"
  primary-text: "oklch(0.470 0.126 248)"
  primary-soft: "oklch(0.935 0.034 240)"
  background: "oklch(0.968 0.008 240)"
  surface: "oklch(0.998 0.001 240)"
  surface-variant: "oklch(0.940 0.012 240)"
  outline: "oklch(0.880 0.014 240)"
  on-surface: "oklch(0.225 0.022 245)"
  on-surface-variant: "oklch(0.425 0.024 245)"
  success: "oklch(0.455 0.105 155)"
  success-soft: "oklch(0.945 0.040 155)"
  warning: "oklch(0.470 0.096 65)"
  warning-soft: "oklch(0.955 0.040 80)"
  error: "oklch(0.495 0.170 22)"
  error-soft: "oklch(0.950 0.024 22)"
  info: "oklch(0.465 0.120 262)"
  info-soft: "oklch(0.945 0.026 262)"
typography:
  display:
    fontFamily: Hanken Grotesk
    fontSize: 2.45rem
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -0.015em
  headline-lg:
    fontFamily: Hanken Grotesk
    fontSize: 2.45rem
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Hanken Grotesk
    fontSize: 1.95rem
    fontWeight: 650
    lineHeight: 1.2
  title:
    fontFamily: Hanken Grotesk
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: Hanken Grotesk
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: Hanken Grotesk
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: Hanken Grotesk
    fontSize: 0.75rem
    fontWeight: 600
    lineHeight: 1.35
  mono:
    fontFamily: JetBrains Mono
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: 0.625rem
  md: 1rem
  lg: 1.5rem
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
    rounded: "{rounded.full}"
    height: 44px
    padding: 0 20px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.full}"
    height: 44px
    padding: 0 20px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body}"
    rounded: 0.875rem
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
    rounded: "{rounded.full}"
  badge-success:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
  badge-warning:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
  badge-error:
    backgroundColor: "{colors.error-soft}"
    textColor: "{colors.error}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
  badge-info:
    backgroundColor: "{colors.info-soft}"
    textColor: "{colors.info}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
  divider:
    backgroundColor: "{colors.outline}"
---

# design-kit · Kính

Dùng cho: nhà thông minh, nghe nhạc xem phim, ảnh, bản đồ, ứng dụng kiểu điện thoại, màn treo tường. Token gốc ở `tokens/core.css` và `tokens/kinh.css`; gắn `data-dk="kinh"` lên `<html>`.

## Overview

Nội dung nằm trên mặt đặc, góc mềm. Chỉ lớp nổi trên cùng là kính: thanh đầu trang, thanh tab, trình phát, menu, hộp thoại. Kính cần có thứ thật phía sau (ảnh phòng, bìa album, bản đồ, tranh nền); trang nền trơn thì chọn Đêm. Bộ lọc của kính kẹp độ sáng phía sau nên chữ đủ tương phản dù ảnh trắng hay đen.

## Colors

Mọi cặp chữ/nền đã kiểm bằng `node scripts/kiem-cap-mau.mjs`: chữ ≥ 4.5:1, viền ô nhập và vòng focus ≥ 3:1, ở cả sáng lẫn tối, trong gamut sRGB. Dùng màu theo vai trò, không theo sắc:

- `primary` để tô nền nút chính; chữ màu nhấn dùng `primary-text` (đậm hơn một chút để đạt 4.5:1 trên nền).
- `*-soft` là nền nhạt cho huy hiệu và thông báo; chữ trên đó dùng màu đậm cùng tên.
- Màu trạng thái luôn kèm chữ hoặc icon.

Bản tối (khi `prefers-color-scheme: dark` hoặc `data-theme="dark"`):

| Token | Biến CSS | Sáng | Tối |
| --- | --- | --- | --- |
| `primary` | `--accent` | `oklch(0.510 0.133 248)` | `oklch(0.800 0.108 238)` |
| `on-primary` | `--on-accent` | `oklch(0.990 0.004 248)` | `oklch(0.190 0.036 248)` |
| `primary-text` | `--accent-text` | `oklch(0.470 0.126 248)` | `oklch(0.825 0.098 238)` |
| `primary-soft` | `--accent-soft` | `oklch(0.935 0.034 240)` | `oklch(0.310 0.052 245)` |
| `background` | `--bg` | `oklch(0.968 0.008 240)` | `oklch(0.175 0.020 250)` |
| `surface` | `--surface` | `oklch(0.998 0.001 240)` | `oklch(0.235 0.024 250)` |
| `surface-variant` | `--surface-2` | `oklch(0.940 0.012 240)` | `oklch(0.285 0.028 250)` |
| `outline` | `--border` | `oklch(0.880 0.014 240)` | `oklch(0.360 0.028 250)` |
| `on-surface` | `--text` | `oklch(0.225 0.022 245)` | `oklch(0.950 0.008 240)` |
| `on-surface-variant` | `--text-2` | `oklch(0.425 0.024 245)` | `oklch(0.800 0.018 240)` |
| `success` | `--ok` | `oklch(0.455 0.105 155)` | `oklch(0.815 0.130 158)` |
| `success-soft` | `--ok-soft` | `oklch(0.945 0.040 155)` | `oklch(0.300 0.048 158)` |
| `warning` | `--warn` | `oklch(0.470 0.096 65)` | `oklch(0.845 0.115 80)` |
| `warning-soft` | `--warn-soft` | `oklch(0.955 0.040 80)` | `oklch(0.310 0.048 78)` |
| `error` | `--bad` | `oklch(0.495 0.170 22)` | `oklch(0.795 0.115 22)` |
| `error-soft` | `--bad-soft` | `oklch(0.950 0.024 22)` | `oklch(0.310 0.058 22)` |
| `info` | `--info` | `oklch(0.465 0.120 262)` | `oklch(0.800 0.092 265)` |
| `info-soft` | `--info-soft` | `oklch(0.945 0.026 262)` | `oklch(0.310 0.052 265)` |
| `outline-strong (viền ô nhập)` | `--border-strong` | `oklch(0.580 0.022 240)` | `oklch(0.600 0.030 250)` |
| `focus (vòng focus)` | `--focus` | `oklch(0.500 0.130 248)` | `oklch(0.800 0.108 238)` |

## Typography

Hanken Grotesk, tiêu đề 700. Chữ trên kính từ 500 trở lên và từ 14px. Số liệu JetBrains Mono.

Thang tỉ lệ 1.25: 12 · 14 · 16 · 20 · 25 · 31 · 39 px, các bậc lớn co giãn bằng `clamp()` (xem `--fs-*` trong `tokens/core.css`). Tiêu đề giãn dòng ≥ 1.2 để dấu tiếng Việt không chạm dòng trên. Luôn đặt `lang="vi"`.

## Layout

Thẻ lớn, ít thẻ, khoảng cách rộng. Góc lồng nhau đồng tâm: bán kính trong = bán kính ngoài − đệm. Điều khiển hay dùng nằm trong tầm ngón cái ở điện thoại.

Bề rộng tối thiểu phải chạy được: 320px, không cuộn ngang. Vùng bấm ≥ 24×24px, nút chính ≥ 44px.

## Elevation & Depth

Thẻ nằm yên dùng nhóm token `--card-*` (lớp `.surface`), lớp nổi (menu, hộp thoại, thông báo) dùng `--pop-*` (lớp `.pop`), thanh dính dùng `--bar-*`.

| Vai trò | Nền | Viền | Mờ phía sau |
| --- | --- | --- | --- |
| Thẻ | `var(--surface)` | `color-mix(in oklab, var(--text) 8%, transparent)` | `none` |
| Lớp nổi | `color-mix(in oklab, var(--surface) 78%, transparent)` | `transparent` | `blur(24px) saturate(1.6) contrast(0.35) brightness(1.5)` |

Máy xin bớt trong suốt, xin tương phản cao, hay trình duyệt không có `backdrop-filter` thì mọi mặt tự thành đặc (đã viết sẵn trong tệp token).

## Shapes

Bo góc: nút tròn hẳn, ô nhập 14px, thẻ nhỏ 16px, thẻ lớn và hộp thoại 24px, huy hiệu tròn hẳn, góc kiểu squircle (`corner-shape`; trình duyệt chưa có thì bo tròn thường). Không trộn quá hai mức bo trong một thành phần. Viền thẻ 1px, viền điều khiển 1px.

## Components

Khối mẫu đã qua cổng nằm ở `blocks/html/` (HTML/CSS thuần) và `blocks/react/` (React + shadcn/ui). Mỗi vùng dữ liệu có đủ bốn trạng thái: rỗng, đang tải, lỗi (kèm cách khắc phục), không có quyền.

## Triết lý

Một triết lý dẫn, một triết lý giữ thăng bằng (cách chọn: `reference/philosophies.md` của skill). Dưới đây là gợi ý của hướng này; mỗi dòng ghi thêm **phần tử nào
trên trang mang nó**. Không phần tử nào mang thì xoá dòng đó, đừng để lời hứa suông.

- Dẫn: **Calm** (lúc yên thì không mảng nào rực). Phần tử mang nó: …
- Giữ thăng bằng: **Seamful** (thiết bị chưa xác nhận thì nói là chưa). Phần tử mang nó: …

## Dấu riêng

Token giúp trang đúng, không giúp trang này khác trang kia. Trước khi dựng, điền một câu: **dấu riêng của sản phẩm này là …** (một cách bày số liệu, một
kiểu ảnh, một cử chỉ, một cặp font, một sắc nhấn lấy từ thương hiệu) và để nó hiện ở đúng một chỗ dễ nhớ. Đổi sắc bằng `design-kit doi-mau`.

## Do's and Don'ts

Nên:
- Thẻ, bảng, biểu mẫu dùng `.surface` (đặc); thanh dính dùng `.bar`, menu và hộp thoại dùng `.pop` (kính).
- Nhiều nhất ba mặt kính cùng lúc trên một màn; một thanh chứa nhiều nút thay cho nhiều nút kính rời.
- Có công tắc Giảm trong suốt trong phần cài đặt (`data-trong-suot="tat"` trên `<html>`): Safari và Firefox chưa báo ý muốn này của máy.
- Tôn trọng `prefers-reduced-motion`; chuyển động 120–320ms, easing ra, không nảy.

Không nên:
- Không phủ kính lên thẻ nội dung, không đặt kính trong kính.
- Không kính trên nền trơn hay trên các đốm màu gradient dựng sẵn.
- Không làm chuyển động độ mờ, không quầng sáng phát quang, không giả khúc xạ.
- Không dùng Inter / Roboto làm font mặc định.
