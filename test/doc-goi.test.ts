// Nền của các lệnh tài liệu: gói zip, bộ đọc XML giữ vị trí, gói Office.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { habitOf, looksNumeric, readNumber } from "../src/doc/number-text.js";
import { DocError, OfficeFile } from "../src/doc/pkg.js";
import { pixelSize } from "../src/doc/pictures.js";
import { elsewhere, reaches } from "../src/doc/render.js";
import { altProblem, isLegacyFont, isVietnamese, placeholderIn, titleProblem } from "../src/doc/text.js";
import { malformed, parseXml, Patch, XmlError, XmlLimit } from "../src/doc/xml.js";
import { crc32, inflate, readZip, writeZip, ZipError } from "../src/doc/zip.js";
import { windowsTool } from "../src/runtime.js";
import { docx, LONG, png, wp, xlsx } from "./doc-mau.js";
import { root } from "./gate.js";

describe("gói zip", () => {
  const two = writeZip([], new Map(), [{ name: "a.xml", data: Buffer.from("một".repeat(50)) }, { name: "thư/b.bin", data: Buffer.from([0, 1, 2, 255]) }]);

  it("đọc lại đúng những gì đã ghi, tên có dấu vẫn nguyên", () => {
    const e = readZip(two);
    expect(e.map((x) => x.name)).toEqual(["a.xml", "thư/b.bin"]);
    expect(inflate(e[0]!).toString("utf8")).toBe("một".repeat(50));
    expect([...inflate(e[1]!)]).toEqual([0, 1, 2, 255]);
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  });

  it("sửa một phần thì phần kia còn nguyên từng byte nén", () => {
    const before = readZip(two);
    const after = readZip(writeZip(before, new Map([["a.xml", Buffer.from("mới")]])));
    expect(inflate(after[0]!).toString("utf8")).toBe("mới");
    expect(after[1]!.raw.equals(before[1]!.raw)).toBe(true);
  });

  it("tên viết bằng bảng mã cũ: chép lại đúng những byte đó, không dịch", () => {
    const gbk = Buffer.from([0xb1, 0xa8, 0x2e, 0x78, 0x6d, 0x6c]); // "报.xml" bằng GBK, cờ UTF-8 tắt
    const old = readZip(two).map((e, i) => (i ? { ...e, id: gbk, utf8: false } : e));
    const after = readZip(writeZip(old, new Map([["a.xml", Buffer.from("mới")]])));
    expect([after[1]!.id.equals(gbk), after[1]!.utf8, after[0]!.utf8]).toEqual([true, false, false]);
    expect(readZip(two)[1]!.utf8).toBe(true);
  });

  it("tệp cụt, tệp hỏng một byte, tệp không phải zip: nói ra, không đọc bừa", () => {
    expect(() => readZip(two.subarray(0, two.length - 30))).toThrow(ZipError);
    expect(() => readZip(Buffer.from("không phải zip"))).toThrow("not a zip package");
    const bad = Buffer.from(two);
    bad[bad.indexOf("a.xml") + 8]! ^= 255;
    expect(() => inflate(readZip(bad)[0]!)).toThrow(/damaged/);
  });
});

