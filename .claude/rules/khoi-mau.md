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
  - Dùng chung: `_base.css` (lớp `.surface`, `.bar`, `.pop`, `.btn`, `.input`…), `_lui.js` (lối lùi cho popover, command, closedby), `dinh-dang.js` (ngày, số, tiền, bỏ dấu). Mức sàn là Chromium 108 (TV Samsung, LG đời 2024): không đặt hàm CSS mới trong biến ngoài `@supports`, không CSS lồng nhau (`test/san-css.test.ts` bắt); màu `oklch()`, `color-mix()` viết thẳng trong khối cũng cần dòng màu thường đứng trước, còn trong biến thì định nghĩa lại trong `@supports not (color: oklch(0 0 0))` (`test/check-tv-engine.test.ts` bắt). Khối React giữ sàn 111: Tailwind v4 đòi.
- `blocks/react/`: Vite + React + shadcn/ui trên cùng token. Build ra `dist/` rồi mới kiểm. Tệp steps của React nằm trong `public/`, Vite chép sang `dist/`.

## Chạy cổng

- Cổng cho mọi khối:
  - `design-kit check blocks/html blocks/react/dist --query dk=dem,dk=giay,dk=dam,dk=kinh,dk=net,dk=vui --strict --jobs 6` (máy từ 16 lõi: `--jobs 12`): gồm cả trạng thái trong các tệp `.steps.json`. CI chia ba cặp hướng chạy song song, 4–8 phút mỗi việc (22/12/2026). Mốc hiện hành (27/12/2026, sáu hướng): 672 trang và trạng thái (678 từ 31/12/2026: `tro-chuyen` thêm trạng thái `dem-qua`), 0 cứng; mềm còn `standalone` ở cả 25 trang (khối liên kết token theo đường dẫn), 6 `flat-type-hierarchy` của Impeccable (0.1.55 và 0.1.59 như nhau; `nha-minh`, `thanh-ben` ở 390 và 320: màn app, tên màn nằm trong thanh nên cố ý không to), 1 straggler (`bai-viet` hướng Đêm ở 390).
  - Trạng thái mở bằng URL: `design-kit check blocks/html/hop-thoai.html blocks/html/thong-bao.html --no-steps --query "dk=dem&mo=1,dk=giay&mo=1,dk=dam&mo=1"`. Làm tương tự với `bat-dau` (`lan-dau=1`) và `trinh-tu` (`buoc=2..5`).
- Hồ sơ TV: `design-kit check blocks/html blocks/react/dist --profile tv --query "dk=dem&xa,dk=giay&xa,dk=dam&xa,dk=kinh&xa,dk=net&xa,dk=vui&xa" --no-steps --strict`. Mốc 27/12/2026: 150 trang, bốn phép `tv-*` đều 0. Thiếu `&xa` thì `tv-text`, `tv-safe` báo nhiều là đúng, vì trang thường không dành cho TV. Khối có xử lý phím mũi tên thì phải chạy: mũi tên bị giữ lại là remote kẹt ở đó.
- TV thật: `node scripts/thu-tv.mjs` in ra một địa chỉ trong mạng nhà, người dùng mở nó bằng trình duyệt của TV và trả lời bằng remote; kết quả ở `.design-kit/thu-tv.jsonl`. Trang hướng dẫn cố ý không dùng token hay cú pháp mới: khối hỏng trên TV đó thì trang này vẫn phải mở được.
- Màn chờ của `nha-minh`: trạng thái `man-cho` trong tệp steps lo phần thường. Sửa nó thì chạy thêm `--no-steps` với `&cho=ngay` ở cả ba hồ sơ. Hồ sơ TV còn báo `tv-nav` ở 8 nút là đúng: phím đầu chỉ đánh thức, mà phép đo bấm tiếp trong vòng 0,4 giây.
- Hồ sơ thiết bị: `design-kit check blocks/html blocks/react/dist --profile devices --query dk=dem,dk=giay,dk=dam,dk=kinh,dk=net,dk=vui --no-steps --strict`, chạy sau khi thêm khổ vào `SWEEP_SIZES` hay `FOLD_SIZES`, hoặc sửa bố cục khối. Mốc 27/12/2026: 150 trang, 0 cứng, mềm chỉ còn `standalone` và Impeccable, không trang nào ghi "--sweep skipped" (trang có giờ như `bieu-do`, `nha-minh` đôi khi ghi "resize in place not used" lúc sang phút: đo chậm hơn nhưng vẫn đủ). Lần chạy đầu với khổ mới ra 20 nút vắt qua nếp mà cổng thường không thấy.
- **Thiếu tệp steps thì `design-kit check` chỉ đo lần render đầu.** Trạng thái tương tác phải mở được bằng URL (`?mo=1`, `?trang-thai=loi`) rồi truyền qua `--query`, hoặc ghi thao tác vào `<trang>.steps.json`.
- **Nút chỉ có ở một khổ** (Menu, ngăn kéo) làm bước bấm hỏng ở khổ khác. Giới hạn trạng thái đó bằng `"viewports":[320,390]`.

