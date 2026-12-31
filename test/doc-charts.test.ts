// Biểu đồ thật trong Word, PowerPoint, Excel: trục cột, lát bánh, nhãn gõ tay, màu. Mọi tệp dựng tại chỗ, không mở trình duyệt.
import { describe, expect, it } from "vitest";
import { readOffice } from "../src/commands/check-doc.js";
import { checkCharts } from "../src/doc/charts.js";
import { OfficeFile } from "../src/doc/pkg.js";
import { chartInDeck, chartInSheet, chartInWord, type ChartOpts, chartXml, docx, paint, rels, type Ser, slice, typed, type V } from "./doc-mau.js";

const look = (b: Buffer): string[] => {
  const r = checkCharts(new OfficeFile(b));
  expect(r.n).toBe(1);
  return [...r.findings.map((f) => `${f.gate} ${f.check}: ${f.detail}`), ...r.gaps.map((g) => `gap: ${g}`)];
};
const deck = (series: Ser[], o?: ChartOpts): string[] => look(chartInDeck(chartXml(series, o)));
const like = (re: RegExp): unknown => expect.stringMatching(re);
const THREE: Ser = { values: [90, 95, 110], look: paint("1F5FA8") };

describe("tìm biểu đồ", () => {
  it.each([["Word", chartInWord], ["PowerPoint", chartInDeck], ["Excel", chartInSheet]] as const)("%s: tìm ra, gọi tên chỗ đứng và tên biểu đồ; trục từ 0 thì đạt", (_, put) => {
    expect(look(put(chartXml([THREE])))).toEqual([]);
    const f = checkCharts(new OfficeFile(put(chartXml([THREE], { scaling: '<c:min val="80"/>', title: "Lượng bán" })))).findings;
    expect(f).toHaveLength(1);
    expect(f[0]!.where).toMatch(/Biểu đồ 1 "Lượng bán"$/);
  });
  it("biểu đồ trong chú thích cuối trang, đầu trang in cũng được soát", () => {
    const b = docx(undefined, { parts: {
      "word/_rels/document.xml.rels": rels([["rId1", "styles", "styles.xml"], ["rId9", "image", "media/anh.png"], ["rId20", "footnotes", "footnotes.xml"]]),
      "word/_rels/footnotes.xml.rels": rels([["rId1", "chart", "charts/chart1.xml"]]),
      "word/footnotes.xml": `<?xml version="1.0"?><w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"><w:footnote w:id="1"><w:p><w:r><c:chart r:id="rId1"/></w:r></w:p></w:footnote></w:footnotes>`,
      "word/charts/chart1.xml": chartXml([THREE], { scaling: '<c:min val="80"/>' }),
    } });
    const f = checkCharts(new OfficeFile(b)).findings;
    expect(f.map((x) => [x.where, x.gate])).toEqual([["footnotes", "hard"]]);
  });
  it("phát hiện đi vào báo cáo của cả tệp, và loại chưa đọc được thì là chưa đo", () => {
    const r = readOffice(new OfficeFile(chartInDeck(chartXml([THREE], { scaling: '<c:min val="80"/>' }))));
    expect(r.findings.filter((f) => f.check === "chart").map((f) => f.gate)).toEqual(["hard"]);
    expect(r.gaps).toBeUndefined();
    const odd = readOffice(new OfficeFile(chartInDeck('<?xml version="1.0"?><cx:chartSpace xmlns:cx="http://schemas.microsoft.com/office/drawing/2014/chartex"/>')));
    expect(odd.gaps?.["chart"]).toMatch(/1 chart is of a newer Office kind .*slide 1 · Biểu đồ 1/);
    expect(deck([{ values: [] }])).toEqual([like(/^gap: .*holds no numbers/)]);
  });
  it("tệp không có số đã tính: đọc thẳng các ô, bỏ hàng ẩn", () => {
    const rows: V[][] = [["Cửa hàng", "Thu"], ["A", 90], ["B", 95], ["C", { f: "B2+20" }]];
    const from = { name: "'Doanh thu'!$B$1", labels: "'Doanh thu'!$A$2:$A$4", values: "'Doanh thu'!$B$2:$B$4" };
    expect(look(chartInSheet(chartXml([{ values: [], from }], { scaling: '<c:min val="80"/>' }), rows))).toEqual([like(/^hard chart: the columns start at 80, not at 0: "C" \(110\) is drawn 3 times as long as "A" \(90\), and the numbers say 1\.2 times/)]);
    expect(look(chartInSheet(chartXml([{ values: [], from }]), rows))).toEqual([]);
  });
});

