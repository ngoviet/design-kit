# Quyết định

## 09/11/2026: chốt phương án giai đoạn 2

Chủ chọn **phương án C**. Phương án này gồm toàn bộ B, cộng thêm thư viện khối mẫu.

| Câu hỏi | Chủ chọn |
| --- | --- |
| Phương án | C: skill `design-kit`, lệnh kiểm `design-kit check`, thư viện khối mẫu |
| Đặt lệnh kiểm ở đâu | Trong design-kit. `imp-axi` chỉ làm một việc: quét |
| Hướng thẩm mỹ | 2–3 hướng, mỗi hướng một DESIGN.md |
| Khung kỹ thuật của khối mẫu | Cả hai: HTML/CSS thuần làm gốc, có thêm bản React + shadcn/ui |

### Thứ tự làm

1. Token chung, ba hướng thẩm mỹ, mỗi hướng một DESIGN.md. Kiểm bằng `@google/design.md lint`.
2. CLI `design-kit check`, theo chuẩn AXI, làm cổng cứng. Lệnh này gộp:
   - render bằng Playwright, ở các khổ 320/390/1280 px, cả sáng lẫn tối;
   - axe-core với bộ luật WCAG 2.2 AA;
   - chỉ số chữ, có đi vào cả shadow DOM;
   - giảm chuyển động;
   - CLS và LCP;
   - Impeccable;
   - chụp ảnh.
3. Đợt 1 khối mẫu: 6 khối HTML/CSS, trong đó 2 khối có thêm bản React.
4. Chạy cổng trên mọi khối, sửa cho đến khi đạt.
5. Skill `design-kit`. Đề xuất 2 dòng thêm vào `~/.claude/CLAUDE.md`, nhưng chỉ ghi vào khi chủ đồng ý.
6. Đánh giá A/B: làm thử ba trang, mỗi trang hai bản (có skill và không có skill).

## 09/11/2026: thêm quy tắc vào CLAUDE.md toàn cục

Chủ đồng ý. Đã thêm mục "Giao diện: dùng skill design-kit" vào `~/.claude/CLAUDE.md`. Từ nay mọi phiên làm giao diện đều đi qua skill và chạy cổng kiểm.

## 09/11/2026: quy trình dễ dùng, dẫn đường như game

Chủ muốn AI luôn tìm cách làm quy trình đơn giản cho người dùng: có hướng dẫn từng bước, làm đến đâu hướng dẫn đến đấy, giống phần hướng dẫn trong game.

Đã làm:

- Skill thêm mục 2b: viết bản đồ tác vụ, rồi gắn mỗi chỗ người dùng dễ lúng túng với một mẫu dẫn đường.
- Thêm hai khối `trinh-tu` và `bat-dau`.
- Thêm phép đo mềm `long-form`.
- Bộ tiêu chí thêm dòng "Quy trình có dẫn đường" (cổng người duyệt).
- Bằng chứng: NN/g về wizard, onboarding và progressive disclosure; nguyên tắc "đúng lúc, khi cần" của James Paul Gee. Ghi trong kho tri thức, claims c29–c36.

## 09/11/2026: công cụ tự nhắc AI dẫn đường, và cổng đo trạng thái sau thao tác

Chủ nhắc lại yêu cầu: khi chạy design-kit, chính công cụ phải nhắc AI tìm cách làm quy trình tiện cho người dùng, có hướng dẫn từng bước, làm đến đâu hướng dẫn đến đấy, như phần hướng dẫn trong game. Trước đó chỉ skill nhắc việc này; còn CLI thì không.

Đã làm:

- **CLI tự nhắc.**
  - `design-kit` (không đối số) in mục `workflow`: lập bản đồ tác vụ, rồi gắn từng chỗ dễ lúng túng với một mẫu dẫn đường.
  - Mỗi lần chạy `design-kit check` đều kết thúc bằng dòng nhắc "Guide like a game".
- **Phép đo mềm `guide`.** Báo ba trường hợp:
  - nút đi tiếp chỉ ghi "Tiếp"/"Next";
  - câu báo rỗng mà không có nút gỡ;
  - tour hoặc hộp "Chào mừng" tự bật khi mở trang.
- **Đo trạng thái sau thao tác** (`--steps`, `<trang>.steps.json`), việc còn lại từ giai đoạn 2:
  - Mỗi trạng thái nạp trang mới, chạy thao tác rồi được đo đủ mọi tiêu chí.
  - Bước nào không làm được thì báo lỗi cứng.
  - Đã viết tệp steps cho 9 khối HTML và 3 khối React.
- **Focus kiểm ở cả khổ 390**, kèm phát hiện focus rơi vào phần tử vô hình.
- **Lỗi thật mà cách đo mới tìm ra, đã sửa:**
  - Bảng dữ liệu ở khổ điện thoại không sắp xếp được, và Tab rơi vào nút vô hình.
  - Tìm không ra kết quả thì bảng trống trơn, không có nút gỡ lọc.
  - Bộ lọc tắt hết mức độ thì chỉ hiện số 0, không nói lý do.
- **Duyệt ảnh chụp bắt thêm, đã sửa:**
  - Bảng ghi "A → Z" mà hàng không được xếp.
  - Ở khổ hẹp: tiêu đề bảng bị bóp thành cột hẹp, số tách xa đơn vị, nhãn dùng sai font.
  - Mẹo của `bat-dau` leo lên cạnh công tắc khi bị thu hẹp. Đã chuyển sang grid.
- **Hai báo nhầm của phép đo focus mới, đã sửa trong cổng:**
  - Công tắc tuỳ biến: nay nhìn vào `span` hoặc nhãn thay thế.
  - Hiệu ứng đang chạy: nay đợi hiệu ứng xong, tối đa 600ms.
