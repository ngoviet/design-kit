---
paths:
  - "src/*.ts"
  - "src/commands/check.ts"
  - "test/check*.test.ts"
  - "test/gate.ts"
  - "test/settle.test.ts"
  - "test/hoi-quy-probe.test.ts"
  - "test/probes-pairs.test.ts"
  - "test/fixtures/*.html"
  - "test/fixtures/*.steps.json"
---

# Cổng `design-kit check`: bẫy của phép đo

Việc từng tệp trong `src/`, thứ tự chạy các phép đo và chỗ phải sửa khi thêm phép đo: `docs/cau-truc.md`. Phép đo theo thiết bị (bàn phím ảo, vùng an toàn, máy gập, TV, rê chuột, mật độ ảnh): `.claude/rules/phep-do-thiet-bi.md`. Trình duyệt, engine Impeccable, `standalone`: `.claude/rules/cong-trinh-duyet.md`. Font thiếu chữ Việt: `.claude/rules/token-mau-font.md`.

## Nạp trang, đổi khổ, chờ

- **Đổi khổ tại chỗ (P7, 19/11/2026):**
  - Hiệu ứng vô hạn (khung xương `animate-pulse`, vòng xoay) làm dấu vân lệch giữa hai thời điểm đo: dấu vân bỏ qua phần tử đang chạy hiệu ứng và con của nó.
  - Trạng thái sau thao tác không được đổi khổ: con trỏ chuột còn ở toạ độ của khổ cũ nên `:hover` rơi vào phần tử khác (thong-bao `#loi`, thanh-ben `#ngan-keo`). Trạng thái dùng mỗi khổ một lần nạp, chỉ đổi chế độ màu tại chỗ.
  - Trang đọc `prefers-color-scheme` một lần lúc nạp mà không nghe `change` thì không đổi màu khi `emulateMedia`: `installSchemeWatch` phát hiện, mỗi chế độ màu nạp riêng (fixture `doc-mau.html`). Trang đọc khổ màn một lần: tự kiểm bắt, đo lại kiểu cũ (`doc-kho.html`).
  - Ghi chú về một trang cụ thể phải kèm tên trang, vì ghi chú của nhiều trang bị gộp và khử trùng lặp.
- **Trang trắng từng qua cổng** (10/11/2026, kiểm lan-topo-card ngoài HA): card đợi 3 s rồi mới tải Lit từ CDN, cổng đo lúc mạng rảnh nên gặp màn trống, mọi phép đo "đạt", 0 phát hiện. Đã thêm `render` (cứng, đợi nội dung tối đa 5 s) và `errors` (cứng). Fixture: `test/fixtures/trong.html`, `cham.html`.
- **Bỏ chờ cố định làm lộ hai chỗ dựa vào thời gian**: hiệu ứng vào trang 1,1 s bị đo giữa chừng (nay chờ hiệu ứng có hồi kết tới 1,5 s trước khi đo chữ), và CDP hỏi font của nút vừa chèn trước khi trình duyệt dàn trang (nay ép dàn trang). Đổi cách chờ thì chạy toàn bộ test vài lượt.

## Đo chữ

- **Chữ SVG co theo viewBox.** Probe tính cỡ chữ đã hiển thị.
- **Chữ HTML co bằng `transform: scale()`, `scale` hay `zoom`** vẫn có font-size tính toán như cũ (sơ đồ lan-topo-card co 0,55 làm nhãn 12px hiện còn 6,6px mà vẫn đạt, 10/11/2026). Probe nhân dồn ma trận của mọi tổ tiên theo cây phẳng (`assignedSlot`, shadow host) và bỏ qua hộp inline. Không đo bằng `rect / offsetHeight`, vì offsetHeight bị làm tròn và phép xoay làm phình hộp bao, nên sẽ báo nhầm. Trước khi đo phải `settleAnimations`, nếu không thì hiệu ứng mở `scale(.5) → 1` bị báo thành chữ nhỏ. Fixture: `test/fixtures/co-gian.html`.
- **Chữ bị cắt cũng từng qua cổng** (10/11/2026, lan-topo-card "… 5 phía s…" ở 1280). Đã thêm `text-clip` (mềm). Ba bẫy khi đo:
  - `scrollHeight` chỉ tính hộp dòng, không tính mực chữ. `line-height: 1` cộng `overflow: hidden` cắt mất dấu ("Ổn định" thành "Ön đinh") mà cuộn không tràn. Probe đo mực bằng canvas `actualBoundingBox` so với `fontBoundingBox`, nên chữ không dấu, không chân như "CRS310 ON" trong cùng kiểu hộp không bị báo.
  - Dấu chồng của Be Vietnam Pro ("Ổ", "Ẩ") cao hơn ascent của font 0,25em (đo ở 16px: mực 20px, ascent 16px), nên `line-height: 1,5` vẫn gọt móc dấu hỏi. Cách sửa đã kiểm trên ảnh: `padding-block: 0.25em`, hoặc chỉ cắt trục ngang (`overflow-x: clip; overflow-y: visible`, dấu "…" vẫn hiện).
  - Phần tử absolute/fixed thoát các hộp cắt nằm giữa nó và khối chứa của nó (tooltip, menu thả xuống). Đi ngược lên mà không bỏ qua các tầng đó thì báo nhầm.
  - Chữ nằm hẳn ngoài hộp là giấu có chủ ý (ngăn kéo đóng, `text-indent` âm). Chỉ báo chữ còn hiện một phần. Fixture: `test/fixtures/cat-chu.html`.