describe("trục của cột", () => {
  it("cắt trục: nói bắt đầu từ đâu và chênh lệch bị thổi lên mấy lần; thanh ngang và vùng tô cũng vậy", () => {
    expect(deck([THREE], { scaling: '<c:max val="120"/><c:min val="80"/>' })).toEqual([like(/^hard chart: the columns start at 80, not at 0: "T3" \(110\) is drawn 3 times as long as "T1" \(90\), and the numbers say 1\.2 times\. Set the axis minimum to 0/)]);
    expect(deck([THREE], { bars: "bar", scaling: '<c:min val="80"/>' })[0]).toContain("the bars start at 80");
    expect(deck([THREE], { kind: "areaChart", grouping: "standard", scaling: '<c:min val="80"/>' })[0]).toContain("the areas start at 80");
    expect(deck([THREE], { scaling: '<c:min val="80"/>', axis: '<c:delete val="1"/>' })[0]).toContain("not at 0, and the axis is hidden");
    expect(deck([{ values: [70, 95] }], { scaling: '<c:min val="80"/>' })[0]).toContain('"T1" (70) does not show at all');
  });
  it("biểu đồ đường được phép cắt trục", () => {
    expect(deck([THREE], { kind: "lineChart", scaling: '<c:min val="80"/>' })).toEqual([]);
  });
  it("cột mọc từ chỗ trục ngang cắt qua, không phải từ đáy trục", () => {
    expect(deck([{ values: [40, -20, 60] }], { scaling: '<c:min val="-50"/>' })).toEqual([]);
    expect(deck([{ values: [40, 20, 60] }], { scaling: '<c:min val="-50"/>', crosses: '<c:crosses val="min"/>' })[0]).toMatch(/^hard chart: the columns start at -50/);
    expect(deck([{ values: [40, 30, 60] }], { crosses: '<c:crossesAt val="25"/>' })[0]).toMatch(/^hard chart: the columns start at 25/);
  });
  it("trục tự động: số sát nhau thì Excel tự cắt trục (mềm); cách nhau từ một phần sáu, bằng nhau hết, hay có đường kẻ thấp cùng trục thì không", () => {
    expect(deck([THREE], { scaling: "" })).toEqual([]);
    expect(deck([{ values: [95, 100, 110] }], { scaling: "" })).toEqual([like(/^soft chart: the axis is left on automatic and its values are close to each other \(95 to 110\): Excel then starts it above 0/)]);
    expect(deck([{ values: [100, 100, 100] }], { scaling: "" })).toEqual([]);
    expect(deck([{ values: [95, 100, 110] }], { scaling: "", also: { kind: "lineChart", series: [{ values: [10, 12, 11] }] } })).toEqual([]);
    expect(deck([{ values: [95, 100, 110] }], { scaling: "", kind: "bar3DChart" }).sort()).toEqual([like(/^gap: .*depends on the program/), like(/^soft chart: drawn in 3D/)]);
  });
  it("trục dừng dưới đỉnh cột: cột bị cắt ngọn. Xếp chồng thì so bằng tổng", () => {
    expect(deck([{ values: [40, 130] }], { scaling: '<c:max val="100"/><c:min val="0"/>' })).toEqual([like(/^hard chart: the axis stops at 100, and "T2" is 130: the columns are cut off/)]);
    expect(deck([{ values: [40, 60] }, { values: [30, 70] }], { grouping: "stacked", scaling: '<c:max val="100"/><c:min val="0"/>' })[0]).toContain('"T2" is 130');
    expect(deck([{ values: [40, 60] }, { values: [30, 70] }], { scaling: '<c:max val="100"/><c:min val="0"/>' })).toEqual([]);
    expect(deck([{ values: [400, 600] }, { values: [300, 700] }], { grouping: "percentStacked", scaling: '<c:max val="1"/><c:min val="0"/>' })).toEqual([]);
  });
  it("thác nước xếp chồng cắt trục: mềm, vì phần nhìn thấy vẫn dài đúng theo số", () => {
    expect(deck([{ values: [0, 100, 90], look: "<a:noFill/>" }, { values: [100, 20, 15], look: paint("1F5FA8") }], { grouping: "stacked", scaling: '<c:min val="80"/>' })[0]).toMatch(/^soft chart: the columns start at 80/);
  });
  it("trục lôgarit: mềm", () => {
    expect(deck([THREE], { scaling: '<c:logBase val="10"/>' })).toEqual([like(/^soft chart: columns on a logarithmic axis/)]);
  });
});

