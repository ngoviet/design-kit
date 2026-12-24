---
paths:
  - "blocks/**"
  - "test/khoi*.test.ts"
  - "test/san-css.test.ts"
---

# Khối mẫu (`blocks/`)

## Cấu trúc

- `blocks/html/*.html`: khối HTML/CSS thuần. Chọn hướng bằng `?dk=dem|giay|dam|kinh|net|vui` và `&theme=light|dark`.
  - `<khoi>.steps.json` cạnh khối: các trạng thái sau thao tác (lỗi form, menu mở, sắp xếp…), cổng tự nhận.
  - Dùng chung: `_base.css` (lớp `.surface`, `.bar`, `.pop`, `.btn`, `.input`…), `_lui.js` (lối lùi cho popover, command, closedby), `dinh-dang.js` (ngày, số, tiền, bỏ dấu). Mức sàn là Chromium 111: không đặt hàm CSS mới trong biến ngoài `@supports`, không CSS lồng nhau (`test/san-css.test.ts` bắt).
- `blocks/react/`: Vite + React + shadcn/ui trên cùng token. Build ra `dist/` rồi mới kiểm. Tệp steps của React nằm trong `public/`, Vite chép sang `dist/`.

## Chạy cổng

- Cổng cho mọi khối:
  - `design-kit check blocks/html blocks/react/dist --query dk=dem,dk=giay,dk=dam,dk=kinh,dk=net,dk=vui --strict --jobs 6`: gồm cả trạng thái trong các tệp `.steps.json`. CI chia ba cặp hướng chạy song song, 4–8 phút mỗi việc (22/12/2026). Trước đó: 117 trang và trạng thái, khoảng 3 phút trên PC1 (25/11/2026; nạp một lần rồi đổi khổ tại chỗ, `--fresh` nạp mới mọi lượt; còn 23 phát hiện mềm có lý do: 18 `standalone` vì khối liên kết token theo đường dẫn, 5 straggler của Impeccable). Mốc hiện hành (CI 22/12/2026, sáu hướng): 666 trang và trạng thái, 0 cứng; mềm còn `standalone` ở cả 25 trang (vẫn vì khối liên kết token, nhiều hơn vì thêm bảy khối), 6 `flat-type-hierarchy` của Impeccable 0.1.55 (`nha-minh`, `thanh-ben` ở 390 và 320: màn app, tên màn nằm trong thanh nên cố ý không to), 1 straggler (`bai-viet` hướng Đêm ở 390).
  - Trạng thái mở bằng URL: `design-kit check blocks/html/hop-thoai.html blocks/html/thong-bao.html --no-steps --query "dk=dem&mo=1,dk=giay&mo=1,dk=dam&mo=1"`. Làm tương tự với `bat-dau` (`lan-dau=1`) và `trinh-tu` (`buoc=2..5`).
- **Thiếu tệp steps thì `design-kit check` chỉ đo lần render đầu.** Trạng thái tương tác phải mở được bằng URL (`?mo=1`, `?trang-thai=loi`) rồi truyền qua `--query`, hoặc ghi thao tác vào `<trang>.steps.json`.
- **Nút chỉ có ở một khổ** (Menu, ngăn kéo) làm bước bấm hỏng ở khổ khác. Giới hạn trạng thái đó bằng `"viewports":[320,390]`.

## Bẫy CSS và bàn phím

- **`ch` đo sai với chữ Việt.** Với Be Vietnam Pro, 68ch chứa khoảng 93 ký tự. Độ dài dòng dùng `em`. Probe đo độ dài dòng theo bề rộng trung bình của chính chữ trong đoạn.
- **Phần tử bị giấu kiểu sr-only vẫn nhận Tab.** `bang-du-lieu` từng giấu `thead` như vậy ở khổ hẹp, làm mất cả nút sắp xếp. Đã chuyển sang `display:none` và thêm ô chọn "Sắp xếp". Vì thế cổng giờ kiểm focus ở cả khổ 390.
- **Đợt 4 (22/12/2026):**
  - `body` thấp hơn màn thì `background-image` của trang lặp lại thành vệt cắt: `_base.css` đặt `min-height: 100dvh`.
  - `corner-shape: squircle` với bán kính 999px ra hình méo: nút viên thuốc dùng `--corner-btn: round`.
  - `inset` của phần tử giả tính từ mép trong của viền: nới vùng bấm thì cộng `--bw-ctl` (Vui viền 2px, thiếu nó còn 42px).

## shadcn/ui

- **`shadcn add`** đã ghi `import { cn } from "cn"` và cài gói npm lạ `cn`. Sau mỗi lần add: grep, sửa về `@/lib/utils`, rồi `npm uninstall cn`.
- **`shadcn add`** lần nào cũng cài lại gói `cn` (đã lặp 3 lần). Sau mỗi lần add: grep `from "cn"`, rồi `npm uninstall cn`.
