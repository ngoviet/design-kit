---
paths:
  - "src/*.ts"
  - "src/commands/check.ts"
  - "test/check*.test.ts"
  - "test/gate.ts"
  - "test/settle.test.ts"
  - "test/hoi-quy-probe.test.ts"
  - "test/probes-pairs.test.ts"
  - "test/fixtures/*.html"
  - "test/fixtures/*.steps.json"
---

# Cổng `design-kit check`: bẫy của phép đo

Việc từng tệp trong `src/`, thứ tự chạy các phép đo và chỗ phải sửa khi thêm phép đo: `docs/cau-truc.md`. Phép đo theo thiết bị (bàn phím ảo, vùng an toàn, máy gập, TV, rê chuột, mật độ ảnh): `.claude/rules/phep-do-thiet-bi.md`. Trình duyệt, engine Impeccable, `standalone`: `.claude/rules/cong-trinh-duyet.md`. Font thiếu chữ Việt: `.claude/rules/token-mau-font.md`.

## Nạp trang, đổi khổ, chờ

- **Đổi khổ tại chỗ (P7, 19/11/2026):**
  - Hiệu ứng vô hạn (khung xương `animate-pulse`, vòng xoay) làm dấu vân lệch giữa hai thời điểm đo: dấu vân bỏ qua phần tử đang chạy hiệu ứng và con của nó.
  - Trạng thái sau thao tác không được đổi khổ: con trỏ chuột còn ở toạ độ của khổ cũ nên `:hover` rơi vào phần tử khác (thong-bao `#loi`, thanh-ben `#ngan-keo`). Trạng thái dùng mỗi khổ một lần nạp, chỉ đổi chế độ màu tại chỗ.
  - Trang đọc `prefers-color-scheme` một lần lúc nạp mà không nghe `change` thì không đổi màu khi `emulateMedia`: `installSchemeWatch` phát hiện, mỗi chế độ màu nạp riêng (fixture `doc-mau.html`). Trang đọc khổ màn một lần: tự kiểm bắt, đo lại kiểu cũ (`doc-kho.html`).
  - Ghi chú về một trang cụ thể phải kèm tên trang, vì ghi chú của nhiều trang bị gộp và khử trùng lặp.
  - Dấu vân lệch (27/12/2026): `checkReuse` bỏ hết số đo, `checkFresh` nạp mới từng khổ, lượt quét chạy trên trang riêng chưa phép đo nào đụng tới (`sweepAlone`), hai lần: bề rộng trang trước, khi chưa có gì cuộn nó, rồi bốn phép còn lại (có cuộn). Vì vậy ghi chú "resize in place not used" chỉ là đo chậm hơn; ghi chú "--sweep skipped" hay "--sweep: only overflow measured" mới là mất phép đo, đừng coi là vô hại.
    - Hỏi "trang này còn giống trang nạp mới không" sau khi quét, đừng hỏi trước: chính lượt quét cũng cuộn trang. Hỏi trước thì dải chữ mất ở lần cuộn đầu làm lượt quét báo xong mà không thấy gì.
    - Trạng thái chỉ do script đặt theo `innerWidth` lúc nạp, ở một dải khổ giữa, thì lượt quét không thấy: chạy `--fresh`.
    - Đừng giữ số đo cũ với lý do hai trang vừa nạp giống nhau: trang có thể đã đổi sau lần cuộn đầu rồi mới bị đo (`doi-khi-cuon.html`: thanh chỉ có ở điện thoại, tràn cứng ở 320 lọt qua).
    - Thêm vào dấu vân thứ đổi theo thời gian hay theo chỗ cuộn thì trang có giờ (`bieu-do`, `nha-minh`) và trang tự cuộn (`thanh-ben`) lần nào cũng phải đo chậm.
