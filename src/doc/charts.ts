import { luminance, parseHex, ratio, toHex } from "../image/pixels.js";
import { valueOf } from "./formula.js";
import type { OfficeFile } from "./pkg.js";
import { Book, inRange, rangesOf, sheetAlts } from "./sheet.js";
import { Deck, slideAlts } from "./slides.js";
import { count, type DocFinding, places, quote } from "./text.js";
import { wordAlts } from "./word.js";
import type { XNode } from "./xml.js";

/**
 * Biểu đồ thật trong tệp Word, PowerPoint, Excel: hình có nói đúng con số nằm sau nó không. Ngưỡng và nguồn: docs/tieu-chi-tai-lieu-va-hinh.md, mục 5.
 * Biểu đồ dán vào dưới dạng ảnh thì ở đây không thấy: đó là việc của check-art.
 */
interface Chart {
  where: string;
  root: XNode;
}
export interface ChartReport {
  findings: DocFinding[];
  n: number;
  /** Biểu đồ chưa đo được, kèm lý do. */
  gaps: string[];
}
type RGB = [number, number, number];
interface Series {
  node: XNode;
  name: string;
  values: Array<number | undefined>;
  labels: string[];
  format: string;
  /** Không tô màu: phần đệm của biểu đồ thác nước, người xem không thấy. */
  hidden: boolean;
}

const val = (n: XNode | undefined): string | undefined => n?.attr("val");
const number = (n: XNode | undefined): number | undefined => {
  const v = Number(val(n) ?? NaN);
  return Number.isFinite(v) ? v : undefined;
};
const on = (n: XNode | undefined): boolean => !!n && !/^(0|false)$/.test(val(n) ?? "1");
const say = (v: number): string => String(Number(v.toPrecision(6)));
const times = (v: number): string => `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10} times`;
const values = (s: Series): number[] => s.values.filter((v): v is number => v !== undefined);

/** Mọi biểu đồ mà người đọc thấy, kèm chỗ đứng. Loại mới của Office 2016 (thác nước, cây, phễu) ghi theo cấu trúc khác, trả về ở "other". */
function chartsOf(f: OfficeFile, book: Book | undefined): { charts: Chart[]; other: string[] } {
  const charts: Chart[] = [];
  const other: string[] = [];
  const seen = new Set<string>();
  const add = (part: string, frame: XNode | undefined, where: string): void => {
    for (const ref of frame?.all("c:chart", "cx:chart") ?? []) {
      const target = f.target(part, { id: ref.attr("r:id") });
      const key = `${part} ${target}`;
      if (!target || seen.has(key)) continue;
      seen.add(key);
      const root = f.xml(target);
      if (root?.name === "c:chartSpace") {
        const title = (root.at("c:chart", "c:title")?.all("a:t") ?? []).map((t) => t.text).join("").trim();
        charts.push({ where: `${where}${title ? ` ${quote(title, 40)}` : ""}`, root });
      } else if (root) other.push(where);
    }
  };
  for (const a of f.kind === "docx" ? wordAlts(f) : f.kind === "pptx" ? slideAlts(new Deck(f)) : sheetAlts(book!)) {
    if (a.kind === "chart") add(a.part, f.kind === "docx" ? a.props.parent : a.props.up(f.kind === "pptx" ? "p:graphicFrame" : "xdr:graphicFrame"), a.where);
  }
  // Biểu đồ nằm riêng một trang tính không có ô nào nên lớp Book không giữ nó.
  if (f.kind === "xlsx") for (const s of f.xml(f.main)?.at("s:sheets")?.each("s:sheet") ?? []) {
    const r = f.rels(f.main).find((x) => x.id === s.attr("r:id"));
    const drawing = r?.type === "chartsheet" ? f.target(r.target, { type: "drawing" }) : undefined;
    if (drawing) add(drawing, f.xml(drawing), s.attr("name") ?? "chart sheet");
  }
  // Chú thích cuối trang, đầu trang in, trang chủ của slide: phần nào còn trỏ tới một biểu đồ thì cũng hiện nó ra.
  for (const part of f.names) if (/\.xml$/i.test(part) && f.rels(part).some((r) => /^chart(Ex)?$/.test(r.type))) add(part, f.xml(part), part.split("/").at(-1)!.replace(/\d*\.xml$/, ""));
  return { charts, other };
}

