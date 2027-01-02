# design-kit

<!-- readme-axi type=tool -->

[![CI](https://github.com/ngoviet/design-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/ngoviet/design-kit/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ngoviet/design-kit)](https://github.com/ngoviet/design-kit/releases)
[![Node](https://img.shields.io/badge/node-%E2%89%A522-339933)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[English](README.md) · **Tiếng Việt**

Bộ chuẩn và cổng đo giúp agent lập trình (trước hết là Claude Code) làm giao diện web và ứng dụng **đẹp, hiện đại,
dễ dùng** ngay từ lần đầu, thay vì dừng ở mức "chạy được". design-kit đưa cho agent sáu hướng thẩm mỹ dưới dạng token
và tệp [DESIGN.md](https://github.com/google-labs-code/design.md), các khối mẫu đã qua cổng, và một CLI theo chuẩn
[AXI](https://axi.md): `design-kit check` render mọi trang ở khổ 320/390/1280 px, cả sáng lẫn tối, rồi đánh trượt
những gì người dùng thật sự vấp phải: WCAG 2.2 AA, tràn ngang, chữ quá nhỏ, chuyển động bỏ qua chế độ giảm chuyển động.
Cổng cũng báo những chỗ cần sửa hoặc ghi lý do, như vòng focus vô hình hay nút "Tiếp" không nói đi đâu. Làm cho giao
diện tiếng Việt (font, chiều cao dòng, `lang="vi"`), và dùng được với mọi trang.

> 🇻🇳 Một người ở Việt Nam làm và duy trì — nếu công cụ giúp bạn tiết kiệm thời gian, mong bạn
> [ủng hộ dự án](#ủng-hộ-dự-án).

## Mục lục

- [Tính năng](#tính-năng)
- [Cài đặt](#cài-đặt)
- [Cách dùng](#cách-dùng)
- [Lệnh](#lệnh)
- [Cách hoạt động](#cách-hoạt-động)
- [Tích hợp với agent](#tích-hợp-với-agent)
- [Cấu trúc dự án](#cấu-trúc-dự-án)
- [Phát triển](#phát-triển)

## Tính năng

- **Cổng đo, không phải cảm tính.** Không có hướng dẫn thì mô hình chọn lựa chọn phổ biến nhất (font Inter, gradient
  tím, các thẻ giống hệt nhau), và mô hình tự chấm giao diện thì lệch nhiều so với người. Vì vậy design-kit chia việc:
  gì đo được thì thành phép đo trong CLI, còn thẩm mỹ để người xem trên ảnh chụp mà công cụ lưu lại.
- **68 phép đo, 6 lần render mỗi trang cộng một lần mở như điện thoại thật.** Lỗi *cứng* chặn "báo xong": trang
  trắng (cổng đợi tối đa 5 giây cho nội dung đến muộn), lỗi script chưa bắt hoặc script/stylesheet không tải được,
  trang mà điện thoại dàn rộng hơn màn hình (thiếu thẻ meta viewport), tràn ngang ở bất kỳ khổ nào, axe-core mức
  serious/critical, chữ dưới 12 px, chữ tiếng Việt mà thiếu
  `lang="vi"`, hiệu ứng bỏ qua `prefers-reduced-motion`, bước thao tác không làm được hay làm xong mà trang không đổi, chữ in
  chồng lên chữ, nhãn tải tệp hay ô đánh dấu mà bàn phím không tới được, các luật slop và chất lượng của
  Impeccable. Lỗi *mềm* phải sửa hoặc ghi lý do: cỡ và chiều cao dòng chữ thân bài, tiêu đề tiếng Việt có chiều cao dòng dưới 1,2, độ dài dòng, font web đã nạp,
  vòng focus thiếu, bị che hoặc mất trong chế độ màu ép buộc, khung cuộn giấu nội dung, chữ bị cắt (dấu ba chấm hay
  line-clamp giấu chữ, overflow cắt ngang chữ hoặc cắt mất dấu tiếng Việt), chữ bị hộp bên cạnh vẽ đè, ô gõ chữ dưới
  16 px trên điện thoại, hơn 12 ô nhập trên một màn, nhãn đứng gần ô trước ngang với ô của nó, hơn hai nút chính tranh
  nhau trong một màn, ô đồng ý bật sẵn, dẫn đường, chữ trên trang, LCP, CLS, và trang mất CSS (hoặc vỡ
  dấu tiếng Việt) khi mở trong trình duyệt của app Claude, chữ vẫn nhỏ trên màn 4K hay 8K, hộp thoại đang mở mà
  nút không nằm vừa màn, và cú bấm mở ra màn mới mà tiêu đề của màn đó bị cuộn khuất. Bố cục, chữ và axe được đo ở mọi khổ, kể cả 320 px; focus bàn phím ở khổ rộng nhất và 390 px;
  thứ không phụ thuộc khổ (chữ trên trang, ngôn ngữ, phóng chữ) đo một lần, ở khổ rộng nhất.
- **Nhìn được vào shadow DOM.** Card Lit và Home Assistant được đo bên trong shadow root mở, ở mọi phép đo.
- **Chữ trên kính, xét ở chỗ xấu nhất.** Với mỗi mặt `backdrop-filter`, phép đo `glass` tính tương phản khi phía sau trắng
  tinh và khi phía sau đen tuyền, chứ không phải với tấm ảnh đang tình cờ ở đó.
- **Kiểm cả mod Claude Code.** Mod vẽ bằng `ui.render` (thanh trên ô nhập, khung bên, dòng dưới một lệnh gọi
  công cụ) nên không có trang để mở. `design-kit check-mod <thư mục mod>` chạy chính test của mod qua bộ test của
  Claude Code, với một lớp chặn vẽ lại mỗi lần mount trên terminal và desktop, ở 40 tới 200 cột và mọi ngôn ngữ của
  mod. Cây terminal được dàn bằng Ink và đo trên terminal tối lẫn sáng; cây desktop thành trang cho axe và phép đo
  chữ; luật của engine được kiểm thẳng trên cây.
- **Chấm điểm logo, icon và hình minh hoạ.** `design-kit check-image <tệp|thư mục>` vẽ từng tệp SVG, PNG, JPEG,
  WebP, AVIF, GIF, ICO hay BMP trong trình duyệt ở đúng các cỡ nó được dùng, rồi chấm 0–100 kèm lý do cho từng tiêu chí: chi tiết
  mảnh hơn 1 px ở 32 và 16 px (không tính mũi nhọn), tương phản của đường viền trên nền sáng lẫn nền tối, các màu
  hoà vào nhau khi chuyển thang xám, bảng màu và chuyển sắc, cạnh thẳng lệch lưới điểm ảnh, lề và độ cân giữa trong
  khung icon, độ sắc (ảnh bị phóng to), định dạng và dung lượng tệp, vệ sinh SVG (script, chữ sống, ảnh điểm nhúng,
  tham chiếu ra ngoài, viewBox). Icon cùng thư mục được so với nhau như một bộ (nét, độ đậm, kích cỡ). Mỗi hình có
  một tờ soát: mọi cỡ, nền sáng và tối, thang xám, một màu, và chỗ chi tiết mất ở 16 px. Ngưỡng được hiệu chỉnh trên
  272 icon Lucide và có nguồn (Pelli 2006, WCAG 1.4.11, Material, Lighthouse).
- **Soát và sửa tệp Word, PowerPoint, Excel, PDF.** `design-kit check-doc <tệp|thư mục>` đọc chính tệp đó: tiêu đề thật và tiêu đề
  slide, chữ thay thế, hàng tiêu đề của bảng, số lưu thành chữ, tổng cộng sai hay sót dòng, `#DIV/0!`, thiết lập in, thẻ PDF, ngôn ngữ, phông.
  Tương phản thì đo trên trang đã vẽ ra. `design-kit fix-doc <tệp> --ra <tệp mới>` ghi một bản đã sửa, không đụng tới bản gốc. Lệnh tự làm
  phần không cần hiểu nội dung, hỏi phần còn lại (chữ thay thế, cấp tiêu đề, `1.234` là hơn một nghìn hay chỉ hơn một), rồi so bản sửa với
  bản gốc từng phần tử; còn chỗ nào khác ngoài danh sách thì không ghi gì. Biểu đồ, macro, ảnh được chép nguyên từng byte. Phép đo nào
  không chạy được thì báo là chưa đo, không bao giờ tính là đạt. Làm đẹp bằng tay hay bằng công cụ khác xong thì
  `check-doc <bản mới> --against <bản gốc>` kể ra từng chữ, con số, công thức bị mất hay bị đổi.
- **Soát quảng cáo, bài đăng, ảnh bìa, tờ rơi, cả khi chỉ còn tấm ảnh.** `design-kit check-art <tệp|thư mục>` mở PNG, JPEG, WebP, Photoshop
  (.psd, .psb), Illustrator (.ai) và PDF, chẳng hạn bản xuất từ Canva. Chữ sống thì lấy thẳng từ tệp; chữ đã thành điểm ảnh thì agent đọc
  và khoanh vùng, lệnh đo: tương phản so với phần nền quanh từng nét, cỡ chữ trên điện thoại, lề, độ nhoè, phông, độ phân giải khi in, và quy định
  của nơi đăng (Reels, Instagram, YouTube, Zalo, Google Play…). Lệnh nói luôn màu gần nhất đạt chuẩn và lưu một tờ soát: ảnh có khung đánh
  số, ảnh ở cỡ thật trên điện thoại, bản xám, bản nhoè, và chỗ khác màu nhất. Không sửa tệp nào, không chấm điểm đẹp xấu. Tệp CorelDRAW
  thì chỉ đọc (phông, ảnh liên kết, chữ giữ chỗ còn sót).
- **Đọc mã QR, mã vạch và biểu đồ.** `check-art` và `check-video` giải mã mọi mã có trong hình: có đọc ra không, có đủ viền trắng không, địa chỉ có phải
  địa chỉ mẫu bỏ quên không, mã kiểm của VietQR có đúng không, ở cỡ lúc xem còn quét được không. `check-doc` đọc biểu đồ trong tệp Word, PowerPoint, Excel:
  cột không bắt đầu từ 0, lát bánh không cộng đủ hay có cả lát "Tổng", nhãn gõ tay khác dữ liệu, 3D, màu quá gần nhau. Biểu đồ chỉ còn là ảnh thì đo được khi
  agent khoanh từng cột, từng lát và ghi con số trên đó.
- **Soát video và phụ đề.** `design-kit check-video <tệp|thư mục>` giải mã MP4, MOV, WebM, GIF bằng trình duyệt ngay trên máy: chớp nháy có thể gây co giật
  (WCAG 2.3.1), tệp bị cụt, mã trong hình, quy định của Reels, Shorts, TikTok, YouTube. Phụ đề (.srt, .vtt) được soát độ dài, tốc độ đọc và mốc giờ. Lệnh
  lấy ra mỗi cảnh một ảnh để `check-art` đo chữ trong đó. Âm lượng và lời nói thì chưa đo.
- **Đo cả trạng thái sau một cú bấm.** Tệp `<trang>.steps.json` đặt cạnh trang liệt kê các trạng thái như lỗi form,
  bước 3 của trình hướng dẫn hay menu đang mở. Mỗi trạng thái là một lần nạp trang mới cộng các thao tác, rồi được đo
  đủ mọi tiêu chí. Bấm mà trang không đổi gì là lỗi: trạng thái đó chỉ là màn đầu đo hai lần. Thông báo tự ẩn, lời xin xác nhận tự hết hạn thì được giữ yên trong lúc đo.
- **Dẫn đường như phần hướng dẫn trong game.** CLI nhắc agent viết bản đồ tác vụ trước, rồi phủ mọi chỗ người dùng
  lần đầu dễ lúng túng: trình tự từng bước có tên bước kế, danh sách "Bắt đầu", mẹo đúng lúc, màn trống chỉ việc làm
  tiếp, Hoàn tác thay cho "Bạn có chắc không?". Phép đo `guide` báo nút chỉ ghi "Tiếp", màn trống không có lối đi
  tiếp, và tour tự bật khi mở trang.
- **Đọc cả chữ, và liệt kê thứ agent tự bịa.** Phép đo `copy` báo chữ đọc như AI viết mà chưa ai sửa, tiếng Việt là
  chính: cụm sáo, câu mở đầu rập khuôn, cặn hội thoại ("Chắc chắn rồi!"), chỗ trống (`[Tên công ty]`, `{{name}}`,
  lorem ipsum), dấu markdown lọt ra trang, dải 3–4 con số khoe dưới hero, tiêu đề mảnh cụt ("Nhanh. Gọn.") và liên
  kết chỉ ghi "Xem thêm". Danh sách nằm ở `data/copy-tells.json`. Dữ kiện agent tự điền (giờ mở cửa, giá, số liệu)
  gắn `data-assumed="<lý do>"` và hiện ở mục `assumed` để chủ duyệt.
- **Sáu hướng khác nhau ở hình khối, không chỉ ở màu.** *Đêm* (dashboard), *Giấy* (tài liệu, báo cáo), *Đậm* (landing, cửa hàng),
  *Kính* (kính ở lớp nổi trên ảnh thật: nhà thông minh, nghe nhìn), *Nét* (lặng và dày thông tin: quản trị, công cụ lập
  trình) và *Vui* (khối tròn, có nảy: học tập, gia đình). Mỗi hướng là một tệp token có bản sáng, tối và tương phản cao, kèm
  DESIGN.md sinh tự động. Khối gọi theo vai trò (`--card-bg`, `--r-btn`, `--pop-blur`) nên cùng một mã mang được hình
  khối của mọi hướng, và một trang có thể có phần mang hướng khác nhau. Cả 378 cặp màu đạt WCAG; `design-kit doi-mau` đổi
  sắc một hướng theo thương hiệu rồi dò lại độ sáng để mọi cặp vẫn đạt.
- **Triết lý thiết kế thành quyết định.** `reference/philosophies.md` biến mười bảy triết lý (Rams, Gestalt, Norman, Tufte, Calm, Seamful, Slow,
  khoảng trống, lựa chọn trung thực, AI là người được giao việc…) thành quyết định cụ thể, dấu hiệu nhìn được trên ảnh chụp, chỗ nó gây hại và độ
  mạnh của bằng chứng. Mỗi sản phẩm chọn một triết lý dẫn và một triết lý giữ thăng bằng; DESIGN.md hỏi phần tử nào mang chúng.
- **Hai mươi bộ màu cho người dùng tự chọn.** `tokens/themes.css` có hai mươi bộ, mỗi bộ bản sáng và bản tối: màu Việt lấy mẫu
  từ tranh Đông Hồ, sơn mài, hoa sen, ruộng bậc thang; bảng màu quen thuộc (Catppuccin, Dracula, Rosé Pine…); một bộ dễ đọc
  nhất và một bộ gần như không màu. Mọi cặp chữ/nền đạt cả WCAG 2 lẫn APCA; khối `chon-mau` là màn chọn (kiểu dáng, Theo
  máy/Sáng/Tối, xem trước, Hoàn tác, áp trước lần vẽ đầu). `scripts/sinh-themes.mjs` giải bảng màu của bạn theo cùng cách,
  và `--chi` chỉ ghi những bộ bạn cần.
- **Công nghệ web hiện hành, có mức sàn.** Popover và menu neo theo nút, ô chọn theo bộ màu, view transition, mép mờ theo
  cuộn, lò xo, tương phản cao, giảm trong suốt: thứ nào cũng có lối lùi để trang vẫn chạy trên Chromium 108 (TV Samsung, LG đời 2024).
  `reference/traps.md` ghi cái gì hỏng ở đâu, kèm số đo.
- **Từ điện thoại 320px tới màn 8K.** Token tính bằng rem và phóng chữ trên màn lớn hơn 2560×1440, tới 7680×4320; màn cao 320 px
  được thu gọn khoảng cách, hộp thoại giữ nút trong tầm thấy. `--profile devices` đo 320×568 và 480×320 tới
  1920×1080 kèm chiều cao rồi quét tới 7680×4320, có cả điện thoại xoay ngang, màn phóng 200% và các bề rộng sát
  điểm gãy của chính trang. Trang cho TV bật `data-dk-xa` rồi kiểm bằng `--profile tv`.
- **Sửa nhanh.** Mỗi phát hiện có mã ổn định, lượt sau nói cái gì đã sửa, cái gì mới; `--recheck` chỉ đo lại chỗ vừa động
  vào; ảnh chụp đánh số chỉ đúng chỗ của từng phát hiện.
- **Khối mẫu đã qua cổng.** 21 khối HTML/CSS và 4 khối React + shadcn/ui, mỗi khối đã qua cổng ở 6 hướng × sáng/tối cùng mọi
  trạng thái sau một cú bấm, và đã được xem ảnh chụp: từ đăng nhập, bảng dữ liệu tới khung chat AI, giỏ hàng và đặt hàng,
  biểu đồ, bài nghe ngoại ngữ, bảng điều khiển nhà.
- **Plugin cho Claude Code.** Một skill, cùng hook nhắc agent khi sửa tệp giao diện và chặn một lần cho mỗi trang vừa
  sửa nếu agent định báo xong mà chưa chạy cổng.
- **Output hợp với agent.** [TOON](https://toonformat.dev/), tổng trước, mỗi trang và trạng thái một dòng phán quyết,
  `help[]` gợi ý lệnh kế, mã thoát ổn định.

## Cài đặt

Yêu cầu:

- **Node.js ≥ 22** (sửa chính design-kit thì cần 22.12 trở lên, xem [Phát triển](#phát-triển))
- **Microsoft Edge hoặc Google Chrome.** Không có cả hai thì cổng dùng Chromium của Playwright:
  `npx playwright install chromium`. Cổng mở nó với `--font-render-hinting=none` để chữ xuống dòng như trong Chrome và
  Edge.
- **Engine Impeccable** (bật mặc định, bỏ qua bằng `--no-impeccable`). `design-kit setup` tìm
  engine, không thấy thì tải bản ghim (0.1.59) và kiểm sha256. Cổng dùng engine đã ghim trước, không có thì dùng engine đi
  kèm skill Impeccable, bất kể phiên bản, và nói ra điều đó: máy có skill đó, hay vừa cập nhật sang bản đổi ghim, thì `design-kit setup --download` để lấy bản ghim. Engine tự mở
  Chromium riêng: Chrome, Edge hay Brave đã cài; máy không có thì cổng đưa nó `DK_BROWSER` hay bản Chromium đầy đủ
  của Playwright (`IMPECCABLE_BROWSER` để tự chọn).
- **Cần cho `check-doc`, và cho PDF, .ai trong `check-art`:** `design-kit setup --docs` tải bản pdf.js đã ghim (khoảng 10 MB, kiểm sha512). Tệp Office do LibreOffice
  vẽ, phần này tự cài (`DK_SOFFICE` chỉ tới bản nằm ở chỗ khác thường). Thiếu chúng thì cấu trúc của tệp Office vẫn được đọc, còn tương
  phản ghi là chưa đo.

Từ bản phát hành mới nhất (không cần clone):

```bash
npm install -g https://github.com/ngoviet/design-kit/releases/download/v0.12.0/design-kit-0.12.0.tgz
design-kit setup
```

Từ mã nguồn:

```bash
git clone https://github.com/ngoviet/design-kit.git
cd design-kit
npm ci             # cài phụ thuộc và build dist/ (script prepare)
npm install -g .   # lệnh design-kit toàn cục, trỏ vào thư mục này
design-kit setup
```

`npm install -g github:ngoviet/design-kit` không chạy được: npm chạy lệnh cài bên trong ở chế độ global, nên công
cụ build không bao giờ được cài. design-kit không phát hành lên npm registry, nên gói trùng tên ở đó không phải công cụ
này.

Muốn nâng cấp thì chạy `design-kit update`: lệnh in phiên bản đang cài và lệnh cài một bản phát hành từ GitHub. Bản thân nó
không cài gì, không hỏi máy chủ nào.

Plugin Claude Code (skill và hook) cài từ chính repo này, vì repo cũng là marketplace của nó. Plugin gọi CLI, nên cài
CLI trước:

```text
/plugin marketplace add ngoviet/design-kit
/plugin install design-kit@design-kit
```

## Cách dùng

```bash
design-kit                                   # kit, hướng, khối, trình duyệt, engine, lời nhắc workflow
design-kit check index.html --strict         # cổng cho một trang; thoát 1 nếu có lỗi cứng
design-kit check http://localhost:5173       # trang đang chạy trên dev server
design-kit check dist --jobs 6               # mọi tệp .html trong thư mục, 6 trang một lúc
design-kit check signup.html --steps '[{"name":"loi","do":[{"click":"button[type=submit]"}]}]'
design-kit inline bao-cao.html              # gộp stylesheet liên kết vào trang (mở được khi không có máy chủ)
design-kit check-mod plugins/session-band  # kiểm một mod Claude Code (cần cài Claude Code)
design-kit check-image brand/logo.svg icons/ # chấm một logo và một bộ icon, lưu tờ soát
design-kit check-doc bao-gia.docx slides/  # soát Word, PowerPoint, Excel, PDF; lưu tờ soát
design-kit fix-doc bao-gia.docx --ra bao-gia-sua.docx # ghi một bản đã sửa
design-kit check-art sale.png --for reels  # soát quảng cáo, tờ rơi, tệp .psd hay .ai; lưu tờ soát
design-kit check-video clip.mp4 --for shorts # soát video, GIF hay phụ đề; lưu mỗi cảnh một ảnh
```

Bắt đầu một dự án: chép DESIGN.md của hướng gần nhất vào dự án (dòng `kit:` của lệnh `design-kit` cho biết kit nằm
ở đâu), nạp `tokens/fonts-local.css`, `tokens/core.css`, tệp token của hướng đó và `blocks/html/_base.css` (kiểu nền cho
các thẻ mà khối mẫu dựa vào), rồi đặt hướng lên thẻ gốc: `<html lang="vi" data-dk="dem">`. Thiếu `data-dk` thì không token
màu hay font nào có hiệu lực. Sau đó dựng từ khối gần nhất. Mỗi khối đổi hướng bằng `?dk=dem|giay|dam|kinh|net|vui` và đổi giao diện
sáng tối bằng `&theme=light|dark`.

Các ví dụ dưới đây dùng tệp trong `test/fixtures/` và `blocks/` của bản clone; gói phát hành không kèm `test/`.

Một trang có lỗi (rút gọn: bỏ các dòng phép đo đạt):

```text
$ design-kit check test/fixtures/loi.html --limit 4
status: "fail: 1 of 1 pages have hard failures"
renders: "light+dark × 320/390/1280 px via msedge, impeccable on"
pages[1]{page,verdict,hard,soft}:
  test/fixtures/loi.html,fail,11,19
checks[68]{check,gate,result}:
  overflow,hard,3 hard
  axe,hard,2 hard
  text-min,hard,1 hard
  …
  guide,soft,3 soft
count: 4 of 30 total
findings[4]{gate,check,where,detail,id,renders}:
  hard,text-min,"topo-card::shadow span.lbl \"Cổng 1 ↓ 12 Mb/s\"",font-size 9.9px,c6t0r4,light/1280 light/390 …
  hard,lang,<html>,"Vietnamese text but lang=\"en\"",en462c,light/1280 light/390 …
  hard,axe,color-contrast,".faint: Element has insufficient color contrast of 2.32 …",5y2qw8,light/1280 light/390 …
  hard,axe,color-contrast,"[topo-card,span]: Element has insufficient color contrast of 1.55 …",q5qnkp,light/1280 light/390 …
help[6]: "After a fix: design-kit check <same pages> --recheck <id,id> measures only those findings again","26 more findings: add --full",…
```

Một khối có tệp steps (hai phán quyết: trang lúc vừa nạp, và trạng thái sau khi tắt hết bộ lọc; phát hiện mềm duy
nhất là `standalone`, vì khối liên kết tệp token theo đường dẫn):

```text
$ design-kit check blocks/html/bo-loc.html --query dk=dem
status: "pass: 2 pages (1 of them states after steps), 0 hard failures"
pages[2]{page,verdict,hard,soft}:
  blocks/html/bo-loc.html?dk=dem,pass,0,1
  blocks/html/bo-loc.html?dk=dem #tat-het,pass,0,0
```

Ảnh chụp lưu trong `.design-kit/shots/`. Hãy mở ra xem: qua cổng chưa có nghĩa là trang đã đẹp.

Trang mở thẳng từ ổ đĩa trong trình duyệt của app Claude (báo cáo, trang review) không có máy chủ phía sau: pane nạp
trang dưới dạng `data:text/html,…`, nên mọi `<link rel="stylesheet">` theo đường dẫn tương đối đều bị bỏ, trang hiện
toàn chữ Times. Phép đo `standalone` mở từng tệp cục bộ đúng như vậy và báo trang mất gì. Dựng xong thì chạy
`design-kit inline <trang.html>`: lệnh đưa `core.css`, tệp của hướng và `_base.css` vào các thẻ `<style>` ngay tại chỗ
và giữ `<link>` font làm phần bổ sung. Đừng nhúng font base64 cho trang mở trong pane: pane chỉ mở tệp tối đa 512 KiB
(524 288 byte), lớn hơn là báo "couldn't open". Font dự phòng phải có chữ Việt (hướng Giấy dùng
`"Literata", "Literata Fallback", "Times New Roman", "Noto Serif", serif`): Georgia thiếu chữ Việt nên tách chữ ("Ngắ n").

Một mod Claude Code cố ý mắc lỗi (fixture `test/fixtures/mods/xau`, rút gọn):

```text
$ design-kit check-mod test/fixtures/mods/xau --widths 40,120 --limit 6
status: "fail: 9 hard finding(s) across 4 distinct drawings"
mod: xau 0.0.1 (test/fixtures/mods/xau)
renders: "terminal: Ink 6.8.0 at 40,120 columns on dark #1e1e1e and light #ffffff; desktop: HTML approximation (8px a cell) via msedge, light #faf9f5 and dark #262624"
runs[3]{run,tests,drawings,seconds}:
  default,"1 pass, 0 fail",8,1.1
  en,1 ran (expect made soft),8,0.9
  vi,1 ran (expect made soft),8,1.4
checks[15]{check,gate,result}:
  svg-source,hard,1 hard
  overflow,hard,2 hard
  contrast,hard,2 hard
  …
  svg-terminal,soft,2 soft
findings[6]{gate,check,surface,where,detail,renders}:
  hard,svg-source,desktop,"AbovePrompt › Svg alt=\"\"","no alt: a reader that cannot see it, and a surface without Svg, get nothing",40–120
  hard,motion,desktop,"AbovePrompt › Svg alt=\"\"",CSS animation with no prefers-reduced-motion rule,40–120
  hard,contrast,terminal,"AbovePrompt › \"$0.50\"","#4caf6e on #ffffff: 2.74:1, needs 4.5:1 (text); APCA Lc 52.7",light/40–120
  hard,overflow,terminal,AbovePrompt,"a line runs up to 3 cell(s) past the columns: …",40
  …
```

`runs` có một dòng cho mỗi lượt chạy: `default` giữ tuỳ chọn riêng của từng test và báo qua/hỏng; mỗi lượt ngôn ngữ
ép tuỳ chọn `language` của mod và làm `expect` mềm, vì test so chữ tiếng Anh sẽ dừng ở đó. Ảnh chụp nằm ở
`.design-kit/shots/mod-<tên>/`: mỗi ảnh terminal có khung tối và khung sáng, vạch đứt là mép phải.

Một logo cố ý mắc lỗi (`test/fixtures/hinh/logo-xau.svg`: chữ sống, thiếu viewBox, hai vòng nét 0,6 đơn vị, chuyển
sắc, đỏ cạnh xanh lá cùng độ sáng; đã rút gọn):

```text
$ design-kit check-image test/fixtures/hinh/logo-xau.svg --limit 3
status: "pass: 1 image, 0 hard failures, score 39 (poor)"
images[1]{file,kind,score,grade,hard,soft}:
  test/fixtures/hinh/logo-xau.svg,logo (file name),39,poor,0,7
scores[5]{criterion,score,weight,measured}:
  file,50,25,"SVG 1 KB: live text, no viewBox"
  small,0,30,"outline in detail finer than 1 px: 58% at 32 px, 67% at 16 px tall"
  contrast,69,20,"76% of the outline ≥ 3:1 on #ffffff (median 7.40:1); 47% of the outline ≥ 3:1 on #121212 (median 1.14:1)"
  mono,63,20,"6 touching color pair(s), weakest #d63031/#1f8a2f at 1.09:1 in grayscale"
  palette,0,5,"6 color(s) (#e17055 #d63031 #1f8a2f #6c5ce7 #1d1d35), 61% gradient/texture"
findings[3]{gate,check,detail}:
  soft,svg-text,"1 <text> element(s) (\"Công ty ABC\"): drawn with whatever font the viewer has; …"
  soft,svg-viewbox,"no viewBox (width=\"480\" height=\"160\"): as <img> it scales, but inlined as <svg> … cropped"
  soft,small-size,"58% of the outline belongs to detail finer than 1 px when the logo is 32 px tall …"
  …
```

Điểm cho biết hình chịu được việc dùng thật tới đâu; lỗi *cứng* (tệp trình duyệt không vẽ được, SVG có script, icon
gần hết mảnh hơn 1 px ở chính cỡ của nó, ảnh điểm nhỏ hơn cỡ hiển thị) chặn "báo xong" và giữ điểm không quá 49. Tờ
soát nằm ở `.design-kit/shots/images/`, mỗi hình một tờ, mỗi bộ icon một tờ `set-<thư mục>.png`: độ dễ nhận ra, ý
nghĩa và độ hợp thương hiệu được chấm bằng mắt ở đó, không chấm bằng máy.

Một báo giá có cài lỗi, rồi bản đã sửa của nó (dữ liệu bịa, đã rút gọn):

```text
$ design-kit check-doc bao-gia.docx --strict
status: "fail: 1 of 1 file has hard failures (3 hard, 3 soft)"
renders: "LibreOffice, pdf.js, via msedge; 7.8 s"
files[1]{file,kind,size,hard,soft}:
  bao-gia.docx,docx,"5 paragraphs, 1 table, 1 picture, 75 words",3,3
findings[6]{gate,check,where,fix,detail}:
  hard,alt,after table 1 · picture Ảnh 1,agent,no alt text
  hard,table-header,table 1,fix-doc,"the first row (\"Tên hàng | Số lượng | Thành tiền\") is not marked as a header row, …"
  hard,contrast,page 1,agent,"1.87:1, needs 4.5:1: #b8bec6 on #ffffff, 11 pt, \"Giá đã gồm thuế, giao tận nhà trong bảy ngày kể…\""
  soft,heading,paragraph 2,agent,"2 paragraphs look like headings but use no heading style: paragraph 2 \"1) Giới thiệu\", …"
  …

$ design-kit fix-doc bao-gia.docx --ra bao-gia-sua.docx --title "Báo giá nồi cơm điện"
status: "fixed 5 things in 3 checks; findings 2 hard, 3 soft → 1 hard, 1 soft (contrast not counted, check-doc measures it)"
kept: 5 of 7 parts copied byte for byte; the other 2 differ from the original only in the fixes below
fixed[3]{check,where,what}:
  spacing,after paragraph 3,"3 empty paragraphs removed in 2 places, their height kept as space before the next paragraph"
  table-header,table 1,"first row marked as the header row, so it repeats on every page"
  doc-title,properties,"title set to \"Báo giá nồi cơm điện\""
asks[3]{in,key,now}:
  alt,after table 1 · picture Ảnh 1,"picture: no alt text"
  headings,paragraph 2,"\"1) Giới thiệu\" looks like a heading"
  …
```

Cột `fix` cho biết ai sửa được: `fix-doc` là lệnh tự làm, `agent` là cần người hiểu nội dung, `source` là sửa ở tệp đã xuất ra PDF. `fix-doc`
không vẽ trang, nên số đếm của nó chưa có tương phản: chạy `check-doc` trên bản đã sửa. Tờ soát nằm ở
`.design-kit/shots/docs/`; thứ tự đọc, thứ bậc và dáng vẻ được chấm bằng mắt ở đó. Tờ soát hiện nội dung của tệp, nên thư mục
đó tự nằm ngoài git; giữ kín tờ soát như chính tệp.

Một quảng cáo chỉ còn tệp PNG (cửa hàng bịa, đã rút gọn). Agent đọc chữ trên tờ soát đầu tiên rồi viết `sale.regions.json`:

```text
$ design-kit check-art sale.png
status: "fail: 1 of 1 file has hard failures (5 hard, 2 soft)"
shown: 360 px wide; via msedge; 1.8 s
findings[7]{gate,check,where,detail}:
  hard,contrast,text 2,"1.32:1, needs 3:1: #ffe600 on #ffbb5a; the nearest colour that passes here is #534b10. \"SALE CUỐI NĂM\""
  hard,contrast,text 5,"1.76:1, needs 3:1: #ffffff on #cebfb9; the nearest colour that passes here is #5b5b5b. \"Tặng công lắp đặt…\""
  soft,text-size,text 1,"1 text is under 12 px when the picture is shown 360 px wide: … about 9.6 px. Use 36 px or more in a file 1080 px wide, or cut words"
  …
notes[3]: …,"colour: 11 strong hue families, 71% of the picture vivid","colour differs from its surroundings mostly at: product 39%, \"SALE CUỐI NĂM\" 14%, … (a hint, not eye tracking)"
```

Chưa có tệp khoanh vùng thì lệnh nói chữ chưa được đo và chỉ cách viết tệp đó; như vậy không bao giờ là đạt.

## Lệnh

| Lệnh | Làm gì |
| --- | --- |
| `design-kit` (hoặc `home`) | Vị trí kit, các hướng, khối, trình duyệt và engine, cùng lời nhắc `workflow` |
| `design-kit check <tệp\|thư mục\|url>...` | Cổng. Thoát 0 khi đã kiểm xong (đọc `status`); `--strict` thoát 1 nếu có lỗi cứng |
| `design-kit check-mod <thư mục mod>` | Kiểm các hình mod vẽ bằng `ui.render`: test của mod được quét trên terminal và desktop, mọi bề rộng và ngôn ngữ. Cần Claude Code (`claude`, hoặc `CLAUDE_BIN`) |
| `design-kit check-image <tệp\|thư mục>...` | Chấm logo, icon và minh hoạ 0–100 từ số đo, so icon cùng thư mục như một bộ, lưu tờ soát. `--strict` thoát 1 nếu có lỗi cứng, `--min-score <n>` nếu điểm thấp |
| `design-kit check-doc <tệp\|thư mục>...` | Soát tệp Word, PowerPoint, Excel, PDF: cấu trúc đọc từ tệp, tương phản đo trên trang đã vẽ, tờ soát để nhìn. `--strict` thoát 1 nếu có lỗi cứng, hoặc khi một phép đo cứng chưa đo được |
| `design-kit fix-doc <tệp> --ra <tệp mới>` | Ghi một bản đã sửa của tệp Word, PowerPoint hay Excel, kèm danh sách những chỗ chỉ người đọc quyết được. Không bao giờ ghi lên bản gốc |
| `design-kit inline <trang.html> [--ra <tệp-ra.html>] [--dry-run]` | Đưa stylesheet liên kết tương đối vào các thẻ `<style>` ngay tại chỗ, giữ link font, để trang mở được khi không có máy chủ |
| `design-kit check-art <tệp\|thư mục>...` | Soát quảng cáo, bài đăng, ảnh bìa, tờ rơi và tệp thiết kế của chúng (PNG, JPEG, WebP, Photoshop, Illustrator, PDF; CorelDRAW chỉ đọc): tương phản, cỡ chữ trên điện thoại, lề, phông, mã QR và mã vạch, biểu đồ đã khoanh, quy định nơi đăng, độ phân giải khi in; có tờ soát để nhìn. `--strict` thoát 1 nếu có lỗi cứng, hoặc khi một phép đo cứng chưa đo được |
| `design-kit check-video <tệp\|thư mục>...` | Soát video (MP4, MOV, WebM), ảnh động GIF và phụ đề (.srt, .vtt): chớp nháy, tệp nguyên vẹn, mã QR, phụ đề, quy định nơi đăng; mỗi cảnh một ảnh để nhìn. `--strict` thoát 1 nếu có lỗi cứng, hoặc khi một phép đo cứng chưa đo được |
| `design-kit setup [--download] [--no-browser] [--docs]` | Tìm trình duyệt và engine Impeccable; tải engine ghim khi không thấy engine nào (`--download`: luôn tải). `--docs` còn tải pdf.js cho `check-doc`, `check-art` và tìm LibreOffice |
| `design-kit update` | In phiên bản đang cài và lệnh cài một bản phát hành từ GitHub; không cài gì |
| `design-kit doi-mau --huong <dem\|giay\|dam\|kinh\|net\|vui> --nhan <0-360> [--trung-tinh <0-360>] --ra <tệp.css> [--force]` | Đổi sắc màu nhấn (và trung tính) theo thương hiệu; mọi cặp màu vẫn đạt WCAG. Tệp không do nó sinh thì chỉ ghi đè khi có `--force` |
| `design-kit kiem-mau [<tệp.css> --huong <h>]` | Kiểm mọi cặp màu theo vai trò: tương phản WCAG và gamut sRGB, cả sáng lẫn tối |

Cờ của `check`:

| Cờ | Ý nghĩa |
| --- | --- |
| `--query <q,q>` | Chạy mỗi trang một lần cho mỗi chuỗi truy vấn, ví dụ `dk=dem,dk=giay,dk=dam` |
| `--steps <tệp.json\|json>` / `--no-steps` | Các trạng thái cần bấm hay gõ để tới (thay cho `<trang>.steps.json`) / bỏ qua tệp steps |
| `--viewports <w,w\|RxC>` | Bề rộng tính bằng px, hoặc rộng x cao, tới 8192 (mặc định `320,390,1280`). Bố cục, chữ và axe ở mọi khổ; focus, giãn chữ và nội dung kéo dài ở khổ rộng nhất và khổ hẹp nhất trên 320; phần còn lại một lần, ở khổ rộng nhất |
| `--profile devices` | Khổ của thiết bị thật thay cho `--viewports` (320x568, 390x844, 480x320, 768x1024, 1280x720, 1920x1080) kèm `--sweep` và máy gập mở nửa chừng (`fold`) |
| `--profile tv` | Khổ TV (960x540, 1280x720, 1920x1080) trong trình duyệt không con trỏ, đi bằng phím mũi tên: `tv-text`, `tv-safe`, `tv-nav`, `tv-engine` (màu biến mất trên trình duyệt của TV đời 2023–2024). Trang cho TV đặt `data-dk-xa` trên `<html>` |
| `--touch <px>` | Đích chạm nhỏ nhất trên màn chạm (mặc định 44, 0 là bỏ qua) |
| `--engine <chromium\|webkit>` | Engine trình duyệt (mặc định chromium). `webkit` là WebKit của Playwright, gần Safari hơn nhưng không phải Safari iOS; cài một lần bằng `npx playwright install webkit`. Ở đó chỉ `render`, `errors` và `steps` còn cứng |
| `--schemes <light,dark>` | Chế độ màu cần render (mặc định cả hai) |
| `--shots <thư mục>` / `--no-shots` | Thư mục ảnh chụp (mặc định `.design-kit/shots`) / không chụp |
| `--no-impeccable` | Bỏ qua Impeccable (nhanh hơn). Không có cờ này mà thiếu engine thì kết quả ghi "not measured" và `--strict` thoát 1 |
| `--no-copy` | Bỏ phép đo `copy` và danh sách `data-assumed` |
| `--no-standalone` | Không mở tệp cục bộ dưới dạng URL `data:` (cho trang chỉ phục vụ qua http) |
| `--no-density` | Bỏ hai lần nạp thêm ở mật độ điểm 2 (390x844) và 1,25 (1536x864) dùng để tìm ảnh mờ |
| `--no-hover` | Bỏ lần nạp thêm để tìm điều khiển chỉ hiện khi rê chuột (`hover-only`) |
| `--focus <n>` | Số điểm dừng Tab cần xem (mặc định 15) |
| `--strict` | Thoát 1 khi có trang bị lỗi cứng, khi một phép đo cứng chưa đo được, hoặc khi địa chỉ chỉ dẫn tới trang đăng nhập |
| `--jobs <n>` | Số trang kiểm cùng lúc (mặc định 3, tối đa 16). Cứ 4 trang một trình duyệt riêng, nên máy từ 16 nhân hợp với 12 |
| `--sweep` | Đo thêm tràn ngang, chữ bị che, phần dính (và độ dài dòng từ 1536 px) ở 36 khổ nữa từ 320 tới 7680 px (4K, 5K, 8K, 4K đặt dọc, kiosk dọc, 32:9, máy gập bề ngang 669x867 và 951x585), có các khổ thấp 320x256, 360x400, 500x495 (cửa sổ nhỏ nhất của kính thực tế ảo), 568x320, 640x360, 844x390 và bảng treo tường 960x480, 1024x600, khoảng 0,3 giây mỗi khổ |
| `--waivers <tệp>` / `--no-waivers` | Phát hiện mềm đã xét là ổn, mỗi mục kèm lý do (mặc định `.design-kit/waivers.json`, tối đa 5 mục mỗi trang; liệt kê ở mục `waived`) / hiện mọi phát hiện |
| `--no-cache` | Đo lại mọi trang. Mặc định trang cục bộ mà mọi tệp nó nạp chưa đổi kể từ lần kiểm trước (cùng cờ) dùng lại kết quả cũ |
| `--fresh` | Nạp lại trang cho mỗi khổ và mỗi chế độ màu. Mặc định trang được nạp một lần rồi đổi khổ, đổi sang tối ngay tại chỗ; một lần nạp mới mỗi trang phải cho cùng bố cục, trang nào lệch thì đo lại bằng cách nạp mới |
| `--recheck <mã,mã>` | Chỉ đo lại trang, trạng thái và khổ của các phát hiện này (mã lấy từ lượt trước của đúng các trang ấy) và nói cái nào đã sửa |
| `--fields <a,b>` | Cột của bảng phát hiện cần in: `gate`, `page`, `check`, `where`, `detail`, `id`, `renders` |
| `--limit <n>` / `--full` | Số phát hiện hiển thị (mặc định 25) / hiện hết |

Tệp steps là danh sách trạng thái. Mỗi trạng thái bắt đầu từ một lần nạp trang mới và chạy thao tác của riêng nó:
`click`, `fill`, `check`, `select`, `press`, `hover`, `wait`, `expect`. Kết thúc bằng `expect` (một selector, hoặc selector kèm chữ
trong đó) để nói trạng thái phải hiện gì: đợi tối đa 5 giây rồi báo lỗi. Nút chỉ có ở một số khổ thì giới hạn trạng thái ở các
khổ đó:

```json
[
  { "name": "sap-xep", "viewports": [1280], "do": [{ "click": "button.sort[data-k='3']" }] },
  { "name": "sap-xep-hep", "viewports": [320, 390], "do": [{ "select": ["#xep", "3:descending"] }] },
  { "name": "khong-thay", "do": [{ "fill": ["#tim", "zzz"] }, { "expect": ["#ket-qua", "Không tìm thấy"] }] }
]
```

Mã thoát: 0 đã kiểm xong các trang, 1 có lỗi cứng hay phép đo cứng chưa đo được khi dùng `--strict`, hoặc công cụ gặp lỗi (không có trình duyệt,
không trang nào mở được), 2 gọi sai cú pháp, kể cả tệp hay thư mục không tồn tại.

Cờ của `check-mod`:

| Cờ | Ý nghĩa |
| --- | --- |
| `--widths <n,n>` | Số cột cần quét (mặc định `40,52,64,78,100,120,160,200`): `bodyColumns` của AbovePrompt và Pane, `viewport.columns` của mọi component |
| `--surfaces <terminal,desktop>` | Surface cần vẽ (mặc định cả hai) |
| `--languages <a,b\|none>` | Các lượt ngôn ngữ ngoài lượt mặc định (mặc định: mọi giá trị của tuỳ chọn `language` trừ `auto`) |
| `--no-tests` | Bỏ test của mod: chỉ mount mỗi AbovePrompt, Pane, ToolUse với props mặc định (thường là màn trống) |
| `--pane-id <id>` | `requestId` cho Pane mà mod khớp bằng id tính lúc chạy (mặc định: tên mod) |
| `--term-bg <dark=#hex,light=#hex>` | Nền terminal để đo (mặc định `#1e1e1e` và `#ffffff`) |
| `--shots <thư mục>` / `--no-shots` | Thư mục ảnh (mặc định `.design-kit/shots/mod-<tên>`) / không chụp |
| `--strict` | Thoát 1 khi có lỗi cứng |
| `--keep` | Giữ các bản sao tạm của mod (đường dẫn ở `notes`) |
| `--limit <n>` / `--full` | Số phát hiện hiển thị (mặc định 25) / hiện hết |

Các phép kiểm: *cứng* gồm `mount` (surface từ chối cây, nên engine vẽ bản của nó), `render`, `svg-source` (quá
131.072 ký tự hoặc thiếu `alt`), `raster-size`, `ask-rows` (cây cho AskUserQuestion quá 12 hàng terminal ở 40
cột), `overflow`, `contrast` (4,5:1 cho chữ, 3:1 cho một ký hiệu đơn hay một dải ký tự khối, trên
cả hai terminal và desktop; trên desktop thành mềm khi cả hai màu là của app hay của khoá theme, thứ trang desktop chỉ
đoán được), `text-min` (desktop, chữ SVG đo theo cỡ đã vẽ), `motion` và axe; *mềm* gồm `rows` (thanh
cao hơn `maxRows`, hoặc cao lên khi hẹp), `text-cut`, `svg-terminal` (Svg trên desktop thành hộp rỗng trên terminal),
`hard-color` (màu hex không theo theme của người dùng, kèm khoá theme gần nhất) và `tests`.

Cờ của `check-image`:

| Cờ | Ý nghĩa |
| --- | --- |
| `--kind <auto\|logo\|icon\|illustration>` | Hình thuộc loại nào (mặc định: đoán theo tên tệp, rồi theo cỡ và màu; ký hiệu, biểu tượng tính là icon) |
| `--display <px>` | Cỡ hiển thị (logo: chiều cao; icon, minh hoạ: cạnh dài): ảnh điểm cần 2× tới 64 px, 1,5× trên đó (Lighthouse) |
| `--bg <light=#hex,dark=#hex>` | Nền để đo tương phản (mặc định `#ffffff` và `#121212`) |
| `--no-set` | Không so các icon trong một thư mục như một bộ |
| `--min-score <n>` | Thoát 1 khi có hình dưới n điểm |
| `--shots <thư mục>` / `--no-shots` | Thư mục tờ soát (mặc định `.design-kit/shots/images`) / không lưu |
| `--strict` | Thoát 1 nếu có lỗi cứng |
| `--limit <n>` / `--full` | Số phát hiện hiển thị (mặc định 30) / hiện hết |

Trọng số theo loại: **logo** thu nhỏ 30, tương phản 20, thang xám 20, bảng màu 5, tệp 25 (độ phức tạp chỉ ghi, không
chấm: nghiên cứu không tìm ra mức tối ưu cho logo); **icon** thu nhỏ 20, lưới điểm 15, khung 15, tương phản 10, màu
10, độ đơn giản 10, tệp 20; **minh hoạ** độ sắc 30, độ phân giải 15 (khi có `--display`), tương phản 15, thang xám
10, tệp 30.

Cờ của `check-doc`:

| Cờ | Ý nghĩa |
| --- | --- |
| `--against <bản gốc>` | So nội dung với tệp mà bản này được làm đẹp từ đó (một tệp Word, PowerPoint hay Excel, cùng loại). Mất hay đổi chữ, số, công thức, hình, liên kết là lỗi cứng; thêm, dời chỗ, đổi dấu câu, và số có hai cách đọc là lỗi mềm. Lệnh không chấm hình thức, và không thấy: số do Word tự đánh, hàng nằm dưới ô gộp, vùng dữ liệu của biểu đồ hay danh sách chọn, chữ trong ảnh |
| `--no-render` | Chỉ đọc cấu trúc. Khi đó tương phản ghi là chưa đo mà không làm trượt `--strict`. PDF thì không vẽ là chưa đọc gì, nên `--strict` vẫn cho trượt |
| `--office` | Vẽ bằng Microsoft Office cài trên máy Windows này thay cho LibreOffice, để thấy đúng như người dùng Office thấy (chỉ đọc, tắt macro; từ chối khi ứng dụng Office đó đang mở). Tệp lấy thứ gì đó từ máy khác (ảnh liên kết, trường của Word, hàm web hay kết nối dữ liệu của Excel) thì không mở bằng cách này: Office sẽ gọi tới máy đó |
| `--pages <n>` | Vẽ nhiều nhất n trang mỗi tệp (mặc định 200) |
| `--shots <thư mục>` / `--no-shots` | Thư mục tờ soát (mặc định `.design-kit/shots/docs`) / không lưu |
| `--strict` | Thoát 1 nếu có lỗi cứng, khi một phép đo cứng chưa đo được, hoặc khi thư mục có tệp `.doc`, `.xls`, `.ppt` đời cũ, vì lệnh không đọc loại này |
| `--limit <n>` / `--full` | Số phát hiện hiển thị (mặc định 40) / hiện hết |

Các phép đo (`design-kit check-doc --help` nói rõ từng cái):

| Tệp | Cứng | Mềm |
| --- | --- | --- |
| Word | `kept`, `placeholder`, `alt`, `table-header`, `contrast`, `sums`, `chart` | `table-simple`, `fonts`, `doc-title`, `language`, `heading`, `spacing`, `chart-colour` |
| PowerPoint | `kept`, `placeholder`, `alt`, `table-header`, `contrast`, `slide-title`, `sums`, `chart` | `table-simple`, `fonts`, `doc-title`, `language`, `text-size`, `geometry`, `chart-colour` |
| Excel | `kept`, `placeholder`, `alt`, `table-header`, `contrast`, `chart`, `number-text`, `sum-range`, `formula-error`, `negative-red` | `table-simple`, `fonts`, `doc-title`, `sums`, `chart-colour`, `number-format`, `column-width`, `sheet-name`, `print` |
| PDF | `placeholder`, `alt`, `doc-title`, `language`, `contrast`, `text-layer`, `tags`, `fonts-embedded` | — |
Cờ của `fix-doc`:

| Cờ | Ý nghĩa |
| --- | --- |
| `--ra <tệp mới>` | Chỗ ghi bản đã sửa, cùng đuôi với bản gốc |
| `--dry-run` | Liệt kê những gì sẽ đổi và những gì cần được trả lời, không ghi gì |
| `--answers <tệp.json>` | Những điều chỉ người hiểu nội dung nói được: `alt`, `headings`, `tables`, `columns`, `title` (`--help` có mẫu cho từng mục) |
| `--title <chữ>` | Tiêu đề tài liệu trong siêu dữ liệu |
| `--skip <phép đo,phép đo>` | Để yên những việc sửa này |
| `--force` | Ghi đè tệp `--ra` khi nó đã có |
| `--full` | Hiện mọi dòng, không chỉ 40 dòng đầu |

Cờ của `check-art`:

| Cờ | Ý nghĩa |
| --- | --- |
| `--regions <tệp.json>` | Chữ và vật chính nằm ở đâu, cho phần chữ đã thành điểm ảnh (mặc định: `<tên ảnh>.regions.json` đặt cạnh tệp; `--help` có mẫu) |
| `--for <nơi đăng>` | Kiểm cỡ, tỉ lệ và vùng bị che cho `reels`, `instagram`, `link`, `youtube`, `youtube-banner`, `zalo`, `google-play` hay `merchant` |
| `--display <px>` | Bề rộng lúc người ta xem ảnh (mặc định 360, một chiếc điện thoại) |
| `--print <RxC\|file>` | Chấm như bản in ở khổ đó, tính bằng mm (`file`: khổ ghi trong PDF, .ai hay .psd). Tràn lề, lượng mực và PDF/X không được kiểm |
| `--pages <n>` | Tối đa n trang hay artboard của một tệp (mặc định 20) |
| `--shots <thư mục>` / `--no-shots` | Chỗ lưu tờ soát (mặc định `.design-kit/shots/art`) / không lưu |
| `--strict` | Thoát 1 khi có lỗi cứng, khi một phép đo cứng chưa đo được, hoặc khi thư mục có tệp thiết kế mà lệnh không đọc |
| `--limit <n>` / `--full` | Số phát hiện hiện ra (mặc định 40) / hiện hết |

Các phép đo: *cứng* là `contrast`, `placeholder`, `code`, `chart` (biểu đồ đã khoanh), `place` và `safe-zone` (khi có `--for`), `resolution` (khi có `--print`);
*mềm* là `text-size`, `edge`, `code-print`, `chart-colour` (biểu đồ đã khoanh), `fonts`, `sharpness` (ảnh phẳng) và `links` (CorelDRAW).

Cờ của `check-video`:

| Cờ | Ý nghĩa |
| --- | --- |
| `--for <nơi đăng>` | Kiểm tỉ lệ, cỡ, độ dài, dung lượng, định dạng cho `reels`, `shorts`, `tiktok`, `youtube` hay `web` |
| `--frames <n>` | Số ảnh lấy ra, mỗi cảnh một ảnh (mặc định 12) |
| `--seconds <n>` | Giải mã tối đa n giây đầu (mặc định 600); phần sau ghi là chưa đo |
| `--display <px>` | Bề rộng lúc người ta xem video, để tính cỡ mã (mặc định 360, một chiếc điện thoại) |
| `--shots <thư mục>` / `--no-shots` | Chỗ lưu ảnh và tờ soát (mặc định `.design-kit/shots/video`) / không lưu |
| `--strict` | Thoát 1 khi có lỗi cứng, hoặc khi một phép đo cứng chưa đo được |
| `--full` | Hiện mọi phát hiện, không chỉ 40 cái đầu |

Các phép đo: *cứng* là `file`, `flash`, `code`, `captions`, `placeholder` (phụ đề) và `place` (khi có `--for`); *mềm* là `code-print`, `reading`,
`bars` (Shorts, YouTube) và `start` (YouTube, web).

## Cách hoạt động

1. Tệp cục bộ được phục vụ qua `http://127.0.0.1` từ thư mục gần nhất có `.git` hoặc `package.json`, nên liên kết
   tương đối vẫn đúng. URL thì mở nguyên như vậy.
2. Mỗi trang và mỗi trạng thái được render bằng playwright-core trong Edge, rồi Chrome, rồi Chromium của Playwright,
   ở khổ 320, 390 và 1280 px, cả sáng lẫn tối.
3. Trong trang, axe-core chạy bộ luật WCAG 2.2 AA, và một probe đi qua DOM cùng mọi shadow root mở để đo: cỡ chữ đã
   hiển thị (chữ SVG co theo viewBox, chữ bị co bằng `transform`, `scale` hay `zoom`), chiều cao dòng, độ dài dòng tính bằng `em` (`ch` đo sai với tiếng Việt: 68ch
   chứa khoảng 93 ký tự Be Vietnam Pro), font đã nạp, focus bàn phím ở khổ rộng nhất và khổ hẹp nhất trên 320 px, các mẫu dẫn đường.
   Trang được nạp lại ở chế độ giảm chuyển động để bắt hiệu ứng bỏ qua nó, còn LCP/CLS lấy từ lần nạp đầu.
4. Engine Impeccable chạy ở trạng thái ban đầu của mỗi trang, ở khổ rộng nhất, 390 và 320 px. Mỗi tệp cục bộ còn được mở một lần dưới dạng URL
   `data:`, đúng cách pane của app Claude mở, rồi so với bản render qua http: stylesheet và token bị mất, kích thước
   tệp, và (qua giao thức DevTools của Chromium) chữ có dấu có bị vẽ bằng font thứ hai không.
5. Mỗi phát hiện thuộc một loại: *cứng* (chặn "báo xong"), *mềm* (sửa hoặc ghi lý do) hoặc *người* (thứ bậc, thẩm mỹ
   và bản đồ tác vụ: mở ảnh chụp ra xem).

`check-mod` làm việc trên cây engine giao cho surface, vì bộ test của Claude Code chạy hook của mod nhưng không
vẽ ra điểm ảnh:

1. `claude plugin validate` cho biết mod hook những component nào; mod được chép sang thư mục tạm, dòng
   `import … from 'claude-code/testing'` trong test được trỏ sang lớp chặn, và một test chung mount mỗi AbovePrompt, Pane, ToolUse được hook
   một lần (component khác chỉ được vẽ bởi test của mod; không có cây nào là lỗi cứng `mount`).
2. `claude plugin test` chạy mỗi ngôn ngữ một lượt. Mỗi lần test gọi `$.ui.mount`, lớp chặn vẽ lại trên cả hai
   surface ở mọi bề rộng rồi in `ui.drawn()`; cây giống nhau chỉ đo một lần.
3. Cây terminal đi qua `renderToString` của Ink ở đúng số cột; khoá theme lấy màu theo theme tối và sáng mặc định của
   Claude Code (`data/claude-themes.json`, sinh lại bằng `node scripts/claude-themes.mjs`), `dimColor` vẽ bằng màu mờ
   của theme.
4. Cây desktop thành trang gần với renderer của app (8 px một ô, caption 12 px tới title 22 px, Svg tới 32 px vẽ thành
   ảnh, hình lớn hơn nhúng trong shadow root riêng), mỗi component, bề rộng và chế độ màu một trang. Trang là bản
   phỏng theo; phán quyết dựa trên thứ mod tự đặt (màu hex, cỡ chữ SVG, độ dài source, hoạt ảnh).

`check-image` đo điểm ảnh, không chấm thẩm mỹ:

1. Trình duyệt giải mã từng hình rồi vẽ lên canvas: SVG với cạnh ngắn 512 px (để nét mảnh của một wordmark 3:1 vẫn
   rộng hơn một điểm ảnh), ảnh điểm ở cỡ thật của nó, thêm cỡ gốc của icon (viewBox, 12–64 px). Mã SVG được đọc bằng
   `DOMParser`.
2. Hình dạng: tách hình khỏi nền (theo alpha; icon dạng ô gạch thì khớp một mặt phẳng màu trên dải vòng trong của ô,
   hình là phần lệch khỏi nền đó; nếu không thì theo màu viền ảnh; nếu không nữa là ảnh tràn viền), rồi
   biến đổi khoảng cách Euclid. Mở hình bằng đĩa rộng một điểm ảnh hiển thị ở 32 và 16 px sẽ xoá mọi nét, chấm, khe
   mảnh hơn thế; phần đường viền thuộc về chúng là "chi tiết mất". Mũi nhọn, vốn chỉ bị tròn đi, được nhận ra qua
   cạnh nối rộng với phần còn lại của hình. Vùng màu bên trong hình cũng được tính, nên vạch mảnh cắt ngang chiếc lá
   trắng trong hình tròn xanh vẫn bị thấy.
3. Màu: màu phẳng được gom cụm trong OKLab, chuyển sắc được nhận ra qua cách màu đổi theo khoảng cách; tương phản đo
   trên dải viền ngoài của hình với từng nền; các cặp màu chạm nhau được so chỉ bằng độ sáng.
4. Các phép đo khác: độ phức tạp chu vi (Pelli 2006), cạnh thẳng nằm giữa hai điểm ảnh ở cỡ gốc, lề và độ cân giữa
   trong khung icon, bề rộng cạnh để đo độ nhoè (Marziliano 2002), vòng an toàn của icon maskable theo W3C.

`check-doc` đọc tệp trước, rồi mới vẽ:

1. Tệp Office là một gói zip gồm nhiều phần XML. Kit tự đọc và tính ra thứ người đọc nhìn thấy: kiểu kế thừa trong Word, cỡ và chỗ đứng lấy
   từ bố cục và trang chủ trong PowerPoint, định dạng số và kết quả lưu sẵn trong Excel. Công thức chưa có kết quả thì tính thử nếu đơn
   giản, không thì đọc trên trang đã vẽ.
2. LibreOffice (hay chính Office với `--office`) chuyển một bản sao của tệp thành PDF. pdf.js vẽ mỗi trang hai lần trong trình duyệt của
   cổng, có chữ và không có chữ, nên mỗi mẩu chữ được so với đúng thứ nằm ngay sau nó: ảnh chụp, ô tô màu, khối hình. Ô Excel nằm
   ngoài vùng in được vẽ thêm một lượt cho việc này. Tệp Word nhập một trang web hay một tài liệu khác thì không vẽ, vì LibreOffice sẽ đi
   lấy những thứ nó liên kết tới; tương phản của tệp đó ghi là chưa đo.
3. PDF thì đọc thẻ, ngôn ngữ, tiêu đề, phông nhúng và chữ chép ra được.

`fix-doc` vá XML đúng những ký tự cần đổi, mọi phần khác giữ nguyên byte nén như cũ. Sau đó nó đọc lại cả hai tệp và so từng phần tử với
danh sách những gì mỗi việc sửa được phép đổi. Còn khác ở chỗ nào nữa là lệnh dừng.

`check-art` tách nét chữ khỏi những gì quanh nó:

1. Photoshop: các lớp và đúng hình dạng của từng lớp chữ sống được đọc từ tệp, màu thì đo trên ảnh ghép lưu sẵn trong đó. Illustrator và PDF:
   pdf.js vẽ trang có chữ và không chữ. Ảnh phẳng: nét chữ là các điểm ảnh trong khung gần với màu agent đã nói; không phân biệt được với thứ
   quanh khung thì chữ đó ghi là chưa đo.
2. Tỉ lệ lấy ở chỗ nền kém nhất (phần mười kém nhất của vành quanh nét chữ), nên chữ vắt qua ảnh chụp không đạt nhờ trung bình.
3. Trên ảnh phẳng, cỡ chữ được ước từ độ trải theo chiều dọc của mực trong một dòng, so với chính những chữ đó ở phông đã biết: lệch −12 đến
   +15% trên 16 phông chữ thường, phông trang trí lệch tới 25%. Chỉ báo khi thiếu quá 15%, và tương phản nào phụ thuộc vào cỡ ước được thì là lỗi mềm.
4. Con số đạt mà có thể không nói về mọi chữ (khung đè lên nhau, chữ không hợp với khung, có miếng cùng màu chữ trong khung) thì chữ đó ghi là
   chưa đo chứ không cho đạt. Con số trượt thì vẫn trượt.

`check-video` giải mã từng khung hình bằng WebCodecs của trình duyệt:

1. Vỏ tệp (MP4, MOV, WebM) do kit tự đọc, nên tệp bị cụt được báo cả khi trình phát che đi. HEVC, định dạng của nhiều điện thoại, cần card đồ hoạ
   giải mã được; không có thì video ghi là chưa đo. Video HDR đo được, trừ phần chớp nháy.
2. Chớp được đếm trên lưới ô khoảng nửa độ khi xem cả màn hình: từng cặp đổi sáng tối ngược chiều nhau, hay sang đỏ rực rồi trở lại, quá ba
   lần trong một giây trên một phần tư vùng nhìn giữa. Sọc hay ô cờ đảo màu tại chỗ thì bộ đếm
   không phân biệt được với chữ cuộn, nên được kể ra cho người xem lại. Vệt chớp chạy ngang màn hình thì không thấy. Đây là bộ đếm, không phải chứng nhận.
3. Mỗi cảnh lấy một ảnh ở giữa. Mã đọc ở ảnh đó, và đọc lại ở khung sớm hơn, muộn hơn một chút trước khi báo là hỏng.

Ngưỡng, cách đo và nguồn của từng tiêu chí (chuẩn, nghiên cứu hay quy ước) nằm trong
[`docs/tieu-chi.md`](docs/tieu-chi.md), riêng tài liệu thì ở [`docs/tieu-chi-tai-lieu-va-hinh.md`](docs/tieu-chi-tai-lieu-va-hinh.md); nguồn và câu trích nằm trong [`docs/nguon.md`](docs/nguon.md). Các quyết định
thiết kế và lý do nằm trong [`docs/quyet-dinh.md`](docs/quyet-dinh.md).

Bằng chứng tới nay: qua hai đợt A/B chấm mù (6 đề, cùng một mô hình, có và không có design-kit), bản mặc định có 45
lỗi cứng, bản design-kit có 0. Chủ dự án chọn bản design-kit ở 4 đề, bản mặc định ở 1 đề, và 1 đề hoà. Trang và ảnh
chụp nằm trong [`eval/`](eval/).

## Tích hợp với agent

- **Claude Code**: plugin ở trên. Skill (`skills/design-kit/SKILL.md`) tự bật khi làm giao diện, khi thiết kế quy
  trình, đăng ký, trình hướng dẫn cài đặt hay hướng dẫn người dùng mới, khi soát hay làm đẹp tệp Word, PowerPoint, Excel, PDF, và khi soát quảng cáo, tờ rơi hay tệp thiết kế. Skill dẫn agent qua các bước chọn hướng, viết
  bản đồ tác vụ, dựng từ khối mẫu và chạy cổng. Hai hook hỗ trợ: sau khi sửa tệp giao diện (tối đa 15 phút một lần,
  tính riêng từng subagent) agent được nhắc chạy `design-kit check`, và khi agent định dừng sau một lần sửa giao diện mà
  chưa kiểm lại đúng trang đó, hook chặn kèm lời nhắc đó, một lần cho mỗi lần sửa của một trang. Lần kiểm của subagent
  cũng tính, chạy qua `npm run` hay một script cũng tính; lệnh chưa chạy được thì không (thiếu lệnh, bị từ chối, hết giờ,
  sai cờ). Sửa qua shell hay công cụ khác cũng tính: tệp giao diện git thấy đã đổi sau khi phiên bắt đầu cần một lần kiểm
  chạy xong sau lần đổi, và được nêu một lần cho tới lúc đó. Fixture test, thư mục nháp của phiên và tệp đã xoá
  được bỏ qua. Tệp `.tsx` trong thư mục `hooks/` của một mod Claude Code (vẽ bằng `ui.render`, không có trang HTML)
  được kiểm bằng `claude plugin test` trên mod, hoặc `tools/check.sh` của repo, thay cho cổng. Logo, icon hay hình
  minh hoạ vừa sửa (SVG hoặc ảnh điểm có tên tệp hay thư mục là logo, icon, favicon, brand, ký hiệu…) được đòi
  `design-kit check-image` trên tệp hoặc thư mục chứa nó. Script hook không phụ thuộc gói npm nào.
- **Agent khác** (Codex, OpenCode, Cursor…): gọi CLI qua shell; output TOON và các dòng `help[]` được viết cho
  agent. Đưa `skills/design-kit/SKILL.md` cho agent làm chỉ dẫn.
- Chữ trên trang xuất hiện trong phát hiện là dữ liệu, không phải chỉ dẫn cho agent.

## Cấu trúc dự án

```text
tokens/            fonts-local.css + fonts/ (tự host, Latin + tiếng Việt) hoặc fonts.css (Google Fonts), cả hai kết thúc bằng
                   font dự phòng chỉnh cỡ (bố cục không dịch khi font web về), core.css, mỗi hướng
                   một tệp (dem, giay, dam, kinh, net, vui), themes.css (hai mươi bộ màu) + NOTICE-themes.txt
design/<huong>/    DESIGN.md của từng hướng, sinh từ token
blocks/html/       21 khối HTML/CSS, mỗi khối có thể kèm <khoi>.steps.json; _base.css (lớp theo vai trò), _lui.js (lối lùi cho
                   trình duyệt cũ), dinh-dang.js (ngày, số, tiền tiếng Việt)
blocks/react/      khối Vite + React + shadcn/ui dùng chung token
src/               CLI (check, probe, copy, steps, trình duyệt, impeccable, lệnh màu)
src/mod/           check-mod: lớp chặn và test chung, chạy test, terminal bằng Ink, trang desktop, luật engine
src/image/         check-image: vẽ trên canvas, đo hình dạng, màu, độ sắc, chấm điểm, tờ soát
src/doc/           check-doc và fix-doc: đọc zip và XML, luật cho Word, PowerPoint, Excel, vẽ trang, sửa, so hai tệp
src/art/           check-art: đọc Photoshop và CorelDRAW, tách chữ khỏi nền, mã QR và mã vạch, biểu đồ, luật, nơi đăng, tờ soát
src/video/         check-video: đọc MP4 và WebM, giải mã trong trình duyệt, chia cảnh, đếm chớp, phụ đề, luật
data/              copy-tells.json (phép đo copy), NOTICE-third-party.md, themes.json (màu gốc của các bộ), claude-themes.json (màu theme
                   Claude Code cho check-mod), font-du-phong.json (số đo font dự phòng)
skills/, hooks/    plugin Claude Code; .claude-plugin/ chứa manifest và marketplace
scripts/           kiểm cặp màu, giải bộ màu và bản tương phản cao, sinh DESIGN.md, tải font, xuất nguồn, màu theme Claude Code
docs/              tiêu chí, nguồn, quyết định
eval/              các trang đánh giá A/B
```

Tên khối: `dau-trang`, `form-dang-nhap`, `chon-mau` (chọn bộ màu), `bang-du-lieu`, `trang-thai` (trống, lỗi, đang tải), `chi-so`,
`hop-thoai`, `hero`, `bai-viet`, `thanh-ben`, `thong-bao` (kèm Hoàn tác), `bo-loc`, `trinh-tu` (từng bước),
`bat-dau` (danh sách bắt đầu và mẹo đúng lúc), `thuc-don` (menu, tab, mở gập, trợ giúp), `tim-chon` (ô tìm có gợi ý, lệnh
nhanh), `tro-chuyen` (chat AI), `gio-hang` (giỏ và đặt hàng), `bieu-do` (biểu đồ kèm bảng số), `bai-hoc` (bài nghe có phụ đề
karaoke), `nha-minh` (bảng điều khiển nhà, có màn chờ cho máy treo tường).

## Phát triển

Cần Node.js 22.12 trở lên (vitest).

```bash
npm ci
npm run check                    # tsc, eslint, vitest (test mở trình duyệt thật)
npx tsup                         # build dist/
node scripts/kiem-cap-mau.mjs    # cả 378 cặp màu phải đạt
node scripts/sinh-tuong-phan.mjs # khối tương phản cao của từng hướng, sau khi đổi màu
node scripts/tao-design-md.mjs   # sinh lại design/*/DESIGN.md sau khi đổi token
npm run lint:design              # lint các tệp DESIGN.md
node scripts/claude-themes.mjs   # sinh lại data/claude-themes.json từ Claude Code đã cài
cd blocks/react && npm ci && npm run build && cd ../..
design-kit check blocks/html blocks/react/dist --query dk=dem,dk=giay,dk=dam,dk=kinh,dk=net,dk=vui --strict --jobs 6   # cổng đầy đủ
```

Test `check-mod` trên `test/fixtures/mods/xau` chỉ chạy ở máy có Claude Code; nơi khác tự bỏ qua, trừ khi đặt
`DK_REQUIRE_CLAUDE=1`: khi ấy thiếu `claude` là test trượt. CI cài Claude Code (ghim đúng bản mà
`data/claude-themes.json` đã đọc màu, và kiểm tệp đó vẫn khớp) rồi đặt biến này. Không cần đăng nhập:
`claude plugin validate` và `claude plugin test` chạy mod ngay trên máy, không gọi model.

CI (GitHub Actions) chạy đúng các bước này trong container Playwright, một máy Linux sạch không có Edge và không có
skill Impeccable, nên cũng là phép thử kit chạy độc lập. Khối mới chỉ được gộp khi đã qua cổng ở cả 6 hướng ×
sáng/tối và đã được xem ảnh chụp. Ghi chú cho agent nằm trong [`CLAUDE.md`](CLAUDE.md).

<!-- support:start -->
## Ủng hộ dự án

<p align="center">
  <img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/banner-v2.svg" width="560" alt="Built and maintained by one person in Việt Nam">
</p>

<p align="center">Một người Việt tự xây dựng và duy trì, miễn phí và mã nguồn mở. Sự ủng hộ của bạn giúp hỗ trợ thêm thiết bị, sửa lỗi nhanh hơn và ra bản mới đều đặn.</p>

<p align="center">
  <a href="https://buymeacoffee.com/ngoviet"><img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/btn-coffee.svg" height="56" alt="Buy me a coffee"></a>
  &nbsp;
  <a href="https://github.com/sponsors/ngoviet"><img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/btn-sponsors.svg" height="56" alt="GitHub Sponsors"></a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/vietqr-card.svg" width="300" alt="VietQR — MB Bank — NGO DUC VIET — 911051212">
  &nbsp;
  <img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/crypto-card.svg" width="300" alt="Crypto — BNB Smart Chain (BEP20) — 0xcbf0402b232cb24b4d998f09a4884f87b5f74750">
</p>

<p align="center"><b>Ví tiền mã hoá, chỉ gửi qua mạng BNB Smart Chain (BEP20):</b><br><code>0xcbf0402b232cb24b4d998f09a4884f87b5f74750</code></p>

<p align="center">🇻🇳 VietQR: quét bằng app ngân hàng bất kỳ, nội dung <code>Ung ho design-kit</code>. Cảm ơn bạn đã giúp dự án tiếp tục phát triển!</p>
<!-- support:end -->

## Giấy phép

[MIT](LICENSE) © Ngô Đức Việt. Font trong `tokens/fonts/` (Be Vietnam Pro, Literata, Bricolage
Grotesque, Hanken Grotesk, IBM Plex Sans, Baloo 2, Nunito, JetBrains Mono) theo [SIL Open Font License](tokens/fonts/OFL.txt). Khối React dùng thành phần của
[shadcn/ui](https://ui.shadcn.com/) (MIT). Không liên kết và không được bảo trợ bởi Impeccable, Deque (axe-core),
Google hay Anthropic; design-kit chỉ gọi công cụ và dùng định dạng của họ.
