// Số và ngày lưu thành chữ trong Excel: đổi nhầm là sai tiền, nên mỗi ca ở đây có một tệp đổi được và một tệp trông gần giống mà phải để yên.
import { describe, expect, it } from "vitest";
import { readOffice } from "../src/commands/check-doc.js";
import { differences, readAs } from "../src/doc/compare.js";
import { type Answers, repair, type Repair } from "../src/doc/fix.js";
import { habitOf } from "../src/doc/number-text.js";
import { OfficeFile } from "../src/doc/pkg.js";
import { Book } from "../src/doc/sheet.js";
import { shifted, usesOf } from "../src/doc/uses.js";
import { RED, rels, tweak, type V, xlsx } from "./doc-mau.js";

const S1 = "xl/worksheets/sheet1.xml";
const fix = (b: Buffer, a: Answers = {}): Repair => repair(b, new Set(), a);
const lines = (b: Buffer, check = "number-text"): string[] => readOffice(new OfficeFile(b)).findings.filter((f) => f.check === check).map((f) => `${f.gate} ${f.where} ${f.fix} ${f.detail}`);
/** Giá trị và định dạng của các ô sau khi sửa. */
const after = (b: Buffer, refs: string[], a: Answers = {}, sheet = 0): Array<[number | string | undefined, string | undefined]> => {
  const k = new Book(new OfficeFile(fix(b, a).bytes));
  return refs.map((r) => {
    const c = k.sheets[sheet]!.at.get(r)!;
    return [c.num ?? c.text, k.style(c)?.format];
  });
};
const values = (b: Buffer, refs: string[], a: Answers = {}): Array<number | string | undefined> => after(b, refs, a).map(([v]) => v);
/** Một cột tên hàng, một cột đang xét. */
const column = (head: string, ...list: V[]): Buffer => xlsx([{ rows: [["Tên hàng", head], ...list.map((v, i): V[] => [`Món ${i + 1}`, v])] }]);
const B = ["B2", "B3", "B4"];

describe("một công thức đọc ô của nó theo lối nào", () => {
  const how = (f: string): string[] | undefined => usesOf(f)?.map((u) => `${u.on === undefined ? "" : `${u.on}!`}${u.ref ?? `${u.name ?? ""}${u.part ?? ""}`}${u.anywhere ? "?" : ""}${u.slice ? ` ${u.slice}` : ""} ${u.how}`);

  it("tính theo giá trị, đưa nguyên ra, hay dựa vào kiểu", () => {
    expect(how("SUM(B2:B4)*1.08")).toEqual(["B2:B4 value"]);
    expect([how("B2"), how("+B2"), how("-B2"), how("B2%")]).toEqual([["B2 pass"], ["B2 pass"], ["B2 value"], ["B2 value"]]);
    expect([how('B2=""'), how("B2>10"), how('B2="0"'), how("B2=C2")]).toEqual([["B2 value"], ["B2 value"], ["B2 type"], ["B2 type", "C2 type"]]);
    expect(how('B2&" cái"')).toEqual(["B2 type"]);
    expect(how('IF(A2>0,B2,"")')).toEqual(["A2 value", "B2 pass"]);
    expect(how('SUMIF(A2:A9,"Nồi",C2:C9)')).toEqual(["A2:A9 type", "C2:C9 value"]);
    expect(how("VLOOKUP(D2,A2:C9,3,FALSE)")).toEqual(["D2 type", "A2:C9 key-col type", "A2:C9 rest-col pass"]);
    expect(how("SUBSTITUTE(B2,\".\",\"\")")).toEqual(["B2 type"]);
  });

  it("trang khác, dải trang, tên, bảng, và thứ chỉ lúc tính mới biết", () => {
    expect(how("SUM('Tháng 1:Tháng 3'!C2)")).toEqual(["Tháng 1:Tháng 3!C2 value"]);
    expect(how("SUM(Gia,Hang[Đơn giá],[@[Số lượng]])")).toEqual(["Gia value", "Hang[Đơn giá] value", "[@[Số lượng]] value"]);
    expect(how('SUM(INDIRECT("B2:B4"))')).toEqual(["? value"]);
    expect(how("SUM(B2")).toBeUndefined();
  });

  it("dời công thức dùng chung: địa chỉ có $ đứng yên, tên hàm và chữ trong nháy không bị đụng", () => {
    expect(shifted('B2*$C$1+LOG10(D$5)&"B2"', 1, 1)).toBe('C3*$C$1+LOG10(E$5)&"B2"');
  });
});