/** Số hay chữ đã tính sẵn trong tệp, đúng chỗ của nó trong dãy. */
function cached(ref: XNode | undefined): string[] | undefined {
  const cache = ref && /^c:(num|str)Lit$/.test(ref.name) ? ref : ref?.kids.find((k) => /^c:(num|str)Cache$/.test(k.name));
  const pts = (cache?.each("c:pt") ?? []).map((p) => ({ i: Number(p.attr("idx") ?? 0), v: p.at("c:v")?.text ?? "" })).filter((p) => Number.isInteger(p.i) && p.i >= 0 && p.i < 100_000);
  if (!pts.length) return undefined;
  const out: string[] = Array.from({ length: Math.max(...pts.map((p) => p.i)) + 1 }, () => "");
  for (const p of pts) out[p.i] = p.v;
  return out;
}
/** Nhiều thư viện ghi biểu đồ mà không ghi số đã tính: khi đó đọc thẳng các ô nó trỏ tới, trừ hàng đang ẩn vì Excel không vẽ chúng. */
function live(b: Book | undefined, formula: string | undefined): Array<{ num: number | undefined; text: string; format: string }> | undefined {
  if (!b || !formula) return undefined;
  const out: Array<{ num: number | undefined; text: string; format: string }> = [];
  for (const r of rangesOf(formula)) {
    const s = b.sheets.find((x) => x.name.toLowerCase() === (r.sheet ?? b.sheets[0]?.name ?? "").toLowerCase());
    if (!s) return undefined;
    const shut = new Set((s.root.at("s:sheetData")?.each("s:row") ?? []).filter((x) => /^(1|true)$/.test(x.attr("hidden") ?? "0")).map((x) => Number(x.attr("r"))));
    for (const c of s.cells) {
      if (!inRange(r, c) || shut.has(c.row)) continue;
      const num = c.num ?? valueOf(b, s, c);
      out.push({ num, text: c.text ?? (num === undefined ? "" : String(num)), format: b.style(c)?.format ?? "" });
    }
  }
  return out.length ? out : undefined;
}
function seriesOf(group: XNode, b: Book | undefined): Series[] {
  return group.each("c:ser").map((node, i) => {
    const ref = node.at("c:val")?.kids[0];
    const kept = cached(ref);
    const cells = kept ? undefined : live(b, ref?.at("c:f")?.text);
    const cat = node.at("c:cat")?.kids[0];
    const name = node.at("c:tx");
    return {
      node,
      name: cached(name?.at("c:strRef"))?.[0] ?? name?.at("c:v")?.text ?? live(b, name?.at("c:strRef", "c:f")?.text)?.[0]?.text ?? `series ${i + 1}`,
      values: kept ? kept.map((v) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)) : (cells ?? []).map((c) => c.num),
      labels: cached(cat) ?? live(b, cat?.at("c:f")?.text)?.map((c) => c.text) ?? [],
      format: ref?.at("c:numCache", "c:formatCode")?.text ?? cells?.[0]?.format ?? "",
      hidden: !!node.at("c:spPr", "a:noFill"),
    };
  });
}

const UPRIGHT = /^c:(bar|area)(3D)?Chart$/;
const ROUND = /^c:(pie|pie3D|doughnut|ofPie)Chart$/;
const TOTAL = /^\s*(tổng( cộng| số)?|cộng|total|sum|all)\s*$/iu;
const FEW_COLOURS = 4;
/** Excel tự cho trục bắt đầu từ một số khác 0 khi số nhỏ nhất từ 5/6 số lớn nhất trở lên. */
const CLOSE = 5 / 6;