describe("đọc XML giữ vị trí", () => {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

  it("quy tên về một tiền tố dù tệp viết tiền tố khác, kể cả bản strict", () => {
    const other = parseXml('<x:p xmlns:x="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><x:t x:val="1">a</x:t></x:p>');
    const strict = parseXml('<p xmlns="http://purl.oclc.org/ooxml/wordprocessingml/main"><t>a</t></p>');
    expect([other.name, other.at("w:t")?.attr("w:val"), strict.at("w:t")?.name]).toEqual(["w:p", "1", "w:t"]);
  });

  it("dấu > trong nháy, chú thích, CDATA, thực thể", () => {
    const r = parseXml(`<?xml version="1.0"?><!-- <w:t>không</w:t> --><w:p ${W} w:a="1 > 0"><w:t>A &amp; B &#7879; &#x1EC7;</w:t><w:t><![CDATA[<b>]]></w:t></w:p>`);
    expect(r.attr("w:a")).toBe("1 > 0");
    expect(r.each("w:t").map((t) => t.text)).toEqual(["A & B ệ ệ", "<b>"]);
  });

  it("bỏ bản dự phòng: chữ trong mc:Fallback không đếm hai lần", () => {
    const r = parseXml(`<w:p ${W} xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:AlternateContent><mc:Choice><w:t>a</w:t></mc:Choice><mc:Fallback><w:t>a</w:t></mc:Fallback></mc:AlternateContent></w:p>`);
    expect(r.all("w:t")).toHaveLength(1);
  });

  it("đúng chuẩn XML hay không, theo đúng luật mà Office dùng", () => {
    const wrap = (s: string): string => `<?xml version="1.0"?>\n<w:p ${W}>${s}</w:p>\n<!-- hết -->`;
    const good = ["", "<w:r/>", "<w:t w:a='1 &gt; \"0\"' >A &amp; B &#7879; &#x1EC7;</w:t>", "<![CDATA[<b> & ]]>", "<!-- - -->", "<?tin x?>", '<q:a xmlns:q="u:v" q:b="1"/>', "<w:thư/>", "\t\r\n", "\u{1f35a}"];
    expect(good.map((s) => [s, malformed(wrap(s))])).toEqual(good.map((s) => [s, undefined]));
    expect(malformed("\u{feff}<a/>")).toBeUndefined();
    const bad: Array<[string, string]> = [
      ['<w:r w:a="1" w:a="2"/>', "<w:r> has two w:a attributes"], ["<w:t>\x0b</w:t>", "the character U+000B"], [`<w:t>${"\u{1f35a}"[0]!}</w:t>`, "the character U+D83C"], ["<w:t>&#11;</w:t>", 'a stray "&"'], ["<w:t>a & b</w:t>", 'a stray "&"'], ["<w:t>&nbsp;</w:t>", 'a stray "&"'],
      ['<w:t w:a="&"/>', 'a stray "&" in <w:t>'], ["<w:t w:a='Nhãn 'mới''/>", "a broken tag, <w:t w:a='Nhãn 'mới''/></w:p>"], ['<w:t w:a="<"/>', 'a broken tag, <w:t w:a="<"/></w:p>'], ["<w:t w:a=1/>", "a broken tag, <w:t w:a=1/></w:p>"], ["<w:t>", "</w:p> closes nothing"], ["<q:a/>", "the prefix of q:a is not declared"],
      ['<w:t q:a="1"/>', "the prefix of q:a is not declared"], ["<!-- a -- b -->", "a comment that does not close"], ["a ]]> b", 'a stray "]]>"'],
    ];
    expect(bad.map(([s]) => [s, malformed(wrap(s))?.replace(/\n<!--.*$/s, "")])).toEqual(bad);
    expect([malformed("<a/><b/>"), malformed("<a/>x"), malformed("<a>"), malformed(""), malformed("<a></a></a>")]).toEqual(["two root elements", "text outside the root element", "<a> does not close", "no root element", "</a> closes nothing"]);
  });

  it("đặt một thuộc tính hai lần: lần sau thắng, dù nó có sẵn hay chưa", () => {
    const src = `<w:p ${W} w:a='1'/>`;
    const root = parseXml(src);
    const p = new Patch(src);
    for (const v of ["2", "3'"]) for (const k of ["w:a", "w:b"]) p.setAttr(root, k, v);
    expect(p.apply()).toBe(`<w:p w:b="3'" ${W} w:a='3&apos;'/>`);
  });

  it("thẻ lệch, tệp cụt, DTD: báo lỗi", () => {
    for (const bad of ["<a><b></a>", "<a>", "<a/><b/>", '<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>']) expect(() => parseXml(bad), bad).toThrow(XmlError);
  });

  it("tệp dựng để làm treo máy soát: từ chối hay đọc xong ngay, không đứng, không hết bộ nhớ", () => {
    const nest = (n: number): string => "<a>".repeat(n) + "</a>".repeat(n);
    expect(parseXml(nest(900)).name).toBe("a");
    expect(() => parseXml(nest(30_000))).toThrow(XmlLimit);
    // Một triệu chữ liền nhau trong một thẻ: bản đầu chưa xong sau năm phút.
    expect(parseXml(`<a xmlns:b="u:v" ${"x".repeat(1_000_000)} c="1"/>`).attr("c")).toBe("1");
    expect(parseXml(`<a b="1"c='2' d = "3"/>`).attrs.map((x) => `${x.name}=${x.value}`)).toEqual(["b=1", "c=2", "d=3"]);
    // Trần tính chung cả gói: mỗi phần còn nhỏ mà cộng lại thì vẫn đầy bộ nhớ.
    const b = docx([wp("Báo giá"), "<w:p/>".repeat(300)]);
    const used = { left: 1_000_000 };
    void new OfficeFile(b, used).xml("word/document.xml");
    const all = 1_000_000 - used.left;
    expect(new OfficeFile(b, { left: all }).xml("word/document.xml")?.name).toBe("w:document");
    expect(() => new OfficeFile(b, { left: all - 1 }).xml("word/document.xml")).toThrow(/^word\/document\.xml takes the file past 5 million elements/);
  });

  it("vá đúng chỗ, phần khác nguyên từng ký tự; con mới đứng đúng thứ tự lược đồ", () => {
    const src = `<w:p ${W}><!-- giữ --><w:pPr><w:pStyle w:val="A"/><w:jc w:val="left"/></w:pPr><w:rPr/></w:p>`;
    const r = parseXml(src);
    const p = new Patch(src);
    p.insert(r.at("w:pPr")!, "<w:spacing/>", "w:spacing", ["w:pStyle", "w:spacing", "w:jc"]);
    p.insert(r.at("w:rPr")!, "<w:b/>", "w:b", ["w:b"]);
    p.setAttr(r.at("w:pPr", "w:jc")!, "w:val", 'a"b');
    expect(p.apply()).toBe(`<w:p ${W}><!-- giữ --><w:pPr><w:pStyle w:val="A"/><w:spacing/><w:jc w:val="a&quot;b"/></w:pPr><w:rPr><w:b/></w:rPr></w:p>`);
  });

  it("nhiều con chèn cùng chỗ: đứng theo lược đồ, không theo thứ tự gọi; thẻ tự đóng mở ra một lần", () => {
    for (const src of [`<w:pPr ${W}/>`, `<w:pPr ${W}></w:pPr>`]) {
      const r = parseXml(src);
      const p = new Patch(src);
      for (const k of ["jc", "pStyle", "spacing"]) p.insert(r, `<w:${k}/>`, `w:${k}`, ["w:pStyle", "w:spacing", "w:jc"]);
      expect(p.apply()).toBe(`<w:pPr ${W}><w:pStyle/><w:spacing/><w:jc/></w:pPr>`);
    }
  });

  it("con lạ của phần mở rộng không làm mốc; chép một nút với thuộc tính đổi", () => {
    const src = `<w:rPr ${W} xmlns:w14="urn:w14"><w:b/><w14:glow w14:rad="1"/></w:rPr>`;
    const r = parseXml(src);
    const p = new Patch(src);
    p.insert(r, "<w:lang/>", "w:lang", ["w:b", "w:lang"]);
    expect(p.apply()).toContain('<w:b/><w:lang/><w14:glow w14:rad="1"/>');
    const x = parseXml('<xf numFmtId="49" quotePrefix="1" x14ac:a="&quot;"><alignment/></xf>');
    expect(x.clone({ numFmtId: "3", quotePrefix: undefined })).toBe('<xf numFmtId="3" x14ac:a="&quot;"><alignment/></xf>');
    expect(parseXml('<a b="1" c="2"/>').clone({ d: "3", b: "2" })).toBe('<a b="2" c="2" d="3"/>');
  });

  it("hai chỗ vá chồng nhau là lỗi của kit: dừng, không ghi", () => {
    const p = new Patch("abcdef");
    p.replace(1, 4, "x");
    p.replace(3, 5, "y");
    expect(() => p.apply()).toThrow("overlap");
  });
});

