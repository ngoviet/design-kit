// Biểu đồ trong ảnh: máy đo chiều dài cột, góc lát, rồi so với con số người xem chép lại.
import { describe, expect, it } from "vitest";
import { judgeCharts } from "../src/art/charts.js";
import type { ChartRegion } from "../src/art/regions.js";
import type { Bitmap } from "../src/image/pixels.js";
import { type C, fill, plain } from "./art-mau.js";

const WHITE: C = [255, 255, 255];
const [BLUE, RED, GREEN, GOLD, PURPLE]: [C, C, C, C, C] = [[20, 90, 170], [190, 40, 40], [20, 120, 60], [240, 190, 40], [110, 50, 150]];
const say = (bm: Bitmap, c: ChartRegion): string[] => {
  const j = judgeCharts(bm, [c], "");
  return [...j.findings.map((f) => `${f.gate} ${f.check}: ${f.detail}`), ...j.gaps.map((g) => `gap: ${g}`)];
};
interface Col { value: number; long?: number; color?: C }
/** Dãy cột (hay thanh) chân ở một đường, dài đúng theo số trừ khi `long` nói khác. */
function bars(cols: Col[], o: { kind?: "column" | "bar"; k?: number; zero?: number; slip?: number; bg?: C; labels?: boolean } = {}): [Bitmap, ChartRegion] {
  const { kind = "column", k = 4, zero = 0, slip = 0, bg = WHITE } = o;
  const bm = plain(1000, 1000, bg);
  const base = 500;
  const values = cols.map((c, i) => {
    const long = Math.round(c.long ?? Math.abs(c.value - zero) * k);
    const [side, far] = [100 + i * 110, kind === "column" ? (c.value < 0 ? base : base - long) : c.value < 0 ? base - long : base];
    const box = kind === "column" ? { x: side, y: far, w: 70, h: long } : { x: far, y: side, w: long, h: 70 };
    fill(bm, box.x, box.y, box.w, box.h, c.color ?? BLUE);
    // Con số ghi trong thân cột, và nhãn trên đỉnh.
    if (o.labels) for (let n = 0; n < 4; n++) fill(bm, box.x + 14 + n * 11, box.y + box.h / 2 - 8, 6, 16, WHITE);
    return { label: `T${i + 1}`, value: c.value, color: c.color ?? BLUE, box: { x: box.x + slip, y: box.y - slip, w: box.w - slip, h: box.h + slip } };
  });
  return [bm, { name: "bán ra", kind, box: { x: 60, y: 60, w: 900, h: 900 }, page: 1, values }];
}
function pie(parts: Array<{ value: number; drawn?: number; color: C; label?: string }>, o: { hole?: number; gap?: number; flat?: number; unit?: string; bg?: C } = {}): [Bitmap, ChartRegion] {
  const [r, ry] = [300, 300 * (o.flat ?? 1)];
  const bm = plain(800, 800, o.bg ?? WHITE);
  const all = parts.reduce((a, p) => a + (p.drawn ?? p.value), 0);
  for (let y = 0; y < 800; y++) for (let x = 0; x < 800; x++) {
    const [u, v] = [(x + 0.5 - 400) / r, (y + 0.5 - 400) / ry];
    const d = Math.hypot(u, v);
    if (d > 1 || d < (o.hole ?? 0)) continue;
    let t = (Math.atan2(u, -v) / (2 * Math.PI) + 1) % 1;
    for (const p of parts) {
      const s = (p.drawn ?? p.value) / all;
      if (t < s) {
        const edge = Math.min(t, s - t) * 2 * Math.PI * d * r;
        if (edge >= (o.gap ?? 0) / 2) bm.data.set([...p.color, 255], (y * 800 + x) * 4);
        break;
      }
      t -= s;
    }
  }
  return [bm, { name: "tỉ trọng", kind: "pie", box: { x: 100, y: 400 - ry, w: 600, h: 2 * ry }, page: 1, unit: o.unit ?? "%", values: parts.map((p, i) => ({ label: p.label ?? `N${i + 1}`, value: p.value, color: p.color })) }];
}