describe("chỉ đổi khi chính cột đó cho biết cách đọc", () => {
  it("bằng chứng của cột trọng lượng không dùng cho cột giá", () => {
    const b = xlsx([{ rows: [["Kiện", "Cân nặng", "Giá"], ["A", "0.125", "350.000"], ["B", "0.500", "120.000"], ["C", "0.750", "95.000"]] }]);
    expect(after(b, ["B2", "C2"])).toEqual([[0.125, "0.000"], ["350.000", "General"]]);
    expect(lines(b)[1]).toMatch(/^hard Doanh thu!C2 agent .*They can be read two ways/);
    expect(after(b, ["C2"], { columns: { "Doanh thu!C": "," } })).toEqual([[350_000, "#,##0"]]);
  });

  it("đơn vị đồng ghi ở tên cột hay ở chính ô: ba chữ số sau dấu là hàng nghìn; nghìn đồng, lõi đồng thì không", () => {
    for (const head of ["Đơn giá (VNĐ)", "Đơn giá (đ)", "Giá (đồng/cái)"]) expect(values(column(head, "350.000", "95.000", "120.000"), B), head).toEqual([350_000, 95_000, 120_000]);
    expect(after(column("Đơn giá", "350.000 đ", "95.000 đ"), ["B2"])).toEqual([[350_000, '#,##0 "đ"']]);
    for (const head of ["Đơn giá", "Đơn giá (nghìn đồng)", "Giá (1.000 đ)", "Đơn giá (nghìn VNĐ)", "Giá (1.000 VND)", "Lõi đồng (kg)", "Giá trị"]) expect(values(column(head, "350.000", "95.000"), ["B2"]), head).toEqual(["350.000"]);
  });

  it("số lẻ ba chữ số: chỉ khi cột có số khác chắc chắn cũng viết ba chữ số", () => {
    expect(values(column("Cân nặng", "0.375", "1.250"), ["B2", "B3"])).toEqual([0.375, 1.25]);
    expect(values(column("Cân nặng", "12.5", "1.250"), ["B2", "B3"])).toEqual(["12.5", "1.250"]);
  });

  it("ngày: cột khác trong tệp viết tháng trước thì không đoán ngày trước; có ô tự nói được thì đọc theo nó", () => {
    const b = (other: string): Buffer => xlsx([{ rows: [["Chuyến", "Ngày đi", "Ngày đến"], ["A", "03/04/2026", other], ["B", "05/04/2026", "05/06/2026"]] }]);
    expect(values(b("04/28/2026"), ["B2", "C2"])).toEqual(["03/04/2026", 46140]);
    expect(values(b("28/04/2026"), ["B2", "C2"])).toEqual([46115, 46140]);
    expect(values(column("Ngày đi", "03/04/26", "15/04/26"), ["B2", "B3"])).toEqual(["03/04/26", "15/04/26"]);
    expect(after(column("Ngày đi", "03/04/26", "15/04/26"), ["B2"], { columns: { "Doanh thu!B": "dmy" } })).toEqual([[46115, "dd/mm/yy"]]);
    expect(after(column("Ngày đặt", "15/04/2026 08:30", "2026/03/25"), ["B2", "B3"])).toEqual([[46127.3541666667, "dd/mm/yyyy hh:mm"], [46106, "yyyy/mm/dd"]]);
  });

  it("năm viết hai chữ số không nói được thứ tự: 26/03/25 có thể là năm đứng trước", () => {
    expect(habitOf(["26/03/25", "03/04/2026"])).toMatchObject({ day: undefined });
    expect(habitOf(["26/03/2025", "03/04/2026"])).toMatchObject({ day: "dmy" });
  });

  it("dấu trừ đứng sau, số trong ngoặc: nhận ra, nhưng đợi người nói; đổi nửa cột thì tổng vẫn sai mà trông như đúng", () => {
    const b = column("Số dư (VNĐ)", "1.200.000", "500.000-", "(3)");
    expect(values(b, B)).toEqual(["1.200.000", "500.000-", "(3)"]);
    expect(lines(b)[0]).toMatch(/^hard Doanh thu!B2 agent 3 numbers .*2 of them can be read two ways/);
    expect(values(b, B, { columns: { "Doanh thu!B": "," } })).toEqual([1_200_000, -500_000, -3]);
  });
});