## Bẫy CSS và bàn phím

- **Phủ kín không làm trang bên dưới thôi vẽ** (27/12/2026): một hiệu ứng lặp nằm khuất dưới hộp thoại đen vẫn bắt máy vẽ 60 khung mỗi giây. Dừng nó bằng `animation-play-state`; `content-visibility: hidden` đo ra còn bận hơn, `visibility: hidden` thì Impeccable báo cả trang ẩn chữ.
- **Hộp thoại phủ kín màn, chạm đâu cũng đóng** (27/12/2026): nghe phím ở cửa sổ, vì Tab thêm một lần là focus ra khỏi hộp. Đừng coi Tab là "phím bất kỳ": `dialog-focus` báo focus thoát khỏi hộp. Nút vô hình phủ màn phải nằm dưới chữ.
- **`close` của `<dialog>` tới muộn** (28/12/2026): Chromium phát nó ở khung hình sau, nên không có khung hình nào (trang đang khuất) thì nó có thể tới lúc hộp đã mở lại. Hộp tự mở theo hẹn giờ thì trong hàm nghe phải hỏi `open` trước: màn chờ của `nha-minh` từng tự tắt vì sự kiện của lần đóng trước. Mới thấy trong test, 2 trên 60 lần, vì đồng hồ giả nhảy năm phút mà không có khung hình nào.
- **Bám mép cuối khi đổi khổ** (27/12/2026): trong một khung hình, trình duyệt chạy `resize`, rồi sự kiện `scroll` còn treo, sau cùng mới tới `ResizeObserver`. Mã nghe `scroll` để biết người xem còn ở cuối không thì đọc phải khổ mới và tưởng họ vừa cuộn đi: kéo hẹp cửa sổ là `thanh-ben` bỏ giờ mới nhất, lần nào cũng vậy. Nhớ bề rộng mà `ResizeObserver` xử lý lần cuối, sự kiện cuộn tới với bề rộng khác thì bỏ qua; hoặc nghe thêm `resize` như `tro-chuyen`. Phải thử bằng cách kéo qua nhiều khổ liền nhau: đổi khổ một lần rồi dừng thì không thấy.

- **`ch` đo sai với chữ Việt.** Với Be Vietnam Pro, 68ch chứa khoảng 93 ký tự. Độ dài dòng dùng `em`. Probe đo độ dài dòng theo bề rộng trung bình của chính chữ trong đoạn.
- **`rem` trong `@media` không theo `data-dk-xa`** (27/12/2026): `@media` đo `rem` theo cỡ chữ của trình duyệt, còn `data-dk-xa` phóng cỡ chữ gốc thêm 1,5 lần ở 1920. Người dùng phóng chữ 200% trên TV thì `min-width: 60rem` vẫn khớp mà bố cục chỉ còn 34rem: lưới `minmax(0, 1fr) 23rem` ép cột đầu của `gio-hang` còn 0 px. Hai cột có cột cứng thì dùng `flex-wrap` với `flex-basis` bằng `rem`; chỉ `text-zoom` của hồ sơ TV thấy lỗi này.
- **Phần tử bị giấu kiểu sr-only vẫn nhận Tab.** `bang-du-lieu` từng giấu `thead` như vậy ở khổ hẹp, làm mất cả nút sắp xếp. Đã chuyển sang `display:none` và thêm ô chọn "Sắp xếp". Vì thế cổng giờ kiểm focus ở cả khổ 390.
- **Đợt 4 (22/12/2026):**
  - `body` thấp hơn màn thì `background-image` của trang lặp lại thành vệt cắt: `_base.css` đặt `min-height: 100dvh`.
  - `corner-shape: squircle` với bán kính 999px ra hình méo: nút viên thuốc dùng `--corner-btn: round`.
  - `inset` của phần tử giả tính từ mép trong của viền: nới vùng bấm thì cộng `--bw-ctl` (Vui viền 2px, thiếu nó còn 42px).

## shadcn/ui

- **`shadcn add`** lần nào cũng ghi `import { cn } from "cn"` và cài gói npm lạ `cn` (đã lặp 3 lần). Sau mỗi lần add: grep `from "cn"`, sửa về `@/lib/utils`, rồi `npm uninstall cn`.