- **Trang trắng từng qua cổng** (10/11/2026, kiểm lan-topo-card ngoài HA): card đợi 3 s rồi mới tải Lit từ CDN, cổng đo lúc mạng rảnh nên gặp màn trống, mọi phép đo "đạt", 0 phát hiện. Đã thêm `render` (cứng, đợi nội dung tối đa 5 s) và `errors` (cứng). Fixture: `test/fixtures/trong.html`, `cham.html`.
- **Lệnh tới trang không có hạn** (27/12/2026): `page.evaluate`, bấm phím, CDP đợi mãi khi trang mắc trong một script chạy mãi, mà lượt đo chỉ in ở cuối nên trông như máy treo. `untilSilent` (`silent.ts`) canh cả trang: im 60 giây thì bỏ. Vì vậy trong `runJob` mọi trang phải mở qua `w.over(...)`, kể cả ở trình duyệt TV, và chỗ đợi việc ngoài trang (engine) phải bọc `w.aside(...)`, không thì bị tính là im. Thêm lệnh có hạn riêng dài hơn 45 giây thì nâng `SILENT_MS`.
  - Phép đo lâu theo cỡ trang phải chia quãng, mỗi lệnh vài giây, như `coveredHits` (`lost.ts`): `probeCovered` mất 50 giây ở trang 90.000 phần tử, 87 giây ở 144.000, nên một lệnh liền thì trang lành bị coi là treo (28/12/2026). Chia rồi thì lệnh dài nhất ở trang 144.000 phần tử là 11 giây.
- **Trang bị cắt ngang thì hỏi, đừng đoán theo lời lỗi** (28/12/2026): trình duyệt chết giữa một lượt phụ, lượt đó ghi "not measured" rồi đi tiếp, và trang vẫn đạt. Danh sách mẫu lời lỗi (`ERR_ABORTED`, "Target closed"…) lần nào cũng sót một chỗ bắt lỗi. `w.cut()` (`silent.ts`) hỏi trang còn sống không ngay trước khi việc đo đóng nó; `check.ts` đo lại cả trang, một mình, trong một trình duyệt mới: trong cái cũ thì trang cuối của lượt gặp lại đúng trình duyệt đang tắt.
  - Kết quả của một trang nằm hết trong `PageReport`, để đo lại chỉ cần `wipe`. Sổ để ngoài (danh sách trang engine hỏng) từng giữ lỗi của lần đo đã bỏ.
- **Chính ảnh chụp cả trang sinh ra LCP** (27/12/2026): Chromium chỉ vẽ tới khoảng 4000 px dưới màn đầu; `shootPage` chụp cả trang thì chữ ở sâu hơn được vẽ lần đầu và lần vẽ đó được ghi là LCP mới. Trang xong sau 0,12 s từng bị báo 10,5 s. `stopVitals` (`probe.ts`) chốt số ngay trước phép đo đầu tiên làm trình duyệt vẽ thêm: ảnh, `contrast-px`, `contrast-more`. Thêm phép đo cuộn trang hay đổi chế độ trước lúc đọc vitals thì cũng phải gọi nó, và chỉ gọi khi phép đo có việc thật: chốt sớm quá thì LCP muộn có thật bị bỏ qua.
  - Trang thử phải giữ mạng bận: yên 200 ms (`QUIET_MS`) là cổng bắt đầu đo. Gói tải cách nhau 250 ms thì lỗi không hiện ra, 100 ms thì có (`lcp-duoi-man-sai.html`).
- **Bỏ chờ cố định làm lộ hai chỗ dựa vào thời gian**: hiệu ứng vào trang 1,1 s bị đo giữa chừng (nay chờ hiệu ứng có hồi kết tới 1,5 s trước khi đo chữ), và CDP hỏi font của nút vừa chèn trước khi trình duyệt dàn trang (nay ép dàn trang). Đổi cách chờ thì chạy toàn bộ test vài lượt.

- **axe đo ở đúng chỗ trang đang cuộn tới** (27/12/2026): nút nằm dở dưới ô nhập của thanh đáy bị `target-size` chấm trượt cứng, có hay không tuỳ chiều cao màn. `axeRun` cuộn nút ra giữa, ra các mép, rồi quãng giữa chúng, và hỏi lại: đầu trang dính, thanh đáy và thẻ nổi giữa màn có thể che cả ba chỗ đầu. Hỏi trên vòng tròn 24 px chứ không trên hình vuông: nút tròn không có gì ở bốn góc hộp. Chỉ điều khiển khác đè lên mới tính là che: thanh dính không có ô nhập hay nút thì axe không báo.
  - `scrollIntoView` cuộn được cả hộp `overflow: hidden` và trang đã khoá cuộn, còn người dùng thì không. Trả các trục bị khoá về chỗ cũ rồi mới hỏi, không thì nút bị che mãi mãi cũng đạt.
  - Tìm hộp cuộn thì đi theo `assignedSlot`, không theo `parentElement`: nội dung nằm trong slot cuộn theo hộp của component.

