# Bản đồ `src/`

Đọc khi cần biết tệp nào giữ việc gì, hay trước khi thêm một phép đo hoặc một lệnh. Cấu trúc của `tokens/`, `blocks/`, `hooks/` nằm trong rule của từng thư mục: `.claude/rules/token-mau-font.md`, `khoi-mau.md`, `plugin-hook.md`.

- `src/`: CLI. Các tệp chính:
  - `commands/check.ts`: cổng. `checkPage` chọn cách đo một trang: `checkReuse` (nạp một lần, đổi khổ tại chỗ, tự kiểm), lệch thì `checkFresh` (nạp mới từng khổ) và `sweepAlone` (lượt quét trên trang riêng).
  - `commands/home.ts`: màn không đối số, in danh sách nhắc `workflow` (dẫn đường như game).
  - `probe.ts`: đo trong trang, đi xuyên shadow DOM. Có cả phép đo `guide` và focus lạc.
  - `checks.ts`: danh sách phép đo và lời nói về phép đo chưa cho kết quả (`Gap`). Thêm phép đo thì thêm ở đây, trong hai README (có test đếm), `docs/tieu-chi.md`, skill.
  - `load.ts`: đường duy nhất để nạp trang (`withPage` cho lượt phụ): đợi nội dung muộn, ghi sổ phụ thuộc cho bộ đệm, canh trang tự chuyển hay tự nạp lại (chỉ trang đó trượt).
  - `silent.ts` (27/12/2026): `untilSilent` bỏ trang không trả lời suốt một phút (script chạy mãi): đóng các trang của nó, tắt engine của nó; `check.ts` đo lại nó một mình rồi mới cho trượt. Trang mở qua `w.over(...)` thì được canh, đợi việc ngoài trang thì bọc `w.aside(...)`; `w.cut()` cho biết có trang mất ngang (trình duyệt sập, đang tắt), khi đó cả trang được đo lại.
  - `reveal.ts` (22/12/2026): chữ hiện dần khi cuộn: đưa trang về trạng thái người đọc thấy sau khi cuộn trước mọi phép đo. `scroll.ts`: cuộn tức thì, bất kể `scroll-behavior: smooth` (PC1 tắt hiệu ứng cuộn nên lỗi này không hiện tại chỗ).
  - `glass.ts` (22/12/2026): `glass`, tính tương phản của chữ trên `backdrop-filter` khi phía sau trắng tinh và đen tuyền, bằng công thức chứ không chụp ảnh.
  - `steps.ts`: đọc tệp steps, chạy thao tác trước khi đo. `hold.ts` (27/12/2026): trạng thái đã sẵn sàng thì bỏ hẹn giờ từ 1 giây còn chờ, để thông báo tự ẩn không đổi trang giữa lúc đo; trạng thái có hẹn giờ như thế được nạp thêm một lần để chúng chạy (`timersPass` trong `check.ts`), báo lỗi chúng ném ra, màn hay trang tới sau chúng.
  - `shot.ts` (25/12/2026): chụp cả trang, cắt ở giới hạn của Chromium và ghi chú khi cắt. Chốt LCP trước khi chụp (`stopVitals`).
  - `browser.ts`: Edge, rồi Chrome, rồi Chromium của Playwright (đường lùi cho CI). Trình duyệt có sẵn trên máy mở với `INSTALLED_LAUNCH` (ghép hình bằng CPU, 27/12/2026). Kèm máy chủ tĩnh, và `browserPool` (26/12/2026): cứ bốn trang đo cùng lúc một trình duyệt; trình duyệt nào sập thì mở lại một lần cho mọi trang đang chờ. `launchBrowser` là cửa duy nhất để mở: được bảo dừng (Ctrl+C, `kill`) thì nó đóng hết rồi thoát (28/12/2026).
  - `impeccable.ts`: engine Impeccable. Quá hạn thì tắt nó rồi chạy lại, tối đa ba lần (`ENGINE_MS`); trình duyệt và hồ sơ nó bỏ lại thì một tiến trình riêng dọn (`sweep`). `acrossModal` bỏ `text-occlusion` báo oan khi chữ ở trong hộp thoại đang mở. Phiên bản và sha256 được ghim; `design-kit setup` tải engine khi thiếu. Engine tự mở trình duyệt riêng; `engineBrowserEnv` + `chromiumForTools` (`browser.ts`) đưa nó `DK_BROWSER` hay Chromium đầy đủ của Playwright khi người dùng chưa đặt `IMPECCABLE_BROWSER`.
  - `commands/mau.ts`: `doi-mau` và `kiem-mau`. Hai lệnh nạp `scripts/doi-mau-lib.mjs` lúc chạy (không bundle), nên chỉ có một nguồn thuật toán.
  - `commands/setup.ts`: kiểm trình duyệt, tải engine.
  - `standalone.ts`: phép đo `standalone`, mở tệp dạng `data:` URL như pane của app Claude rồi so với bản http.
  - `sizes.ts` (khổ có chiều cao, hồ sơ `devices`, khổ quét tới 8K, phần dính, khoá hướng, `screen-scale`, `dialog-fit`), `onload.ts` (tự phát tiếng, tự xin quyền), `touch.ts`, `textresize.ts` (phóng chữ 200%, giãn chữ, đơn vị cỡ chữ), `langparts.ts` (NFC, ngôn ngữ từng phần): phép đo mềm thêm 24/11/2026, mỗi tệp một nhóm, hàm trong trang tự chứa.
  - `vkeyboard.ts`, `safearea.ts`, `fold.ts`, `hover.ts`, `tv.ts`, `oldengine.ts`, `density.ts`: `.claude/rules/phep-do-thiet-bi.md`.
  - `choices.ts` (26/12/2026): `label-gap`, `primary-count`, `consent-default`, lấy từ `skills/design-kit/reference/philosophies.md`.
  - `lost.ts` (chữ mất sau khi kéo dài, phóng to; chung cho `stress.ts`, `textresize.ts`; và `coveredHits`, đo chữ bị che theo từng quãng), `axe.ts` (nạp axe, thẻ luật; chung cho `check.ts`, `emulate.ts`, `check-mod.ts`).
  - Đợt hai 24/11/2026: `stress.ts`, `breakpoints.ts`, `pixelcontrast.ts`, `keyboard.ts`, `emulate.ts`, `csscheck.ts` (phép đo mềm), `report.ts` (mã phát hiện, so với lượt trước `.design-kit/runs/`, `--recheck`, ảnh đánh số). Thứ tự chạy ở khổ rộng nhất nằm trong `wideTail` của `check.ts`, có ý: phép nào đổi trang thì chạy sau.
  - `commands/inline.ts`: lệnh `inline`, gộp stylesheet liên kết tương đối vào trang, giữ link font.
  - `commands/check-mod.ts` + `mod/`: lệnh `check-mod`, cổng cho mod Claude Code (vẽ bằng `ui.render`, không có trang).
    - `mod/collect.ts`: đọc `claude plugin validate`, chép mod sang thư mục tạm, gắn lớp chặn, chạy `claude plugin test` mỗi ngôn ngữ một lượt.
    - `mod/shim.ts`: mã lớp chặn (bọc `$.ui.mount`, in `DKTREE {...}`) và test chung.
    - `mod/terminal.ts`: cây → Ink `renderToString` → lưới chữ, đo, ảnh ANSI → HTML. `mod/desktop.ts`: cây → trang HTML (theo lô).
    - `mod/rules.ts`: luật engine. `mod/colors.ts`: màu khoá theme (`data/claude-themes.json`, sinh bằng `node scripts/claude-themes.mjs`).
  - `test/fixtures/mods/xau/`: mod cố ý mắc mỗi lỗi một lần cho test check-mod; nằm ngoài tsc, eslint, vitest.
  - `commands/check-image.ts` + `image/`: lệnh `check-image`, chấm logo, icon, minh hoạ 0–100.
    - `image/render.ts`: trình duyệt giải mã và vẽ ảnh ra canvas (trả RGBA base64), đọc SVG bằng `DOMParser`.
    - `image/shape.ts`: tách hình khỏi nền (`alpha`, `tile`, `plain`, `full`), biến đổi khoảng cách Euclid, chi tiết mất khi thu nhỏ, độ dày, lề, độ phức tạp chu vi, lưới điểm. Hàm thuần.
    - `image/color.ts`: bảng màu OKLab, chuyển sắc, tương phản trên dải viền, phép thử thang xám. `image/sharp.ts`: bề rộng cạnh, tỉ số nén.
    - `image/score.ts`: đường cong điểm, trọng số theo loại, phát hiện cứng/mềm, so bộ icon, đoán loại. `image/sheet.ts`: tờ soát.
  - `test/fixtures/hinh/`: hình mẫu cho check-image (logo tốt/xấu, icon nét mảnh, SVG có script, bộ `icons/`, minh hoạ sắc/mờ, maskable).
