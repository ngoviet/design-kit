---
paths:
  - "src/art/**"
  - "src/commands/check-art.ts"
  - "src/doc/draw.ts"
  - "test/art*"
  - "test/check-art*"
---

# `check-art`: ảnh quảng cáo, tờ rơi, tệp thiết kế

Bản đồ `src/art/`: `docs/cau-truc.md`. Ngưỡng, nguồn, nơi đăng: `docs/tieu-chi-tai-lieu-va-hinh.md`, mục 6 và 9. Cách agent góp ý: `skills/design-kit/reference/artwork.md`.

## Ba điều không nới

- **Agent đọc chữ và khoanh vùng, máy chỉ đo.** Không nhận dạng chữ, không chấm đẹp xấu. Bản đồ "khác màu" chỉ là gợi ý, và chữ in ra phải nói vậy.
- **Không tách được nét khỏi nền thì ghi "not measured"**, không trả số, và `--strict` không cho đạt. Chưa có tệp khoanh vùng, CMYK, thiếu ảnh ghép, AI lưu không kèm PDF, CDR đều vào đây.
- **Mẫu thử dựng bằng mã** (`test/art-mau.ts`), hàng hoá trung tính. Không đưa tệp PSD, AI, CDR của ai vào repo.

## Đo màu chữ

- **Một dòng, một lớp có thể mang vài màu.** Lấy trung vị cả dòng thì chữ xanh lá trên trắng lọt vì phần chữ đen đông hơn (PSD), và "đến hết tháng" gần như vô hình lọt vì đứng sau "Giảm 20%" trắng: pdf.js gộp hai màu
  liền nhau thành một mẩu (30/12/2026; `check-doc` 0.8.0 cũng dính). `coloursOf` trong `ink.ts` và vòng xét từng chữ cái trong `measure` của `draw.ts` lo việc này. Ngưỡng `keen` (0,6 ở cỡ trang, 0,9 ở bản vẽ to) để
  khử răng cưa không bị coi là màu thứ hai: đổi nó thì chạy lại bài "chữ nhỏ, nét mảnh" và một PDF nhiều phông mảnh.
- **Bản vẽ to để đo lại phải trùm cả dòng.** 0.8.0 chỉ vẽ 1.600 điểm đầu: phần chữ chìm ở cuối dòng không được đo lại, và phát hiện đúng bị xoá.
- Tỉ lệ là của chỗ kém nhất, nên màu nền in ra cũng phải là của chỗ đó: "3,68:1, #ffffff trên #000000" là hai con số nói về hai nơi.
- **Khung khoanh vùng:** vành lấy nền có thể ra khỏi nút, và ngoài nút là trang trắng cùng màu chữ. `inkByColour` thu vành từ 10 điểm xuống 7 rồi 5, rồi mới đòi màu khai sát hơn. Vẫn không được thì không đo.
- **Chữ cái mất hút** (`faintest`, `lostOf`): một chữ số trùng nền ở cuối dòng dài thì dưới một phần mười dòng, và phép đo cả dòng bỏ qua nó. PDF và PSD biết chỗ của từng nét nên là lỗi cứng; ảnh phẳng không biết miếng ấy là
  chữ hay là một vệt nền nên chỉ là `doubt`. `lostOf` chỉ hỏi ở đường bao của nét, vì chữ trắng viền đỏ trên nền trắng vẫn đọc được. Máy đếm cụm nét chứ không đếm chữ cái, nên chữ in ra ghi "about".
- **Vật đè lên chữ nằm trong hộp dòng mà không phải nền.** Lấy nó làm nền thì lời khuyên thành "đặt tấm nền sau chữ": dòng có chữ bị mất thì lấy nền ngay dưới nét còn thấy (`slanted`).
- **`doubt`: con số đạt mà có thể không nói về mọi chữ thì là chưa đo; con số trượt thì vẫn trượt.** Khung đè lên nhau, chữ không hợp khung, khe ở giữa, khung thừa một bên, miếng cùng màu trong khung. Thêm một dấu hiệu nghi ngờ thì
  chạy lại trên chữ lành của 20 phông: bản đầu báo oan khi miếng cùng màu chỉ là chữ đậm.
