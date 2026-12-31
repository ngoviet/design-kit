# Tiêu chí cho tài liệu, bản in, đồ họa và truyền thông

Nối tiếp [`docs/tieu-chi.md`](tieu-chi.md) sang những thứ không phải giao diện web: tệp Office, PDF, bản in, tem nhãn, biểu đồ,
ảnh quảng cáo, video, thư, ảnh do AI tạo. Lập ngày 29/12/2026.

**Word, PowerPoint, Excel và PDF có lệnh đo** (`design-kit check-doc`) và lệnh sửa ra tệp mới (`design-kit fix-doc`): mục 1 và 3 ghi tên phép
đo của từng dòng. **Ảnh để đăng, tờ rơi và tệp thiết kế có `design-kit check-art`** (30/12/2026): tên phép đo ở mục 6. **Video, ảnh động và tệp phụ đề có `design-kit check-video`** (31/12/2026): mục 6 và 7. **Mã QR, mã vạch và biểu đồ** đo trong cả ba lệnh đó: mục 4 và 5. **Mọi dòng khác chưa có lệnh nào đo**, nên cổng của chúng là **người**: agent tự kiểm theo cột "Cách kiểm" rồi ghi kết quả vào
báo cáo; không có phát hiện không có nghĩa là đạt. Cột "Khi có phép đo" là mức đề xuất cho lúc viết lệnh, chưa có hiệu lực.

Loại nguồn:

- **luật**: văn bản pháp luật Việt Nam, đọc trên Công báo. Chỉ ràng buộc đúng đối tượng ghi ở đầu mục.
- **chuẩn**: tổ chức tiêu chuẩn hoặc cơ quan nhà nước (W3C, ETSI, GS1, EBU, GWG, PDF Association, thống kê Anh, Access Board của Mỹ).
- **nghiên cứu**: bài có số liệu.
- **hãng**: quy định của nền tảng, nhà sản xuất, nhà in. Hay đổi: đọc lại trang trước khi dùng.
- **quy ước**: ngưỡng của công cụ khác hoặc của kit, chưa có nghiên cứu đỡ.

Câu trong ngoặc kép có đường dẫn đi kèm đã được so nguyên văn với trang gốc ngày 29/12/2026 (`research-axi verify`, chủ đề
`design-kit-tai-lieu-hinh` trên máy đã tra).

## Cách làm chung

1. Đọc cấu trúc tệp gốc: chữ, kiểu, bảng, công thức, hình, biểu đồ.
2. Vẽ ra hình đúng cỡ người xem sẽ thấy: trang giấy, slide, ảnh thu về bề rộng điện thoại.
3. Đo trên cả cấu trúc lẫn hình. Chỗ nào không đo được thì ghi "chưa đo" kèm lý do.
4. Sửa ra **tệp mới**, không ghi đè bản gốc.
5. So nội dung hai tệp: đoạn chữ, số, công thức, hình, biểu đồ. Khác chỗ nào ngoài chủ ý thì dừng.
6. Vẽ lại, đo lại, rồi mở ảnh ra xem.

`fix-doc` làm sẵn bước 4 và 5: ghi ra tệp mới, và so từng phần tử với bản gốc trước khi ghi. Sửa bằng công cụ khác thì tự làm hai bước đó. Cách
làm đẹp sau khi đã đúng: `skills/design-kit/reference/documents.md`.

Bước 5 không thay được bước 6. Trong lượt thử 29/12/2026, một tệp Excel khớp nội dung từng ô mà cứ bốn dòng lại có một dòng hiện thành
phần trăm: chỉ ảnh vẽ lại mới cho thấy. Bước 6 cũng không thay được bước 5: thư viện `exceljs` bỏ mất biểu đồ khi lưu mà không báo gì.
Một nghiên cứu về slide cho kết quả cùng chiều: tầng cấu trúc chỉ bắt được khoảng nửa số lỗi, "from 50.4% at L1 to 98.4% across all
levels" ([DeskEval-Slides][deskeval]).

Tệp có tên khách hàng, công nợ không đưa vào mẫu thử, trang chia sẻ hay câu tìm. Mẫu thử dùng dữ liệu bịa.

## Các loại, và chỗ để tìm

| Nhóm | Gồm | Kit đo được gì hôm nay | Tiêu chí |
| --- | --- | --- | --- |
| Giao diện | web, app, TV, kiosk, máy gập, mod terminal | `check`, `check-mod` | [`tieu-chi.md`](tieu-chi.md) |
| Hình nhỏ | logo, icon, favicon, minh hoạ | `check-image` | [`tieu-chi.md`](tieu-chi.md), mục "Hình" |
| Trang HTML không phải app | slide HTML (reveal.js, Marp), báo cáo, sơ đồ hay infographic dựng bằng HTML | `check`, như một trang web; luật riêng của slide chưa có | mục 1 và 5 |
| Văn phòng | Word, Excel, PowerPoint; Google Docs, Sheets, Slides xuất ra tệp Office; biểu mẫu; văn bản hành chính | `check-doc` và `fix-doc` với .docx, .pptx, .xlsx, khuôn mẫu và bản có macro. Văn bản hành chính: chưa có | mục 1 và 2 |
| Đọc trên màn hình | PDF, EPUB | `check-doc` với PDF. EPUB: chưa có | mục 3 |
| Bản in | tờ rơi, catalogue, danh thiếp, bao bì, tem nhãn, QR, mã vạch, phiếu in nhiệt, biển hiệu, standee, băng rôn | `check-art --print`: cỡ chữ, độ phân giải, tương phản, phông. và mã QR, mã vạch (kể cả khi không in: `check-art`, `check-video`). Tràn lề, lượng mực, PDF/X, nội dung bắt buộc của tem nhãn: chưa có | mục 4 |
| Số liệu thành hình | biểu đồ, bảng số liệu, infographic, sơ đồ, bản đồ | biểu đồ trong tệp Office: `check-doc`; biểu đồ trong ảnh, khi agent khoanh từng cột, từng lát: `check-art`. Sơ đồ, bản đồ, infographic: chưa có | mục 5 |
| Ảnh để đăng | quảng cáo, bài mạng xã hội, story, carousel, ảnh sản phẩm, ảnh bìa, Open Graph, ảnh cửa hàng ứng dụng | `check-art`, cả khi chỉ còn ảnh phẳng | mục 6 |
| Chuyển động, thư, tài liệu mã nguồn | video, phụ đề, GIF, email HTML, README | `check-video` với MP4, MOV, WebM, GIF, .srt, .vtt. Thư, README: chưa có | mục 7 |
| Nội dung do AI tạo | ảnh, video, giọng nói | chưa có | mục 8 |
| Tệp thiết kế | PSD, AI, CDR, Canva | `check-art` với PSD, PSB, AI, PDF xuất từ Canva; CDR chỉ đọc phông, ảnh liên kết, chữ | mục 9 |

**Chưa có tiêu chí riêng**, dùng tạm nhóm gần nhất và ghi rõ trong báo cáo: bản vẽ kỹ thuật, sơ đồ điện, sơ đồ mặt bằng; CV, chứng nhận,
thực đơn, thiệp, poster khoa học; sách, tạp chí; sticker, hoa văn, phông chữ; thông báo đẩy, widget, mặt đồng hồ, màn e-ink; bảng hiệu số;
3D, AR, giao diện trong game; chữ nổi; ITF-14, Micro QR, mã 2D của GS1.

## 1. Tài liệu văn phòng