describe("thứ không phải lượng thì để yên", () => {
  it("hàng số thứ tự dưới tiêu đề, hàng năm, tiêu đề của bảng Excel", () => {
    const rows = (second: V[]): V[][] => [["Chỉ tiêu", "Kỳ này", "Kỳ trước"], second, ["Doanh thu", "1.250.000", "980.000.000"], ["Chi phí", "2.500.000", "1.100.000"]];
    expect(values(xlsx([{ rows: rows(["(1)", "(2)", "(3)"]) }]), ["B2", "B3"])).toEqual(["(2)", 1_250_000]);
    expect(values(xlsx([{ rows: rows(["Năm", "2025", "2024"]) }]), ["B2", "B3"])).toEqual(["2025", 1_250_000]);
    expect(values(xlsx([{ rows: rows(["Lãi vay", "2.000.000", "1.500.000"]) }]), ["B2"])).toEqual([2_000_000]);
    const table = '<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="1" name="T" displayName="T" ref="A3:C5"><tableColumns count="3"><tableColumn id="1" name="Hàng"/><tableColumn id="2" name="2024"/><tableColumn id="3" name="2025"/></tableColumns></table>';
    const years: V[][] = [["Doanh thu theo năm"], ["Đơn vị: cái"], ["Hàng", "2024", "2025"], ["Nồi", "1.200.000", "1.350.000"], ["Chảo", "2.800.000", "2.950.000"]];
    const b = xlsx([{ rows: years }], { sheetRels: rels([["rId1", "table", "../tables/table1.xml"]]), parts: { "xl/tables/table1.xml": table } });
    expect(values(b, ["B3", "B4"])).toEqual(["2024", 1_200_000]);
    // Bảng Excel thứ hai nằm dưới bảng đầu: hàng tiêu đề của nó không phải hàng tiêu đề của trang.
    const two: V[][] = [["Hàng", "Giá (đ)"], ["Nồi", "1.250.000"], ["Chảo", "2.500.000"], [], ["Hàng", "2.024"], ["Vung", "3.500.000"]];
    const low = xlsx([{ rows: two }], { sheetRels: rels([["rId1", "table", "../tables/table1.xml"]]), parts: { "xl/tables/table1.xml": table.replace("A3:C5", "A5:B6").replace('<tableColumn id="3" name="2025"/>', "") } });
    expect(values(low, ["B2", "B5", "B6"])).toEqual([1_250_000, "2.024", 3_500_000]);
  });

  it("số tài khoản, số mục; còn tiền điện thoại, số dư tài khoản là tiền", () => {
    expect(values(column("Số TK", "123 456 789", "987 654 321"), ["B2"])).toEqual(["123 456 789"]);
    expect(values(column("Mục", "1.1", "1.2"), ["B2"])).toEqual(["1.1"]);
    expect(values(column("Ghi chú", "123 456", "tầng 2"), ["B2"])).toEqual(["123 456"]);
    // "Hợp đồng" không phải tiền đồng: dãy chữ số ở đó là số hợp đồng, khỏi hỏi.
    expect(["Hợp đồng", "Đồng hồ", "Thành tiền"].map((h) => lines(column(h, "1900123456", "1900654321")).length)).toEqual([0, 0, 1]);
    // Công thức đếm không nói các ô đó là lượng; công thức cộng thì có.
    const count = (f: string): V[][] => [["Tài xế", "Liên lạc"], ["A", "903 123 456"], ["B", "912 654 321"], ["Số người", { f, v: 2 }]];
    for (const f of ["COUNTA(B2:B3)", "SUBTOTAL(3,B2:B3)", "ROWS(B2:B3)"]) expect([f, values(xlsx([{ rows: count(f) }]), ["B2"])]).toEqual([f, ["903 123 456"]]);
    const long = (f: string): number => lines(xlsx([{ rows: [["Tài xế", "Liên lạc"], ["A", "1900123456"], ["B", "1900654321"], ["Số người", { f, v: 2 }]] }])).length;
    expect(["COUNTA(B2:B3)", "SUBTOTAL(103,B2:B3)", "ROWS(B2:B3)", "SUM(B2:B3)"].map(long)).toEqual([0, 0, 0, 1]);
    expect(values(column("Tiền điện thoại", "1.250.000", "980.000.000"), ["B2"])).toEqual([1_250_000]);
    expect(values(column("Số dư tài khoản", "1.250.000", "980.000.000"), ["B2"])).toEqual([1_250_000]);
  });

  it("số hợp đồng, hotline, địa chỉ IP; còn giá trị hợp đồng là tiền", () => {
    for (const [head, v] of [["Số hợp đồng", "1.250.000"], ["Hotline", "903.123.456"], ["Zalo", "903 123 456"], ["Số phiếu", "12.345.678"], ["Hợp đồng", "1.250"], ["Máy chủ", "192.168.100.200"], ["IP", "192.168.1.1"]] as const) expect([head, values(column(head, v, v), ["B2"])]).toEqual([head, [v]]);
    expect(values(column("Giá trị hợp đồng (đ)", "1.250.000", "980.000.000"), ["B2"])).toEqual([1_250_000]);
    expect(values(column("Tiền", "192.168.100.200", "1.250.000"), ["B3"])).toEqual([1_250_000]);
  });

  it("dưới bảng còn số tài khoản, điện thoại nằm nhờ ở cột tiền: tên cột không nói gì về chúng", () => {
    const foot = (label: string, v: string): V[][] => [["Tên hàng", "Thành tiền"], ["Nồi", "1.250.000"], ["Chảo", "2.500.000"], ["Tổng cộng", { f: "SUM(B2:B3)", v: 0 }], [label, v]];
    expect(values(xlsx([{ rows: foot("Số tài khoản", "123.456.789") }]), ["B2", "B5"])).toEqual([1_250_000, "123.456.789"]);
    expect(values(xlsx([{ rows: foot("Đã đặt cọc", "1.000.000") }]), ["B2", "B5"])).toEqual([1_250_000, 1_000_000]);
  });

  it("tên cột hai tầng, có ô gộp: đọc cả hai tầng", () => {
    const merge = '<mergeCells count="2"><mergeCell ref="A1:A2"/><mergeCell ref="B1:C1"/></mergeCells>';
    const two = (group: string): Buffer => xlsx([{ rows: [["Khách hàng", group], [undefined, "Đầu kỳ", "Cuối kỳ"], ["A", "1.250", "2.500"], ["B", "980", "1.100"]], after: merge }]);
    expect(values(two("Công nợ (đ)"), ["B3", "C3"])).toEqual([1250, 2500]);
    // Không có tầng trên thì "1.250" không rõ là một nghìn hai hay một phẩy hai lăm.
    expect(values(two("Tình hình"), ["B3"])).toEqual(["1.250"]);
    expect(values(two("Công nợ (nghìn đ)"), ["B3"])).toEqual(["1.250"]);
    // Tầng dưới là các năm: vẫn là tên cột, và ô gộp ở tầng trên còn chạy xuống nên tiêu đề chưa hết ở đó.
    const at = (rows: V[][], after?: string): unknown[] => { const s = new Book(new OfficeFile(xlsx([{ rows, ...(after ? { after } : {}) }]))).sheets[0]!; return [s.top, s.head]; };
    const money = [["A", { v: 1250, s: 2 }, { v: 2500, s: 2 }], ["B", { v: 980, s: 2 }, { v: 1100, s: 2 }]] as V[][];
    expect(at([["Khách hàng", "Doanh thu"], [undefined, "2025", "2026"], ...money], merge)).toEqual([1, 2]);
    expect(at([["Khách hàng", "Doanh thu"], [undefined, 2025, 2026], ...money], merge)).toEqual([1, 2]);
    expect(at([["Khách hàng", "Năm 2025", "Năm 2026"], ...money])).toEqual([1, 1]);
    // Khối thông tin hẹp hơn bảng bên dưới, dù không có dấu hai chấm.
    const wide = Array.from({ length: 8 }, (_, i): V[] => [`Hàng ${i}`, "cái", 1 + i, { v: 1000, s: 2 }, { v: 2000, s: 2 }]);
    expect(at([["Khách hàng", "Cửa hàng A"], ["Số đơn", 12], [], ["Tên hàng", "Đơn vị", "SL", "Đơn giá", "Thành tiền"], ...wide])).toEqual([4, 4]);
    // Dòng tên bảng trải hết bề ngang thì không phải tên của cột nào.
    const title = xlsx([{ rows: [["Bảng cân (VNĐ)"], ["Hàng", "Cân nặng"], ["Nồi", "1.250"], ["Chảo", "0.980"]], after: '<mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>' }]);
    expect(values(title, ["B3"])).toEqual([1.25]);
    expect(values(two("Mã hợp đồng"), ["B3"])).toEqual(["1.250"]);
  });

  it("con số ở đầu trang, trên hàng tiêu đề, viết lối khác thì không làm chứng cho cột", () => {
    const b = xlsx([{ rows: [["Tỷ giá", "25,450.50"], [], ["Tên hàng", "Đơn giá (đ)"], ["Nồi", "350.000"], ["Chảo", "95.000"]] }]);
    expect(values(b, ["B1", "B4", "B5"])).toEqual(["25,450.50", 350_000, 95_000]);
  });

  it("một ô chưa chắc là số thì cả cột đợi người nói: đổi phần còn lại là tổng thiếu mà trông như đúng", () => {
    for (const odd of ["1250000000", "02"]) {
      const b = column("Thành tiền (đ)", "1.250.000", odd, "980.000");
      expect([odd, values(b, B)]).toEqual([odd, ["1.250.000", odd, "980.000"]]);
      expect(lines(b)[0]).toContain(`"${odd}" may be a code or an amount`);
      expect(values(b, B, { columns: { "Doanh thu!B": "," } })).toEqual([1_250_000, Number(odd), 980_000]);
    }
    // Mười sáu chữ số thì Excel không giữ đủ: người nói gì cũng để yên.
    const long = column("Thành tiền (đ)", "1.250.000", "1234567890123456");
    expect(values(long, ["B2", "B3"])).toEqual(["1.250.000", "1234567890123456"]);
    expect(() => fix(long, { columns: { "Doanh thu!B": "," } })).toThrow(/"1234567890123456" cannot be read that way/);
  });

  it("một cột lẫn hai loại tiền: thành số thì tổng cộng chúng làm một, nên để yên cả khi đã trả lời", () => {
    const b = column("Giá", "1.250.000 đ", "$1,250.00", "980.000 đ");
    expect(values(b, B)).toEqual(["1.250.000 đ", "$1,250.00", "980.000 đ"]);
    expect(() => fix(b, { columns: { "Doanh thu!B": "," } })).toThrow(/the column mixes currencies/);
    expect(lines(b)[0]).toMatch(/The column mixes currencies \(B2 "1\.250\.000 đ", B3 "\$1,250\.00"\)/);
    expect(values(column("Giá", "1.250.000 đ", "$2.500.000"), ["B2", "B3"])).toEqual(["1.250.000 đ", "$2.500.000"]);
    expect(values(column("Giá", "1.250.000 đ", "980.000 VNĐ"), ["B2", "B3"])).toEqual([1_250_000, 980_000]);
  });

  it("ngày thật chỉ tới mồng 12, ngày dạng chữ chỉ sau mồng 12: máy đã đọc ngược ngày tháng khi nhập", () => {
    const day = (v: number): V => ({ v, s: 3 });
    // 46085 là 4/3/2026, 46147 là 5/5/2026, 46177 là 4/6/2026.
    const b = column("Ngày giao", day(46085), "25/12/2026", day(46177), "26/12/2026");
    expect(values(b, ["B3", "B5"])).toEqual(["25/12/2026", "26/12/2026"]);
    expect(lines(b)[0]).toMatch(/swapped day and month, so B2, now 4 Mar 2026, may mean 3 Apr 2026/);
    // Có một ngày thật sau mồng 12: cột nhập đúng.
    expect(values(column("Ngày giao", day(46085), "25/12/2026", day(46380), "26/12/2026"), ["B3"])).toEqual([46381]);
  });

  it("cột tiền mà phần lớn ghi Liên hệ thì con số ở đó vẫn là tiền", () => {
    expect(lines(column("Đơn giá", "1.250.000", "Liên hệ", "Liên hệ", "Liên hệ"))).toEqual([expect.stringMatching(/^hard Doanh thu!B2 fix-doc 1 number/)]);
    expect(lines(column("Quy cách", "1.250.000", "Hộp giấy", "Hộp gỗ", "Túi"))).toEqual([]);
  });

  it("ô có nhiều định dạng chữ: số mũ chú thích, giá cũ gạch ngang", () => {
    const b = tweak(column("Đơn giá (đ)", "121", "2.500.000"), S1, "<is><t>121</t></is>", '<is><r><t>12</t></r><r><rPr><vertAlign val="superscript"/></rPr><t>1</t></r></is>');
    expect(values(b, ["B2", "B3"])).toEqual(["121", 2_500_000]);
    expect(lines(b)[0]).toMatch(/^hard Doanh thu!B2 agent 1 number in column B is text with more than one format inside/);
  });
});