## Đo chữ

- **Chữ SVG co theo viewBox.** Probe tính cỡ chữ đã hiển thị.
- **Chữ HTML co bằng `transform: scale()`, `scale` hay `zoom`** vẫn có font-size tính toán như cũ (sơ đồ lan-topo-card co 0,55 làm nhãn 12px hiện còn 6,6px mà vẫn đạt, 10/11/2026). Probe nhân dồn ma trận của mọi tổ tiên theo cây phẳng (`assignedSlot`, shadow host) và bỏ qua hộp inline. Không đo bằng `rect / offsetHeight`, vì offsetHeight bị làm tròn và phép xoay làm phình hộp bao, nên sẽ báo nhầm. Trước khi đo phải `settleAnimations`, nếu không thì hiệu ứng mở `scale(.5) → 1` bị báo thành chữ nhỏ. Fixture: `test/fixtures/co-gian.html`.
- **Chữ bị cắt cũng từng qua cổng** (10/11/2026, lan-topo-card "… 5 phía s…" ở 1280). Đã thêm `text-clip` (mềm). Ba bẫy khi đo:
  - `scrollHeight` chỉ tính hộp dòng, không tính mực chữ. `line-height: 1` cộng `overflow: hidden` cắt mất dấu ("Ổn định" thành "Ön đinh") mà cuộn không tràn. Probe đo mực bằng canvas `actualBoundingBox` so với `fontBoundingBox`, nên chữ không dấu, không chân như "CRS310 ON" trong cùng kiểu hộp không bị báo.
  - Dấu chồng của Be Vietnam Pro ("Ổ", "Ẩ") cao hơn ascent của font 0,25em (đo ở 16px: mực 20px, ascent 16px), nên `line-height: 1,5` vẫn gọt móc dấu hỏi. Cách sửa đã kiểm trên ảnh: `padding-block: 0.25em`, hoặc chỉ cắt trục ngang (`overflow-x: clip; overflow-y: visible`, dấu "…" vẫn hiện).
  - Phần tử absolute/fixed thoát các hộp cắt nằm giữa nó và khối chứa của nó (tooltip, menu thả xuống). Đi ngược lên mà không bỏ qua các tầng đó thì báo nhầm.
  - Chữ nằm hẳn ngoài hộp là giấu có chủ ý (ngăn kéo đóng, `text-indent` âm). Chỉ báo chữ còn hiện một phần. Fixture: `test/fixtures/cat-chu.html`.
- **axe trả "không chắc" thì cổng coi như đạt** (27/12/2026): một liên kết hay nút trong suốt phủ cả thẻ, đứng sau chữ, là axe thôi chấm màu mọi chữ dưới nó (`bgOverlap`). Chữ gần như đen trên nền đen từng qua cổng; chỉ cố ý làm hỏng màu rồi chạy lại mới lộ. `contrast-px` nay đo luôn chữ đó, mỗi kiểu màu một khối. Tấm có `pointer-events: none` thì axe nhìn xuyên được, khỏi đo lại.
- **Font có sẵn trong Windows 11 và macOS** (`SHIPPED` trong `probe.ts`, 27/12/2026) không phải font web chưa tải. Danh sách chép từ trang của Microsoft và Apple; thêm tên thì kiểm ở đó, đừng thêm theo trí nhớ (New York không có trong danh sách của Apple).
- **Chữ nằm trong chính hộp cuộn của nó** (khung nhật ký) mà đã cuộn khuất thì không phải bị thẻ kế bên che (`text-covered`, 27/12/2026): tìm hộp cắt phải bắt đầu từ chính phần tử, không từ cha của nó.
- **`measureText().actualBoundingBox` là số nguyên theo cách máy vẽ chữ** (13/12/2026): "Ổ" Be Vietnam Pro 400 16px có viền glyph cao 18,75px (đo ở cỡ ×64), Edge trên Windows trả 20 (nắn dọc), Chromium Linux không nắn trả 19, headless shell 21. Dấu vượt hộp dòng dưới khoảng 1px thì báo hay không tuỳ máy (Edge gọt hai hàng điểm ảnh, Linux một hàng mờ); fixture `#vua-khit` vì thế dùng 24px. Đừng phóng cỡ chữ để đo mực chính xác hơn: font có trục `opsz` (Bricolage, Literata) đổi hình theo cỡ, Bricolage 800 rộng hơn 2,3% ở cỡ thật so với cỡ ×4 trở lên.
- **Khổ 320 từng chỉ đo tràn ngang** (đến 15/11/2026): khối hero hiện "Camer", "23/2" ở 320–360px mà cổng vẫn đạt. Nguyên nhân: `<figure>` giữ lề mặc định 40px mỗi bên. Nay mọi khổ đo đủ, có phép đo `text-covered` (hit-test 9 điểm mỗi dòng chữ, từ `document` rồi đi xuống từng shadow root mở: hỏi riêng cây chứa chữ thì không thấy vật nằm ngoài component đè lên, 26/12/2026). Cuộn trang để hit-test thì phải đổi hộp dòng sang toạ độ tài liệu **trước** khi cuộn: bản thử đầu dùng toạ độ cũ và báo 20 lỗi giả trên một trang.

