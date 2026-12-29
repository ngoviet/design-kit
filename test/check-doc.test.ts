// Phần đọc cấu trúc của check-doc. Mỗi luật có một tệp mang đúng một lỗi và một tệp sạch đứng cạnh nó. Phần phải vẽ: check-doc-ve.test.ts.
import { linkSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bytesOf, readOffice } from "../src/commands/check-doc.js";
import { checksFor, DOC_CHECKS } from "../src/doc/checks.js";
import { OfficeFile } from "../src/doc/pkg.js";
import type { DocFinding } from "../src/doc/text.js";
import { inflate, readZip, writeZip } from "../src/doc/zip.js";
import { docx, HEADER_ROW, LAYOUT, LONG, pbox, picture, ppic, pptx, prun, ptable, RED, rels, SHEET, SLIDES, TITLE, tweak, type V, WORD_BODY, WORD_STYLES, wp, wrow, wtable, xlsx } from "./doc-mau.js";
import { own, run } from "./gate.js";

const of = (b: Buffer): DocFinding[] => readOffice(new OfficeFile(b)).findings;
const line = (f: DocFinding): string => `${f.gate} ${f.check} [${f.where}] (${f.fix}) ${f.detail}`;
/** Tệp lỗi có đúng một phát hiện, khớp mẫu; tệp sạch bên cạnh không có gì. */
const pair = (bad: Buffer, good: Buffer, want: RegExp): void => {
  expect(of(bad).map(line)).toEqual([expect.stringMatching(want)]);
  expect(of(good).map(line)).toEqual([]);
};
const body = (i: number, ...put: string[]): string[] => WORD_BODY.flatMap((b, j) => (j === i ? put : [b]));
const add = (...more: string[]): string[] => [...WORD_BODY, ...more];