| Tiêu chí | Ngưỡng | Đo bằng (`check-doc`) | Cổng | Loại, nguồn |
| --- | --- | --- | --- | --- |
| Nội dung còn nguyên | Sau khi sửa, mọi đoạn chữ, số, công thức, hình, biểu đồ còn đủ; chỗ đổi có chủ ý được liệt kê | `fix-doc` so từng phần tử của hai tệp trước khi ghi; khác ngoài danh sách việc sửa thì không ghi. Làm đẹp bằng công cụ khác: `kept` (`check-doc <bản mới> --against <bản gốc>`) báo cứng chữ, số, công thức, hình, liên kết bị mất hay bị đổi, đơn vị hay loại tiền mất đi, hàng cột bị ẩn; báo mềm phần thêm vào, dời chỗ, đổi dấu câu, và con số có hai cách đọc. Không xét số do Word tự đánh, hàng nằm dưới ô gộp, vùng dữ liệu của biểu đồ, chữ trong ảnh: người xem | cứng | quy ước (thử 29/12/2026) |
| Bảng tính đúng | Số lượng nhân đơn giá ra thành tiền; tổng, thuế gõ tay khớp với các dòng bên trên | `sums` (chỉ phán khi chính bảng đó cho thấy cách tính: đủ dòng khớp thì dòng lệch mới là lỗi. Con số nào sai thì phải hỏi người viết) | cứng; Excel: mềm | quy ước |
| Chữ thay thế | Hình, biểu đồ có chữ thay thế nói nội dung, không phải tên tệp hay đường dẫn | `alt` (thiếu, là tên tệp, đường dẫn, hay tên máy đặt như "Picture 4"; hình đánh dấu trang trí thì bỏ qua). Chữ có đúng nội dung không: người xem | cứng | hãng: "All objects have alt text and the alt text doesn’t contain image names or file extensions." ([Microsoft][ms-r]) |
| Hàng tiêu đề của bảng | Bảng có khai hàng tiêu đề; sang trang thì hàng đó lặp lại | `table-header` (Word: hàng lặp lại; PowerPoint: cờ Header Row; Excel: đối tượng bảng). Tiêu đề hai tầng thì đánh dấu cả hai. Bảng nhãn và giá trị không có hàng tiêu đề nên bỏ qua; chưa chắc là bảng hay mẫu điền thì mềm. Excel báo mềm khi hơn 40 hàng nằm dưới một hàng tiêu đề không được giữ yên lúc cuộn | cứng | hãng: "Tables and/or blocks of cells have the header box selected or a header row indicated." ([Microsoft][ms-r]). Phần lặp lại và mức 40 hàng là quy ước |
| Bảng đơn giản | Bảng dữ liệu không gộp ô, tách ô, lồng bảng | `table-simple` (bảng không kẻ, chỉ để dàn trang thì không tính) | mềm | hãng: "Tables are simple rectangles with no split cells, merged cells, or nesting." ([Microsoft][ms-r]) |
| Phông | Tối đa hai họ phông; không còn phông mã cũ (`.Vn…`, `VNI-…`), vì chữ dưới phông đó không phải Unicode nên tìm, chép, đọc bằng máy đều sai | `fonts` (tính cả phông kế thừa; phông ký hiệu và emoji không tính) | mềm | quy ước |
| Chữ giữ chỗ | Không còn `lorem`, `TODO`, `[insert`, `Click to add` | `placeholder` (cả "[Điền…", "Bấm để thêm…"; đo cả PDF) | cứng | quy ước, mở rộng từ danh sách trong [skill pptx của Anthropic][an-pptx] |
| Tương phản | ≥ 4,5:1; chữ lớn ≥ 3:1 | `contrast` (vẽ mỗi trang hai lần, có chữ và không có chữ, rồi so màu nét với đúng nền phía sau; chữ lớn là từ 18 pt, hoặc 14 pt đậm; vạch gạch bỏ không phải nền; ô Excel ngoài vùng in vẽ thêm một lượt để đo) | cứng | chuẩn: EN 301 549 V4.1.1 mục 10.1.4.3, "the non-web document shall satisfy the WCAG 2.2 Success Criterion 1.4.3 Contrast (Minimum)." ([ETSI][etsi]) |
| Tiêu đề trong siêu dữ liệu | Có, và nói chủ đề; PDF xuất ra lấy tiêu đề này | `doc-title` (trống, là tên tệp, hay tên máy đặt như "PowerPoint Presentation") | mềm | chuẩn, câu gốc ở dòng PDF của mục 3; để mềm với tệp Office là quy ước |
| Ngôn ngữ (Word, PowerPoint) | Chữ Việt khai là tiếng Việt | `language` (hơn một phần năm chữ Việt khai tiếng khác hay không khai; hoặc quá nửa số chữ của tệp không khai tiếng nào) | mềm | chuẩn, câu gốc ở dòng PDF của mục 3; hai mức tính và việc để mềm là quy ước |
| Word: tiêu đề thật | Tiêu đề dùng kiểu Heading, không nhảy cấp | `heading` (đoạn ngắn, đậm hết hay to hơn thân bài từ 2 pt mà không mang kiểu tiêu đề. Phần trước đoạn văn đầu tiên coi là đầu thư, bìa: ở đó chỉ tính dòng có đánh số) | mềm | hãng: "do not skip heading levels" ([Microsoft][ms-w]) |
| Word: khoảng cách | Cách đoạn bằng kiểu đoạn, không bằng đoạn trống hay dấu cách | `spacing` | mềm | quy ước |
| PowerPoint: tiêu đề slide | Mỗi slide có tiêu đề nằm trong ô tiêu đề thật | `slide-title` | cứng | hãng: "All slides have titles." ([Microsoft][ms-r]) |
| PowerPoint: cỡ chữ | ≥ 18 pt, tính cả cỡ kế thừa từ bố cục và cỡ sau khi tự co | `text-size` (bỏ số trang, chân trang) | mềm | hãng: "Use a larger font size (18pt or larger), sans serif fonts, and sufficient white space." ([Microsoft][ms-p]) |
| PowerPoint: thứ tự đọc | Đối tượng xếp theo thứ tự nhìn | chưa đo: người xem | người | hãng: "Objects on a slide are in a logical order." ([Microsoft][ms-r]) |
| PowerPoint: hình học | Không phần tử nào ra ngoài khung quá 8 px; hai phần tử không đè nhau quá 12% diện tích cái nhỏ; ảnh không méo quá 5%; lề ≥ 0,5 inch | `geometry` (ảnh tràn mép, và chữ cố ý đặt lên ảnh hay ô có nền thì không tính) | mềm | quy ước: hằng số của [genoffice][genoffice] và [skill pptx của Anthropic][an-pptx] |
| Excel: kiểu dữ liệu | Số lưu dạng số, ngày lưu dạng ngày; không ô số nào là chữ | `number-text` (bỏ cột mã, số điện thoại, tài khoản, số phiếu, địa chỉ IP; không có gì cho thấy cột đó là lượng thì mềm). Cột lẫn hai loại tiền, cột có dãy số dài chưa rõ là mã hay lượng, ngày bị đọc ngược một nửa: báo kèm lý do, không tự đổi | cứng | quy ước: `SUM` bỏ qua số lưu dạng chữ mà không báo ([aintmathing][aintmathing]) |
| Excel: dạng số | Số tiền từ năm chữ số có dấu ngăn hàng nghìn; tỉ lệ không để nguyên phần lẻ dài; ngày trong một cột theo một thứ tự | `number-format`. Dấu hiện ra là dấu chấm hay dấu phẩy do cài đặt vùng của máy người mở, không nằm trong tệp | mềm | quy ước. Riêng sổ sách kế toán là luật: "sau chữ số hàng nghìn, hàng triệu, hàng tỷ phải đặt dấu chấm (.); khi còn ghi chữ số sau chữ số hàng đơn vị thì sau chữ số hàng đơn vị phải đặt dấu phẩy (,)" ([Luật Kế toán, Điều 11 khoản 2][luat-kt]; khoản 3 cho dùng dấu phẩy ngăn hàng nghìn khi báo cáo về công ty mẹ ở nước ngoài, kèm chú thích) |
| Excel: vùng cộng | Công thức tổng phủ đủ các dòng dữ liệu | `sum-range` (ô tổng nằm dưới chính cột nó cộng thì cứng, nằm chỗ khác thì mềm; tổng cộng dồn, tổng theo từng đợt mà công thức khác đã cộng nốt phần còn lại, hàng "trong đó", số mang sang từ kỳ trước thì không tính) | cứng | quy ước ([aintmathing][aintmathing]) |
| Excel: ô báo lỗi | Không ô nào hiện `#REF!`, `#DIV/0!`, `#NAME?`, `#VALUE!` | `formula-error` (đọc kết quả lưu sẵn; chưa có thì tính thử; không tính được thì đọc trên trang in. `#N/A` có thể là chủ ý nên bỏ qua) | cứng | quy ước |
| Excel: số âm | Không chỉ báo bằng màu đỏ | `negative-red` | cứng | hãng: "Cells in an Excel worksheet don't use red-only formatting for negative numbers." ([Microsoft][ms-r]) |
| Excel: bề rộng cột | Số nằm vừa cột, không thành `####` hay bị làm tròn | `column-width` (ước theo số chữ số và cỡ chữ) | mềm | quy ước |
| Excel: tên trang tính | Tên nói nội dung, không để `Sheet1`; không trang trống | `sheet-name` | mềm | hãng: "Sheets in the workbook include descriptive information and there are no blank sheets." ([Microsoft][ms-r]) |
| Excel: in ra giấy | Vừa bề ngang trang, hàng tiêu đề lặp lại mỗi trang; ghi cỡ chữ sau khi co | `print` (số trang ước từ chiều cao hàng, nên bảng vừa khít một trang có thể in ra hai; cỡ chữ nằm ở `notes`) | mềm | quy ước |