export function checkCharts(f: OfficeFile): ChartReport {
  const book = f.kind === "xlsx" ? new Book(f) : undefined;
  const { charts, other } = chartsOf(f, book);
  const out: ChartReport = { findings: [], n: charts.length + other.length, gaps: [] };
  if (other.length) out.gaps.push(`${count(other.length, "chart is", "charts are")} of a newer Office kind (waterfall, treemap, funnel) that is not read: ${places(other)}`);
  if (!charts.length) return out;
  const colours = new Palette(f);
  for (const { where, root } of charts) {
    const add = (gate: DocFinding["gate"], check: string, detail: string): void => void out.findings.push({ gate, check, where, detail, fix: "agent" });
    const plot = root.at("c:chart", "c:plotArea");
    const groups = (plot?.kids ?? []).filter((k) => /^c:\w+Chart$/.test(k.name)).map((g) => ({ g, series: seriesOf(g, book) }));
    // Biểu đồ điểm và bong bóng giữ số ở c:yVal: không có phép đo nào cho chúng, nên cũng không phải là thiếu số.
    if (!plot || !groups.some((x) => /scatter|bubble/.test(x.g.name) || x.series.some((s) => values(s).length))) {
      out.gaps.push(`${where}: the file holds no numbers for this chart`);
      continue;
    }
    for (const { g, series } of groups) {
      const round = ROUND.test(g.name);
      if (UPRIGHT.test(g.name)) {
        const ids = g.each("c:axId").map(val);
        const mine = (a: XNode): boolean => ids.includes(val(a.at("c:axId")));
        const axis = plot.each("c:valAx").find(mine);
        const id = val(axis?.at("c:axId"));
        const sharing = groups.filter((x) => x.g.each("c:axId").some((a) => val(a) === id)).flatMap((x) => x.series);
        const fault = axis && axisFault(g, series, sharing, axis, plot.kids.find((a) => /^c:(cat|date)Ax$/.test(a.name) && mine(a)));
        if (fault && "gap" in fault) out.gaps.push(`${where}: ${fault.gap}`);
        else if (fault) for (const x of fault.faults) add(x.gate, "chart", x.detail);
      }
      if (round && series[0]) for (const x of pieFaults(g, series, series[0])) add(x.gate, "chart", x.detail);
      if (/3D/.test(g.name)) add("soft", "chart", "drawn in 3D: the parts in front look larger than their numbers. Use the flat kind");
      for (const s of series) for (const x of typedLabels(s, round)) add("hard", "chart", x);
      const parts = round ? (series[0] ? values(series[0]).filter((v) => v > 0).length : 0) : series.filter((s) => !s.hidden && values(s).length).length;
      if (parts > FEW_COLOURS) add("soft", "chart-colour", `${parts} ${round ? "slices" : "series"} told apart by colour, and ${FEW_COLOURS} is as many as people keep in mind: group the small ones, or write the names next to the shapes`);
      const faint = colours.faint(root, plot, g, series);
      if (faint) add("soft", "chart-colour", faint);
    }
  }
  return out;
}