## Focus, viewport, chế độ ép buộc, ảnh chụp

- **Phép đo focus từng báo nhầm** ở công tắc tuỳ biến (input trong suốt) và ở mẹo đang chạy hiệu ứng mở (opacity 0 đúng lúc đo). Đã sửa: probe nhìn vào phần tử thay thế (span bên cạnh hoặc nhãn), và đợi hiệu ứng xong. Có test chặn báo nhầm trong `test/fixtures/buoc.html`.
- **Thiếu meta viewport vẫn qua cổng** vì Playwright chỉ đọc thẻ này khi context bật `isMobile`. Phép đo `viewport` mở trang thêm một lần như điện thoại.
- **Vòng focus chỉ bằng box-shadow mất ở Windows High Contrast**, và shadcn (`outline-none` + `ring-[3px]`) dính đúng lỗi này. Đừng phán bằng CSS ở chế độ thường: Tailwind v4 `outline-hidden` chỉ thêm viền trong `@media (forced-colors: active)`. Phép đo bật `forcedColors: active` ngay khi phần tử đang focus rồi đọc lại (focus và `:focus-visible` giữ nguyên).
- **Phép đo mới (24/11/2026):**
  - `outline: auto` (vòng mặc định) có computed width 1px mà vẽ dày hơn; chỉ tính là vòng khi chính phần tử là thứ người dùng thấy.
  - Ảnh `fullPage` của trang cao hơn màn làm mất `any-pointer: coarse` và màu ép buộc: kéo khung nhìn cao bằng trang rồi chụp thường.
- **Ảnh cả trang quá lớn làm sập trình duyệt** (25/12/2026):
  - Rộng × cao × 4 byte vượt 2 GiB thì Skia dừng cả tiến trình Edge (23000×23000 chụp được, 23200×23200 sập), mọi phép đo của lượt mất theo. Bắt lỗi không cứu được, phải không xin ảnh lớn như vậy: chụp cả trang luôn qua `shootPage` (`src/shot.ts`), đừng gọi thẳng `page.screenshot({ fullPage: true })`.
  - Chỉ rộng hay chỉ cao thì không sập (47749×8000 vẫn đạt), nên fixture `rong-cao-sai.html` phải có cả hai. Quá 16.384 px thì ảnh lặp lại, ở cả hai chiều.
  - Ảnh không phải phép đo: hỏng thì ghi chú và giữ kết quả (`savedShot`). Test cần một lỗi bất ngờ giữa lượt thì cho trang ghi đè `getComputedStyle`, đừng làm hỏng ảnh.
- **Đợt 4 (22/12/2026):**
  - Phép đo có hai thời điểm (nhớ ở chế độ thường, so ở chế độ ép buộc) phải hỏi lại trạng thái ở lần so: mục lục đổi `aria-current` theo vị trí cuộn làm `forced-colors` báo oan.