describe("gói Office", () => {
  it("nhận ra loại tệp theo nội dung, và chỉ phần được sửa mới đổi", () => {
    const f = new OfficeFile(xlsx());
    expect([f.kind, f.main, f.title]).toEqual(["xlsx", "xl/workbook.xml", "Doanh thu tháng 11"]);
    f.setTitle("Sổ & sách");
    const again = new OfficeFile(f.save());
    expect(again.title).toBe("Sổ & sách");
    expect(again.names.filter((n) => !again.packed(n)!.equals(f.packed(n)!))).toEqual(["docProps/core.xml"]);
  });

  it("chỗ vá làm hỏng chuẩn XML: dừng, không ghi tệp mà Office từ chối mở", () => {
    for (const put of ["<b", "&nope;", '<x:y xmlns="u"/>']) {
      const f = new OfficeFile(xlsx());
      const p = f.patch("xl/workbook.xml");
      const at = p.src.indexOf("</workbook>");
      p.replace(at, at, put);
      expect(() => f.save()).toThrow("would leave xl/workbook.xml malformed");
    }
  });

  it("tệp đời cũ hay có mật khẩu, zip thường, tệp thiếu ruột: lời báo nói phải làm gì", () => {
    expect(() => new OfficeFile(Buffer.from("d0cf11e0a1b11ae1", "hex"))).toThrow(/save it as \.docx/);
    expect(() => new OfficeFile(writeZip([], new Map(), [{ name: "a.txt", data: Buffer.from("a") }]))).toThrow("not a Word, PowerPoint or Excel file");
    expect(() => new OfficeFile(docx(["<w:p>"])).xml("word/document.xml")).toThrow(DocError);
  });
});

