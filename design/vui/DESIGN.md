---
version: alpha
name: "design-kit · Vui"
description: "Hướng thẩm mỹ cho học tập, gia đình, trẻ em, sức khoẻ, trò chơi nhỏ, chào người dùng mới. Sinh từ tokens/core.css + tokens/vui.css — sửa CSS rồi chạy lại scripts/tao-design-md.mjs, không sửa tay tệp này."
colors:
  primary: "oklch(0.545 0.215 345)"
  on-primary: "oklch(0.995 0.003 345)"
  primary-text: "oklch(0.500 0.200 345)"
  primary-soft: "oklch(0.940 0.030 345)"
  background: "oklch(0.978 0.012 325)"
  surface: "oklch(1 0 0)"
  surface-variant: "oklch(0.950 0.024 325)"
  outline: "oklch(0.900 0.034 325)"
  on-surface: "oklch(0.255 0.055 320)"
  on-surface-variant: "oklch(0.445 0.055 320)"
  success: "oklch(0.480 0.125 152)"
  success-soft: "oklch(0.945 0.055 152)"
  warning: "oklch(0.500 0.105 62)"
  warning-soft: "oklch(0.955 0.042 82)"
  error: "oklch(0.520 0.185 25)"
  error-soft: "oklch(0.950 0.022 25)"
  info: "oklch(0.490 0.140 255)"
  info-soft: "oklch(0.945 0.026 255)"
typography:
  display:
    fontFamily: Baloo 2
    fontSize: 2.45rem
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: 0em
  headline-lg:
    fontFamily: Baloo 2
    fontSize: 2.45rem
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: 0em
  headline-md:
    fontFamily: Baloo 2
    fontSize: 1.95rem
    fontWeight: 650
    lineHeight: 1.2
  title:
    fontFamily: Baloo 2
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: Nunito
    fontSize: 1.0625rem
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: Nunito
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: Nunito
    fontSize: 0.75rem
    fontWeight: 600
    lineHeight: 1.35
  mono:
    fontFamily: JetBrains Mono
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: 0.875rem
  md: 1.125rem
  lg: 1.75rem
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
    rounded: 1.125rem
    height: 44px
    padding: 0 20px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-sm}"
    rounded: 1.125rem
    height: 44px
    padding: 0 20px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body}"
    rounded: 1rem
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

# design-kit · Vui

Dùng cho: học tập, gia đình, trẻ em, sức khoẻ, trò chơi nhỏ, chào người dùng mới. Token gốc ở `tokens/core.css` và `tokens/vui.css`; gắn `data-dk="vui"` lên `<html>`.

## Overview

Khối tròn to, mặt màu nhạt thay cho viền xám, nút như phím đồ chơi: có gờ và lún xuống khi bấm. Bán kính đổi theo tầm quan trọng, không một cỡ cho mọi thứ. Mỗi việc làm xong được đáp lại ngay bằng một chuyển động nảy nhẹ. Vui ở hình khối và phản hồi, còn thông tin vẫn rõ và gọn.

## Colors

Mọi cặp chữ/nền đã kiểm bằng `node scripts/kiem-cap-mau.mjs`: chữ ≥ 4.5:1, viền ô nhập và vòng focus ≥ 3:1, ở cả sáng lẫn tối, trong gamut sRGB. Dùng màu theo vai trò, không theo sắc:

- `primary` để tô nền nút chính; chữ màu nhấn dùng `primary-text` (đậm hơn một chút để đạt 4.5:1 trên nền).
- `*-soft` là nền nhạt cho huy hiệu và thông báo; chữ trên đó dùng màu đậm cùng tên.
- Màu trạng thái luôn kèm chữ hoặc icon.

Bản tối (khi `prefers-color-scheme: dark` hoặc `data-theme="dark"`):

| Token | Biến CSS | Sáng | Tối |
| --- | --- | --- | --- |
| `primary` | `--accent` | `oklch(0.545 0.215 345)` | `oklch(0.795 0.140 345)` |
| `on-primary` | `--on-accent` | `oklch(0.995 0.003 345)` | `oklch(0.220 0.060 340)` |
| `primary-text` | `--accent-text` | `oklch(0.500 0.200 345)` | `oklch(0.830 0.115 345)` |
| `primary-soft` | `--accent-soft` | `oklch(0.940 0.030 345)` | `oklch(0.360 0.090 340)` |
| `background` | `--bg` | `oklch(0.978 0.012 325)` | `oklch(0.200 0.040 315)` |
| `surface` | `--surface` | `oklch(1 0 0)` | `oklch(0.250 0.050 315)` |
| `surface-variant` | `--surface-2` | `oklch(0.950 0.024 325)` | `oklch(0.305 0.060 315)` |
| `outline` | `--border` | `oklch(0.900 0.034 325)` | `oklch(0.370 0.066 315)` |
| `on-surface` | `--text` | `oklch(0.255 0.055 320)` | `oklch(0.965 0.014 325)` |
| `on-surface-variant` | `--text-2` | `oklch(0.445 0.055 320)` | `oklch(0.825 0.040 325)` |
| `success` | `--ok` | `oklch(0.480 0.125 152)` | `oklch(0.840 0.150 152)` |
| `success-soft` | `--ok-soft` | `oklch(0.945 0.055 152)` | `oklch(0.320 0.060 155)` |
| `warning` | `--warn` | `oklch(0.500 0.105 62)` | `oklch(0.870 0.130 85)` |
| `warning-soft` | `--warn-soft` | `oklch(0.955 0.042 82)` | `oklch(0.340 0.060 75)` |
| `error` | `--bad` | `oklch(0.520 0.185 25)` | `oklch(0.800 0.104 20)` |
| `error-soft` | `--bad-soft` | `oklch(0.950 0.022 25)` | `oklch(0.340 0.075 18)` |
| `info` | `--info` | `oklch(0.490 0.140 255)` | `oklch(0.830 0.085 250)` |
| `info-soft` | `--info-soft` | `oklch(0.945 0.026 255)` | `oklch(0.330 0.060 262)` |
| `outline-strong (viền ô nhập)` | `--border-strong` | `oklch(0.610 0.060 325)` | `oklch(0.640 0.075 320)` |
| `focus (vòng focus)` | `--focus` | `oklch(0.480 0.180 300)` | `oklch(0.850 0.086 300)` |