describe("ai đang đọc ô theo kiểu chữ thì ô để yên", () => {
  const sheet = (extra: V[], more: Partial<{ before: string; after: string }> = {}): Buffer => xlsx([{ rows: [["Số lượng", "Tên", "Tính"], ["5", "Nồi", extra[0]], ["7", "Chảo", extra[1]], ["9", "Vung", extra[2]]], ...more }]);
  const kept = (b: Buffer): boolean => values(b, ["A2"])[0] === "5";

  it("công thức kéo xuống chỉ ghi ở ô đầu: các ô sau vẫn được tính tới", () => {
    const drag = (f: string): Buffer => tweak(tweak(sheet([{ f, v: 1 }, { f: "X", v: 1 }, { f: "X", v: 1 }]), S1, `<f>${f}</f>`, `<f t="shared" ref="C2:C4" si="0">${f}</f>`), S1, /<f>X<\/f>/g, '<f t="shared" si="0"/>');
    // Ô đầu trỏ vào hàng tiêu đề, ô thứ hai trở đi mới chạm vào cột số.
    expect(kept(drag('IF(A1="5",1,0)'))).toBe(true);
    expect(kept(drag("A1*2"))).toBe(false);
    const f = new Book(new OfficeFile(drag("A1*2")));
    expect(f.sheets[0]!.cells.filter((c) => c.col === 3 && c.row > 1).map((c) => c.formula)).toEqual(["A1*2", "A2*2", "A3*2"]);
  });

  it("ô chỉ đưa nguyên số ra: xem tiếp ai đọc ô đó", () => {
    expect(kept(sheet([{ f: "A2", v: "5" }, { f: "A3", v: "7" }, { f: "SUM(C2:C3)", v: 0 }]))).toBe(false);
    expect(kept(sheet([{ f: "A2", v: "5" }, { f: "A3", v: "7" }, { f: 'COUNTIF(C2:C3,"5")', v: 1 }]))).toBe(true);
    // Không biết nó trỏ đâu: cộng thì vô hại, dò theo chữ thì không.
    expect(kept(sheet([{ f: 'SUM(INDIRECT("A2:A4"))', v: 0 }]))).toBe(false);
    expect(kept(sheet([{ f: 'MATCH("5",INDIRECT("A2:A4"),0)', v: 1 }]))).toBe(true);
  });

  it("định dạng có điều kiện, danh sách chọn", () => {
    const cf = (inner: string): string => `<conditionalFormatting sqref="B2:B4">${inner}</conditionalFormatting>`;
    expect(kept(sheet([], { after: cf('<cfRule type="expression" priority="1"><formula>$A2="5"</formula></cfRule>') }))).toBe(true);
    // Luật viết theo ô đầu vùng: hàng dưới vẫn thuộc nó.
    expect(kept(sheet([], { after: cf('<cfRule type="expression" priority="1"><formula>$A1="5"</formula></cfRule>') }))).toBe(true);
    expect(kept(sheet([], { after: cf('<cfRule type="expression" priority="1"><formula>$A2&gt;6</formula></cfRule>') }))).toBe(false);
    const own = (inner: string): string => `<conditionalFormatting sqref="A2:A4">${inner}</conditionalFormatting>`;
    expect(kept(sheet([], { after: own('<cfRule type="containsText" operator="containsText" text="5" priority="1"><formula>NOT(ISERROR(SEARCH("5",A2)))</formula></cfRule>') }))).toBe(true);
    expect(kept(sheet([], { after: own('<cfRule type="cellIs" operator="greaterThan" priority="1"><formula>6</formula></cfRule>') }))).toBe(false);
    expect(kept(sheet([], { after: '<dataValidations count="1"><dataValidation type="list" sqref="D2"><formula1>$A$2:$A$4</formula1></dataValidation></dataValidations>' }))).toBe(true);
  });

  it("nói rõ ai đang đọc, và câu trả lời cũng không vượt qua được", () => {
    const b = sheet([{ f: 'MATCH("5",A2:A4,0)', v: 1 }]);
    expect(lines(b)).toEqual([expect.stringMatching(/^hard Doanh thu!A2 agent .*Convert them by hand and check the result: the formula in Doanh thu!C2 may depend on them being text/)]);
    const r = fix(b, { columns: { "Doanh thu!A": "," } });
    expect(r.done).toEqual([]);
    expect(r.notes.join()).toMatch(/Doanh thu!A was left as text: the formula in Doanh thu!C2/);
  });
});