describe("bánh tròn", () => {
  const pie = (values: number[], o: Partial<Ser> = {}, more: Ser[] = [], kind = "pieChart"): string[] => deck([{ values, ...o }, ...more], { kind });
  it("có lát Tổng, có số âm, phần trăm cộng lại khác 100", () => {
    expect(pie([30, 70, 100], { labels: ["Nhỏ", "Vừa", "Tổng cộng"] })).toEqual([like(/^hard chart: the pie has a slice called "Tổng cộng"/)]);
    expect(pie([30, 70, 25], { labels: ["Nhỏ", "Vừa", "Tổng đài"] })).toEqual([]);
    expect(pie([30, -70, 100])).toEqual([like(/^hard chart: a pie with a negative value/)]);
    expect(pie([0.6, 0.5, 0.3], { format: "0%" })).toEqual([like(/^hard chart: the slices add up to 140%, not 100%/)]);
    expect(pie([60, 50, 30], { format: '0"%"' })).toEqual([like(/^hard chart: the slices add up to 140%/)]);
    expect(pie([0.33, 0.33, 0.33], { format: "0%" })).toEqual([]);
    expect(pie([60, 50, 30])).toEqual([]);
  });
  it("bánh tròn chỉ vẽ dãy đầu; bánh rỗng ruột vẽ đủ; 3D là mềm", () => {
    expect(pie([30, 70], { name: "Năm nay" }, [{ name: "Năm trước", values: [40, 60] }])).toEqual([like(/^soft chart: the pie is given 2 series and draws only the first \("Năm nay"\): "Năm trước" not shown/)]);
    expect(pie([30, 70], {}, [{ values: [40, 60] }], "doughnutChart")).toEqual([]);
    expect(pie([30, 70], {}, [], "pie3DChart")).toEqual([like(/^soft chart: drawn in 3D/)]);
  });
});

describe("nhãn gõ tay", () => {
  const col = (text: string, o: Partial<Ser> = {}, field = false): string[] => deck([{ values: [1_290_000, 45], labelled: typed(0, text, field), ...o }]);
  it.each(["1.290.000 đ", "1,290,000", "1,29 triệu", "1,3 tr", "1.290 nghìn", "1290", "+12%", "12%", "2026", "Cao nhất", "Khai trương 45 cửa hàng"])("%s: không phải số sai", (text) => {
    expect(col(text)).toEqual([]);
  });
  it.each(["1.920.000 đ", "1,92 triệu", "45"])("%s: khác số trong dữ liệu", (text) => {
    expect(col(text)).toEqual([like(/^hard chart: the label typed on "T1" says ".*", and the data behind it is 1290000\. Use the automatic label/)]);
  });
  it("trường tự cập nhật không phải nhãn gõ tay", () => {
    expect(col("45", {}, true)).toEqual([]);
  });
  it("trên bánh tròn, phần trăm so với phần của lát", () => {
    const pie = (text: string): string[] => deck([{ values: [30, 90], labelled: typed(0, text) }], { kind: "pieChart" });
    expect(pie("25%")).toEqual([]);
    expect(pie("30")).toEqual([]);
    expect(pie("40%")).toEqual([like(/says "40%", and the data behind it is 30 \(25% of the pie\)/)]);
  });
});

describe("màu", () => {
  const six = ["1F5FA8", "8A3B12", "1E6B3C", "6B2C91", "7A5C00", "444444"];
  it("quá bốn dãy, quá bốn lát: mềm", () => {
    expect(deck(six.slice(0, 5).map((c) => ({ values: [1, 2], look: paint(c) })))).toEqual([like(/^soft chart-colour: 5 series told apart by colour/)]);
    expect(deck(six.slice(0, 4).map((c) => ({ values: [1, 2], look: paint(c) })))).toEqual([]);
    expect(deck([{ values: [1, 2, 3, 4, 5] }], { kind: "pieChart" })).toEqual([like(/^soft chart-colour: 5 slices/)]);
  });
  it("cột nhạt trên nền trắng: mềm; có viền đậm, có số trên cột, hay nền đậm thì thôi", () => {
    const pale = (o: Partial<Ser>, ground?: string): string[] => deck([{ name: "Bán lẻ", values: [10, 20], look: paint("FFC000"), ...o }], ground ? { ground } : {});
    expect(pale({})).toEqual([like(/^soft chart-colour: "Bán lẻ" \(#ffc000\) and its background \(#ffffff\) differ by 1\.\d\d:1/)]);
    expect(pale({ look: paint("FFC000", "404040") })).toEqual([]);
    expect(pale({ labelled: '<c:showVal val="1"/>' })).toEqual([]);
    expect(pale({}, "1B2A3A")).toEqual([]);
  });
  it("hai lát kề nhau gần màu: mềm; có đường ngăn trắng rõ thì thôi", () => {
    const pie = (line: string): string[] => deck([{ values: [40, 60], points: slice(0, "1F5FA8", line) + slice(1, "8A3B12", line) }], { kind: "pieChart" });
    expect(pie("")).toEqual([like(/^soft chart-colour: "T1" \(#1f5fa8\) and "T2" \(#8a3b12\) differ by 1\.\d\d:1/)]);
    expect(pie("FFFFFF")).toEqual([]);
  });
});