describe("Word", () => {
  it("tệp sạch không có phát hiện nào", () => expect(of(docx()).map(line)).toEqual([]));

  it("chữ giữ chỗ", () => pair(docx(add(wp("TODO: ghi điều khoản bảo hành"))), docx(add(wp("Ghi điều khoản bảo hành vào hợp đồng"))), /^hard placeholder \[paragraph 6\].*"TODO"/));

  it("hình thiếu chữ thay thế, hay chữ thay thế là đường dẫn; hình trang trí thì thôi", () => {
    const deco = '<a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"><adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst>';
    pair(docx(body(5, picture(undefined))), docx(body(5, picture(undefined, deco))), /^hard alt .*picture Ảnh 1\] \(agent\) no alt text/);
    pair(docx(body(5, picture("C:\\Users\\ai-do\\logo"))), docx(), /^hard alt .*file path/);
  });

  it("bảng không khai hàng tiêu đề", () => {
    const rows = (header: boolean, bold = true): string => wtable([wrow(HEADER_ROW, { header, bold }), wrow(["Nồi cơm điện", "2", "24.800.000"]), wrow(["Lòng nồi", "8", "6.400.000"])]);
    pair(docx(body(4, rows(false))), docx(body(4, rows(true))), /^hard table-header \[table 1\] \(fix-doc\).*Tên hàng/);
    // Hàng đầu không khác gì hàng dữ liệu: lệnh sửa không đoán.
    expect(of(docx(body(4, rows(false, false)))).map(line)).toEqual([expect.stringMatching(/^hard table-header .*\(agent\)/)]);
  });

  it("tiêu đề hai tầng chỉ đánh dấu tầng trên: trang sau hiện nửa cái tiêu đề", () => {
    const cell = (t: string, pr: string): string => `<w:tc><w:tcPr>${pr}</w:tcPr>${wp(t, { run: "<w:b/>" })}</w:tc>`;
    const on = "<w:trPr><w:tblHeader/></w:trPr>";
    const two = (second: string): string => wtable([`<w:tr>${on}${cell("Khách hàng", '<w:vMerge w:val="restart"/>')}${cell("Số đơn", "")}${cell("Doanh thu", "")}</w:tr>`, `<w:tr>${second}${cell("", "<w:vMerge/>")}${cell("đơn", "")}${cell("đồng", "")}</w:tr>`, wrow(["Cửa hàng A", "12", "24.800.000"]), wrow(["Cửa hàng B", "8", "6.400.000"])]);
    const heads = (b: Buffer): string[] => of(b).filter((f) => f.check === "table-header").map(line);
    expect(heads(docx(body(4, two(""))))).toEqual([expect.stringMatching(/^hard table-header \[table 1\] \(fix-doc\) only the first of its 2 header rows is marked/)]);
    expect(heads(docx(body(4, two(on))))).toEqual([]);
  });

  it("mẫu điền nhãn và giá trị, đầu công văn: không có hàng tiêu đề nào để đánh dấu", () => {
    const heads = (t: string): string[] => of(docx(body(4, t))).filter((f) => f.check === "table-header").map((f) => `${f.gate} ${f.fix}`);
    const label = (a: string, b: string, bold = false): string => `<w:tr>${[wp(a, { run: "<w:b/>" }), wp(b, bold ? { run: "<w:b/>" } : {})].map((p) => `<w:tc><w:tcPr/>${p}</w:tc>`).join("")}</w:tr>`;
    // Nhãn đậm từ trên xuống, tên công ty cũng đậm: hàng đầu đậm hết mà vẫn không phải tiêu đề.
    expect(heads(wtable([label("Bên mua", "CÔNG TY BẾP MẪU", true), label("Địa chỉ", "12 phố Thử"), label("Người đại diện", "Người Thử")]))).toEqual([]);
    expect(heads(wtable([label("Mặt hàng", "Công dụng", true), wrow(["Nồi", "Nấu cơm"]), wrow(["Chảo", "Chiên rán"])]))).toEqual(["hard fix-doc"]);
    expect(heads(wtable([wrow(["Số phiếu", "PX-0012", "Ngày"]), wrow(["Người nhận", "Người Thử", "Kho A"])]))).toEqual(["soft agent"]);
    expect(heads(wtable([wrow(["Tên hàng", "Mã", "Ngày"]), wrow(["Nồi", "PX-0012", "12/11"])]))).toEqual(["hard agent"]);
    expect(heads(wtable([wrow(["Người mua:", "Người bán:", "Kế toán:"], { bold: true }), wrow(["An", "Bình", "Chi"])]))).toEqual(["hard agent"]);
    const off = `<w:tcBorders>${["top", "left", "bottom", "right"].map((s) => `<w:${s} w:val="nil"/>`).join("")}</w:tcBorders>`;
    const sign = ["Người lập", "Kế toán", "Giám đốc"];
    expect([heads(wtable([wrow(sign, { bold: true, cell: off }), wrow(["An", "Bình", "Chi"], { cell: off })])), heads(wtable([wrow(sign, { bold: true }), wrow(["An", "Bình", "Chi"])]))]).toEqual([[], ["hard fix-doc"]]);
    expect(heads(wtable([wrow(["CÔNG TY MẪU", "", "CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM"], { bold: true }), wrow(["Số 12", "", "Độc lập - Tự do - Hạnh phúc"])]))).toEqual([]);
  });

  it("khung chữ chứa logo: logo là một ảnh, khung chữ thì không", () => {
    const box = (alt: string | undefined): string => picture("Khung").replace(' descr="Khung"', "").replace('name="Ảnh 1"', 'name="Đầu thư"').replace(/<pic:pic>.*<\/pic:pic>/, `<wps:wsp xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:txbx><w:txbxContent>${picture(alt)}${wp("Cửa hàng Bếp Mẫu")}</w:txbxContent></wps:txbx></wps:wsp>`);
    pair(docx(add(box(undefined))), docx(add(box("Logo cửa hàng"))), /^hard alt \[.*picture Ảnh 1\]/);
  });

  it("chữ trong ngoặc vuông: lời nhắc điền là chữ giữ chỗ, nhãn hàng thì không", () => {
    const left = (t: string): string[] => of(docx(add(wp(t)))).filter((f) => f.check === "placeholder").map((f) => f.gate);
    for (const t of ["Giá cho [nhập tên khách hàng]", "[Điền ngày giao]", "Dear [your name],", "[insert date]", "Bấm để thêm tiêu đề"]) expect([t, left(t)]).toEqual([t, ["hard"]]);
    for (const t of ["Nồi áp suất [Nhập khẩu]", "[Nhập kho] 12 chiếc", "Cáp [Type C] 1 m", "Nhấn phím [Enter] để in", "[Ghi chú] Giá đã gồm thuế", "Nhấn để thêm sản phẩm vào giỏ"]) expect([t, left(t)]).toEqual([t, []]);
  });

  it("ảnh đặt làm nền của một khung không chữ cũng là ảnh; khung có chữ thì chữ đã nói thay", () => {
    const box = (text: string): string => `<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="900000" cy="900000"/><wp:docPr id="7" name="Khung 7"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:spPr><a:blipFill><a:blip r:embed="rId9"/></a:blipFill></wps:spPr>${text ? `<wps:txbx><w:txbxContent>${wp(text)}</w:txbxContent></wps:txbx>` : ""}</wps:wsp></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    pair(docx(body(5, box(""))), docx(body(5, box("Nồi cơm điện"))), /^hard alt .*picture Khung 7\] \(agent\) no alt text/);
  });

  it("nội dung chèn nguyên từ tệp khác: chưa đọc được thì nói chưa đo", () => {
    const report = readOffice(new OfficeFile(docx(add('<w:altChunk r:id="rId8"/>'))));
    expect(Object.keys(report.gaps ?? {})).toEqual(expect.arrayContaining(["placeholder", "alt", "table-header", "sums"]));
    expect(report.gaps!["placeholder"]).toMatch(/^1 part is imported from another file and only Word opens it/);
    expect(readOffice(new OfficeFile(docx())).gaps).toBeUndefined();
  });

  it("bảng để dàn trang (không kẻ), bảng hai cột nhãn và giá trị: không đòi hàng tiêu đề", () => {
    const layout = wtable([wrow(["CÔNG TY VÍ DỤ", "CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM", ""]), wrow(["Số: 12/BG", "Độc lập - Tự do - Hạnh phúc", ""])], "none");
    const pairs = wtable([wrow(["Khách hàng", "Cửa hàng A"]), wrow(["Địa chỉ", "Quận Thử"]), wrow(["Hiệu lực", "15 ngày"])]);
    expect(of(docx([layout, ...WORD_BODY, pairs])).map(line)).toEqual([]);
  });

  it("phép tính trong bảng: đọc theo lưới cột, nên ô \"Cộng\" gộp ngang không đẩy lệch con số", () => {
    const b = (amount: string): Buffer => {
      const rows = [["Nồi cơm điện", "2", "1.250.000", "2.500.000"], ["Lòng nồi", "3", "320.000", "960.000"], ["Dây nguồn", "1", "3.150.000", amount]];
      const sum = `<w:tr><w:tc><w:tcPr><w:tcW w:w="9000" w:type="dxa"/><w:gridSpan w:val="3"/></w:tcPr>${wp("Cộng")}</w:tc><w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${wp("6.610.000")}</w:tc></w:tr>`;
      return docx(body(4, wtable([wrow(["Tên hàng", "SL", "Đơn giá", "Thành tiền"], { header: true, bold: true }), ...rows.map((r) => wrow(r)), sum])));
    };
    const only = (x: Buffer): string[] => of(x).map(line).filter((l) => !l.includes("table-simple"));
    expect(only(b("3.510.000"))).toEqual([expect.stringMatching(/^hard sums \[table 1\] \(agent\) row 4 \("Dây nguồn"\): 1 × 3\.150\.000 is 3\.150\.000, but "Thành tiền" says 3\.510\.000\. "Cộng" agrees with 3\.150\.000$/)]);
    expect(only(b("3.150.000"))).toEqual([]);
  });

  it("ô gộp trong bảng dữ liệu", () => {
    const merged = wtable([wrow(HEADER_ROW, { header: true, bold: true }), wrow(["Nồi cơm điện", "2", "24.800.000"]), wrow(["Lòng nồi và phụ kiện"], { cell: '<w:gridSpan w:val="3"/>' })]);
    pair(docx(body(4, merged)), docx(), /^soft table-simple \[table 1\].*1 merged cell/);
  });

  it("quá hai họ phông; phông ký hiệu và chữ đậm của cùng họ không tính", () => {
    const f = (name: string): string => `<w:rFonts w:ascii="${name}" w:hAnsi="${name}"/>`;
    pair(docx(add(wp(LONG, { run: f("Tahoma") }), wp(LONG, { run: f("Georgia") }))), docx(add(wp(LONG, { run: f("Tahoma") }), wp(LONG, { run: f("Arial Black") }), wp("a", { run: f("Wingdings") }))), /^soft fonts .*3 font families, at most 2: Arial \d+%, (Tahoma|Georgia)/);
  });

  it("phông mã cũ", () => {
    const f = '<w:rFonts w:ascii=".VnTime" w:hAnsi=".VnTime"/>';
    pair(docx(add(wp("C«ng ty", { run: f }))), docx(add(wp("Công ty"))), /^soft fonts \[paragraph 6\].*\.VnTime, a pre-Unicode/);
  });

  it("chữ Việt khai là tiếng Anh", () => pair(docx(WORD_BODY, { styles: WORD_STYLES.replace("vi-VN", "en-US") }), docx(), /^soft language .*\(fix-doc\) 100% of the Vietnamese text is declared en-US/));

  it("không có tiêu đề trong siêu dữ liệu", () => pair(docx(WORD_BODY, { title: "" }), docx(), /^soft doc-title \[properties\] \(fix-doc\)/));

  it("tiêu đề nhảy cấp", () => pair(docx(body(3, wp("Bảng giá", { style: "Heading3" }))), docx(), /^soft heading .*from level 1 to level 3/));

  it("tiêu đề giả: chữ đậm không mang kiểu; tên công ty ở đầu thư thì không phải", () => {
    pair(docx(add(wp("Điều kiện bảo hành", { run: "<w:b/>" }), wp(LONG))), docx([wp("CÔNG TY VÍ DỤ", { run: "<w:b/>" }), ...WORD_BODY, wp("Kính gửi:", { run: "<w:b/>" }), wp(LONG)]), /^soft heading \[paragraph 6\] \(agent\) 1 paragraph looks like a heading/);
  });

  it("đoạn trống để cách dòng; một đoạn trống lẻ, đoạn trống mang ngắt trang thì thôi", () => {
    pair(docx(add(wp(""), wp(""), wp(LONG))), docx(add(wp(""), wp(LONG), wp(""), '<w:p><w:r><w:br w:type="page"/></w:r></w:p>', wp(LONG))), /^soft spacing \[after paragraph 5\] \(fix-doc\) 2 empty paragraphs/);
  });

  it("\"Mục lục\", \"Phần cứng\" giữa trang không phải tiêu đề đánh số; \"Mục I\", \"Phần 2\" thì phải", () => {
    const found = (t: string): number => of(docx(add(wp(t, { run: "<w:b/>", ppr: '<w:jc w:val="center"/>' }), wp(LONG)))).filter((f) => f.check === "heading").length;
    expect(["Mục lục", "Phần cứng", "Mục I", "Phần 2", "Chương IV"].map(found)).toEqual([0, 0, 1, 1, 1]);
  });

  it("dấu cách để dóng hàng", () => pair(docx(add(wp("Bên bán          Bên mua"))), docx(add(wp("Bên bán và bên mua"))), /^soft spacing \[paragraph 6\] \(agent\).*runs of spaces/));
});

describe("PowerPoint", () => {
  const one = (shapes: string): string[] => [SLIDES[0]!, shapes];

  it("tệp sạch không có phát hiện nào", () => expect(of(pptx()).map(line)).toEqual([]));

  it("slide không có ô tiêu đề; khung chữ to nằm trên cùng thì lệnh sửa được", () => {
    const text = pbox("Khung", prun("Bảo hành 24 tháng"), { box: [1, 3, 6, 1] });
    const fake = pbox("Chữ to", prun("Quy trình", 'lang="vi-VN" sz="3200"'), { box: [1, 0.6, 8, 1] });
    pair(pptx(one(fake + text)), pptx(one(TITLE("Quy trình") + text)), /^hard slide-title \[slide 2\] \(fix-doc\) "Quy trình" looks like the title/);
    expect(of(pptx(one(text))).map(line)).toEqual([expect.stringMatching(/^hard slide-title \[slide 2\] \(agent\) no title placeholder/)]);
    // Một khung chữ trên một cái bảng: to cỡ tiêu đề thì là tiêu đề, cỡ thường thì có thể chỉ là chú thích.
    const table = ptable([1, 2, 10, 2], [["Dòng máy", "Dung tích"], ["Nhỏ", "1 lít"]]);
    expect(of(pptx(one(fake + table))).map(line)).toEqual([expect.stringMatching(/^hard slide-title \[slide 2\] \(fix-doc\)/)]);
    expect(of(pptx(one(fake.replace('sz="3200"', 'sz="1800"') + table))).map(line)).toEqual([expect.stringMatching(/^hard slide-title \[slide 2\] \(agent\) no title placeholder/)]);
    expect(of(pptx(one(pbox("Tiêu đề", "<a:p/>", { ph: 'type="title"' }) + text))).map(line)).toEqual([expect.stringMatching(/the title placeholder is empty/)]);
  });

  it("con số khoe to nhất slide không phải tiêu đề của nó", () => {
    const big = (t: string): string => pbox("Số", prun(t, 'lang="vi-VN" sz="6000"'), { box: [1, 1.4, 8, 1] });
    const label = pbox("Nhãn", prun("Doanh thu tháng 11", 'lang="vi-VN" sz="2800"'), { box: [1, 0.6, 8, 0.7] });
    for (const t of ["24.800.000 đ", "+35%", "1,2 tỷ đồng"]) expect(of(pptx(one(label + big(t)))).map(line), t).toEqual([expect.stringMatching(/^hard slide-title \[slide 2\] \(fix-doc\) "Doanh thu tháng 11"/)]);
    expect(of(pptx(one(label + big("5 lý do chọn nồi nhỏ")))).map(line)).toEqual([expect.stringMatching(/"5 lý do chọn nồi nhỏ" looks like the title/)]);
  });

  it("dấu nháy to, dấu tích, \"Q4\" to nhất slide cũng không phải tiêu đề; chữ thường thì có", () => {
    const slide = (big: string): string => pbox("To", prun(big, 'lang="vi-VN" sz="8800"'), { box: [1, 0.5, 6, 1.6] }) + pbox("Lời", prun("Nồi giữ cơm nóng cả buổi, cả nhà về muộn vẫn ngon", 'lang="vi-VN" sz="2000"'), { box: [1, 3, 8, 1] });
    const fix = (big: string): string[] => of(pptx([SLIDES[0]!, slide(big)])).filter((f) => f.check === "slide-title").map((f) => f.fix);
    for (const t of ["\u{201c}", "✔", "Q4", "KH 12/2026", "35%"]) expect([t, fix(t)]).toEqual([t, ["agent"]]);
    expect(fix("Bảo hành")).toEqual(["fix-doc"]);
  });

  it("ảnh làm nền của một khung không chữ cũng cần chữ thay thế", () => {
    const fill = (text: string): string => pbox("Khung ảnh", text ? prun(text) : "<a:p/>", { box: [1, 2, 6, 1] }).replace(/(<p:spPr>.*?)(<\/p:spPr>)/, '$1<a:blipFill><a:blip r:embed="rId2"/><a:stretch/></a:blipFill>$2');
    pair(pptx(one(TITLE("Nồi") + fill(""))), pptx(one(TITLE("Nồi") + fill("Nồi cơm điện"))), /^hard alt \[slide 2 · Khung ảnh\] \(agent\) picture: no alt text/);
  });

  it("chữ giữ chỗ nằm thẳng ở bố cục hiện trên mọi slide; ô giữ chỗ ở đó thì không hiện", () => {
    const layout = (t: string): Buffer => pptx(SLIDES, { layout: LAYOUT + pbox("Chân", prun(t), { box: [1, 6.6, 4, 0.5] }) });
    expect(of(layout("[Tên công ty]")).map(line)).toEqual([expect.stringMatching(/^hard placeholder \[slide 1 · layout\]/), expect.stringMatching(/^hard placeholder \[slide 1 · slide master\]/)]);
    expect(of(layout("Phòng kinh doanh")).map(line)).toEqual([]);
    expect(of(pptx(SLIDES, { layout: LAYOUT.replace("Bấm để sửa tiêu đề", "Click to add title") })).map(line)).toEqual([]);
  });

  it("cỡ chữ: ghi thẳng, thừa hưởng từ mặc định, và sau khi tự co", () => {
    const at = (attrs: string, bodyPr = "<a:bodyPr/>"): string => TITLE("Cỡ chữ") + pbox("Khung", prun("Đủ mười phút", attrs), { box: [1, 2, 6, 1], body: bodyPr });
    pair(pptx(one(at('lang="vi-VN" sz="1400"'))), pptx(one(at('lang="vi-VN" sz="1800"'))), /^soft text-size \[slide 2\].*smallest 14 pt/);
    // Không ghi cỡ ở đâu trên slide: cỡ nằm ở mặc định của cả bộ.
    pair(pptx([at('lang="vi-VN"')], { defaultSize: 1600, title: "Cỡ chữ" }), pptx([at('lang="vi-VN"')], { defaultSize: 1800, title: "Cỡ chữ" }), /^soft text-size \[slide 1\].*smallest 16 pt/);
    pair(pptx(one(at('lang="vi-VN" sz="2400"', '<a:bodyPr><a:normAutofit fontScale="62500"/></a:bodyPr>'))), pptx(one(at('lang="vi-VN" sz="2400"', "<a:bodyPr><a:normAutofit/></a:bodyPr>"))), /smallest 15 pt/);
  });

  it("cỡ thừa hưởng của ô nội dung lấy từ bố cục", () => {
    const ph = (size: number): string => LAYOUT + pbox("Nội dung", prun("Bấm để sửa"), { ph: 'type="body" idx="1"', box: [1, 2, 8, 3] }).replace("<a:lstStyle/>", `<a:lstStyle><a:lvl1pPr><a:defRPr sz="${size}"/></a:lvl1pPr></a:lstStyle>`);
    const slide = one(TITLE("Ý chính") + pbox("Nội dung", prun("Đủ mười phút"), { ph: 'idx="1"' }));
    pair(pptx(slide, { layout: ph(1200) }), pptx(slide, { layout: ph(2000) }), /^soft text-size \[slide 2\].*smallest 12 pt/);
  });

  it("hình thiếu chữ thay thế", () => pair(pptx([SLIDES[0]!.replace(/ descr="[^"]*"/, "")]), pptx([SLIDES[0]!]), /^hard alt \[slide 1 · Ảnh\]/));

  it("bảng tắt hàng tiêu đề, bảng gộp ô", () => {
    const rows = [["Dòng máy", "Dung tích"], ["Nhỏ", "1 lít"], ["Vừa", "3 lít"]];
    const t = (o: Parameters<typeof ptable>[2]): string[] => one(TITLE("Ba dòng máy") + ptable([1, 2, 10, 2], rows, o));
    pair(pptx(t({ firstRow: false })), pptx(t({})), /^hard table-header \[slide 2 · Bảng\] \(fix-doc\)/);
    pair(pptx(t({ merge: true })), pptx(t({})), /^soft table-simple .*1 merged cell/);
  });

  it("tổng trong bảng của slide không khớp các hàng trên nó", () => {
    const b = (sum: string): Buffer => pptx([SLIDES[0]!, TITLE("Chi phí tháng 11") + ptable([1, 2, 10, 2], [["Khoản chi", "Số tiền"], ["Điện", "1.200.000"], ["Nước", "300.000"], ["Tổng", sum]])]);
    pair(b("1.600.000"), b("1.500.000"), /^hard sums \[slide 2 · Bảng\] \(agent\) row 4: "Tổng" says 1\.600\.000, but the rows above add up to 1\.500\.000$/);
  });

  it("ảnh méo; ảnh cắt cho vừa khung thì không méo", () => {
    const pic = (box: number[], crop = ""): string => TITLE("Ảnh") + ppic("Ảnh", box, "Tủ điện").replace("<a:stretch>", `${crop}<a:stretch>`);
    pair(pptx(one(pic([1, 2, 6, 3]))), pptx(one(pic([1, 2, 6, 3], '<a:srcRect t="25000" b="25000"/>'))), /^soft geometry \[slide 2\] \(fix-doc\) picture stretched: Ảnh wider .* by 100%/);
  });

  it("chữ sát mép, chữ ra ngoài slide, hai khung đè nhau", () => {
    const t = (name: string, box: number[], text = "Đủ ba giờ mà mặt cơm không khô"): string => pbox(name, prun(text), { box });
    pair(pptx(one(TITLE("Lề") + t("Khung", [0.1, 2, 6, 1]))), pptx(one(TITLE("Lề") + t("Khung", [0.5, 2, 6, 1]))), /closer than 0\.5 in .*Khung 0\.20 in/);
    pair(pptx(one(TITLE("Mép") + t("Khung", [12.6, 2, 6, 1]))), pptx(one(TITLE("Mép") + t("Khung", [6, 2, 6, 1]))), /runs past the slide edge: Khung by/);
    pair(pptx(one(TITLE("Đè") + t("Một", [1, 2, 6, 1]) + t("Hai", [1, 2.1, 6, 1]))), pptx(one(TITLE("Đè") + t("Một", [1, 2, 6, 1]) + t("Hai", [1, 3, 6, 1]))), /overlap: Một and Hai/);
  });

  it("chú thích đặt gọn trên ảnh là cố ý; ảnh tràn mép cũng vậy", () => {
    const s = TITLE("Ảnh") + ppic("Ảnh", [8, 2, 6, 6], "Tủ điện") + pbox("Chú thích", prun("Tủ điện tầng 2", 'lang="vi-VN" sz="1800"'), { box: [8.5, 4, 3, 0.6] });
    expect(of(pptx(one(s))).map(line)).toEqual([]);
  });

  it("tiêu đề tài liệu lấy được từ slide đầu, kể cả khi thư viện đã điền tên của nó", () => {
    for (const title of ["PowerPoint Presentation", "PptxGenJS Presentation"]) pair(pptx(SLIDES, { title }), pptx(), /^soft doc-title .*\(fix-doc\)/);
  });
});

describe("Excel", () => {
  const put = (r: number, c: number, v: V): V[][] => SHEET.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row));

  it("tệp sạch không có phát hiện nào", () => expect(of(xlsx()).map(line)).toEqual([]));

  it("số lưu thành chữ: chắc nghĩa thì lệnh sửa, hai nghĩa thì hỏi người", () => {
    pair(xlsx([{ rows: put(2, 2, "980.000.000") }]), xlsx(), /^hard number-text \[Doanh thu!C3\] \(fix-doc\) 1 number or date in column C.*"980\.000\.000"/);
    const plain: V[][] = [["Tên", "Hệ số"], ["A", "1.234"], ["B", "2.500"], ["C", "3.100"]];
    expect(of(xlsx([{ rows: plain }])).map(line)).toEqual([expect.stringMatching(/^soft number-text .*\(agent\).*They can be read two ways/)]);
  });

  it("cột mã, số điện thoại, năm: chữ số ở đó không phải lượng", () => {
    const rows: V[][] = [["Mã hàng", "Điện thoại", "Năm"], ["123", "0900 000 000", "2024"], ["456", "0900 000 001", "2025"], ["789", "0900 000 002", "2026"]];
    expect(of(xlsx([{ rows }])).map(line)).toEqual([]);
    // Tên cột nói tới tiền thì chữ "năm" trong đó không biến nó thành cột mã.
    expect(of(xlsx([{ rows: [["Khách", "Doanh thu năm 2025"], ["A", "1.250.000"], ["B", "980.000"]] }])).map(line)).toEqual([expect.stringMatching(/^hard number-text .*\(fix-doc\)/)]);
  });

  it("tổng bỏ sót dòng; tổng từng nhóm thì không", () => {
    // Cộng dồn, tổng theo từng đợt: công thức này chừa hàng mà công thức kia đã cộng. Hàng không ai cộng tới thì vẫn báo.
    const beside = (...f: string[]): Buffer => xlsx([{ rows: [["Ngày", "Tiền", "Cộng dồn"], ...f.map((x, i): V[] => [`Ngày ${i + 1}`, { v: 1000 + i, s: 2 }, x ? { f: x, v: 1, s: 2 } : undefined])] }]);
    const sums = (b: Buffer): string[] => of(b).filter((x) => x.check === "sum-range").map((x) => `${x.where} ${x.detail}`);
    expect(sums(beside("SUM(B$2:B2)", "SUM(B$2:B3)", "SUM(B$2:B4)", "SUM(B$2:B5)"))).toEqual([]);
    expect(sums(beside("SUM(B2:B3)", "SUM(B4:B5)", "", ""))).toEqual([]);
    expect(sums(beside("SUM(B2:B3)", "SUM(B4:B4)", "", ""))).toEqual([expect.stringMatching(/^Doanh thu!C3 .*leaves out 1 row .*\(row 5\)/)]);
    pair(xlsx([{ rows: put(4, 2, { f: "SUM(C2:C3)", v: 2230000, s: 2 }) }]), xlsx(), /^hard sum-range \[Doanh thu!C5\].*leaves out 1 row of numbers next to its range \(row 4\)/);
    const groups: V[][] = [["Khách", "Tiền"], ["A", 10], ["B", 20], ["Cộng", { f: "SUM(B2:B3)", v: 30 }], ["C", 5], ["D", 6], ["Cộng", { f: "SUM(B5:B6)", v: 11 }]];
    expect(of(xlsx([{ rows: groups }])).map(line)).toEqual([]);
  });

  it("ô lỗi; #N/A cố ý cho biểu đồ thì thôi", () => {
    pair(xlsx([{ rows: put(3, 2, { f: "C2/0", v: "#DIV/0!", e: true, s: 2 }) }]), xlsx([{ rows: put(3, 2, { f: "NA()", v: "#N/A", e: true, s: 2 }) }]), /^hard formula-error \[Doanh thu!C4\].*#DIV\/0!/);
  });

  it("số âm chỉ tô đỏ", () => pair(xlsx([{ rows: put(3, 2, { v: -50000, s: 5 }) }], { red: RED }), xlsx([{ rows: put(3, 2, { v: -50000, s: 5 }) }]), /^hard negative-red \[Doanh thu!C4\] \(fix-doc\)/));

  it("chữ bị ô bên cạnh che: báo; ô bên cạnh trống, chữ xuống dòng trong ô, chữ vừa cột thì thôi", () => {
    const rows = (name: string, next: V | null = 5, align = ""): Buffer => {
      const b = xlsx([{ rows: [["Mặt hàng", "Số lượng"], [name, next ?? undefined], ["Dây nguồn", 7]], widths: [14, 14] }]);
      const xf = '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"';
      return align ? tweak(b, "xl/styles.xml", `${xf}/>`, `${xf} applyAlignment="1"><alignment ${align}/></xf>`) : b;
    };
    pair(rows("Nồi cơm điện 10 lít, lòng chống dính"), rows("Nồi 10 lít"), /^soft column-width \[Doanh thu!A2\] \(fix-doc\) text cut off in 1 cell, because the next cell is not empty: column A \("Nồi cơm điện 10 lít/);
    expect(of(rows("Nồi cơm điện 10 lít, lòng chống dính", null)).map(line)).toEqual([]);
    expect(of(rows("Nồi cơm điện 10 lít, lòng chống dính", 5, 'vertical="top"')).map(line)).toEqual([expect.stringMatching(/text cut off/)]);
    for (const align of ['wrapText="1"', 'shrinkToFit="1"', 'horizontal="center"', 'textRotation="90"']) expect(of(rows("Nồi cơm điện 10 lít, lòng chống dính", 5, align)).map(line), align).toEqual([]);
    // Dài quá nửa trang giấy: nới cột không phải cách, để người xem quyết xuống dòng ở đâu.
    expect(of(rows("Nồi cơm điện 10 lít, lòng chống dính, nắp rời, có xửng hấp, dây nguồn 1,2 m, bảo hành 24 tháng")).map(line)).toEqual([expect.stringMatching(/^soft column-width .*\(agent\) text cut off/)]);
  });

  it("cột nằm dưới tấm ảnh neo hai ô: nới ra là ảnh bẹt, nên để người xem", () => {
    const b = (to: number): Buffer => xlsx([{ widths: [16, 16, 8], after: '<drawing r:id="rId1"/>' }], { sheetRels: rels([["rId1", "drawing", "../drawings/drawing1.xml"]]), parts: {
      "xl/drawings/drawing1.xml": `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:twoCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:row>7</xdr:row></xdr:from><xdr:to><xdr:col>${to}</xdr:col><xdr:row>12</xdr:row></xdr:to><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Ảnh" descr="Nồi cơm điện màu trắng"/></xdr:nvPicPr></xdr:pic></xdr:twoCellAnchor></xdr:wsDr>`,
    } });
    expect(of(b(3)).map(line)).toEqual([expect.stringMatching(/^soft column-width \[Doanh thu!C2\] \(agent\) 3 numbers .*stretches the picture/)]);
    expect(of(b(2)).map(line)).toEqual([expect.stringMatching(/^soft column-width .*\(fix-doc\)/)]);
  });

  it("tổng chừa đúng những hàng không phải món cộng thêm: số mang sang, hàng năm, phần đã có tổng khác", () => {
    const N = (v: number): V => ({ v, s: 2 });
    const S = (f: string, v: number): V => ({ f, v, s: 2 });
    const short = (rows: V[][]): string[] => of(xlsx([{ rows }])).filter((x) => x.check === "sum-range").map((x) => x.detail);
    expect(short([["Chứng từ", "Số tiền"], ["Số dư đầu kỳ", N(500)], ["PT01", N(100)], ["PT02", N(250)], ["Cộng phát sinh", S("SUM(B3:B4)", 350)]])).toEqual([]);
    expect(short([["Chứng từ", "Số tiền"], ["PT00", N(500)], ["PT01", N(100)], ["PT02", N(250)], ["Cộng phát sinh", S("SUM(B3:B4)", 350)]])).toHaveLength(1);
    // "Tạm tính" đã gồm các hàng trên nó: tổng thanh toán bắt đầu từ đó là đủ.
    const bill = (from: number): V[][] => [["Khoản", "Số tiền"], ["Nồi", N(100)], ["Chảo", N(250)], ["Tạm tính", S("SUM(B2:B3)", 350)], ["Thuế", N(35)], ["Thanh toán", S(`SUM(B${from}:B5)`, from === 4 ? 385 : 35)]];
    expect(short(bill(4))).toEqual([]);
    expect(short(bill(4).map((r, i) => (i === 3 ? ["Tạm tính", S("SUM(B2,B3)", 350)] : r)))).toEqual([]);
    // Hai dòng cộng đặt cạnh nhau ở cuối: mỗi dòng cộng một nhóm.
    expect(short([["Khoản", "Số tiền"], ["Nồi", N(100)], ["Chảo", N(250)], ["Công lắp", N(35)], ["Chở", N(20)], ["Tiền hàng", S("SUM(B2:B3)", 350)], ["Tiền công", S("SUM(B4:B5)", 55)]])).toEqual([]);
    expect(short([["Khoản", "Số tiền"], ["Nồi", N(100)], ["Chảo", N(250)], ["Vung", N(35)], ["Cộng", S("SUM(B2:B3)", 350)]])).toHaveLength(1);
  });

  it("con số gõ tay không khớp phép tính của bảng; ô có công thức thì công thức nói rõ nó tính gì", () => {
    const b = (last: V, sum: V): Buffer => xlsx([{ widths: [16, 8, 16, 16], rows: [["Tên", "SL", "Đơn giá", "Thành tiền"], ...[["Nồi", 2, 1250000, 2500000], ["Lòng nồi", 3, 320000, 960000]].map((r) => r.map((v, i): V => (i > 1 ? { v: v as number, s: 2 } : v))), ["Dây", 1, { v: 3150000, s: 2 }, last], ["Cộng", undefined, undefined, sum]] }]);
    const n = (v: number): V => ({ v, s: 2 });
    pair(b(n(3510000), n(6610000)), b(n(3150000), n(6610000)), /^soft sums \[Doanh thu!D4\] \(agent\) row 4 \("Dây"\): 1 × 3,150,000 is 3,150,000, but "Thành tiền" says 3,510,000\. "Cộng" agrees with 3,150,000$/);
    expect(of(b({ f: "B4*C4*0.9", v: 2835000, s: 2 }, n(6295000))).map(line)).toEqual([]);
    expect(of(b(n(3150000), n(6100000))).map(line)).toEqual([expect.stringMatching(/^soft sums \[Doanh thu!D5\] .*add up to 6,610,000$/)]);
  });

  it("số tiền không có dấu ngăn nghìn; mã đơn, số điện thoại, số đã ngăn thì thôi", () => {
    const rows = (head: string, s: number): Buffer => xlsx([{ rows: [["Tên", head], ["A", { v: 1250000, s }], ["B", { v: 980000, s }]] }]);
    pair(rows("Thành tiền", 0), rows("Thành tiền", 2), /^soft number-format \[Doanh thu!B2\] \(agent\) amounts of five digits or more with no thousands separator: column B \(B2 1250000\)/);
    expect(of(rows("Mã đơn", 0)).map(line)).toEqual([]);
    // Tên cột không nói gì, nhưng công thức cộng nó: vẫn là lượng.
    expect(of(xlsx([{ rows: [["Tên", "Quý 4"], ["A", 1250000], ["B", 980000], ["Cộng", { f: "SUM(B2:B3)", v: 2230000, s: 2 }]] }])).map(line)).toEqual([expect.stringMatching(/^soft number-format .*column B/)]);
  });

  it("tỉ lệ để nguyên dãy số lẻ; đã làm tròn thì thôi", () => {
    const rows = (a: number, b: number): Buffer => xlsx([{ rows: [["Tên", "Tỉ lệ"], ["A", a], ["B", b]] }]);
    pair(rows(0.0024898, 0.3333333), rows(0.25, 0.33), /^soft number-format \[Doanh thu!B2\] \(agent\) ratios shown as raw decimals: column B \(B2 0.0024898\)/);
  });

  it("một cột ngày viết hai lối, hay tháng đứng trước trong tệp tiếng Việt", () => {
    const b = (code: string, first: V, head = "Ngày"): Buffer => tweak(xlsx([{ rows: [[head, "Khách"], [first, "Cửa hàng A"], [{ v: 46328, s: 5 }, "Cửa hàng B"]] }]), "xl/styles.xml", /formatCode="[^"]*"/, `formatCode="${code}"`);
    pair(b("m/d/yy", { v: 46327, s: 3 }), b("dd/mm/yyyy", { v: 46327, s: 3 }), /^soft number-format \[Doanh thu!A3\] \(agent\) column A shows A2 01\/11\/2026 day first and A3 11\/2\/26 month first/);
    expect(of(b("m/d/yy", { v: 46327, s: 5 })).map(line)).toEqual([expect.stringMatching(/shows the month first \(A2 11\/1\/26\) in a Vietnamese file/)]);
    expect(of(b("mmm d, yyyy", { v: 46327, s: 3 })).map(line)).toEqual([]);
    // Tệp tiếng Anh viết tháng trước là đúng lối.
    expect(of(tweak(xlsx([{ rows: [["Date", "Client"], [{ v: 46327, s: 5 }, "Shop A"], [{ v: 46328, s: 5 }, "Shop B"]], name: "Sales" }]), "xl/styles.xml", /formatCode="[^"]*"/, 'formatCode="m/d/yy"')).map(line)).toEqual([]);
  });

  it("cột hẹp hơn số", () => pair(xlsx([{ widths: [16, 16, 8] }]), xlsx([{ widths: [16, 16, 12] }]), /^soft column-width \[Doanh thu!C2\] \(fix-doc\) 3 numbers/));

  it("chữ giữ chỗ ở đầu trang, chân trang in", () => {
    const b = (t: string): Buffer => xlsx([{ after: `<headerFooter><oddHeader>${t}</oddHeader></headerFooter>` }]);
    pair(b("&amp;L&amp;&quot;Arial,Bold&quot;&amp;12[Tên công ty]&amp;RTrang &amp;P"), b("&amp;L&amp;&quot;Arial,Bold&quot;&amp;12Phòng kinh doanh&amp;RTrang &amp;P"), /^hard placeholder \[Doanh thu · printed header\]/);
    // Mã màu đứng sát chữ: bỏ mã rồi mới đọc chữ.
    expect(of(b("&amp;KFF0000Lorem ipsum")).map(line)).toEqual([expect.stringMatching(/"Lorem ipsum"/)]);
  });

  it("độ rộng cột tính theo phông của tệp: cùng con số mà Arial 11 rộng hơn Calibri 11", () => {
    const wide = xlsx([{ widths: [30, 30, 25] }]);
    pair(wide, tweak(wide, "xl/styles.xml", /Arial/g, "Calibri"), /^soft print .*2 pages wide \(7\.1 in of columns on 6\.9 in of paper\)/);
  });

  it("tên trang tính máy đặt, trang trống", () => {
    pair(xlsx([{ name: "Sheet1" }]), xlsx([{ name: "Sheet cân đối" }]), /^soft sheet-name \[Sheet1\] \(agent\) a default name/);
    pair(xlsx([{}, { name: "Ghi chú", rows: [] }]), xlsx([{}, { name: "Ghi chú", rows: [["Nguồn: phòng kinh doanh"]] }]), /^soft sheet-name \[Ghi chú\].*blank sheet/);
  });

  it("bảng rộng hơn khổ giấy", () => {
    const rows = SHEET.map((r, i) => [...r, ...Array.from({ length: 9 }, (_, j): V => (i ? j : `Cột ${j}`))]);
    const fit = '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>';
    pair(xlsx([{ rows, widths: Array(12).fill(12) }]), xlsx([{ rows, widths: Array(12).fill(12), before: fit, after: '<pageSetup paperSize="9" fitToHeight="0"/>' }]), /^soft print .*2 pages wide/);
  });

  it("bảng dài: hàng tiêu đề phải đứng yên khi cuộn và lặp lại khi in", () => {
    const rows: V[][] = [["Khách", "Tiền"], ...Array.from({ length: 60 }, (_, i): V[] => [`Khách ${i}`, i])];
    const freeze = '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    const names = "<definedNames><definedName name=\"_xlnm.Print_Titles\" localSheetId=\"0\">'Doanh thu'!$1:$1</definedName></definedNames>";
    expect(of(xlsx([{ rows }])).map(line)).toEqual([expect.stringMatching(/^soft table-header .*60 rows under the header row/), expect.stringMatching(/^soft print .*header row prints on the first one only/)]);
    expect(of(xlsx([{ rows, before: freeze }], { names })).map(line)).toEqual([]);
  });

  it("ô gộp trong vùng dữ liệu; ô gộp ở dòng tên bảng thì không sao", () => {
    pair(xlsx([{ after: '<mergeCells count="1"><mergeCell ref="B3:B4"/></mergeCells>' }]), xlsx([{ rows: [["Doanh thu tháng 11"], ...SHEET], after: '<mergeCells count="1"><mergeCell ref="A1:C1"/></mergeCells>' }].map((s) => ({ ...s, rows: s.rows?.map((r) => r.map((v) => (typeof v === "object" && v && "f" in v ? { ...v, f: "SUM(C3:C5)" } : v))) }))), /^soft table-simple .*B3:B4/);
  });

  it("biểu đồ thiếu chữ thay thế, bảng tắt hàng tiêu đề", () => {
    const sheetRels = rels([["rId1", "drawing", "../drawings/drawing1.xml"], ["rId2", "table", "../tables/table1.xml"]]);
    const parts = (descr: string, header: string): Record<string, string> => ({
      "xl/drawings/drawing1.xml": `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"><xdr:twoCellAnchor><xdr:graphicFrame><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Biểu đồ 1"${descr}/></xdr:nvGraphicFramePr></xdr:graphicFrame></xdr:twoCellAnchor></xdr:wsDr>`,
      "xl/tables/table1.xml": `<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="1" displayName="Bảng1" ref="A1:C5"${header}/>`,
    });
    const alt = ' descr="Doanh thu ba ngày, cao nhất ngày 03/11"';
    pair(xlsx([{}], { sheetRels, parts: parts("", "") }), xlsx([{}], { sheetRels, parts: parts(alt, "") }), /^hard alt \[Doanh thu · Biểu đồ 1\] \(agent\) chart: no alt text/);
    pair(xlsx([{}], { sheetRels, parts: parts(alt, ' headerRowCount="0"') }), xlsx([{}], { sheetRels, parts: parts(alt, "") }), /^hard table-header \[Doanh thu!A1:C5\]/);
  });
});

