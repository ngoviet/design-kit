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
- **Edge, Chrome trên máy mở với `--disable-gpu-compositing`** (`INSTALLED_LAUNCH`, 27/12/2026): mỗi tab mới dựng lại đường ghép hình trên card đồ hoạ, mà cổng mở hàng nghìn tab ngắn. Đừng đổi thành `--disable-gpu`: chậm hơn và WebGL mất card. Ảnh của cổng vì vậy khác màn hình thật ở viền răng cưa, vạch mảnh lệch một điểm ảnh: so ảnh hai bản thì chụp cả hai bằng cùng cờ, đừng so từng điểm ảnh với ảnh chụp tay.
- **Headless shell của Playwright (CI) làm tròn bề rộng chữ** (hinting full, 13/12/2026): cùng mặt font dự phòng, tỉ lệ so font web lệch tới 4,3%, còn Chrome thật, `channel: "chromium"` (headless mới) hay `--font-render-hinting=none` chỉ 0,6% (đo trên image CI). Trên 18 trang khối × 3 hướng × 4 khổ so với Edge: mặc định 30/4.680 phần tử chữ đổi số dòng, 17/216 lượt vẽ đổi chiều cao trang; có cờ thì 1 và 0. Vì vậy đường lùi của `launchBrowser` mở với `FALLBACK_LAUNCH` (`--font-render-hinting=none`), `test/browser.test.ts` giữ điều đó. `slight` giống `none`, `medium` gần như mặc định; headless mới chậm hơn khoảng 35% nên không dùng. Image CI cũng không có Consolas (mặt có mọi `local()` đều thiếu làm `document.fonts.load` từ chối với NetworkError) và `monospace` ở đó là WenQuanYi Zen Hei Mono (0,5em, thiếu chữ Việt).

- **Mở trình duyệt chỉ qua `launchBrowser`** (28/12/2026): nó nghe Ctrl+C, SIGTERM và SIGHUP, đóng các trình duyệt đang mở, không mở thêm cái nào, rồi thoát. Để Playwright nghe thì SIGTERM và SIGHUP chỉ đóng trình duyệt chứ không thoát; cổng thấy trình duyệt tắt lại mở cái khác đo tiếp, và 102 giây sau `kill` vẫn in `pass`. Trên Windows thử bằng `process.emit("SIGTERM")` ngay trong tiến trình đó: tín hiệu gửi từ ngoài vào là giết luôn. Nó cũng nhớ kênh không có trên máy (`absent`): mỗi lần hỏi lại, Playwright bỏ lại hai thư mục rỗng trong thư mục tạm.

## Engine Impeccable

