---
paths:
  - "src/doc/**"
  - "src/commands/check-doc.ts"
  - "src/commands/fix-doc.ts"
  - "test/doc-*.ts"
  - "test/check-doc*.ts"
  - "test/fix-doc*.ts"
---

# `check-doc`, `fix-doc`: Word, PowerPoint, Excel, PDF

Bản đồ `src/doc/`: `docs/cau-truc.md`. Ngưỡng, nguồn và phần phải có người xem: `docs/tieu-chi-tai-lieu-va-hinh.md`, mục 1 và 3.

## Bốn điều không nới

- **Không ghi lên bản gốc, và không ghi bản sao khi nó còn khác bản gốc ở chỗ chưa khai.** Thêm một việc sửa thì khai trong `compare.ts` (`FREE`, `GROWS`) đúng những gì nó đổi, hẹp nhất có thể, rồi thêm bài thử phá một chỗ nằm ngay ngoài phần đã khai. Hai lần nới quá tay (29/12/2026): cho đổi luôn bảng kiểu dùng chung, và so số theo dãy chữ số nên 980.000 đọc thành 98.000 vẫn qua.
  - **Lớp chặn không hỏi lại phán đoán của bước sửa.** `compare.ts` từng gọi đúng hàm mà bước sửa dùng để chọn dòng trống, nên bước sửa xoá nhầm dòng chấm để điền tay thì lớp chặn cũng thấy là đúng. `blankLine`, `readAs`, `leans` viết riêng là vì vậy; đừng gộp lại cho gọn.
  - Phần được phép đổi thì bước so từng phần tử không nhìn vào: hộp thuộc tính viết hai lần phải đếm riêng (`doubled`), chữ ghi ra phải qua `malformed`.
- **Chỉ tự sửa khi trang vẽ ra không đổi, hoặc khi chỗ đổi hình chính là chỗ sửa.** Còn lại thì hỏi qua `--answers`. Bảng PowerPoint có kiểu: bật hàng tiêu đề là hàng đầu đổi màu và sọc màu bên dưới dời một hàng, nên phải có người đồng ý.
- **Không đo được thì nói "not measured"**, và `--strict` không cho đạt. Thiếu LibreOffice, thiếu pdf.js, tệp dài hơn trần số trang, công thức chưa có kết quả đều vào đây.
- **Mẫu thử là dữ liệu bịa**, dựng trong `test/doc-mau.ts`. Không đưa tệp thật của ai vào repo, kể cả đã xoá tên; hàng hoá trong mẫu cũng lấy thứ trung tính, vì repo công khai.

## Đọc và vá gói Office

- Vá theo vị trí chữ (`Patch`), không đọc cả tệp vào rồi ghi lại: thư viện ghi lại cả tệp làm mất thứ nó không hiểu (`exceljs` bỏ biểu đồ mà không báo). Phần không vá phải chép nguyên byte nén.
- Con phải đúng thứ tự lược đồ: `Patch.insert` nhận danh sách thứ tự ở đầu mỗi tệp `fix-*.ts`; `order = []` là chèn ngay sau thẻ mở. `Patch.setAttr` đặt thuộc tính còn thiếu ở đầu thẻ.
- `parseXml` dễ tính để đọc được tệp của mọi phần mềm, nên nó nhận cả thứ Office từ chối. Phần vừa vá phải qua `malformed` rồi mới ghi (đã so với expat trên 12.000 ca: không từ chối nhầm).
- Phần không phải UTF-8 thì từ chối sửa: vá theo vị trí chữ trên bản đã dịch là ghi ra ký tự rác. Tên phần trong zip chép nguyên byte.
- Mỗi việc sửa mở lại tệp từ byte của việc trước. Giữ vị trí của lần đọc cũ thì vá trúng chỗ khác.
- Viết thẻ mới bằng tiền tố đang có trong tệp: phần mềm khác ghi `x:c` thay cho `c`. Thuộc tính viết trần không thuộc không gian tên nào.
- `all()` bỏ `mc:Fallback`: đếm cả bản dự phòng là đếm mỗi hình hai lần.
- Tệp do script tạo hay thiếu `docProps/core.xml`. Thêm phần đó thì phải khai ở cả `[Content_Types].xml` lẫn `_rels/.rels`, mã `rId` không trùng.

## Word