describe("lệnh check-doc", () => {
  const dir = own("doc");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "sach.docx"), docx());
  writeFileSync(join(dir, "loi.pptx"), pptx([SLIDES[0]!.replace(/ descr="[^"]*"/, "")]));
  writeFileSync(join(dir, "~$sach.docx"), "khoá");
  writeFileSync(join(dir, "gia.docx"), "không phải Word");
  writeFileSync(join(dir, "cu.doc"), "cũ");

  it("--no-render: đọc cấu trúc, nói rõ tương phản chưa đo, và không coi đó là trượt", async () => {
    const { out, code } = await run(["check-doc", "sach.docx", "--no-render", "--strict"], dir);
    expect(out).toContain('status: "pass: 1 file, 0 hard failures, 0 soft (structure only: contrast not measured)"');
    expect(out).toContain('contrast,hard,"not measured: --no-render"');
    expect(code).toBeUndefined();
  });

  it("--no-render với PDF là chưa đọc gì cả: không bao giờ gọi là đạt", async () => {
    const pdf = own("doc-pdf");
    writeFileSync(join(pdf, "a.pdf"), "%PDF-1.7");
    writeFileSync(join(pdf, "b.docx"), docx());
    for (const arg of ["a.pdf", "."]) {
      const { out, code } = await run(["check-doc", arg, "--no-render", "--strict"], pdf);
      expect(out).toContain('status: "not fully measured: 0 hard failures in what was read, but 1 file has hard checks left unmeasured (--no-render)"');
      expect(out).toContain("A PDF can only be read by drawing it");
      expect(code).toBe(1);
    }
  });

  it("công thức không kèm kết quả: nói là chưa đo, kể cả ở dòng trạng thái", async () => {
    const x = own("doc-xlsx");
    writeFileSync(join(x, "a.xlsx"), xlsx([{ rows: SHEET.map((r, i) => (i === 3 ? [r[0], r[1], { f: "AVERAGE(C2:C3)", s: 2 }] : r)) }]));
    const { out, code } = await run(["check-doc", "a.xlsx", "--no-render", "--strict"], x);
    expect(out).toContain('status: "pass: 1 file, 0 hard failures, 0 soft (structure only: formula-error, contrast not measured)"');
    expect(out).toContain('formula-error,hard,"not measured: 1 formula carries no stored result');
    expect(code).toBeUndefined();
  });

  it("thư mục có tệp kiểu cũ: nói tên tệp chưa đọc, --strict không cho đạt; thư mục con thì ghi chú", async () => {
    const d = own("doc-cu");
    writeFileSync(join(d, "a.docx"), docx());
    for (const n of ["trinh-chieu.ppsm", "mau.potm"]) writeFileSync(join(d, n), pptx());
    mkdirSync(join(d, "luu"));
    mkdirSync(join(d, "ho-so.docx"));
    const clean = await run(["check-doc", ".", "--no-render", "--strict"], d);
    expect(clean.out).toContain('status: "pass: 3 files, 0 hard failures');
    expect(clean.out).toContain("2 subfolders were not read: folders are read one level deep");
    expect(clean.code).toBeUndefined();
    for (const n of ["cong-no.xls", "hop-dong.doc", "~$hop-dong.doc"]) writeFileSync(join(d, n), "cũ");
    const { out, code } = await run(["check-doc", ".", "--no-render", "--strict"], d);
    expect(out).toContain('status: "not fully measured: 0 hard failures in what was read, but 2 files in an old format were not read (cong-no.xls, hop-dong.doc)"');
    expect(code).toBe(1);
    expect((await run(["check-doc", ".", "--no-render"], d)).code).toBeUndefined();
  });

  it("một tệp không đọc được thì chỉ tệp đó hỏng, các tệp khác vẫn có kết quả", async () => {
    const d = own("doc-hong-mot");
    writeFileSync(join(d, "a.xlsx"), xlsx([{ rows: [["Tên hàng", "Thành tiền"], ["Nồi A", "1.350.000"], ["Nồi B", "2.950.000"]] }]));
    writeFileSync(join(d, "doi-ten.docx"), xlsx());
    writeFileSync(join(d, "sau.docx"), docx(["<w:sdt><w:sdtContent>".repeat(4000) + wp("x") + "</w:sdtContent></w:sdt>".repeat(4000)]));
    const { out, code } = await run(["check-doc", ".", "--no-render", "--strict"], d);
    expect(out).toMatch(/hard,a\.xlsx,number-text,/);
    expect(out).toMatch(/hard,doi-ten\.docx,file,file,agent,"?it holds an Excel workbook but is named \.docx/);
    expect(out).toMatch(/hard,sau\.docx,file,file,agent,"?word\/document\.xml is nested over 1000 levels deep/);
    expect(code).toBe(1);
    expect(() => bytesOf(d)).toThrow(/^it cannot be read \(EISDIR\)/);
  });

  it("gói có hai phần trùng tên: mỗi phần mềm đọc một bản, nên không chấm bản nào", async () => {
    const d = own("doc-trung");
    const b = docx();
    const entry = readZip(b).find((e) => e.name === "word/document.xml")!;
    writeFileSync(join(d, "trung.docx"), writeZip(readZip(b), new Map(), [{ name: "word/Document.xml", data: inflate(entry) }]));
    const { out, code } = await run(["check-doc", "trung.docx", "--no-render", "--strict"], d);
    expect(out).toMatch(/hard,file,file,agent,"?the package holds two parts called word\/document\.xml/i);
    expect(code).toBe(1);
  });

  it("lỗi cứng: --strict thoát 1, thư mục đọc cả ba tệp và bỏ tệp khoá của Office", async () => {
    const { out, code } = await run(["check-doc", ".", "--no-render", "--strict"], dir);
    expect(out).toContain('status: "fail: 2 of 3 files have hard failures (2 hard, 0 soft)"');
    expect(out).toMatch(/hard,gia\.docx,file,file,agent,"?not a zip package/);
    expect(out).toMatch(/hard,loi\.pptx,alt,/);
    expect(out).not.toContain("~$");
    expect(code).toBe(1);
  });

  it("đuôi cũ, đuôi lạ, tệp không có: lỗi cú pháp kèm cách làm", async () => {
    for (const [arg, say] of [["cu.doc", ".doc is not read"], ["khong-co.docx", "No such file"], [".", "--pages: a whole number"]] as const) {
      const { out, code } = await run(["check-doc", arg, ...(arg === "." ? ["--pages", "0"] : [])], dir);
      expect(out).toContain(say);
      expect(code).toBe(2);
    }
  });

  it("--against: có bản gốc thì mới có hàng kept, mất nội dung thì --strict thoát 1", async () => {
    const d = own("doc-giu");
    const files = { "goc.docx": docx(), "dep.docx": docx(WORD_BODY.map((b, i) => (i ? b : wp("Báo giá nồi cơm điện", { style: "Title", ppr: '<w:jc w:val="center"/>' })))), "mat.docx": docx(WORD_BODY.map((b) => b.replace("24.800.000", "28.400.000"))), "hong.docx": "không phải Word", "a.pdf": "%PDF-1.7", "b.pptx": pptx() };
    for (const [n, b] of Object.entries(files)) writeFileSync(join(d, n), b);
    const ask = (...args: string[]): Promise<{ out: string; code: number | undefined }> => run(["check-doc", ...args, "--no-render", "--strict"], d) as Promise<{ out: string; code: number | undefined }>;
    const alone = await ask("dep.docx");
    expect(alone.out).not.toMatch(/kept/);
    const fine = await ask("dep.docx", "--against", "goc.docx");
    expect([fine.code, /^ {2}kept,hard,ok$/m.test(fine.out), fine.out.includes("kept: compared 5 pieces of text, 9 cells in 1 table, 1 picture"), fine.out.includes("kept: the original is goc.docx")]).toEqual([undefined, true, true, true]);
    mkdirSync(join(d, "thu-muc"));
    linkSync(join(d, "dep.docx"), join(d, "ten-khac.docx"));
    const lost = await ask("mat.docx", "--against", "goc.docx");
    expect(lost.out).toContain('status: "fail: 1 of 1 file has hard failures (1 hard, 0 soft)"');
    expect(lost.out).toContain('hard,kept,"table 1, row 2, column 3",agent,"\\"24.800.000\\" became \\"28.400.000\\""');
    expect(lost.code).toBe(1);
    for (const [args, say] of [[["dep.docx", "mat.docx", "--against", "goc.docx"], "one file with its original"], [["b.pptx", "--against", "goc.docx"], "not .pptx and .docx"], [["a.pdf", "--against", "a.pdf"], "not .pdf and .pdf"], [["dep.docx", "--against", "thieu.docx"], "No such file"], [["dep.docx", "--against", "thu-muc"], "--against thu-muc is a folder"], [["dep.docx", "--against", "./dep.docx"], "compared with itself"], [["dep.docx", "--against", "ten-khac.docx"], "compared with itself"], [["dep.docx", "--against", "hong.docx"], "--against hong.docx: not a zip package"]] as Array<[string[], string]>) {
      const { out, code } = await ask(...args);
      expect(out).toContain(say);
      expect(code, say).toBe(2);
    }
  });

  it("trợ giúp liệt kê đủ phép đo, mỗi loại tệp có phép đo của nó", async () => {
    const { out } = await run(["check-doc", "--help"]);
    for (const c of DOC_CHECKS) expect(out).toContain(`  ${c.id}: `);
    expect((["docx", "pptx", "xlsx", "pdf"] as const).map((k) => checksFor(k).length)).toEqual([12, 13, 17, 8]);
  });
});