`fix-doc` tự sửa những dòng không cần hiểu nội dung: đoạn trống dùng làm khoảng cách, hàng tiêu đề của bảng, ô tiêu đề slide, ảnh kéo giãn, số và ngày lưu thành
chữ, số âm chỉ tô đỏ, bề rộng cột, thiết lập in, ngôn ngữ, tiêu đề tệp. Nó hỏi lại chỗ phải hiểu nội dung: chữ thay thế, cấp tiêu đề, cách đọc một con số có hai
nghĩa. Phông, màu, cỡ chữ, bố cục là việc của agent.

Chưa đo: biểu đồ nằm trong tệp (mục 5), chữ trong ảnh, chính tả, tệp `.doc`, `.xls`, `.ppt` đời cũ.

## 2. Văn bản hành chính

Nghị định 30/2020/NĐ-CP, Phụ lục I ([Công báo][nd30]). Đối tượng: "Nghị định này áp dụng đối với cơ quan, tổ chức nhà nước và doanh nghiệp
nhà nước". Doanh nghiệp tư nhân và cá nhân dùng như một quy ước quen thuộc, không phải nghĩa vụ. Đã tra 1.233 văn bản ban hành từ 27/06/2024
đến 18/12/2026, chưa thấy văn bản sửa đổi hay thay thế; đó không phải lời khẳng định nghị định còn nguyên hiệu lực.

Khi có phép đo: cứng nếu người dùng khai là văn bản của cơ quan nhà nước, ngoài ra chỉ ghi chú. Cách kiểm: đọc tệp.

| Tiêu chí | Ngưỡng |
| --- | --- |
| Khổ giấy | A4 dọc, 210 × 297 mm; bảng biểu rộng không tách thành phụ lục thì được đặt ngang |
| Lề | "Cách mép trên và mép dưới 20 - 25 mm, cách mép trái 30 - 35 mm, cách mép phải 15 - 20 mm" |
| Phông | Times New Roman, Unicode theo TCVN 6909:2001, màu đen |
| Thân văn bản | Cỡ 13 đến 14, canh đều hai lề, lùi đầu dòng 1 hoặc 1,27 cm, cách đoạn từ 6 pt, giãn dòng từ dòng đơn đến 1,5 |
| Quốc hiệu, Tiêu ngữ | Quốc hiệu in hoa, đậm, cỡ 12 đến 13. Tiêu ngữ in thường, đậm, cỡ 13 đến 14, bên dưới có đường kẻ dài bằng dòng chữ |
| Số trang | Đánh từ 1, chữ số Ả Rập, cỡ 13 đến 14, giữa lề trên, không hiện ở trang đầu |

## 3. PDF và EPUB

| Tiêu chí | Ngưỡng | Đo bằng (`check-doc`) | Cổng | Loại, nguồn |
| --- | --- | --- | --- | --- |
| PDF: lớp chữ | Không trang nào chỉ là một tấm ảnh; chữ chép ra đúng tiếng Việt | `text-layer` (trang chỉ có ảnh, chữ chép ra thành ký tự rác, phông mã cũ; trang chỉ có nét vẽ mà không có chữ thì mềm) | cứng | quy ước: luật `DOC-004`, `TXT-004` của [outloud][outloud] |
| PDF: thẻ | Mọi nội dung có thẻ, hoặc được đánh dấu là trang trí | `tags` (tệp có thẻ; không chữ nào nằm ngoài thẻ. Nét vẽ nằm ngoài thẻ: chưa xét) | cứng | chuẩn: "Content is neither marked as Artifact nor tagged as real content." ([Matterhorn 1.1][matterhorn]) |
| PDF: tiêu đề | Có tiêu đề nói rõ tài liệu, không phải tên tệp; trình đọc hiện tiêu đề đó | `doc-title`; nghĩa của tiêu đề thì người xem | cứng | chuẩn: "the non-web document shall have a title that describes the name, topic, or purpose." ([ETSI][etsi]); Matterhorn 06-003, 07-001 |
| PDF: ngôn ngữ | Có khai ngôn ngữ | `language` (bài tiếng Việt mà khai tiếng khác cũng trượt) | cứng | chuẩn: "The default human language of each non-web document can be programmatically determined." ([ETSI][etsi]) |
| PDF: phông và hình | Phông nhúng đủ; hình có chữ thay thế | `fonts-embedded`, `alt` | cứng | chuẩn: "font program is not embedded.", "tag alternative or replacement text missing." ([Matterhorn 1.1][matterhorn]) |
| PDF: tương phản | Như mục 1 | `contrast` | cứng | chuẩn: [ETSI][etsi] |
| EPUB: siêu dữ liệu | Có đủ bộ siêu dữ liệu trợ năng | chưa đo: đọc tệp OPF | người (đề xuất: cứng) | chuẩn: "EPUB publications MUST include the following accessibility metadata:" ([EPUB Accessibility 1.1][epub]) |
| EPUB: mức WCAG | Tối thiểu WCAG 2.0 mức A | chưa đo: đọc tệp, vẽ, người xem | người (đề xuất: cứng) | chuẩn: "MUST, at the minimum, meet the requirements of WCAG 2.0" ([EPUB][epub]) |
| EPUB: trang | Sách có điều hướng theo trang thì có danh sách trang | chưa đo: đọc tệp | người (đề xuất: cứng) | chuẩn: "An EPUB publication MUST include a page list." ([EPUB][epub]) |

PDF không sửa thẳng: sửa ở tệp gốc rồi xuất lại, bật thẻ và đặt tiêu đề.

Không báo "đạt PDF/UA" chỉ bằng máy: chính Matterhorn ghi "47 failure conditions usually require human judgment.". Ba dòng EPUB đọc từ tệp
nguồn trong kho của W3C, chưa đối chiếu với bản công bố.

## 4. Bản in, tem nhãn, biển

### PDF đem in

Số của GWG2015, biến thể tờ rời bốn màu `GWG_SheetCmyk_2015` ([đặc tả][gwg]). GWG 2022 đòi đăng nhập nên chưa đọc. Nhà in đưa yêu cầu riêng thì
theo nhà in.

| Tiêu chí | Ngưỡng | Cách kiểm | Khi có phép đo | Loại, nguồn |
| --- | --- | --- | --- | --- |
| Chuẩn tệp | PDF/X-4 | đọc tệp | cứng | chuẩn: "ISO Compliancy (4.1) Error PDF/X-4:2010" |
| Độ phân giải ảnh màu, ảnh xám | Tính ở cỡ in: trên 224 ppi là đủ, từ 149 ppi trở xuống là lỗi | điểm ảnh chia cho cỡ đặt | cứng / mềm | chuẩn: "Image Resolution for Grayscale and Color Images (4.26) Error Warning 149 ppi 224 ppi" |
| Độ phân giải khổ lớn | Từ A2 trở lên: tối thiểu 100 đến 150 dpi | như trên | mềm | hãng: "Large-format prints (A2 or larger): minimum 100 to 150 dpi" ([Kern][kern]) |
| Tổng mực | ≤ 320%, trung bình trên ô 15 mm | tách bản CMYK rồi đo | mềm | chuẩn: "Total Ink Area Coverage (4.22) Warning A=320% B=15mm" |
| Chữ nhỏ | Từ 8 pt với chữ pha hai mực trở lên hoặc chữ trắng khoét nền | đọc tệp | mềm | chuẩn: "Small Text (4.16) Warning 8.0" |
| Tràn lề | Theo nhà in, thường 2 đến 3 mm | so BleedBox với TrimBox, xem ảnh | mềm | hãng: "Beschnittzugabe: 2 mm" ([druck.at][druckat]), "plus bleed on every edge (3mm on most products" ([fprint][fprint]). Chưa thấy số trong chuẩn chính thức |