- **Khoảng cách đoạn không phán bằng LibreOffice.** Word lấy số lớn hơn trong "sau" của đoạn trên và "trước" của đoạn dưới; LibreOffice cộng cả hai. `w:doNotUseHTMLParagraphAutoSpacing` làm Word cũng cộng. Hai đoạn cùng kiểu có `contextualSpacing` thì không cách.
- Đổi đoạn thành Heading mà giữ dáng cũ: ghi thẳng dáng đó vào từng lượt chữ **và vào dấu xuống dòng**. Dấu đó có cỡ chữ riêng và kéo cao dòng cuối: quên nó, tiêu đề 12 pt chiếm dòng của chữ 20 pt.
- **Đoạn trống được bỏ là theo danh sách cho phép** (`PLAIN_PPR`): dòng chấm để điền, chỗ trống gạch chân, vạch màu, chỗ ngắt mục (`sectPr`), tài liệu con đều là đoạn không chữ, và không danh sách cấm nào kể hết. Từ chín dòng trống liền nhau (`PUSH`) là để đẩy sang trang: chỉ báo.
- `w:altChunk`, `w:subDoc`: nội dung nằm ở phần khác mà kit không đọc, nên các phép đo cứng ghi "not measured".
- Kiểu chữ (`w:type="character"`) trùng tên với kiểu đoạn: Word bỏ qua khi gán cho đoạn. Tìm mã kiểu thì chỉ lấy kiểu đoạn.
- Khung hình tô bằng ảnh (`a:blipFill` trong `wps:wsp`, `p:sp`, `xdr:sp`) mà không có chữ là một tấm ảnh, cũng cần chữ thay thế.
- Đậm, ngắn chưa phải là tiêu đề: trước đoạn văn đầu tiên là đầu thư, trang bìa, chỗ ký tên. Ở đó chỉ tính dòng có đánh số.
- **Chèn vào thẻ tự đóng** (`<w:p/>`, `<w:r/>`): nối thêm phía sau thẻ là chữ rơi ra ngoài đoạn, XML vẫn đúng chuẩn mà Word không mở được. `Patch.insert` tự mở thẻ ra; đừng thay chuỗi tay.
- Đổi đoạn thành Heading thì giữ `w:rFonts` khi phông là phông mã cũ (TCVN3, VNI) hay phông ký hiệu: mất phông là chữ thành ký tự lạ. Tiêu đề đã gõ tay "2.", "C." thì không gán kiểu Heading có tự đánh số: ra hai con số.
- `w:ind` có cả `firstLine` lẫn `hanging` thì Word theo `hanging`: chỉ ghi một trong hai.
- Đoạn trống giữa hai đoạn cùng có viền hay nền, sau hình chạy vòng trên-dưới, sau bảng nổi: bỏ đi là hai khung dính nhau hay chữ chui xuống dưới hình. `spacerRuns` chừa ra. Ghi khoảng cách thì tắt luôn `afterAutospacing`, `afterLines`, nếu không Word bỏ qua số vừa ghi.
- Hàng tiêu đề của bảng có thể có hai tầng (ô gộp dọc): `headerDepth` đếm, đánh dấu đủ các tầng. Bảng nhãn và giá trị, mẫu có số ở hàng đầu, bảng dàn Quốc hiệu: không có hàng tiêu đề để đòi.
- Tiêu đề tệp chỉ tự lấy từ đoạn mang kiểu Title, hay từ Heading 1 duy nhất đứng đầu mà không đánh số. "MỤC LỤC", "Lời cảm ơn" không phải tên tài liệu.
- `\b` của JavaScript không coi "ụ", "ứ" là chữ: `/mục\s+[ivxlc]+\b/` nhận cả "Mục lục", "Phần cứng". Dùng `(?![\p{L}\d])` với cờ `u` (30/12/2026).

## PowerPoint

