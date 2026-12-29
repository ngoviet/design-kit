import { describe, expect, it } from "vitest";
import { keptFindings, lcs } from "../src/doc/kept.js";
import { OfficeFile } from "../src/doc/pkg.js";
import { docx, LAYOUT, listed, LONG, NUMBERS, pbox, picture, png, ppic, pptx, prun, ptable, rels, SHEET, SLIDES, TITLE, tweak, type V, WORD_BODY, wp, wrow, wtable, xlsx } from "./doc-mau.js";

/** `check-doc --against`: bản đã làm đẹp còn đủ nội dung của bản gốc. Mỗi thứ bị phá có một bản chỉ đổi cách trình bày đứng cạnh. */
const against = (old: Buffer, now: Buffer): string[] => keptFindings(new OfficeFile(old), new OfficeFile(now)).findings.map((f) => `${f.gate} [${f.where}] ${f.detail}`);
const notes = (old: Buffer, now: Buffer): string[] => keptFindings(new OfficeFile(old), new OfficeFile(now)).notes;
const hard = (list: string[]): string[] => list.filter((l) => l.startsWith("hard"));

describe("so hai danh sách", () => {
  it("lấy được nhiều cặp nhất, đúng thứ tự: đối chiếu với cách tính vét cạn", () => {
    let seed = 7;
    const r = (n: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
    for (let t = 0; t < 300; t++) {
      const [a, b] = [0, 1].map(() => Array.from({ length: r(14) }, () => "abcd"[r(4)]!)) as [string[], string[]];
      const best = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
      for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) best[i]![j] = a[i - 1] === b[j - 1] ? best[i - 1]![j - 1]! + 1 : Math.max(best[i - 1]![j]!, best[i]![j - 1]!);
      const pairs = lcs(a, b, 40)!;
      expect([a.join(""), b.join(""), pairs.length]).toEqual([a.join(""), b.join(""), best[a.length]![b.length]]);
      expect(pairs.every(([i, j], n) => a[i] === b[j] && (!n || (i > pairs[n - 1]![0] && j > pairs[n - 1]![1])))).toBe(true);
    }
    expect(lcs(["a", "b", "c"], ["x", "y", "z"], 3)).toBeUndefined();
  });
});

