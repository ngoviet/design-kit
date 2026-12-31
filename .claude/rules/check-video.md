---
paths:
  - "src/video/**"
  - "src/commands/check-video.ts"
  - "test/video*"
  - "test/check-video*"
---

# `check-video`: video, ảnh động, phụ đề

Bản đồ `src/video/`: `docs/cau-truc.md`. Ngưỡng, nguồn, nơi đăng: `docs/tieu-chi-tai-lieu-va-hinh.md`, mục 6 và 7. Lý do: `docs/quyet-dinh.md`, 31/12/2026.

## Không nới

- **Không giải mã được thì là "not measured", không phải tệp hỏng.** Báo `file` khi trình duyệt nhận kiểu nén đó rồi mà khung hình vẫn hỏng, hoặc khi vỏ tệp tự nói là cụt.
- **Không gửi video đi đâu, không gọi mạng.** Trang giải mã là `http://localhost:9` giả (WebCodecs đòi ngữ cảnh an toàn), mọi yêu cầu do kit trả lời.
- **Mẫu thử tự mã hoá trong trình duyệt** (`test/video-mau.ts`). Không đưa video của ai vào repo, kể cả ảnh lấy ra từ đó.

## Trình duyệt

- **HEVC chỉ giải mã trên card đồ hoạ**, và Edge bỏ đường đó khi có `--disable-gpu-compositing`: dùng `WITH_CARD` (`src/browser.ts`). `isConfigSupported` trả lời "được" cả khi sẽ hỏng: chỉ tin khung đầu tiên ra được.
- Chromium của Playwright (CI) không có HEVC. Test cần HEVC thì phải tự bỏ qua có lý do, đừng giả định máy nào cũng có Edge.
- **WebCodecs coi mọi VP9 là BT.709**, còn `<video>` đọc trong dòng nén: màu lệch tới 13/255. Đọc hệ màu từ `colr`, từ mục Colour của WebM, hay từ đầu khung khoá VP9, rồi đưa vào cấu hình.
- Mỗi lần `grab` gửi lại tham số mở: từng lấy nhầm cấu hình của video mở trước đó.
- Khung khoá của HEVC có thể có khung đứng trước nó về giờ hiện: `grab` lùi tới khung khoá **được hiện** không muộn hơn lúc cần.

## Đếm chớp

- Bốn phía phải giữ khi đổi `flash.ts`: chữ cuộn nhanh không phải chớp; bốn chớp trong một giây là lỗi, ba thì không; đèn nhỏ thì không, đèn to thì có; ô cờ đảo tại chỗ thì nhắc mềm và ghi chưa đo. Test có đủ bốn.
- Thêm một điều kiện bỏ qua thì thử với cảnh cắt nhanh, nhiễu hạt, và khung hình không đều giờ.

## Phụ đề

- `TextDecoder` tự bỏ dấu đầu tệp (BOM). Số thứ tự của .srt không bắt buộc, và giờ kiểu `,` hay `.` đều gặp ngoài đời.