- **Engine Impeccable chỉ thấy lỗi trong shadow DOM khi mở bằng URL** (từ 0.1.35; pbakaus/impeccable#1360). Đưa thẳng đường dẫn tệp thì bản 0.1.59 vẫn trả `[]` cho cùng trang (thử lại 02/01/2027). Cổng luôn đưa URL.
- **`text-occlusion` không biết lớp trên cùng** (27/12/2026): đồng hồ của hộp thoại phủ kín màn bị báo cứng là đè lên thẻ nằm khuất bên dưới, có hay không tuỳ chỗ đứng của chữ. `acrossModal` mở lại trang và bỏ phát hiện khi chữ nằm trong hộp thoại modal đang mở còn vật kia thì không; va nhau ngay trong hộp vẫn là lỗi chặn. Nó tìm chữ theo `selector` của engine: bản đầu so nội dung, nên đồng hồ sang phút giữa hai lần mở trang là báo oan trở lại (28/12/2026). Trình duyệt trong `check.ts` là vỏ bọc, chỉ có `newContext`, không có `newPage`.
- **Impeccable chưa từng chạy trên CI** (tới 14/12/2026): engine (Rust, kiểu Puppeteer) tự mở trình duyệt, chỉ tìm `IMPECCABLE_BROWSER`, `PUPPETEER_EXECUTABLE_PATH`, `CHROME_PATH` rồi Chrome/Chromium/Edge/Brave ở chỗ cài chuẩn, nên trong image Playwright nó báo "No Chrome… installation found" ở mọi trang mà bảng vẫn ghi `impeccable,hard,ok`. Nay cổng đưa engine Chromium **đầy đủ** của Playwright (`chromium.executablePath()`), không phải headless shell: engine mở nó với `--headless=new` và tự thêm `--no-sandbox` khi chạy root, đo trên image CI khớp Edge tới 0,04% (392 đoạn chữ Việt), còn shell lệch tới 5,7% mà engine không nhận cờ thêm. Engine lỗi ở mọi khổ thì bảng ghi `not measured`, lỗi ở vài khổ thì `some sizes not measured` (lượt ghi `unmeasured` theo trang và render, nên phát hiện cũ ở chỗ chưa đo không bị gọi fixed); bước gate của CI trượt khi dòng `impeccable` có "not measured" hay "skipped". Phát hiện mềm trên CI khớp Edge (danh sách hiện hành: `khoi-mau.md`). Kiểm cờ engine truyền: đặt `IMPECCABLE_BROWSER` là script bọc ghi `"$@"` rồi `exec` trình duyệt.
- **Engine tự kẹt, khoảng 65 lần một lần** (27/12/2026: 13 trên 840 lượt; bốn hay mười hai cái một lúc đều vậy): nó nối với trình duyệt vừa mở rồi đứng ở `about:blank`, không tốn CPU, có lần 196 giây mới xong. Cổng tắt nó sau 30 giây rồi chạy lại, hai lần sau đợi 60 và 120 giây (`ENGINE_MS`). Bẫy khi tắt:
  - Nghe `exit`, đừng chỉ nghe `close`: trình duyệt của engine giữ ống ra của nó, nên engine chết rồi mà `close` không tới. Hạn `timeout` của `spawn` chỉ giết engine, và cổng từng đợi mãi như vậy.
  - Trên Windows giết engine thì trình duyệt của nó ở lại, và `taskkill /T` sót những cái vừa mở (17 trên 240 lần tắt lúc máy bận). `sweep` (`impeccable.ts`, 28/12/2026) lần theo hồ sơ `impeccable_dev_chrome_profile-<pid>-<lúc tạo>-0` trong thư mục tạm: đọc `DevToolsActivePort`, nhờ trình duyệt tự đóng, đợi nó tắt hẳn rồi mới xoá hồ sơ (20 MB). Giết thẳng thì Windows giữ tệp của nó từ sáu giây tới hơn nửa phút. Nơi khác: mở với `detached` rồi giết cả nhóm.
  - Việc dọn chạy trong một tiến trình node riêng, `detached`, vì cổng có thể thoát trước: Ctrl+C kết thúc bằng `process.exit`, sau đó chỉ mã đồng bộ còn chạy. `sweep` được đưa sang đó dưới dạng chữ (`toString()`): trong nó chỉ dùng tham số và biến có sẵn của node.
  - Engine giả trong test mở một trình duyệt thật (`test/check-silent.test.ts`). Trên Windows con của node chết theo node, nên nó phải `detached` thì mới giống thật, không thì gỡ bản sửa ra test vẫn xanh.
  - Engine tự xếp hàng: cả máy chỉ bốn trình duyệt của nó chạy cùng lúc (`~/.impeccable/browser-slots`, đổi bằng `IMPECCABLE_MAX_CONCURRENT_BROWSERS`). 36 cái một lúc thì cái cuối mất 35 giây, quá hạn đầu của cổng. Cổng chưa tới mức đó: `--jobs 16` trên 21 khối, lâu nhất 10 giây; bỏ giới hạn thì còn 5,5 mà cả lượt không nhanh hơn, nên để nguyên (28/12/2026).
- **Đường lùi sang engine của skill phải nói ra** (02/01/2027, `unpinnedEngine`): mỗi lần đổi ghim, máy có skill mà chưa `setup --download` là rơi vào đó. Trên máy vừa nâng thì không thấy được: giả làm máy chưa tải bằng `DK_HOME=<thư mục rỗng> design-kit check …`.
- **Trình duyệt bị giết đúng lúc đang mở trang thì `newPage` của Playwright 1.66 không bao giờ trả lời** (28/12/2026: 45 trên 96 lần), dù `isConnected()` đã là false. `pageIn` (`silent.ts`) nghe thêm `close` của ngữ cảnh. Các lệnh khác thì báo lỗi ngay.
- **Không gộp engine Impeccable vào git.** Mỗi bản ~30 MB, và mỗi lần nâng cấp lại đẩy thêm ngần ấy vào lịch sử. Ghim phiên bản và sha256 trong `src/impeccable.ts`, tải khi cần. Khi nâng: chép sha256 từ các tệp `<tên>.sha256` của bản phát hành `engine-v<phiên bản>`. Trước khi nâng thì so hai bản: chạy cổng trên khối và trên `test/fixtures` với `IMPECCABLE_BIN` trỏ từng bản, `--no-cache --full`, rồi so các dòng `impeccable`; dòng nào khác thì chạy lại nhiều lượt trước khi tin.

## Trang mở trong app Claude (`standalone`, `inline`)

- **Trang mất CSS khi mở trong trình duyệt của app Claude** (10/11/2026, trang báo cáo hướng Giấy): pane đổi `file:///…/trang.html` thành `data:text/html;charset=utf-8,…` (percent-encoding, đọc từ `location.href`), nên mọi `<link>` tương đối không nạp, trang toàn chữ Times, `--accent` rỗng, còn cổng chạy qua http vẫn đạt. Đã thêm `standalone` (mềm) và lệnh `inline`. Pane chỉ mở tệp tối đa 512 KiB, tính theo byte tệp (đo 11/11/2026: 524 288 byte mở được, 524 289 byte báo "couldn't open"; tệp 300 KB nhiều chữ Việt, URL 753 nghìn ký tự, vẫn mở). Muốn thử bằng `mcp__Claude_Browser__*` thì đặt tệp **trong** thư mục dự án của phiên (vd `.design-kit/`): tệp ngoài thư mục đó mở thành "static snapshot", công cụ báo "page tools can't act on it".
