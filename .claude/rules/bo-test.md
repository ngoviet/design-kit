---
paths:
  - "test/**"
  - "vitest.config.ts"
---

# Test đỏ, test chập chờn

Máy bận làm test đỏ giả, hết cổng tạm, so thời gian hai lượt đo: `docs/bay/chay-cong-va-do.md`.

- **Test "không phát hiện nào" phải thấy đỏ một lần rồi mới tin** (27/12/2026): `checkMany` gọi với một trang từng luôn trả danh sách rỗng, vì đầu ra một trang không có cột tên trang. Chạy test trên mã chưa sửa trước; xanh ngay thì nghi ngờ test.
- **Đổi câu chữ của một ghi chú thì sửa cả test phủ định** (27/12/2026): `not.toContain("motion: not measured")` xanh mãi sau khi câu đó đổi, mà không canh gì nữa. Dùng mẫu khớp cả cách viết mới.
- **Mọi bài xanh mà mã thoát vẫn là 1** (31/12/2026): xem mục "Unhandled Errors" ở đầu nhật ký. `crash` trong `test/check-crash.test.ts` bị gọi lần hai khi trình duyệt đã chết, lời từ chối không ai bắt; chỉ xảy ra lúc máy bận.
- **`test/browser.test.ts` đỏ với `left` khác rỗng khi dự án khác trên máy cũng đang chạy Playwright** (31/12/2026): bài đếm hồ sơ trình duyệt trong thư mục tạm chung. Chạy lại với `TEMP`, `TMP` trỏ vào một thư mục riêng; vẫn đỏ thì mới là lỗi thật.
- **Test dựa vào hẹn giờ thì chạy vài lượt bên cạnh một cổng 16 việc** (`--jobs 16`) rồi mới tin (27/12/2026): máy rảnh xanh chín lượt liền, máy bận đỏ ngay, và cả hai lần đỏ đều là lỗi thật trong mã cổng.
- **Cảnh ở đời thật chỉ kéo dài một phần mười giây thì trong test phải kéo dài nó ra** (28/12/2026): "trình duyệt đang tắt dở" lúc rơi trúng lúc không, nên gỡ bản sửa ra test vẫn xanh. `quit` trong `test/check-crash.test.ts` giữ cảnh đó một giây.
- **Máy chủ giả mà đếm lượt hỏi thì lọc theo đường dẫn** (02/01/2027): Edge tự hỏi `/favicon.ico`, lúc trước lúc sau lần nạp lại, và khi tới sau thì giành mất câu trả lời dành cho trang. Máy rảnh xanh, máy bận đỏ hai trong ba lượt.
- **Phép đo theo thời gian (`cls`, `lcp`) để ngoài khi so hai lượt** (28/12/2026): trên CI đang bận, HTML về từng đợt và trang xô lúc tải.
- **Đợt 4 (22/12/2026):**
  - Test chỉ đỏ trên CI, ba kiểu đã gặp: `<dialog>` phát `close` theo khung hình nên đồng hồ giả chạy xong trước; `pressSequentially` không đợi ô hiện ra như `fill`; transition 0,01 ms của máy giảm chuyển động làm giá trị mới có ở khung sau. Kiểu thứ tư là lỗi thật mà máy nhanh che đi (Enter lấy mục của danh sách cũ trong `tim-chon`; biểu đồ `thanh-ben` bỏ giờ mới nhất khi cửa sổ còn đang kéo, 27/12/2026): tìm nguyên nhân rồi mới thêm chờ.
  - Kiểu thứ năm (28/12/2026): CI không có Edge, nên `launchBrowser` đi đường lùi, và lần hỏi đầu của mỗi kênh không có trên máy để lại một thư mục hồ sơ rỗng (Playwright tạo hồ sơ rồi mới tìm trình duyệt). Dựng lại đường lùi trên Windows: chạy vitest với `PROGRAMFILES`, `PROGRAMFILES(X86)`, `LOCALAPPDATA` và `HOMEDRIVE` trỏ vào chỗ không có.
  - Test chập chờn mà lời báo là lỗi script của trang (`errs` khác rỗng) thì coi là lỗi thật cho tới khi loại được: `@view-transition { navigation: auto }` trong `_base.css` của 0.6.0 chỉ ném lỗi khi quay lại trang đã gọi `history.replaceState` và không được đệm. Đổi từng điều kiện một (bấm, `no-store`, có mã nghe) mới ra.
  - CLS lúc báo lúc không trên CI là HTML về từng đợt. Dựng lại bằng máy chủ gửi 60% rồi chờ 300 ms (`test/khoi-tai-cham.test.ts`).