describe("sau khi đổi", () => {
  it("tổng cộng qua nhiều trang, qua tên đã đặt: bỏ kết quả cũ và bắt Excel tính lại", () => {
    const rows: V[][] = [["Tên", "Tiền"], ["Nồi", "1.250.000"], ["Chảo", 980_000]];
    const sum = (f: string, names = ""): string => {
      const out = fix(xlsx([{ name: "Tổng", rows: [["Mục", "Cộng"], ["Tất cả", { f, v: 980_000 }]] }, { name: "T1", rows }, { name: "T2", rows }], { names })).bytes;
      const f2 = new OfficeFile(out);
      return `${/<c r="B2"[^>]*>.*?<\/c>/.exec(f2.bytes(S1)!.toString("utf8"))![0].includes("<v>") ? "old" : "gone"} ${f2.bytes("xl/workbook.xml")!.includes("fullCalcOnLoad")}`;
    };
    expect(sum("SUM(T1:T2!B2:B3)")).toBe("gone true");
    expect(sum("SUM(tien)", "<definedNames><definedName name=\"Tien\">T1!$B$2:$B$3</definedName></definedNames>")).toBe("gone true");
    expect(sum("SUM(T1!C2:C3)")).toBe("old true");
  });

  it("định dạng theo chữ của chính ô, không theo đơn vị của ô bên cạnh", () => {
    const beside = (near: V, text: string, red: string): Array<[number | string | undefined, string | undefined]> => after(xlsx([{ rows: [["Tên", "Tiền (đ)"], ["A", near], ["B", near], ["C", text]] }], { red }), ["B4"]);
    expect(beside({ v: 1200, s: 5 }, "25.000.000 đ", '"$"#,##0.00')).toEqual([[25_000_000, '#,##0 "đ"']]);
    expect(beside({ v: 0.1, s: 0 }, "5%", "0")).toEqual([[0.05, "0%"]]);
    expect(beside({ v: 1_250_000, s: 2 }, "2500000", "0")).toEqual([[2_500_000, "#,##0"]]);
  });

  it("ô không ghi địa chỉ của nó", () => {
    const b = tweak(xlsx([{ rows: [["Tên", "Tiền"], ["Nồi", "1.250.000"], ["Chảo", 980_000]] }]), S1, / r="[A-Z]+\d+"/g, "");
    expect(fix(b).done).toHaveLength(1);
    expect(values(b, ["B2"])).toEqual([1_250_000]);
  });

  it("phần của một trang tính không có trong gói: nói ra, không lặng lẽ bỏ qua trang đó", () => {
    expect(() => readOffice(new OfficeFile(tweak(xlsx([{}, { name: "Kho" }]), "xl/_rels/workbook.xml.rels", "worksheets/sheet2.xml", "worksheets/mat.xml")))).toThrow(/the sheet "Kho" is listed but its part is not in the package/);
  });
});

