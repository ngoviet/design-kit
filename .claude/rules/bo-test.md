---
paths:
  - "test/**"
  - "vitest.config.ts"
---

# Test đỏ, test chập chờn

Máy bận làm test đỏ giả, hết cổng tạm, so thời gian hai lượt đo: `docs/bay/chay-cong-va-do.md`.

- **Đợt 4 (22/12/2026):**
  - Test chỉ đỏ trên CI, ba kiểu đã gặp: `<dialog>` phát `close` theo khung hình nên đồng hồ giả chạy xong trước; `pressSequentially` không đợi ô hiện ra như `fill`; transition 0,01 ms của máy giảm chuyển động làm giá trị mới có ở khung sau. Kiểu thứ tư là lỗi thật mà máy nhanh che đi (Enter lấy mục của danh sách cũ trong `tim-chon`): tìm nguyên nhân rồi mới thêm chờ.
  - Test chập chờn mà lời báo là lỗi script của trang (`errs` khác rỗng) thì coi là lỗi thật cho tới khi loại được: `@view-transition { navigation: auto }` trong `_base.css` của 0.6.0 chỉ ném lỗi khi quay lại trang đã gọi `history.replaceState` và không được đệm. Đổi từng điều kiện một (bấm, `no-store`, có mã nghe) mới ra.
  - CLS lúc báo lúc không trên CI là HTML về từng đợt. Dựng lại bằng máy chủ gửi 60% rồi chờ 300 ms (`test/khoi-tai-cham.test.ts`).