### Nhãn hàng hóa

Nghị định 37/2026/NĐ-CP ([Công báo][nd37]), hiệu lực từ 23/01/2026, thay Nghị định 43/2017/NĐ-CP và 111/2021/NĐ-CP. Áp cho hàng hóa lưu thông tại
Việt Nam, có ngoại lệ (đọc nghị định). Đã tra 997 văn bản ban hành đến 18/12/2026, chưa thấy văn bản sửa đổi; không phải lời khẳng định còn nguyên hiệu lực.

| Tiêu chí | Ngưỡng | Cách kiểm | Khi có phép đo | Căn cứ |
| --- | --- | --- | --- | --- |
| Đủ nội dung | Bằng tiếng Việt: tên hàng hóa; tên và địa chỉ tổ chức, cá nhân chịu trách nhiệm; xuất xứ; nội dung khác theo Phụ lục I của loại hàng | đối chiếu danh sách | người | Điều 42 khoản 1 |
| Cỡ chữ | Đọc được bằng mắt thường. Nghị định không đặt một cỡ tối thiểu chung: mốc "cỡ chữ tối thiểu 0,9 mm" nằm trong định nghĩa hàng nhỏ, tức chỉ khi nội dung bắt buộc không vừa ở cỡ đó mới được ghi rút gọn trên nhãn vật lý, phần còn lại đưa sang tài liệu kèm theo hoặc nhãn điện tử | đo trên bản in | người | Điều 37 khoản 2, 3: "Kích thước của chữ và số phải bảo đảm đủ để đọc bằng mắt thường" |
| Số đo lường | Cỡ chữ số ghi khối lượng, thể tích theo pháp luật về đo lường (kit chưa đọc văn bản đó) | hỏi người phụ trách | người | Điều 37 khoản 2 |
| Màu | Chữ của nội dung bắt buộc tương phản với nền. Nghị định không nêu tỉ số; kit dùng 4,5:1 | vẽ rồi đo | cứng | Điều 38: "chữ, chữ số phải có màu tương phản với màu nền của nhãn hàng hóa"; số 4,5 là quy ước |
| Chữ nước ngoài | Không lớn hơn chữ tiếng Việt | đo | cứng | Điều 39 khoản 2, với hàng sản xuất và lưu thông trong nước |

### QR, mã vạch, phiếu in nhiệt, biển hiệu

| Tiêu chí | Ngưỡng | Cách kiểm | Khi có phép đo | Loại, nguồn |
| --- | --- | --- | --- | --- |
| QR: viền trắng | ≥ 4 ô mỗi phía | `code`: giải mã rồi đo quanh mã | cứng | hãng: "QR Code requires a four-module wide margin at all sides of a symbol." ([DENSO WAVE][qr-code]) |
| QR: cỡ ô | ≥ 4 điểm in mỗi ô (máy 203 dpi: khoảng 0,5 mm) | `code-print`: ≥ 0,33 mm (bốn điểm ở 300 dpi) khi có `--print`; trên màn hình thì theo cỡ ảnh lúc xem | mềm | hãng: "DENSO WAVE recommends for stable operations that each module is made up of 4 or more dots." ([DENSO WAVE][qr-cell]) |
| QR: màu | Ô đậm trên nền sáng; không in đỏ trên trắng | `code-print`: đậm trên nhạt và còn dư mã sửa lỗi; mã không đọc ra thì là `code` | mềm khi vẫn đọc được, cứng khi không | hãng: "It is impossible to read a QR Code with the combination of white background and a red QR Code" ([DENSO WAVE][qr-faq]) |
| EAN-13 | Bán lẻ: bề rộng vạch đơn vị 0,26 đến 0,66 mm; ở cỡ 80% viền trắng trái 2,90 mm, phải 1,85 mm | đo trên hình | cứng | chuẩn: "Retail POS: 80% - 200% (X-dimension 0.26mm - 0.66mm)." ([GS1 Australia][ean]) |
| Quét thử | Quét được bằng máy thật, ở cỡ in thật | người | người | quy ước |
| Nội dung mã (`code`) | Không còn địa chỉ mẫu; VietQR đúng mã kiểm; đúng thứ mà chữ trong ảnh nói (agent ghi trong tệp khoanh vùng) | giải mã | cứng | quy ước |
| Phiếu in nhiệt: bề rộng | Không vượt số điểm của máy. Khổ 58 mm: 360 điểm ở TM-T88VII, 420 điểm ở TM-T20III; vì vậy để thành cấu hình | đếm điểm ảnh | cứng | hãng: "58 mm width paper printing: 50.8 mm (2.0"), 360 dots" ([Epson][epson88]); [TM-T20III][epson20] |
| Biển: chiều cao chữ | Chân chữ cách sàn 1015 đến 1780 mm: 16 mm, nhìn từ xa hơn 1830 mm thì cộng 3,2 mm cho mỗi 305 mm. Cách sàn tới 3050 mm: từ 51 mm; cao hơn nữa: từ 75 mm | người dùng khai tầm nhìn và độ cao treo | mềm | chuẩn của Mỹ, chỉ tham khảo: "5/8 inch (16 mm), plus 1/8 inch (3.2 mm) per foot (305 mm) of viewing distance above 72 inches (1830 mm)" ([ADA 703.5.5][ada]) |
| Biển: nét chữ | Nét dày 10 đến 30% chiều cao chữ | đo trên hình | mềm | như trên: "Stroke thickness of the uppercase letter “I” shall be 10 percent minimum and 30 percent maximum" ([ADA][ada]) |

## 5. Số liệu thành hình

| Tiêu chí | Ngưỡng | Cách kiểm | Khi có phép đo | Loại, nguồn |
| --- | --- | --- | --- | --- |
| Trục của cột (`chart`) | Cột và vùng tô bắt đầu từ 0 | đọc tệp biểu đồ; ảnh thì so chiều dài cột với con số ghi trên nó. Trục để tự động mà số nhỏ nhất từ 5/6 số lớn nhất trở lên thì Excel tự cắt trục: chỉ nhắc mềm, vì phần mềm khác vẽ khác | cứng (kit chọn; nguồn chỉ khuyên) | chuẩn: "breaking the numerical axis distorts these relative proportions" ([thống kê Anh][uk-charts]); IBCS 2.0 kể "Charts with value axes not starting at zero" là lỗi ([IBCS][ibcs]). Cách Excel chọn trục tự động: "the automatic minimum for the y-axis is zero" khi chênh lệch quá 16,667% ([Microsoft, bản lưu][excel-axis]). Ghi dấu cắt trục không gỡ được: "the subjective impact of axis truncation is persistent across visualizations designs" ([Correll][correll]) |
| Số khớp hình (`chart`) | Nhãn, tổng, phần trăm khớp dữ liệu; các lát bánh cộng đủ 100%, không có lát "Tổng" | so nhãn với dữ liệu trong tệp | cứng | quy ước: các luật của [chartcrime][chartcrime] |
| Số màu phân loại (`chart-colour`) | ≤ 4 | đếm | mềm | chuẩn: "We recommend a limit of four categories as best practice for basic data visualisations" ([thống kê Anh][uk-colours]) |
| Tương phản hai mảng kề (`chart-colour`) | ≥ 3:1 ở phần cần để hiểu | đọc màu, hoặc vẽ rồi đo | mềm (kit chọn: có nhãn số ngay trên hình thì vẫn đọc được) | chuẩn: WCAG 1.4.11, "of at least 3:1 against adjacent color(s)" ([W3C][wcag-1411]); "all adjacent colours need at least a 3 to 1 contrast ratio" ([thống kê Anh][uk-colours]) |
| Nhãn trực tiếp | Đủ chỗ thì ghi nhãn lên phần tử thay cho chú giải | người xem | mềm | chuẩn: "you should try to label stacks directly instead of using a legend" ([thống kê Anh][uk-charts]) |
| Sơ đồ: đường nối | Đi liền mạch, ít cắt nhau; không có ngưỡng | đo hình học trong SVG | mềm | nghiên cứu, sau độ dài đường đi: "the two most important factors are continuity and edge crossings" ([Ware][ware]) |
| Cỡ chữ trong hình | ≥ 12 px ở cỡ hiển thị thật | đo sau khi co | mềm | quy ước: cùng mức `text-min` |
| Bản đồ: số lớp màu | Thang tuần tự ≤ 9 lớp, không loại nào quá 12 | đếm mục chú giải | mềm | nghiên cứu: "for maps ranging from 3 to 12 classes", "because further divisions within the scheme are perceptually unreliable" ([ColorBrewer][brewer]). Mức chặn là quy ước |
| Infographic: độ rối, độ sặc sỡ | Không chấm, chỉ ghi | người xem | người | nghiên cứu: hai số đo này "explain 34% of the variance" của điểm ưa thích, bài không nêu ngưỡng ([CHI 2015][chi2015]) |