- **Rà soát mã (26/12/2026):**
  - "Trang này là tiếng Việt" (`countVietnamese` trong `probe.ts`): từ ba đoạn có dấu, cộng một trong hai dấu hiệu. Một là một phần tư số đoạn có dấu khác nhau mang chữ chỉ tiếng Việt có (`ơ`, `ư`, dải Ạ–ỹ) cùng 45% số từ có dấu; hai là một phần tư số từ viết thường khác nhau mang chữ đó. Bản đầu đếm mọi dấu: trang tiếng Pháp trượt cứng. Bản thứ hai chỉ đếm tỉ lệ từ: trang bán điện thoại, bài dạy lập trình tiếng Việt quên `lang` lại đạt, vì tên hàng và mã nguồn là tiếng Anh. Trước khi đếm phải ghép dấu tổ hợp (NFC). Số đo trên trang thật: `docs/quyet-dinh.md` (27/12/2026). Đổi ngưỡng thì đo lại, đừng chỉ nhìn khối của kit.
  - Phép đo cần nhãn của ô thì đọc `labels`, đừng đọc `textContent` của thẻ bọc: nó gồm cả chữ trong `<option>`.
  - Hẹn giờ dùng để giới hạn một lần chờ (`Promise.race`) phải được xoá khi việc kia xong trước: quên thì lệnh in kết quả rồi vẫn đứng thêm đúng chừng đó.
  - Ba phép đo ở `choices.ts` dựa vào danh sách từ và vào màu nền: đổi thì chạy lại trên 21 khối × 6 hướng, **kể cả trạng thái sau thao tác**, phải ra 0. Lượt hiệu chỉnh đầu chỉ thử lần vẽ đầu và tưởng đã sạch; cổng đầy đủ ra thêm tám chỗ, hai là báo oan (thanh đặt hàng dính ở đáy màn bị coi là thứ đứng trước nhãn).
    - Đọc thứ người ta nhìn thấy: chữ trên nút chứ không phải `aria-label` (sáu nút "Thêm" mang tên sáu món), màu của nền chuyển màu chứ không chỉ `background-color`, cỡ và độ đậm của dòng chữ chứ không chỉ tên thẻ `h2`.
    - Ô tròn có "Không nhận" bên cạnh là câu hỏi xin phép; ô tròn mà bên cạnh là "Tiền mặt" thì không. Bỏ qua mọi ô tròn là làm lọt câu hỏi thật.
  - Trạng thái của khối tự hết hạn (xin mở khoá tự huỷ sau 6 giây) làm cổng đỏ lúc máy bận: phép đo rơi đúng lúc nút đổi lại. `hold.ts` bỏ hẹn giờ dài khi trạng thái đã sẵn sàng. Gặp phát hiện chỉ có ở một lượt vẽ muộn (`dark/1280`) thì nghĩ tới hẹn giờ của trang trước.
  - Hẹn giờ của trạng thái chạy thật ở một lần nạp riêng (`timersPass`), chỉ khi lượt chính vừa bỏ một cái đáng lẽ chạy trong ba giây. Lỗi chúng ném ra là `errors` cứng; màn mới hay trang mới tới sau chúng thì ghi chú, kèm số `wait` cần thêm. Thêm một lượt nạp có thao tác thì chọn rõ một trong hai kiểu (`act`, tham số `still`).
    - Đừng gộp với lượt giảm chuyển động. Bản đầu gộp: trang rời đi lúc đang đo hay khi đã đo xong là hai câu khác nhau tuỳ máy nhanh hay chậm, và thứ hiện ra do cuộn hay do khác chế độ (nút "Phát", "Tạm dừng") bị coi là do hẹn giờ.
    - "Màn mới" là thứ hiện ra sau thao tác cuối, còn đang hiện, mà cả màn lượt chính đã đo lẫn màn trước khi thao tác đều không có. Bỏ một vế là báo oan: lời báo tự ẩn, "Đã chép" trở lại thành "Chép", câu ngẫu nhiên mỗi lần nạp. Con số cũng bỏ qua, không thì đồng hồ và đếm ngược lần nào cũng bị báo.
    - Số `wait` đếm trong trang, từ sự kiện chuột hay phím cuối cùng: lệnh bấm của Playwright trả về muộn tới gần một giây khi trang bận.
    - Hẹn giờ vừa chạy thì đợi mạng im rồi mới hỏi (`settleAfterChange`): nó có thể đang gọi dữ liệu hay mở trang khác.
  - **Gỡ một báo oan thì thử luôn một trang sai đứng ngay cạnh nó**, và để lại test cho cả hai phía. Bốn chỗ gỡ báo oan của đợt này từng làm lọt lỗi cứng mà bản trước bắt được, trong khi hơn một nghìn test đều xanh. Rồi gỡ từng chỗ sửa ra, test của nó phải đỏ: 5 trong 35 lần gỡ đầu tiên vẫn xanh, vì trang thử chưa dựng đúng cảnh.
