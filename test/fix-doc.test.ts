// Lệnh fix-doc: mỗi việc sửa có một tệp mang đúng lỗi đó, sửa xong phải sạch, và sửa lần hai không còn gì để sửa. Tệp sạch đi qua phải còn nguyên.
import { describe, expect, it } from "vitest";
import { readOffice } from "../src/commands/check-doc.js";
import { differences } from "../src/doc/compare.js";
import { type Answers, repair, type Repair } from "../src/doc/fix.js";
import { faultOf, valueOf } from "../src/doc/formula.js";
import { OfficeFile } from "../src/doc/pkg.js";
import { Book } from "../src/doc/sheet.js";
import { Deck, runsIn, shapeText, titleShape } from "../src/doc/slides.js";
import { type DocFinding, langFor } from "../src/doc/text.js";
import { blocksOf, paraText, runsOf, WordStyles } from "../src/doc/word.js";
import { malformed } from "../src/doc/xml.js";
import { readZip, writeZip } from "../src/doc/zip.js";
import { docx, HEADER_ROW, LONG, pack, pbox, picture, png, ppic, pptx, prun, ptable, RED, rels, SHEET, SLIDES, TITLE, tweak, type V, WORD_BODY, WORD_STYLES, wp, wrow, wtable, xlsx } from "./doc-mau.js";

const of = (b: Buffer): DocFinding[] => readOffice(new OfficeFile(b)).findings;
const line = (f: DocFinding): string => `${f.gate} ${f.check} [${f.where}] (${f.fix}) ${f.detail}`;
/** Thứ tự con của hộp thuộc tính đoạn theo lược đồ của Word, chép riêng ở đây để không dùng lại danh sách của bước sửa. */
const PPR_ORDER = "pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange".split(" ").map((x) => `w:${x}`);
/** Mọi bản sửa trong tệp thử này đều phải là gói mà Office mở được: phần nào cũng đúng chuẩn XML, mỗi đoạn một hộp thuộc tính, con trong hộp đúng thứ tự. */
const sound = (b: Buffer): void => {
  const f = new OfficeFile(b);
  for (const n of f.names.filter((x) => /\.(xml|rels)$/.test(x))) {
    expect(malformed(f.bytes(n)!.toString("utf8")), n).toBeUndefined();
    for (const p of f.xml(n)!.all("w:p")) {
      const box = p.each("w:pPr");
      expect(box.length, `${n}: ${p.outer.slice(0, 200)}`).toBeLessThan(2);
      const names = box[0]?.kids.map((k) => k.name) ?? [];
      expect(names).toEqual([...new Set(names)].sort((x, y) => PPR_ORDER.indexOf(x) - PPR_ORDER.indexOf(y)));
    }
    // Hộp thuộc tính rơi ra ngoài đoạn, ra ngoài lượt chữ: Word không mở được, mà đọc XML thì vẫn đúng chuẩn.
    for (const [box, home] of [["w:pPr", /^w:(p|style|lvl|pPrDefault|pPrChange|tblStylePr)$/], ["w:rPr", /^w:(r|pPr|style|lvl|rPrDefault|rPrChange|tblStylePr)$/]] as const) for (const k of f.xml(n)!.all(box)) expect(k.parent!.name).toMatch(home);
  }
};
const fix = (b: Buffer, a: Answers = {}, ...skip: string[]): Repair => {
  const r = repair(b, new Set(skip), a);
  sound(r.bytes);
  return r;
};
const did = (r: Repair): string[] => r.done.map((d) => `${d.check} [${d.where}] ${d.what}`);
const part = (b: Buffer, name: string): string => new OfficeFile(b).bytes(name)!.toString("utf8");
/** Sửa đúng một việc, xong thì không còn phát hiện nào, và lượt hai không thấy gì để sửa. */
const cured = (bad: Buffer, want: RegExp, a: Answers = {}): Buffer => {
  expect(of(bad).length, "tệp mẫu phải có lỗi").toBeGreaterThan(0);
  const r = fix(bad, a);
  expect(did(r)).toEqual([expect.stringMatching(want)]);
  expect(of(r.bytes).map(line)).toEqual([]);
  expect(did(fix(r.bytes))).toEqual([]);
  return r.bytes;
};
/** Không có gì để sửa: trả lại đúng những byte đã nhận. */
const untouched = (good: Buffer): void => {
  const r = fix(good);
  expect(did(r)).toEqual([]);
  expect(r.bytes.equals(good)).toBe(true);
};
const add = (...more: string[]): string[] => [...WORD_BODY, ...more];
const swap = (i: number, ...put: string[]): string[] => WORD_BODY.flatMap((b, j) => (j === i ? put : [b]));
/** Thêm tệp thiết lập cho tệp Word mẫu. */
const settings = (inner: string): Record<string, string> => ({
  "word/settings.xml": `<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${inner}</w:settings>`,
  "word/_rels/document.xml.rels": rels([["rId1", "styles", "styles.xml"], ["rId2", "settings", "settings.xml"], ["rId9", "image", "media/anh.png"]]),
});