## 6. Ảnh để đăng

### Mọi ảnh phẳng

| Tiêu chí | Ngưỡng | Cách kiểm | Khi có phép đo | Loại, nguồn |
| --- | --- | --- | --- | --- |
| Chữ trên ảnh (`contrast`) | ≥ 4,5:1; chữ lớn ≥ 3:1, "lớn" là 24 px (đậm: 18,7 px) ở cỡ lúc xem | nền lấy ở phần mười kém nhất của vành 3 đến 9 điểm quanh nét chữ, rồi từng chữ cái một; chữ có trong tệp mà không thấy trên hình cũng là lỗi | cứng; mềm khi cỡ chữ ước được nằm sát mốc "lớn", hay khi viền hoặc quầng bóng ôm kín nét tự nó đủ mức (bóng mờ 2,7:1 thì vẫn là cứng) | chuẩn: "The visual presentation of text and images of text has a contrast ratio of at least 4.5:1" ([ICT Baseline][ict]) |
| Cỡ chữ trên điện thoại (`text-size`) | ≥ 12 px khi ảnh thu về bề rộng 360 px, tức 36 px trên ảnh rộng 1080; in ra giấy: ≥ 8 pt | so độ trải dọc của nét với cùng chuỗi ở phông biết trước (lệch −12 đến +15% ở phông chữ thường); tệp có chữ sống thì đọc thẳng | mềm, chỉ báo khi thiếu quá 15% | quy ước: cùng mức `text-min`; [huashu-design][huashu] cũng đặt 36 cho ảnh rộng 1080 |
| Chữ Việt đủ dấu | Cả dòng vẽ từ một phông; dấu không chạm dòng trên | người xem ảnh phóng to | người | quy ước: CH-05, CH-06 trong [`tieu-chi.md`](tieu-chi.md) |
| Điểm chính | Nhìn thoáng là biết bán gì và làm gì tiếp | người xem | người | nghiên cứu: không chấm bằng mô hình nhìn ảnh, chúng "act as insensitive automatic raters" ([PosterIQ][posteriq]) |
| Ảnh sản phẩm (`--for merchant`) | Đủ lớn, không chèn chữ khuyến mãi, không đóng dấu | đọc cỡ; người xem | mềm | hãng: "At least 500 x 500 pixels", "Don’t use an image that contains promotional elements or overlays" ([Google Merchant Center][gmc]) |
| Lề (`edge`) | Chữ cách mép ≥ 3% cạnh ngắn | khung chữ so với mép ảnh | mềm | quy ước của kit: khung ứng dụng bo góc, nhà in xén |
| Chữ giữ chỗ (`placeholder`) | Không còn "lorem ipsum", TODO, [điền …] | đọc chữ | cứng | quy ước, cùng luật với `check-doc` |
| Phông (`fonts`) | Tối đa hai họ phông; không dùng phông mã cũ (VNI-…, .Vn…) | đọc tệp PSD, AI, PDF, CDR | mềm | quy ước, cùng luật với `check-doc` |
| Độ nét (`sharpness`) | Cạnh sắc nhất rộng ≤ 3,5 điểm | bề rộng cạnh ở giữa ảnh | mềm | quy ước, cùng phép đo với `check-image` |
| Ảnh liên kết (`links`) | Không còn ảnh trỏ ra ổ đĩa của người vẽ | đọc tệp CDR | mềm | quy ước |
| Độ phân giải khi in (`resolution`) | Như bảng "PDF đem in" ở mục 4 | cỡ ảnh chia cho khổ in (`--print`) | cứng dưới 150 ppi, mềm dưới 225; từ A2 trở lên mềm dưới 100 | chuẩn và hãng, xem mục 4 |

Vì sao agent đọc chữ còn máy chỉ đo: lượt thử 29/12/2026 trên một ảnh quảng cáo bịa, nhận dạng chữ tiếng Việt chỉ đọc đủ một trong sáu dòng. Agent ghi chữ,
khung, màu áng chừng vào `<tên ảnh>.regions.json`; chữ nào không tách được khỏi nền thì ghi là chưa đo, không bao giờ tính là đạt. Bản đồ "khác màu với xung quanh"
tính từ điểm ảnh, không phải đo mắt người: chỉ dùng để gợi ý. **Không có điểm đẹp xấu**: bố cục, thứ bậc, ảnh chụp do người xem tờ soát chấm, theo bảng trong
`skills/design-kit/reference/artwork.md`.

Cỡ chữ trên ảnh phẳng, đo 30/12/2026 bằng 384 mẫu (16 phông × 8 câu × 3 cỡ): lấy cả chiều cao nét lệch tới +31%, lấy độ trải dọc rồi chia cho độ trải của cùng câu vẽ bằng
Arial và Times lệch −12 đến +15%. Phông trang trí lệch hơn: Gabriola −25%, Impact và Comic Sans +19%. Chữ không hợp với khung của nó, hay giãn cách xa, thì cỡ ghi là chưa đo, và mức 3:1
hay 4,5:1 lấy theo cỡ lớn nhất có thể có.

### Quy định của nơi đăng (đọc 29/12/2026, đọc lại trước khi dùng)

`check-art --for <nơi>` đo những dòng có tên cờ: cỡ, tỉ lệ, định dạng, phần diện tích chữ là `place` (cứng), chữ và vật chính nằm trong phần bị che là `safe-zone` (cứng). TikTok
và App Store không có cờ: một nơi bắt tải tệp mẫu, một nơi có quá nhiều cỡ máy.

| Nơi đăng | Quy định | Nguồn |
| --- | --- | --- |
| Reels, quảng cáo (`reels`) | Khung 9:16, chừa 35% phía đáy không đặt chữ, logo | "Keep the bottom 35% of your 9:16 creative free of text, logos, and other key elements" ([Meta][reels]) |
| Instagram, đăng qua API (`instagram`) | Tỉ lệ 4:5 đến 1.91:1 | "Must be within a 4:5 to 1.91:1 range" ([Meta][ig]) |
| Open Graph (`link`) | Rộng từ 1080 px; dưới 600 × 315 chỉ hiện ô vuông nhỏ | "at least 1080 pixels in width for best display on high resolution devices" ([Meta][og]); [câu hỏi thường gặp][og-faq] |
| TikTok In-Feed, quảng cáo | Video dọc từ 540 × 960; vùng an toàn đổi theo khổ, tải tệp mẫu của họ | "The safe zone size is determined by the dimension" ([TikTok][tiktok]) |
| YouTube, ảnh bìa video (`youtube`) | Nên 3840 × 2160, rộng tối thiểu 640 | "Have a resolution of 3840 x 2160 pixels for videos" ([Google][yt]) |
| YouTube, ảnh bìa kênh (`youtube-banner`) | Tối thiểu 2048 × 1152 (16:9); chữ và logo nằm trong 1235 × 338 ở cỡ đó | "the safe area for text and logos: 1235 x 338 px" ([Google][yt-banner]) |
| Zalo Ads (`zalo`, trang ghi năm 2020) | 1024 × 533; chữ tối đa nửa diện tích | "Tổng diện tích văn bản/ chữ không quá 50% diện tích hình ảnh" ([Zalo][zalo]) |
| Google Play (`google-play`: ảnh nổi bật) | Icon 512 × 512, tối đa 1024 KB; ảnh nổi bật 1024 × 500; ảnh chụp cạnh 320 đến 3840, JPEG hoặc PNG 24 bit không trong suốt, ít nhất hai ảnh | "with each side between 320 px and 3,840 px" ([Google][play]) |
| App Store | Tối đa 10 ảnh mỗi cỡ máy; bảng cỡ có 1320 × 2868 | "can upload up to 10 screenshots per device size in .jpeg, .jpg, or .png formats" ([Apple][appstore]) |