const red = (code: string): Buffer => xlsx([{ rows: [["Tên", "Còn"], ["A", { v: 25, s: 5 }], ["B", { v: -3, s: 5 }]] }], { red: code });
describe("số âm chỉ tô đỏ", () => {
  const code = (b: Buffer): string => new Book(new OfficeFile(fix(b).bytes)).styles[5]!.format;

  it("phần để trống giấu số 0 vẫn còn; định dạng có điều kiện thì phần thứ hai không phải số âm", () => {
    expect(code(red("#,##0;[Red]#,##0;;@"))).toBe("#,##0;[Red]-#,##0;;@");
    expect(lines(red("[>=10]#,##0;[Red]#,##0"), "negative-red")).toEqual([]);
    expect(code(red("[>=10]#,##0;[Red]#,##0"))).toBe("[>=10]#,##0;[Red]#,##0");
  });

  it("mã định dạng mà trang đang khoá cũng dùng thì để người quyết", () => {
    const rows: V[][] = [["Tên", "Còn"], ["A", { v: 9, s: 5 }], ["B", { v: -9, s: 5 }]];
    const b = xlsx([{ rows }, { name: "Khoá", rows, after: '<sheetProtection sheet="1"/>' }], { red: RED });
    expect(code(b)).toBe(RED);
    expect(lines(b, "negative-red")[0]).toContain(" agent ");
  });
});