- **`measureText().actualBoundingBox` là số nguyên theo cách máy vẽ chữ** (13/12/2026): "Ổ" Be Vietnam Pro 400 16px có viền glyph cao 18,75px (đo ở cỡ ×64), Edge trên Windows trả 20 (nắn dọc), Chromium Linux không nắn trả 19, headless shell 21. Dấu vượt hộp dòng dưới khoảng 1px thì báo hay không tuỳ máy (Edge gọt hai hàng điểm ảnh, Linux một hàng mờ); fixture `#vua-khit` vì thế dùng 24px. Đừng phóng cỡ chữ để đo mực chính xác hơn: font có trục `opsz` (Bricolage, Literata) đổi hình theo cỡ, Bricolage 800 rộng hơn 2,3% ở cỡ thật so với cỡ ×4 trở lên.
- **Khổ 320 từng chỉ đo tràn ngang** (đến 15/11/2026): khối hero hiện "Camer", "23/2" ở 320–360px mà cổng vẫn đạt. Nguyên nhân: `<figure>` giữ lề mặc định 40px mỗi bên. Nay mọi khổ đo đủ, có phép đo `text-covered` (hit-test 9 điểm mỗi dòng chữ bằng `elementFromPoint` của chính cây chứa chữ). Cuộn trang để hit-test thì phải đổi hộp dòng sang toạ độ tài liệu **trước** khi cuộn: bản thử đầu dùng toạ độ cũ và báo 20 lỗi giả trên một trang.

## Focus, viewport, chế độ ép buộc, ảnh chụp

- **Phép đo focus từng báo nhầm** ở công tắc tuỳ biến (input trong suốt) và ở mẹo đang chạy hiệu ứng mở (opacity 0 đúng lúc đo). Đã sửa: probe nhìn vào phần tử thay thế (span bên cạnh hoặc nhãn), và đợi hiệu ứng xong. Có test chặn báo nhầm trong `test/fixtures/buoc.html`.
- **Thiếu meta viewport vẫn qua cổng** vì Playwright chỉ đọc thẻ này khi context bật `isMobile`. Phép đo `viewport` mở trang thêm một lần như điện thoại.
- **Vòng focus chỉ bằng box-shadow mất ở Windows High Contrast**, và shadcn (`outline-none` + `ring-[3px]`) dính đúng lỗi này. Đừng phán bằng CSS ở chế độ thường: Tailwind v4 `outline-hidden` chỉ thêm viền trong `@media (forced-colors: active)`. Phép đo bật `forcedColors: active` ngay khi phần tử đang focus rồi đọc lại (focus và `:focus-visible` giữ nguyên).
- **Phép đo mới (24/11/2026):**
  - `outline: auto` (vòng mặc định) có computed width 1px mà vẽ dày hơn; chỉ tính là vòng khi chính phần tử là thứ người dùng thấy.
  - Ảnh `fullPage` của trang cao hơn màn làm mất `any-pointer: coarse` và màu ép buộc: kéo khung nhìn cao bằng trang rồi chụp thường.
- **Ảnh cả trang quá lớn làm sập trình duyệt** (25/12/2026):
  - Rộng × cao × 4 byte vượt 2 GiB thì Skia dừng cả tiến trình Edge (23000×23000 chụp được, 23200×23200 sập), mọi phép đo của lượt mất theo. Bắt lỗi không cứu được, phải không xin ảnh lớn như vậy: chụp cả trang luôn qua `shootPage` (`src/shot.ts`), đừng gọi thẳng `page.screenshot({ fullPage: true })`.
  - Chỉ rộng hay chỉ cao thì không sập (47749×8000 vẫn đạt), nên fixture `rong-cao-sai.html` phải có cả hai. Quá 16.384 px thì ảnh lặp lại, ở cả hai chiều.
  - Ảnh không phải phép đo: hỏng thì ghi chú và giữ kết quả (`savedShot`). Test cần một lỗi bất ngờ giữa lượt thì cho trang ghi đè `getComputedStyle`, đừng làm hỏng ảnh.
- **Đợt 4 (22/12/2026):**
  - Phép đo có hai thời điểm (nhớ ở chế độ thường, so ở chế độ ép buộc) phải hỏi lại trạng thái ở lần so: mục lục đổi `aria-current` theo vị trí cuộn làm `forced-colors` báo oan.