- **Phông thiếu một chữ thì PDF cắt từ thành mấy mẩu** ("m đi", "ệ", "n"), mẩu một chữ lấn sang mẩu bên: `piled` chỉ tính khi đè nhau rộng hơn 1,6 cỡ chữ.
- **Phép đo mới trong `draw.ts` phải chặn bằng `large !== undefined` viết rõ**, đừng dựa vào giá trị mặc định của một biến khác: `lost` từng đổi mặc định và nhánh đo mới chạy lẫn sang `check-doc` (30/12/2026).
- Tệp khoanh vùng hay dùng chung cho `x.png` và `x.psd`: khung lệch hình dạng hay lọt ra ngoài thì từ chối (`fits`), chữ sống đã có thì bỏ bản khoanh (`unlisted`).

## Cỡ chữ

- Ảnh phẳng: độ trải dọc của nét chia cho độ trải của cùng câu ở Arial và Times, sai −12 đến +15% (384 mẫu). Đo bằng cả chiều cao nét thì lệch tới +31% vì dấu và chân chữ. Chỉ báo khi thiếu quá `SLACK`. Phông trang trí lệch hơn (Gabriola −25%, Impact +19%).
- Không ước được cỡ thì `tallest` cho cỡ lớn nhất có thể có: cỡ đó vẫn dưới mốc "chữ lớn" thì chắc chắn cần 4,5; không thì ghi là chưa đo, đừng cho qua ở mức 3.
- Cỡ khuyên trong phát hiện phải theo đơn vị của tệp (`unit`), không theo hình đã thu nhỏ để đo: khuyên 36 px cho ảnh rộng 4.800 điểm thì làm theo vẫn trượt.
- Khai hai dòng thành một thì chữ "to" gấp ba và mức đòi hỏi tụt từ 4,5 xuống 3: cỡ phải hợp với bề ngang của chính câu đó, lệch xa thì ghi là chưa đo cỡ.
- Mức "chữ lớn" tính ở cỡ **lúc xem** (`--display`, `--print`), không phải cỡ trong tệp: 60 px trên ảnh 1080 chỉ còn 20 px trên điện thoại.

## Đọc tệp

- **Loại tệp theo ruột, không theo đuôi.** Bốn trong năm tệp `.cdr` tìm được trên mạng không phải của CorelDRAW (mã C++, chữ, HPGL), mà LibreOffice vẫn mở ra "đạt".
- PSD tự đọc, không thêm phụ thuộc. Bẫy: nhóm lồng sâu ghi bằng khoá `lsdk` thay cho `lsct`; tệp 16 và 32 bit để lớp trong `Lr16`, `Lr32`; đoạn chữ cuối cùng chỉ là dấu xuống dòng mang cỡ mặc định; phông `AdobeInvisFont`
  không phải phông người xem thấy; cỡ chữ phải nhân với phép phóng của lớp. Ảnh ghép có thật hay không đọc ở tài nguyên 1057.
- Tệp thiết kế là tệp nhận từ người lạ: mọi độ dài đọc từ tệp phải qua kiểm biên, hỏng thì ném `PsdError`, `CdrError`. Bài "phá ở bất cứ đâu" cắt và ghi đè từng byte.
- **Trình duyệt vẽ cả tệp cụt và chỉ vẽ khung đầu của ảnh động**, nên `whole.ts` đếm khung và tìm chỗ kết thúc trước khi vẽ. Ảnh từ 40 MB gửi vào trang theo từng khúc.
- PDF: `UserUnit` nhân vào cỡ chữ, khổ giấy và ppi; mỗi trang một khổ thì `--print file` tính theo khổ của từng trang; trang nào người khoanh chưa nhắc tới (`page`, `pages`) thì chưa ai xem trang đó.
- LibreOffice vẽ CDR sai (chữ chồng nhau) nên không dùng để đo.
- AI lưu không kèm PDF vẫn mở được: bên trong là một trang chữ "saved without PDF Content". Không chặn thì trang báo lỗi đó được chấm là đạt.