type Fault = { gate: DocFinding["gate"]; detail: string };
/** Cột và vùng tô mọc lên từ đâu, và có bị cắt ngọn không. */
function axisFault(g: XNode, series: Series[], sharing: Series[], axis: XNode, across: XNode | undefined): { faults: Fault[] } | { gap: string } | undefined {
  const grouping = val(g.at("c:grouping")) ?? "clustered";
  const stacked = /stacked/i.test(grouping);
  const word = g.name.includes("area") ? "areas" : val(g.at("c:barDir")) === "bar" ? "bars" : "columns";
  const [min, max] = [number(axis.at("c:scaling", "c:min")), number(axis.at("c:scaling", "c:max"))];
  if (axis.at("c:scaling", "c:logBase")) return { faults: [{ gate: "soft", detail: `${word} on a logarithmic axis: it has no 0, so their lengths cannot be compared. Use dots or a line` }] };
  const name = (s: Series, i: number): string => quote(s.labels[i]?.trim() || `${s.name} ${i + 1}`, 32);
  // Đỉnh của từng cột. Xếp chồng thì đỉnh là tổng; "xếp chồng 100%" có trục là phần trăm nên không so số với trục được.
  const tops: Array<{ v: number; name: string }> = [];
  if (!stacked) for (const s of series) s.values.forEach((v, i) => v !== undefined && tops.push({ v, name: name(s, i) }));
  else if (!/percent/i.test(grouping)) {
    for (let i = 0; i < Math.max(0, ...series.map((s) => s.values.length)); i++) for (const sign of [1, -1]) {
      const sum = series.reduce((a, s) => a + ((s.values[i] ?? 0) * sign > 0 ? s.values[i]! : 0), 0);
      if (sum) tops.push({ v: sum, name: quote(series[0]?.labels[i]?.trim() || `column ${i + 1}`, 32) });
    }
  }
  const hi = tops.reduce<(typeof tops)[number] | undefined>((a, t) => (a && a.v >= t.v ? a : t), undefined);
  const lo = tops.reduce<(typeof tops)[number] | undefined>((a, t) => (a && a.v <= t.v ? a : t), undefined);
  // Cột mọc lên từ chỗ trục ngang cắt trục số, và chỗ cắt đó không ra ngoài hai đầu trục.
  const cross = number(across?.at("c:crossesAt")) ?? (val(across?.at("c:crosses")) === "min" ? min : undefined) ?? 0;
  const base = Math.min(Math.max(cross, min ?? -Infinity), max ?? Infinity);
  const faults: Fault[] = [];
  if (base !== 0) {
    const lost = tops.filter((t) => (base > 0 ? t.v > 0 && t.v <= base : t.v < 0 && t.v >= base));
    const how = lost.length ? `: ${places(lost.map((t) => `${t.name} (${say(t.v)})`))} ${lost.length === 1 ? "does" : "do"} not show at all`
      : hi && lo && lo.v > 0 && hi.v > lo.v && lo.v > base ? `: ${hi.name} (${say(hi.v)}) is drawn ${times((hi.v - base) / (lo.v - base))} as long as ${lo.name} (${say(lo.v)}), and the numbers say ${times(hi.v / lo.v)}` : "";
    // Thác nước xếp chồng: phần nhìn thấy vẫn dài đúng theo số, chỉ cột đầu và cột cuối bị ngắn.
    faults.push({ gate: stacked && series.some((s) => s.hidden) ? "soft" : "hard", detail: `the ${word} start at ${say(base)}, not at 0${on(axis.at("c:delete")) ? ", and the axis is hidden" : ""}${how}. Set the axis minimum to 0, or show the same numbers as dots or a line` });
  } else if (min === undefined && tops.length) {
    // Trục để tự động. Trục chung với đường kẻ thì Excel tính cả số của đường đó.
    const all = stacked ? tops.map((t) => t.v) : sharing.flatMap(values);
    const [top, low] = [all.reduce((a, v) => Math.max(a, v), -Infinity), all.reduce((a, v) => Math.min(a, v), Infinity)];
    // Mọi số bằng nhau thì Excel vẫn bắt đầu từ 0.
    if (low > 0 && top > low && low >= top * CLOSE) {
      const why = `the axis is left on automatic and its values are close to each other (${say(low)} to ${say(top)})`;
      if (stacked || g.name.includes("3D")) return { gap: `${why}, so where the ${word} start depends on the program that draws it. Set the axis minimum to 0` };
      faults.push({ gate: "soft", detail: `${why}: Excel then starts it above 0, which makes small differences look large. Set the axis minimum to 0` });
    }
  }
  if (max !== undefined && tops.some((t) => t.v > max + Math.abs(max) * 1e-9)) {
    faults.push({ gate: "hard", detail: `the axis stops at ${say(max)}, and ${places(tops.filter((t) => t.v > max).map((t) => `${t.name} is ${say(t.v)}`))}: the ${word} are cut off at the top. Raise the maximum or leave it on automatic` });
  }
  return faults.length ? { faults } : undefined;
}