- Ô tiêu đề lấy cỡ, phông, màu, canh lề, nền của bố cục. Đổi khung chữ thành ô tiêu đề thì ghi thẳng mọi thứ khung đang có, cả những thứ "không có": không đậm, không nền, không viền.
- Slide ẩn: LibreOffice xuất cả slide ẩn nhờ `ExportHiddenSlides`; với `--office` thì chưa thử, nên trang thứ n chưa chắc là slide thứ n và slide ẩn ghi là chưa vẽ.
- Con số khoe to giữa slide ("24.800.000 đ") không phải tiêu đề, dù nó to nhất (`FIGURE`). Dấu ngoặc kép to, biểu tượng, "Q4", "T11" cũng vậy (`ORNAMENT`).
- **Tệp mà PowerPoint thật từ chối, LibreOffice vẫn mở** (đo 29/12/2026): `algn="center"`, `sz="20.5"`, `srgbClr val="#1F3A5F"`, thiếu `a:bodyPr`, `p:txBody` đứng trước `p:spPr`. Con sai thứ tự trong `a:rPr`, `a:pPr`, `a:tcPr` thì mở được mà mất định dạng, có khi mất chữ. Word từ chối `w:jc val="middle"` và ô bảng không có đoạn nào. Chưa có phép đo cho những giá trị này.

## Excel

- "1.234" và "03/04/2026" có hai cách đọc. Chỉ đổi khi **chính cột đó** cho biết đang theo lối nào; còn lại thì hỏi. Cột khác, trang khác không làm chứng thay được: cột tiền viết "24.800.000" đứng cạnh cột cân nặng viết "0.375" là chuyện thường. Còn một ô chưa đọc được thì để nguyên cả cột.
  - Bằng chứng: ô có hai nhóm nghìn, ô vừa có nhóm vừa có số lẻ, đơn vị là đồng (đồng không có số lẻ, trừ khi tên cột ghi nghìn, triệu, 1.000).
  - "(3)", "500.000-" có thể là số âm, có thể là số thứ tự hay dấu gạch: chỉ đổi khi người trả lời bảo.
  - Ngày là ngoại lệ duy nhất: tệp viết chữ Việt và không cột nào trong tệp viết tháng trước thì "03/04/2026" đọc là ngày 3 tháng 4. Trừ khi cột có dấu hiệu bị máy cài kiểu Mỹ đọc ngược một nửa (`halfSwapped`: ngày thật nào cũng tới mồng 12, ngày dạng chữ nào cũng sau mồng 12): lúc đó chỉ báo, vì ngày "thật" cũng sai.
  - "02", "1250000000" đứng lẫn với số khác: có thể là mã, có thể là lượng. Đổi phần còn lại mà chừa nó thì tổng ra một con số trông hợp lý nhưng thiếu, nên để nguyên cả cột và hỏi.
  - Một cột có hai loại tiền: không đổi, vì thành số rồi thì tổng cộng đô với đồng.
  - Tên cột chỉ nói về ô nằm trong bảng: "Số tài khoản | 123456789" dưới bảng, ở cột "Thành tiền", là mã (`footCodes`). Địa chỉ IP trông như số có nhóm nghìn.
- **Hàng tiêu đề** (`headRow`): khối "Khách hàng: …" ở trên bảng không phải tiêu đề; tiêu đề hai tầng thì tên cột ghép cả tầng trên ("Đơn giá (nghìn đ)" gộp trên "Bán sỉ | Bán lẻ"), và lớp chặn trong `compare.ts` cũng phải ghép như vậy.
- **Chữ thành số thì công thức nào đang dựa vào chữ cũng đổi kết quả** (30/12/2026): `COUNTIF(B:B,"5*")`, `VLOOKUP` dò chữ, `LEFT`, `=B2="12"`, định dạng có điều kiện, danh sách chọn, nhãn trục của biểu đồ. `uses.ts` nói mỗi công thức đọc một ô theo kiểu nào (`value`, `pass`, `type`); cột có người đọc theo loại thì chỉ báo, không đổi. Hàm chưa biết thì coi là đọc theo loại.
  - Công thức dùng chung (`t="shared"`) phải trải ra từng ô trước đã, vì ô con không mang chữ công thức. Tên đặt sẵn không phân biệt hoa thường. `SUM(T1:T3!C2)` chạy qua mọi trang ở giữa.
  - Ô có nhiều định dạng bên trong ("12" kèm số chú thích nhỏ ở trên, số cũ gạch ngang) không phải một con số.
  - Đổi ô xong thì đặt `fullCalcOnLoad`: kết quả lưu sẵn của công thức vẫn là số cũ.
