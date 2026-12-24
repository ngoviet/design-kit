---
paths:
  - "src/image/**"
  - "src/commands/check-image.ts"
  - "test/image.test.ts"
  - "test/check-image.test.ts"
  - "test/check-image-cap.test.ts"
  - "test/fixtures/hinh/**"
---

# `check-image`: chấm logo, icon, minh hoạ

Bản đồ `src/image/`: `docs/cau-truc.md`.

- Logo, icon, ký hiệu, minh hoạ: `design-kit check-image <tệp|thư mục>... [--kind logo|icon|illustration] [--display px] --strict`. Tờ soát ở `.design-kit/shots/images/`. Đổi ngưỡng thì chạy lại trên bộ Lucide (`blocks/react/node_modules/lucide-react`, xuất SVG ra scratchpad): Lucide phải giữ trung bình 100, độ đồng bộ ≥ 95.

- **check-image (18/11/2026):**
  - SVG thiếu viewBox trong `<img>` của Chrome vẫn co đúng; chỉ bị cắt khi nhúng thẳng `<svg>` rồi đặt cỡ bằng CSS. Đã thử, đừng viết ngược lại.
  - Đo chi tiết mất theo diện tích bỏ sót nét mảnh dài (hai vòng nét 0,6 biến mất hẳn mà chỉ là 7%): đo theo đường viền. Đo theo viền thì mép hình tròn bị "bào" một lớp do rời rạc hoá (Lucide báo 17%): bỏ mảnh mỏng hơn 2 điểm tham chiếu. Mũi nhọn (cánh sao) chỉ bị tròn đi: bỏ mảnh có diện tích / (cạnh nối)² < 2.
  - Vẽ tham chiếu theo cạnh dài 512 làm nét mảnh của logo dài 3:1 còn dưới 1 điểm và lọt khỏi mặt nạ: vẽ theo cạnh ngắn 512 (cạnh dài tối đa 2048).
  - Nhận chuyển sắc bằng "điểm cách 8 khác điểm kề": cả vòng điểm cách mép đúng 8 bị tính nhầm (so với điểm khử răng cưa), đục lỗ vùng màu và làm logo tốt tụt 95 → 70. Chỉ so điểm "trong vùng" và đòi điểm cách 4 nằm giữa.
  - Nhiễu JPEG đục lỗ vùng màu thành "khe hẹp" giả: gán điểm chưa thuộc màu nào về vùng gần nhất, và chỉ đo vùng màu bên trong khi các màu thật sự chạm nhau.
  - Icon dạng ô gạch (Home Assistant brands, icon ứng dụng): đọc cả ô là hình thì báo "chạm mép" và bản một màu thành ô đen. Chế độ `tile` khớp mặt phẳng màu trên dải vòng trong.
  - Dải đỏ → vàng trong sRGB có quãng gần như phẳng theo cảm nhận (kênh lục nhỏ), nên test chuyển sắc dùng dải xám.
  - Tên tờ soát giữ đuôi tệp (`icon.svg` và `icon.png` cùng thư mục từng ghi đè nhau); bộ icon tính theo thư mục.