function pieFaults(g: XNode, series: Series[], s: Series): Fault[] {
  const out: Fault[] = [];
  const all = values(s);
  const total = s.labels.find((l, i) => TOTAL.test(l) && s.values[i] !== undefined);
  if (all.some((v) => v < 0)) out.push({ gate: "hard", detail: "a pie with a negative value: a slice cannot show it. Use columns" });
  else if (total !== undefined && all.length > 2) out.push({ gate: "hard", detail: `the pie has a slice called ${quote(total)}: the whole is counted twice, so every other slice is drawn too small. Take it out of the range` });
  else if (s.format.includes("%") && all.length > 1) {
    // Ô ghi 0,45 với dạng phần trăm, hay ghi thẳng 45 với dạng 0"%".
    const whole = /"[^"]*%[^"]*"|\\%/.test(s.format) ? 100 : 1;
    const sum = all.reduce((a, v) => a + v, 0) / whole;
    // Làm tròn từng lát thì tổng lệch tối đa nửa phần trăm cho mỗi lát.
    if (Math.abs(sum - 1) > all.length * 0.005) out.push({ gate: "hard", detail: `the slices add up to ${say(sum * 100)}%, not 100%: a pie shows the parts of one whole. If one answer can count in two slices, use bars` });
  }
  if (g.name !== "c:doughnutChart" && series.length > 1) out.push({ gate: "soft", detail: `the pie is given ${series.length} series and draws only the first (${quote(s.name)}): ${places(series.slice(1).map((x) => quote(x.name)))} not shown` });
  return out;
}

/** Nhãn gõ tay chỉ có một con số (thêm được đơn vị): số đó phải là số của điểm nó đứng trên, có thể đã làm tròn hay đổi sang nghìn, triệu, tỷ. */
const LONE = /^([-−]?\d[\d.,\s]*?)\s*(?:%|₫|\$|€|[\p{L}/²³.]{1,12}(?:\s[\p{L}/²³.]{1,12})?)?$/u;
function typedLabels(s: Series, pie: boolean): string[] {
  const sum = values(s).reduce((a, v) => a + Math.abs(v), 0);
  return (s.node.at("c:dLbls")?.each("c:dLbl") ?? []).flatMap((l) => {
    const rich = l.at("c:tx", "c:rich");
    const i = number(l.at("c:idx"));
    const v = i === undefined ? undefined : s.values[i];
    // Trường [VALUE], [CELLRANGE] tự đổi theo dữ liệu: không phải gõ tay.
    if (!rich || v === undefined || rich.all("a:fld").length || on(l.at("c:delete"))) return [];
    const text = rich.all("a:t").map((t) => t.text).join("").trim();
    const m = text.length > 40 ? null : LONE.exec(text);
    if (!m || /^(19|20)\d\d$/.test(text)) return [];
    const percent = text.includes("%");
    // "12%" trên cột doanh thu là mức tăng, không phải giá trị của cột.
    if (percent && !pie && !s.format.includes("%")) return [];
    const right = [v, ...(pie && sum ? [(v / sum) * 100] : []), ...(percent ? [v * 100] : [])];
    if (readings(m[1]!).some((r) => right.some((x) => [1, 1e3, 1e6, 1e9].some((k) => Math.abs(r.n * k - x) <= r.slack * k * 1.001)))) return [];
    return [`the label typed on ${quote(s.labels[i!]?.trim() || `point ${i! + 1}`, 32)} says ${quote(text, 32)}, and the data behind it is ${say(v)}${pie && sum ? ` (${say(Math.round((v / sum) * 1000) / 10)}% of the pie)` : ""}. Use the automatic label, or correct the number`];
  });
}
/** Mọi cách đọc một con số viết tay: dấu chấm và phẩy là phân nhóm hay là phần thập phân. */
function readings(raw: string): Array<{ n: number; slack: number }> {
  const s = raw.replace(/−/g, "-").replace(/\s/g, "").replace(/[.,]$/, "");
  const out = [{ n: Number(s.replace(/[.,]/g, "")), slack: 0.5 }];
  const at = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  if (at > 0) out.push({ n: Number(`${s.slice(0, at).replace(/[.,]/g, "")}.${s.slice(at + 1)}`), slack: 0.5 * 10 ** -(s.length - at - 1) });
  return out.filter((r) => Number.isFinite(r.n));
}