- **`view-title` (01/01/2027, `arrival.ts`):**
  - Trang cuộn về đầu rồi mà vẫn nằm ở đáy thì nghĩ tới `history.go()`: trình duyệt đặt lại chỗ cuộn cũ của mục lịch sử, sau lệnh cuộn của trang vài mili giây. Ghi từng lần `scrollY` đổi theo thời gian mới thấy; chỉ đo một lần ở cuối thì tưởng là đo sớm. Lúc trúng lúc không (khối `trinh-tu`: 26 trong 60 lượt), nên thử lại phải lặp nhiều lượt chạy song song.
  - Trình duyệt tự đưa focus vào thứ vừa nhấn (hay tổ tiên có `tabindex` của nó) trước `click`. Muốn biết trang có dời focus không thì so với phần tử giữ focus lúc `click`, đừng nghe `focusin` ở `window`: nó không ra khỏi shadow root khi focus đi giữa hai phần tử của cùng một root.
  - `K.shown` coi thứ nằm trên mép trang là đẩy ra ngoài có chủ ý. Trong vỏ ứng dụng cuộn bằng một hộp thì đó chỉ là bị cuộn khuất: phải cộng `scrollTop` của các hộp chứa nó.
  - Sau cú bấm mà còn điền hay tích ô thì Playwright đã tự cuộn tới ô đó: chỗ cuộn không còn là của trang, không xét.
  - Hỏi "trang còn trôi không" bằng cách đọc chỗ nằm mỗi 100 ms thì mù với chuyển động cùng nhịp: trang nhích qua nhích lại mỗi 60 ms, máy bận làm nhịp hỏi thành 120 ms, và ba lượt liền phép đo kết luận bừa. Phải đếm sự kiện `scroll`, chỉ của hộp có chứa tiêu đề. Máy rảnh thì không thấy; chạy cạnh cổng `--jobs 16` mới lộ.
- **Trang chuyển đi khi chính nó còn tải dở** (01/01/2027, `watchDocs` trong `load.ts`): Chromium báo "hỏi trang mới", rồi "trang cũ bị huỷ", rồi mới "tới trang mới". Một cờ đúng/sai dùng chung bị tin thứ hai hạ mất, nên cổng đo trang đích dưới tên trang cũ. Máy này tải tệp nhỏ xong ngay nên không thấy, CI đỏ một lần; dựng lại bằng máy chủ gửi nửa trang rồi chờ. Theo dõi yêu cầu nào thì nhớ đích danh yêu cầu đó.
  - **Đang đợi máy chủ mà trang đổi địa chỉ bằng `history` hay đổi neo thì vẫn là tài liệu cũ** (02/01/2027): Chromium báo "tới trang mới" y như thật. Tài liệu mới luôn tới sau trả lời của chính yêu cầu mở nó (`answered`; 1.968 lần chuyển trên máy bận, không lần nào đảo). Đừng so địa chỉ: nạp lại và đổi neo có cùng địa chỉ.
- **Năm chỗ đạt oan (31/12/2026):**
  - Hẹn giờ do chính cổng đặt trong trang (`fontsReady`, `settleAnimations`) phải tự xoá khi xong việc: `answer.ts` nhìn hẹn giờ đang chờ để biết trang còn định đổi gì không, và từng tha nút chết vì hẹn giờ của cổng.
  - `answer.ts` so trang lúc bấm với trang lúc đã yên, nên gợn sóng của nút (ripple) phải tan rồi mới so, còn thứ trả lời ở ngoài trang thì phải kể tên từng loại. Thêm loại mới thì thêm vào cả hai phía của `test/check-answer.test.ts`.
  - Tên `__dk…` đặt trên trang là dùng chung cho mọi phép đo: grep trước khi đặt tên mới. `answer.ts` từng đặt `__dkLook`, trùng tên của `emulate.ts`, và `forced-colors` mất ở 426 trên 618 trang. Mọi bài thử vẫn xanh; chỉ so cả bộ khối với bản trước, kể cả các dòng "not measured", mới thấy.
  - Trang tự chuyển hướng không bao giờ vào bộ đệm (không đọc được thân của trang được hỏi). Test về bộ đệm phải dùng trang đổi địa chỉ bằng `replaceState`.
  - `clash.ts` lấy vùng từ đỉnh chữ hoa tới chân chữ, không lấy cả hộp dòng: hộp gồm cả chỗ cho dấu và chân chữ, nên tiêu đề ba dòng sát nhau cũng "chồng".