## Typography

Tiêu đề Baloo 2 700, thân Nunito 17px, nút Nunito 800. Chữ cho trẻ em từ 18px. Nhãn viết như câu thường, không viết hoa toàn bộ.

Thang tỉ lệ 1.25: 12 · 14 · 16 · 20 · 25 · 31 · 39 px, các bậc lớn co giãn bằng `clamp()` (xem `--fs-*` trong `tokens/core.css`). Tiêu đề giãn dòng ≥ 1.2 để dấu tiếng Việt không chạm dòng trên. Luôn đặt `lang="vi"`.

## Layout

Một việc mỗi màn hoặc mỗi thẻ. Đích bấm lớn (từ 48px), khoảng cách rộng. Tiến độ luôn thấy được.

Bề rộng tối thiểu phải chạy được: 320px, không cuộn ngang. Vùng bấm ≥ 24×24px, nút chính ≥ 44px.

## Elevation & Depth

Thẻ nằm yên dùng nhóm token `--card-*` (lớp `.surface`), lớp nổi (menu, hộp thoại, thông báo) dùng `--pop-*` (lớp `.pop`), thanh dính dùng `--bar-*`.

| Vai trò | Nền | Viền | Mờ phía sau |
| --- | --- | --- | --- |
| Thẻ | `var(--surface)` | `var(--border)` | `none` |
| Lớp nổi | `var(--surface)` | `var(--border)` | `none` |

Ở chế độ tối, độ sâu đến từ nền sáng dần (`background` → `surface` → `surface-variant`), bóng chỉ phụ.

## Shapes

Bo góc: nút 18px, ô nhập 16px, thẻ nhỏ 18px, thẻ lớn và hộp thoại 28px, huy hiệu tròn hẳn, góc kiểu squircle (`corner-shape`; trình duyệt chưa có thì bo tròn thường). Không trộn quá hai mức bo trong một thành phần. Viền thẻ 2px, viền điều khiển 2px.

## Components

Khối mẫu đã qua cổng nằm ở `blocks/html/` (HTML/CSS thuần) và `blocks/react/` (React + shadcn/ui). Mỗi vùng dữ liệu có đủ bốn trạng thái: rỗng, đang tải, lỗi (kèm cách khắc phục), không có quyền.

## Triết lý

Một triết lý dẫn, một triết lý giữ thăng bằng (cách chọn: `reference/philosophies.md` của skill). Dưới đây là gợi ý của hướng này; mỗi dòng ghi thêm **phần tử nào
trên trang mang nó**. Không phần tử nào mang thì xoá dòng đó, đừng để lời hứa suông.

- Dẫn: **Norman lúc thoải mái** (phản hồi rõ, tha thứ lỗi nhỏ). Phần tử mang nó: …
- Giữ thăng bằng: **Slow** (một nhịp dừng đúng chỗ, có điểm kết thúc). Phần tử mang nó: …

## Dấu riêng

Token giúp trang đúng, không giúp trang này khác trang kia. Trước khi dựng, điền một câu: **dấu riêng của sản phẩm này là …** (một cách bày số liệu, một
kiểu ảnh, một cử chỉ, một cặp font, một sắc nhấn lấy từ thương hiệu) và để nó hiện ở đúng một chỗ dễ nhớ. Đổi sắc bằng `design-kit doi-mau`.

## Do's and Don'ts

Nên:
- Phản hồi trong 100ms: nút lún khi bấm (`--btn-press`), kết quả hiện bằng `--ease-spring`.
- Dùng mặt màu `--accent-soft`, `--ok-soft`, `--info-soft` để phân nhóm; mỗi thẻ một màu.
- Khen cụ thể việc vừa làm được, sai thì chỉ cách làm lại, không trừ điểm hay doạ mất chuỗi ngày.
- Tôn trọng `prefers-reduced-motion`; chuyển động 120–320ms, easing ra; phần thưởng và nút được nảy nhẹ bằng `--ease-spring` (420ms).

Không nên:
- Không nảy khi máy xin giảm chuyển động, không chuyển động lặp vô hạn.
- Không quá hai màu mạnh trong một màn, không confetti cho việc nhỏ.
- Không dùng cho bảng số liệu dày hay trang pháp lý, tài chính.
- Không dùng Inter / Roboto làm font mặc định.