- **Báo lỗi shadow DOM cho Impeccable**, việc còn lại thứ hai:
  - Đã tái hiện với bản 4.8.1 và soạn issue (pbakaus/impeccable#1360; bản nháp gỡ 26/12/2026 vì engine đã sửa).
  - **Chưa gửi**, vì gửi lên GitHub là việc công khai, cần chủ duyệt.

## 09/11/2026: chủ đồng ý gửi báo lỗi và thêm quy tắc dẫn đường vào CLAUDE.md toàn cục

- `~/.claude/CLAUDE.md`, mục "Giao diện", có thêm đoạn: quy trình phức tạp đến mấy cũng phải dễ như phần hướng dẫn trong game. Trước khi dựng, lập bản đồ tác vụ và gắn mỗi chỗ dễ lúng túng với một mẫu dẫn đường; không dùng tour mở đầu; báo cáo phải nêu bản đồ này.
- Báo lỗi Impeccable: lệnh `gh issue create` bị bộ phân loại của chế độ tự động chặn (tạo nội dung công khai). Chủ tự chạy lệnh gửi.

## 09/11/2026: gộp phụ thuộc để chạy độc lập, đóng gói thành plugin (0.2.0)

Chủ hỏi có nên đóng gói và gộp các phụ thuộc vào dự án để nó chạy độc lập không. Trả lời: **có, nhưng chọn lọc**. Gộp những gì design-kit tự sở hữu, hoặc nhỏ và ít thay đổi. Những thứ là sản phẩm riêng, nặng, hoặc đổi thường xuyên thì ghim phiên bản và tải khi cần. Chủ bấm "Làm ở đây".

| Thành phần | Đã làm |
| --- | --- |
| Script màu | `colorjs.io` chuyển sang dependencies. Thêm lệnh `design-kit doi-mau` và `kiem-mau`, cả hai dùng chung lõi `scripts/doi-mau-lib.mjs`. Đầu ra trùng khớp từng byte với bản cũ ở 3 phép thử. |
| Đường dẫn cứng | Skill không còn ghi `D:\code`. Muốn biết đường dẫn thì hỏi `design-kit`. |
| Font | `tokens/fonts-local.css` cùng 16 tệp woff2 (414 KB, giấy phép OFL), sinh bằng `npm run fonts`. Khối mẫu và fixture chuyển sang bản tự host. |
| Bằng chứng | `docs/nguon.md` xuất từ kho tri thức: 28 nguồn, 36 luận điểm. |
| Lint DESIGN.md | `@google/design.md` thành devDependency, chạy bằng `npm run lint:design`. |
| Trình duyệt | Không gộp. Thêm đường lùi: Chromium của Playwright. |
| Engine Impeccable | Không gộp. Ghim bản và sha256 (0.1.19, từ 19/11/2026 là 0.1.27); `design-kit setup` tải khi thiếu. Đã thử tải thật, sha256 khớp. |
| Skill khác | Không gộp. |
| Plugin | `.claude-plugin/` gồm plugin và marketplace. Có `skills/design-kit/` và hook `hooks/nhac-giao-dien.mjs`: nhắc khi sửa tệp giao diện, chặn "báo xong" một lần nếu chưa chạy cổng. `claude plugin validate` đạt. |
| Gói npm | Thêm trường `files`, vì `.gitignore` sẽ làm rơi `dist/`. Đã thử cài từ gói ra một thư mục tạm: `design-kit`, `doi-mau` và `check` đều chạy. |
| CI | `.woodpecker/ci.yaml` dùng image Playwright 1.65.0, gồm check, token, lint, setup và cổng ba hướng. **Chưa chạy lần nào**: chủ phải Enable repo trong Woodpecker. |

Đã thử thêm cách cài toàn cục từ git (`npm install -g git+file://…`): **hỏng**. Lệnh `npm install` mà npm chạy bên trong bản clone thừa hưởng chế độ global, nên `prepare` không có `tsup`. Đổi hướng dẫn cài sang: clone, `npm ci`, `npm install -g .`. Đã thử trên một bản clone sạch: `--version`, `setup`, `kiem-mau` đều chạy.

## 10/11/2026: cài plugin trên PC1

Chủ bấm "Cài plugin".

- Thêm marketplace thư mục: `claude plugin marketplace add D:/code/design-kit`. Cài `design-kit@design-kit` ở phạm vi người dùng.
- `claude plugin details` thấy 1 skill và 2 hook (PostToolUse, Stop). Chi phí thường trực khoảng 406 token, bằng phần mô tả skill trước đây.
- Đã gỡ junction `~/.claude/skills/design-kit` để skill không bị nạp hai lần.
- Thử từ đầu đến cuối bằng một phiên `claude -p` (Haiku) trong thư mục tạm, cho nó ghi một tệp HTML:
  - phiên nhận lời nhắc chạy `design-kit check … --strict` và lập bản đồ tác vụ;
  - khi phiên định dừng, hook Stop chặn lại để chạy cổng.
- Khi repo đã lên GitHub, có thể đổi marketplace sang `ngoviet/design-kit` cho máy khác. PC1 giữ marketplace thư mục để sửa là có hiệu lực ngay.

## 10/11/2026: chuyển public, README theo readme-axi, phát hành 0.2.0

Chủ yêu cầu: "chuyển thành repo public đi, viết readme-axi, tạo release".

- **Rà trước khi public.** gitleaks quét cả 20 commit: không có bí mật. Có IP `192.168.1.x` trong khối mẫu: là dữ liệu mẫu, giữ. Trang A/B trong `eval/` có khoảng 30 số điện thoại và vài email do mô hình tự bịa làm dữ liệu mẫu (có thể trùng người thật, như mọi dữ liệu mẫu): giữ nguyên, vì đó là bản ghi đã được chấm, sửa vào là làm sai lệch bằng chứng. Viết lại lịch sử cũng không xoá được, vì PR #1 giữ tham chiếu `refs/pull/1/head` mà GitHub không cho xoá.
- **CI.** Repo public không chạy Woodpecker (PR từ fork lạ sẽ chạy trên máy chủ riêng): đã tắt repo trong Woodpecker (gỡ webhook, giữ lịch sử pipeline) và gỡ `.woodpecker/`. CI chuyển sang GitHub Actions (miễn phí cho repo public), cùng các bước và cùng image Playwright 1.65.0.
- **README.** Theo chuẩn readme-axi của `ngoviet/.github`, loại `tool`: `README.md` tiếng Anh, `README.vi.md` tiếng Việt, khối ủng hộ dùng chung, mục Giấy phép. Phần "Trạng thái" cũ chuyển sang `docs/nhat-ky.md`.
- **Skill.** Bỏ các câu riêng cho máy chủ dự án (Folio trên PC1, "the owner"), vì người khác cũng cài plugin này.
- **Giấy phép.** MIT, như các repo AXI public khác. Font theo SIL OFL, khối React dùng shadcn/ui (MIT).
- **Phát hành.** Không đưa lên npm registry (giống imp-axi): release GitHub kèm `design-kit-0.2.0.tgz` và `.sha256`, cài bằng `npm install -g <url>`.

## 10/11/2026: trang trắng không còn qua cổng (`render`, `errors`)

Gặp khi kiểm lan-topo-card bằng design-kit: lần chạy đầu cổng báo "pass: 3 pages, 0 findings", ảnh chụp là một màn tối. Card đợi `ha-card` 3 s rồi mới tải Lit từ CDN; cổng đo ngay lúc mạng rảnh nên trang chưa có gì, và trang không có gì thì không phép đo nào trượt. Chủ bấm "Sửa ở đây".

- **`render` (cứng):** không có chữ, ảnh hay đồ hoạ nào nhìn thấy (đi xuyên shadow root). Trước khi kết luận, cổng đợi thêm tối đa 5 s cho nội dung đến muộn và ghi `content appeared N ms after the network went idle`. 5 s đủ cho trường hợp gốc (nội dung hiện sau 2,96 s); trang trắng thật mất thêm 5 s mỗi lần render, chấp nhận được.
- **Custom element chưa định nghĩa (mềm, cùng `render`):** chỉ thẳng chỗ hỏng; ở trang preview gốc của lan-topo-card nó báo `ha-card`, đúng thứ trang chứa thiếu khiến card mất nền tối. Chỉ báo thẻ rỗng; thẻ chưa đăng ký mà có con (`app-root` của Angular, thẻ chỉ để gắn style) chỉ được ghi chú, vì trang vẫn hiện đủ.
- **`errors` (cứng):** `pageerror` (lỗi script chưa bắt), script/stylesheet trả ≥ 400 hoặc yêu cầu hỏng. Bỏ `ERR_ABORTED` (yêu cầu bị huỷ khi trang tự điều hướng) và console.error (favicon 404 gây nhiễu, đã thấy trong lúc dò).
- Cách sửa theo "tái hiện trước": fixture `test/fixtures/trong.html` (script 404 + lỗi ném ra, trang trắng) và `cham.html` (chữ 10px đến sau 1,5 s); hai test đỏ trên mã cũ, xanh sau khi sửa.

## 14–15/11/2026: tối ưu đợt 2, chủ chọn gói nền

Chủ yêu cầu "tìm kiếm thêm trên mạng để tối ưu design-kit". Năm agent tìm song song theo bảy câu hỏi con; 44 nguồn mới
và 41 luận điểm vào kho tri thức (s29–s72, c37–c77, xem `docs/nguon.md`). Mỗi ý tưởng được thử trên 51 trang của kit
(39 trang khối mẫu, 12 trang A/B) trước khi đề xuất. Báo cáo 22 đề xuất ở `.folio/toi-uu-dot-2.html`; chủ chọn **gói
nền, 10 mục**.

| Mã | Đã làm | Số đo |
| --- | --- | --- |
| P22 | `long-form` không đếm ô tích, ô chọn đang ẩn | trang báo cáo đợt 2 từng bị báo 23 ô khi danh sách 22 ô tích đang đóng |
| P14 | sàn `axe-core` 4.14.0, `playwright-core` 1.65.1, image CI theo | bản trước 4.14.0 bỏ qua lặng lẽ tương phản với màu OKLCH có `none` |
| P6 | chờ theo tín hiệu thật thay cho `networkidle` + 300 ms | cổng 13 khối × 3 hướng: 144,9 s còn 120,0 s, phát hiện trùng từng dòng; một trang 9,0 s còn 5,85 s |
| P4 | `focus` báo vòng mất trong chế độ màu ép buộc, đo thật bằng `forcedColors: active` | lỗi thật ở cả 4 khối React (shadcn `outline-none`), đã đổi sang `outline-hidden` |
| P2 | `viewport` (cứng): mở trang một lần với `isMobile` | trang thiếu thẻ từng qua cổng với 0 phát hiện; trên máy thật chữ 16px hiện 6,4px |
| P3 | `input-zoom` (mềm): ô gõ chữ nhỏ ở khổ điện thoại | 3/12 trang A/B; quy tắc: dưới 16px thì báo, trừ ô `disabled` (mục dưới) |
| P1 | khổ 320 đo đủ, Impeccable thêm ở 320, `text-covered` (mềm), sửa khối hero | hero hiện "Camer", "23/2" ở 320–360px; nguyên nhân: `<figure>` còn lề mặc định 40px |
| P10 | hook Stop thấy tệp giao diện sửa qua shell, đòi kiểm đúng trang | thử trên transcript thật của phiên: không báo thừa |
| P9 | SKILL.md: mục Rules lên đầu, bẫy sang `skills/design-kit/reference/traps.md` | khoảng 8,2 nghìn còn 5 nghìn token mỗi lần gọi (ước lượng của Claude Code) |
| P15 | `docs/nguon.md`, `docs/tieu-chi.md`, README hai bản, mục này | — |

Cổng sau gói nền: 130,4 s cho 13 khối HTML × 3 hướng kèm trạng thái (thêm Impeccable và mọi phép đo ở 320 làm chậm lại
10 s so với sau P6, vẫn nhanh hơn bản đầu 144,9 s). Cổng toàn bộ theo CLAUDE.md (HTML và React, 105 trang và trạng
thái): đạt, 0 lỗi cứng, 193 s; các trạng thái mở bằng URL (`mo=1`, `lan-dau=1`, `buoc=2..5`) cũng đạt. Còn 22 phát
hiện mềm có lý do: 17 `standalone` (khối liên kết token theo đường dẫn) và 5 straggler của Impeccable (3 mới ở 320,
cùng loại với 2 cái đã có; khối đã dùng `text-wrap: pretty`). 53 test đạt hai lượt liền.

Ba việc **không làm**, kèm lý do:

- **Cho mô hình chấm ảnh chụp làm cổng.** VLM chấm "hoàn hảo" 14/15 hình hỏng bố cục (c59), chỉ nhận ra 40,7% thay
  đổi CSS nhỏ (c60). Mô hình hợp với việc xếp hạng các phương án khác nhau rõ trên nhiều ảnh chụp (c61); việc đó
  vẫn để người duyệt.
- **Phép đo định dạng số, ngày kiểu Việt.** 0/12 trang A/B viết sai (dấu chấm nhóm nghìn, dấu phẩy thập phân, ngày
  trước tháng đều đúng sẵn).
- **Tự viết lại luật dấu khuôn mẫu của chữ.** Nhãn viết hoa trên tiêu đề đã có luật Impeccable; mũi tên cuối nút gặp 0
  trang. Việc đúng là nâng ghim Impeccable (P13, ngoài gói nền, cần chủ đồng ý tải tệp chạy).

**Quy tắc ngưỡng `input-zoom` (15/11/2026, chủ giao em viết).** Dưới 16px thì báo; ô `disabled` bỏ qua vì không nhận
focus; ô `readonly` vẫn tính vì chạm vào vẫn nhận focus và WebKit vẫn đi tới bước phóng to (WKContentViewInteraction.mm,
chưa thử trên máy thật). Đính chính báo cáo đợt 2: câu "WebKit phóng to từ khoảng 14,5px trở xuống" chỉ đúng cho bản
iOS tương lai. Blame dòng mã cho thấy quy tắc bỏ qua khi đổi dưới 10% mới vào nhánh main ngày 13/11/2026 (commit
b2bcd4fa11, lỗi của bsky.app; c78), chưa có trong bản iOS nào đã phát hành, nên mọi iPhone đang dùng đều phóng to ô
dưới 16px.

Còn mở: các mục P5, P7, P8, P11–P13, P16–P21 trong báo cáo chưa làm.

## 18/11/2026: chấm điểm logo, icon, ký hiệu và hình minh hoạ (`check-image`)

Chủ yêu cầu thêm tính năng "chấm điểm được logo, ảnh vẽ, các biểu tượng, các ký hiệu". Một agent tìm nguồn song song
(43 nguồn, 51 luận điểm: s74–s116, c79–c129); bộ tiêu chí ở `docs/tieu-chi.md`, mục "Hình".

- **Điểm từ số đo, không từ mô hình nhìn ảnh.** Giữ quyết định đợt 2 (VLM chấm perfect hình hỏng, c59–c61). Phần
  máy không đo được (ý nghĩa, độ dễ nhận ra, hợp thương hiệu) để người xem trên tờ soát.
- **Lệnh riêng, không gộp vào `check`.** Đầu vào là tệp hình chứ không phải trang; kết quả là điểm 0–100 theo tiêu
  chí kèm phát hiện cứng/mềm như cổng. Lỗi cứng giữ điểm ≤ 49 để "hỏng" không thể là "khá".
- **Không thêm gói phụ thuộc.** Trình duyệt sẵn có giải mã và vẽ mọi định dạng (kể cả SVG ở đúng cỡ); mọi phép đo là
  hàm thuần trên điểm ảnh (`src/image/`), test được không cần trình duyệt.
- **Chi tiết mất đo theo đường viền, không theo diện tích.** Đo theo diện tích, hai vòng nét 0,6 của logo mẫu chỉ là
  7% dù biến mất hẳn ở 32 px. Đo theo viền thì mép hình tròn bị "bào" một lớp do rời rạc hoá (icon Lucide báo 17%),
  nên bỏ mảnh mỏng hơn 2 điểm tham chiếu; mũi nhọn (cánh sao, đầu lá) chỉ bị tròn đi nên bỏ theo hình học: diện tích /
  (cạnh nối)² < 2. Sau đó Lucide về 99% dưới 1%, nét 0,5 px vẫn 100%.
- **Logo không chấm độ phức tạp, số màu chỉ trọng số 5.** Nghiên cứu không cho mức tối ưu (c79–c81) và không có
  chuẩn số màu cho logo; logo được miễn tương phản WCAG (c104), nên "không nổi trên nền" là mềm với logo, cứng với icon.
- **Bộ icon theo thư mục.** Truyền hai thư mục thì thành hai bộ, không trộn. Độ đậm tự nhiên của Lucide dao động 0,46–
  1,37 lần trung vị, nên chỉ báo khi ngoài 0,4–2 lần.

Thử trên hình mẫu (`test/fixtures/hinh/`): logo tốt 95, logo cố ý mắc lỗi 39, ảnh minh hoạ sắc 96, cùng ảnh phóng to
54; 134 icon Lucide chạy thật trung bình 100, độ đồng bộ 99, 0,13 s mỗi icon.

Thử trên 14 logo, icon thật trong `D:\code`: icon thương hiệu Home Assistant 98–100 sau khi thêm chế độ ô gạch; tìm ra
`codex-chatgpt-web/launcher/assets/icon.svg` không hiện logo (vùng `filter` theo `userSpaceOnUse` bị `scale(28)` đẩy ra
ngoài).

Chủ chọn trên trang Folio (18/11/2026): mở PR, sửa icon đó, thêm hook nhắc, commit nguồn vào research-hub. Hook chỉ
xét tên tệp và thư mục chứa nó (logo, icon, favicon, brand, ký hiệu, minh hoạ…), không xét cả đường dẫn, để ảnh chụp
màn hình hay ảnh trong repo tên "brand-site" không bị đòi chấm. Lúc làm hook lộ thêm một lỗi cũ: mẫu `check` kèm ranh
giới từ khớp cả `check-image`, nên một lần chấm hình từng được tính như đã chạy cổng trang; mẫu mới đòi `check` không
có chữ hay dấu gạch theo sau.

## 19/11/2026: rà soát đợt 3, đổi khổ tại chỗ (P7), `--sweep` (P5)

Chủ yêu cầu rà soát, sửa lỗi, test lại, và nghiên cứu thêm chức năng hay đổi cấu trúc để nhanh và chính xác hơn.

- **Rà lỗi bằng hai agent đọc mã độc lập**, mỗi phát hiện phải có test đỏ trên mã cũ rồi xanh trên mã mới. 25 lỗi được
  báo, 20 lỗi đã sửa kèm test (danh sách trong CHANGELOG, mục Unreleased). Lỗi nặng nhất: `check-mod --shots <thư mục>`
  xoá cả thư mục được chỉ định; trên Windows, `claude.cmd` làm `check-mod` báo "pass" mà không test nào chạy; một trang
  hỏng (CSP, 404) làm hỏng cả lượt kiểm nhiều trang.
- **P7, đổi khổ tại chỗ**, kèm tự kiểm như báo cáo đợt 2 đề xuất: trang đầu nạp một lần ở khổ rộng nhất, đổi khổ và
  chế độ màu ngay trên trang; một lần nạp mới ở khổ hẹp có đo focus phải cho đúng dấu vân bố cục và màu, lệch thì đo
  lại kiểu cũ. Trạng thái sau thao tác chỉ đổi chế độ màu (đổi khổ làm con trỏ chuột rơi vào phần tử khác). Cổng toàn
  bộ 105 trang: 132 s, `--fresh` 178 s, phán quyết và mọi phát hiện trùng hệt, 0 trang phải quay về cách cũ.
  Reviewer độc lập (phiên sạch) dựng 4 trang qua mù bản tự kiểm đầu (chỉ so ở 390): lỗi script chỉ khi nạp hẹp, nền
  body chuyển động làm dấu vân gần rỗng, `--viewports 320,1280` không kiểm đổi khổ, trang giữ trạng thái từ khổ hẹp khi
  đo bản tối ở 1280. Bản sửa so ở khổ hẹp nhất, ở khổ focus hẹp (đổi khổ lên từ trang kiểm), và ở khổ rộng nhất sau
  khi đã đi qua các khổ hẹp; báo lỗi script của trang kiểm; dấu vân giữ hình học của phần tử chạy hiệu ứng màu, chỉ
  bỏ cây con của hiệu ứng hình học, và không tin dấu vân khi phần bị bỏ lớn hơn phần còn lại. 4 trang đó thành test.
  Giới hạn còn lại: khổ giữa (khác hẹp nhất, khác khổ focus, khác rộng nhất) không có so riêng.
- **P5, `--sweep`**, tắt mặc định: đo tràn ngang ở 8 khổ trung gian trên trang đang mở, khoảng 0,1 giây mỗi khổ.
- **Không làm trong đợt này, để chủ chọn** (báo cáo Folio của đợt 3, để ngoài git): nâng axe-core 4.14.1 và engine
  Impeccable 0.1.27 (tải tệp chạy mới), các phép đo mềm mới từ nghiên cứu (nút dừng cho hiệu ứng trên 5 giây theo WCAG
  2.2.2, chữ hiện dần khi cuộn mà không bao giờ hiện, thẻ `best-practice` của axe ở mức mềm), lỗi hook còn lại (mẫu
  `SKIP` so đường dẫn tuyệt đối, chữ nhắc lệnh trong `grep` tính như đã chạy cổng), bản `data:` URL chưa đợi nội dung
  đến muộn, cờ `--fields` không lệnh nào dùng.

## 24/11/2026: nhập nghiên cứu (149 quy tắc mở rộng, bộ UX, kiểm đa màn hình, bộ màu)

Chủ hỏi "các tri thức từ nghiên cứu có được cập nhật vào design-kit không". Làm trong worktree riêng, từ `origin/main`.

- **Bảng tiêu chí chỉ ghi thứ cổng đo thật.** 159 dòng của bộ mở rộng được xét từng dòng: có nguồn đã đối chiếu mà chưa có phép đo thì
  vào mục riêng với cổng "người"; chỉ là quy ước hay nguồn từ trí nhớ thì không nhập (danh sách mã ở cuối mục đó). Lý do: bảng cũ có
  những ngưỡng không ai đo (44 px, tương phản phi chữ trên trang) mà vẫn ghi cứng.
- **Mười tám nguồn "từ trí nhớ":** 12 đọc thật (câu trích khớp trang gốc), 1 đã có trong kho (c47), 5 để ngoài (N112–N116).
- **Phép đo mới đều mềm**, kể cả thứ nghiên cứu đề nghị cứng (NFC, chữ Hán, tự phát tiếng, xin quyền): qua hai đợt 0 báo oan mới xét lên cứng.
- **Khổ thiết bị là hồ sơ, không đổi mặc định**, để trang đang đạt không đổi kết quả. Cổng toàn bộ 105 trang trước và sau: phán quyết và mọi
  phát hiện cũ trùng hệt. Thời gian đo xen kẽ hai vòng trên cùng máy (117 trang, máy đang bận): bản cũ 202 và 209 s, bản mới 208 và 212 s
  (chậm hơn 1–3%); `--profile devices` bằng 1,3 lần mặc định (279 so với 215 s).
- **Ba báo oan tìm thấy khi chạy trên khối mẫu, đã sửa trong phép đo:** `text-zoom` đo giữa `transition: all` (11 phát hiện giả), `sticky`
  đo menu vừa mở (6), `touch` bỏ sót nhãn của nút `role="checkbox"`. Thêm một lỗi do test cũ bắt: vòng `auto` của ô tích trong suốt.
- **Người soát độc lập** (phiên sạch): 13 phát hiện, 0 cứng, sửa hết; 36 đột biến thì 17 còn xanh. Sau khi thêm test, chạy lại 21 đột biến: 20 đỏ,
  1 xanh là đột biến tương đương (bỏ trả cỡ chữ: `cdp.detach()` tự trả). Chạy từng trang một thì chậm hơn khoảng một phần ba (33,6 → 45,1 s cho 26
  trang nhỏ); cổng toàn bộ chạy 6 việc song song chỉ chậm 1–3%.
- **Trùng một phần với công cụ có sẵn** (thấy khi khảo sát, sau khi đã viết): axe `no-autoplay-audio`, `css-orientation-lock`; Lighthouse
  `geolocation-on-start`, `notification-on-start`. Phần thêm của kit: `play()` từ script, Web Audio, đọc máy, micro, push, manifest.
- **`motion` nới theo chuẩn:** chỉ cho qua độ mờ và màu; mọi thứ khác vẫn cứng (2.3.3 là AAA, cơ sở AA là 2.2.2). Bản đầu dùng danh sách cấm
  và sót background-size, stroke-dashoffset: hai trang có chuyển động thật từ trượt thành đạt, người soát bắt được.
- **Focus mất hẳn vẫn mềm**, dù là trượt 2.4.7 AA: phép đo chỉ đọc outline và box-shadow. Muốn lên cứng phải so kiểu trước và sau khi focus.
- **CLS "cộng dồn qua các khổ" không tái hiện** trên bản này (đọc ở lượt render đầu, trước khi đổi khổ): giữ phép đo, ghi rõ cách đo.
- **Bộ màu:** chủ muốn tích hợp vào kit vì mọi app có nhiều bộ cho người dùng chọn. Chín bộ sinh từ hạt giống; bản Node cho đúng 391/391 mã màu
  của bản Python đang chạy thật. Neon tối chép nguyên văn. Bảng gốc MIT giữ thông báo bản quyền.
- **Không có mức kích thước riêng cho trẻ 6 tuổi:** chủ bỏ ngày 24/11/2026.
- **Công cụ có sẵn:** chủ muốn khảo sát trước khi viết thêm phép đo, và chốt học để bổ sung chứ không thay design-kit. Năm nhóm phép đo này viết
  xong trước lời dặn đó; từ đây dừng viết phép đo mới tới khi có bảng khảo sát.

Chủ quyết cùng ngày (trang khảo sát 56 công cụ, và trong phiên): giãn dòng tiêu đề xuống mềm; WebKit là cờ tuỳ chọn; Hoàn tác đặt cạnh chỗ vừa đổi,
khối `thong-bao` giữ cho việc xoá; nâng đích chạm khối mẫu lên 44 px khi máy có chạm; so kiểu trước và sau focus rồi mới xét lên cứng; giữ `motion`
đã sửa; lấy mười mục K1–K6, K8, K9, K14, K16.

### Đợt hai cùng ngày: học từ công cụ khác để bổ sung

Chủ chốt: học để bổ sung, không thay design-kit. Nguồn học chính là renderlint (MIT): nội dung kéo dài, tương phản từ điểm ảnh, lái bàn phím, cách báo.

- **Bốn agent dựng song song, mỗi agent một bộ tệp; một người nối vào `check.ts`.** Mỗi mô-đun có trang sai, trang đúng và đột biến riêng.
- **Phép đo mới tìm ra năm lỗi thật trong chính khối mẫu**, đã sửa: `thanh-ben` thiếu liên kết bỏ qua; mục đang chọn mất dấu trong màu ép buộc ở
  `dau-trang`, `thanh-ben`, `bo-loc`; tên dài bị cắt ở `bang-du-lieu` (390 px); nút React dùng `transition: all`. Đó cũng là một nguồn của 11 báo oan
  `text-zoom` hồi chiều.
- **Một báo oan của phép đo mới, đã sửa:** `contrast-more` coi khối `@media` của bộ màu không được chọn là lời hứa của trang.
- **Kết quả trên khối mẫu:** 117 trang và trạng thái, mọi phép đo mới 0 phát hiện (mặc định và `--profile devices`). Thời gian đo xen kẽ: bản cũ 146
  và 159 s, bản mới 165 và 170 s (chậm hơn khoảng 10%).
- **Bộ màu:** màu nhấn sáng (vàng, chanh, bạc hà) giữ nguyên với chữ đậm thay vì bị kéo tối; cam vẫn chữ trắng vì chữ đậm chỉ đạt Lc 50. Bản tương phản
  cao cho chín bộ; ba hướng chưa có vì token của hướng giữ nguyên.
- **Mã phát hiện bỏ số trước khi băm**, nên "14,2px" thành "14,4px" vẫn là một lỗi; riêng bộ chọn axe ghi ở đầu chi tiết thì giữ nguyên, vì đó là chỗ
  bị lỗi chứ không phải số đo. Lượt so chỉ tính trang có ở cả hai lượt, cùng bộ khổ, chế độ màu và cùng lựa chọn (quét khổ, số điểm dừng Tab, mức chạm, engine).
- **Người soát độc lập lượt hai:** 11 phát hiện, 0 cứng, nhưng năm chỗ của phần so với lượt trước và `--recheck` có thể nói "đã sửa" khi chưa đo lại:
  hai lỗi axe chung một mã, đo lại khổ quét mà không quét, đổi cờ giữa hai lượt, trang hay phép đo không chạy, và trang có service worker được lấy từ
  bộ đệm. Đã sửa hết; nay đo lại ra "not measured" khi không đo, và từ chối khi cờ khác lượt trước. Ảnh đánh số chụp sau mọi phép đo và xoá ảnh cũ.
  Chạy lại chín đột biến còn xanh của lượt soát cùng mười bảy đột biến cho phần vừa sửa: 25 đỏ, 1 xanh tương đương (gỡ lớp phủ ảnh đánh số, vì ảnh
  chụp cuối và trang được nạp lại ngay sau).
- **Chưa làm:** logo quá to trong ngăn kéo của `thanh-ben` (lỗi có sẵn, đổi giao diện máy chuột nên để riêng); WebKit chưa cài trên PC1 nên chưa chạy thật.

## 25/11/2026: soát toàn dự án, sửa lỗi

Chủ yêu cầu "kiểm tra lại toàn bộ dự án, fix bugs, fix lint". Lúc nhận: tsc, eslint sạch, 435 test đạt, cổng 117 trang 0 cứng; nên phần lint không có gì phải sửa
ngoài một tham số thừa, phần lỗi đến từ sáu lượt soát độc lập theo vùng (khoảng 55 phát hiện đã tái hiện). Danh sách đã sửa: `CHANGELOG.md`.

- **Mỗi lỗi có test đỏ trước khi sửa**; không thêm phép đo, không đổi ngưỡng. Cổng trên khối mẫu trước và sau: cùng 23 phát hiện mềm, 0 cứng.
- **Hai chỗ cứng chặt hơn, theo đúng luật đã có:** `text-min` đo chữ SVG theo bề dày dòng chữ trên màn (47 trang thật trong D:\code: 0 đổi, đo trước khi chỉnh thêm cho chữ nghiêng), và `check-mod`
  coi mod có `ui.render` mà không vẽ được cây nào là lỗi `mount` (trước là "pass" với 0 cây).
- **Để lại có lý do:** phím Tab của chính cổng làm `autoplay`/`permission` ngừng ghi từ lúc đó (sửa theo gợi ý thì báo oan trang mở khoá tiếng ở phím đầu);
  `vh-full` khi `100dvh` bị `100vh` đè ở cùng số px (phải tính cascade); `offline` với worker đăng ký sau khi trang chính đã đo xong (chờ thì chậm mọi trang);
  hình dưới 50% độ mờ vẫn là `empty`, chỉ sửa câu báo; hook không tính lệnh nằm trong chuỗi (`bash -lc "…"`).
- **Người soát độc lập bản sửa:** 0 chặn, 1 nên sửa (hook Stop quá 10 s ở phiên nặng, đã sửa), mấy mục nhẹ đã sửa; 50 đột biến, 42 đỏ, 2 tương đương, 6 sống;
  đã thêm test, chạy lại cả 6 đều đỏ.
- **`hookTimeout` của vitest 60 s:** 18 tệp cùng mở trình duyệt thì đóng trình duyệt có lúc quá 10 s mặc định (chạy riêng 9 s cả hai tệp, 3/3 lượt xanh).

### Soát nốt cùng ngày

Chủ bảo làm tiếp: xử lý các nghi ngờ chưa ai tái hiện và các mục để lại ở trên. Cụm cổng: 9/9 mục tái hiện được và đã sửa; cụm lệnh: phần còn lại bác
kèm phép thử. Cổng khối mẫu trước và sau: cùng 23 phát hiện mềm, 0 cứng.

- **`vh-full` ở cùng số px (trước để lại) nay làm được** mà không tự tính cascade: đổi tạm khai báo dvh sang `auto`/`none`, xem giá trị đã tính có đổi không,
  trả lại ngay. Không thử với thuộc tính `style`, `allow-discrete`, `interpolate-size`.
- **Bác:** `fetch` tải engine không hạn giờ (undici tự ngắt sau 305 s im lặng, đo trên Node 24); `test.skip`, `test.only`, `beforeEach` trong bộ test mod (Claude
  Code 2.1.332 chỉ có `describe`, `expect`, `mock`, `test`, `tier`); `borderTop`, `overflowY`, tra prototype ở khoảng cách (engine từ chối cây trước).
- **Vẫn để lại:** phím Tab của cổng và `offline` muộn (lý do ở trên); lượt test mod hết giờ chỉ ra ghi chú, status vẫn có thể "pass"; Linux: tiến trình cháu giữ
  ống khi hết giờ (suy luận từ mã); `theme-color` với body gradient, `@media` lồng trong luật ở `contrast-more` (đọc mã, chưa tái hiện).
- **Phát hiện `steps` chập chờn:** một lượt cổng lúc máy bận có 2 lỗi cứng ở `thanh-ben #ngan-keo` khổ 320 (hết 5 s chờ bấm), các lượt sau sạch; chưa chứng minh là do tải.

## 13/12/2026: phủ màn từ 320p tới 8K

Chủ yêu cầu rà toàn dự án và mở rộng cho màn từ 8K xuống 320p. Hiểu "320p" là cả rộng 320 px (dọc) lẫn cao 320 px (ngang 480×320, 568×320), "8K" là
7680×4320 điểm CSS ở tỉ lệ 100%. Đo trước khi sửa: không khối nào tràn ngang; hỏng ở hai đầu theo cách khác: ở 4K cột nội dung chỉ chiếm 11–63% bề rộng
với chữ 16–18 px, ở 8K còn 5–57%; ở 480×320 hộp xoá mất nút "Giữ lại", mục lục bài viết chiếm cả màn đầu, thông báo che nút đang focus, mà cổng vẫn đạt.

- **Phóng bằng cỡ chữ gốc, không bằng breakpoint mới:** mọi độ dài của token và khối đổi sang rem, một luật duy nhất trên 2560×1440, tính theo cạnh dài so với
  2560 và cạnh ngắn so với 1440 nên màn 4K đặt dọc (2160×3840) cũng phóng, còn màn siêu rộng 3440×1440 thì không. Màn tới 2560×1440, nằm ngang hay
  dọc, không đổi (20/21 ảnh 1920×1080 trước và sau trùng từng điểm; ảnh khác là dấu gập của mục lục). Đường 1px, bóng đổ, bán kính viên thuốc và điều kiện
  `@media` giữ px.
- **`25% +` trong clamp:** phần cỡ chữ theo người dùng và theo phóng trình duyệt; trần 250% để phóng 500% từ 8K vẫn đạt 200% so với trước khi phóng.
- **Màn thấp `max-height: 30rem`:** giảm khoảng cách lớn và hai cỡ chữ to nhất; hộp thoại giới hạn chiều cao và giữ hàng nút dính đáy.
- **Hai phép đo mới đều mềm** (`screen-scale`, `dialog-fit`): ngưỡng là quy ước, chưa đủ cơ sở để chặn cứng.
- **Không đổi `check-mod`** (cột terminal 40–200): mod vẽ trong app, không theo khổ màn hình này.
- **Chưa kiểm trên máy thật** 4K, 8K hay 320p: đo bằng Edge ở khổ tương ứng. Tỉ lệ 100% trên 4K/8K là trường hợp xấu nhất; hệ điều hành phóng 150–300%
  đưa phần lớn máy thật về dải đã đo từ trước.

## 13/12/2026: font dự phòng chỉnh cỡ chống dịch bố cục

Phiên đo màn hình phát hiện trang Giấy dài nạp Google Fonts (`display=swap`) có CLS 0,153–0,176 ở khổ 1280: chữ vẽ trước bằng Segoe UI và Times New Roman,
hẹp hơn Be Vietnam Pro 8–9% và Literata 12–16%, nên khi font về thì tiêu đề, đoạn văn thêm dòng. Cách sửa: mỗi font web có một họ `"<font> Fallback"` là font máy
phóng bằng `size-adjust` và mang ascent, descent của font web (`ascent/descent/line-gap-override`), đặt ngay sau font web trong token.

- **Font máy nào:** Arial cho chữ không chân (Be Vietnam Pro, Bricolage Grotesque), Times New Roman cho Literata, Consolas cho JetBrains Mono. Không chọn Segoe UI
  dù nó là `system-ui` của Windows: Arial có trên Windows và macOS, còn Linux có Liberation Sans, ChromeOS có Arimo, đều trùng số đo với Arial (đo: cùng tỉ lệ tới
  4 chữ số, cùng ascent, descent), nên một bộ số dùng được cho mọi máy trong cùng một `@font-face`. Độ khớp ngắt dòng của Arial và Segoe UI ngang nhau (số đoạn đổi số
  dòng, Arial trước, Segoe UI sau: 10/240 và 7/240 ở độ đậm 400, 14/240 và 16–17/240 ở 500, 4/320 và 3–4/320 ở 600, 10/320 và 11/320 ở 700). Bỏ Cambria (chỉ có ở Windows, tỉ lệ nhảy ở cỡ 16px, Literata 600 với Cambria Bold lệch
  51/240 đoạn). Bỏ Arial Black cho Bricolage 800: thiếu 86 chữ Việt.
- **Mono chỉ có mặt cho Windows:** JetBrains Mono rộng 0,6em, Consolas 0,55em (109,13%); Liberation Mono, DejaVu Sans Mono, Menlo vốn đã 0,6em nên ngoài Windows
  chuỗi rơi về `monospace` mà không lệch bề rộng.
- **Đo trên chữ Việt của repo,** không trên bảng chữ Latin: văn xuôi từ README.vi.md và docs/ cho thân chữ, tiêu đề và câu ngắn cho chữ tiêu đề. Mỗi độ đậm của font
  web có một mặt dự phòng (cùng bộ độ đậm thì trình duyệt chọn mặt tương ứng; ví dụ `--weight-display: 650` lấy mặt 700 ở cả hai). Font có trục `opsz` đổi bề rộng
  theo cỡ: Literata gần như không (0,3% từ 14 tới 25px), Bricolage 800 đổi 3,7% từ 31 tới 61px, lấy size-adjust ở 49px nên hai đầu lệch khoảng 1,6%.
  Mẫu chữ đọc từ tài liệu hiện hành nên đo lại sau khi tài liệu đổi thì số trôi vài phần vạn (sau khi thêm hai mục quyết định ngày 13/12: size-adjust lệch tối
  đa 0,07%, đã kiểm là không do trang đo). Không ghi lại vì thế; chỉ chạy `--ghi` khi đổi font, độ đậm hay font máy.
- **Overrides chia cho size-adjust:** Chromium nhân cả ascent/descent-override với size-adjust. Đo lại sau khi chỉnh: ascent, descent, line gap của mặt dự phòng bằng
  đúng font web (0 chênh tới 4 chữ số), bề rộng lệch dưới 0,1%.
- **Khối nằm cuối `fonts.css` và `fonts-local.css`,** không ở `core.css`: dự án nạp tệp font nào cũng có khối. Lệnh `inline` giữ tệp font ở dạng liên kết, nên trang mở
  trong pane của app Claude vẫn không có font web lẫn mặt dự phòng, chuỗi rơi về Times New Roman, system-ui như trước. Một nguồn: `data/font-du-phong.json`, sinh bằng
  `scripts/sinh-font-du-phong.mjs`; `tai-font.mjs` giữ nguyên khối khi tải lại font.
- **Kết quả** (`check --no-cache`, ba lượt xen kẽ trước/sau, Edge 159 trên PC1): trang báo cáo Folio hướng Giấy nạp Google Fonts từ 0,153–0,163 xuống 0,003–0,037
  ở khổ 1280 và từ 0,305–0,308 xuống 0,002 ở khổ 390. Trang dài dựng từ docs/ (nạp qua `fonts.css`) từ 0,010–0,012 lên 0,027 ở 1280: khi bộ chữ `latin` của
  Be Vietnam Pro về trước bộ `vietnamese`, chữ Việt còn vẽ bằng mặt dự phòng và h1 thêm một dòng rồi bớt lại; ở 390 từ 0,020 xuống 0. CLS chỉ tính phần đang
  trên màn, nên con số thấp của bản trước là nhờ màn đầu tình cờ ngắt dòng giống nhau. Phép đo không phụ thuộc mạng (chặn font web, so với lúc font đã về): chiều
  cao trang lệch 721–1.605 px trước, 9–115 px sau. Phần lệch còn lại là chuỗi không ngắt được (URL dài), nơi tỉ lệ đo trên văn xuôi không khớp từng ký tự.
- **Chưa đo:** macOS (Arial, Times New Roman có sẵn, cùng bộ số đo); Android không có các font này nên mặt dự phòng không nạp và trang vẫn dịch như cũ.

## 13/12/2026: Chromium của Playwright mở không nắn chữ (CI, máy chủ)

Test font dự phòng (PR #21) trượt trên CI vì headless shell của Playwright, trình duyệt mà `launchBrowser` dùng khi không có Edge hay Chrome, nắn chữ hết cỡ
(hinting full): mỗi bước chữ làm tròn theo điểm ảnh. Cổng đo tràn, chữ bị cắt, độ dài dòng, chữ bị che, stress, phóng chữ, vùng chạm, thanh dính, CLS đều dựa vào
chỗ chữ xuống dòng, nên CI có thể báo khác máy người dùng.

- **Đo bố cục chữ** (`diag/dong-chu.mjs` trên nhánh tạm, đã xoá): 18 trang khối (14 HTML, 4 React) × 3 hướng × 4 khổ (320, 390, 768, 1280) = 216 lượt vẽ,
  4.680 phần tử chữ; mỗi phần tử ghi số dòng và bề rộng chữ. Mốc là Edge 159 trên PC1; Edge lần hai và Chrome 158 trên PC1 trùng mốc tuyệt đối (0 phần tử lệch).
  Image CI `mcr.microsoft.com/playwright:v1.65.1-noble`, Chromium 159.0.8154.6:

  | Chế độ | Phần tử đổi số dòng | Bề rộng chữ một dòng lệch Edge (trung vị / p90 / p99) | Lượt vẽ đổi chiều cao trang |
  |---|---|---|---|
  | `chromium.launch()` (headless shell, mặc định) | 30 (0,64%) | 1,28% / 4,76% / 4,79% | 17/216, tổng 708 px |
  | `--font-render-hinting=none` | 1 (0,02%) | 0 / 0 / 1,59% | 0 |
  | `--font-render-hinting=slight` | 1 | 0 / 0 / 1,59% | 0 |
  | `--font-render-hinting=medium` | 27 (0,58%) | 1,25% / 4,76% / 4,79% | 14/216, tổng 552 px |
  | `channel: "chromium"` (headless mới), có hay không `slight` | 1 | 0 / 0 / 1,59% | 0 |

  Phần còn lệch ở chế độ không nắn là font máy chứ không phải làm tròn: chữ `monospace` (Consolas trên Windows, WenQuanYi Zen Hei Mono trên Linux) và dấu gạch
  nối không ngắt U+2011 trong "Wi‑Fi", chữ mà Be Vietnam Pro không có nên mượn font máy.
- **Cổng mọi khối** (`check blocks/html blocks/react/dist --query dk=dem,dk=giay,dk=dam --strict --no-cache --no-shots`): cả ba chế độ trên CI và Edge trên PC1 đều
  `pass: 117 pages, 0 hard failures`, 18 `standalone` mềm như nhau. Khối được dựng có lề nên chưa khối nào nằm sát ngưỡng; chênh còn lại không do chế độ: một CLS
  mềm 0,199–0,201 ở `bai-viet` 1280 xuất hiện ở cả ba lượt CI, mỗi lượt một hướng khác (nhiễu thời gian nạp font), và 5 straggler của Impeccable chỉ có trên PC1
  vì trên CI engine Impeccable không chạy (xem dưới).
- **Chọn `--font-render-hinting=none`** (`FALLBACK_LAUNCH` trong `src/browser.ts`), không chọn headless mới: kết quả như nhau, nhưng headless mới cần bản Chromium
  đầy đủ (người cài `npx playwright install chromium --only-shell` không có) và chạy chậm hơn: vitest 405 s so với 558 s, cổng 176 s so với 236 s (mỗi chế độ một
  lượt CI, headless shell mặc định 436 s và 194 s). Cờ chỉ áp cho đường lùi; `DK_BROWSER` là trình duyệt người dùng tự chọn nên giữ nguyên.
- **Một test phải sửa fixture:** `#vua-khit` trong `test/fixtures/cat-chu.html` (ô ellipsis vừa khít, line-height 1,5, gọt móc dấu hỏi của "Ổ") trượt khi không nắn
  chữ. Đo bằng điểm ảnh (chụp khi `overflow: hidden` và khi `visible`, so từng điểm): ở 16px viền glyph chỉ vượt hộp dòng 0,75px; Edge gọt hai hàng (9 điểm), Linux
  không nắn một hàng mờ (4 điểm), headless shell hai hàng. Phép đo mực chữ dùng `measureText().actualBoundingBoxAscent`, số nguyên theo cách máy vẽ: Edge 20,
  Linux không nắn 19, headless shell 21, viền thật 18,75 (đo ở cỡ ×64). Dung sai 1px của phép đo nên Linux không báo. Không đổi phép đo: số nguyên đó đúng là số
  hàng điểm ảnh mực chiếm trên máy đang đo, và phóng cỡ để đo chính xác hơn thì sai với font có trục `opsz`. Fixture đổi sang 24px (vượt 1,1px): Edge gọt 11 điểm,
  Linux 5 điểm, cả hai đều báo, và test vẫn kiểm đúng điều nó muốn (báo "overflow hidden cắt dấu", không phải ellipsis).
- **Test mới** `test/browser.test.ts`: trong trình duyệt mà cổng dùng ở máy đang chạy, bề rộng một câu tiếng Việt ở cỡ thật bằng bề rộng ở cỡ ×10 chia 10, lệch
  dưới 0,1% (Be Vietnam Pro 14 và 16px, JetBrains Mono 14px, font không có trục `opsz`). Edge lệch dưới 0,001%, Chromium CI có cờ dưới 0,002%; headless shell
  mặc định 0,60%, 0,91% và 4,76% (bước chữ mono 8,4px làm tròn thành 8px), nên trượt.
- **Ngoài phạm vi, ghi lại:** engine Impeccable tự tìm trình duyệt (`IMPECCABLE_BROWSER`, `PUPPETEER_EXECUTABLE_PATH`, `CHROME_PATH`, đường cài Chrome, Edge,
  Brave), trong image CI không thấy cái nào, nên mọi luật Impeccable (cả luật cứng) chưa từng chạy trên CI dù bảng kiểm ghi `impeccable,hard,ok`.
  Đã sửa 14/12/2026 ở PR #24: cổng đưa engine bản Chromium đầy đủ của Playwright (engine tự mở với `--headless=new`, không nắn chữ như cờ ở trên).

## 22/12/2026: hệ design mới (đợt 4): công nghệ, phong cách, bộ màu

Chủ: "tối ưu lại toàn bộ design code và cập nhật những công nghệ mới, những style mới, những theme mới. Tóm lại là nó sẽ là một hệ thống design mới và
tối ưu hoàn toàn." Ba nhánh nghiên cứu (phong cách, công nghệ, bảng màu) chạy trước khi dựng; số đo dưới đây lấy cùng ngày.

### Ba trục độc lập

| Trục | Thuộc tính | Quyết định cái gì |
| --- | --- | --- |
| Hướng (6) | `data-dk` | hình khối, chữ, chất liệu, nhịp, màu mặc định |
| Bộ màu (20) | `data-chu-de` | chỉ màu; không đổi hình khối; bộ có font riêng mới đổi font tiêu đề |
| Sáng/tối, nhìn xa, giảm trong suốt | `data-theme`, `data-dk-xa`, `data-trong-suot` | điều kiện của người dùng |

- **Token chất liệu** (`--card-*`, `--pop-*`, `--bar-*`, `--btn-*`, `--r-btn`, `--bw`, `--ease-spring`…): khối chỉ gọi theo vai trò. Trước đó ba hướng
  cũ giống hệt nhau về hình khối, chỉ khác màu và font. Chuyển sang lớp này không đổi điểm ảnh nào của ba hướng cũ (168 ảnh).
- Khai báo ở cả `[data-dk]`: một vùng con mang hướng khác thì mang trọn hình khối của hướng đó.

### Ba hướng mới, và vì sao không theo bản nháp đầu

- **Kính**: bản nháp phủ kính lên mọi thẻ trên nền đốm màu. Bỏ: Apple ("Don't use Liquid Glass in the content layer") và Microsoft (acrylic cho mặt tạm)
  đều giới hạn ở lớp nổi; "thẻ kính trên nền gradient" lại nằm trong danh sách dấu hiệu giao diện do máy sinh. Nay nội dung đặc, kính chỉ ở `.bar` và
  `.pop`. Bộ lọc kết thúc bằng bước **kẹp độ sáng** (`contrast()`, `brightness()`): đo ở chỗ xấu nhất (nền trắng tinh sau kính tối), chữ phụ từ 2,70:1 lên
  4,68:1 mà lớp phủ vẫn trong. Safari và Firefox không báo ý "bớt trong suốt" của máy nên app phải có công tắc riêng.
- **Nét**: bản nháp là bản vẽ kỹ thuật (góc vuông, nhãn chữ đơn cách, vạch lưới). Bỏ: đúng bộ ba đó đang là dấu hiệu bị nêu tên. Đo trang thật: vercel.com bo
  6–20 px, 1% chữ đơn cách; linear.app 8 px, 1%. Nay phân vùng bằng sắc độ, bo 4–10 px, một màu mực.
- **Vui**: bằng chứng mạnh nhất (46 nghiên cứu, hơn 18.000 người của Google về Material 3 Expressive; đó là nghiên cứu của chính hãng). Gờ nút đặc không nhoè là
  điểm chung của Duolingo, Brilliant, Headspace, PostHog. Nảy chỉ cho vị trí, cỡ, bo góc.
- **Không làm hướng neo-brutalist**: đang rút về ngách, các hãng khởi xướng đã làm dịu. Ý hay nhất của nó (gờ đặc) nằm trong Vui.
- **Đậm bản tối** đổi từ gần đen sang nâu đỏ sâu: "gần đen với một màu nhấn đỏ son" cũng nằm trong danh sách dấu hiệu.
- **Thêm hướng không chữa được sự giống nhau** (Design Creativity Bench 10/2026: độ biến thiên giữa các lĩnh vực 0,581 ở mô hình, 0,902 ở người). Vì vậy mỗi
  DESIGN.md có mục "Dấu riêng" phải điền, và màu lấy theo thương hiệu.
- Font: chọn theo bộ chữ Việt **và ký hiệu ₫**. Geist, Google Sans Flex, Onest thiếu ₫; Archivo để móc chữ ơ dính chữ t; Mona Sans nằm trong
  danh sách font dùng quá nhiều của Impeccable 0.1.55 (cùng Geist, Plus Jakarta Sans). Chọn Hanken Grotesk, IBM Plex Sans, Baloo 2, Nunito.
- `--lh-tight` 1,2 lên 1,25: mực từ "Ổ" tới "gyặỵ" cao 1,22–1,54 em tuỳ font.

### Công nghệ: dùng gì, chờ gì

- Sàn là Chromium 111 (TV đời 2024; sửa 26/12/2026: đời 2024 chạy 108, xem mục cuối). Mọi tính năng mới phải có lối lùi, và **không đặt hàm mới trong biến CSS** ngoài `@supports`: trình duyệt cũ nhận biến rồi hỏng
  ở nơi dùng (nền thành trong suốt; `linear()` trong biến làm mất cả `transition`).
- Dùng: popover, anchor positioning, `command`/`commandfor`, ô chọn `base-select`, view transition, `::details-content`, hiệu ứng theo cuộn cho mép mờ,
  style query cho mật độ, `corner-shape`, `linear()`, `text-box` cho chữ số, `field-sizing`.
- Không đổi token sang `light-dark()`: sàn 111 vẫn cần bản cũ nên thành ra thêm chứ không bớt, và nó không đổi được bóng.
- Chờ: `if()`, `@scope`, `focusgroup`, `interestfor`, `::scroll-marker`, `grid-lanes`, `text-fit`, CSS nesting (111 nuốt luôn khai báo đứng sau).
- Trộn màu khi rê trong `oklab`, không `oklch`: đỏ trộn chữ nhuốm lam đi vòng góc màu, 25° về 6°, thành hồng.
- Người đã chọn Sáng thì khai `color-scheme: light only`: Safari 27.3 có thể tự làm tối trang sáng khi máy đang tối.

### Bộ màu

Thử 11 bảng nổi tiếng, chỉ Catppuccin và Dracula vừa qua luật tương phản vừa còn là chính nó; phần lớn bộ mới vì vậy tự phối, lấy mẫu từ tranh, áo dài, ruộng bậc
thang… Bộ mới gần nhất với một bộ cũ cách 0,123 OKLab (cặp gần nhất trong chín bộ cũ: 0,081). Modus là GPL-3.0 nên không chép.

## 22/12/2026: chủ chốt năm việc trước bản 0.6.0

- **Đổi:** `text-min` miễn số mũ, chỉ số dưới, số chú thích (`<sup>`, `<sub>` ngắn trong chữ đủ to): ký tự "²" gõ thẳng cùng cỡ thì vẫn đạt, nên bắt riêng thẻ là vô lý.
  Nhãn như "Mới" đứng cách chữ một khoảng trắng vẫn bị báo, `rt` vẫn bị báo. `check-mod` không nói "pass" khi mod không vẽ gì của chính nó; `--strict` vẫn thoát 0 vì
  không có gì hỏng. `doi-mau --ra` không ghi đè tệp nó không sinh, trừ khi có `--force`.
- **Giữ:** `font-unit` vẫn báo `max(16px, 2vw)`; `contrast-more` vẫn đòi chữ 7:1 khi trang chỉ dày viền; `stress` vẫn nhân số phần trăm; ảnh đánh số vẫn chụp sau khi thử Tab.
- **npm:** không đăng ký tên `design-kit`; kit không gọi tới npm nên không ai bị cài nhầm.

## 22/12/2026: hook, `update`, `inline` (đợt 4)

- **Hook nhớ theo từng tệp và từng lần sửa,** không theo cả tập tệp còn nợ: tập đổi (kiểm một trong hai trang) từng làm trang đã được giải thích bị chặn lại. Tệp chỉ
  git thấy đổi (script, phiên khác, chủ) thì nêu một lần cho tới khi có lần kiểm phủ nó, dù nó bị ghi lại mỗi lượt, và lời nhắn nói "đã đổi trong lúc phiên này chạy".
  Đánh đổi: đã nêu rồi mà script ghi lại lần nữa thì hook im; chính phiên sửa bằng Write/Edit thì vẫn nêu lại.
- **"Đã kiểm" là lệnh đã đo,** không phải lệnh đã gọi. Không tính khi: Claude Code không cho chạy (kết quả lỗi không mở đầu bằng "Exit code N": đọc 420 transcript thật,
  mọi kết quả như vậy là bị từ chối, hook chặn hay ngắt giữa chừng), shell không thấy công cụ, hết giờ, hoặc chính cổng dừng ở `error:` + `code:` mà không có dòng `status:`.
  Lỗi cứng vẫn là đã kiểm. Không chắc (đầu ra ghi vào tệp, chạy nền, bị lọc) thì tính là đã kiểm: chặn oan làm người ta tắt hook.
- **Transcript của subagent chỉ đọc khi còn tệp nợ,** và chỉ tệp được ghi sau lần sửa: một phiên thật có 3,4 GB transcript subagent. Trang subagent sửa ngoài repo git mà
  không kiểm thì hook vẫn không thấy, như trước.
- **Lưới `uncaughtException` giữ hook im khi gặp đầu vào lạ,** nhưng cũng giấu lỗi của chính nó: bản đầu của đợt này truyền số lẻ vào `timeout` của git, nên máy chậm thì hook
  không chặn gì. Thấy được nhờ đo với transcript 340 MB; nay có test "máy chậm". Sửa hook thì chạy thử với lưới tắt.
- **Trang đã commit trước khi dừng vẫn không bị đòi kiểm** (có ghi trong README): xét cả commit thì `git pull` hay merge mang trang của người khác về cũng thành chặn oan.
- **`design-kit update` không cài gì, không gọi mạng.** Lệnh có sẵn của axi-sdk-js cài `design-kit@latest` từ npm, tên chưa ai đăng ký. Bản đè in phiên bản đang cài và lệnh cài
  tệp `.tgz` của bản phát hành. Muốn in thẳng lệnh cho bản mới nhất thì `release.yml` đính thêm một tệp tên không có số phiên bản.
- **`inline` gộp @import có điều kiện thành khối tại chỗ;** chỉ còn để nguyên khi tệp được nhập lại cần một @import tuyệt đối (@import không đứng được trong khối). CSS nạp
  không chặn hiển thị được gộp theo trạng thái mà `onload` đặt. Trang không phải UTF-8 thì từ chối: lệnh ghi đè chính trang đó.

## 26/12/2026: nhiều trình duyệt, TV đời cũ, màn hình mới, triết lý

### Cổng: một trình duyệt cho mỗi bốn trang

Tiến trình chính của Edge chỉ dùng một lõi, nên mở thêm trang trong cùng trình duyệt là bắt chúng chờ nhau. Đo trên PC3 (24 lõi), 111 trang hướng Đêm,
`--no-cache`, số trang cùng lúc / số trình duyệt:

| 6/1 | 6/2 | 12/1 | 12/3 | 12/6 | 16/4 | 18/6 | 24/6 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 208–219 s | 204 s | 165–168 s | **121 s** | 132 s | 118 s | 117 s | 137 s |

- **Ghép hình bằng CPU** (`INSTALLED_LAUNCH`, cờ `--disable-gpu-compositing`, 27/12/2026): mỗi tab mới bắt Edge dựng lại đường ghép hình trên card đồ hoạ, mà cổng mở hàng
  nghìn tab ngắn. Chạy xen kẽ với `--jobs 12`: không cờ 229 và 256 s, có cờ 182, 185 và 209 s; hướng Kính 225 → 182 s; mặc định 3 trang, chỉ lần vẽ đầu, 111 và 131 s → 105 và
  107 s. Phát hiện trùng nhau ở cả ba phép so. Không chọn `--disable-gpu` (265 s, WebGL mất card), cũng không chọn `--in-process-gpu` (mở tab nhanh tương đương, nhưng lỗi của
  card làm sập luôn trình duyệt). Hình khác ở viền răng cưa, vạch mảnh dịch một điểm ảnh; CI vốn không có card nên đã vẽ như vậy.
- So hai bản, chạy xen kẽ lúc máy rảnh (27/12/2026, CPU 4–7% trước mỗi lượt), hướng Đêm: 0.6.1 với `--jobs 8` (mức cao nhất của nó) 298 và 297 s, bản này với `--jobs 12` 181 và
  179 s. Đo lại trên bản đã sửa xong, trưa cùng ngày: 205 và 208 s so với 118 và 118 s, cùng 26 phát hiện. Đêm 28/12, trên bản sắp phát hành (112 trang): 272 và 272 s
  so với 166, 164 và 165 s; bản lúc trưa cũng 165 s, nên phần chống treo không làm chậm. Con số tuyệt đối đổi theo máy: đêm đó 0.6.1 từng mất 401 và 444 s. 12 trang cùng lúc dùng tới 71 tiến trình Edge, 5,8 GB bộ nhớ.
- Chọn bốn trang một trình duyệt, `--jobs` tối đa 16: thêm nữa không nhanh hơn mà tốn bộ nhớ. Mặc định vẫn 3: máy yếu và máy đang làm việc khác không được chậm đi vì cổng.
- **Đo lại một mình** trang có bước hết giờ và trang mất vì trình duyệt sập. Đo chung làm máy bận, mà máy bận từng biến bước chạy được thành lỗi cứng. Giới hạn tám
  trang, và sáu hướng của một khối cùng hỏng một bước chỉ thử lại một: không thì một tệp steps sai làm lượt đo dài gấp đôi. Trang im cũng vậy: tám trang, và địa chỉ khác của một tệp
  đã im khi đo riêng thì thôi. Mỗi lần đo lại mở một trình duyệt mới (28/12/2026): lượt chỉ có một hai trang mà trình duyệt tắt giữa chừng thì từng trượt cả tám lần thử, vì trang gặp
  lại đúng trình duyệt đang tắt.
- **Trạng thái tự hết hạn được giữ yên lúc đo** (`hold.ts`, 27/12/2026): bỏ hẹn giờ từ một giây còn chờ khi trạng thái đã sẵn sàng. Không chọn đồng hồ giả của Playwright: nó thay cả
  `Date`, `requestAnimationFrame` và `performance`, nên trang chạy khác lúc người dùng mở.
- **Thử rồi bỏ:** đọc băm từ đầu phản hồi thay cho thân tệp. Lưu lượng CDP giảm, thời gian không đổi.

### Sàn trình duyệt: Chromium 108, không phải 111

- TV Samsung (Tizen 8) và LG (webOS 24) đời 2024 chạy Chromium 108. Ở đó `--bg: oklch(…)` vẫn được nhận như chuỗi ký tự rồi hỏng ở **nơi dùng**: nền thành trong
  suốt, chữ mất màu. Bản 0.6.1 có đủ lỗi này ở 40 trên 42 trang khối (đo bằng `tv-engine`), bản này 0.
- Lối lùi là định nghĩa lại biến trong `@supports not (color: oklch(0 0 0))`, sinh bằng script từ chính màu đã giải, không viết tay.
- `tv-engine` giả lập bằng cách đổi tên hàm màu trong stylesheet, không tải trình duyệt cũ: chạy được trên CI và trên máy người dùng. Đã đối chiếu với Chromium 108 và 94 thật.
  Chỉ xét màu, kể cả màu mất vì luật lồng nhau và `image-set()`; bố cục hỏng vì luật lồng nhau hay truy vấn khung chứa thì phải mở trên máy thật.
- Khối React giữ sàn 111 vì Tailwind v4 đòi.

### Màn hình mới

- Thêm vào cổng những khổ có máy thật bán ra: máy gập bề ngang (669×867, 951×585), màn treo tường (960×480, 1024×600). Kính, mũ thực tế hỗn hợp, màn trên xe chỉ ghi
  trong `multi-screen.md`: chưa có cách đo tại chỗ mà tin được.
- Hồ sơ TV chạy với token nhìn xa (`data-dk-xa`) trên cả 25 trang × 6 hướng: bốn khối còn lỗi. Hai chỗ là cổng báo oan (bộ thẻ, chữ cho trình đọc màn hình), ba chỗ là lỗi
  thật: thanh dính sát mép trên, biểu đồ chui dưới thanh bên, nút mở menu giữ phím Xuống nên remote kẹt ở dòng đầu. Lỗi cuối bị chính báo oan che mất. Nay cả bốn phép `tv-*` đều 0.
- Hồ sơ thiết bị trên 150 trang (27/12/2026) ra 20 nút vắt qua nếp ở khổ 951×585, đều vì khối dồn cả bố cục nhiều cột vào nửa đầu màn. Màn này đủ rộng cho hai khung, nên
  `trinh-tu` và `bieu-do` dùng cả hai nửa. Ở máy gập gần vuông (750×832), mỗi nửa chỉ bằng một điện thoại: `trinh-tu` giữ nguyên ở nửa đầu, `bieu-do` vẫn chia hai cột thẻ.
- Màn treo tường chạy cả ngày cần chống lưu ảnh: khối `nha-minh` có màn chờ, xem mục ngay dưới.

### Màn chờ của khối `nha-minh` (27/12/2026)

- **Nền đen hẳn, chữ xám 5,3:1, đổi chỗ mỗi phút.** OLED tắt điểm đen nên nền không in hình. Chỗ đứng lấy từ dãy R2 chứ không ngẫu nhiên: trải đều khắp màn, hai phút liền
  nhau luôn cách xa hơn bề dày nét số, và test được. Màu viết thẳng, không theo bộ màu, chế độ sáng hay màu ép buộc: nửa đêm không ai muốn một màn trắng.
- **Lần chạm đầu chỉ đánh thức.** Màn đen mờ đi ngay nhưng nằm lại trên cùng thêm 0,4 s sau khi nhấc tay, để hứng cả cú gõ đúp. Đóng ngay thì cú bấm rơi xuống đúng công tắc
  dưới ngón tay. Phím cũng vậy, trừ Tab (đi vòng trong hộp như mọi hộp thoại) và phím tắt của trình duyệt.
- **Tin quan trọng không tắt theo màn**: cửa đang mở hay khoá không trả lời thì dòng cuối đổi màu hổ phách kèm biểu tượng. Lần tự khoá lại sau 30 giây vẫn chạy.
- **Chỉ tự bật khi được bảo** (`?cho=5`): cùng khối này mở trên điện thoại hay máy tính thì màn đen là phiền.
- **Dừng hiệu ứng lặp, không giấu trang bên dưới.** Đo trong 2 giây khi một thiết bị đang chờ trả lời: để yên thì trình duyệt vẽ 121 lần dù bị phủ kín, dừng hiệu ứng thì 0.
  `content-visibility: hidden` tưởng gọn hơn lại sinh 34 đến 76 lần cập nhật; `visibility: hidden` cũng ra 0 nhưng làm Impeccable báo cả trang ẩn chữ.

### Cổng mới trên ba dự án thật (27/12/2026)

- 20 trang của ba dự án đang dùng kit, chỉ đọc, chạy bằng dữ liệu mẫu trên máy. Lỗi chặn duy nhất chỉ `--profile devices` thấy: một bảng đẩy trang rộng 417 px ở mọi màn 401–416 px,
  tức điện thoại 412 và 414 px, vì luật cho màn hẹp dừng ở 400. Cổng thường đo 320 và 390 nên không gặp.
- 15 trang mất màu trên TV đời 2023–2024 vì chép tệp token của 0.6: chép lại token mới là hết.
- Ba phép đo mới (`label-gap`, `primary-count`, `consent-default`) không báo gì. Đếm trực tiếp thì chúng có thấy nút và ô, nên im lặng là thật.
- Chính cổng báo oan ba kiểu, đều đã sửa: LCP do ảnh của cổng, font có sẵn của Windows, chữ đã cuộn khuất. Sửa xong đúng năm dòng đó mất đi, không dòng nào khác đổi.

### Triết lý: một dẫn, một giữ thăng bằng

- Viết thành **quyết định, dấu hiệu, chỗ gây hại, bằng chứng**, không thành phong cách. Lý do: trong 120 giao diện do năm công cụ AI làm, hơn một phần tư lý do thiết kế nêu ra
  không có trên trang (arXiv 2607.22928). Vì vậy DESIGN.md bắt ghi phần tử nào mang triết lý đó.
- Chỉ ba nguyên tắc thành phép đo, đều mềm: `label-gap` (Gestalt), `primary-count` (Norman, Apple HIG), `consent-default` (lựa chọn trung thực, Nghị định 356/2025).
  Hiệu chỉnh trên 252 lần vẽ khối, 80 trang e2e có sẵn (77 nút nền đậm, 424 ô có nhãn), 13 trang công khai: 0 báo oan.
  Cổng đầy đủ rồi ra thêm tám chỗ, đều ở trạng thái sau thao tác: hai báo oan (thanh đặt hàng dính ở đáy màn bị coi là thứ đứng trước nhãn, đã sửa phép đo), sáu đúng (khối nhà thông
  minh có ba nút tô đậm lúc xin mở khoá, đã hạ nút tạm dừng thành nút viền).
- **Không làm phép đo** cho: nút không viền (báo luôn nút chữ có chủ ý của kit), thiếu nút từ chối, đơn hàng thiếu thuế, AI không xưng tên (đều dựa vào danh sách từ, dễ báo
  oan ở chat với nhân viên thật, hàng số hoá, trang nhiều bước). Hai lỗi thật tìm ra trong khối (`tro-chuyen` không nói là AI, `gio-hang` thiếu thuế và ngày giao) đã sửa và có test giữ.
- Bỏ Bauhaus, brutalism, wabi-sabi, omotenashi, kansei: không suy ra được quyết định nào cho giao diện, hoặc đã nằm trong triết lý khác.
- Các con số của chính kit (1,5 lần, bốn mép trái, bỏ ít nhất ba thứ) đánh dấu †: điểm khởi đầu, chưa có nghiên cứu nào đỡ.

### Rà soát mã

- **Tự kiểm đổi khổ: lệch thì bỏ số đo, lượt quét hỏi riêng** (27/12/2026). Giờ ghi trên trang sang phút giữa hai lần nạp là đủ lệch dấu vân, và mỗi lần lệch là mất cả lượt
  quét. Cách sửa đầu tiên là giữ số đo cũ khi hai trang vừa nạp giống nhau. Nó làm lọt lỗi cứng: thanh chỉ có ở điện thoại, mất ngay lần cuộn đầu, còn nguyên trên cả hai trang vừa
  nạp mà không còn trên trang đã đo. Nay lệch là đo lại từng khổ trên trang nạp mới, như 0.6.1; riêng lượt quét có trang của nó (`sweepAlone`), chưa phép đo nào đụng tới, miễn là
  trang đó quét xong vẫn giống một trang nạp cùng lúc. Bề rộng trang đo ở lần nạp đầu, trước mọi thứ có cuộn; bốn phép còn lại ở lần nạp thứ hai, hỏng thì có ghi chú. Không đóng băng
  đồng hồ: `page.clock` đổi cách trang chạy. Còn sót: trạng thái chỉ do script đặt theo `innerWidth` lúc nạp ở một dải khổ giữa, `--fresh` mới thấy (0.6.1 cũng vậy).
- **Cổng luôn có hồi kết** (27/12/2026). Một việc của cổng trên CI đứng im 39 phút rồi bị cắt; cùng mã đó chạy lại thì xong sau mười phút. Dựng lại được ba chỗ đợi mãi: engine
  Impeccable quá hạn bị giết mà trình duyệt của nó còn giữ ống ra, trang mắc trong một script chạy mãi, và trình duyệt chết đúng lúc đang mở trang (`newPage` của Playwright). Nhật ký CI
  không cho biết là chỗ nào; không phải chỗ thứ hai, vì các khối của kit không có script chạy mãi. Engine thì tự kẹt 13 trên 840 lượt. Nay trang im 60 giây thì bỏ, đo lại một mình một lần; engine có ba lần chạy, hạn 30, 60 rồi 120 giây. 60 giây vì hạn
  mở trang là 45; trên bốn nhân hạ xuống 6 giây cũng không cắt nhầm trang nào trong 103 trang của hướng Nét.
  Thử rồi bỏ: cho engine quét lần lượt từng khổ thay vì ba khổ một lúc. Nó vẫn kẹt như vậy (8 trên 480 lượt so với 5 trên 360), mà 42 trang mất 126 giây thay vì 121 trên 24 nhân,
  238 thay vì 187 trên bốn nhân.
  Trang rất lớn không phải trang im (28/12/2026): giữ hạn 60 giây và chia phép đo lâu nhất thành quãng, thay vì nâng hạn. Nâng hạn thì trang treo thật cũng phải đợi lâu hơn, mà trang lớn
  hơn nữa vẫn bị cắt nhầm.
- **Engine bị tắt thì dọn bằng một tiến trình riêng** (28/12/2026). `taskkill /T` sót 17 trên 240 lần lúc máy bận, mỗi lần bỏ lại một Chrome và 20 MB; dọn ngay trong cổng thì mất việc khi
  cổng thoát (có lần còn 30 trình duyệt, 64 thư mục). Nay hai lượt 96 lần tắt với máy bận hết 24 nhân, và sáu lần cho cổng thoát khi 12 engine đang chạy: không sót cái nào.
- **Trang tiếng Việt nhận bằng chữ nào, không bằng có dấu hay không** (`lang`, 27/12/2026): từ ba đoạn có dấu, rồi hoặc một phần tư số đoạn có dấu khác nhau mang chữ chỉ tiếng Việt có
  (`ơ`, `ư`, Ạ–ỹ) cùng 45% số từ có dấu, hoặc một phần tư số từ viết thường khác nhau mang chữ đó. Không tính giá tiền, mã nguồn, dòng chỉ có tên riêng; nhãn lặp tính một lần. Đo trên
  21 khối và 28 trang thật (12 trang Việt, 16 trang tiếng khác viết về Việt Nam hay nước họ): đúng hết, trừ tiếng Yoruba và Igbo, như 0.6.1. Từ viết thường tách rõ nhất: tiếng khác nhiều
  nhất 5%, trang tiếng Anh về Việt Nam 11–15%, trang Việt khó nhất (bán máy tính, tên hàng tiếng Anh) 55%. Cắt trang thành khúc 8, 15, 30, 80, 200 đoạn thì nhận ra 88, 92, 97, 98, 99%
  khúc của trang Việt; báo oan 6–9% khúc tiếng khác và 11–20% khúc tiếng Anh về Việt Nam, 0.6.1 là 38–96% và 37–100%.
  Thử rồi bỏ: chỉ ba phần mười số từ có dấu. Trang bán điện thoại và bài dạy lập trình lọt, vì phần lớn chữ ở đó không phải của người viết trang.
- **Hẹn giờ của trang: bỏ khi đo, chạy thật ở một lần nạp riêng** (27/12/2026). Bỏ ở mọi lượt thì mã hỏng nằm trong hẹn giờ và màn tới sau nó trôi qua im lặng. Trạng thái có
  hẹn giờ sẽ chạy trong ba giây thì được nạp thêm một lần cho chúng chạy, kể cả cái lặp và nối tiếp: lỗi chúng ném ra là lỗi cứng; màn mới (chữ, hình hay nút chưa ai đo) hoặc trang
  mới tới sau chúng thì ghi chú. Con số không tính, vì đồng hồ và đếm ngược đổi mỗi giây. Không tự đo luôn màn sau đó: thông báo tự ẩn hay kết quả tới muộn mới là thứ cần đo thì chỉ
  người viết tệp steps biết.
  Thử rồi bỏ: cho chúng chạy luôn trong lượt giảm chuyển động để đỡ một lần nạp. Một lượt làm hai việc thì kết quả tuỳ máy nhanh hay chậm, và trang vốn khác nhau giữa hai chế độ
  (nút "Phát" và "Tạm dừng") nên đem so là báo oan.
- **Sửa một báo oan thì thử luôn trang sai đứng ngay cạnh** (27/12/2026). Bốn chỗ sửa báo oan của đợt này làm lọt lỗi cứng mà 0.6.1 bắt được (`lang`, đổi khổ, `target-size`,
  hẹn giờ), trong khi hơn một nghìn test đều xanh. Ba lượt đọc mã độc lập, người đọc tự dựng trang thử, mới lộ ra; lượt thứ ba tìm thấy thêm mười chỗ ở chính các bản sửa của hai lượt trước.
  Nay mỗi chỗ có test cho cả hai phía, và test đó đã đỏ khi gỡ đúng chỗ sửa ra khỏi mã.
- **Quãng cuộn của hộp bên trong không thuộc bố cục:** dấu vân cộng lại quãng đó. Trước đó `thanh-ben` lần nào cũng mất lượt quét vì biểu đồ tự cuộn tới giờ mới nhất.

Lỗi tìm ra nằm trong `CHANGELOG.md`, mỗi lỗi có test; các test đó đã chạy trên mã 0.6.1 và đỏ ở đó. Riêng chỗ `standalone` chờ font của một máy chủ treo đã sửa mà chưa có
test: dựng lại lỗi trên 0.6.1 không ra đỏ. Để lại, vì sửa thì đụng nhiều mà lợi ít: ba chỗ chờ cố định trong `settle.ts` và `probe.ts`, vài hàm nhỏ trùng nhau (tương phản,
đường dẫn tệp).

## 29/12/2026: tiêu chí cho tài liệu, bản in, đồ họa

Chủ hỏi kit có soát, sửa, làm đẹp được Word, Excel, PowerPoint, Canva, Photoshop, Illustrator, Corel và ảnh không còn tệp gốc không, rồi yêu cầu tìm thêm
loại còn thiếu và đưa vào tiêu chí.

- **Tiêu chí trước, lệnh sau.** Tệp `docs/tieu-chi-tai-lieu-va-hinh.md`: 12 mục, 93 dòng tiêu chí. 59 dòng có câu gốc đã so với trang nguồn; số còn lại là điều
  khoản luật, đường dẫn không kèm câu, hoặc quy ước của kit, và ghi rõ là loại nào. Dòng chưa có lệnh đo là cổng "người", kèm mức đề xuất cho lúc có phép đo.
- **Tệp riêng, không nối vào `docs/tieu-chi.md`.** Tệp đó dẫn nguồn bằng mã tra trong `docs/nguon.md`, và `scripts/xuat-nguon.mjs` quét mã ở đó. Kho tri thức không có trên
  máy làm lượt này nên không xuất lại được `nguon.md`; dòng mới dẫn thẳng đường dẫn.
- **Đã thử trước khi viết**, bằng script ngoài kit, trên mẫu bịa:

  | Tệp | Kết quả | Chưa chắc |
  | --- | --- | --- |
  | Word | 38 trên 38 đoạn còn đủ, chỉ đổi dấu ngăn hàng nghìn và gạch đầu dòng gõ tay; 3 phông còn 1; tiêu đề thật từ 0 lên 3; Word mở được | |
  | PowerPoint | 30 trên 30 đoạn giống hệt; chữ nhỏ nhất 11 lên 18 pt; tiêu đề thật từ 0 lên 3 trên 3 slide; PowerPoint mở được | |
  | Excel | 342 trên 355 ô không đổi, 13 ô đổi có chủ ý; 2 trang in còn 1 | chưa mở bằng Excel thật |
  | Ảnh quảng cáo phẳng | đo được tương phản và cỡ chữ; dựng lại thì tiêu đề từ 1,41 lên 10,45 | 2 trên 6 dòng máy không tách được chữ khỏi nền |

- **Không nhập** các con số không thấy trên trang gốc (cỡ ảnh Open Graph 1200 × 630, cỡ ảnh của Shopee và Lazada, cỡ chữ tối thiểu của Word và Excel…): mục 10 của tệp.
- **Luật ghi kèm đối tượng.** Nghị định 30/2020 chỉ áp cho cơ quan nhà nước và doanh nghiệp nhà nước. Nghị định 37/2026 đã thay hai nghị định cũ về nhãn hàng hóa, và mốc
  0,9 mm trong đó là định nghĩa hàng nhỏ, không phải cỡ chữ tối thiểu chung.
- **Engine Impeccable giữ 0.1.55.** Đã chạy thử 0.1.57 (27/12/2026) qua `IMPECCABLE_BIN`: cùng 7 dòng trên 672 trang khối, cùng 207 dòng trên 317 trang mẫu; chỉ hai dòng ở
  `focus-kieu-sai.html` lệch số đo, vì màu ở đó đang chuyển động. Giữa hai bản chỉ thấy một PR chạm phần soi trang: thứ tự `@layer` ở chế độ đọc tệp tĩnh, chế độ mà cổng
  không dùng. Nâng cùng lần phát hành sau. (Bị bỏ sót qua bảy bản, 0.8.0 tới 0.12.0; nâng lên 0.1.59 ngày 02/01/2027, xem cuối tệp.)

## 29/12/2026: lệnh soát và sửa Word, PowerPoint, Excel, PDF

Chủ chọn: làm bốn loại này trước; vẽ bằng LibreOffice, Office thật để kiểm thêm; lệnh sửa phần chắc chắn, agent sửa phần cần hiểu ý; đặt trong design-kit, phần nặng để tuỳ
chọn.

- **Hai lệnh.** `check-doc` chỉ đọc. `fix-doc` ghi ra tệp mới, không bao giờ ghi lên bản gốc, và từ chối tệp có chữ ký số, tệp bị khoá, PDF.
- **Vá thẳng XML theo vị trí, không đọc cả tệp vào rồi ghi lại.** `exceljs` lưu lại là mất biểu đồ mà không báo. Phần không đụng tới được chép nguyên khối nén: trên mẫu có
  biểu đồ, thêm chữ thay thế và tiêu đề xong thì `chart1.xml` vẫn giống từng byte.
- **Mỗi việc sửa khai trước nó được đổi gì.** Hai tệp được so từng phần tử; khác ngoài phần đã khai thì không ghi gì. Phần khai phải hẹp: hai lần nới quá tay, bảng kiểu dùng chung đổi được
  mà không ai báo, và 980.000 đọc thành 98.000 vẫn qua. Cả hai do bài thử tìm ra.
- **Chỉ tự sửa khi hình không đổi, hoặc khi chỗ đổi hình chính là chỗ sửa** (ảnh kéo giãn, số lưu thành chữ, cột hẹp, thiết lập in). Thử trong Office thật, vì LibreOffice tính khoảng cách đoạn khác Word: bản Word đã
  sửa có 28 dòng, dòng lệch nhiều nhất 0,1 pt; bản PowerPoint 19 dòng, không dòng nào lệch. Bảng PowerPoint có kiểu thì bật hàng tiêu đề là hàng đầu đổi màu và sọc màu bên dưới dời một
  hàng, nên phải có người đồng ý.
- **Mở một tệp để soát thì không được gọi ra ngoài.** Word thật lấy ảnh liên kết ngay lúc mở, nên người gửi tệp biết ai mở, từ đâu. `--office` vì vậy bỏ qua tệp trỏ tới máy khác và ghi là chưa
  đo; LibreOffice chạy với hồ sơ riêng đã khoá liên kết và macro. Khoá đó không đủ: ảnh nằm trong trang web nhúng (`w:altChunk`) vẫn được lấy về (đo 30/12/2026 bằng một máy chủ nghe
  ở localhost). Vì vậy tệp có mẩu nhúng thì không vẽ, và mọi yêu cầu mạng của LibreOffice bị dẫn vào một cổng không có ai nghe.
- **pdf.js tải khi cần** (`setup --docs`, ghim bản và sha512), không thành phụ thuộc của gói: người chỉ kiểm trang web không phải tải thêm khoảng 10 MB. LibreOffice thì không tải hộ.
- **Phép đo cứng chưa đo được thì `--strict` không cho đạt.** Chỉ muốn đọc cấu trúc thì nói rõ bằng `--no-render`. PDF không có đường tắt đó: không vẽ là chưa đọc gì.
- **Bản làm đẹp cũng phải so với bản gốc** (`check-doc --against`, 30/12/2026). Agent làm đẹp bằng công cụ riêng thì không đi qua lớp chặn của `fix-doc`. Phép so này nhìn nội dung chứ không nhìn cấu trúc, nên đổi kiểu, tách
  đoạn, đưa chữ vào bảng vẫn đạt; mất một con số, đổi công thức, mất đơn vị thì trượt.
- **Lượt phá thử của một agent riêng (29/12/2026) tìm ra 27 lỗi ở `fix-doc` và 11 chỗ `check-doc` bỏ sót**, trong khi hơn 1.400 bài thử đều xanh. Ba nhóm lớn: lớp chặn dùng lại phán đoán của bước sửa; đọc số theo bằng chứng của
  cột khác; đổi chữ thành số mà quên công thức đang dò theo chữ. Mỗi lỗi giờ có bài thử, và gỡ từng chỗ sửa ra thì bài thử đỏ.
- **Lượt rà soát mã bằng nhiều agent (30/12/2026)**: bốn agent tìm, mỗi nhóm có một agent khác dựng lại từng lỗi trước khi sửa. Mốc chặn phát hành: lệnh báo thành công mà nội dung hay trang in sai. Từ chối
  nhầm và báo thừa thì được phép ghi thành giới hạn. Vì vậy `--against` có một danh sách những gì nó không đọc, đặt ở rule, README và `reference/documents.md`.
  - Agent thứ tư chỉ tấn công lệnh, không xét luật tài liệu, và tìm ra loại lỗi mà ba agent kia lẫn hơn 1.400 bài thử không thấy: tên có dấu hai chấm làm Windows ghi vào một luồng ẩn mà lệnh vẫn báo
    đã ghi; chương trình lạ nằm sẵn trong thư mục đang đứng được chạy thay chương trình của Windows; Ctrl+C để lại bản sao tài liệu trong thư mục tạm; một tệp hỏng làm mất kết quả của cả thư mục.
  - **Thư mục có tệp đời cũ thì `--strict` không cho đạt**, dù các tệp khác đều sạch: "đạt 2 tệp" mà không nhắc tới `cong-no.xls` thì người gửi tưởng cả thư mục đã được soát.
- **Hỏi thay vì đoán, dù phải hỏi nhiều hơn.** "350.000" ở cột "Đơn giá" gần như chắc là ba trăm năm mươi nghìn, nhưng "1.250" ở cột "Giá trị" thì không. Lệnh sửa chỉ đổi khi chính cột đó cho biết.
- **Chưa làm.** Excel thật: chưa mở lại được trên máy đã thử, nên bản Excel đã sửa mới kiểm bằng LibreOffice. Văn bản hành chính (mục 2 của tệp tiêu chí), EPUB: chưa có
  phép đo.

## 30/12/2026: lệnh soát ảnh quảng cáo và tệp thiết kế

Chủ bảo làm nốt phần đã đề xuất mà 0.8.0 mới có tiêu chí: Canva, Photoshop, Illustrator, Corel, và góp ý cho ảnh không còn tệp để sửa.

- **Một lệnh, `check-art`, cho cả ảnh phẳng lẫn tệp nguồn.** Người dùng hỏi cùng một câu ("tấm này đã ổn chưa") dù trong tay là PNG hay PSD. Bảng phép đo riêng, không dùng chung với `check-doc`: tệp `.ai` đưa qua
  `check-doc` thì trượt cứng vì thiếu thẻ, thiếu ngôn ngữ, những thứ không ai đòi ở một tờ rơi.
- **Agent đọc chữ và khoanh vùng, máy đo.** Nhận dạng chữ tiếng Việt trên ảnh quảng cáo chỉ đọc đủ một trong sáu dòng, còn agent thì đọc được nhưng không đo được tỉ lệ tương phản bằng mắt.
- **Chỉ soát, không sửa.** Ghi PSD thì ảnh ghép không tự vẽ lại; `.cdr` không có thư viện ghi. Không còn nguồn thì hai đường: góp ý kèm con số, hoặc dựng lại thành trang rồi chụp.
- **Không có điểm đẹp xấu.** Những gì máy không đo được nằm trong bảng chẩn đoán của `reference/artwork.md`, và mỗi góp ý phải chỉ ra được bằng chứng trên tờ soát.
- **Tự đọc PSD thay vì thêm `ag-psd`.** Chỉ cần lớp chữ, khuôn nét và ảnh ghép; so với chính `ag-psd` trên 762 tệp mẫu (bảy tệp `ag-psd` không mở được) thì chữ, phông, cỡ khớp hết (63 lớp chữ), một tệp bị từ chối vì ảnh ghép
  trong đó cụt thật: khai 40.000 byte, còn 1.606.
- **CorelDRAW chỉ kiểm kê.** LibreOffice vẽ sai tệp thật duy nhất tìm được, nên đo trên bản vẽ đó là đo một hình khác.
- **Hai lỗi đạt oan của `check-doc` 0.8.0 lộ ra khi viết bài thử cho lệnh mới.** Dòng dài chỉ được vẽ to 1.600 điểm đầu để đo lại; dòng hai màu chữ chỉ được đo màu đậm nhất. Hơn 1.500 bài thử không thấy, vì mẫu nào cũng
  một màu và ngắn.
- **Một agent phá thử bản đầu tiên tìm ra 12 nhóm lỗi, phần lớn là đạt oan** (30/12/2026): chữ nằm nghiêng, lớp chữ ẩn của bản quét, chữ bị che, chữ cuối dòng trùng nền, trang chưa ai xem, ảnh động, tệp cụt. Ba nguyên tắc rút
  ra: con số đạt mà có dấu hiệu không nói về mọi chữ thì là "chưa đo", còn con số trượt thì vẫn trượt; không biết cỡ chữ thì tính theo cỡ lớn nhất có thể có; viền ôm kín nét, tự nó đủ mức, cũng chỉ hạ lỗi cứng xuống mềm chứ không xoá.
- **Phép đo mới trong `draw.ts` chỉ chạy cho `check-art`**, để kết quả của `check-doc` không đổi: so 60 PDF với bản 0.8.0. Lần so đó vẫn sót: một nhánh chạy lẫn sang `check-doc` làm mất phát hiện về dải dày đè lên chữ, và chỉ
  bài thử có sẵn mới thấy.
- **Chưa làm.** Tràn lề và lượng mực của bản in. (QR, mã vạch, biểu đồ, video: làm ngày 31/12/2026, mục dưới.) Trình nối chính thức của Canva và Adobe mới đọc tài liệu, chưa chạy vì cần tài khoản của chủ.

## 31/12/2026: mã QR, biểu đồ, video

Chủ bảo làm tiếp ba phần mà 0.9.0 ghi là chưa làm.

### Mã QR và mã vạch

- **Đóng gói bộ giải mã `zxing-wasm` vào `dist/`**, không thêm phụ thuộc lúc chạy và không tải từ CDN: lệnh soát tệp của người ta thì không được gọi ra ngoài. Giấy phép đi kèm trong `THIRD-PARTY-LICENSES.txt`.
- **Đọc ra được chưa phải là đạt.** Mã thật hay hỏng ở chỗ khác: viền bị chữ lấn, còn địa chỉ mẫu, VietQR sai mã kiểm, khác số tài khoản in bên cạnh. Agent ghi điều bức ảnh nói vào `says`, máy so.
- **Mã không đọc ra thì chỉ báo khi agent đã khoanh**, hay khi máy thấy đủ dấu của một mã: hoa văn vuông vức không phải mã.

### Biểu đồ

- **Tệp Office thì đọc dữ liệu, ảnh thì đo hình.** Con số do agent chép từ ảnh; máy không đoán số từ hình.
- **Trục tự động chỉ nhắc mềm.** Excel cắt trục khi số nhỏ nhất từ 5/6 số lớn nhất trở lên, nhưng tệp không ghi điều đó, và LibreOffice, Google Sheets vẽ khác. Trục ghi rõ số khác 0 thì là lỗi cứng.
- **`fix-doc` không sửa biểu đồ**: đổi trục là đổi điều người đọc rút ra, việc đó của chủ tệp.
- Thử trên 330 tệp Excel, Word, PowerPoint mẫu công khai (380 biểu đồ): không lỗi cứng nào, và một bộ đếm viết riêng bằng Python cũng ra không. Cắt trục trong 109 tệp đó thì bắt được cả 109. Lượt đầu chỉ được 108:
  biểu đồ nằm trong chú thích cuối trang của Word bị bỏ qua mà không ai biết, nên nay tìm ở mọi phần có liên kết tới biểu đồ.

### Video

- **Giải mã bằng WebCodecs của trình duyệt, không đòi ffmpeg.** Trình duyệt đã là thứ bắt buộc của kit; ffmpeg là một lần cài nữa. Đổi lại phải tự đọc vỏ tệp, và nhờ vậy thấy được tệp cụt mà trình phát che đi. So với chính `<video>` của
  Edge trên 248 tệp thật: mở được hay không, cỡ, độ dài, kiểu nén đều khớp.
- **HEVC cần trình duyệt mở không kèm `--disable-gpu-compositing`.** Với cờ đó, `isConfigSupported` vẫn trả lời "được" rồi giải mã hỏng, nên video điện thoại lành từng bị báo là tệp hỏng. Các kiểu nén khác thì giữ cờ, nhanh gấp đôi. Giải mã không
  ra khung nào thì là "chưa đo", không phải lỗi.
- **Chớp đếm trên lưới ô, không trên cả khung.** Độ sáng trung bình cả khung bỏ lọt chớp ở một góc, và báo oan cảnh cắt nhanh. Ô phải cùng đổi chiều, cùng lúc, liền nhau, đủ một phần tư khung 10 độ.
- **Sọc và ô cờ đảo màu: nhắc mềm, kèm "chưa đo".** Các ô cạnh nhau đổi ngược chiều, đúng như chữ cuộn nhanh có khoảng cách dòng tròn hai ô. Không phân biệt được bằng số đo thì để người xem quyết. Chỉ nhắc mềm thì `--strict` vẫn cho qua một ô cờ
  đảo cả màn hình, mà WCAG tính gộp mọi vùng chớp cùng lúc; 184 video thật không cái nào gặp lời nhắc này, nên bắt xem lại không phiền ai.
- **Chữ trong hình không đọc ở đây.** Lệnh lấy mỗi cảnh một ảnh rồi chỉ sang `check-art`; dòng kết quả nói thẳng là chữ chưa được đo.
- **Chưa làm.** Âm lượng, lời nói, phụ đề có khớp lời nói không, chữ ở lại màn hình bao lâu, chớp chạy ngang màn, ngưỡng chớp cho HDR.

### Kèm theo: thứ tự phát hiện của `check`

CI trên `main` đỏ sau 0.9.0 vì các lỗi script của cùng một trang được liệt kê theo thứ tự chúng tới, không theo thứ tự cố định. Nay xếp lại trước khi in (`inOrder`), có test.

## 31/12/2026: năm chỗ cổng cho đạt oan

Nhìn lại 0.10.0 với con mắt người mới, dựng năm trang hỏng mà `check --strict` vẫn thoát 0. Chủ chọn vá năm chỗ này trước, chưa thêm phép đo nào khác.

- **Chưa đo được thì không phải là đạt.** Thiếu engine Impeccable thì trước đây ghi "skipped" rồi cho qua. Nay chỉ cờ `--no-impeccable` mới là bỏ có chủ ý; còn lại là "not measured", `--strict` thoát 1.
- **Trang chỉ dẫn tới màn đăng nhập thì trang được hỏi chưa được đo.** Điều này đổi quyết định cũ ("trang có chặn đăng nhập thì đo ở nơi nó tới"): người chạy lệnh đọc "pass" cạnh tên trang quản trị mà cổng chưa từng thấy trang đó. Các trang
  tự chuyển khác vẫn đo ở nơi tới, và phán quyết ghi rõ nơi đó.
- **Bấm mà trang không đổi là lỗi cứng, không phải ghi chú.** So trang lúc bấm với trang lúc đã yên. Trả lời ngoài trang thì không tính là im lặng: hộp thoại của trình duyệt, in, chép, phát tiếng, mở thẻ mới, chọn tệp, ô bắt buộc còn trống, mục đang chọn sẵn.
- **Nhãn của ô đã giấu là lỗi cứng, còn các phát hiện `keyboard` khác vẫn mềm.** Chỗ này chắc chắn: ô `hidden` không nhận focus, nhãn cũng không. Có nút thay thế đứng gần thì vẫn mềm.
- **Chữ in chồng lên chữ là lỗi cứng khi giữa hai dòng không có gì được sơn.** Hộp có nền đặt tuyệt đối lên trên chữ thì vẫn chưa báo: không phân biệt được với menu, thẻ nổi đang mở có chủ ý.

## 01/01/2027: skill dưới 5 nghìn token

Thân `SKILL.md` đã dài lại tới khoảng 7 nghìn token (P9 từng đưa nó từ 8,2 về 5 nghìn), nay còn khoảng 4,8 nghìn.

- **Giữ ở lại thứ cần ở mọi lần gọi:** luật, cách chọn hướng và tệp phải chép, bản đồ việc, mẫu `steps.json`, `data-assumed`, ngưỡng số. Chuyển đi thứ chỉ cần khi gặp một loại việc: bảng mô tả 21 khối (`reference/blocks.md`), chi tiết của cổng cùng `check-image`, `check-mod` (`reference/gate.md`), đổi màu theo thương hiệu (`reference/themes.md`).
- **Canh bằng số ký tự, không bằng token:** số token chỉ đo được trên máy đã đăng nhập Claude Code, CI thì không. `test/skill.test.ts` còn kiểm mọi khối, lệnh và tệp mà skill nhắc tới đều có thật.

## 01/01/2027: cổng nhìn xem người dùng rơi vào đâu sau cú bấm

Chấm mù 20 trang dựng thử thì người chấm thấy một lỗi mà cổng cho qua: bấm "Gửi" ở cuối form dài, màn "Đã gửi" hiện ra nhưng người dùng đứng ở giữa màn, tiêu đề nằm phía trên. `expect` vẫn đạt vì tiêu đề có trên trang. Thêm `view-title`.

- **Dựa vào focus, không chỉ dựa vào chữ của tiêu đề.** Trang tự đưa focus tới một tiêu đề mà người dùng không thấy là bằng chứng chắc nhất. So chữ tiêu đề trước và sau thì báo oan "Còn 6 phiếu" đổi thành "Còn 5 phiếu", và form báo lỗi đã đưa người dùng tới ô sai.
- **Trang quên cả focus thì vẫn báo, với điều kiện chặt hơn:** đúng một tiêu đề mất, đúng một tiêu đề mới, quanh nó hơn nửa là chữ mới, và nó nằm phía trên. Chưa gặp trang thật nào thuộc loại này; có trang thử cho cả hai phía.
- **Mềm.** Ở một trang thật, hai lượt chạy giống nhau cho hai kết quả: trình duyệt đặt lại chỗ cuộn trước hay sau lệnh cuộn của trang là tuỳ lúc.
- **Nguyên nhân ở cả 5 trang là `history.go(-n)`** gọi lúc gửi xong để nút Quay lại rời trang. Mẫu này chép từ khối `trinh-tu`, và chính khối đó cũng khuất tiêu đề ở 26 trong 60 lượt trên màn thấp. Đặt `history.scrollRestoration = "manual"` lúc nạp trang thì còn 0 trong 60; đặt ngay trước `history.go` thì vô ích (32 trong 60), vì giá trị đó nằm ở từng mục lịch sử. Đã sửa khối.
- **Chưa làm.** Tiêu đề nằm dưới thanh dính, màn mới không có tiêu đề, màn chỉ đi qua mà không có trạng thái riêng trong tệp steps.

## 02/01/2027: engine Impeccable lên 0.1.59

Chủ hỏi design-kit đã dùng Impeccable mới nhất chưa. Chưa: ghim vẫn ở 0.1.55, trong khi 27/12/2026 đã ghi là nâng cùng lần phát hành sau.

- **Đo trước khi nâng.** Hai bản in cùng danh sách luật. Trên 150 trang khối: cùng 7 phát hiện. Trên 299 trang mẫu: chỉ khác ở `focus-kieu-sai.html` (màu đang chuyển động) và `tu-nap-lai-sai.html` (trang tự nạp lại; chạy thêm 24 lượt mỗi bản thì hai bên ra như nhau).
- **Cổng đầy đủ với bản mới,** 678 trang và trạng thái, sáng và tối: vẫn 7 phát hiện mềm của Impeccable như mốc trong `khoi-mau.md`.
- **Skill Impeccable không bắt buộc.** Cổng chỉ cần engine, và `design-kit setup` tự tải. Skill cho hướng thẩm mỹ và lời phê bình; chưa đo nó có làm trang đẹp hơn khi đi cùng design-kit hay không.
- **Máy có skill thì sau khi cập nhật phải chạy `design-kit setup --download`.** `setup` không có cờ thấy engine của skill là thôi không tải.
- **Cổng nói ra khi engine không phải bản ghim** (`unpinnedEngine`). Trước đó nó lặng lẽ dùng engine của skill: bản 0.1.16 chấm "ok" một trang có lỗi trong shadow DOM mà bản ghim báo hai lỗi cứng.
  - Chỉ báo, không đổi phán quyết và mã thoát: engine cũ vẫn đo được phần lớn, và chủ chọn "báo".
  - So nội dung tệp chứ không so chỗ nằm, vì skill mới có thể mang đúng bản ghim. `IMPECCABLE_BIN` là người dùng tự chọn nên không nói.
  - Tên engine lạ đi vào `opts` của lượt chạy, nên `since_last` và `--recheck` không gọi lỗi mà engine cũ không thấy là "đã sửa".