describe("Word: chữ", () => {
  const doc = (...paras: string[]): Buffer => docx(paras.map((p) => (p.startsWith("<") ? p : wp(p))));
  const TERMS = ["Điều kiện giao hàng", "Giao hàng trong 3 ngày kể từ khi đặt cọc.", "Bảo hành: 24 tháng, đổi mới trong 7 ngày đầu.", "Liên hệ 0903 123 456 để được tư vấn."];

  it("chỉ đổi cách trình bày: kiểu, ngắt đoạn, dấu nháy, dấu ngăn nghìn", () => {
    const old = doc("Báo giá", 'Mẫu "Gia đình" giá 1250000 đồng - đã gồm công lắp...', "Bảo hành: 24 tháng", "Giao tận nơi.");
    const now = docx([wp("Báo giá", { style: "Title" }), wp("Mẫu “Gia đình”  giá 1.250.000 đồng – đã"), wp("gồm công lắp…"), wp("Bảo hành: 24 tháng Giao tận nơi.", { run: "<w:b/>" })]);
    expect(against(old, now)).toEqual([]);
    expect(notes(old, now)).toEqual(["kept: compared 4 pieces of text"]);
    expect(notes(doc("Giá 1250000"), doc("Giá 1.250.000"))).toContain("kept: 1 text with a number written another way, same digits");
  });

  it("phần trăm: mất dấu là đổi nghĩa, thêm dấu cách thì không", () => {
    const [a, b, c] = ["Giảm 8% cho đơn đầu", "Giảm 8 cho đơn đầu", "Giảm 8 % cho đơn đầu"].map((t) => doc(t, LONG)) as [Buffer, Buffer, Buffer];
    expect(hard(against(a, b))).toHaveLength(1);
    expect(hard(against(a, c))).toEqual([]);
  });

  it("tài liệu con, dòng để điền tay: mất thì báo", () => {
    const line = '<w:p><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9000"/></w:tabs></w:pPr><w:r><w:tab/></w:r></w:p>';
    const sub = '<w:p><w:subDoc r:id="rId9"/></w:p>';
    expect(against(doc("Ý kiến khách hàng", line, line, LONG), doc("Ý kiến khách hàng", line, LONG))).toEqual([expect.stringMatching(/^soft \[document\] 1 of 2 fill-in lines gone/)]);
    expect(against(doc(LONG, sub), doc(LONG))).toEqual([expect.stringMatching(/^hard \[document\] 1 of 1 imported part gone/)]);
    expect(against(doc(LONG, line, sub), doc(LONG, line, sub))).toEqual([]);
  });

  it("đổi một con số trong câu: chỉ đúng chỗ đổi", () => {
    const now = [...TERMS];
    now[1] = "Giao hàng trong 5 ngày kể từ khi đặt cọc.";
    expect(against(doc(...TERMS), doc(...now))).toEqual(['hard [paragraph 2] "Giao hàng trong 3 ngày kể từ…" became "Giao hàng trong 5 ngày kể từ…"']);
  });

  it("những thay đổi nhỏ mà đổi nghĩa", () => {
    for (const [a, b] of [["Nặng 1.5 kg một chiếc", "Nặng 15 kg một chiếc"], ["Giảm 5% khi mua sớm", "Giảm 5 khi mua sớm"], ["Nhiệt độ -5 độ là hỏng", "Nhiệt độ 5 độ là hỏng"], ["Áp dụng khi mua ≥ 15 chiếc", "Áp dụng khi mua 15 chiếc"], ["Máy ở 192.168.1.1 trong mạng", "Máy ở 192.168.11 trong mạng"], ["Gọi 0903123456 để hỏi", "Gọi 903123456 để hỏi"], ["Hạn 01/11/2026 là chót", "Hạn 11/01/2026 là chót"]] as const) expect(hard(against(doc(a, LONG), doc(b, LONG))), `${a} → ${b}`).toHaveLength(1);
    // Cùng một điều, viết khác.
    for (const [a, b] of [["Hạn 01/11/2026 là chót", "Hạn 1/11/2026 là chót"], ["Nặng 1,50 kg một chiếc", "Nặng 1,5 kg một chiếc"], ["Từ 3 - 5 ngày là có", "Từ 3–5 ngày là có"], ["Giảm 5 % khi mua sớm", "Giảm 5% khi mua sớm"]] as const) expect(against(doc(a, LONG), doc(b, LONG)), `${a} → ${b}`).toEqual([]);
  });

  it("dấu câu, chữ hoa, số điện thoại viết cách khác: nhắc thôi", () => {
    expect(against(doc("Điều kiện giao hàng:", LONG), doc("Điều kiện giao hàng", LONG))).toEqual([expect.stringMatching(/^soft \[document\] punctuation or spacing changed in 1 place/)]);
    expect(against(doc("Điều kiện giao hàng", LONG), doc("ĐIỀU KIỆN GIAO HÀNG", LONG))).toEqual([expect.stringMatching(/^soft \[document\] capitals changed in 1 place/)]);
    for (const phone of ["0903.123.456", "0903123456"]) expect(against(doc(TERMS[3]!, LONG), doc(`Liên hệ ${phone} để được tư vấn.`, LONG))).toEqual([expect.stringMatching(/^soft .*punctuation or spacing changed/)]);
  });

  it("mất cả đoạn là lỗi cứng; thêm đoạn, đổi chỗ đoạn thì nhắc", () => {
    expect(against(doc(...TERMS, LONG), doc(...TERMS.slice(0, 2), TERMS[3]!, LONG))).toEqual(['hard [paragraph 3 of the original] gone: "Bảo hành: 24 tháng, đổi mới trong 7 ngày đầu."']);
    expect(against(doc(...TERMS), doc(...TERMS, "Cảm ơn quý khách đã xem báo giá này."))).toEqual([expect.stringMatching(/^soft \[document\] 1 addition the original does not have: "Cảm ơn quý khách/)]);
    expect(against(doc(...TERMS), doc(TERMS[2]!, TERMS[0]!, TERMS[1]!, TERMS[3]!))).toEqual([expect.stringMatching(/^soft \[document\] 1 thing moved: "Bảo hành/)]);
  });

  it("một từ trùng với câu mới thêm không làm lời báo lan sang câu đó", () => {
    const now = doc("Giao diện mới của bản này", "Giao hàng trong 5 ngày kể từ khi đặt cọc.", LONG);
    expect(against(doc(TERMS[1]!, LONG), now)).toEqual([expect.stringMatching(/^hard \[paragraph 2\] "Giao hàng trong 3 ngày kể từ…" became "Giao hàng trong 5 ngày kể từ…"$/), expect.stringMatching(/^soft .*1 addition .*"Giao diện mới của bản này"/)]);
  });

  it("đoạn mất và đoạn mới chung vài chữ thường gặp: là một đoạn mất, một đoạn thêm, không phải một đoạn sửa", () => {
    const now = doc(TERMS[0]!, "Đội kỹ thuật đến tận nơi lắp máy trong một buổi khi khách cần.", LONG);
    expect(against(doc(TERMS[0]!, "Thanh toán đủ trong tuần khi nhận máy.", LONG), now)).toEqual([expect.stringMatching(/^hard \[paragraph 2 of the original\] gone: "Thanh toán đủ/), expect.stringMatching(/^soft .*1 addition .*"Đội kỹ thuật đến tận nơi/)]);
  });

  it("nhiều câu cùng một khuôn: câu nào mất, câu nào đổi thì báo đúng câu đó", () => {
    const lot = (n: number, day = 10 + n): string => `Đợt ${n}: giao 20 chiếc vào ngày ${day} tại kho số ${n}.`;
    const old = doc(...[1, 2, 3, 4, 5, 6].map((n) => lot(n)));
    expect(against(old, doc(lot(1), lot(3), lot(4), lot(5, 25), lot(6)))).toEqual(['hard [paragraph 2 of the original] gone: "Đợt 2: giao 20 chiếc vào ngày 12 tại kho số 2."', 'hard [paragraph 4] "…chiếc vào ngày 15 tại kho số…" became "…chiếc vào ngày 25 tại kho số…"']);
  });

  it("một đoạn tách đôi đứng cạnh một đoạn đổi số: chỉ báo chỗ đổi số", () => {
    const [a, b] = ["Máy giữ cơm nóng suốt mười hai giờ, tự ngắt khi cạn nước,", "vỏ thép dày chống gỉ cho bếp ẩm."] as [string, string];
    expect(hard(against(doc(`${a} ${b}`, TERMS[1]!), doc(a, b, "Giao hàng trong 5 ngày kể từ khi đặt cọc.")))).toEqual([expect.stringMatching(/"Giao hàng trong 3 ngày kể từ…" became "Giao hàng trong 5 ngày kể từ…"$/)]);
  });

  it("số gõ tay ở đầu mục: thay bằng số tự động thì được, bỏ hẳn thì nhắc", () => {
    const old = doc("1) Giới thiệu", LONG, "2) Bảng giá", LONG);
    const now = (ppr: string): Buffer => docx([wp("Giới thiệu", { ppr }), wp(LONG), wp("Bảng giá", { ppr }), wp(LONG)], { parts: NUMBERS });
    expect(against(old, now(listed(1)))).toEqual([]);
    expect(against(old, now(""))).toEqual([expect.stringMatching(/^soft \[document\] 2 paragraphs lost or changed the number in front, .*"1\) Giới thiệu"/)]);
    // Dấu chấm tròn không phải số; trỏ tới danh sách không có trong tệp thì Word không vẽ số nào.
    for (const id of [3, 9]) expect(against(old, now(listed(id)))).toEqual([expect.stringMatching(/^soft .* 2 paragraphs lost or changed the number in front/)]);
    // Số tự động của bản gốc mất mà không có số gõ tay thay vào.
    expect(against(now(listed(1)), now(""))).toEqual([expect.stringMatching(/^soft .* 2 paragraphs lost or changed the number in front/)]);
    expect(against(old, doc("1) Giới thiệu", LONG, "3) Bảng giá", LONG))).toEqual([expect.stringMatching(/^soft .* 1 paragraph lost or changed .*"2\) Bảng giá" is now "3\)"$/)]);
  });

  it('"Điều 2." là tên mà chỗ khác gọi tới: thành số tự động thì được, mất hay đổi thì là lỗi', () => {
    const old = doc("Điều 1. Phạm vi", LONG, "Điều 2. Giá bán", LONG);
    const now = (a: string, b: string, ppr = ""): Buffer => docx([wp(a, { ppr }), wp(LONG), wp(b, { ppr }), wp(LONG)], { parts: NUMBERS });
    expect(against(old, now("Phạm vi", "Giá bán", listed(2)))).toEqual([]);
    expect(against(old, now("Phạm vi", "Giá bán"))).toEqual(['hard [paragraph 1] "Điều 1. Phạm vi" lost the "Điều 1." in front', 'hard [paragraph 3] "Điều 2. Giá bán" lost the "Điều 2." in front']);
    expect(against(old, now("Điều 1. Phạm vi", "Điều 3. Giá bán"))).toEqual(['hard [paragraph 3] "Điều 2. Giá bán" is now "Điều 3."']);
  });

  it("chữ bị ẩn đi là mất với người đọc; chữ đang ẩn thì phải còn ẩn", () => {
    const at = (run: string): Buffer => docx(TERMS.map((t, i) => wp(t, i === 2 && run ? { run } : {})));
    expect(against(at(""), at("<w:vanish/>"))).toEqual([expect.stringMatching(/^hard .*gone: "Bảo hành/), expect.stringMatching(/^soft .*1 hidden text/)]);
    expect(hard(against(at("<w:vanish/>"), at("")))).toEqual([expect.stringMatching(/^hard \[document\] 1 of 1 hidden text gone: "Bảo hành/)]);
    expect(against(at("<w:vanish/>"), at("<w:vanish/><w:b/>"))).toEqual([]);
  });

  it("giá cũ gạch ngang, số mũ: bỏ định dạng là đổi nghĩa, đổi cách gạch thì không", () => {
    const at = (text: string, run?: string): Buffer => docx([wp("Giá bán"), wp(text, run ? { run } : {}), wp(LONG)]);
    expect(against(at("1.500.000 đ", "<w:strike/>"), at("1.500.000 đ"))).toEqual(['hard [document] 1 of 1 struck-out text gone: "1.500.000 đ"']);
    expect(against(at("1.500.000 đ", "<w:strike/>"), at("1.500.000 đ", "<w:dstrike/><w:b/>"))).toEqual([]);
    expect(against(at("2", '<w:vertAlign w:val="superscript"/>'), at("2"))).toEqual(['soft [document] 1 of 1 raised or lowered figure gone: "2"']);
    expect(against(at("TM", '<w:vertAlign w:val="superscript"/>'), at("TM"))).toEqual([]);
  });

  it("số tiền âm viết trong ngoặc hay có dấu trừ: mất dấu là lỗi, đổi cách viết thì không", () => {
    const at = (v: string): Buffer => doc("Lãi gộp", v, LONG);
    for (const v of ["(350.000.000)", "- 350.000.000 đ", "350.000.000-"]) expect([v, against(at(v), at(v.replace(/[-() ]/g, ""))).filter((l) => l.startsWith("hard")).length]).toEqual([v, 1]);
    expect(against(at("(350.000.000)"), at("-350.000.000"))).toEqual([]);
    // "(3)", "- Nồi 3 lít" không phải số âm.
    expect(against(at("(3)"), at("3"))).toEqual([expect.stringMatching(/^soft .*punctuation/)]);
    expect(against(at("- Nồi cơm 3 lít"), at("• Nồi cơm 3 lít"))).toEqual([]);
  });

  it("chữ trong SmartArt, chữ mờ sau trang", () => {
    const D = "http://schemas.openxmlformats.org/drawingml/2006/diagram";
    const chart = `<w:p><w:r><w:drawing><wp:inline><a:graphic><a:graphicData uri="${D}"><dgm:relIds xmlns:dgm="${D}" r:dm="rId50"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    const smart = (...names: string[]): Buffer => docx([wp(LONG), chart], { parts: {
      "word/_rels/document.xml.rels": rels([["rId1", "styles", "styles.xml"], ["rId50", "diagramData", "diagrams/data1.xml"]]),
      "word/diagrams/data1.xml": `<dgm:dataModel xmlns:dgm="${D}" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><dgm:ptLst>${names.map((n) => `<dgm:pt><dgm:t><a:p><a:r><a:t>${n}</a:t></a:r></a:p></dgm:t></dgm:pt>`).join("")}</dgm:ptLst></dgm:dataModel>`,
    } });
    expect(against(smart("Giám đốc", "Kho"), smart("Giám đốc", "Kho"))).toEqual([]);
    expect(against(smart("Giám đốc", "Kho"), smart("Giám đốc"))).toEqual(['hard [SmartArt of the original] gone: "Kho"']);
    expect(against(smart("Giám đốc", "Kho"), doc(LONG, "Giám đốc", "Kho"))).toEqual([]);
    const draft = (t: string): string => `<w:p><w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml"><v:textpath string="${t}"/></v:shape></w:pict></w:r></w:p>`;
    expect(against(doc(LONG, draft("BẢN NHÁP")), doc(LONG))).toEqual(['hard [a watermark or WordArt of the original] gone: "BẢN NHÁP"']);
  });

  it("mục lục gõ tay thay bằng mục lục thật; mục không có trong bài thì vẫn là mất", () => {
    const toc = '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> TOC \\o "1-3" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>…</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
    const body = [wp("Giới thiệu", { style: "Heading1" }), wp(LONG), wp("Bảng giá", { style: "Heading1" }), wp(LONG)];
    const typed = (...lines: string[]): Buffer => doc(...lines, ...body);
    const old = typed("Giới thiệu ........ 2", "Bảng giá\t5");
    expect(hard(against(old, doc(toc, ...body)))).toEqual([]);
    expect(notes(old, doc(toc, ...body))).toContain("kept: 2 typed lines now made by the slide master, a slide number or a table of contents");
    expect(hard(against(old, doc(...body)))).toHaveLength(2);
    expect(hard(against(typed("Phụ lục giá sỉ ........ 9"), doc(toc, ...body)))).toEqual([expect.stringMatching(/gone: "Phụ lục giá sỉ/)]);
  });

  it("số trang và mục lục là chữ máy sinh; các trường khác thì không", () => {
    const fld = (code: string, shown: string): string => `<w:p><w:r><w:t>Trang </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${shown}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;
    expect(against(doc(LONG, fld("PAGE", "3")), doc(LONG, fld("PAGE", "7")))).toEqual([]);
    expect(against(doc(LONG, fld("MERGEFIELD TenKhach", "An")), doc(LONG, fld("MERGEFIELD TenKhach", "Bình")))).toEqual([expect.stringMatching(/^hard/)]);
    expect(against(doc(LONG, fld("MERGEFIELD TenKhach", "An")), doc(LONG, "Trang An"))).toEqual(["hard [document] 1 of 1 field gone: MERGEFIELD TenKhach"]);
    expect(against(doc(LONG, fld('TOC \\o "1-3"', "Giới thiệu 1")), doc(LONG, "Trang"))).toEqual(["hard [document] 1 of 1 table of contents gone: the field that builds it"]);
  });
});

describe("Word: bảng", () => {
  const HEAD = ["Tên hàng", "SL", "Đơn giá", "Thành tiền"];
  const ROWS = [["Nồi cơm điện 3 lít", "2", "1250000", "2500000"], ["Lòng nồi", "3", "320000", "960000"], ["Dây nguồn", "1", "3150000", "3150000"], ["Cộng", "", "", "6610000"]];
  const doc = (rows: string[][], ...more: string[]): Buffer => docx([wp("Báo giá", { style: "Title" }), wtable(rows.map((r, i) => wrow(r, { header: !i, bold: !i }))), ...more]);
  const set = (r: number, c: number, v: string): string[][] => ROWS.map((row, i) => row.map((x, j) => (i === r && j === c ? v : x)));
  const old = doc([HEAD, ...ROWS]);

  it("viết lại dấu ngăn nghìn, thêm cột số thứ tự, thêm hàng: vẫn đủ", () => {
    const dots = ROWS.map((r) => r.map((x) => (/^\d{6,}$/.test(x) ? Number(x).toLocaleString("vi-VN") : x)));
    expect(against(old, doc([HEAD, ...dots]))).toEqual([]);
    expect(against(old, doc([["STT", ...HEAD], ...dots.map((r, i) => [i < 3 ? String(i + 1) : "", ...r])]))).toEqual([expect.stringMatching(/^soft \[document\] 4 additions .*"STT"/)]);
    expect(hard(against(old, doc([HEAD, ...ROWS.slice(0, 3), ["Vận chuyển", "", "", "0"], ROWS[3]!])))).toEqual([]);
  });

  it("đổi một con số: nói đúng hàng, đúng cột", () => {
    expect(against(old, doc([HEAD, ...set(2, 3, "3.510.000")]))).toEqual(['hard [table 1, row 4, column 4] "3150000" became "3.510.000"']);
  });

  it("số nhảy sang hàng khác, cột khác là sai nghĩa dù không mất chữ nào", () => {
    const swapped = set(0, 1, "3").map((r, i) => (i === 1 ? r.map((x, j) => (j === 1 ? "2" : x)) : r));
    expect(hard(against(old, doc([HEAD, ...swapped])))).toHaveLength(2);
    const price = (a: string, b: string): Buffer => doc([["Tên", "Giá"], ["Nồi", a], ["Chảo", b], ["Ấm", "250.000"]]);
    expect(against(price("510.000", "730.000"), price("730.000", "510.000"))).toEqual(['hard [table 1, row 2, column 2] "510.000" became "730.000"', 'hard [table 1, row 3, column 2] "730.000" became "510.000"']);
    const slid = ROWS.map((r, i) => (i === 3 ? ["Cộng", "", "6610000", ""] : r));
    expect(against(old, doc([HEAD, ...slid]))).toEqual([expect.stringMatching(/^hard \[table 1, row 5, column 3\] "6610000" is no longer next to the values it stood with/)]);
  });

  it("mất một hàng; đổi thứ tự hàng; tách làm hai bảng", () => {
    expect(hard(against(old, doc([HEAD, ROWS[0]!, ROWS[2]!, ROWS[3]!]))).length).toBeGreaterThan(0);
    expect(against(old, doc([HEAD, ROWS[1]!, ROWS[0]!, ROWS[2]!, ROWS[3]!]))).toEqual(["soft [table 1] the rows are in another order than in the original"]);
    const two = docx([wp("Báo giá", { style: "Title" }), wtable([wrow(HEAD), ...ROWS.slice(0, 3).map((r) => wrow(r))]), wp(""), wtable([wrow(["Ghi chú", "SL", "Đơn giá", "Thành tiền"]), wrow(ROWS[3]!)])]);
    expect(hard(against(old, two))).toEqual([]);
  });

  it("đoạn văn đưa vào ô bảng, ô gộp chứa chữ của các ô giống nhau: không mất", () => {
    const info = ["Khách hàng: Cửa hàng A", "Địa chỉ: 12 phố Thử", "Hiệu lực: 15 ngày"];
    const card = wtable(info.map((t) => wrow(t.split(": "))));
    expect(hard(against(doc([HEAD, ...ROWS], ...info.map((t) => wp(t))), doc([HEAD, ...ROWS], card)))).toEqual([]);
    const cat = (merge: boolean): string => wtable([wrow(["Nhóm", "Tên"]), ...["Nồi", "Chảo", "Ấm"].map((n, i) => `<w:tr><w:tc><w:tcPr>${merge ? `<w:vMerge${i ? "" : ' w:val="restart"'}/>` : ""}</w:tcPr>${wp(merge && i ? "" : "Đồ bếp")}</w:tc><w:tc>${wp(n)}</w:tc></w:tr>`)]);
    expect(against(docx([cat(false)]), docx([cat(true)]))).toEqual([]);
  });

  it("đơn vị dời từ ô lên tên cột thì vẫn đủ; bỏ hẳn, hay đổi sang đơn vị khác, thì là lỗi", () => {
    const t = (head: string, unit: string): Buffer => doc([["Tên hàng", head], ["Nồi", `350.000${unit}`], ["Chảo", `95.000${unit}`]]);
    const old = t("Đơn giá", " đ");
    expect(hard(against(old, t("Đơn giá (đ)", "")))).toEqual([]);
    expect(notes(old, t("Đơn giá (VNĐ)", ""))).toContain("kept: 2 units moved from the cells to the column heading");
    expect(hard(against(old, t("Đơn giá", "")))).toHaveLength(2);
    expect(hard(against(old, t("Đơn giá (nghìn đ)", "")))).toHaveLength(2);
    expect(hard(against(old, t("Đơn giá (USD)", "")))).toHaveLength(2);
  });

  it("bảng xáo hết hàng cột thì nói một câu, không kể từng ô", () => {
    const flipped = HEAD.map((_, c) => [HEAD, ...ROWS].map((r) => r[c]!));
    expect(hard(against(old, doc(flipped)))).toEqual([expect.stringMatching(/^hard \[table 1\] rearranged: only \d+ of 18 values/)]);
  });
});

describe("Word: thứ không phải chữ", () => {
  const link = (id: string): string => `<w:p><w:hyperlink r:id="${id}"><w:r><w:t>Xem thêm</w:t></w:r></w:hyperlink></w:p>`;
  const withLink = (id: string): Buffer => docx([...WORD_BODY, link(id)], { parts: { "word/_rels/document.xml.rels": rels([["rId1", "styles", "styles.xml"], ["rId9", "image", "media/anh.png"], ["rId20", "hyperlink", 'https://vi-du.vn/a" TargetMode="External'], ["rId21", "hyperlink", 'https://vi-du.vn/b" TargetMode="External']]) } });
  it("liên kết trỏ sang chỗ khác", () => {
    expect(against(withLink("rId20"), withLink("rId20"))).toEqual([]);
    expect(against(withLink("rId20"), withLink("rId21"))).toEqual(["hard [document] 1 of 1 link gone: https://vi-du.vn/a; 1 link not in the original: https://vi-du.vn/b"]);
  });

  it("ảnh mất, ảnh bị thay", () => {
    expect(against(docx(), docx(WORD_BODY.filter((b) => !b.includes("<w:drawing>"))))).toEqual([expect.stringMatching(/^hard \[document\] 1 of 1 picture gone: in the text \(anh\.png\)$/)]);
    expect(against(docx(), docx(WORD_BODY, { parts: { "word/media/anh.png": png(20, 20, [200, 0, 0]) } }))).toEqual([expect.stringMatching(/^hard .*1 of 1 picture gone.*only resized or compressed/)]);
    expect(against(docx(), docx([picture("Nồi cơm điện"), ...WORD_BODY.filter((b) => !b.includes("<w:drawing>"))]))).toEqual([]);
  });

  it("chỗ sửa đang theo dõi, bình luận, đầu trang, chú thích chân trang", () => {
    const del = "<w:p><w:r><w:t>Giá đã gồm thuế</w:t></w:r><w:del w:id=\"1\" w:author=\"A\"><w:r><w:delText> 8%</w:delText></w:r></w:del></w:p>";
    expect(against(docx([del]), docx([wp("Giá đã gồm thuế")]))).toEqual(['hard [document] 1 of 1 tracked change gone: deleted "8%"']);
    const extra = (type: string, xml: string, body: string[] = WORD_BODY): Buffer => docx(body, { parts: { [`word/${type}.xml`]: xml, "word/_rels/document.xml.rels": rels([["rId1", "styles", "styles.xml"], ["rId9", "image", "media/anh.png"], ["rId30", type.replace(/\d/, ""), `${type}.xml`]]) } });
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const mark = (tag: string, id: number): string[] => [...WORD_BODY, `<w:p><w:r><w:t>Xem thêm.</w:t></w:r><w:r><w:${tag} w:id="${id}"/></w:r></w:p>`];
    const bare = [...WORD_BODY, wp("Xem thêm.")];
    const comment = (t: string, body = mark("commentReference", 0)): Buffer => extra("comments", `<w:comments ${W}><w:comment w:id="0">${wp(t)}</w:comment></w:comments>`, body);
    // Phần bình luận còn trong gói mà bài không còn dấu dẫn tới nó thì người đọc cũng không thấy.
    expect([docx(mark("commentReference", 0)), docx(bare), comment("Hỏi lại giá", bare), comment("Hỏi lại giá")].map((b) => against(comment("Hỏi lại giá"), b))).toEqual([...Array<string[]>(3).fill(['hard [document] 1 of 1 comment gone: "Hỏi lại giá"']), []]);
    const head = (t: string): Buffer => extra("header1", `<w:hdr ${W}>${wp(t)}</w:hdr>`, [...WORD_BODY, '<w:p><w:pPr><w:sectPr><w:headerReference w:type="default" r:id="rId30"/></w:sectPr></w:pPr></w:p>']);
    expect(hard(against(head("Công ty Ví Dụ, mã số 0100"), head("Công ty Ví Dụ, mã số 0101")))).toEqual([expect.stringMatching(/^hard \[header\] .*0100.* became .*0101/)]);
    const foot = (t: string, body = mark("footnoteReference", 1)): Buffer => extra("footnotes", `<w:footnotes ${W}><w:footnote w:type="separator" w:id="-1">${wp("")}</w:footnote><w:footnote w:id="1">${wp(t)}</w:footnote></w:footnotes>`, body);
    expect([docx(bare), foot("Giá chưa gồm vận chuyển", bare), foot("Giá chưa gồm vận chuyển")].map((b) => against(foot("Giá chưa gồm vận chuyển"), b))).toEqual([...Array<string[]>(2).fill(['hard [footnote 1 of the original] gone: "Giá chưa gồm vận chuyển"']), []]);
  });
});

describe("PowerPoint", () => {
  const NOTES = (t: string): Record<string, string> => ({
    "ppt/slides/_rels/slide1.xml.rels": rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "image", "../media/anh.png"], ["rId5", "notesSlide", "../notesSlides/notesSlide1.xml"]]),
    "ppt/notesSlides/notesSlide1.xml": `<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree>${pbox("Ghi chú", prun(t), { ph: 'type="body"' })}</p:spTree></p:cSld></p:notes>`,
  });

  it("đổi thứ tự khung trong slide thì không sao; dời sang slide khác thì nhắc; mất thì báo", () => {
    const [a, b] = [pbox("A", prun("Đủ ba giờ mà mặt cơm không khô")), pbox("B", prun("Tốn chưa tới một số điện"))];
    const old = pptx([TITLE("Giữ cơm nóng") + a + b, TITLE("Ba dòng máy")]);
    expect(against(old, pptx([b + a + TITLE("Giữ cơm nóng"), TITLE("Ba dòng máy")]))).toEqual([]);
    expect(against(old, pptx([TITLE("Giữ cơm nóng") + a, TITLE("Ba dòng máy") + b]))).toEqual([expect.stringMatching(/^soft \[document\] 1 thing moved: "Tốn chưa tới một số điện" from slide 1 · B to slide 2/)]);
    expect(against(old, pptx([TITLE("Giữ cơm nóng") + a, TITLE("Ba dòng máy")]))).toEqual(['hard [slide 1 · B of the original] gone: "Tốn chưa tới một số điện"']);
  });

  it("lời người thuyết trình, slide bị ẩn, bảng", () => {
    expect(against(pptx(SLIDES, { parts: NOTES("Nhớ nói về bảo hành") }), pptx())).toEqual(['hard [slide 1 · speaker notes of the original] gone: "Nhớ nói về bảo hành"']);
    expect(against(pptx(), pptx(SLIDES, { attrs: ["", ' show="0"'] }))).toEqual(["hard [document] 1 hidden slide not in the original: slide 2"]);
    const t = (v: string): Buffer => pptx([TITLE("Bảng giá") + ptable([1, 2, 10, 2], [["Dòng máy", "Giá"], ["Nhỏ", "890.000"], ["Vừa", v]])]);
    expect([against(t("1.250.000"), t("1250000")), against(t("1.250.000"), t("1.520.000"))]).toEqual([[], ['hard [slide 1 · Bảng, row 3, column 2] "1.250.000" became "1.520.000"']]);
  });

  it("logo dời từ slide vào trang chủ thì không mất", () => {
    const old = pptx([TITLE("Giữ cơm nóng") + ppic("Logo", [0.2, 0.2, 1, 1], "Logo")]);
    const master = { "ppt/slideMasters/_rels/slideMaster1.xml.rels": rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "image", "../media/anh.png"], ["rId3", "theme", "../theme/theme1.xml"]]) };
    expect(against(old, pptx([TITLE("Giữ cơm nóng")], { layout: LAYOUT + ppic("Logo", [0.2, 0.2, 1, 1], "Logo"), parts: master }))).toEqual([]);
    expect(against(old, pptx([TITLE("Giữ cơm nóng")]))).toEqual([expect.stringMatching(/^hard .*1 of 1 picture gone: on slide 1/)]);
  });

  it("chân trang và số trang gõ tay ở từng slide dời lên trang chủ thì vẫn đủ; trang chủ ghi chữ khác thì là mất", () => {
    const foot = "Công ty Ví Dụ, hotline 1900 0000";
    const deck = (typed: boolean, master = "", num = typed): Buffer => pptx(["Giữ cơm nóng", "Ba dòng máy"].map((t, i) => TITLE(t) + (typed ? pbox("Chân", prun(foot)) : "") + (num ? pbox("Số", prun(String(i + 1))) : pbox("Số", '<a:p><a:fld id="{1}" type="slidenum"><a:t>9</a:t></a:fld></a:p>', { ph: 'type="sldNum"' }))), { layout: LAYOUT + (master ? pbox("Chân", prun(master)) : "") });
    expect(against(deck(true), deck(false, foot))).toEqual([]);
    expect(hard(against(deck(true), deck(false, "Công ty Ví Dụ, hotline 1900 0001")))).toHaveLength(2);
    expect(hard(against(deck(true), deck(false, foot, true)))).toEqual([]);
    // Chữ của trang chủ mất thì nhắc: đổi mẫu là chuyện thường, nhưng phải có người biết.
    expect(against(deck(false, foot), deck(false))).toEqual([expect.stringMatching(/^soft \[slide master\] no longer behind the slides: "Công ty Ví Dụ, hotline 1900 0000"/)]);
  });

  it("giá cũ gạch ngang trên slide", () => {
    const at = (attrs: string): Buffer => pptx([TITLE("Giá mới") + pbox("Giá", prun("1.500.000 đ", attrs))]);
    expect(against(at('strike="sngStrike"'), at('b="1"'))).toEqual(['hard [document] 1 of 1 struck-out text gone: "1.500.000 đ" on slide 1']);
    expect(against(at('strike="sngStrike"'), at('strike="dblStrike" b="1"'))).toEqual([]);
    expect(against(at('strike="noStrike"'), at(""))).toEqual([]);
  });

  it("con số rời nhãn của nó: đổi thứ tự trong khung, hay sang khung có nhãn khác", () => {
    const list = (...t: string[]): string => pbox("Giá", t.map((x) => prun(x)).join(""));
    const old = pptx([TITLE("Bảng giá") + list("Nồi 1 lít", "890.000 đ", "Nồi 3 lít", "1.250.000 đ")]);
    expect(against(old, pptx([TITLE("Bảng giá") + list("Nồi 1 lít", "1.250.000 đ", "Nồi 3 lít", "890.000 đ")]))).toEqual([expect.stringMatching(/^soft \[document\] \d things? moved: .*no longer after the text it stood with in slide 1 · Giá/)]);
    const card = (name: string, a: string, b: string): string => pbox(name, prun(a) + prun(b));
    const cards = pptx([TITLE("Kết quả") + card("Một", "Doanh thu", "12,4 tỷ") + card("Hai", "Lợi nhuận", "1,8 tỷ")]);
    expect(against(cards, pptx([TITLE("Kết quả") + card("Một", "Doanh thu", "1,8 tỷ") + card("Hai", "Lợi nhuận", "12,4 tỷ")]))).toEqual([expect.stringMatching(/^soft .*2 things moved: /)]);
    // Đổi chỗ cả thẻ, hay tách nhãn và số thành hai khung: vẫn đi cùng nhau.
    expect(against(cards, pptx([TITLE("Kết quả") + card("Hai", "Lợi nhuận", "1,8 tỷ") + card("Một", "Doanh thu", "12,4 tỷ")]))).toEqual([]);
    expect(against(cards, pptx([TITLE("Kết quả") + pbox("A", prun("Doanh thu")) + pbox("B", prun("12,4 tỷ")) + pbox("C", prun("Lợi nhuận")) + pbox("D", prun("1,8 tỷ"))]))).toEqual([]);
  });

  it("biểu đồ là các con số của nó: đổi màu thì không sao, đổi số thì báo", () => {
    const C = "http://schemas.openxmlformats.org/drawingml/2006/chart";
    const deck = (v: string, look = ""): Buffer => pptx([TITLE("Doanh số") + `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="9" name="Biểu đồ"/></p:nvGraphicFramePr><a:graphic><a:graphicData uri="${C}"><c:chart xmlns:c="${C}" r:id="rId7"/></a:graphicData></a:graphic></p:graphicFrame>`], { parts: {
      "ppt/slides/_rels/slide1.xml.rels": rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId7", "chart", "../charts/chart1.xml"]]),
      "ppt/charts/chart1.xml": `<c:chartSpace xmlns:c="${C}"><c:chart><c:plotArea><c:barChart><c:ser>${look}<c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>Quý 4</c:v></c:pt></c:strCache></c:strRef></c:tx><c:val><c:numRef><c:numCache><c:pt idx="0"><c:v>12</c:v></c:pt><c:pt idx="1"><c:v>${v}</c:v></c:pt></c:numCache></c:numRef></c:val></c:ser></c:barChart></c:plotArea></c:chart></c:chartSpace>`,
    } });
    expect(against(deck("30"), deck("30.0", '<c:spPr/>'))).toEqual([]);
    // Xoá khung biểu đồ mà quan hệ và tệp biểu đồ còn trong gói; đổi đơn vị ở tên trục.
    expect(against(deck("30"), tweak(deck("30"), "ppt/slides/slide1.xml", /<p:graphicFrame>.*<\/p:graphicFrame>/, ""))).toEqual([expect.stringMatching(/^hard \[document\] 1 of 1 chart gone/)]);
    const axis = (t: string): Buffer => tweak(deck("30"), "ppt/charts/chart1.xml", "</c:plotArea>", `<c:valAx><c:title><c:tx><c:rich><a:p xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:r><a:t>${t}</a:t></a:r></a:p></c:rich></c:tx></c:title></c:valAx></c:plotArea>`);
    expect(against(axis("triệu đồng"), axis("tỷ đồng"))).toEqual([expect.stringMatching(/^hard \[document\] 1 of 1 chart or axis title gone: "triệu đồng"/)]);
    expect(against(axis("triệu đồng"), axis("Triệu đồng"))).toEqual([]);
    expect(against(deck("30"), deck("45"))).toEqual([expect.stringMatching(/^hard \[document\] 1 of 1 chart gone: on slide 1 "Quý 4".*whose numbers changed/)]);
  });
});

describe("Excel", () => {
  const N = (v: number): V => ({ v, s: 2 });
  const F = (f: string, v?: number): V => ({ f, s: 2, ...(v === undefined ? {} : { v }) });
  const ROWS: V[][] = [["Mặt hàng", "SL", "Đơn giá", "Thành tiền"], ["Nồi", 2, N(1250000), F("B2*C2", 2500000)], ["Lòng nồi", 3, N(320000), F("B3*C3", 960000)], ["Dây", 1, N(90000), F("B4*C4", 90000)], ["Cộng", undefined, undefined, F("SUM(D2:D4)", 3550000)]];
  const book = (rows: V[][] = ROWS, o: { name?: string; before?: string; after?: string } = {}): Buffer => xlsx([{ rows, widths: [20, 10, 14, 14], ...o }]);
  const set = (r: number, c: number, v: V): V[][] => ROWS.map((row, i) => row.map((x, j) => (i === r && j === c ? v : x)));

  it("đổi định dạng, chữ thành số, xoá số đã tính sẵn: vẫn đủ", () => {
    expect(against(book(), book(ROWS.map((r) => r.map((c): V => (typeof c === "object" && "f" in c ? { f: c.f, s: 1 } : c)))))).toEqual([]);
    const text = book([["Ngày", "Số tiền"], ["01/11/2026", "1.250.000"], ["02/11/2026", "980.000"]]);
    const nums = (d: number): Buffer => book([["Ngày", "Số tiền"], [{ v: d, s: 3 }, N(1250000)], [{ v: 46328, s: 3 }, N(980000)]]);
    expect(against(text, nums(46327))).toEqual([]);
    expect(notes(text, nums(46327))).toContain("kept: 4 cells went from text to a number or a date, same digits");
    expect(against(text, nums(46320))).toEqual(['hard [Doanh thu!A2] "01/11/2026" became 25 Oct 2026']);
  });

  it("xoá hàng, xoá cột: nói là mất hàng, mất cột, không nói ô này thành ô kia", () => {
    const rows = (skip: number[], cut = 9): V[][] => [["Ngày", "Khách", "Tiền", "Ghi chú"], ...Array.from({ length: 12 }, (_, i): V[] => [{ v: 46327 + i, s: 3 }, `Khách ${i % 3}`, { v: 1000 + i * 7, s: 2 }, `Ghi chú ${i}`]).filter((_, i) => !skip.includes(i))].map((r) => r.filter((_, c) => c !== cut));
    const old = xlsx([{ rows: rows([]) }]);
    expect(against(old, xlsx([{ rows: rows([4, 5, 6, 9]) }]))).toEqual([
      'hard [Doanh thu] rows 6 to 8 of the original are gone: 5 Nov 2026, "Khách 1", 1028, "Ghi chú 4", …',
      'hard [Doanh thu] row 11 of the original is gone: 10 Nov 2026, "Khách 0", 1063, "Ghi chú 9"',
    ]);
    expect(against(old, xlsx([{ rows: rows([], 1) }]))).toEqual(['hard [Doanh thu] column B of the original is gone: 13 cells, "Khách", "Khách 0", "Khách 1" and 10 more']);
    // Ngay cạnh đó: chỉ sửa một ô thì vẫn là một ô đổi, không phải mất hàng.
    const one = rows([]);
    one[5]![3] = "Khác hẳn";
    expect(against(old, xlsx([{ rows: one }]))).toEqual(['hard [Doanh thu!D6] "Ghi chú 4" became "Khác hẳn"']);
  });

  it("chữ thành số: đúng nghĩa thì thôi; hai nghĩa thì hỏi; sai nghĩa, mất đơn vị, mất chữ số thì là lỗi", () => {
    const S1 = "xl/worksheets/sheet1.xml";
    const col = (head: string, ...list: V[]): Buffer => xlsx([{ rows: [["Tên hàng", head], ...list.map((v, i): V[] => [`Món ${i + 1}`, v])] }]);
    /** Bản gốc có các ô chữ, bản mới có các số; kiểu ô 2 là #,##0. */
    const from = (head: string, text: string[], nums: number[], s = 2, code?: string): string[] => {
      const styled = (b: Buffer): Buffer => (code === undefined ? b : tweak(b, "xl/styles.xml", /formatCode="[^"]*"/, `formatCode="${code.replace(/"/g, "&quot;")}"`));
      return against(styled(col(head, ...text)), styled(col(head, ...nums.map((v): V => ({ v, s })))));
    };
    expect(from("Đơn giá (đ)", ["350.000", "95.000"], [350_000, 95_000])).toEqual([]);
    expect(from("Đơn giá", ["350.000", "95.000"], [350_000, 95_000])).toEqual([expect.stringMatching(/^soft \[document\] 2 values that can be read two ways now have one meaning, so ask whoever knows the data: Doanh thu!B2 "350\.000" became 350000/)]);
    expect(from("Đơn giá", ["350.000"], [350])).toEqual([expect.stringMatching(/^hard .*"350\.000" became 350: an amount written that way is normally in thousands/)]);
    expect(from("Cân nặng", ["0.375", "1.250"], [0.375, 1250], 0)).toEqual([expect.stringMatching(/^hard \[Doanh thu!B3\] "1\.250" became 1250, but the rest of its column is written the other way round$/)]);
    expect(from("Số dư (đ)", ["500.000-", "1.200.000"], [500_000, 1_200_000])).toEqual([expect.stringMatching(/^hard \[Doanh thu!B2\] "500\.000-" became 500000$/)]);
    expect(from("Số dư (đ)", ["(3)"], [-3])).toEqual([expect.stringMatching(/^soft .*1 value that can be read two ways/)]);
    // Đơn vị nằm ở tên cột, hay ở mã định dạng, thì vẫn còn; không nằm ở đâu là mất.
    expect(from("Cân nặng (kg)", ["12 kg"], [12])).toEqual([]);
    expect(from("Cân nặng", ["12 kg"], [12])).toEqual([expect.stringMatching(/^hard .*"kg" is not shown any more/)]);
    expect(from("Cân nặng", ["12 kg"], [12], 5, '0 "kg"')).toEqual([]);
    expect(from("Số tiền", ["25.000.000 đ"], [25_000_000], 5, '"$"#,##0')).toEqual([expect.stringMatching(/^hard .*now shown with the currency \$, which the original does not say/)]);
    expect(from("Giá (nghìn đồng)", ["12.500.000"], [12_500_000], 5, "#,##0,")).toEqual([expect.stringMatching(/^hard .*"12\.500\.000" is now shown as 12500: the number format cuts it/)]);
    // Ngày hai nghĩa: ngày khác trong cột cho biết cột viết theo lối nào.
    const days = (a: number, ...rest: [string, number][]): string[] => from("Ngày giao", ["03/04/2026", ...rest.map((r) => r[0])], [a, ...rest.map((r) => r[1])], 3);
    expect(days(46115, ["25/12/2026", 46381])).toEqual([]);
    expect(days(46085, ["25/12/2026", 46381])).toEqual([expect.stringMatching(/^hard .*"03\/04\/2026" became 4 Mar 2026, but the rest of its column is written the other way round/)]);
    expect(days(46085, ["12/25/2026", 46381])).toEqual([]);
    // Cột ghi "nghìn đồng" thì "1.250" có thể là 1,25 nghìn: tên cột không nói thay được.
    expect(from("Giá (1.000 VNĐ)", ["1.250"], [1250])).toEqual([expect.stringMatching(/^soft .*1 value that can be read two ways/)]);
    // Hàng tiêu đề của bảng Excel chỉ nhận chữ.
    const head = (v: V): Buffer => xlsx([{ rows: [["Tên hàng", v], ["A", { v: 5, s: 2 }]] }], { sheetRels: rels([["rId1", "table", "../tables/table1.xml"]]), parts: { "xl/tables/table1.xml": '<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="1" displayName="B1" ref="A1:B2"><tableColumns count="2"><tableColumn id="1" name="Tên hàng"/><tableColumn id="2" name="2025"/></tableColumns></table>' } });
    expect(against(head("2025"), head({ v: 2025, s: 1 }))).toEqual([expect.stringMatching(/^hard .*"2025" became 2025 in the heading row of a table/)]);
    // Số tài khoản, mã hàng là chữ.
    expect(from("Số TK", ["123 456 789"], [123_456_789])).toEqual([expect.stringMatching(/^hard .*in a column of codes/)]);
    expect(from("Mã hàng", ["4501"], [4501], 0)).toEqual([expect.stringMatching(/^soft .*in a column of codes/)]);
    // Số không ở đầu, chữ số thứ mười sáu: mất chữ số thật, cột tên gì cũng vậy.
    expect(from("Liên hệ", ["0903123456"], [903_123_456], 0)).toEqual([expect.stringMatching(/^hard .*"0903123456" became 903123456: the zeros in front are gone, so keep it as text$/)]);
    expect(from("Số tiền", ["0903123456"], [903_123_456], 0)).toEqual([expect.stringMatching(/^hard .*the zeros in front are gone/)]);
    expect(from("Liên hệ", ["0903123456"], [903_123_456], 5, "0000000000")).toEqual([]);
    expect(from("Số lượng", ["02", "15"], [2, 15], 0)).toEqual([]);
    expect(from("Nhóm", ["02", "15"], [2, 15], 0)).toEqual([expect.stringMatching(/^hard \[Doanh thu!B2\] "02" became 2: the zeros in front are gone/)]);
    expect(from("Giao dịch", ["12345678901234567"], [12_345_678_901_234_568], 0)).toEqual([expect.stringMatching(/^hard .*Excel keeps 15 digits of a number, and this one had more/)]);
    // Chú thích dính vào số.
    const note = tweak(col("Đơn giá", "121"), S1, "<is><t>121</t></is>", '<is><r><t>12</t></r><r><rPr><vertAlign val="superscript"/></rPr><t>1</t></r></is>');
    expect(against(note, col("Đơn giá", { v: 121, s: 2 }))).toEqual([expect.stringMatching(/^hard .*more than one format inside/)]);
  });

  it("chữ thành số mà có công thức dựa vào chữ, và kết quả công thức đổi: nhắc người xem lại", () => {
    const rows = (a: V, b: V, v: number): V[][] => [["Số lượng", "Đếm"], [a, { f: 'COUNTIF(A2:A3,"5*")', v }], [b]];
    const list = against(xlsx([{ rows: rows("5", "52", 2) }]), xlsx([{ rows: rows(5, 52, 0) }]));
    expect(list).toEqual([expect.stringMatching(/^soft \[Doanh thu!A\] 2 text values are numbers now, and the formula in Doanh thu!B2 may have depended on the text/), expect.stringMatching(/^soft .*1 formula gives another result than in the original: Doanh thu!B2 .* gave 2, now 0/)]);
  });

  it("số còn đó mà mã định dạng giấu đi, chia bớt, hay làm lộ số đang giấu", () => {
    const at = (v: number, code: string): Buffer => xlsx([{ rows: [["Tên", "Số"], ["A", { v, s: 5 }]] }], { red: code });
    const list = (v: number, was: string, now: string): string[] => against(at(v, was), at(v, now));
    expect(list(1_250_000, "0", "#,##0")).toEqual([]);
    expect(list(0.08333, "General", "0.0%")).toEqual([]);
    expect(list(1_250_000, "#,##0", "#,##0,")).toEqual([expect.stringMatching(/^soft .*the same but shown with fewer digits: Doanh thu!B2 1250000 is shown as 1250/)]);
    expect(list(0.4, "0.0", "0")).toEqual([expect.stringMatching(/^soft .*0\.4 is shown as 0/)]);
    expect(list(1200, "#,##0", ";;;")).toEqual([expect.stringMatching(/^hard .*1200 is still in the cell, but its number format shows nothing/)]);
    expect(list(1200, ";;;", "#,##0")).toEqual([expect.stringMatching(/^hard .*hidden by its number format in the original, is visible now/)]);
    expect(list(1200, "#,##0", '"$"#,##0')).toEqual([expect.stringMatching(/^hard .*currency \$/)]);
    expect(list(1200, "#,##0", '#,##0 "đ"')).toEqual([]);
    // Cùng một giá trị: ngày hiện thành số, số tiền hiện thành ngày.
    expect(list(46327, "dd/mm/yyyy", "#,##0")).toEqual(["hard [Doanh thu!B2] 1 Nov 2026 is now shown as 46327: a date that looks like a number"]);
    expect(list(46327, "#,##0", "dd/mm/yyyy")).toEqual(["hard [Doanh thu!B2] 46327 is now shown as 1 Nov 2026: a number that looks like a date"]);
    expect(list(46327, "dd/mm/yyyy", "d mmm yyyy")).toEqual([]);
    // Dấu trừ gõ sẵn trong mã: số âm thì đúng, số dương dưới ngưỡng thì thành âm.
    expect(list(-300, "#,##0;[Red]#,##0", "#,##0;[Red]-#,##0")).toEqual([]);
    expect(list(5, "[>=10]#,##0;[Red]#,##0", "[>=10]#,##0;[Red]-#,##0")).toEqual([expect.stringMatching(/^hard .*5 is shown with a minus sign now/)]);
    expect(list(25, "[>=10]#,##0;[Red]#,##0", "[>=10]#,##0;[Red]-#,##0")).toEqual([]);
    expect(list(1200, "#,##0", '_-* #,##0_-;-* #,##0_-;_-* "-"_-;_-@_-')).toEqual([]);
    expect(list(0, "#,##0", '_-* #,##0_-;-* #,##0_-;_-* "-"_-;_-@_-')).toEqual([]);
    // Số không đang để trống theo ý người viết.
    expect(list(0, "#,##0;-#,##0;;@", "#,##0;-#,##0;@")).toEqual([expect.stringMatching(/^soft .*1 zero shown another way: Doanh thu!B2 shows 0 now/)]);
  });

  it("đổi giá trị, công thức thành số chết, công thức khác, số thành chữ", () => {
    expect(against(book(), book(set(2, 2, N(230000))))).toEqual(["hard [Doanh thu!C3] 320000 became 230000"]);
    expect(against(book(), book(set(2, 3, N(960000))))).toEqual([expect.stringMatching(/^hard \[Doanh thu!D3\] the formula =B3\*C3 is now 960000, which no longer follows/)]);
    expect(against(book(), book(set(4, 3, F("SUM(D2:D3)", 3460000))))).toEqual(["hard [Doanh thu!D5] the formula =SUM(D2:D4) became =SUM(D2:D3)"]);
    expect(against(book(), book(set(2, 1, "3")))).toEqual(['hard [Doanh thu!B3] the number 3 is now the text "3": SUM skips it']);
    // Khoá ô bằng dấu $, viết thường, thêm dấu cách: cùng một phép tính.
    expect(against(book(), book(set(4, 3, F("sum($D$2:$D$4)", 3550000))))).toEqual([]);
  });

  it("tổng gõ tay thay bằng công thức: ra đúng số cũ thì nhắc, ra số khác thì báo", () => {
    const typed = book(set(4, 3, N(3550000)));
    expect(against(typed, book())).toEqual([expect.stringMatching(/^soft \[document\] 1 typed value now calculated: Doanh thu!D5 3550000 is now =SUM\(D2:D4\)/)]);
    expect(against(book(set(4, 3, N(3650000))), book())).toEqual([expect.stringMatching(/^hard \[Doanh thu!D5\] 3650000 is now the formula =SUM\(D2:D4\), which gives 3550000$/)]);
  });

  it("chèn hàng tên bảng ở trên, cột ở trái, đổi tên trang tính: công thức dời theo thì vẫn đúng", () => {
    const moved = (sum: string): V[][] => [[undefined, { v: "Đơn hàng tháng 11", s: 1 }], [], [undefined, ...ROWS[0]!], [undefined, "Nồi", 2, N(1250000), F("C4*D4")], [undefined, "Lòng nồi", 3, N(320000), F("C5*D5")], [undefined, "Dây", 1, N(90000), F("C6*D6")], [undefined, "Cộng", undefined, undefined, F(sum)]];
    const list = against(book(), xlsx([{ rows: moved("SUM(E4:E6)"), widths: [4, 20, 10, 14, 14], name: "Đơn hàng" }]));
    expect(list).toEqual([expect.stringMatching(/^soft .*1 addition .*B1 "Đơn hàng tháng 11"/), expect.stringMatching(/^soft .*moved: the sheet "Doanh thu", now named "Đơn hàng"/)]);
    expect(hard(against(book(), xlsx([{ rows: moved("SUM(E4:E5)"), widths: [4, 20, 10, 14, 14], name: "Đơn hàng" }])))).toEqual(["hard [Đơn hàng!E7] the formula =SUM(E4:E6) became =SUM(E4:E5)"]);
  });

  it("hàng toàn giá trị lặp lại vẫn dời theo hàng đứng trước nó", () => {
    const week: V[][] = [["Ngày", "Ca 1", "Ca 2"], ["Thứ hai", "x", "x"], [undefined, "x", "x"], ["Thứ tư", "x", "x"], [undefined, "x", "x"]];
    expect(against(book(week), book([["Lịch trực tuần 45"], [], ...week]))).toEqual([expect.stringMatching(/^soft .*1 addition /)]);
  });

  it("công thức dùng chung viết gọn hay viết đủ từng ô là một", () => {
    const short = tweak(tweak(book(), "xl/worksheets/sheet1.xml", "<f>B2*C2</f>", '<f t="shared" ref="D2:D4" si="0">B2*C2</f>'), "xl/worksheets/sheet1.xml", "<f>B3*C3</f>", '<f t="shared" si="0"/>');
    expect([against(short, book()), against(book(), short)]).toEqual([[], []]);
    expect(hard(against(short, book(set(2, 3, F("B3*C2", 3750000)))))).toHaveLength(1);
  });

  it("ẩn cột đang hiện, hay hiện cột người viết đã giấu", () => {
    const hide = (b: Buffer): Buffer => tweak(b, "xl/worksheets/sheet1.xml", '<col min="3" max="3"', '<col hidden="1" min="3" max="3"');
    expect(against(book(), hide(book()))).toEqual(["hard [Doanh thu] 1 column with content now hidden: C"]);
    expect(against(hide(book()), book())).toEqual(["hard [Doanh thu] 1 column hidden in the original and visible now: C"]);
    expect(against(hide(book()), hide(book()))).toEqual([]);
  });

  it("mất trang tính, danh sách chọn, tên vùng; tô màu theo điều kiện thì nhắc", () => {
    const two = xlsx([{ rows: ROWS }, { name: "Kho", rows: SHEET }]);
    expect(against(two, xlsx([{ rows: ROWS }]))).toEqual(['hard [workbook] the sheet "Kho" (14 cells) is gone']);
    const rule = '<dataValidations count="1"><dataValidation type="list" sqref="A2:A4"><formula1>"Nồi,Dây"</formula1></dataValidation></dataValidations>';
    expect(against(book(ROWS, { after: rule }), book())).toEqual(["hard [document] 1 of 1 drop-down or entry rule gone: Doanh thu!A2:A4"]);
    const names = (n: string): Buffer => xlsx([{ rows: ROWS }], { names: n });
    expect(against(names('<definedNames><definedName name="TyGia">Kho!$A$1</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">x</definedName></definedNames>'), names(""))).toEqual(["hard [document] 1 of 1 defined name gone: TyGia"]);
    const paint = '<conditionalFormatting sqref="C2:C4"><cfRule type="cellIs" priority="1"/></conditionalFormatting>';
    expect(against(book(ROWS, { after: paint }), book())).toEqual([expect.stringMatching(/^soft \[document\] 1 of 1 conditional format gone/)]);
  });
});
