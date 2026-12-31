import { count, type DocFinding, places, quote } from "../doc/text.js";
import { type Bitmap, type Lab, labDist, luminance, median, oklab, ratio, toHex } from "../image/pixels.js";
import type { Box, RGB } from "./ink.js";
import type { ChartRegion } from "./regions.js";
import type { ArtMark, ArtRow } from "./sheet.js";

/**
 * Biểu đồ trong một bức ảnh. Người xem chép con số in trên hình và khoanh từng cột; máy đo chiều dài thật của cột, góc thật của lát, rồi so. Không đoán số
 * từ hình, không nhận dạng loại biểu đồ. Ngưỡng và nguồn: docs/tieu-chi-tai-lieu-va-hinh.md, mục 5.
 */
export interface JudgedCharts {
  findings: DocFinding[];
  /** Biểu đồ chưa đo được, kèm lý do. */
  gaps: string[];
  marks: ArtMark[];
  rows: ArtRow[];
}
interface Placed {
  label: string;
  value: number;
  color: RGB;
  box?: Box;
}

const at = (bm: Bitmap, x: number, y: number): RGB => {
  const i = (Math.min(bm.h - 1, Math.max(0, Math.round(y))) * bm.w + Math.min(bm.w - 1, Math.max(0, Math.round(x)))) * 4;
  return [bm.data[i]!, bm.data[i + 1]!, bm.data[i + 2]!];
};
const between = (a: RGB, b: RGB): number => ratio(luminance(...a), luminance(...b));
/** Màu khai bằng mắt lệch màu thật chừng này là cùng (oklab). */
const NEAR = 0.12;
const SAME = 0.045;

/** Một cột: mực của nó bắt đầu và kết thúc ở đâu dọc theo chiều dài, và màu thật của nó. */
interface Bar {
  from: number;
  to: number;
  fill: RGB;
  /** Màu ngay cạnh cột, chỗ không có cột nào. */
  beside: RGB;
}
function barOf(bm: Bitmap, v: Placed, up: boolean): Bar | string {
  const b = v.box!;
  // Trục dọc theo chiều dài của cột là "xa", trục kia là "ngang": cột đứng và thanh nằm dùng chung một phép đo.
  const [far0, farN, side0, sideN, most] = up ? [b.y, b.h, b.x, b.w, bm.h] : [b.x, b.w, b.y, b.h, bm.w];
  const read = (far: number, side: number): RGB => (up ? at(bm, side, far) : at(bm, far, side));
  const lanes = Array.from({ length: 9 }, (_, i) => side0 + sideN * (0.3 + 0.05 * i));
  const want = oklab(...v.color);
  // Màu thật: điểm gần màu khai nhất ở phần lõi, lấy trung vị để chữ ghi trong cột không xen vào.
  const core: RGB[] = [];
  for (let i = 0; i < 60; i++) for (const s of lanes) {
    const q = read(far0 + farN * (0.02 + (0.96 * i) / 59), s);
    if (labDist(oklab(...q), want) < NEAR) core.push(q);
  }
  if (core.length < 25) return `the box of ${quote(v.label)} holds almost nothing of the colour ${toHex(...v.color)}`;
  const fill = [0, 1, 2].map((k) => Math.round(median(core.map((q) => q[k]!)))) as RGB;
  const lab = oklab(...fill);
  const inked = (far: number): boolean => lanes.filter((s) => labDist(oklab(...read(far, s)), lab) < SAME * 1.6).length >= 5;
  // Khung khoanh bằng mắt lệch vài điểm: tìm mép ra ngoài khung một quãng, nhưng không sang cột xếp chồng khác màu.
  const slack = Math.max(6, farN * 0.12);
  const [lo, hi] = [Math.max(0, Math.floor(far0 - slack)), Math.min(most - 1, Math.ceil(far0 + farN + slack))];
  let [from, to] = [-1, -1];
  for (let f = lo; f <= hi; f++) if (inked(f)) {
    if (from < 0) from = f;
    to = f;
  }
  if (from < 0) return `no solid ${toHex(...fill)} was found in the box of ${quote(v.label)}`;
  // Còn mực ở chính mép vùng tìm: khung khoanh hụt, số đo sẽ ngắn hơn thật.
  if ((from === lo && lo > 0) || (to === hi && hi < most - 1)) return `${quote(v.label)} goes on past its box: draw the box around the whole ${up ? "column" : "bar"}`;
  const out = [side0 - Math.max(3, sideN * 0.12), side0 + sideN + Math.max(3, sideN * 0.12)].map((s) => read((from + to) / 2, s)).filter((q) => labDist(oklab(...q), lab) > SAME);
  return { from, to: to + 1, fill, beside: out[0] ?? read(from - 4, side0 + sideN / 2) };
}

