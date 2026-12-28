---
paths:
  - "src/mod/**"
  - "src/commands/check-mod.ts"
  - "test/mod.test.ts"
  - "test/check-mod.test.ts"
  - "test/fixtures/mods/**"
  - "scripts/claude-themes.mjs"
  - "data/claude-themes.json"
---

# `check-mod`: cổng cho mod Claude Code

Bản đồ `src/mod/`: `docs/cau-truc.md`.

- Mod Claude Code: `design-kit check-mod <thư mục mod> --strict` (cần `claude`, hoặc `CLAUDE_BIN`). `DK_MOD_DUMP=<tệp.json>` ghi mọi cây vẽ ra tệp để soi.

- **check-mod (18/11/2026):**
  - `$` của bộ test engine bị đóng băng: Proxy bọc thẳng `$` ném "non-configurable and non-writable property". Bọc `{}` rồi chuyển tiếp từng thuộc tính.
  - Bảng phần tử terminal cũng có `Svg`, vẽ thành hộp rỗng (mất hình lẫn `alt`), nên `'Svg' in ui` đúng cả trên terminal và ký hiệu dự phòng không bao giờ hiện (session-band dính lỗi này). Phép kiểm `svg-terminal` so cây desktop với cây terminal.
  - `document.getAnimations()` của Chromium không trả hoạt ảnh trong shadow root: gọi `getAnimations()` của từng shadow root (`probeMotionDeep`).
  - Mỗi cây desktop một trang thì agents-panel mất 6,5 phút (768 trang, mỗi trang một lần axe). Gộp theo lô component × bề rộng × chế độ màu: 33 giây.
  - Ink: một hộp `flexShrink: 0` đứng một mình thì chữ xuống dòng chứ không tràn; tràn khi nhiều phần cố định cộng lại quá số cột.
  - Giữ ink 6.x: chưa thử bản 7, 8 (cần Node 22, `engines` của kit đã đủ). chalk đọc `FORCE_COLOR` lúc import: đặt trước khi import động ink, không thì không có mã màu.
  - Icon SVG (≤ 32px): app vẽ Svg không tương tác thành ảnh; trang đo cũng vẽ thành `<img>`, nên chữ "$" trong đồng xu không bị tính là chữ nhỏ.
  - colorjs.io APCA: màu gọi hàm là nền (`bg.contrast(fg, "APCA")`).