describe("bước so cuối đọc lại ô theo đúng lối đã khai", () => {
  it("đọc theo một lối, và chỉ lối đó", () => {
    const n = (t: string, as: Parameters<typeof readAs>[1]): number | undefined => readAs(t, as, false);
    expect([n("1.250.000 đ", ","), n("1,250.50", "."), n("1.250", "."), n("1.250", ","), n("(1.200)", ","), n("500.000-", ","), n("12,5%", ","), n("7", "")]).toEqual([1_250_000, 1250.5, 1.25, 1250, -1200, -500_000, 0.125, 7]);
    expect([n("0.375", ","), n("1.250.000", "."), n("1,5", ""), n("31/02/2026", "dmy")]).toEqual([undefined, undefined, undefined, undefined]);
    expect([n("−7", ""), n("0", ""), n("(1.200,5)", ","), n("12.345.678.901,25", ","), n("1 250 000 đ", "")]).toEqual([-7, 0, -1200.5, 12345678901.25, 1_250_000]);
    expect([n("03/04/2026", "dmy"), n("03/04/2026", "mdy"), n("2026-04-03", "ymd"), n("03/04/26 12:00", "dmy")]).toEqual([46115, 46085, 46115, 46115.5]);
  });

  it("ô nhiều định dạng chữ mà bị gộp thành số, mã định dạng đổi quá một dấu trừ", () => {
    const says = (old: Buffer, out: Buffer, check: string, numbers = new Map()): string[] => differences(new OfficeFile(old), new OfficeFile(out), new Set([check]), { notes: [], numbers, stale: new Set() });
    const plain = column("Đơn giá", "121");
    const rich = tweak(plain, S1, "<is><t>121</t></is>", "<is><r><t>12</t></r><r><t>1</t></r></is>");
    const as = (b: Buffer): string[] => says(b, tweak(b, S1, /<c r="B2".*?<\/c>/, '<c r="B2" s="2"><v>121</v></c>'), "number-text", new Map([[`${S1}!B2`, { value: 121, as: "", told: false }]]));
    expect([as(plain), as(rich)]).toEqual([[], [expect.stringContaining("B2")]]);
    const styled = red(RED);
    const now = (code: string): string[] => says(styled, tweak(styled, "xl/styles.xml", `formatCode="${RED}"`, `formatCode="${code}"`), "negative-red");
    expect(now("#,##0;[Red]-#,##0")).toEqual([]);
    for (const code of ["#,##0;[Red]-#,##0;;@", "0;[Red]-#,##0", "#,##0;[Red]--#,##0"]) expect(now(code), code).toEqual([expect.stringMatching(/changed by more than a minus sign/)]);
  });

  it("đọc nhầm nghìn thành lẻ mà không có bằng chứng ở cột đó thì không ghi", () => {
    const b = column("Đơn giá", "350.000", "95.000");
    const wrong = (value: number, as: "," | ".", told: boolean): string[] => {
      const out = tweak(b, S1, /<c r="B2".*?<\/c>/, `<c r="B2" s="2"><v>${value}</v></c>`);
      return differences(new OfficeFile(b), new OfficeFile(out), new Set(["number-text"]), { notes: [], numbers: new Map([[`${S1}!B2`, { value, as, told }]]), stale: new Set() });
    };
    expect(wrong(350_000, ",", true)).toEqual([]);
    expect(wrong(350_000, ",", false)).toHaveLength(1);
    expect(wrong(350, ".", false)).toHaveLength(1);
    expect(wrong(350_000, ".", true)).toHaveLength(1);
  });
});

describe("chữ rất dài trong ô", () => {
  it("ô kín dấu cách (Excel cho tới 32.767 chữ) đọc xong ngay, và số có nhiều dấu cách vẫn đọc đúng", () => {
    // Năm ô như vậy từng mất 33 giây; hai mươi ô thì hai phút.
    const list = Array.from({ length: 40 }, (_, i) => `a${" ".repeat(32_000)}${i % 2 ? "b" : "b%"}`);
    expect(lines(column("Ghi chú", ...list))).toEqual([]);
    expect(after(column("Thành tiền", "1.250.000   đ", "980.000 đồng", "2.000.000đ"), B).map(([v]) => v)).toEqual([1_250_000, 980_000, 2_000_000]);
  });
});