`check-video --for <nơi>` (đọc 31/12/2026):

| Nơi đăng | Quy định | Nguồn |
| --- | --- | --- |
| Reels, quảng cáo (`reels`) | Khung 9:16. Phần bị che thì đo trên từng ảnh lấy ra: `check-art --for reels` | như bảng trên |
| YouTube Shorts (`shorts`) | Vuông hoặc dọc, tối đa ba phút; không thêm dải đen | "square or vertical aspect ratio up to three minutes in length" ([Google][yt-shorts]); "avoid adding padding or black bars directly to your video" ([Google][yt-ratio]) |
| TikTok In-Feed, quảng cáo (`tiktok`) | Dọc từ 540 × 960, ngang từ 960 × 540, vuông từ 640 × 640; tối đa 10 phút, 500 MB, từ 516 kbps; MP4, MOV (trang còn nhận .mpeg, .3gp, .avi, lệnh không đọc) | "bitrate of at least 516 kbps" ([TikTok][tiktok-video]) |
| YouTube (`youtube`) | Phần mục lục (moov) ở đầu tệp: phép đo `start`, mềm; dải đen: `bars`, mềm | "moov atom at the front of the file (Fast Start)" ([Google][yt-upload]) |
| Trang web (`web`) | Mục lục ở đầu tệp, để phát được trước khi tải xong | cùng nguồn; áp cho web là quy ước |

## 7. Video, phụ đề, thư, README

| Tiêu chí | Ngưỡng | Cách kiểm | Khi có phép đo | Loại, nguồn |
| --- | --- | --- | --- | --- |
| Phụ đề tiếng Việt (`reading`) | ≤ 42 ký tự mỗi dòng, ≤ 2 dòng; người lớn ≤ 17 ký tự mỗi giây; mỗi câu hiện 5/6 đến 7 giây | đọc tệp .srt, .vtt; hai câu chồng giờ cũng báo | mềm | hãng: "Adult programs: Up to 17 characters per second" ([Netflix, tiếng Việt][nf-vi]); "Maximum duration: 7 seconds per subtitle event" ([Netflix, chung][nf]) |
| Phụ đề hiện được (`captions`) | UTF-8; giờ đúng dạng trình phát đọc; không câu nào kết thúc trước khi bắt đầu, hay bắt đầu sau khi video đã hết | đọc tệp, so với độ dài video cùng tên | cứng | quy ước |
| Chữ giữ chỗ trong phụ đề (`placeholder`) | Không còn "lorem ipsum", TODO | đọc tệp | cứng | quy ước, cùng luật với `check-doc` |
| Tệp nguyên vẹn (`file`) | Mọi khung giải mã được, đủ độ dài đã khai | giải mã trong trình duyệt | cứng | quy ước |
| Chớp nháy (`flash`) | Không quá ba lần trong một giây, trừ khi dưới ngưỡng chớp của WCAG | giải mã mọi khung, đếm trên lưới ô nửa độ khi xem cả màn hình 1024 × 768; tính cả chớp đỏ; vùng đếm là một phần tư của khung 10 độ. Sọc, ô cờ đảo màu tại chỗ thì nhắc mềm và ghi "chưa đo", vì trên lưới giống chữ cuộn: phải có người xem đoạn đó | cứng | chuẩn: WCAG 2.3.1, "anything that flashes more than three times in any one second period" ([W3C][wcag-231]); ngưỡng: "(25% of any 10 degree visual field on the screen)" ([W3C][wcag-flash]); "the video should be analyzed for risks at full screen" ([W3C][wcag-231u]) |
| Vùng an toàn trên truyền hình | Hành động cách mép 3,5%, chữ và đồ họa 5% | đo khung | mềm | chuẩn: "The action safe area is 3.5% and the graphics safe area is 5%" ([EBU R 95][ebu]) |
| Thư HTML: dung lượng | ≤ 102 KB phần HTML | đếm byte | mềm | quy ước, theo SendGrid; chưa thấy trang của Google: "is larger than 102KB, Gmail will generally clip the message" ([SendGrid][sendgrid]) |
| Thư HTML: ảnh có liên kết | Có chữ thay thế | đọc mã | cứng | quy ước của ngành: "if the image is linked it’s not decorative it’s functional" ([Email Markup Consortium][emc]) |
| README: cấp tiêu đề | Mỗi lần chỉ tăng một bậc | `markdownlint` MD001 | mềm | quy ước: "Heading levels should only increment by one level at a time" ([markdownlint][md001]) |
| README: ảnh | Có chữ thay thế | `markdownlint` MD045 | mềm | quy ước ([markdownlint][md045]) |

Bộ đếm chớp là của kit, trên lưới ô, không phải chứng nhận: đài truyền hình đòi phép thử riêng của họ. Không thấy được: một vệt chớp chạy ngang màn hình. Video HDR thì phần chớp ghi là chưa đo, vì ngưỡng
cho HDR khác. Âm lượng, lời nói, phụ đề có khớp lời nói không, chữ trong hình ở lại bao lâu: chưa có phép đo; chữ trong hình thì lấy ảnh lệnh lưu ra rồi đưa qua `check-art`.

## 8. Nội dung do AI tạo

Luật Trí tuệ nhân tạo 134/2025/QH15, Điều 11 ([Công báo][luat134]), hiệu lực từ 01/03/2026. Nghị định 142/2026/NĐ-CP, Điều 17 và 18
([Công báo][nd142]), hiệu lực từ 01/05/2026. Đã tra các văn bản ban hành đến 18/12/2026, chưa thấy sửa đổi; không phải lời khẳng định còn nguyên hiệu
lực. Nghĩa vụ chia theo vai, và dùng AI chưa đủ để phải gắn nhãn: xem nội dung có rơi vào đúng trường hợp dưới đây không.

| Vai, trường hợp | Phải làm | Căn cứ |
| --- | --- | --- |
| Nhà cung cấp hệ thống AI | Đánh dấu âm thanh, hình ảnh, video do hệ thống tạo ra ở dạng máy đọc được. Văn bản không bắt buộc | Luật Điều 11 khoản 2; Nghị định Điều 17 khoản 1 |
| Người đưa nội dung ra công chúng, nội dung dễ gây nhầm về sự kiện, nhân vật, nguồn gốc | Thông báo rõ ràng | Luật Điều 11 khoản 3; Nghị định Điều 18 khoản 1 |
| Người đưa ra công chúng âm thanh, hình ảnh, video giả lập ngoại hình, giọng nói người thật, hoặc tái hiện sự kiện thực tế | Gắn nhãn dễ nhận biết: "phải được gắn nhãn dễ nhận biết để phân biệt với nội dung thật" | Luật Điều 11 khoản 4; Nghị định Điều 18 khoản 2 |
| Hình thức nhãn | Thấy được trước hoặc đúng lúc xem; đặt trên nội dung, ở tiêu đề, mô tả, chú thích, giao diện nền tảng, hoặc phát bằng âm thanh; "Không được thiết kế theo cách che giấu hoặc làm giảm khả năng nhận biết bản chất của nội dung" | Nghị định Điều 18 khoản 3, 5 |
| Không phải gắn nhãn | Chỉnh kỹ thuật cho đẹp hơn mà không đổi bản chất; sửa chính tả, tóm tắt, dịch không làm sai nội dung; dùng nội bộ; nghiên cứu, thử nghiệm không đưa ra công chúng | Nghị định Điều 18 khoản 4 |

Ngoài luật Việt Nam:

- Ảnh sản phẩm đưa lên Google phải giữ siêu dữ liệu AI: "All images created using generative AI must contain meta data indicating that the image was
  AI-generated" ([Google Merchant Center][gmc]). Nén hay cắt ảnh bằng công cụ xóa siêu dữ liệu là làm mất nó.
- C2PA (chuẩn): tệp có nguồn gốc thì "The active manifest is required to be the last C2PA Manifest superbox" ([bản 2.4][c2pa]). Không có C2PA không có nghĩa là
  không phải AI.
