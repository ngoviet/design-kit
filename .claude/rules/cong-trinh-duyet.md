---
paths:
  - "src/browser.ts"
  - "src/impeccable.ts"
  - "src/standalone.ts"
  - "src/commands/setup.ts"
  - "src/commands/inline.ts"
  - "test/browser.test.ts"
  - "test/check-impeccable.test.ts"
  - "test/check-blank.test.ts"
  - "test/inline.test.ts"
  - ".github/workflows/ci.yml"
---

# Trình duyệt, engine Impeccable, trang mở độc lập

## Trình duyệt

- **Playwright Python** có Chromium lệch phiên bản. CLI dùng `channel: msedge`, không tải trình duyệt riêng.
- **Headless shell của Playwright (CI) làm tròn bề rộng chữ** (hinting full, 13/12/2026): cùng mặt font dự phòng, tỉ lệ so font web lệch tới 4,3%, còn Chrome thật, `channel: "chromium"` (headless mới) hay `--font-render-hinting=none` chỉ 0,6% (đo trên image CI). Trên 18 trang khối × 3 hướng × 4 khổ so với Edge: mặc định 30/4.680 phần tử chữ đổi số dòng, 17/216 lượt vẽ đổi chiều cao trang; có cờ thì 1 và 0. Vì vậy đường lùi của `launchBrowser` mở với `FALLBACK_LAUNCH` (`--font-render-hinting=none`), `test/browser.test.ts` giữ điều đó. `slight` giống `none`, `medium` gần như mặc định; headless mới chậm hơn khoảng 35% nên không dùng. Image CI cũng không có Consolas (mặt có mọi `local()` đều thiếu làm `document.fonts.load` từ chối với NetworkError) và `monospace` ở đó là WenQuanYi Zen Hei Mono (0,5em, thiếu chữ Việt).

## Engine Impeccable

- **Engine Impeccable tới 0.1.34 bỏ sót lỗi trong shadow DOM** (bản ghim hiện là 0.1.55, thấy được). Đã tái hiện bằng `test/fixtures/loi.html`, và tái hiện lại với skill 4.8.1. Probe và axe thì bắt được. Bản nháp báo lỗi ở `docs/bao-loi-impeccable-shadow-dom.md`, chỉ gửi khi chủ duyệt.
- **Impeccable chưa từng chạy trên CI** (tới 14/12/2026): engine (Rust, kiểu Puppeteer) tự mở trình duyệt, chỉ tìm `IMPECCABLE_BROWSER`, `PUPPETEER_EXECUTABLE_PATH`, `CHROME_PATH` rồi Chrome/Chromium/Edge/Brave ở chỗ cài chuẩn, nên trong image Playwright nó báo "No Chrome… installation found" ở mọi trang mà bảng vẫn ghi `impeccable,hard,ok`. Nay cổng đưa engine Chromium **đầy đủ** của Playwright (`chromium.executablePath()`), không phải headless shell: engine mở nó với `--headless=new` và tự thêm `--no-sandbox` khi chạy root, đo trên image CI khớp Edge tới 0,04% (392 đoạn chữ Việt), còn shell lệch tới 5,7% mà engine không nhận cờ thêm. Engine lỗi ở mọi khổ thì bảng ghi `not measured`, lỗi ở vài khổ thì `some sizes not measured` (lượt ghi `unmeasured` theo trang và render, nên phát hiện cũ ở chỗ chưa đo không bị gọi fixed); bước gate của CI trượt khi dòng `impeccable` có "not measured" hay "skipped". Trên CI giờ ra đúng 5 straggler mềm như Edge. Kiểm cờ engine truyền: đặt `IMPECCABLE_BROWSER` là script bọc ghi `"$@"` rồi `exec` trình duyệt.
- **Không gộp engine Impeccable vào git.** Mỗi bản ~20 MB, và mỗi lần nâng cấp lại đẩy thêm 20 MB vào lịch sử. Ghim phiên bản và sha256 trong `src/impeccable.ts`, tải khi cần. Khi nâng: chép dòng mới từ `engine-checksums.txt` của Impeccable.

## Trang mở trong app Claude (`standalone`, `inline`)

- **Trang mất CSS khi mở trong trình duyệt của app Claude** (10/11/2026, trang báo cáo hướng Giấy): pane đổi `file:///…/trang.html` thành `data:text/html;charset=utf-8,…` (percent-encoding, đọc từ `location.href`), nên mọi `<link>` tương đối không nạp, trang toàn chữ Times, `--accent` rỗng, còn cổng chạy qua http vẫn đạt. Đã thêm `standalone` (mềm) và lệnh `inline`. Pane chỉ mở tệp tối đa 512 KiB, tính theo byte tệp (đo 11/11/2026: 524 288 byte mở được, 524 289 byte báo "couldn't open"; tệp 300 KB nhiều chữ Việt, URL 753 nghìn ký tự, vẫn mở). Muốn thử bằng `mcp__Claude_Browser__*` thì đặt tệp **trong** thư mục dự án của phiên (vd `.design-kit/`): tệp ngoài thư mục đó mở thành "static snapshot", công cụ báo "page tools can't act on it".