describe("thứ nằm ngoài tệp", () => {
  const rel = (id: string, type: string, target: string, out = true): string => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"${out ? ' TargetMode="External"' : ""}/>`;
  const list = (...r: string[]): string => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${r.join("")}</Relationships>`;

  it("kể ảnh liên kết và khuôn mẫu đặt xa ở mọi phần, không kể liên kết để bấm", () => {
    const f = new OfficeFile(docx(undefined, { parts: {
      "word/_rels/document.xml.rels": list(rel("rId1", "styles", "styles.xml", false), rel("rId9", "image", "media/anh.png", false), rel("rId5", "hyperlink", "https://vi-du.example/"), rel("rId6", "image", "https://anh.example/a.png")),
      "word/_rels/settings.xml.rels": list(rel("rId1", "attachedTemplate", "file:///C:/Mau/thu.dotx")),
    } }));
    expect(f.outside.map((r) => [r.type, r.target])).toEqual([["image", "https://anh.example/a.png"], ["attachedTemplate", "file:///C:/Mau/thu.dotx"]]);
    expect(new OfficeFile(docx()).outside).toEqual([]);
  });

  it("--office: trường của Word, hàm và kết nối của Excel tự gọi ra ngoài lúc mở; đường dẫn trên máy và liên kết để bấm thì không", () => {
    const field = (...code: string[]): string => `<w:p>${code.map((c) => `<w:r><w:instrText xml:space="preserve">${c}</w:instrText></w:r>`).join("")}</w:p>`;
    const word = (...code: string[]): string[] => reaches(new OfficeFile(docx([field(...code), wp(LONG)])));
    expect(word(' INCLUDEPICTURE "http://a.example/x.png" \\d ')).toEqual([expect.stringMatching(/^the field INCLUDEPICTURE "http:/)]);
    for (const c of [' INCLUDETEXT "\\\\\\\\kho\\\\chung\\\\x.docx" ', " INCLUDEPICTURE https://a.example/x.png ", ' LINK Excel.Sheet.12 "\\\\\\\\kho\\\\gia.xlsx" "A1" ', ' DDEAUTO excel "gia" ']) expect(word(c), c).toHaveLength(1);
    // Word cắt mã trường ra nhiều lượt chữ.
    expect(word(' INCLUDEPIC', 'TURE "htt', 'p://a.example/x.png" ')).toHaveLength(1);
    for (const c of [' INCLUDEPICTURE "C:\\\\Anh\\\\x.png" \\d ', ' HYPERLINK "https://vi-du.example" ', " PAGE ", ' TOC \\o "1-3" \\h ']) expect(word(c), c).toEqual([]);
    const cell = (f: string): string[] => reaches(new OfficeFile(xlsx([{ rows: [["Tên", "Giá"], ["Nồi", { f, v: 1 }]] }])));
    for (const f of ['_xlfn.WEBSERVICE("https://a.example")', '_xlfn.IMAGE("https://a.example/x.png")', 'RTD("a","b","c")']) expect(cell(f), f).toEqual([expect.stringMatching(/^the formula =/)]);
    for (const f of ['HYPERLINK("https://vi-du.example","x")', "SUM(B1:B1)"]) expect(cell(f), f).toEqual([]);
    expect(reaches(new OfficeFile(xlsx([{ rows: [["Tên"]] }], { parts: { "xl/connections.xml": "<connections/>" } })))).toEqual(["its data connection"]);
  });

  it("máy khác hay máy này", () => {
    expect(["http://a.example/x.png", "HTTPS://a.example", "\\\\kho\\chung\\x.png", "//kho/chung/x.png", "file://kho/chung/x.png", "file:///\\\\kho\\x.png", "file:////kho/x.png", " http://a.example", "%5C%5Ckho%5Cx.png", "mhtml:http://a.example!x"].filter((t) => !elsewhere(t))).toEqual([]);
    expect(["anh/x.png", "../x.png", "/anh/x.png", "C:\\Anh\\x.png", "file:///D:/Anh/x.png", "file:///C:\\Anh\\x.png", "giảm 100%.png"].filter(elsewhere)).toEqual([]);
  });
});

describe("đọc số và ngày lưu thành chữ", () => {
  const vn = { decimal: ",", day: "dmy" } as const;
  const none = { decimal: undefined, day: undefined };
  const o = { thousands: false, from1904: false };
  const read = (s: string, h: Parameters<typeof readNumber>[1] = none, opt = o): unknown => {
    const r = readNumber(s, h, opt);
    return r && [r.value, r.format];
  };

  it("chỉ đổi khi còn một nghĩa", () => {
    expect(read("1.234.567")).toEqual([1234567, "#,##0"]);
    expect(read("1,234,567.50")).toEqual([1234567.5, "#,##0.00"]);
    expect(read("1.234,5")).toEqual([1234.5, "#,##0.0"]);
    // Viết liền thì vẫn viết liền: ô đổi từ chữ sang số, không đổi dáng.
    expect(["12", "12500", "1234,5", "5000 đ"].map((s) => read(s))).toEqual([[12, "General"], [12500, "General"], [1234.5, "0.0"], [5000, '0 "đ"']]);
    expect(read("1 250 000 đ")).toEqual([1250000, '#,##0 "đ"']);
    expect(read("(1.200.000)")).toEqual([-1200000, "#,##0"]);
    expect(read("12,5%")).toEqual([0.125, "0.0%"]);
    expect(read("12   %")).toEqual([0.12, "0%"]);
    // Một dấu, ba chữ số sau: nghìn hay phần nghìn? Phải có bằng chứng khác.
    expect(read("1.234")).toBeUndefined();
    expect(read("1.234", vn)).toEqual([1234, "#,##0"]);
    expect(read("1.234", { ...none, decimal: "." })).toEqual([1.234, "0.000"]);
    expect(read("1.234", none, { ...o, thousands: true })).toEqual([1234, "#,##0"]);
  });

  it("ngày: theo thói quen của cột; ngày không có thật thì để nguyên", () => {
    expect(read("25/12/2026")).toEqual([46381, "dd/mm/yyyy"]);
    expect(read("12/25/2026")).toEqual([46381, "mm/dd/yyyy"]);
    expect(read("2026-12-25")).toEqual([46381, "yyyy-mm-dd"]);
    expect(read("03/04/2026")).toBeUndefined();
    expect(read("03/04/2026", vn)).toEqual([46115, "dd/mm/yyyy"]);
    expect(read("31/02/2026", vn)).toBeUndefined();
    expect(readNumber("25/12/2026", none, { ...o, from1904: true })!.value).toBe(46381 - 1462);
  });

  it("mã, số điện thoại, mã số thuế không phải số", () => {
    for (const s of ["0912345678", "00123", "0101234567", "8936012345678", "A12", "1.2.3", "10-12", ""]) expect(looksNumeric(s), s).toBe(false);
  });

  it("các ô cãi nhau thì nói là cãi nhau", () => {
    expect(habitOf(["1.234.567", "1,234,567"])).toMatchObject({ decimal: undefined, clash: true });
    expect(habitOf(["1.234.567", "2.500"])).toMatchObject({ decimal: ",", clash: false });
  });
});

describe("xét chữ", () => {
  it("chữ thay thế: tên tệp, đường dẫn, tên máy đặt đều không tính", () => {
    for (const bad of ["", "  ", "logo.png", "C:\\anh\\logo", "/home/toi/anh", "Picture 3", "Hình ảnh 2", "image1"]) expect(altProblem(bad), bad).toBeTruthy();
    for (const good of ["Logo công ty", "Biểu đồ doanh thu tăng từ 2 lên 5 tỷ", "Ảnh 3 tủ điện đặt cạnh nhau"]) expect(altProblem(good), good).toBeUndefined();
  });

  it("chữ giữ chỗ", () => {
    for (const bad of ["Lorem ipsum dolor", "TODO: điền giá", "[insert name]", "[Nhập tên công ty]", "Click to add title", "Bấm để thêm tiêu đề", "Click or tap here to enter text.", "Bấm hoặc gõ nhẹ vào đây để nhập văn bản."]) expect(placeholderIn(bad), bad).toBeTruthy();
    for (const good of ["Todo está bien", "MÉTODO", "[1] Nguồn: Bộ Công Thương", "Bấm để xem", "Click here to see the price"]) expect(placeholderIn(good), good).toBeUndefined();
  });

  it("tiếng Việt, phông mã cũ, tiêu đề máy đặt", () => {
    expect([isVietnamese("Bảng giá"), isVietnamese("Café déjà vu"), isVietnamese("Bảng giá".normalize("NFD"))]).toEqual([true, false, true]);
    expect([".VnTime", "VNI-Times", "Verdana", "VNPT Sans"].map(isLegacyFont)).toEqual([true, true, false, false]);
    for (const bad of ["", "Document1", "PowerPoint Presentation", "bao-gia.docx", "Microsoft Word - bao gia"]) expect(titleProblem(bad), bad).toBeTruthy();
    expect(titleProblem("Báo giá nồi cơm điện")).toBeUndefined();
  });

  it("cỡ ảnh đọc từ đầu tệp", () => {
    expect(pixelSize(png(37, 12))).toEqual({ w: 37, h: 12 });
    expect(pixelSize(Buffer.from("ffd8ffe000104a46494600010100000100010000ffc0001108012c019003012200", "hex"))).toEqual({ w: 400, h: 300 });
    expect(pixelSize(Buffer.from("tệp lạ"))).toBeUndefined();
  });
});

describe("chương trình của Windows", () => {
  it("gọi bằng đường dẫn đầy đủ: tên trần thì Windows chạy bản nằm trong thư mục đang đứng trước", () => {
    if (process.platform === "win32") for (const t of ["taskkill.exe", "WindowsPowerShell\\v1.0\\powershell.exe"] as const) expect(existsSync(windowsTool(t)), t).toBe(true);
    const src = readdirSync(join(root, "src"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
    const bare = src.flatMap((f) => [...readFileSync(join(root, "src", f), "utf8").matchAll(/\b(?:run|spawn|spawnSync|execFile|execFileSync)\("(?![A-Z]:)[^"]+"/g)].map((m) => `${f}: ${m[0]}`));
    expect(src.length).toBeGreaterThan(50);
    expect(bare).toEqual([]);
  });
});
