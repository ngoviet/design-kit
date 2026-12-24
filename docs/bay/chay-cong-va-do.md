# Bẫy khi chạy cổng và khi đo

Đọc khi chạy cổng trên nhiều trang hay nhiều nhánh cùng lúc, khi kết quả chập chờn, khi so thời gian hoặc so phát hiện giữa hai bản, và khi kiểm một thành phần sống trong app khác (card HA, widget).

- Bộ đệm của cổng: `.design-kit/cache/`, bật mặc định, khoá gồm cả băm mã trong `dist/` (hay `src/` khi chạy test), nên sửa probe là hết hiệu lực. Đo thời gian hay so phát hiện giữa hai bản thì luôn thêm `--no-cache`. Miễn trừ: `.design-kit/waivers.json`.
- **Máy đo đạt chưa phải là đẹp.** Vòng 09/11 máy báo 0 lỗi, nhưng ảnh chụp vẫn lộ bảng "A → Z" mà không xếp, tiêu đề bị bóp, mẹo lệch chỗ. Luôn mở ảnh chụp các trạng thái vừa sửa.
- **Kiểm thành phần sống trong app chủ** (card HA, widget) cần trang chứa giả đủ thứ app chủ cấp: `ha-card` là khối (`display:block`, thiếu thì mất nền), `ha-icon` chiếm `--mdc-icon-size` (rỗng thì nút co lại, axe báo target-size nhầm), `lang`, bề rộng co theo khổ. Lỗi do trang chứa thì ghi riêng, không tính cho thành phần.
- **Phép đo mới (24/11/2026):**
  - `net::ERR_ADDRESS_IN_USE` ở một trạng thái là Windows hết cổng tạm, không phải lỗi trang: chạy lại (bản cũ cũng trượt chập chờn một lượt trên hai).
  - Đừng so thời gian của hai lượt đo cách xa nhau: máy bận làm cùng một bản từ 139 s thành 205 s. Chạy xen kẽ cũ, mới, cũ, mới.
- **Đợt 4 (22/12/2026):**
  - Hơn mười nhánh có trình duyệt chạy cùng lúc làm Windows tạo tiến trình chậm gấp 20 lần (`cmd /c exit` 0,35 s thay vì 0,02 s) trong khi CPU chỉ 25%: test đỏ giả, cổng một trang mất ba phút. Đo bằng chính phép này trước khi kết luận cổng treo; dùng CI Linux làm máy kiểm.