const say = (v: number): string => String(Number(v.toPrecision(3)));
const times = (v: number): string => `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10} times`;

/** Cột có dài đúng theo con số không: L = k·|v|. Không đúng mà vẫn thẳng hàng theo L = k·|v| + b thì trục bắt đầu từ một số khác 0. */
function barFault(name: string, up: boolean, all: Array<{ v: Placed; bar: Bar }>): string | { gap: string } | undefined {
  const word = up ? "columns" : "bars";
  const foot = (x: { v: Placed; bar: Bar }): number => ((x.v.value < 0) === up ? x.bar.from : x.bar.to);
  const long = all.map((x) => x.bar.to - x.bar.from);
  const feet = all.map(foot);
  const base = median(feet);
  const longest = Math.max(...long);
  const off = Math.max(3, longest * 0.02);
  if (feet.some((f) => Math.abs(f - base) > off)) return { gap: `the ${word} of ${quote(name)} do not start from one line (stacked, floating, or a box drawn wrong)` };
  const size = all.map((x) => Math.abs(x.v.value));
  if (size.every((v) => v === 0)) return { gap: `every value of ${quote(name)} is 0` };
  const top = Math.max(...size);
  // Mỗi cột đo lệch tới hai điểm ảnh, và chân cột có thể bị đường trục che.
  const k = long.reduce((a, l, i) => a + l * size[i]!, 0) / size.reduce((a, v) => a + v * v, 0);
  const slip = Math.max(3, longest * 0.025);
  if (long.every((l, i) => Math.abs(l - k * size[i]!) <= slip)) return undefined;
  const [ml, ms] = [long.reduce((a, l) => a + l, 0) / long.length, size.reduce((a, v) => a + v, 0) / size.length];
  const spread = size.reduce((a, v) => a + (v - ms) ** 2, 0);
  const a = spread ? long.reduce((q, l, i) => q + (l - ml) * (size[i]! - ms), 0) / spread : 0;
  const b = ml - a * ms;
  const least = size.indexOf(Math.min(...size));
  const most = size.indexOf(top);
  const drawn = long[most]! / Math.max(1, long[least]!);
  if (a > 0 && long.every((l, i) => Math.abs(l - a * size[i]! - b) <= slip)) {
    const zero = -b / a;
    if (zero > 0) return `the ${word} of ${quote(name)} start at about ${say(zero)}, not at 0: ${quote(all[most]!.v.label)} is drawn ${times(drawn)} as long as ${quote(all[least]!.v.label)}, and the numbers say ${times(top / Math.max(size[least]!, 1e-9))}. Start the axis at 0, or show the same numbers as dots or a line`;
    return `the ${word} of ${quote(name)} are all longer than their numbers by the same piece (${quote(all[most]!.v.label)} is drawn ${times(drawn)} as long as ${quote(all[least]!.v.label)}, and the numbers say ${times(top / Math.max(size[least]!, 1e-9))}): make the lengths follow the numbers from 0`;
  }
  // Tỉ lệ của số đông là thước: cột nào lệch khỏi nó là cột vẽ sai hay ghi sai.
  const per = median(long.flatMap((l, i) => (size[i]! ? [l / size[i]!] : [])));
  const wrong = all.map((x, i) => ({ x, i, d: Math.abs(long[i]! - per * size[i]!) })).filter((q) => q.d > slip).sort((p, q) => q.d - p.d);
  if (!wrong.length) return undefined;
  return `the ${word} of ${quote(name)} do not follow their numbers: ${wrong.slice(0, 3).map(({ x, i }) => `${quote(x.v.label)} says ${say(x.v.value)} and is drawn as ${say((long[i]! / per) * Math.sign(x.v.value || 1))}`).join(", ")}. Correct the drawing or the number`;
}