describe("cột và thanh", () => {
  it.each([["column", 0], ["bar", 0], ["column", 4], ["bar", 4]] as const)("%s dài đúng theo số, khung khoanh lệch %d điểm: không có gì", (kind, slip) => {
    expect(say(...bars([{ value: 40 }, { value: 75 }, { value: 100 }], { kind, slip, labels: true }))).toEqual([]);
  });
  it("trục bắt đầu từ 80: nói ra số đó và chênh lệch bị thổi lên mấy lần", () => {
    const [only, ...more] = say(...bars([{ value: 90 }, { value: 95 }, { value: 110 }], { zero: 80, k: 12 }));
    expect(more).toEqual([]);
    expect(only).toMatch(/^hard chart: the columns of "bán ra" start at about 80, not at 0: "T3" is drawn 3 times as long as "T1", and the numbers say 1\.2 times/);
  });
  it("một cột vẽ dài hơn số của nó: chỉ đúng cột đó, và nói nó đang vẽ thành bao nhiêu", () => {
    const [only, ...more] = say(...bars([{ value: 40 }, { value: 50, long: 300 }, { value: 60 }, { value: 80 }]));
    expect(more).toEqual([]);
    expect(only).toMatch(/^hard chart: the columns of "bán ra" do not follow their numbers: "T2" says 50 and is drawn as 75\./);
  });
  it("số âm đi xuống từ cùng một chân", () => {
    expect(say(...bars([{ value: 60 }, { value: -30 }, { value: 45 }]))).toEqual([]);
    expect(say(...bars([{ value: 60 }, { value: -30 }, { value: 45 }], { kind: "bar" }))).toEqual([]);
  });
  it("cột nhạt màu trên nền: mềm, dưới 3:1", () => {
    expect(say(...bars([{ value: 40, color: GOLD }, { value: 75, color: GOLD }]))).toEqual([expect.stringMatching(/^soft chart-colour: "T1" \(#f0be28\) and its background \(#ffffff\) differ by 1\.\d\d:1/)]);
  });
  it("ba cột nhạt cùng một màu thì nói một lần", () => {
    const [only, ...more] = say(...bars([40, 60, 75].map((value) => ({ value, color: GOLD }))));
    expect(more).toEqual([]);
    expect(only).not.toContain('"T2"');
  });
  it("cột tô bằng nét gạch chéo, hay mọi con số là 0: chưa đo, không bịa ra lỗi", () => {
    const [bm, c] = bars([{ value: 40 }, { value: 75 }, { value: 100 }]);
    for (const v of c.values) for (let y = v.box!.y; y < v.box!.y + v.box!.h; y++) for (let x = v.box!.x; x < v.box!.x + v.box!.w; x++) if ((x + y) % 24 > 5) fill(bm, x, y, 1, 1, WHITE);
    const hatched = judgeCharts(bm, [c], "");
    expect(hatched.findings).toEqual([]);
    expect(hatched.gaps).toHaveLength(1);
    expect(hatched.marks.map((m) => m.state)).toEqual(["unknown"]);
    expect(say(...bars([{ value: 0, long: 120 }, { value: 0, long: 200 }]))).toEqual([expect.stringMatching(/^gap: every value of "bán ra" is 0/)]);
  });
  it("chỗ không chắc thì là chưa đo: màu khai sai, khung hụt, chân lệch, một cột", () => {
    const [bm, c] = bars([{ value: 40 }, { value: 75 }]);
    const change = (n: number, v: Partial<ChartRegion["values"][number]>): ChartRegion => ({ ...c, values: c.values.map((x, i) => (i === n ? { ...x, ...v } : x)) });
    expect(say(bm, change(0, { color: RED }))).toEqual([expect.stringMatching(/^gap: .*the box of "T1" holds almost nothing of the colour #be2828/)]);
    expect(say(bm, change(1, { box: { x: 210, y: 300, w: 70, h: 80 } }))).toEqual([expect.stringMatching(/^gap: .*"T2" goes on past its box/)]);
    expect(say(bm, { ...c, values: c.values.slice(0, 1) })).toEqual([expect.stringMatching(/^gap: .*one column only/)]);
    fill(bm, 100, 300, 70, 200, WHITE);
    fill(bm, 100, 200, 70, 160, BLUE);
    expect(say(bm, change(0, { box: { x: 100, y: 200, w: 70, h: 160 } }))).toEqual([expect.stringMatching(/^gap: .*do not start from one line/)]);
  });
});

describe("bánh tròn", () => {
  const four = [{ value: 40, color: BLUE }, { value: 30, color: GOLD }, { value: 20, color: RED }, { value: 10, color: [240, 240, 235] as C }];
  it("lát đúng theo số, đặc hay rỗng ruột: không có lỗi cứng", () => {
    expect(say(...pie(four, { bg: [30, 30, 30] })).filter((s) => !s.startsWith("soft"))).toEqual([]);
    expect(say(...pie(four, { bg: [30, 30, 30], hole: 0.6 })).filter((s) => !s.startsWith("soft"))).toEqual([]);
  });
  it("một lát vẽ to hơn số của nó", () => {
    expect(say(...pie([{ value: 40, drawn: 55, color: BLUE }, { value: 60, drawn: 45, color: GOLD }]))).toEqual([expect.stringMatching(/^hard chart: the slices of "tỉ trọng" do not follow their numbers: .*"N1" is 40% of the total and is drawn as 55%/)]);
  });
  it("cộng lại khác 100%; làm tròn lệch một đơn vị thì không tính", () => {
    expect(say(...pie([{ value: 50, color: BLUE }, { value: 40, color: GOLD }, { value: 25, color: BLUE.map((v) => 255 - v) as C }])).filter((s) => s.startsWith("hard"))).toEqual([expect.stringMatching(/add up to 115%, not 100%/)]);
    expect(say(...pie([{ value: 33, color: BLUE }, { value: 33, color: GOLD }, { value: 33, color: [150, 20, 20] }], { gap: 6 })).filter((s) => s.startsWith("hard"))).toEqual([]);
  });
  it("có lát tên Tổng: đếm hai lần", () => {
    expect(say(...pie([{ value: 30, color: BLUE }, { value: 70, color: GOLD }, { value: 100, color: RED, label: "Tổng cộng" }], { unit: "triệu" }))).toEqual([expect.stringMatching(/^hard chart: .*slice called "Tổng cộng"/)]);
  });
  it("hai lát kề nhau gần màu nhau: mềm; có khe trắng ngăn giữa thì thôi", () => {
    const near = [{ value: 50, color: BLUE }, { value: 50, color: [110, 50, 40] as C }];
    expect(say(...pie(near))).toEqual([expect.stringMatching(/^soft chart-colour: "N1" \(#145aaa\) and "N2" \(#6e3228\) differ by 1\.\d\d:1/)]);
    expect(say(...pie(near, { gap: 8 }))).toEqual([]);
  });
  it("bánh vẽ nghiêng kiểu 3D: mềm. Quá bốn màu: mềm", () => {
    expect(say(...pie([{ value: 50, color: BLUE }, { value: 50, color: GOLD }], { flat: 0.6 }))).toEqual([expect.stringMatching(/^soft chart: .*tilted, 3D pie/)]);
    expect(say(...pie([BLUE, GOLD, RED, GREEN, PURPLE].map((color) => ({ value: 20, color })), { gap: 8 }))).toEqual([expect.stringMatching(/^soft chart-colour: .*uses 5 colours/)]);
  });
  it("tương phản tính theo màu thật trên hình, không theo màu khai áng chừng", () => {
    const [bm, c] = pie([{ value: 50, color: [117, 117, 117] }, { value: 50, color: [48, 48, 48] }]);
    c.values[0]!.color = [133, 133, 133];
    expect(say(bm, c)).toEqual([expect.stringMatching(/^soft chart-colour: "N1" \(#757575\) and "N2" \(#303030\) differ by 2\.\d\d:1/)]);
  });
  it("số âm không vẽ thành lát được; lát có số mà không thấy trên hình thì hỏi lại", () => {
    expect(say(...pie([{ value: 60, color: BLUE }, { value: -20, drawn: 20, color: GOLD }], { unit: "triệu" }))).toEqual([expect.stringMatching(/^hard chart: .*has a negative value/)]);
    expect(say(...pie([{ value: 50, color: BLUE }, { value: 30, color: GOLD }, { value: 20, drawn: 0, color: RED }]))).toEqual([expect.stringMatching(/^gap: .*no slice has the colour given for "N3"/)]);
  });
  it("khung không ôm vòng tròn, hay hai lát khai cùng màu: chưa đo", () => {
    const [bm, c] = pie(four, { bg: [30, 30, 30] });
    expect(say(bm, { ...c, box: { x: 0, y: 0, w: 800, h: 800 } })).toEqual([expect.stringMatching(/^gap: .*four fifths of the ring/)]);
    expect(say(bm, { ...c, values: c.values.map((v) => ({ ...v, color: BLUE })) })).toEqual([expect.stringMatching(/^gap: .*are given the same colour/)]);
  });
  it("biểu đồ đường: nói là chưa đo", () => {
    expect(say(plain(100, 100, WHITE), { name: "khách", kind: "line", box: { x: 0, y: 0, w: 100, h: 100 }, page: 1, values: [{ label: "A", value: 1, color: BLUE }] })).toEqual([expect.stringMatching(/^gap: .*a line chart is not measured/)]);
  });
});