- Liên minh châu Âu, Điều 50 AI Act: đầu ra "are marked in a machine-readable format and detectable as artificially generated or manipulated"
  ([bản sao không chính thức][aia]). Chỉ để tham khảo; bán vào châu Âu thì đọc bản gốc trên EUR-Lex.

## 9. Tệp thiết kế: đọc và sửa được tới đâu

Thử ngày 29/12/2026, trên tệp mẫu công khai, trừ các dòng ghi "mới đọc tài liệu".

| Loại | Đọc | Sửa | Điều kiện |
| --- | --- | --- | --- |
| Photoshop (PSD, PSB) | `check-art` tự đọc lớp, chữ, phông, cỡ, màu, khuôn nét từng lớp chữ và ảnh ghép. So với `ag-psd` trên 762 tệp mẫu công khai (30/12/2026): mọi tệp đọc được lớp; một tệp có ảnh ghép cụt thật (khai 40.000 byte, còn 1.606) nên báo là hỏng. Bảy tệp `ag-psd` không mở được nên không so. Ở phần còn lại chữ, phông, cỡ khớp hết, nhưng cả kho chỉ có 63 lớp chữ, và hai tệp có lớp chữ thiếu khuôn nét nên màu ở đó ghi là chưa đo; ảnh ghép khớp 51 trên 51 tệp có ảnh đối chiếu. CMYK, Lab, 32 bit, tệp lưu không kèm ảnh ghép: màu ghi là chưa đo | Kit không ghi. `ag-psd` (MIT) ghi lại được cỡ và màu chữ, ảnh ghép chỉ vẽ lại khi mở bằng Photoshop | không cần gì thêm |
| Illustrator (AI) | `check-art` vẽ qua phần PDF nhúng (một tệp thật), khi người vẽ lưu với "Create PDF Compatible File" ([Adobe][ai-pdf]). Lưu không kèm phần đó thì bên trong chỉ có một trang báo, và lệnh nói là chưa đo | Chưa thử | `design-kit setup --docs` (pdf.js) |
| CorelDRAW (CDR) | Từ bản X4 là gói ZIP: `check-art` đọc chữ, tên phông, khổ, ảnh liên kết, ảnh xem trước. Mới có **một** tệp thật để thử. Hình thì không đo: LibreOffice vẽ tệp đó sai (chữ chồng lên nhau), nên phải xuất PDF hay PNG từ CorelDRAW | Không ghi được `.cdr` | không cần gì thêm |
| Canva | `check-art` đo bản tải về: PDF Print giữ chữ sống, PNG thì phải khoanh. Đọc thẳng từ Canva thì mới đọc tài liệu: máy chủ MCP chính thức có công cụ đọc, xuất và sửa thiết kế ([Canva][canva]) | Mới đọc tài liệu | tài khoản Canva; vài công cụ cần gói trả tiền |
| Bộ Adobe | Mới đọc tài liệu: trình nối "Adobe for Claude is also available in Claude Code." ([Adobe][adobe-claude]) | Mới đọc tài liệu | tài khoản Adobe cho phần lớn việc |
| Ảnh phẳng, không còn tệp gốc | `check-art` đo tương phản, cỡ chữ, màu, vị trí sau khi agent khoanh vùng | Không sửa được chữ trong ảnh: đưa góp ý theo mục 6, hoặc dựng lại | không cần gì thêm |

Vẽ tệp Office ra hình: LibreOffice chạy được không cần người trông. Không dựng dịch vụ tự động trên Microsoft Office: Microsoft "does not currently recommend, and
does not support, Automation of Microsoft Office applications from any unattended" ([Microsoft][ms-auto]). `check-doc --office` chỉ để kiểm thêm, chạy tay, lúc có người
ngồi ở máy.

## 10. Không nhập, vì chưa có nguồn đọc được

- Cỡ chữ tối thiểu cho Word, Excel, phiếu in nhiệt. Đừng mượn số 18 pt của PowerPoint.
- Ảnh Open Graph 1200 × 630; ảnh bìa YouTube 1280 × 720 và 2 MB: không thấy trên các trang của hãng đã đọc.
- Vùng an toàn 14% trên, 6% hai bên của Meta: trang gốc không cho máy đọc.
- Cỡ ảnh của Shopee, Lazada: chỉ thấy ở bên thứ ba. TikTok Shop có trang quy định, nhưng cho người bán ở Mỹ.
- "5 đến 7 lớp màu" trên bản đồ; bề rộng 600 px cho thư HTML; tương phản bằng số cho QR và mã vạch.
- GWG 2022, ISO 14289, ISO 15930, ISO/IEC 18004, ISO 3864-1: chưa đọc bản gốc.

## 11. Đừng biến thành luật

- "Đặt sản phẩm vào điểm một phần ba": trên ảnh và tranh chất lượng cao, quy tắc này "seems to play only a minor, if any, role" ([Amirshahi 2014][thirds]).
- "Càng rực càng bắt mắt": độ rực không đi cùng độ đẹp (c108, c109, xem [`tieu-chi.md`](tieu-chi.md)).
- "0,9 mm là cỡ chữ tối thiểu của nhãn hàng": xem mục 4.
- "Nghị định 30 áp cho mọi văn bản": chỉ cơ quan, tổ chức nhà nước và doanh nghiệp nhà nước.
- "Ảnh có dùng AI thì phải dán nhãn": xem mục 8.
- "Đạt PDF/UA" từ kết quả của máy: xem mục 3.

## 12. Mã nguồn đáng học

Đọc ngày 29/12/2026, chưa cài và chưa chạy dự án nào. Ngày là lần đẩy mã gần nhất.

| Dự án | Giấy phép, ngày | Học được gì | Giới hạn |
| --- | --- | --- | --- |
| [archforge][archforge] | MIT, 12/12/2026 | Kiểm `.pptx` chỉ từ XML. Cỡ chữ tính qua cả chuỗi kế thừa và tự co. Chỗ không kiểm được là một phát hiện riêng (`W18`) và làm trượt ở chế độ chặt | Python; luật phông tập trung vào chữ Trung, Nhật, Hàn |
| [genoffice][genoffice] | Apache-2.0, 29/12/2026 | Kiểm bố cục slide bằng hình học thuần, không ảnh, không mô hình; phát hiện nào sửa được bằng hình học thì kèm luôn thao tác sửa | Gắn với bộ vẽ riêng |
| [skill pptx của Anthropic][an-pptx] | Apache-2.0 (tệp LICENSE của skill), 22/12/2026 | Vẽ lại, tìm lỗi, chỉ vẽ lại slide vừa sửa; danh sách chữ giữ chỗ; lề và khoảng cách | Là hướng dẫn cho agent, không phải cổng |
| [chartcrime][chartcrime] | Apache-2.0, 29/12/2026 | Đọc biểu đồ trong tệp Office, so hình với số: "Bars or areas on an axis that does not start at zero", lát bánh không đủ 100%, nhãn gõ tay lệch dữ liệu | Repo tạo ngày 26/12/2026 |
| [aintmathing][aintmathing] | Apache-2.0, 28/12/2026 | Kiểm tổng, phần trăm, ngày thứ trong PDF và Office. Hai mức: sai chứng minh được, và chỗ cần xem lại | Repo tạo ngày 25/12/2026; chưa thử với số viết kiểu Việt Nam |
| [outloud][outloud] | Apache-2.0, 06/10/2026 | Luật ngữ nghĩa cho PDF mà bộ kiểm chuẩn không có. Năm trạng thái: trượt, cảnh báo, đạt, không áp dụng, cần người xem | Python |
| [dislop][dislop] | Apache-2.0, 14/12/2026 | Lệnh `verify` so bản sửa với bản gốc: "It checks numbers, units, link destinations and inline code." | Chính README nêu ví dụ mất ý mà vẫn qua |
| [huashu-design][huashu] | MIT, 29/12/2026 | Đo tương phản trên ảnh chụp: ẩn hết chữ chụp một lần, tô chữ nghi ngờ màu hồng sẫm chụp lần nữa, phần khác nhau là nét chữ thật. Mức cỡ chữ riêng cho trang, slide và ảnh dài xem trên điện thoại | Lời viết bằng tiếng Trung |
| [every-slide-is-code][esic] | MIT, 29/12/2026 | Đo mọi khung nghỉ và cả khung giữa hoạt cảnh, có và không có phông tải về; bài thử có slide cố ý sai và slide đúng đứng cạnh | PPTX xuất ra là ảnh |
| [svg-diagram][svgd] | MIT, 03/09/2026 | Kiểm sơ đồ SVG không cần thư viện: chữ tràn ô, lề khung, màu. Báo cả giá trị đang có lẫn giá trị nên có | Theo một phong cách riêng |
| [libreoffice-document-converter][lowasm] | MPL-2.0 theo README, 10/12/2026 | LibreOffice dạng WebAssembly: đổi tệp Office sang PDF mà không cài LibreOffice | Chưa thử tốc độ và phông tiếng Việt |