describe("Word", () => {
  it("tệp sạch đi qua không đổi một byte", () => untouched(docx()));

  // Arial 11 pt, dòng 1,1: mỗi dòng trống cao 278; ba khoảng 160 giữa bốn đoạn.
  it("đoạn trống thành khoảng cách trước của đoạn kế dưới, đúng chiều cao cũ", () => {
    const out = cured(docx(add(wp(""), wp(""), wp(LONG))), /^spacing \[after paragraph 5\] 2 empty paragraphs removed in 1 place/);
    expect(part(out, "word/document.xml")).toContain('<w:pPr><w:spacing w:before="1037"/></w:pPr><w:r><w:t xml:space="preserve">Nồi cơm điện giữ');
    // Tệp bật kiểu cộng dồn của Word: khoảng "sau" của đoạn trên vẫn được cộng vào, nên phần đặt thêm ít đi đúng chừng đó.
    const adds = settings("<w:compat><w:doNotUseHTMLParagraphAutoSpacing/></w:compat>");
    const sum = fix(docx(add(wp(""), wp(""), wp(LONG)), { parts: adds }));
    expect(part(sum.bytes, "word/document.xml")).toContain('<w:spacing w:before="877"/>');
    // Đoạn dưới tự có khoảng cách trước 200: bình thường lấy số lớn hơn (160+160+200), kiểu cộng dồn thì cộng cả hai (160+160+360, bớt 160 của đoạn trên).
    const last = [wp(""), wp(""), wp(LONG, { ppr: '<w:spacing w:before="200"/>' })];
    for (const parts of [{}, adds]) expect(part(fix(docx(add(...last), { parts })).bytes, "word/document.xml")).toContain('<w:spacing w:before="1077"/>');
  });

  // Word và python-docx ghi đoạn không có gì là một thẻ tự đóng, khác với wp("").
  it("đoạn trống viết gọn <w:p/>, lượt chữ trống viết gọn <w:r/>", () => {
    const table = wtable([wrow(HEADER_ROW, { header: true, bold: true }), wrow(["Nồi cơm điện", "2", "24.800.000"])]);
    const out = cured(docx(add(table, "<w:p/>", "<w:p/>", "<w:p/>", table)), /^spacing \[after table 2\] 2 empty paragraphs removed/);
    expect(part(out, "word/document.xml")).toMatch(/<\/w:tbl><w:p><w:pPr><w:spacing w:after="\d+"\/><\/w:pPr><\/w:p><w:tbl>/);
    const r = fix(docx(add(wp("Bảo hành", { run: "<w:b/>" }).replace("</w:p>", "<w:r/></w:p>"), wp(LONG))), { headings: { "paragraph 6": 3 } });
    expect(did(r)).toEqual([expect.stringMatching(/^heading \[paragraph 6\]/)]);
  });

  it("dòng trống có dấu cách, tô trắng hay gạch chân kiểu \"none\" vẫn là dòng trống; tô vàng thì không", () => {
    const at = (run: string): Buffer => docx(add("<w:p/>", "<w:p/>", `<w:p><w:r><w:rPr>${run}</w:rPr><w:t xml:space="preserve"> </w:t></w:r></w:p>`, wp(LONG)));
    for (const run of ['<w:u w:val="none"/>', '<w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/>', '<w:shd w:val="clear" w:color="auto" w:fill="auto"/>']) cured(at(run), /^spacing .* 3 empty paragraphs removed/);
    expect(did(fix(at('<w:shd w:val="clear" w:color="auto" w:fill="FFFF00"/>')))).toEqual([expect.stringMatching(/^spacing .* 2 empty paragraphs removed/)]);
  });

  it("hai đoạn cùng có khung hay nền: bỏ dòng trống ở giữa thì chúng nhập làm một; cạnh hình cho chữ chạy vòng thì khoảng cách bị nuốt", () => {
    const frame = (ppr: string): string => wp(LONG, { ppr });
    const [line, shade] = ['<w:pBdr><w:top w:val="single" w:sz="4" w:space="1" w:color="auto"/></w:pBdr>', '<w:shd w:val="clear" w:color="auto" w:fill="FFF2CC"/>'];
    for (const x of [line, shade]) {
      untouched(docx(add(frame(x), wp(""), wp(""), frame(x))));
      expect(did(fix(docx(add(frame(x), wp(""), wp(""), wp(LONG)))))).toHaveLength(1);
    }
    const float = (wrap: string): string => picture("Nồi cơm điện").replaceAll("wp:inline", "wp:anchor").replace("<wp:docPr", `<wp:${wrap}/><wp:docPr`);
    untouched(docx(add(float("wrapTopAndBottom"), wp(""), wp(""), wp(LONG))));
    expect(did(fix(docx(add(float("wrapNone"), wp(""), wp(""), wp(LONG)))))).toHaveLength(1);
  });

  it("đoạn trên bảng lấy khoảng cách tự động của trang web: tắt lối đó, không thì số vừa ghi bị bỏ qua", () => {
    const table = wtable([wrow(HEADER_ROW, { header: true, bold: true }), wrow(["Nồi cơm điện", "2", "24.800.000"])]);
    const xml = part(fix(docx(add(wp(LONG, { ppr: '<w:spacing w:after="100" w:afterAutospacing="1"/>' }), wp(""), wp(""), table))).bytes, "word/document.xml");
    // 280 (tự động) + hai dòng 278 + hai khoảng 160.
    expect(/<w:spacing [^>]*afterAutospacing[^>]*>/.exec(xml)![0]).toMatch(/w:after="1157" w:afterAutospacing="0"/);
  });

  it("một dòng trống lẻ, hay hai dòng trống ở hai chỗ, thì để yên", () => untouched(docx(add(wp(""), wp(LONG), wp(""), wp(LONG)))));

  it("đoạn trống trước bảng: bảng không có khoảng cách trước, nên dồn vào đoạn trên nó", () => {
    const table = wtable([wrow(HEADER_ROW, { header: true, bold: true }), wrow(["Nồi cơm điện", "2", "24.800.000"])]);
    const out = cured(docx(add(wp(""), wp(""), table)), /^spacing /);
    expect(part(out, "word/document.xml")).toMatch(/<w:spacing w:after="1037"\/><\/w:pPr><w:r><w:t xml:space="preserve">Nồi cơm điện giữ(?:(?!<w:p>).)*<\/w:p><w:tbl>/);
  });

  it("đoạn trống mang ngắt trang, đường kẻ hay nằm trong khung nội dung thì không phải chỗ cách dòng", () => {
    const page = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    const rule = wp("", { ppr: '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="auto"/></w:pBdr>' });
    untouched(docx(add(page, page, rule, rule, `<w:sdt><w:sdtContent>${wp("")}${wp("")}</w:sdtContent></w:sdt>`, wp(LONG))));
  });

  it("một đoạn nằm giữa hai chỗ trống: nhận khoảng trước lẫn khoảng sau trong cùng một hộp thuộc tính", () => {
    const table = wtable([wrow(HEADER_ROW, { header: true, bold: true }), wrow(["Nồi cơm điện", "2", "24.800.000"])]);
    const two = (mid: string, styles?: string): string => part(cured(docx(add(wp(""), wp(""), mid, wp(""), wp(""), table), styles ? { styles } : {}), /^spacing .* 4 empty paragraphs removed in 2 places/), "word/document.xml");
    expect(two(wp(LONG))).toContain('<w:pPr><w:spacing w:before="1037" w:after="1037"/></w:pPr>');
    // Đoạn đã có thẻ khoảng cách riêng, và là mục danh sách phải tắt lối khít nhau: ba lần đặt cùng một thẻ, chỉ một thẻ được ghi.
    const styles = WORD_STYLES.replace("</w:styles>", '<w:style w:type="paragraph" w:styleId="Muc"><w:name w:val="Muc"/><w:basedOn w:val="Normal"/><w:pPr><w:contextualSpacing/></w:pPr></w:style></w:styles>');
    const item = (t: string): string => wp(t, { style: "Muc", ppr: t ? '<w:spacing w:line="276" w:lineRule="auto"/>' : "" });
    const list = part(fix(docx(add(item("Một"), item(""), item(""), item("Hai"), item(""), item(""), table), { styles })).bytes, "word/document.xml");
    expect([...list.matchAll(/<w:spacing [^>]*>/g)].map((m) => m[0]).filter((x) => x.includes("w:before"))).toEqual(['<w:spacing w:before="557" w:after="717" w:line="276" w:lineRule="auto"/>']);
  });

  it("đoạn không chữ mà người đọc vẫn thấy: dòng chấm để điền, chỗ trống gạch chân, vạch màu, tài liệu con", () => {
    const run = (inner: string, look = ""): string => `<w:p><w:r>${look && `<w:rPr>${look}</w:rPr>`}${inner}</w:r></w:p>`;
    const dots = wp("", { ppr: '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9000"/></w:tabs>' }).replace("</w:p>", "<w:r><w:tab/></w:r></w:p>");
    const blank = '<w:t xml:space="preserve">          </w:t>';
    const styles = WORD_STYLES.replace("</w:styles>", '<w:style w:type="paragraph" w:styleId="Vach"><w:name w:val="Vach"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="1F5FA8"/></w:pPr></w:style><w:style w:type="character" w:styleId="Dien"><w:name w:val="Dien"/><w:rPr><w:u w:val="single"/></w:rPr></w:style></w:styles>');
    for (const seen of [dots, run(blank, '<w:u w:val="single"/>'), run(blank, '<w:rStyle w:val="Dien"/>'), run(blank, '<w:highlight w:val="yellow"/>'), wp("", { ppr: '<w:shd w:val="clear" w:color="auto" w:fill="1F5FA8"/>' }), wp("", { style: "Vach" }), '<w:subDoc r:id="rId9"/>'.replace(/^/, "<w:p>") + "</w:p>", wp("", { ppr: '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>' }), wp("", { ppr: '<w:pPrChange w:id="1" w:author="A"><w:pPr/></w:pPrChange>' })]) {
      untouched(docx(add(seen, seen, wp(LONG)), { styles }));
    }
    // Ngay cạnh đó: dấu cách trơn, nền trắng, gạch chân chỉ nằm ở dấu xuống dòng thì vẫn là dòng trống.
    for (const plain of [run(blank), run("", '<w:u w:val="single"/>'), wp("", { ppr: '<w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/><w:rPr><w:u w:val="single"/></w:rPr>' }), '<w:p><w:bookmarkStart w:id="0" w:name="_GoBack"/><w:bookmarkEnd w:id="0"/><w:proofErr w:type="spellStart"/></w:p>']) {
      cured(docx(add(plain, plain, wp(LONG)), { styles }), /^spacing .* 2 empty paragraphs removed/);
    }
  });

  it("chiều cao không có chỗ để dời tới thì để yên: bảng ở đầu trang, đoạn dưới luôn sang trang mới", () => {
    const table = wtable([wrow(HEADER_ROW, { header: true, bold: true }), wrow(["Nồi cơm điện", "2", "24.800.000"])]);
    untouched(docx([wp(""), wp(""), wp(""), table, ...WORD_BODY]));
    untouched(docx(add(wp(""), wp(""), wp(LONG, { ppr: "<w:pageBreakBefore/>" }))));
  });

  it("cả chục dòng trống liền nhau là để đẩy sang trang: chỉ báo, không đổi thành khoảng cách", () => {
    const long = docx(add(...Array.from({ length: 9 }, () => wp("")), wp(LONG)));
    untouched(long);
    expect(of(long).map(line)).toEqual(["soft spacing [after paragraph 5] (agent) 9 empty paragraphs in a row: if they are there to start a new page, use a page break (Ctrl+Enter), which stays right when the text above grows"]);
    cured(docx(add(...Array.from({ length: 8 }, () => wp("")), wp(LONG))), /^spacing .* 8 empty paragraphs removed/);
  });

  it("hai mục danh sách cùng kiểu vốn khít nhau: bỏ dòng trống giữa chúng mà khoảng cách vẫn còn", () => {
    const styles = WORD_STYLES.replace("</w:styles>", '<w:style w:type="paragraph" w:styleId="Muc"><w:name w:val="Muc"/><w:basedOn w:val="Normal"/><w:pPr><w:contextualSpacing/></w:pPr></w:style></w:styles>');
    const item = (t: string): string => wp(t, { style: "Muc" });
    const out = fix(docx(add(item("Một"), item(""), item(""), item("Hai"), item("Ba")), { styles })).bytes;
    // Trong dãy cùng kiểu này Word không cộng khoảng cách nào: còn lại đúng hai dòng trống.
    expect(part(out, "word/document.xml")).toContain('<w:pStyle w:val="Muc"/><w:spacing w:before="557" w:after="0"/><w:contextualSpacing w:val="0"/></w:pPr><w:r><w:t xml:space="preserve">Hai');
  });

  it("hàng tiêu đề của bảng: thêm khai báo, hay bật lại khai báo đang tắt", () => {
    const rows = (pr: string): string => wtable([wrow(HEADER_ROW, { bold: true }).replace("<w:tr>", `<w:tr>${pr}`), wrow(["Nồi cơm điện", "2", "24.800.000"]), wrow(["Lòng nồi", "8", "6.400.000"])]);
    const at = (pr: string): string => part(cured(docx(swap(4, rows(pr))), /^table-header \[table 1\]/), "word/document.xml");
    expect(at("")).toContain("<w:tr><w:trPr><w:tblHeader/></w:trPr><w:tc>");
    expect(at('<w:trPr><w:cantSplit/><w:jc w:val="center"/></w:trPr>')).toContain('<w:trPr><w:cantSplit/><w:tblHeader/><w:jc w:val="center"/></w:trPr>');
    expect(at('<w:trPr><w:tblHeader w:val="0"/></w:trPr>')).toContain('<w:trPr><w:tblHeader w:val="1"/></w:trPr>');
    expect(at('<w:tblPrEx><w:tblW w:w="9000" w:type="dxa"/></w:tblPrEx>')).toContain("</w:tblPrEx><w:trPr><w:tblHeader/></w:trPr><w:tc>");
  });

  it("tiêu đề hai tầng: đánh dấu cả hai hàng, kể cả khi hàng đầu đã đánh dấu sẵn", () => {
    const cell = (t: string, pr = ""): string => `<w:tc><w:tcPr>${pr}</w:tcPr>${wp(t, { run: "<w:b/>" })}</w:tc>`;
    const two = (mark = "", second = ""): string => wtable([`<w:tr>${mark}${cell("Khách hàng", '<w:vMerge w:val="restart"/>')}${cell("Tháng 11", '<w:gridSpan w:val="2"/>')}</w:tr>`, `<w:tr>${second}${cell("", "<w:vMerge/>")}${cell("Số đơn")}${cell("Doanh thu")}</w:tr>`, wrow(["Cửa hàng A", "12", "24.800.000"]), wrow(["Cửa hàng B", "8", "6.400.000"])]);
    const on = "<w:trPr><w:tblHeader/></w:trPr>";
    for (const mark of ["", on]) {
      const r = fix(docx(swap(4, two(mark))));
      expect(did(r)).toEqual(["table-header [table 1] first 2 rows marked as header rows, so they repeat on every page"]);
      expect(new OfficeFile(r.bytes).xml("word/document.xml")!.all("w:tr").map((x) => !!x.at("w:trPr", "w:tblHeader"))).toEqual([true, true, false, false]);
      expect(did(fix(r.bytes))).toEqual([]);
    }
    expect(did(fix(docx(swap(4, two(on, on)))))).toEqual([]);
  });

  it("hai bảng trong hai khung chữ neo ở cùng một đoạn: mỗi bảng một tên, trả lời bảng nào thì sửa bảng đó", () => {
    const t = (a: string): string => `<w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml"><v:textbox><w:txbxContent>${wtable([wrow([a, "Ba", "Bốn"]), wrow(["Năm", "Sáu", "Bảy"]), wrow(["Tám", "Chín", "Mười"])])}${wp("")}</w:txbxContent></v:textbox></v:shape></w:pict></w:r>`;
    const b = docx(add(`<w:p><w:r><w:t>Hai bảng nhỏ</w:t></w:r>${t("Một")}${t("Hai")}</w:p>`));
    expect(of(b).filter((f) => f.check === "table-header").map((f) => f.where)).toEqual(["paragraph 6", "paragraph 6 (2)"]);
    const r = fix(b, { tables: { "paragraph 6 (2)": true } });
    expect(new OfficeFile(r.bytes).xml("word/document.xml")!.all("w:tblHeader").map((x) => paraText(x.up("w:tr")!.all("w:p")[0]!))).toEqual(["Tên hàng", "Hai"]);
  });

  it("hàng đầu không khác hàng dữ liệu: chỉ sửa khi người xem nói đó là hàng tiêu đề", () => {
    const plain = docx(swap(4, wtable([wrow(HEADER_ROW), wrow(["Nồi cơm điện", "2", "24.800.000"]), wrow(["Lòng nồi", "8", "6.400.000"])])));
    expect(did(fix(plain))).toEqual([]);
    cured(plain, /^table-header \[table 1\]/, { tables: { "table 1": true } });
    expect(() => fix(plain, { tables: { "table 9": true } })).toThrow('no table called "table 9" in this file. Here: "table 1"');
  });

  it("chữ Việt khai tiếng Anh: đổi mặc định của tệp, và những lượt chữ khai riêng", () => {
    const styles = WORD_STYLES.replace("vi-VN", "en-US");
    const out = cured(docx(WORD_BODY, { styles }), /^language \[document\] default language set to Vietnamese$/);
    expect(part(out, "word/styles.xml")).toContain('<w:lang w:val="vi-VN"/>');
    const english = "The unit is shipped with a rack kit and two power cords for your cabinet.";
    const run = fix(docx(add(wp("Giao hàng trong bảy ngày", { run: '<w:lang w:val="en-US"/>' }), wp(english, { run: '<w:lang w:val="en-US"/>' })), { styles }));
    expect(did(run)).toEqual(["language [document] default language set to Vietnamese, 1 piece of text marked with the right language"]);
    expect(part(run.bytes, "word/document.xml")).toMatch(/<w:lang w:val="vi-VN"\/><\/w:rPr><w:t xml:space="preserve">Giao hàng[^]*<w:lang w:val="en-US"\/><\/w:rPr><w:t xml:space="preserve">The unit/);
  });

  it("tiêu đề tài liệu: lấy từ đoạn mang kiểu Title, hay từ câu trả lời", () => {
    const out = cured(docx(WORD_BODY, { title: "" }), /^doc-title \[properties\] title set to "Báo giá nồi cơm điện"/);
    expect(new OfficeFile(out).title).toBe("Báo giá nồi cơm điện");
    const told = fix(docx(), { title: "Báo giá R&D <2026>" }).bytes;
    expect(new OfficeFile(told).title).toBe("Báo giá R&D <2026>");
    expect(part(told, "docProps/core.xml")).toContain("<dc:title>Báo giá R&amp;D &lt;2026&gt;</dc:title>");
  });

  /** Bỏ hẳn phần siêu dữ liệu, như tệp do nhiều công cụ xuất ra. `keep` giữ lại dòng khai trỏ tới phần không còn. */
  const noCore = (b: Buffer, keep = false): Buffer => {
    const f = new OfficeFile(b);
    const parts = Object.fromEntries(f.names.filter((n) => n !== "docProps/core.xml").map((n) => [n, f.bytes(n)!.toString("latin1")]));
    if (!keep) {
      parts["_rels/.rels"] = parts["_rels/.rels"]!.replace(/<Relationship [^>]*core-properties[^>]*>/, "");
      parts["[Content_Types].xml"] = parts["[Content_Types].xml"]!.replace(/<Override PartName="\/docProps[^>]*>/, "");
    }
    return pack(Object.fromEntries(Object.entries(parts).map(([n, s]) => [n, Buffer.from(s, "latin1")])));
  };

  it("tiêu đề cấp 1 chỉ thành tên tệp khi nó là dòng đầu tiên, là cấp 1 duy nhất, và nói được chuyện riêng của tệp", () => {
    const h = (t: string, n = 1): string => wp(t, { style: `Heading${n}` });
    const named = (...b: string[]): string[] => did(fix(docx([...b, wp(LONG)], { title: "" })));
    expect(named(h("Quy trình đổi trả hàng"), wp(LONG), h("Phạm vi", 2))).toEqual(['doc-title [properties] title set to "Quy trình đổi trả hàng"']);
    for (const t of ["MỤC LỤC", "Lời cảm ơn", "Tóm tắt"]) expect([t, named(h(t), wp(LONG))]).toEqual([t, []]);
    expect(named(h("Điều 1. Đối tượng"), wp(LONG))).toEqual([]);
    expect(named(h("Đối tượng"), wp(LONG), h("Phạm vi"))).toEqual([]);
    expect(named(wp("BÁO CÁO KẾT QUẢ KINH DOANH", { run: "<w:b/>" }), h("Doanh thu"), wp(LONG))).toEqual([]);
  });

  it("ảnh kiểu cũ (VML) không đánh dấu trang trí được: nói ra, đừng ghi chữ thay thế rỗng", () => {
    const b = docx(add('<w:p><w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml" id="_x1"><v:imagedata r:id="rId9"/></v:shape></w:pict></w:r></w:p>'));
    const where = of(b).find((f) => f.check === "alt")!.where;
    const r = fix(b, { alt: { [where]: null } });
    expect([did(r), r.notes]).toEqual([[], [expect.stringMatching(/old-style \(VML\) picture, which cannot be marked as decoration/)]]);
    expect(did(fix(b, { alt: { [where]: "Nồi cơm điện màu đen" } }))).toEqual([expect.stringMatching(/^alt .*alt text set to/)]);
  });

  it("tệp không có phần siêu dữ liệu: thêm đúng phần đó để ghi tiêu đề, khai đủ hai sổ của gói", () => {
    const bad = noCore(docx());
    expect(of(bad).map(line)).toEqual([expect.stringMatching(/^soft doc-title \[properties\] \(fix-doc\) the document has no title/)]);
    const f = new OfficeFile(cured(bad, /^doc-title \[properties\] title set to "Báo giá nồi cơm điện"/));
    expect(f.names).toEqual([...new OfficeFile(bad).names, "docProps/core.xml"]);
    expect(f.contentType("docProps/core.xml")).toBe("application/vnd.openxmlformats-package.core-properties+xml");
    expect(f.rels("").map((r) => [r.id, r.type, r.target])).toEqual([["rId1", "officeDocument", "word/document.xml"], ["rId2", "core-properties", "docProps/core.xml"]]);
    expect(f.title).toBe("Báo giá nồi cơm điện");
    expect(new OfficeFile(cured(tweak(bad, "_rels/.rels", 'Id="rId1"', 'Id="rId2"'), /^doc-title /)).rels("").map((r) => r.id)).toEqual(["rId2", "rId3"]);
    // Đã khai mà phần thì mất: đặt lại đúng chỗ đó, không khai lần thứ hai.
    const lost = new OfficeFile(cured(noCore(docx(), true), /^doc-title /));
    expect(lost.rels("").filter((r) => r.type === "core-properties")).toHaveLength(1);
    expect(part(lost.save(), "[Content_Types].xml").match(/core-properties\+xml/g)).toHaveLength(1);
    // Thẻ tiêu đề rỗng, hay cả phần rỗng.
    for (const [from, to] of [[/<dc:title>.*<\/dc:title>/, "<dc:title/>"], [/>\s*<dc:title>.*<\/cp:coreProperties>/, "/>"]] as const) expect(new OfficeFile(cured(tweak(docx(), "docProps/core.xml", from, to), /^doc-title /)).title).toBe("Báo giá nồi cơm điện");
  });

  it("chữ thay thế: ghi câu trả lời, đánh dấu hình trang trí, tên sai thì dừng", () => {
    const bad = docx(swap(5, picture(undefined)));
    expect(did(fix(bad))).toEqual([]);
    // Đoạn chỉ có ảnh thì không có chữ để đếm: gọi theo thứ đứng trước nó.
    const where = "after table 1 · picture Ảnh 1";
    expect(of(bad)[0]!.where).toBe(where);
    const out = cured(bad, /^alt \[after table 1 · picture Ảnh 1\] alt text set to "Tủ điện, cửa mở/, { alt: { [where]: 'Tủ điện, cửa mở, nhãn "A&B"' } });
    expect(part(out, "word/document.xml")).toContain('descr="Tủ điện, cửa mở, nhãn &quot;A&amp;B&quot;"');
    const deco = cured(bad, /^alt \[.*\] marked as decoration/, { alt: { [where]: null } });
    expect(part(deco, "word/document.xml")).toContain('uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"');
    expect(() => fix(bad, { alt: { "paragraph 1 · picture Ảnh 1": "Tủ điện" } })).toThrow(/no picture called/);
  });

  it("chữ thay thế có nháy đơn, xuống dòng, tab: ghi đúng dù tệp viết thuộc tính bằng nháy đơn", () => {
    const text = "Nhãn 'Hàng mới' dán ở nắp\ncạnh nút\tbật \"nấu\" & giữ ấm";
    for (const pic of [picture("Ảnh 1"), picture("Ảnh 1").replace('descr="Ảnh 1"', "descr='Ảnh 1'")]) {
      const out = fix(docx(swap(5, pic)), { alt: { "after table 1 · picture Ảnh 1": text } }).bytes;
      expect(new OfficeFile(out).xml("word/document.xml")!.all("wp:docPr")[0]!.attr("descr")).toBe(text);
      expect(part(out, "word/document.xml")).toContain("nắp&#10;cạnh nút&#9;bật");
    }
  });

  it("phần viết bằng bảng mã khác UTF-8: đọc đúng chữ, nhưng không vá", () => {
    const old = docx(add(wp("Quán cà phê, à la carte"), wp(""), wp(""), wp("x")).map((x) => x.replace(/[\u{100}-\u{ffff}]/gu, "?")));
    const xml = part(old, "word/document.xml").replace('encoding="UTF-8"', 'encoding="windows-1252"');
    const f = new OfficeFile(old);
    const legacy = pack(Object.fromEntries(f.names.map((n) => [n, n === "word/document.xml" ? Buffer.from(xml, "latin1") : f.bytes(n)!])));
    expect(new OfficeFile(legacy).xml("word/document.xml")!.all("w:p").map(paraText)).toContain("Quán cà phê, à la carte");
    expect(() => fix(legacy)).toThrow("word/document.xml is not stored as UTF-8");
    // Phần cần vá viết bằng UTF-8 thì phần kia viết bằng gì cũng được chép nguyên.
    expect(did(fix(legacy, { title: "Bảng giá" }, "spacing"))).toEqual(['doc-title [properties] title set to "Bảng giá"']);
  });

  it("hai hình cùng tên: mỗi tên gọi chỉ đúng một hình", () => {
    const two = docx(swap(5, wtable([wrow(HEADER_ROW, { header: true, bold: true }), `<w:tr>${["", "", ""].map(() => `<w:tc>${picture(undefined)}</w:tc>`).join("")}</w:tr>`, wrow(["Một", "Hai", "Ba"])])));
    const names = of(two).map((f) => f.where);
    expect(names).toEqual(["table 2 · picture Ảnh 1", "table 2 · picture Ảnh 1 (2)", "table 2 · picture Ảnh 1 (3)"]);
    const xml = part(fix(two, { alt: { [names[1]!]: "Ảnh ở giữa hàng" } }).bytes, "word/document.xml");
    expect([...xml.matchAll(/<wp:docPr [^>]*>/g)].map((m) => m[0].includes("Ảnh ở giữa hàng"))).toEqual([false, true, false]);
  });

  it("hình mang sẵn tên \"Ảnh 1 (2)\" vẫn giữ tên đó: câu trả lời tới đúng hình", () => {
    const real = picture(undefined).replace('name="Ảnh 1"', 'name="Ảnh 1 (2)"');
    const b = docx(swap(5, picture(undefined) + picture(undefined) + real));
    const names = of(b).map((f) => f.where);
    expect(names.map((n) => n.split(" · ")[1])).toEqual(["picture Ảnh 1", "picture Ảnh 1 (3)", "picture Ảnh 1 (2)"]);
    const xml = part(fix(b, { alt: { [names[2]!]: "Nồi cơm điện đặt trên bàn" } }).bytes, "word/document.xml");
    expect(/name="Ảnh 1 \(2\)"[^>]*>/.exec(xml)![0] + /<wp:docPr [^>]*name="Ảnh 1 \(2\)"/.exec(xml)![0]).toContain("Nồi cơm điện đặt trên bàn");
  });
});

describe("Word: đoạn thành tiêu đề", () => {
  /** Kiểu tiêu đề của Word mặc định: chữ to, có màu, có khoảng cách riêng. Tệp chưa có tiêu đề nào. */
  const loud = WORD_STYLES.replace('<w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/></w:rPr>', '<w:pPr><w:keepNext/><w:spacing w:before="360" w:after="80"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:rFonts w:asciiTheme="majorHAnsi" w:hAnsiTheme="majorHAnsi"/><w:i/><w:color w:val="0F4761"/><w:sz w:val="40"/><w:u w:val="single"/></w:rPr>');
  const plain = [wp("Báo giá", { style: "Title" }), wp(LONG), wp("Giới thiệu", { run: '<w:b/><w:color w:val="1F3A5F"/>' }), wp(LONG), wp("Điều kiện", { run: "<w:b/>", ppr: '<w:spacing w:before="200"/>' }), wp(LONG)];
  /** Những gì người đọc thấy ở một đoạn: phông, cỡ, đậm, và khoảng cách. */
  const look = (b: Buffer, text: string): unknown[] => {
    const f = new OfficeFile(b);
    const st = new WordStyles(f);
    const p = blocksOf(f.xml("word/document.xml")!.at("w:body")!).find((x) => paraText(x) === text)!;
    const r = runsOf(p)[0]!;
    const near = (tag: string): string | undefined => r.at("w:rPr", tag)?.attr("w:val") ?? st.given(p.at("w:pPr", "w:pStyle")?.attr("w:val"), "w:rPr", tag)[0]?.attr("w:val");
    return [st.font(p, r), st.size(p, r), st.bold(p, r), near("w:color") ?? "auto", near("w:i") ?? "0", near("w:u") ?? "none", ...["before", "after", "line"].map((k) => st.para(p, "w:spacing", `w:${k}`) ?? "0"), st.align(p)];
  };

  it("tệp mẫu của bài này phải thấy rõ sự khác nhau khi không giữ dáng", () => {
    const naive = docx(plain.map((x) => x.replace('<w:p><w:r><w:rPr><w:b/><w:color', '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:rPr><w:b/><w:color')), { styles: loud });
    expect(look(naive, "Giới thiệu")).not.toEqual(look(docx(plain, { styles: loud }), "Giới thiệu"));
  });

  it("chưa có tiêu đề nào ở cấp đó: thành tiêu đề mà dáng y như cũ", () => {
    const old = docx(plain, { styles: loud });
    const r = fix(old, { headings: { "paragraph 3": 1, "paragraph 5": 1 } });
    expect(did(r)).toEqual(['heading [paragraph 3] "Giới thiệu" is now a level 1 heading, with the look it had', 'heading [paragraph 5] "Điều kiện" is now a level 1 heading, with the look it had']);
    for (const t of ["Giới thiệu", "Điều kiện"]) expect(look(r.bytes, t), t).toEqual(look(old, t));
    const xml = part(r.bytes, "word/document.xml");
    expect(xml.match(/<w:pStyle w:val="Heading1"\/>/g)).toHaveLength(2);
    // Con của w:pPr và w:rPr phải đứng đúng thứ tự của lược đồ, không thì Word báo tệp hỏng.
    const root = new OfficeFile(r.bytes).xml("word/document.xml")!;
    const heads = root.all("w:p").filter((p) => p.at("w:pPr", "w:pStyle")?.attr("w:val") === "Heading1");
    expect(heads.map((p) => p.at("w:pPr")!.kids.map((k) => k.name.slice(2)))).toEqual(Array(2).fill(["pStyle", "spacing", "jc", "rPr"]));
    expect(heads[0]!.at("w:pPr", "w:rPr")!.kids.map((k) => k.name.slice(2))).toEqual(["rFonts", "i", "color", "sz", "u"]);
    // Dấu xuống dòng cũng giữ cỡ cũ, không thì dòng cuối của đoạn cao lên theo cỡ chữ của kiểu tiêu đề.
    expect(xml).toMatch(/<w:pStyle w:val="Heading1"\/>(?:(?!<\/w:pPr>).)*<w:rPr>(?:(?!<\/w:rPr>).)*<w:sz w:val="22"\/>/);
    expect(did(fix(r.bytes))).toEqual([]);
  });

  it("đã có tiêu đề thật ở cấp đó: đoạn mới theo dáng của chúng, kể cả kiểu riêng của mẫu", () => {
    const r = fix(docx(add(wp("Bảo hành", { run: '<w:b/><w:color w:val="FF0000"/><w:sz w:val="30"/>' }), wp(LONG))), { headings: { "paragraph 6": 2 } });
    expect(did(r)).toEqual(['heading [paragraph 6] "Bảo hành" is now a level 2 heading, styled like the others at that level']);
    expect(look(r.bytes, "Bảo hành")).toEqual(look(r.bytes, "Bảng giá"));
    const styles = WORD_STYLES.replace("</w:styles>", '<w:style w:type="paragraph" w:styleId="MucLon"><w:name w:val="Mục lớn"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:sz w:val="30"/></w:rPr></w:style></w:styles>');
    const own = fix(docx([wp("Phần một", { style: "MucLon" }), wp(LONG), wp("Phần hai", { run: "<w:b/>" }), wp(LONG)], { styles }), { headings: { "paragraph 3": 1 } }).bytes;
    expect(part(own, "word/document.xml").match(/<w:pStyle w:val="MucLon"\/>/g)).toHaveLength(2);
  });

  it("đoạn đã là tiêu đề cấp đó thì để yên và nói ra; cấp ghi thẳng ở đoạn không được thắng kiểu mới", () => {
    const b = docx(add(wp("Bảo hành", { style: "Heading2", run: '<w:color w:val="FF0000"/>' }), wp("Đổi trả", { run: "<w:b/>", ppr: '<w:outlineLvl w:val="9"/>' }), wp(LONG)));
    const r = fix(b, { headings: { "paragraph 6": 2, "paragraph 7": 2 } });
    expect(did(r)).toEqual([expect.stringMatching(/^heading \[paragraph 7\] "Đổi trả" is now a level 2 heading/)]);
    expect(r.notes).toEqual(['paragraph 6 "Bảo hành" is a level 2 heading already, so it was left as it is']);
    expect(part(r.bytes, "word/document.xml")).toContain('<w:color w:val="FF0000"/>');
    const f = new OfficeFile(r.bytes);
    expect(blocksOf(f.xml("word/document.xml")!.at("w:body")!).filter((p) => new WordStyles(f).level(p) === 2).map(paraText)).toEqual(["Bảng giá", "Bảo hành", "Đổi trả"]);
  });

  it("chữ gõ bằng phông mã cũ, phông ký hiệu: giữ phông đó, vì không có nó thì chữ thành ký tự rác", () => {
    const head = (font: string): string => part(fix(docx(add(wp("B¶ng gi¸", { run: `<w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:b/>` }), wp(LONG))), { headings: { "paragraph 6": 2 } }).bytes, "word/document.xml");
    for (const font of [".VnTime", "VNI-Times", "Wingdings"]) expect(head(font)).toContain(`w:ascii="${font}"`);
    expect(head("Tahoma")).not.toContain("Tahoma");
  });

  it("kiểu thường thụt dòng đầu, kiểu tiêu đề treo dòng đầu: chỉ ghi một trong hai, vì ghi cả hai thì Word theo hanging", () => {
    const styles = loud.replace('<w:name w:val="Normal"/>', '<w:name w:val="Normal"/><w:pPr><w:ind w:firstLine="567"/></w:pPr>').replace('<w:jc w:val="center"/>', '<w:ind w:left="432" w:hanging="432"/><w:jc w:val="center"/>');
    const ind = (b: Buffer): string => /<w:pStyle w:val="Heading1"\/>(?:(?!<\/w:pPr>).)*?(<w:ind [^>]*>)/.exec(part(b, "word/document.xml"))![1]!;
    expect(ind(fix(docx(plain, { styles }), { headings: { "paragraph 3": 1 } }).bytes)).toBe('<w:ind w:left="0" w:firstLine="567"/>');
  });

  it("tệp không có kiểu tiêu đề: tạo kiểu theo tên chuẩn của Word", () => {
    const styles = WORD_STYLES.replace(/<w:style w:type="paragraph" w:styleId="Heading\d">.*?<\/w:style>/g, "");
    const r = fix(docx(plain, { styles }), { headings: { "paragraph 3": 1, "paragraph 5": 1 } });
    // Kiểu vừa tạo dựa vào kiểu thường, nên dáng đã giống sẵn: không ghi thừa định dạng nào vào đoạn.
    const big = styles.replace('<w:name w:val="Normal"/>', '<w:name w:val="Normal"/><w:rPr><w:sz w:val="26"/></w:rPr>');
    expect(part(fix(docx(plain, { styles: big }), { headings: { "paragraph 3": 1 } }).bytes, "word/document.xml")).toContain('<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:rPr><w:b/>');
    expect(part(r.bytes, "word/styles.xml").match(/<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"\/><w:basedOn w:val="Normal"\/>/g)).toHaveLength(1);
    const f = new OfficeFile(r.bytes);
    const st = new WordStyles(f);
    expect(blocksOf(f.xml("word/document.xml")!.at("w:body")!).map((p) => st.level(p) ?? 0)).toEqual([0, 0, 1, 0, 1, 0]);
  });

  it("kiểu tiêu đề tự đánh số: số gõ tay còn nguyên, không hiện hai số", () => {
    const styles = WORD_STYLES.replace('<w:outlineLvl w:val="0"/>', '<w:numPr><w:numId w:val="3"/></w:numPr><w:outlineLvl w:val="0"/>');
    const none = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="0"/></w:numPr>';
    const typed = (body: string[]): string => part(fix(docx(body, { styles }), { headings: { "paragraph 3": 1 } }).bytes, "word/document.xml");
    expect(typed([wp("Phần đầu", { style: "Title" }), wp(LONG), wp("1. Giới thiệu", { run: "<w:b/>" }), wp(LONG)])).toContain(none);
    expect(typed([wp("Mở đầu", { style: "Heading1" }), wp(LONG), wp("2. Giới thiệu", { run: "<w:b/>" }), wp(LONG)])).toContain(none);
    for (const t of ["2.Bảng giá", "2/ Bảng giá", "Phần B: Giao hàng", "Câu 2. Bảo hành", "II.Giá bán", "B - Giao hàng"]) expect([t, typed([wp("Mở đầu", { style: "Heading1" }), wp(LONG), wp(t, { run: "<w:b/>" }), wp(LONG)]).includes(none)]).toEqual([t, true]);
    for (const t of ["Giới thiệu", "Năm 2026: kế hoạch bán", "A đến Z về nồi cơm"]) expect([t, typed([wp("Mở đầu", { style: "Heading1" }), wp(LONG), wp(t, { run: "<w:b/>" }), wp(LONG)]).includes(none)]).toEqual([t, false]);
  });

  it("kiểu chữ trùng tên với kiểu tiêu đề: đoạn vẫn nhận kiểu đoạn, vì Word bỏ qua kiểu chữ gán cho đoạn", () => {
    const styles = WORD_STYLES.replace("<w:style ", '<w:style w:type="character" w:styleId="ChuDam"><w:name w:val="heading 3"/></w:style><w:style ');
    const f = new OfficeFile(fix(docx(WORD_BODY, { styles }), { headings: { "paragraph 3": 3 } }).bytes);
    const id = blocksOf(f.xml("word/document.xml")!.at("w:body")!).filter((p) => paraText(p)).at(2)!.at("w:pPr", "w:pStyle")!.attr("w:val");
    expect(id).not.toBe("ChuDam");
    expect(f.xml("word/styles.xml")!.all("w:style").find((s) => s.attr("w:styleId") === id)!.attr("w:type")).toBe("paragraph");
  });

  it("chỉ tới đoạn không có: dừng, nói tệp có bao nhiêu đoạn", () => expect(() => fix(docx(), { headings: { "paragraph 40": 1 } })).toThrow('no "paragraph 40" in this file: headings go on body paragraphs, "paragraph 1" to "paragraph 5"'));
});
describe("PowerPoint", () => {
  const one = (shapes: string): string[] => [SLIDES[0]!, shapes];
  const text = pbox("Khung", prun("Bảo hành 24 tháng"), { box: [1, 3, 6, 1] });
  const big = (attrs = 'lang="vi-VN" sz="3200"'): string => pbox("Chữ to", prun("Quy trình", attrs), { box: [1, 0.6, 8, 1] });
  /** Cỡ, phông, độ đậm mà người xem thấy ở khung mang chữ này. */
  const look = (b: Buffer, words: string): unknown[] => {
    const d = new Deck(new OfficeFile(b));
    for (const s of d.slides) for (const sh of s.shapes) for (const p of sh.node.at("p:txBody")?.each("a:p") ?? []) for (const r of runsIn(p)) {
      if (r.at("a:t")?.text === words) return [d.size(s, sh, p, r), d.font(s, sh, p, r), d.bold(s, sh, p, r), sh.box];
    }
    throw new Error(`no "${words}" on any slide`);
  };

  it("tệp sạch đi qua không đổi một byte", () => untouched(pptx()));

  it("khung chữ đang làm tiêu đề thành ô tiêu đề thật, dáng y như cũ", () => {
    // Cỡ chữ lấy từ mặc định của cả bộ: không ghi thẳng vào khung thì ô tiêu đề sẽ lấy 32 pt đậm của trang chủ.
    const old = pptx(one(big('lang="vi-VN"') + pbox("Khung", prun("Bảo hành", 'lang="vi-VN" sz="1800"'), { box: [1, 3, 6, 1] })), { defaultSize: 2400 });
    const out = cured(old, /^slide-title \[slide 2\] text box "Quy trình" is now the slide title, with the look it had/);
    expect(look(out, "Quy trình")).toEqual(look(old, "Quy trình"));
    expect(look(old, "Quy trình")[0]).toBe(24);
    const d = new Deck(new OfficeFile(out));
    expect(shapeText(titleShape(d.slides[1]!)!)).toBe("Quy trình");
    // Ô tiêu đề không ghi gì là lấy nền, viền, bóng và cách tự co của bố cục: phải ghi rõ là không có.
    const xml = part(out, "ppt/slides/slide2.xml");
    expect(xml).toContain('<p:nvPr><p:ph type="title"/></p:nvPr>');
    expect(xml).toMatch(/<\/a:prstGeom><a:noFill\/><a:ln><a:noFill\/><\/a:ln><a:effectLst\/><\/p:spPr>/);
    expect(xml).toMatch(/<a:bodyPr [^>]*anchor="t"[^>]*><a:noAutofit\/><\/a:bodyPr><a:lstStyle><a:lvl1pPr [^>]*algn="l"/);
    expect(xml).toContain('<p:cNvSpPr txBox="0"/>');
  });

  it("trang chủ đặt tiêu đề đậm, phông khác: khung vừa thành tiêu đề không nhiễm, kể cả khi nó không có hộp kiểu chữ", () => {
    // Mặc định của bộ slide chỉ nói cỡ: phông và độ đậm thì không nói gì, nên đang là phông thân và nét thường.
    let old = pptx(one(big('lang="vi-VN"').replace("<a:lstStyle/>", "") + pbox("Khung", prun("Bảo hành", 'lang="vi-VN" sz="1800"'), { box: [1, 3, 6, 1] })));
    old = tweak(old, "ppt/presentation.xml", '<a:latin typeface="+mn-lt"/>', "");
    old = tweak(old, "ppt/theme/theme1.xml", '<a:majorFont><a:latin typeface="Arial"/>', '<a:majorFont><a:latin typeface="Georgia"/>');
    old = tweak(old, "ppt/slideMasters/slideMaster1.xml", /<p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3200">(.*?)<a:latin typeface="\+mn-lt"\/>/, '<p:titleStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="3200" b="1"><a:latin typeface="+mj-lt"/>');
    const out = cured(old, /^slide-title /);
    expect(look(old, "Quy trình").slice(0, 3)).toEqual([20, "Arial", false]);
    expect(look(out, "Quy trình")).toEqual(look(old, "Quy trình"));
    expect(look(out, "Giữ cơm nóng cả buổi").slice(0, 3)).toEqual([32, "Georgia", true]);
  });

  it("khung có kiểu hình, hay slide đã có ô tiêu đề trống: để người xem", () => {
    const styled = big().replace("<p:txBody>", '<p:style><a:lnRef idx="0"><a:schemeClr val="accent1"/></a:lnRef></p:style><p:txBody>');
    for (const s of [styled + text, pbox("Tiêu đề", "<a:p/>", { ph: 'type="title"' }) + big() + text]) expect(did(fix(pptx(one(s))))).toEqual([]);
  });

  it("ảnh kéo giãn về đúng tỉ lệ, giữ tâm; ảnh có thứ đặt lên trên thì để yên", () => {
    const wide = TITLE("Ảnh") + ppic("Ảnh", [1, 2, 6, 3], "Tủ điện");
    const out = cured(pptx(one(wide)), /^geometry \[slide 2 · Ảnh\] back to its own proportions inside its old frame \(50% narrower\)/);
    expect(part(out, "ppt/slides/slide2.xml")).toContain('<a:off x="2286000" y="1828800"/><a:ext cx="2743200" cy="2743200"/>');
    const tall = fix(pptx(one(TITLE("Ảnh") + ppic("Ảnh", [1, 2, 3, 4], "Tủ điện")))).bytes;
    expect(part(tall, "ppt/slides/slide2.xml")).toContain('<a:off x="914400" y="2286000"/><a:ext cx="2743200" cy="2743200"/>');
    const note = pbox("Chú thích", prun("Tủ điện tầng 2", 'lang="vi-VN" sz="1800"'), { box: [2, 4, 3, 0.6] });
    expect(did(fix(pptx(one(wide + note))))).toEqual([]);
  });

  it("ảnh một điểm kéo ra làm đường kẻ, mảng màu: không có hình gì để méo", () => {
    const b = (px: Buffer): Buffer => pptx([SLIDES[0]!, TITLE("Kẻ") + ppic("Vạch", [1, 2, 10, 0.05], "Đường kẻ")], { image: px });
    // Slide đầu dùng chung tệp ảnh với khung vuông: chỉ vạch kẻ ở slide hai mới bị kéo.
    expect(did(fix(b(png(1, 1))))).toEqual([]);
    expect(did(fix(b(png(30, 30))))).toEqual([expect.stringMatching(/^geometry \[slide 2 · Vạch\]/)]);
  });

  it("bảng: bật hàng tiêu đề; hàng đầu không rõ thì đợi người xem nói", () => {
    const rows = [["Dòng máy", "Dung tích"], ["Nhỏ", "1 lít"], ["Vừa", "3 lít"]];
    const t = TITLE("Ba dòng máy") + ptable([1, 2, 10, 2], rows, { firstRow: false });
    expect(part(cured(pptx(one(t)), /^table-header \[slide 2 · Bảng\] header row switched on/), "ppt/slides/slide2.xml")).toContain('<a:tblPr firstRow="1"/>');
    const vague = pptx(one(t.replace(/ b="1"/g, "")));
    expect(did(fix(vague))).toEqual([]);
    cured(vague, /^table-header /, { tables: { "slide 2 · Bảng": true } });
    expect(() => fix(vague, { tables: { "slide 3 · Bảng": true } })).toThrow('no table called "slide 3 · Bảng" in this file. Here: "slide 2 · Bảng"');
    // Bảng do script ghi có thể thiếu hẳn thẻ thuộc tính.
    expect(part(cured(pptx(one(t.replace("<a:tblPr/>", ""))), /^table-header /), "ppt/slides/slide2.xml")).toContain('<a:tbl><a:tblPr firstRow="1"/><a:tblGrid>');
  });

  it("bảng có kiểu: chữ trên ô có nền riêng giữ màu và độ đậm cũ, không thì kiểu bảng đổi thành chữ trắng trên nền sáng", () => {
    const id = "{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}";
    const filled = ptable([1, 2, 10, 2], [["Dòng máy", "Dung tích"], ["Nhỏ", "1 lít"]], { firstRow: false }).replace("<a:tblPr/>", `<a:tblPr><a:tableStyleId>${id}</a:tableStyleId></a:tblPr>`).replace(/ b="1"/g, "");
    let n = 0;
    const s = filled.replace(/<a:tcPr\/>/g, () => (n++ < 2 ? '<a:tcPr><a:solidFill><a:srgbClr val="DCE6F2"/></a:solidFill></a:tcPr>' : "<a:tcPr/>"));
    const yes = { tables: { "slide 2 · Bảng": true } } as const;
    // Kiểu bảng vẽ lại hàng đầu và dời sọc màu, nên chỉ bật khi người xem đã nói: kể cả bảng có chữ đậm hay nền riêng ở hàng đầu.
    for (const x of [s, filled.replace(/(<a:rPr) lang/g, '$1 b="1" lang')]) expect(did(fix(pptx(one(TITLE("Ba dòng máy") + x))))).toEqual([]);
    const xml = part(cured(pptx(one(TITLE("Ba dòng máy") + s)), /^table-header .*switched on; its table style may now draw that row/, yes), "ppt/slides/slide2.xml");
    expect(xml.match(/<a:rPr b="0" lang="vi-VN" sz="1800"><a:solidFill><a:schemeClr val="tx1"\/><\/a:solidFill><\/a:rPr>/g)).toHaveLength(2);
    // Ô không có nền riêng thì theo kiểu bảng: không ghim gì. Màu chữ người làm đã đặt thì để nguyên.
    const free = part(cured(pptx(one(TITLE("Ba dòng máy") + filled)), /^table-header /, yes), "ppt/slides/slide2.xml");
    expect(free).not.toContain("solidFill");
    const mine = s.replace(/(<a:rPr lang="vi-VN" sz="1800")><\/a:rPr>(<a:t>Dòng máy)/, '$1><a:solidFill><a:srgbClr val="7A1F1F"/></a:solidFill></a:rPr>$2');
    expect(mine).not.toBe(s);
    const own = part(cured(pptx(one(TITLE("Ba dòng máy") + mine)), /^table-header /, yes), "ppt/slides/slide2.xml");
    expect(own).toContain('sz="1800"><a:solidFill><a:srgbClr val="7A1F1F"/></a:solidFill></a:rPr><a:t>Dòng máy');
    // Kiểu bảng nằm trong tệp và tự đặt màu chữ cho cả bảng: ghim đúng màu đó.
    const styles = `<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="${id}"><a:tblStyle styleId="${id}" styleName="Thử"><a:wholeTbl><a:tcTxStyle><a:schemeClr val="dk2"/></a:tcTxStyle></a:wholeTbl></a:tblStyle></a:tblStyleLst>`;
    const styled = tweak(pptx(one(TITLE("Ba dòng máy") + s), { parts: { "ppt/tableStyles.xml": styles } }), "ppt/_rels/presentation.xml.rels", "</Relationships>", '<Relationship Id="rId90" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/></Relationships>');
    expect(part(cured(styled, /^table-header /, yes), "ppt/slides/slide2.xml").match(/<a:solidFill><a:schemeClr val="dk2"\/><\/a:solidFill>/g)).toHaveLength(2);
  });

  it("chữ Việt khai tiếng Anh, tiêu đề máy đặt", () => {
    const s = SLIDES.map((x) => x.replace(/lang="vi-VN"/g, 'lang="en-US"'));
    const out = cured(pptx(s), /^language \[deck\] \d+ pieces of text marked with the right language/);
    expect(part(out, "ppt/slides/slide1.xml")).not.toContain('lang="en-US"');
    // Mười hai lượt chữ, một lượt đã đúng: chỉ đếm và chỉ ghi những lượt sai.
    expect(did(fix(pptx([s[0]!.replace('lang="en-US"', 'lang="vi-VN"'), s[1]!])))).toEqual(["language [deck] 11 pieces of text marked with the right language"]);
    // Một chữ lẻ chưa khai tiếng giữa bộ đã đúng thì không có gì phải báo, và cũng không sửa.
    untouched(pptx([SLIDES[0]! + pbox("Khung", prun("Mới", 'sz="1800"'), { box: [1, 5, 2, 0.5] }), SLIDES[1]!]));
    expect(new OfficeFile(cured(pptx(SLIDES, { title: "PowerPoint Presentation" }), /^doc-title .*"Giữ cơm nóng cả buổi"/)).title).toBe("Giữ cơm nóng cả buổi");
  });
});

describe("Excel", () => {
  const put = (r: number, c: number, v: V): V[][] => SHEET.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row));
  const book = (b: Buffer): Book => new Book(new OfficeFile(b));
  const cell = (b: Buffer, ref: string): { v: number | string | undefined; format: string | undefined } => {
    const k = book(b);
    const c = k.sheets[0]!.at.get(ref)!;
    return { v: c.num ?? c.text, format: k.style(c)?.format };
  };
  const SHEET1 = "xl/worksheets/sheet1.xml";

  it("tệp sạch đi qua không đổi một byte", () => untouched(xlsx()));

  it("số lưu thành chữ thành số thật; tổng bỏ kết quả cũ và báo trước số mới", () => {
    const old = xlsx([{ rows: put(2, 2, "980.000.000").map((r, i) => (i === 4 ? [undefined, "Cộng", { f: "SUM(C2:C4)", v: 3350000, s: 2 }] : r)) }]);
    const r = fix(old);
    expect(did(r)).toEqual(['number-text [Doanh thu!C] 1 number stored as text now a real number: C3 "980.000.000" is 980,000,000']);
    expect(cell(r.bytes, "C3")).toEqual({ v: 980_000_000, format: "#,##0" });
    expect(r.notes).toEqual(["formulas that change once Excel recalculates: Doanh thu!C5 was 3,350,000, will be 983,350,000"]);
    expect(part(r.bytes, SHEET1)).toContain('<c r="C5" s="2"><f>SUM(C2:C4)</f></c>');
    expect(part(r.bytes, "xl/workbook.xml")).toContain('<calcPr fullCalcOnLoad="1"/>');
    expect(did(fix(r.bytes))).toEqual([]);
  });

  it("công thức đi theo số vừa đổi: cả công thức ở trang tính khác, đứng trước, và đi theo gián tiếp", () => {
    const rows = put(2, 2, "980.000.000").map((r, i) => (i === 4 ? [undefined, "Cộng", { f: "SUM(C2:C4)", v: 3350000, s: 2 }] : r)) as V[][];
    const top: V[][] = [["Mục", "Tiền"], ["Cả tháng", { f: "'Doanh thu'!C5*2", v: 6700000, s: 2 }], ["Không liên quan", { f: "B9+1", v: 1, s: 2 }]];
    const old = xlsx([{ name: "Tổng hợp", rows: top }, { rows }]);
    const r = fix(tweak(old, "xl/workbook.xml", "</sheets>", '</sheets><calcPr calcId="191029" calcMode="manual"/>'));
    expect(r.notes).toEqual([
      expect.stringMatching(/^this workbook calculates by hand .*press F9/),
      "formulas that change once Excel recalculates: Tổng hợp!B2 was 6,700,000, will be 1,966,700,000, Doanh thu!C5 was 3,350,000, will be 983,350,000",
    ]);
    expect(part(r.bytes, SHEET1)).toContain('<f>\'Doanh thu\'!C5*2</f></c>');
    expect(part(r.bytes, SHEET1)).toContain("<f>B9+1</f><v>1</v>");
    expect(part(r.bytes, "xl/workbook.xml")).toMatch(/<calcPr (?=[^>]*fullCalcOnLoad="1")(?=[^>]*calcId="191029")(?=[^>]*calcMode="manual")[^>]*\/>/);
  });

  it("ô bị buộc thành chữ bằng dấu nháy: kiểu mới không còn dấu nháy, mọi thứ khác giữ nguyên", () => {
    const old = tweak(xlsx([{ rows: put(2, 2, { v: "980.000.000", s: 4 }) }]), "xl/styles.xml", '<xf numFmtId="49" fontId="0"', '<xf numFmtId="49" quotePrefix="1" fontId="0"');
    const styles = part(fix(old).bytes, "xl/styles.xml");
    expect(styles).toContain('<cellXfs count="7">');
    expect(styles).toMatch(/<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"\/><\/cellXfs>/);
    expect(styles.match(/quotePrefix/g)).toHaveLength(1);
  });

  it("ngày lưu thành chữ theo định dạng của các ngày cạnh nó; tệp dùng mốc 1904 thì lùi theo mốc đó", () => {
    const old = xlsx([{ rows: put(2, 0, "02/11/2026") }]);
    expect(cell(cured(old, /^number-text \[Doanh thu!A\] 1 date stored as text now a real date: A3 "02\/11\/2026" is 2 Nov 2026/), "A3")).toEqual({ v: 46328, format: "dd/mm/yyyy" });
    const f = new OfficeFile(old);
    f.patch("xl/workbook.xml").replace(f.xml("xl/workbook.xml")!.open, f.xml("xl/workbook.xml")!.open, '<workbookPr date1904="1"/>');
    const moved = fix(f.save());
    expect([cell(moved.bytes, "A3").v, did(moved)[0]]).toEqual([46328 - 1462, expect.stringContaining('A3 "02/11/2026" is 2 Nov 2026')]);
  });

  it("ngày giữ đúng dáng cũ khi cột đang viết lối khác: 01/11/2026 không được thành 11/1/26", () => {
    const b = (code: string, text: string): Buffer => tweak(xlsx([{ rows: [["Ngày", "Khách"], [text, "Cửa hàng A"], [{ v: 46328, s: 5 }, "Cửa hàng B"], [{ v: 46329, s: 5 }, "Cửa hàng C"]] }]), "xl/styles.xml", /formatCode="[^"]*"/, `formatCode="${code}"`);
    const shown = (code: string, text: string): unknown => cell(fix(b(code, text)).bytes, "A2");
    expect(shown("m/d/yy", "01/11/2026")).toEqual({ v: 46327, format: "dd/mm/yyyy" });
    expect(shown("dd/mm/yy", "01/11/2026")).toEqual({ v: 46327, format: "dd/mm/yyyy" }); // năm hai chữ số là mất chữ đang có
    expect(shown("d-m-yyyy", "01/11/2026")).toEqual({ v: 46327, format: "d-m-yyyy" }); // cùng thứ tự: theo cột cho đều
    expect([shown("m/d/yy", "1/11/2026"), shown("m/d/yy", "13.11.2026"), shown("m/d/yy", "2026-11-01")]).toEqual([{ v: 46327, format: "d/mm/yyyy" }, { v: 46339, format: "dd.mm.yyyy" }, { v: 46327, format: "yyyy-mm-dd" }]);
  });

  it("câu trả lời về một cột mà không đổi được gì thì nói ra", () => {
    const note = (b: Buffer, columns: Answers["columns"]): string[] => fix(b, { columns: columns! }).notes.filter((n) => n.startsWith("the answer"));
    const dates = xlsx([{ rows: put(2, 0, "02/11/2026") }]);
    expect(note(dates, { "Doanh thu!A": "dmy" })).toEqual(["the answer for Doanh thu!A changed nothing: every value there can be read one way only"]);
    expect(note(dates, { "Doanh thu!C": "," })).toEqual(["the answer for Doanh thu!C changed nothing: no number or date there is stored as text"]);
    expect(note(dates, { "Doanh thu!A": "mdy" })).toEqual([]);
    expect(note(dates, { "Doanh thu!A": "text" })).toEqual([]);
  });

  it("nới cột cho chữ bị che, và cho cả số lẫn chữ trong một lượt", () => {
    const rows: V[][] = [["Mặt hàng", "Thành tiền"], ["Nồi cơm điện 10 lít, lòng chống dính", { v: 1250000000, s: 2 }], ["Dây nguồn", { v: 980000, s: 2 }]];
    const out = cured(xlsx([{ rows, widths: [14, 8] }]), /^column-width \[Doanh thu\] 2 columns widened to fit the numbers and text: A, B/);
    expect(part(out, SHEET1)).toMatch(/<cols><col min="1" max="1" width="3\d(\.\d+)?" customWidth="1"\/><col min="2" max="2" width="1\d(\.\d+)?" customWidth="1"\/><\/cols>/);
  });

  it("đọc được hai nghĩa thì để yên tới khi có người nói dấu nào là dấu thập phân", () => {
    const old = xlsx([{ rows: [["Tên", "Hệ số"], ["A", "1.234"], ["B", "2.500"], ["C", "3.100"]] }]);
    expect(did(fix(old))).toEqual([]);
    expect(cell(cured(old, /^number-text \[Doanh thu!B\] 3 numbers/, { columns: { "Doanh thu!B": "." } }), "B2")).toEqual({ v: 1.234, format: "0.000" });
    expect(cell(cured(old, /^number-text /, { columns: { "Doanh thu!B": "," } }), "B2")).toEqual({ v: 1234, format: "#,##0" });
    expect(did(fix(old, { columns: { "Doanh thu!B": "text" } }))).toEqual([]);
    expect(() => fix(old, { columns: { "Doanh thu!Z": "." } })).toThrow('no column "Doanh thu!Z" in this file');
    expect(() => fix(old, { columns: { "Doanh thu!B": "dmy" } })).toThrow(/Doanh thu!B: "1\.234" cannot be read that way/);
  });

  it("công thức dựa vào kiểu chữ của ô: không đổi kiểu sau lưng nó", () => {
    const rows = (f: string): V[][] => [["Số lượng", "Thành tiền", "Tra"], ["5", 1000, { f, v: 1 }], ["7", 2000], ["9", 3000]];
    const fixed = (f: string): number => did(fix(xlsx([{ rows: rows(f) }]))).filter((x) => x.startsWith("number-text")).length;
    expect([fixed("SUM(B2:B4)"), fixed('MATCH("5",A2:A4,0)'), fixed("VLOOKUP(C1,A2:B4,2,FALSE)"), fixed("VLOOKUP(C1,B2:B4,1,FALSE)"), fixed('A2&" cái"')]).toEqual([1, 0, 0, 1, 0]);
  });

  it("trang tính đang khoá thì không đụng tới", () => {
    const lock = '<sheetProtection sheet="1" objects="1" scenarios="1"/>';
    expect(did(fix(xlsx([{ rows: put(2, 2, "980.000.000"), after: lock, widths: [16, 16, 8] }])))).toEqual([]);
    expect(did(fix(xlsx([{ rows: put(3, 2, { v: -50000, s: 5 }), after: lock }], { red: RED })))).toEqual([]);
  });

  it("số âm chỉ tô đỏ được thêm dấu trừ", () => {
    const out = cured(xlsx([{ rows: put(3, 2, { v: -50000, s: 5 }) }], { red: RED }), /^negative-red \[number format\] #,##0;\[Red\]#,##0 is now #,##0;\[Red\]-#,##0/);
    expect(cell(out, "C4")).toEqual({ v: -50000, format: "#,##0;[Red]-#,##0" });
  });

  it("cột hẹp: chỉ nới cột thiếu, tách nó khỏi dải cột chung", () => {
    const out = cured(xlsx([{ widths: [16, 16, 8] }]), /^column-width \[Doanh thu\] 1 column widened to fit the numbers: C/);
    expect(part(out, SHEET1)).toMatch(/<cols><col min="1" max="1" width="16" customWidth="1"\/><col min="2" max="2" width="16" customWidth="1"\/><col min="3" max="3" width="9\.\d+" customWidth="1"\/><\/cols>/);
    // Trang chưa khai bề rộng nào, hay chỉ khai cột đầu: cột thiếu được khai riêng.
    const added = (from: Buffer): string => /<cols>.*<\/cols>/.exec(part(cured(from, /^column-width /), SHEET1))![0];
    const wide = put(3, 2, { v: 2_100_000_000, s: 2 });
    expect(added(tweak(xlsx([{ rows: wide }]), SHEET1, /<cols>.*<\/cols>/, ""))).toMatch(/^<cols><col min="1" max="1" width="11\.\d+" customWidth="1"\/><col min="3" max="3" width="12\.\d+" customWidth="1"\/><\/cols>$/);
    expect(added(xlsx([{ rows: wide, widths: [16] }]))).toMatch(/^<cols><col min="1" max="1" width="16" customWidth="1"\/><col min="3" max="3" width="12\.\d+" customWidth="1"\/><\/cols>$/);
    // Bề rộng mặc định vừa đủ cho 4,330,000: không phải cột hẹp.
    untouched(xlsx([{ widths: [16] }]));
    const f = new OfficeFile(xlsx());
    const cols = f.xml(SHEET1)!.at("s:cols", "s:col")!;
    f.patch(SHEET1).setAttr(cols, "width", "8");
    f.patch(SHEET1).setAttr(cols, "max", "5");
    const split = part(fix(f.save()).bytes, SHEET1);
    expect([...split.matchAll(/<col [^>]*>/g)].map((m) => ["min", "max"].map((k) => new RegExp(`${k}="(\\d+)"`).exec(m[0])![1]).join("-"))).toEqual(["1-1", "2-2", "3-3", "4-5"]);
  });

  const long: V[][] = [["Khách", "Tiền"], ...Array.from({ length: 60 }, (_, i): V[] => [`Khách ${i}`, i])];

  it("bảng dài: giữ yên hàng tiêu đề khi cuộn và lặp lại nó khi in", () => {
    const r = fix(xlsx([{ rows: long }]));
    expect(did(r)).toEqual(["table-header [Doanh thu] row 1 stays in view while scrolling", "print [Doanh thu] row 1 repeats at the top of every printed page"]);
    expect(of(r.bytes).map(line)).toEqual([]);
    expect(part(r.bytes, SHEET1)).toContain('<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><cols>');
    expect(part(r.bytes, "xl/workbook.xml")).toContain("<definedNames><definedName name=\"_xlnm.Print_Titles\" localSheetId=\"0\">'Doanh thu'!$1:$1</definedName></definedNames>");
    expect(did(fix(r.bytes))).toEqual([]);
  });

  it("tiêu đề nằm dưới khối thông tin, có hai tầng: giữ yên và lặp lại đúng những hàng đó", () => {
    const body: V[][] = Array.from({ length: 60 }, (_, i): V[] => [`Khách ${i}`, { v: 1000 + i, s: 2 }, { v: 2000 + i, s: 2 }]);
    const info: V[][] = [["Khách hàng:", "Cửa hàng A"], ["Địa chỉ:", "12 phố Thử"], []];
    const names = (b: Buffer): string | undefined => [...new Book(new OfficeFile(b)).names].find(([k]) => k.startsWith("_xlnm.Print_Titles"))?.[1];
    const one = fix(xlsx([{ rows: [...info, [{ v: "Khách", s: 1 }, { v: "Đầu kỳ", s: 1 }, { v: "Cuối kỳ", s: 1 }], ...body] }]));
    expect(names(one.bytes)).toMatch(/\$4:\$4$/);
    const two = fix(xlsx([{ rows: [...info, [{ v: "Khách", s: 1 }, { v: "Công nợ", s: 1 }], [undefined, { v: "Đầu kỳ", s: 1 }, { v: "Cuối kỳ", s: 1 }], ...body], after: '<mergeCells count="2"><mergeCell ref="A4:A5"/><mergeCell ref="B4:C4"/></mergeCells>' }]));
    expect(names(two.bytes)).toMatch(/\$4:\$5$/);
    expect(part(two.bytes, SHEET1)).toContain('ySplit="5"');
  });

  it("đang giữ yên cột đầu: thêm hàng, không bỏ cột; đã chia khung kiểu khác thì để yên", () => {
    const view = (pane: string): string => `<sheetViews><sheetView workbookViewId="0" topLeftCell="A9">${pane}<selection activeCell="B4" sqref="B4"/></sheetView></sheetViews>`;
    const xml = part(fix(xlsx([{ rows: long, before: view('<pane xSplit="1" topLeftCell="B1" activePane="topRight" state="frozen"/>') }])).bytes, SHEET1);
    expect(xml).toContain('<sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="B2" sqref="B2"/></sheetView>');
    expect(did(fix(xlsx([{ rows: long, before: view('<pane ySplit="2000" topLeftCell="A9"/>') }])))).toEqual(["print [Doanh thu] row 1 repeats at the top of every printed page"]);
    const bare = '<sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>';
    expect(part(fix(xlsx([{ rows: long, before: bare }])).bytes, SHEET1)).toMatch(/<sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" [^>]*\/><selection [^>]*\/><\/sheetView><\/sheetViews>/);
  });

  it("hàng lặp khi in: tên trang tính có dấu nháy, tệp đã có tên đặt sẵn, trang đã lặp cột", () => {
    const names = (inner: string): string => `<definedNames>${inner}</definedNames>`;
    const now = (o: { name?: string; names?: string }): string => /<definedNames>.*<\/definedNames>/.exec(part(fix(xlsx([{ rows: long, name: o.name }], { names: o.names })).bytes, "xl/workbook.xml"))![0];
    expect(now({ name: "Kho Q'1" })).toContain(">'Kho Q''1'!$1:$1<");
    const vat = '<definedName name="VAT">0.1</definedName>';
    expect(now({ names: names(vat) })).toBe(names(`${vat}<definedName name="_xlnm.Print_Titles" localSheetId="0">'Doanh thu'!$1:$1</definedName>`));
    const cols = '<definedName name="_xlnm.Print_Titles" localSheetId="0">\'Doanh thu\'!$A:$A</definedName>';
    expect(now({ names: names(cols) })).toBe(names(cols.replace("$A:$A", "$A:$A,'Doanh thu'!$1:$1")));
  });

  it("bảng rộng hơn giấy: co vừa một trang, quá nhỏ thì xoay giấy, nhỏ nữa thì để người quyết", () => {
    const wide = (n: number, o: { after?: string } = {}): Buffer => xlsx([{ rows: SHEET.map((r, i) => [...r, ...Array.from({ length: n - 3 }, (_, j): V => (i ? j : `Cột ${j}`))]), widths: Array(n).fill(12), ...o }]);
    const portrait = cured(wide(8), /^print \[Doanh thu\] prints one page across, at \d+%/);
    expect(part(portrait, SHEET1)).toMatch(/^<\?xml[^>]*>\s*<worksheet [^>]*><sheetPr><pageSetUpPr fitToPage="1"\/><\/sheetPr><cols>[^]*<\/sheetData><pageSetup paperSize="9" fitToWidth="1" fitToHeight="0"\/><\/worksheet>$/);
    expect(part(cured(wide(12), /^print .* on landscape paper, at \d+%/), SHEET1)).toContain('orientation="landscape"');
    expect(did(fix(wide(24)))).toEqual([]);
    // Người làm đã tự đặt chỗ ngắt trang: chế độ "co cho vừa" bỏ qua chúng, nên đặt tỉ lệ.
    const byHand = part(fix(wide(8, { after: '<rowBreaks count="1" manualBreakCount="1"><brk id="3" max="16383" man="1"/></rowBreaks>' })).bytes, SHEET1);
    expect(byHand).toMatch(/<pageSetup paperSize="9" scale="\d\d"\/><rowBreaks/);
    expect(byHand).not.toContain("fitToPage");
    // Khổ giấy người làm đã chọn thì giữ; xoay giấy thì bỏ thiết lập máy in cũ, vì nó còn ghi hướng giấy cũ.
    const setup = new OfficeFile(cured(wide(18, { after: '<pageSetup paperSize="8" orientation="portrait" r:id="rId7"/>' }), /^print .* on landscape paper/)).xml(SHEET1)!.at("s:pageSetup")!;
    expect(Object.fromEntries(setup.attrs.map((a) => [a.name, a.value]))).toEqual({ paperSize: "8", orientation: "landscape", fitToWidth: "1", fitToHeight: "0" });
    const props = (inner: string): string => /<sheetPr>.*<\/sheetPr>/.exec(part(cured(xlsx([{ rows: SHEET.map((r, i) => [...r, ...Array.from({ length: 5 }, (_, j): V => (i ? j : `Cột ${j}`))]), widths: Array(8).fill(12), before: `<sheetPr>${inner}</sheetPr>` }]), /^print /), SHEET1))![0];
    expect(props('<tabColor rgb="FF1F5FA8"/><pageSetUpPr autoPageBreaks="0"/>')).toBe('<sheetPr><tabColor rgb="FF1F5FA8"/><pageSetUpPr fitToPage="1" autoPageBreaks="0"/></sheetPr>');
    expect(props('<tabColor rgb="FF1F5FA8"/>')).toBe('<sheetPr><tabColor rgb="FF1F5FA8"/><pageSetUpPr fitToPage="1"/></sheetPr>');
  });

  it("chữ thay thế của biểu đồ, tiêu đề lấy từ dòng tên bảng", () => {
    const sheetRels = rels([["rId1", "drawing", "../drawings/drawing1.xml"]]);
    const parts = { "xl/drawings/drawing1.xml": '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:twoCellAnchor><xdr:graphicFrame><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Biểu đồ 1"/></xdr:nvGraphicFramePr></xdr:graphicFrame></xdr:twoCellAnchor></xdr:wsDr>' };
    const out = cured(xlsx([{}], { sheetRels, parts }), /^alt \[Doanh thu · Biểu đồ 1\]/, { alt: { "Doanh thu · Biểu đồ 1": "Doanh thu ba ngày đầu tháng 11, cao nhất ngày 03/11" } });
    expect(part(out, "xl/drawings/drawing1.xml")).toContain('name="Biểu đồ 1"');
    const named = [["Doanh thu tháng 11"], ...SHEET.map((r) => r.map((v) => (typeof v === "object" && v && "f" in v ? { ...v, f: "SUM(C3:C5)" } : v)))] as V[][];
    expect(new OfficeFile(cured(xlsx([{ rows: named }], { title: "Book1" }), /^doc-title .*"Doanh thu tháng 11"/)).title).toBe("Doanh thu tháng 11");
  });
});
describe("tệp không cho sửa", () => {
  const no = (b: Buffer, why: RegExp): void => expect(() => fix(b)).toThrow(why);
  const bad = add(wp(""), wp(""), wp(LONG));

  it("gói có hai phần trùng tên: không rõ người đọc thấy bản nào", () => {
    const e = readZip(docx(bad));
    no(writeZip([...e, e.find((x) => x.name === "word/document.xml")!]), /two parts called word\/document\.xml/);
  });

  it("phần sắp vá đã sai chuẩn XML từ trước", () => {
    const f = new OfficeFile(docx(bad));
    const broken = pack(Object.fromEntries(f.names.map((n) => [n, n === "word/document.xml" ? f.bytes(n)!.toString("utf8").replace("<w:tblHeader/>", '<w:tblHeader w:val="1" w:val="1"/>') : f.bytes(n)!])));
    no(broken, /word\/document\.xml is not well-formed XML \(<w:tblHeader> has two w:val attributes\)/);
  });

  it("đã ký số", () => {
    const signed = docx(bad, { parts: { "_xmlsignatures/origin.sigs": "" } });
    no(signed, /digitally signed/);
  });

  it("Word hạn chế sửa đang bật; bật rồi tắt thì sửa được", () => {
    const guard = (on: string): Buffer => docx(bad, { parts: settings(`<w:documentProtection w:edit="readOnly" w:enforcement="${on}"/>`) });
    no(guard("1"), /editing is restricted/);
    expect(did(fix(guard("0")))).toHaveLength(1);
  });

  it("đang bật Track Changes: sửa được, nhưng nói rõ là không ghi thành dấu sửa", () => {
    const notes = (inner: string): string[] => fix(docx(bad, { parts: settings(inner) })).notes;
    expect(notes("<w:trackRevisions/>")).toEqual([expect.stringMatching(/^Track Changes is on .*not recorded as revisions/)]);
    expect([notes('<w:trackRevisions w:val="0"/>'), notes("")]).toEqual([[], []]);
  });

  it("đòi mật khẩu mới cho sửa; chỉ gợi ý mở để đọc thì không phải khoá", () => {
    no(docx(bad, { parts: settings('<w:writeProtection w:hash="abc" w:salt="def"/>') }), /needs a password/);
    expect(did(fix(docx(bad, { parts: settings('<w:writeProtection w:recommended="1"/>') })))).toHaveLength(1);
    const f = new OfficeFile(xlsx());
    f.patch("xl/workbook.xml").replace(f.xml("xl/workbook.xml")!.open, f.xml("xl/workbook.xml")!.open, '<fileSharing userName="a" algorithmName="SHA-512" hashValue="abc" saltValue="def" spinCount="1"/>');
    no(f.save(), /needs a password/);
  });

  it("câu trả lời của loại tệp khác", () => {
    expect(() => fix(xlsx(), { headings: { "paragraph 1": 1 } })).toThrow("headings are for Word files only");
    expect(() => fix(docx(), { columns: { "A!B": "," } })).toThrow("columns are for Excel files only");
    expect(() => fix(xlsx(), { tables: { "table 1": true } })).toThrow("tables are for Word and PowerPoint files only");
  });
});

describe("so bản sửa với bản gốc", () => {
  const log = (): Parameters<typeof differences>[3] => ({ notes: [], numbers: new Map(), stale: new Set() });
  /** Đổi thêm một chỗ ngoài ý muốn trên bản đã sửa; bộ so phải thấy. */
  const caught = (old: Buffer, name: string, from: string | RegExp, to: string, checks: string[], l = log()): string[] => {
    const f = new OfficeFile(old);
    const src = f.bytes(name)!.toString("utf8");
    const next = src.replace(from, () => to);
    expect(next, "mẫu thay thế phải trúng").not.toBe(src);
    f.patch(name).replace(0, src.length, next);
    return differences(new OfficeFile(old), new OfficeFile(f.save()), new Set(checks), l);
  };
  const W = "word/document.xml";
  const all = ["alt", "heading", "spacing", "table-header", "language", "doc-title"];

  it("Word: chữ đổi, đoạn mất, đoạn đổi chỗ, chữ thường mất đậm đều bị bắt dù mọi việc sửa đang bật", () => {
    const d = docx();
    expect(caught(d, W, "Nồi cơm điện 3 lít", "Nồi cơm điện 5 lít", all)).toEqual(["word/document.xml: w:p > w:r > w:t: text changed"]);
    expect(caught(d, W, wp(LONG), "", all)).toEqual([expect.stringMatching(/children became/)]);
    expect(caught(d, W, `${wp("Giới thiệu", { style: "Heading1" })}${wp(LONG)}`, `${wp(LONG)}${wp("Giới thiệu", { style: "Heading1" })}`, all)).toHaveLength(1);
    expect(caught(d, W, "<w:rPr><w:b/></w:rPr>", "", all)).toEqual([expect.stringMatching(/children became/)]);
    expect(caught(d, W, 'w:val="single"', 'w:val="double"', all)).toEqual([expect.stringMatching(/w:tblBorders > w:top: attributes w:val=single became w:val=double/)]);
    expect(caught(d, "word/styles.xml", '<w:sz w:val="40"/>', '<w:sz w:val="42"/>', all)).toEqual([expect.stringMatching(/^word\/styles\.xml: .*w:sz/)]);
    expect(caught(d, "word/styles.xml", 'w:after="160"', 'w:after="0"', all)).toEqual([expect.stringMatching(/^word\/styles\.xml: .*w:spacing/)]);
  });

  it("việc nào không làm thì phần nới của việc đó không được dùng", () => {
    const d = docx(add(wp(""), wp(LONG)));
    expect(caught(d, W, wp(""), "", ["spacing"])).toEqual([]);
    expect(caught(d, W, wp(""), "", ["language"])).toHaveLength(1);
    expect(caught(d, W, "<w:tblHeader/>", "", ["table-header"])).toEqual([]);
    expect(caught(d, W, "<w:tblHeader/>", "", ["spacing"])).toHaveLength(1);
  });

  it("thẻ thuộc tính viết hai lần, dòng để điền bị bỏ: bắt được dù việc cách dòng đang bật", () => {
    const d = docx(add(wp("", { ppr: '<w:spacing w:before="40"/>' }), wp(LONG, { ppr: '<w:spacing w:before="200"/>' })));
    const twice = ["word/document.xml: a property is written twice"];
    expect(caught(d, W, '<w:spacing w:before="200"/>', '<w:spacing w:before="200"/><w:spacing w:after="80"/>', all)).toEqual(twice);
    expect(caught(d, W, '<w:pPr><w:spacing w:before="200"/></w:pPr>', '<w:pPr><w:spacing w:before="200"/></w:pPr><w:pPr><w:spacing w:after="80"/></w:pPr>', all)).toEqual(twice);
    expect(caught(d, W, wp("", { ppr: '<w:spacing w:before="40"/>' }), "", all)).toEqual([]);
    // Hộp rơi ra ngoài đoạn, ra ngoài lượt chữ, hay đứng sau chữ: đúng chuẩn XML mà Word không nhận.
    const text = '<w:r><w:t xml:space="preserve">Giới thiệu</w:t></w:r>';
    for (const out of [`${text}</w:p><w:pPr><w:spacing w:after="80"/></w:pPr>`, `${text}<w:rPr><w:b/></w:rPr></w:p>`, '<w:r><w:t xml:space="preserve">Giới thiệu</w:t><w:rPr><w:b/></w:rPr></w:r></w:p>']) expect(caught(d, W, `${text}</w:p>`, out, all), out).toHaveLength(1);
    // Đoạn vừa thành tiêu đề thì được thêm định dạng, nhưng vẫn phải đúng chỗ.
    const [h1, h2] = ["Heading1", "Heading2"].map((s) => wp("Giới thiệu", { style: s })) as [string, string];
    const bold = "<w:rPr><w:b/></w:rPr>";
    expect(caught(d, W, h1, h2.replace("<w:r>", `<w:r>${bold}`), all)).toEqual([]);
    for (const out of [h2.replace("</w:r>", `${bold}</w:r>`), h2.replace("</w:r>", `</w:r>${bold}`)]) expect(caught(d, W, h1, out, all), out).toHaveLength(1);
    const tint = (fill: string): string => `<w:p><w:r><w:rPr><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/></w:rPr><w:t xml:space="preserve"> </w:t></w:r></w:p>`;
    expect(["FFFFFF", "FFFF00"].map((c) => caught(docx(add(tint(c), wp(LONG))), W, tint(c), "", all).length)).toEqual([0, 1]);
    const underlined = '<w:p><w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t xml:space="preserve">     </w:t></w:r></w:p>';
    for (const seen of [underlined, "<w:p><w:r><w:tab/></w:r></w:p>", '<w:p><w:subDoc r:id="rId9"/></w:p>', wp("", { ppr: '<w:shd w:val="clear" w:color="auto" w:fill="1F5FA8"/>' }), '<w:p><w:bookmarkStart w:id="4" w:name="dieu_1"/><w:bookmarkEnd w:id="4"/></w:p>']) {
      expect(caught(docx(add(seen, wp(LONG))), W, seen, "", all), seen).toEqual([expect.stringMatching(/children became/)]);
    }
  });

  it("ảnh đổi một byte, gói thêm hay bớt một phần", () => {
    const [a, b] = [docx(), docx(WORD_BODY, { parts: { "word/media/anh.png": png(20, 20, [0, 0, 0]) } })];
    expect(differences(new OfficeFile(a), new OfficeFile(b), new Set(all), log())).toEqual(["word/media/anh.png: changed"]);
    expect(differences(new OfficeFile(a), new OfficeFile(docx(WORD_BODY, { parts: { "word/vbaProject.bin": "x" } })), new Set(all), log())).toContain("the list of parts changed");
    // Được thêm phần siêu dữ liệu không có nghĩa là được thêm thứ khác cùng lúc.
    const f = new OfficeFile(a);
    const bare = pack(Object.fromEntries(f.names.filter((n) => n !== "docProps/core.xml").map((n) => [n, n === "_rels/.rels" ? rels([["rId1", "officeDocument", "word/document.xml"]]) : n === "[Content_Types].xml" ? f.bytes(n)!.toString("utf8").replace(/<Override PartName="\/docProps[^>]*>/, "") : f.bytes(n)!])));
    const titled = fix(bare, { title: "Báo giá" }).bytes;
    const odd = (b: Buffer): string[] => differences(new OfficeFile(bare), new OfficeFile(b), new Set(["doc-title"]), log());
    expect(odd(titled)).toEqual([]);
    expect(differences(new OfficeFile(bare), new OfficeFile(titled), new Set(["spacing"]), log())).toContain("the list of parts changed");
    expect(odd(tweak(titled, "docProps/core.xml", "</cp:coreProperties>", '<dc:creator xmlns:dc="http://purl.org/dc/elements/1.1/">Ai đó</dc:creator></cp:coreProperties>'))).toEqual(["docProps/core.xml: more than a title"]);
    expect(odd(tweak(titled, "_rels/.rels", "</Relationships>", '<Relationship Id="rId8" Type="a/b" Target="x.xml"/></Relationships>'))).toEqual(["_rels/.rels: more than one new entry"]);
  });

  it("Excel: số khác đi, công thức khác đi, ô đổi kiểu, cột hẹp lại", () => {
    const x = xlsx();
    const S = "xl/worksheets/sheet1.xml";
    const checks = ["number-text", "column-width", "print", "table-header", "negative-red", "doc-title"];
    expect(caught(x, S, "<v>1250000</v>", "<v>1250001</v>", checks)).toEqual([`${S}: ${S}!C2 changed`]);
    expect(caught(x, S, "SUM(C2:C4)", "SUM(C2:C3)", checks)).toEqual([`${S}: ${S}!C5 changed`]);
    expect(caught(x, S, 'r="C3" s="2"', 'r="C3" s="0"', checks)).toEqual([`${S}: ${S}!C3 changed`]);
    expect(caught(x, S, 'width="16"', 'width="9"', checks)).toEqual([`${S}: column 1 became narrower`]);
    // Ô nằm trong danh sách đã đổi mà mang số khác chữ cũ: vẫn bị bắt.
    const text = xlsx([{ rows: SHEET.map((r, i) => (i === 2 ? [r[0], r[1], "980.000"] : r)) }]);
    const cell = '<c r="C3" s="0" t="inlineStr"><is><t>980.000</t></is></c>';
    const l = log();
    l.numbers.set(`${S}!C3`, { value: 980_000, as: ",", told: true });
    expect(caught(text, S, cell, '<c r="C3" s="2"><v>980000</v></c>', checks, l)).toEqual([]);
    expect(caught(text, S, cell, '<c r="C3" s="2"><v>98000</v></c>', checks, l)).toEqual([`${S}: ${S}!C3: 980.000 became 98000`]);
    expect(caught(text, S, cell, '<c r="C3" s="1"><v>980000</v></c>', checks, l)).toEqual([`${S}: ${S}!C3: the cell look changed`]);
    // Chính sổ ghi sai (đọc nhầm số) thì phép so theo chữ số bắt.
    l.numbers.set(`${S}!C3`, { value: 98_000, as: ",", told: true });
    expect(caught(text, S, cell, '<c r="C3" s="2"><v>98000</v></c>', checks, l)).toEqual([`${S}: ${S}!C3: 980.000 became 98000`]);
  });
});

describe("tính thử công thức", () => {
  const calc = (f: string, more: V[][] = []): number | string | undefined => {
    const b = new Book(new OfficeFile(xlsx([{ rows: [["A", "B", "C"], [10, 20, { f }], [4, "chữ", 5], ...more] }])));
    const s = b.sheets[0]!;
    const c = s.at.get("C2")!;
    return faultOf(b, s, c) ?? valueOf(b, s, c);
  };

  it("cộng trừ nhân chia, phần trăm, SUM, SUBTOTAL, ROUND; ô trống là 0", () => {
    expect([calc("A2+B2*2"), calc("(A2+B2)*2"), calc("-A2/4"), calc("A2*10%"), calc("SUM(A2:B3)"), calc("SUM(A2,B2,3)"), calc("ROUND(B2/3,2)"), calc("SUBTOTAL(9,A2:A3)"), calc("$A$2-Z9"), calc("'Doanh thu'!A3+1")]).toEqual([50, 60, -2.5, 1, 34, 33, 6.67, 14, 10, 5]);
  });

  it("SUBTOTAL: cộng các ô, bỏ các SUBTOTAL khác; có hàng lọc hay hàng ẩn thì không đoán", () => {
    const rows: V[][] = [["A"], [10], [20], [{ f: "SUBTOTAL(9,A2:A3)" }], [5], [{ f: "SUBTOTAL(9,A2:A5)" }], [{ f: "SUBTOTAL(109,A2:A5)" }]];
    const sums = (b: Buffer): Array<number | undefined> => {
      const k = new Book(new OfficeFile(b));
      return ["A4", "A6", "A7"].map((ref) => valueOf(k, k.sheets[0]!, k.sheets[0]!.at.get(ref)!));
    };
    const b = xlsx([{ rows }]);
    expect(sums(b)).toEqual([30, 35, 35]);
    expect(sums(tweak(b, "xl/worksheets/sheet1.xml", '<row r="3">', '<row r="3" hidden="1">'))).toEqual([30, 35, undefined]);
    expect(sums(xlsx([{ rows, after: '<autoFilter ref="A1:A5"/>' }]))).toEqual([undefined, undefined, undefined]);
  });

  it("lỗi chắc chắn thì nói tên lỗi; lỗi mà hàm khác có thể nuốt thì không", () => {
    expect([calc("A2/0"), calc("A2/Z9"), calc("B3/Z9"), calc("SUM(A2,1/0)"), calc("#REF!+1"), calc("A4*2", [[{ f: "1/0" }]])]).toEqual(["#DIV/0!", "#DIV/0!", "#DIV/0!", "#DIV/0!", "#REF!", "#DIV/0!"]);
    expect([calc("IFERROR(A2/0,0)"), calc("IF(A2>5,1,1/0)"), calc("A2&B2")]).toEqual([undefined, undefined, undefined]);
  });

  it("thứ không chắc thì không đoán: hàm lạ, ô chữ, công thức vòng quanh", () => {
    expect([calc("AVERAGE(A2:B2)"), calc("B3*2"), calc("C2+1"), calc("A2:B2"), calc("")]).toEqual(Array(5).fill(undefined));
  });
});

describe("ngôn ngữ của một lượt chữ", () => {
  it("theo câu chứa nó và theo cả bài", () => {
    const en = "The unit is shipped with a rack kit and two power cords.";
    expect([langFor("Giao hàng trong bảy ngày", "trong", "en-US", true), langFor("Giao hàng trong bảy ngày", "备注", "zh-CN", true), langFor(en, en, "en-US", true), langFor("MX 300 W", "MX 300 W", "en-US", true), langFor("MX 300 W", "MX 300 W", "en-US", false), langFor("Số lượng", "Số lượng", undefined, false)])
      .toEqual(["vi-VN", "zh-CN", "en-US", "vi-VN", "en-US", "vi-VN"]);
  });
});