- Bề rộng cột tính theo bề ngang chữ số của phông Normal: Arial 11 là 8 px, Calibri 11 là 7 px. Tính 7 px cho mọi phông thì cột vừa khít bị coi là đủ mà Excel hiện `####`.
- Mã định dạng có điều kiện (`[>=10]#,##0;[Red]#,##0`): thêm dấu trừ vào phần hai là số 5 hiện thành -5. Phần để trống (`;;`) là cố ý giấu.
- **`sum-range` chỉ báo hàng không công thức nào cộng tới** (30/12/2026): tổng cộng dồn và tổng theo từng tháng, công thức này chừa đúng những hàng mà công thức kia cộng. Bản đầu quét lại cột cho từng công thức: 20.000 hàng mất hơn 5 phút và báo oan cả 20.000. Thêm phép đo theo cột thì thử một trang 20.000 hàng, có công thức ở mỗi hàng.
- Công thức chưa có kết quả lưu sẵn (tệp do script tạo) thì chưa biết có lỗi không: tính thử bằng `formula.ts`, không được thì đọc trên trang in. `#NAME?` do LibreOffice vẽ chỉ là "chưa đo", vì nó chưa biết hàm mới của Excel.
- `print` ước số trang từ chiều cao hàng. LibreOffice vẽ hàng cao hơn khoảng 6% (15,9 pt so với 15), nên bảng gần vừa một trang thì phép đo nói đạt mà tờ soát ra hai trang. Đừng chỉnh ngưỡng theo LibreOffice. Bề ngang thì phải chặt: quá giấy 0,3% là Excel đã đẩy cột cuối sang tờ khác (`OVER`); chiều dài từ 0,9 trang đã coi là có thể sang trang hai (`LONG`), vì cách tính này thiếu chứ ít khi thừa.

- Công thức mà cả tệp lẫn kit đều không ra kết quả, hay trang in hiện `###`: ghi "not measured", vì `###` che mất lỗi bên dưới.

## `check-doc --against` (`kept.ts`, `content.ts`)

- So **nội dung**, không so cách trình bày: tách đoạn, gộp đoạn, đưa chữ vào bảng, đổi dấu ngăn nghìn, dấu nháy cong là không đổi. Mỗi thứ bị phá trong `test/check-doc-giu.test.ts` có một bản chỉ đổi cách trình bày đứng cạnh.
- Chữ thành số: `leans` xét lại từ bản gốc, độc lập với `fix-doc`. Một nghĩa và đúng thì thôi; hai nghĩa thì nhắc; cột nói ngược lại, mất đơn vị, thêm loại tiền bản gốc không có, mã định dạng cắt bớt hay giấu số, cột mã thành số thì là lỗi.
- **Không đọc được những thứ sau; README và `reference/documents.md` phải nói đủ, thêm bớt thì sửa cả ba nơi:**
  - số do Word tự đánh: coi là đúng, nên danh sách chạy tiếp từ 4 thay vì bắt đầu lại từ 1 thì không thấy;
  - hàng nằm dưới ô gộp: gộp thêm hay bớt hàng thì giá trị vẫn còn, ý nghĩa thì đổi;
  - chữ trên trang chủ của slide, con số dời sang nhãn khác trên cùng slide, chữ nhỏ nâng lên: chỉ báo mềm;
  - vùng dữ liệu của biểu đồ, tên đặt sẵn, danh sách chọn bị lệch hàng sau khi chèn: không xét;
  - chữ nằm trong ảnh, việc macro làm.
- Đổi phông mã cũ (TCVN3, VNI) sang Unicode thì mọi đoạn báo là mất: báo oan, phải so bằng mắt.
- Hàng, cột bị xoá phải báo là mất. Không xét thì hàng thứ 7 được so với hàng 8 cũ và mọi ô phía dưới đều "đổi".
- Thêm vào `Map<…, mảng>` thì dùng `into`: chép lại cả mảng mỗi lần thêm là thời gian tăng theo bình phương.

## Nhận tệp và ghi tệp (agent phá thử, 30/12/2026)