Cách dùng: đọc luật và ngưỡng rồi viết phép đo của kit. Chưa kéo dự án nào vào làm phụ thuộc. Mỗi luật mới có một tệp mẫu mang đúng một lỗi và một tệp
sạch, rồi mới đặt mức chặn.

[ms-r]: https://support.microsoft.com/en-us/office/rules-for-the-accessibility-checker-651e08f2-0fc3-4e10-aaca-74b4a67101c1
[ms-w]: https://support.microsoft.com/en-us/office/make-your-word-documents-accessible-to-people-with-disabilities-d9bf3683-87ac-47ea-b91a-78dcacb3c66d
[ms-p]: https://support.microsoft.com/en-us/office/make-your-powerpoint-presentations-accessible-to-people-with-disabilities-6f7772b2-2f33-4bd2-8ca7-dae3b2b3ef25
[ms-auto]: https://support.microsoft.com/en-us/visio/considerations-for-server-side-automation-of-office
[etsi]: https://www.etsi.org/deliver/etsi_en/301500_301599/301549/04.01.01_60/en_301549v040101p.pdf
[deskeval]: https://arxiv.org/abs/2612.31455
[an-pptx]: https://github.com/anthropics/skills/blob/main/skills/pptx/SKILL.md
[genoffice]: https://github.com/genspark-ai/genoffice/blob/main/packages/pipelines/src/slides/layout-audit.ts
[aintmathing]: https://github.com/aijacob/aintmathing
[chartcrime]: https://github.com/aijacob/chartcrime
[outloud]: https://github.com/visionably/outloud/blob/main/docs/RULES.md
[archforge]: https://github.com/Love-Ash/archforge
[dislop]: https://github.com/dislop-ai/dislop
[huashu]: https://github.com/alchaincyf/huashu-design/blob/master/scripts/design_lint.py
[esic]: https://github.com/kiselas/every-slide-is-code
[svgd]: https://github.com/bybit-exchange/svg-diagram
[lowasm]: https://github.com/matbeedotcom/libreoffice-document-converter
[nd30]: https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-30-2020-nd-cp-30858.htm
[nd37]: https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-37-2026-nd-cp-468865.htm
[nd142]: https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-142-2026-nd-cp-469480.htm
[luat-kt]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/3/31/469126-1774925150_v1_1774926294_signed.pdf
[luat134]: https://congbao.chinhphu.vn/van-ban/luat-so-134-2025-qh15-468694.htm
[matterhorn]: https://pdfa.org/download-area/publications/Matterhorn-Protocol-1-1.pdf
[epub]: https://raw.githubusercontent.com/w3c/epub-specs/main/epub33/a11y/index.html
[gwg]: https://gwg.org/wp-content/uploads/2026/05/GWG2015-Specification_Release.pdf
[kern]: https://kern.gmbh/downloads/dateivorgaben_en.pdf
[druckat]: https://cdn.druck.at/sites/default/files/Infoblatt_Druckdatenerstellung_2.pdf
[fprint]: https://fprint.co.uk/guides/how-to-set-up-artwork-for-print
[qr-code]: https://www.qrcode.com/en/howto/code.html
[qr-cell]: https://www.qrcode.com/en/howto/cell.html
[qr-faq]: https://www.qrcode.com/en/faq.html
[ean]: https://gs1au.org/download/gs1au-fact-sheet-ean-13-barcode.pdf/file
[epson88]: https://files.support.epson.com/pdf/pos/bulk/tm-t88vii_trg_en_reva.pdf
[epson20]: https://files.support.epson.com/pdf/pos/bulk/tm-t20iii_trg_en_reva.pdf
[ada]: https://www.access-board.gov/ada/
[uk-charts]: https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-charts/
[uk-colours]: https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-colours-in-charts/
[ibcs]: https://ibcs.com/wp-content/uploads/2026/07/IBCS_v2_final_2026-07-02_jf-with-ad.pdf
[correll]: https://arxiv.org/abs/1907.02035
[wcag-1411]: https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/non-text-contrast.html
[wcag-231]: https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/three-flashes-or-below-threshold.html
[wcag-flash]: https://raw.githubusercontent.com/w3c/wcag/main/guidelines/terms/20/general-flash-and-red-flash-thresholds.html
[wcag-231u]: https://raw.githubusercontent.com/w3c/wcag/main/understanding/20/three-flashes-or-below-threshold.html
[ware]: https://vislab-ccom.unh.edu/pdfs/GraphAesthetics.pdf
[brewer]: https://www.cs.rpi.edu/~cutler/classes/visualization/S18/papers/colorbrewer.pdf
[chi2015]: https://www.cs.tufts.edu/~remco/publications/2015/CHI2015-Aesthetics.pdf
[ict]: https://ictbaseline.access-board.gov/document-baselines/08ContrastDocs/
[posteriq]: https://arxiv.org/abs/2603.24078
[thirds]: https://uniklinikum-jena.de/anatomie1_media/Inhalte/AmirshahiARTP2014-font-14.pdf
[gmc]: https://support.google.com/merchants/answer/6324350?hl=en
[reels]: https://developers.facebook.com/documentation/ads-commerce/marketing-api/creative/reels-ads
[ig]: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
[og]: https://developers.facebook.com/documentation/sharing/best-practices
[og-faq]: https://developers.facebook.com/documentation/sharing/webmasters/faq
[tiktok]: https://ads.tiktok.com/help/article/tiktok-auction-in-feed-ads
[yt]: https://support.google.com/youtube/answer/72431
[yt-shorts]: https://support.google.com/youtube/answer/15424877
[yt-upload]: https://support.google.com/youtube/answer/1722171
[yt-ratio]: https://support.google.com/youtube/answer/6375112
[tiktok-video]: https://ads.tiktok.com/help/article/video-ads-specifications
[excel-axis]: https://helparchive.huntertur.net/document/5620
[yt-banner]: https://support.google.com/youtube/answer/10456525?co=GENIE.Platform%3DiOS&hl=en
[zalo]: https://ads.zalo.me/business/quy-dinh-ve-hinh-anh-quang-cao/
[play]: https://support.google.com/googleplay/android-developer/answer/9866151
[appstore]: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications
[nf-vi]: https://partnerhelp.netflixstudios.com/hc/en-us/articles/220447048-Vietnamese-Timed-Text-Style-Guide
[nf]: https://partnerhelp.netflixstudios.com/hc/en-us/articles/215758617-Timed-Text-Style-Guide-General-Requirements
[ebu]: https://tech.ebu.ch/docs/r/r095.pdf
[sendgrid]: https://support.sendgrid.com/hc/en-us/articles/9298249378075--Message-clipped-Emails-Sent-to-Gmail-Inboxes
[emc]: https://emailmarkup.org/en/reports/accessibility/2026
[md001]: https://raw.githubusercontent.com/DavidAnson/markdownlint/main/doc/md001.md
[md045]: https://raw.githubusercontent.com/DavidAnson/markdownlint/main/doc/md045.md
[c2pa]: https://spec.c2pa.org/specifications/specifications/2.4/specs/C2PA_Specification.html
[aia]: https://artificialintelligenceact.eu/article/50/
[ai-pdf]: https://helpx.adobe.com/illustrator/desktop/save-and-export/export-files-to-different-formats/save-artwork-in-illustrator-ai-format.html
[adobe-claude]: https://helpx.adobe.com/creative-cloud/apps/integration-with-other-apps/adobe-connectors/adobe-for-claude.html
[canva]: https://canva.dev/docs/apps/mcp/tools