interface Slice {
  share: number;
  fill: RGB;
}
/** Phần của từng lát trên vành tròn, và các cặp lát nằm cạnh nhau. */
function slicesOf(bm: Bitmap, box: Box, values: Placed[]): { slices: Slice[]; pairs: Array<{ a: number; b: number; edge: RGB[] }> } | string {
  const [cx, cy, rx, ry] = [box.x + box.w / 2, box.y + box.h / 2, box.w / 2, box.h / 2];
  const want = values.map((v) => oklab(...v.color));
  for (let i = 0; i < want.length; i++) for (let j = i + 1; j < want.length; j++) if (labDist(want[i]!, want[j]!) < SAME) return `${quote(values[i]!.label)} and ${quote(values[j]!.label)} are given the same colour, so their slices cannot be told apart`;
  const nearest = (lab: Lab): number => {
    let [best, d] = [-1, NEAR];
    want.forEach((w, i) => {
      const q = labDist(lab, w);
      if (q < d) [best, d] = [i, q];
    });
    return best;
  };
  // Ba vòng gần mép: bánh rỗng ruột có lỗ tới sáu phần mười bán kính, còn nhãn thường nằm phía trong hơn.
  const N = 2880;
  const rings = [0.72, 0.8, 0.88];
  const who = new Int16Array(N).fill(-1);
  const seen = values.map((): RGB[] => []);
  for (let i = 0; i < N; i++) {
    const t = (i / N) * 2 * Math.PI;
    const votes = rings.map((r) => {
      const q = at(bm, cx + Math.sin(t) * rx * r, cy - Math.cos(t) * ry * r);
      const k = nearest(oklab(...q));
      if (k >= 0) seen[k]!.push(q);
      return k;
    });
    who[i] = votes.find((k) => k >= 0 && votes.filter((o) => o === k).length >= 2) ?? -1;
  }
  const tally = values.map((_, k) => who.reduce((a, w) => a + (w === k ? 1 : 0), 0));
  const all = tally.reduce((a, n) => a + n, 0);
  if (all < N * 0.8) return "less than four fifths of the ring has one of the given colours: check the box (it goes around the circle only) and the colours";
  const none = tally.findIndex((n) => !n);
  if (none >= 0 && values[none]!.value > 0) return `no slice has the colour given for ${quote(values[none]!.label)}`;
  const slices = values.map((v, k): Slice => ({ share: tally[k]! / all, fill: seen[k]!.length ? ([0, 1, 2].map((c) => Math.round(median(seen[k]!.map((q) => q[c]!)))) as RGB) : v.color }));
  // Chỗ hai lát gặp nhau: phần không thuộc lát nào ở giữa là đường kẻ ngăn.
  const pairs = new Map<string, { a: number; b: number; edge: RGB[] }>();
  const first = who.findIndex((w) => w >= 0);
  let last = who[first]!;
  let edge: RGB[] = [];
  for (let n = 1; n <= N; n++) {
    const i = (first + n) % N;
    const w = who[i]!;
    const t = (i / N) * 2 * Math.PI;
    if (w < 0) edge.push(at(bm, cx + Math.sin(t) * rx * 0.8, cy - Math.cos(t) * ry * 0.8));
    else {
      if (w !== last) {
        const key = [last, w].sort((p, q) => p - q).join(" ");
        if (!pairs.has(key)) pairs.set(key, { a: last, b: w, edge });
      }
      [last, edge] = [w, []];
    }
  }
  return { slices, pairs: [...pairs.values()] };
}

const TOTAL = /^\s*(tổng( cộng| số)?|cộng|total|sum|all)\s*$/iu;
const FEW_COLOURS = 4;
const need = 3;

