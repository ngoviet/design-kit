---
paths:
  - "tokens/**"
  - "design/**"
  - "data/themes.json"
  - "data/font-du-phong.json"
  - "scripts/*.mjs"
  - "scripts/*.html"
  - "src/commands/mau.ts"
  - "test/{huong,themes,mau,font-du-phong,tokens-4k}.test.ts"
---

# Token, bộ màu, font

## Cấu trúc

- `tokens/`
  - `fonts.css` (Google Fonts) hoặc `fonts-local.css` + `fonts/` (tự host, sinh bằng `npm run fonts`): nạp font, **luôn nạp đầu tiên**. Khối mẫu và fixture dùng bản tự host.
  - Cuối cả hai tệp là khối font dự phòng chỉnh cỡ (họ `"<font> Fallback"`: Arial/Liberation/Arimo, Times New Roman/Liberation Serif/Tinos, Consolas với `size-adjust`, `ascent/descent/line-gap-override`), token đặt ngay sau font web. Số đo ở `data/font-du-phong.json`, đo bằng `node scripts/do-font-du-phong.mjs` (`--ghi` cập nhật tệp; trang đo `scripts/do-font-du-phong.html` chạy được bằng Chrome Linux `--dump-dom`), ghi khối bằng `node scripts/sinh-font-du-phong.mjs` (`--kiem` chỉ kiểm). `tai-font.mjs` giữ nguyên khối. Đổi font hay độ đậm thì đo lại: test so bộ độ đậm của mặt dự phòng với `fonts-local.css`.
  - `core.css`: khoảng cách, thang chữ, chuyển động, cỡ chữ gốc trên màn lớn hơn 2560×1440 và thu gọn ở màn thấp (mọi độ dài tính bằng rem); khối "Chất liệu" ở `:root, [data-dk]` đặt mặc định cho token theo vai trò (`--card-*`, `--pop-*`, `--bar-*`, `--btn-*`, `--r-btn`, `--bw`, `--row-pad`, `--ease-spring`). Khối chỉ gọi token vai trò, không biết tên hướng.
  - `dem`, `giay`, `dam`, `kinh`, `net`, `vui` `.css`: màu, font, hình khối của một hướng, có sáng, tối, rồi hai khối sinh ở cuối (`node scripts/sinh-tuong-phan.mjs`, đừng sửa tay): màu cho trình duyệt cũ (`@supports not (color: oklch(0 0 0))`, mã ở `scripts/mau-cu-lib.mjs`) và tương phản cao. Hai khối tối phải giống hệt nhau (`test/huong.test.ts`). Thêm hướng: tệp token, mục trong `HUONG` của `scripts/tao-design-md.mjs`, dòng `<link>` trong khối và `index.css`, bảng trong skill, README; danh sách hướng trong mã đọc từ thư mục.
- `design/<huong>/DESIGN.md`: **sinh** bằng `node scripts/tao-design-md.mjs`, không sửa tay.

## Lệnh

- Đổi màu: sửa `tokens/<huong>.css`, rồi chạy `node scripts/sinh-tuong-phan.mjs`, `node scripts/kiem-cap-mau.mjs` (63 cặp mỗi hướng: 21 cặp × sáng, tối, tối theo máy; mọi cặp phải đạt) và `node scripts/tao-design-md.mjs`. Lint bằng `npm run lint:design`. Sửa `tokens/core.css` (bán kính, khoảng cách, cỡ chữ) cũng phải chạy lại `tao-design-md.mjs`: CI sinh lại sáu DESIGN.md rồi so băm, lệch là đỏ (PR #19).
- Bộ màu cho người dùng chọn: sửa `data/themes.json`, chạy `node scripts/sinh-themes.mjs` (ghi `tokens/themes.css`; `--kiem` chỉ kiểm). Thêm bộ thì thêm thẻ trong `blocks/html/chon-mau.html` và thông báo bản quyền trong `tokens/NOTICE-themes.txt`; `test/themes.test.ts` so cả ba. Kiểm mọi bộ: `design-kit check blocks/html/chon-mau.html --query "chu-de=neon,chu-de=flexoki,…" --strict`.
- Đổi màu nhấn theo thương hiệu: `design-kit doi-mau --huong dem --nhan 45 --trung-tinh 60 --ra <tệp>`. Lệnh giữ cấu trúc, chỉ đổi sắc rồi dò lại độ sáng để 63 cặp vẫn đạt. Muốn kiểm riêng một tệp: `design-kit kiem-mau <tệp> --huong <hướng>`. Các script trong `scripts/` vẫn chạy tay được.

## Bẫy

- **`@import url(...)` nằm trong tệp token** bị bundler đẩy xuống giữa tệp và bỏ đi, nên mất font. Vì vậy mới tách ra `fonts.css`.
- **Font dự phòng thiếu chữ Việt**: Georgia không có ắ, ế, ữ, nên trình duyệt mượn từng chữ của Times New Roman ("Ngắ n"). Hướng Giấy đã đổi sang `"Times New Roman", "Noto Serif"`. Kiểm bằng CDP `CSS.getPlatformFontsForNode`: hàm này tính cả chữ của thẻ con (`<code>` ra Consolas), nên probe tách chữ có dấu vào thẻ `dk-vi` riêng rồi mới so.
- **`palette-axi analyze`** gộp sáng với tối trong cùng tệp và coi nền nhạt của màu trạng thái là trung tính, nên báo nhầm tint/band. Tiêu chí quyết định là `kiem-cap-mau.mjs`.
- **`npx @google/design.md lint`** không làm gì mà vẫn thoát 0. Phải dùng `npx -p @google/design.md designmd lint`.
- **Đợt 4 (22/12/2026):**
  - Font mới phải có cả ₫ lẫn dấu chồng, và không nằm trong danh sách `overused-font` của Impeccable (roboto, open sans, lato, montserrat, fraunces, instrument, geist, mona sans, plus jakarta sans, space grotesk, recoleta).
  - Khối tương phản cao dùng lại đúng bộ chọn của khối thường: script đọc token phải bỏ các khối sinh trước (`boKhoiSinh`), không thì màu của chúng đè lên khi đọc.
  - Khối màu cho trình duyệt cũ phải đứng **ngay sau** luật màu cuối cùng và trước khối tương phản cao: cùng độ ưu tiên thì luật sau thắng, đặt sau khối tương phản là mất tương phản cao trên máy cũ.
  - Token mà hướng ghi đè (`--r-*`, `--lh-body`, `--font-ui`, lò xo) phải khai mặc định ở `:root, [data-dk]`, không chỉ `:root`: vùng con mang hướng khác thừa hưởng giá trị đã giải của trang bọc ngoài. `test/huong.test.ts` so 36 cặp hướng lồng nhau.