/** Màu của các mảng, khi tệp ghi thẳng hay lấy nguyên từ bảng màu của tệp. Màu tính bằng phép khác (đậm thêm, bóng, ảnh, chuyển màu) thì không đoán. */
class Palette {
  private readonly theme = new Map<string, RGB>();
  constructor(f: OfficeFile) {
    const root = f.xml(f.names.find((n) => /\/theme\/theme1\.xml$/i.test(n)));
    for (const k of root?.all("a:clrScheme")[0]?.kids ?? []) {
      const hex = k.at("a:srgbClr")?.attr("val") ?? k.at("a:sysClr")?.attr("lastClr") ?? "";
      if (/^[\da-f]{6}$/i.test(hex)) this.theme.set(k.name.slice(2), parseHex(`#${hex}`));
    }
    for (const [as, from] of [["tx1", "dk1"], ["bg1", "lt1"], ["tx2", "dk2"], ["bg2", "lt2"]] as const) if (this.theme.has(from)) this.theme.set(as, this.theme.get(from)!);
  }
  private solid(fill: XNode | undefined): RGB | undefined {
    const c = fill?.kids[0];
    if (!c || c.kids.length) return undefined;
    const v = c.attr("val") ?? "";
    return c.name === "a:srgbClr" && /^[\da-f]{6}$/i.test(v) ? parseHex(`#${v}`) : c.name === "a:schemeClr" ? this.theme.get(v) : undefined;
  }
  /** Mảng nào khó phân biệt với thứ nằm sát nó. Hình có ghi số ngay trên mảng thì người xem không phải dựa vào màu, nên bỏ qua. */
  faint(root: XNode, plot: XNode, g: XNode, series: Series[]): string | undefined {
    if (g.all("c:dLbls").some((l) => ["c:showVal", "c:showPercent", "c:showCatName"].some((k) => on(l.at(k))))) return undefined;
    const apart = (a: RGB, b: RGB): number => ratio(luminance(...a), luminance(...b));
    const low: Array<{ text: string; r: number }> = [];
    if (ROUND.test(g.name)) {
      const s = series[0];
      const slices = (s?.values ?? []).flatMap((v, i) => (v ? [i] : [])).map((i) => {
        const own = s!.node.each("c:dPt").find((p) => number(p.at("c:idx")) === i)?.at("c:spPr") ?? s!.node.at("c:spPr");
        return { name: s!.labels[i]?.trim() || `slice ${i + 1}`, fill: this.solid(own?.at("a:solidFill")), line: this.solid(own?.at("a:ln", "a:solidFill")) };
      });
      for (let i = 0; i < slices.length && slices.length > 1; i++) {
        const [a, b] = [slices[i]!, slices[(i + 1) % slices.length]!];
        if (!a.fill || !b.fill || (slices.length === 2 && i)) continue;
        const line = a.line ?? b.line;
        const r = Math.max(apart(a.fill, b.fill), line ? Math.min(apart(line, a.fill), apart(line, b.fill)) : 0);
        if (r < 3) low.push({ text: `${quote(a.name, 24)} (${toHex(...a.fill)}) and ${quote(b.name, 24)} (${toHex(...b.fill)})`, r });
      }
    } else if (UPRIGHT.test(g.name)) {
      const ground = [plot.at("c:spPr"), root.at("c:spPr")].find((p) => p?.kids.some((k) => /Fill$/.test(k.name) && k.name !== "a:noFill"));
      const back: RGB | undefined = ground ? this.solid(ground.at("a:solidFill")) : [255, 255, 255];
      for (const s of back ? series : []) {
        const fill = s.hidden ? undefined : this.solid(s.node.at("c:spPr", "a:solidFill"));
        if (!fill) continue;
        const line = this.solid(s.node.at("c:spPr", "a:ln", "a:solidFill"));
        const r = Math.max(apart(fill, back!), line ? apart(line, back!) : 0);
        if (r < 3) low.push({ text: `${quote(s.name, 24)} (${toHex(...fill)}) and its background (${toHex(...back!)})`, r });
      }
    }
    if (!low.length) return undefined;
    const shown = low.sort((a, b) => a.r - b.r).slice(0, 3).map((x) => `${x.text} differ by ${(Math.floor(x.r * 100) / 100).toFixed(2)}:1`);
    return `${shown.join(", ")}${low.length > 3 ? `, and ${low.length - 3} more` : ""}: next to each other they need 3:1. Change a colour, add a dark outline, or write the numbers on the shapes`;
  }
}