export function judgeCharts(bm: Bitmap, charts: ChartRegion[], where: string): JudgedCharts {
  const out: JudgedCharts = { findings: [], gaps: [], marks: [], rows: [] };
  for (const [i, c] of charts.entries()) {
    const id = `C${i + 1}`;
    let state: ArtMark["state"] = "ok";
    const add = (gate: DocFinding["gate"], check: string, detail: string): void => {
      state = "bad";
      out.findings.push({ gate, check, where: `${where}${where ? " " : ""}chart ${id}`, detail, fix: "source" });
    };
    const gap = (why: string): void => {
      if (state === "ok") state = "unknown";
      out.gaps.push(why);
    };
    const faint = (pairs: Array<{ a: string; b: string; r: number }>): void => {
      const low = pairs.filter((p) => p.r < need).sort((p, q) => p.r - q.r);
      if (low.length) add("soft", "chart-colour", `${low.slice(0, 3).map((p) => `${p.a} and ${p.b} differ by ${(Math.floor(p.r * 100) / 100).toFixed(2)}:1`).join(", ")}${low.length > 3 ? `, and ${low.length - 3} more` : ""}: next to each other they need ${need}:1. Change a colour, or put a line of 3:1 between them`);
    };
    const hues: RGB[] = [];
    for (const v of c.values) if (!hues.some((h) => labDist(oklab(...h), oklab(...v.color)) < SAME)) hues.push(v.color);
    let shown = count(c.values.length, "value");
    if (c.kind === "column" || c.kind === "bar") {
      const up = c.kind === "column";
      const read = c.values.map((v) => ({ v, bar: barOf(bm, v, up) }));
      const bad = read.find((x): x is typeof x & { bar: string } => typeof x.bar === "string");
      if (bad) gap(`${quote(c.name)}: ${bad.bar}`);
      else {
        const all = read as Array<{ v: Placed; bar: Bar }>;
        const fault = all.length > 1 ? barFault(c.name, up, all) : { gap: `${quote(c.name)} has one ${c.kind} only: there is nothing to compare its length with` };
        if (typeof fault === "string") add("hard", "chart", fault);
        else if (fault) gap(fault.gap);
        const seen = new Set<string>();
        faint(all.flatMap(({ v, bar }) => {
          const key = toHex(...bar.fill);
          if (seen.has(key)) return [];
          seen.add(key);
          return [{ a: `${quote(v.label)} (${key})`, b: `its background (${toHex(...bar.beside)})`, r: between(bar.fill, bar.beside) }];
        }));
      }
    } else if (c.kind === "pie") {
      const total = c.values.find((v) => TOTAL.test(v.label));
      const sum = c.values.reduce((a, v) => a + v.value, 0);
      if (c.values.some((v) => v.value < 0)) add("hard", "chart", `${quote(c.name)} has a negative value: a slice cannot show it. Use columns`);
      else if (total && c.values.length > 2) add("hard", "chart", `${quote(c.name)} has a slice called ${quote(total.label)}: the whole is counted twice, so every other slice is drawn too small. Take it out`);
      else {
        // Số làm tròn thì tổng lệch tối đa nửa đơn vị cho mỗi lát.
        if (c.unit === "%" && Math.abs(sum - 100) > Math.max(0.5, c.values.length * 0.5)) add("hard", "chart", `the slices of ${quote(c.name)} add up to ${say(sum)}%, not 100%`);
        const got = sum > 0 ? slicesOf(bm, c.box, c.values) : "every value is 0";
        if (typeof got === "string") gap(`${quote(c.name)}: ${got}`);
        else {
          const wrong = got.slices.map((s, k) => ({ v: c.values[k]!, drawn: s.share, said: c.values[k]!.value / sum })).filter((s) => Math.abs(s.drawn - s.said) > 0.02).sort((p, q) => Math.abs(q.drawn - q.said) - Math.abs(p.drawn - p.said));
          if (wrong.length) add("hard", "chart", `the slices of ${quote(c.name)} do not follow their numbers: ${wrong.slice(0, 3).map((s) => `${quote(s.v.label)} is ${Math.round(s.said * 100)}% of the total and is drawn as ${Math.round(s.drawn * 100)}%`).join(", ")}. Correct the drawing or the number`);
          faint(got.pairs.filter((p) => !p.edge.length || Math.max(...p.edge.flatMap((q) => [Math.min(between(q, got.slices[p.a]!.fill), between(q, got.slices[p.b]!.fill))])) < need)
            .map((p) => ({ a: `${quote(c.values[p.a]!.label)} (${toHex(...got.slices[p.a]!.fill)})`, b: `${quote(c.values[p.b]!.label)} (${toHex(...got.slices[p.b]!.fill)})`, r: between(got.slices[p.a]!.fill, got.slices[p.b]!.fill) })));
        }
        if (Math.abs(c.box.w / c.box.h - 1) > 0.06) add("soft", "chart", `${quote(c.name)} is drawn as a tilted, 3D pie (${Math.round(c.box.w)} × ${Math.round(c.box.h)}): the slices in front look larger than they are. Draw it flat`);
      }
    } else {
      shown = count(c.values.length, "line");
      gap(`${quote(c.name)}: a line chart is not measured, only its number of colours. Read its axis yourself`);
    }
    if (hues.length > FEW_COLOURS) add("soft", "chart-colour", `${quote(c.name)} uses ${hues.length} colours to tell things apart, and ${FEW_COLOURS} is as many as people keep in mind: group the small ones, or use one colour and write the names next to the shapes`);
    out.marks.push({ id, box: c.box, state });
    out.rows.push({ id, text: `${c.name}: ${places(c.values.map((v) => `${v.label} ${v.value}${c.unit ?? ""}`), 6)}`, contrast: "", size: shown, state });
  }
  return out;
}
