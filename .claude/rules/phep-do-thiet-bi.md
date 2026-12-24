---
paths:
  - "src/{vkeyboard,safearea,fold,hover,tv,density,onload,touch,textresize,sizes}.ts"
  - "test/check-{devices,edges,hover,images,smooth,sticky,text-size,touch,tv}.test.ts"
---

# Phép đo theo thiết bị và theo cách người dùng đặt máy

## Từng tệp

- `vkeyboard.ts` (13/12/2026): `virtual-keyboard`, chỉ trang có `interactive-widget=resizes-content` (mặc định bàn phím chỉ phủ lên trang, không thu khung; Chrome 108+, Firefox Android 133, Safari 27.3 nhận giá trị này): hạ khung còn 420 px rồi cầm ngang còn 150 px, focus từng ô gõ chữ, chỉ báo thanh `fixed`/`sticky` che hay ô ngoài khung. Chạy cuối `narrowTail` (hoặc `wideTail` khi khổ rộng nhất là điện thoại) vì đổi khung và cuộn trang.
- `safearea.ts` (13/12/2026): `safe-inset`, trong `checkViewport` (lần nạp kiểu điện thoại) khi trang có `viewport-fit=cover`: CDP `Emulation.setSafeAreaInsetsOverride` cầm dọc rồi cầm ngang, đo bằng `probeEdges` của `tv.ts`. Khi phép đo chạy (`PageOpts.safeMeasured`), `probeCss` bỏ luật đoán safe-area.
- `fold.ts` (13/12/2026): `fold`, chỉ `--profile devices` (`PROFILES.devices.fold`), mỗi trang không trạng thái hai ngữ cảnh mới 750×832 nếp dọc và 832×750 nếp ngang. Giả lập bằng `Emulation.setDeviceMetricsOverride` kèm `displayFeature` + `devicePosture` (lỗi thời mà còn chạy); `setDevicePostureOverride` mất khi tải lại, `setDisplayFeaturesOverride` không ăn sau khi Playwright đặt khung nhìn. Chụp ảnh khi đang giả lập phải gọi CDP `Page.captureScreenshot`: `page.screenshot` đặt lại khung nhìn và xoá nếp. Chữ sr-only (hộp 1 px) có hộp dòng rộng như chưa cắt: bỏ qua theo cỡ hộp cha.
- `hover.ts` (13/12/2026, đổi 22/12/2026): `hover-only`, một lần nạp 1280×800 mỗi trang trong trình duyệt thường: liệt kê điều khiển ẩn khi trang tưởng là máy chạm, rồi chuyển sang chuột và rê lên tổ tiên gần nhất đang hiện (Tailwind v4 chỉ có luật rê trong `@media (hover: hover)`). Chờ hiệu ứng bằng `getAnimations().finish()`, không chờ cố định.
- `tv.ts` (13/12/2026): `--profile tv` (960×540, 1280×720, 1920×1080), `tv-text`, `tv-safe`, `tv-nav`. Mở trình duyệt thứ hai với `TV_ARGS` (`--blink-settings` không con trỏ, không hover, vì `setEmulatedMedia` nhận mà không đổi pointer/hover; `--enable-spatial-navigation`). Bẫy: `focus()` lên phần tử đang có focus không cuộn lại tới nó (bỏ focus trước); phím mũi tên chỉ cuộn khi ứng viên ngoài màn, và có thể dừng ở `label` có hành vi bấm, nên bấm tiếp tới khi không gì đổi. Token `data-dk-xa` ở cuối `tokens/core.css`.
- `density.ts` (13/12/2026): `image-density`, hai lần nạp riêng ở mật độ 2 (390×844) và 1,25 (1536×864), gọi trong `runJob` cạnh `checkTouch`. Kích thước tệp đọc lại bằng `new Image()` từ `currentSrc`: `naturalWidth` của ảnh có srcset đã chia cho mật độ khai báo. Trạng thái sau thao tác: `measureRender` gọi `probeImageDensity(dpr)` theo `PageOpts.densityState` (khổ điện thoại mật độ 2, khổ rộng nhất 1,25), chọn ứng viên srcset như trình duyệt; với ứng viên `w`, `naturalWidth` chính là `sizes` đã tính.

## Bẫy

- **Phép đo mới (24/11/2026):**
  - `page.evaluate` của Playwright chạy kèm userGesture: `navigator.userActivation.hasBeenActive` thành true ngay ở câu hỏi đầu tiên. Muốn biết người dùng đã chạm chưa thì tự nghe sự kiện `isTrusted` (`onload.ts`).
  - Trình duyệt headless chặn tự phát tiếng: đọc `paused` sau vài giây thì trang sai và trang đúng giống nhau. Đo ý định (bọc `play()`, `start()`).
  - Người dùng chọn chữ to: CDP `Page.setFontSizes` đúng hơn `html{font-size:200%}` (media query theo em đổi theo; `html{font-size:16px}` lộ ra). Phải chờ hiệu ứng: `transition: all` chạy cả font-size.