- **Báo "written" chỉ sau khi đọc lại** (`put` trong `fix-doc.ts`). `Báo giá 10:30.docx` trên Windows là luồng ẩn `30.docx` của tệp `Báo giá 10`: ghi thành công thật, đọc lại cũng đúng, mà tệp nhìn thấy có 0 byte. Vì vậy còn phải chặn ký tự cấm trong tên (`badName`).
- Mở tệp Office qua `openOffice`, đừng gọi thẳng `new OfficeFile`: ruột phải đúng loại với đuôi, và không phần nào có hai bản.
- **Một tệp hỏng là chuyện của tệp đó.** Trong vòng lặp của `check-doc` chỉ ném tiếp `AxiError` (thiếu trình duyệt); lỗi khác thành một dòng `file` hay `not measured` có tên tệp. Tờ soát ghi không được chỉ là ghi chú.
- Thư mục có tệp mà lệnh không đọc (`OLD`) thì phải nói ra, và `--strict` không cho đạt. `--against` không nhận thư mục, không nhận chính tệp đang soát.
- **Mẫu tìm chữ chạy trên chữ của người lạ**: `/\s*X$/` hay `/[^=]+=/` không neo đầu là thời gian tăng theo bình phương (một ô 32.000 dấu cách mất sáu giây). Đặt `(?<!\s)` ở đầu. `parseXml` có trần độ sâu (`DEEP`) và trần số phần tử tính chung cả gói (`MANY`).
- Chương trình của Windows gọi qua `windowsTool`: tên trần thì Windows tìm trong thư mục đang đứng trước.
- **`process.exit` không chạy `finally`.** Lệnh nào để bản sao tài liệu trong thư mục tạm thì gọi `watchStops` rồi dọn ở sự kiện `exit`, như `Renderer`. Tệp tạm của LibreOffice cũng dồn vào đó (`TEMP`, `TMPDIR`).

## Vẽ và PDF

- **Vạch gạch bỏ, chấm đầu dòng.** Vạch là nét vẽ nên có mặt trong bản không chữ, và từng bị coi là nền: chữ đen ra 1:1 trên giấy trắng. `measure` bỏ các hàng điểm ảnh của vạch mảnh nằm giữa thân chữ; dải dày hơn một phần năm thân chữ thì vẫn tính. Chữ xoay đứng mà gạch bỏ thì chưa xét. Ký tự dùng riêng trong phông ký hiệu (Symbol, Wingdings) không phải chữ hỏng.
- **Ô Excel ngoài vùng in** có trên màn hình mà không có trên trang in: `area.ts` bỏ vùng in, khổ giấy, tỉ lệ rồi vẽ thêm một lượt, chỉ để đo màu.

- Trang đo phải nằm ở `localhost`, cổng 9. Tên miền khác, kể cả đuôi `.invalid`, làm Edge giữ việc đóng lại 6,3 giây.
- pdf.js 6 trả `Map` từ `getMarkInfo()`, bản 5 trả object: đọc nhầm kiểu thì PDF nào cũng thành "không có thẻ". Nâng bản thì đọc lại chỗ này.
- Trang HTML không khai `lang` thì PDF do Edge xuất vẫn mang tiếng của máy: muốn có mẫu thiếu ngôn ngữ phải xoá khoá `/Lang` trong tệp, giữ nguyên số byte.
- `--office` chỉ chạy khi người gọi bảo: mở chỉ đọc, tắt macro, từ chối khi ứng dụng đó đang mở, và chỉ tắt đúng tiến trình do mình mở.
- **Tệp cần soát hay là tệp nhận từ người lạ.** Word lấy ảnh liên kết ngay lúc mở (đo 29/12/2026 bằng một máy chủ ở localhost), nên tệp trỏ tới máy khác thì không mở bằng Office (`outside`, `elsewhere`). LibreOffice 26.2 không lấy ảnh liên kết, nhưng **lấy ảnh nằm trong mẩu HTML nhúng** (`w:altChunk`) dù hồ sơ đã khoá liên kết và macro (30/12/2026). Vì vậy có hai lớp: tệp có mẩu nhúng thì không mở bằng phần mềm nào, và hồ sơ dẫn mọi yêu cầu mạng vào cổng 9 của máy này. `--office` còn từ chối trường `INCLUDEPICTURE`, `LINK`, `DDE`…, hàm `WEBSERVICE`, `IMAGE`, và kết nối dữ liệu (`reaches`). Thêm một đường vẽ mới thì thử lại bằng một máy chủ nghe ở localhost, đừng tin tên của khoá cấu hình.
- **Gửi dữ liệu lớn vào trình duyệt thì chia khúc.** Một gói lệnh không quá 100 MB kể cả phần base64 thêm vào: PDF 80 MB gửi một lần làm Edge cắt kênh, lệnh đứng gần ba phút (30/12/2026). `PIECE` trong `draw.ts`.
- CI không có LibreOffice lẫn Edge: `test/check-doc-ve.test.ts` tự tải pdf.js đã ghim và dùng một LibreOffice giả viết bằng JavaScript, nên nó cần mạng ở lần chạy đầu.
