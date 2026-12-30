import { type Bitmap, clamp01, type Lab, labDist, luminance, oklab, ratio, toHex } from "../image/pixels.js";

/**
 * Đo chữ đã nằm chết trong ảnh. Người (hay agent) khoanh vùng và nói màu chữ gần đúng, hoặc lớp chữ Photoshop đưa khuôn nét; phần còn lại do máy đo:
 * màu thật của nét, nền sát nét, cỡ chữ. Không tách được nét khỏi nền thì trả lý do, không trả số.
 */
export type RGB = [number, number, number];
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Ink {
  fg: RGB;
  /** Nền ở chỗ kém nhất mà chữ còn đi qua (phần mười kém nhất của vành quanh nét): đúng chỗ mà `ratio` nói tới. */
  bg: RGB;
  ratio: number;
  /** Độ chói tối nhất và sáng nhất của nền quanh chữ, bỏ 5% mỗi đầu. */
  dark: number;
  light: number;
  /** Khung vừa khít nét chữ. */
  box: Box;
  /** Độ trải của nét theo chiều dọc, từng dòng một: cỡ chữ tính từ đây. */
  spreads: number[];
  /** Quãng trống dài nhất giữa hai nét liền nhau, từng dòng một. */
  holes: number[];
  /** Viền hay quầng bóng ôm kín quanh nét, khi nó rõ hơn hẳn phần nền phía ngoài. */
  rim?: { c: RGB; ratio: number };
  /** Số chữ cái gần như trùng màu với chỗ nó đứng. */
  lost?: { n: number; of: number };
  /** Con số có thể không nói hết: vì sao. */
  doubt?: string;
}
export type Read = Ink | { why: string };
export const isInk = (r: Read | undefined): r is Ink => !!r && "ratio" in r;

/** Khoảng cách OKLab: màu người khoanh nói áng chừng, và màu của cùng một nét sau khi nén JPEG. */
const NEAR = 0.09;
const SAME = 0.05;
/** Vành nền: bỏ mép khử răng cưa, lấy vài điểm kế tiếp. */
const RING = 7;
/** Ít điểm hơn thế này thì trung vị không nói lên điều gì. */
const FEW = 40;

const clip = (b: Box, w: number, h: number): Box => {
  const [x0, y0] = [Math.max(0, Math.floor(b.x)), Math.max(0, Math.floor(b.y))];
  const [x1, y1] = [Math.min(w, Math.ceil(b.x + b.w)), Math.min(h, Math.ceil(b.y + b.h))];
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
};

/** Khoảng cách từ mỗi điểm tới nét gần nhất, hai lượt quét (sai dưới 8% so với khoảng cách thật). `tag`: mang theo số hiệu của nét gần nhất đó. */
function reach(on: Uint8Array, w: number, h: number, tag?: Int32Array): Float32Array {
  const d = new Float32Array(w * h).fill(1e6);
  for (let i = 0; i < on.length; i++) if (on[i]) d[i] = 0;
  const pull = (i: number, j: number, step: number): void => {
    if (d[j]! + step >= d[i]!) return;
    d[i] = d[j]! + step;
    if (tag) tag[i] = tag[j]!;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x) pull(i, i - 1, 1);
      if (!y) continue;
      pull(i, i - w, 1);
      if (x) pull(i, i - w - 1, Math.SQRT2);
      if (x < w - 1) pull(i, i - w + 1, Math.SQRT2);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (x < w - 1) pull(i, i + 1, 1);
      if (y === h - 1) continue;
      pull(i, i + w, 1);
      if (x < w - 1) pull(i, i + w + 1, Math.SQRT2);
      if (x) pull(i, i + w - 1, Math.SQRT2);
    }
  }
  return d;
}

/** Các mảng nét rời nhau, đánh số từ 1; 0 là nền. */
function pieces(on: Uint8Array, w: number, h: number): { tag: Int32Array; n: number } {
  const tag = new Int32Array(on.length);
  const wait: number[] = [];
  let n = 0;
  for (let s = 0; s < on.length; s++) {
    if (!on[s] || tag[s]) continue;
    tag[s] = ++n;
    wait.push(s);
    while (wait.length) {
      const i = wait.pop()!;
      const [x, y] = [i % w, Math.floor(i / w)];
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) {
        for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
          const j = v * w + u;
          if (!on[j] || tag[j]) continue;
          tag[j] = n;
          wait.push(j);
        }
      }
    }
  }
  return { tag, n };
}

/** Đếm theo từng bậc 0–255 rồi lấy trung vị: ảnh lớn có hàng triệu điểm, xếp cả mảng thì tốn hàng GB. */
class Mid {
  private readonly at = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  n = 0;
  add(d: Uint8ClampedArray, p: number): void {
    this.n++;
    for (let c = 0; c < 3; c++) this.at[c]![d[p + c]!]!++;
  }
  get rgb(): RGB {
    return this.at.map((h) => {
      let [v, left] = [0, this.n / 2];
      while (v < 255 && (left -= h[v]!) > 0) v++;
      return v;
    }) as RGB;
  }
}

/** Vài màu chiếm nhiều chỗ nhất trong vùng, để nói cho người khoanh biết máy thấy gì ở đó. */
function mainColours(bm: Bitmap, box: Box): string {
  const by = new Map<number, { n: number; sum: RGB }>();
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      const p = (y * bm.w + x) * 4;
      const k = ((bm.data[p]! >> 5) << 6) | ((bm.data[p + 1]! >> 5) << 3) | (bm.data[p + 2]! >> 5);
      let b = by.get(k);
      if (!b) by.set(k, (b = { n: 0, sum: [0, 0, 0] }));
      b.n++;
      for (let c = 0; c < 3; c++) b.sum[c]! += bm.data[p + c]!;
    }
  }
  return [...by.values()].sort((a, b) => b.n - a.n).slice(0, 3).map((b) => toHex(b.sum[0] / b.n, b.sum[1] / b.n, b.sum[2] / b.n)).join(", ");
}

/** Từng dòng chữ: độ trải theo chiều dọc, và quãng trống dài nhất giữa hai nét. Ranh giữa hai dòng là hàng ít nét nhất quanh chỗ chia đều. */
function rowsOf(on: Uint8Array, w: number, h: number, lines: number): { spreads: number[]; holes: number[] } {
  const profile = new Array<number>(h).fill(0);
  for (let i = 0; i < on.length; i++) if (on[i]) profile[Math.floor(i / w)]!++;
  const first = profile.findIndex((n) => n > 0);
  const last = profile.length - 1 - [...profile].reverse().findIndex((n) => n > 0);
  if (first < 0) return { spreads: [], holes: [] };
  const each = (last - first + 1) / lines;
  const cuts = [first];
  for (let k = 1; k < lines; k++) {
    let best = Math.round(first + each * k);
    for (let y = Math.round(first + each * (k - 0.3)); y <= first + each * (k + 0.3); y++) if ((profile[y] ?? 0) < (profile[best] ?? 0)) best = y;
    cuts.push(best);
  }
  cuts.push(last + 1);
  const rows = cuts.slice(1).map((end, k) => {
    const from = cuts[k]!;
    const part = profile.slice(from, end);
    const sum = part.reduce((a, n) => a + n, 0);
    const mean = part.reduce((a, n, y) => a + n * y, 0) / (sum || 1);
    let [before, hole] = [-1, 0];
    for (let x = 0; x < w; x++) {
      let any = false;
      for (let y = from; y < end && !any; y++) any = on[y * w + x] === 1;
      if (!any) continue;
      if (before >= 0) hole = Math.max(hole, x - before - 1);
      before = x;
    }
    return { spread: Math.sqrt(part.reduce((a, n, y) => a + n * (y - mean) ** 2, 0) / (sum || 1)), hole };
  });
  return { spreads: rows.map((r) => r.spread), holes: rows.map((r) => r.hole) };
}

/**
 * `on`: mọi nét chữ trong khung `area`; `body`: phần lõi để lấy màu (1); `gap`: bề rộng mép khử răng cưa phải bỏ. `part`: chỉ lấy nền quanh phần lõi này,
 * khi dòng có nhiều màu.
 */
function measure(bm: Bitmap, area: Box, on: Uint8Array, body: Uint8Array, gap: number, lines: number, part = false): Read {
  const at = (i: number): number => ((area.y + Math.floor(i / area.w)) * bm.w + area.x + (i % area.w)) * 4;
  const inks = new Mid();
  for (let i = 0; i < body.length; i++) if (body[i]) inks.add(bm.data, at(i));
  const fg = inks.rgb;
  const y = luminance(...fg);
  const d = reach(on, area.w, area.h);
  const near = part ? reach(body, area.w, area.h) : d;
  /** Phần mười kém nhất của những điểm được chọn, và màu trung vị quanh chỗ đó: một điểm đơn lẻ có thể là nhiễu. */
  const worstOf = (take: (i: number) => boolean): { n: number; ratio: number; bg: RGB; dark: number; light: number } => {
    let n = 0;
    for (let i = 0; i < d.length; i++) if (take(i)) n++;
    const [rs, ys, ps] = [new Float32Array(n), new Float32Array(n), new Int32Array(n)];
    let k = 0;
    for (let i = 0; i < d.length; i++) {
      if (!take(i)) continue;
      const p = at(i);
      ys[k] = luminance(bm.data[p]!, bm.data[p + 1]!, bm.data[p + 2]!);
      rs[k] = ratio(y, ys[k]!);
      ps[k++] = p;
    }
    const sorted = rs.slice().sort();
    const [lo, hi] = [sorted[Math.floor(n * 0.06)]!, sorted[Math.min(n - 1, Math.floor(n * 0.14))]!];
    const there = new Mid();
    for (let j = 0; j < n; j++) if (rs[j]! >= lo && rs[j]! <= hi) there.add(bm.data, ps[j]!);
    ys.sort();
    return { n, ratio: sorted[Math.floor(n / 10)]!, bg: there.rgb, dark: ys[Math.floor(n * 0.05)]!, light: ys[Math.floor(n * 0.95)]! };
  };
  const ring = worstOf((i) => d[i]! > gap && near[i]! <= gap + RING);
  if (ring.n < FEW) return { why: "there is no background left around the letters to compare with" };
  let [x0, x1, y0, y1] = [area.w, -1, area.h, -1];
  for (let i = 0; i < on.length; i++) {
    if (!on[i]) continue;
    const [px, py] = [i % area.w, Math.floor(i / area.w)];
    [x0, x1, y0, y1] = [Math.min(x0, px), Math.max(x1, px), Math.min(y0, py), Math.max(y1, py)];
  }
  // Viền hay quầng bóng ôm sát nét: nền thật sự đứng cạnh chữ là nó. Phải ôm đủ mọi phía, vì lấy phần mười kém nhất; bóng đổ một bên thì không qua được chỗ này.
  const thick = Math.max(2, ((y1 - y0 + 1) / Math.max(1, lines)) * 0.03);
  const rim = worstOf((i) => d[i]! > gap && near[i]! <= gap + thick);
  return {
    fg, bg: ring.bg, ratio: ring.ratio, dark: ring.dark, light: ring.light,
    box: { x: area.x + x0, y: area.y + y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, ...rowsOf(on, area.w, area.h, Math.max(1, lines)),
    ...(rim.n >= FEW && rim.ratio > ring.ratio * 1.25 ? { rim: { c: rim.bg, ratio: rim.ratio } } : {}),
  };
}

/** Dưới mức này thì chữ cái coi như mất hút vào nền. */
const GONE = 1.6;
/** Từng chữ cái so với nền của riêng nó: một chữ số mất hút ở cuối dòng dài chiếm chưa tới một phần mười, và phép đo cả dòng bỏ qua nó. */
function faintest(bm: Bitmap, area: Box, on: Uint8Array, body: Uint8Array, gap: number, lines: number): { ratio: number; fg: RGB; bg: RGB; n: number; of: number } | undefined {
  const at = (i: number): number => ((area.y + Math.floor(i / area.w)) * bm.w + area.x + (i % area.w)) * 4;
  const { tag, n } = pieces(on, area.w, area.h);
  const all = Array.from({ length: n + 1 }, () => ({ ink: new Mid(), ring: new Mid(), top: Infinity, low: -1 }));
  let [y0, y1] = [area.h, 0];
  for (let i = 0; i < on.length; i++) {
    if (!tag[i]) continue;
    const [one, y] = [all[tag[i]!]!, Math.floor(i / area.w)];
    [one.top, one.low, y0, y1] = [Math.min(one.top, y), Math.max(one.low, y), Math.min(y0, y), Math.max(y1, y)];
    if (body[i]) one.ink.add(bm.data, at(i));
  }
  const d = reach(on, area.w, area.h, tag);
  for (let i = 0; i < d.length; i++) if (d[i]! > gap && d[i]! <= gap + RING) all[tag[i]!]!.ring.add(bm.data, at(i));
  // Dấu chấm, dấu thanh rời, hạt nhiễu: thấp hơn một phần ba dòng.
  const tall = ((y1 - y0 + 1) / Math.max(1, lines)) * 0.3;
  const real = all.slice(1).filter((q) => q.ink.n >= 12 && q.ring.n >= 12 && q.low - q.top + 1 >= tall).map((q) => ({ fg: q.ink.rgb, bg: q.ring.rgb })).map((q) => ({ ...q, ratio: ratio(luminance(...q.fg), luminance(...q.bg)) }));
  const gone = real.filter((q) => q.ratio < GONE).sort((a, b) => a.ratio - b.ratio);
  return gone[0] ? { ...gone[0], n: gone.length, of: real.length } : undefined;
}

/** Khung có mảng nào dày hơn hẳn nét chữ mà cùng màu chữ không. Nét của phông đậm nhất đã thử dày 0,2 cỡ chữ, tức nửa nét là 0,1. */
function patched(on: Uint8Array, inside: (i: number) => boolean, w: number, h: number, high: number): boolean {
  const deep = reach(Uint8Array.from(on, (v) => (v ? 0 : 1)), w, h);
  const most = Math.max(5, high * 0.2);
  for (let i = 0; i < on.length; i++) if (on[i] && inside(i) && deep[i]! > most) return true;
  return false;
}

/** Thu nhỏ một vùng `k` lần bằng cách lấy trung bình. */
function shrink(bm: Bitmap, a: Box, k: number): Bitmap {
  const [w, h] = [Math.floor(a.w / k), Math.floor(a.h / k)];
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = [0, 0, 0];
      for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) for (let c = 0; c < 3; c++) s[c]! += bm.data[((a.y + y * k + v) * bm.w + a.x + x * k + u) * 4 + c]!;
      for (let c = 0; c < 3; c++) data[(y * w + x) * 4 + c] = s[c]! / (k * k);
    }
  }
  return { w, h, data };
}

const SAME_COLOUR = "a patch with the colour of the letters lies in the box, and a letter on it cannot be seen. If the patch only stands next to the words, draw the box around the words alone; if words run over it, they fail";

/** Chữ trong ảnh phẳng: `near` là màu chữ áng chừng của người khoanh. */
export function inkByColour(bm: Bitmap, box: Box, near: RGB, lines: number): Read {
  const inner = clip(box, bm.w, bm.h);
  if (inner.w < 4 || inner.h < 4) return { why: "the box is outside the picture or too small" };
  const high = inner.h / Math.max(1, lines);
  // Tiêu đề của ảnh in khổ lớn: chữ cao mấy trăm điểm thì thu nhỏ vẫn đủ nét để đo. Đo nguyên cỡ từng mất 35 giây và 4 GB (30/12/2026).
  const k = inner.w * inner.h > 1_500_000 ? Math.max(1, Math.floor(high / 160)) : 1;
  if (k > 1) {
    const margin = Math.round(high * 0.15) + 12 * k;
    const around = clip({ x: inner.x - margin, y: inner.y - margin, w: inner.w + 2 * margin, h: inner.h + 2 * margin }, bm.w, bm.h);
    const r = inkByColour(shrink(bm, around, k), { x: (inner.x - around.x) / k, y: (inner.y - around.y) / k, w: inner.w / k, h: inner.h / k }, near, lines);
    return isInk(r) ? { ...r, box: { x: around.x + r.box.x * k, y: around.y + r.box.y * k, w: r.box.w * k, h: r.box.h * k }, spreads: r.spreads.map((v) => v * k), holes: r.holes.map((v) => v * k) } : r;
  }
  // Nút hay nhãn có lề hẹp: 10 điểm quanh khung đã ra khỏi tấm nền, và ngoài đó hay là chính màu chữ (nút xanh chữ trắng trên trang trắng). Thu vành lại rồi thử nữa.
  // Vẫn không được thì đòi màu khai phải sát hơn: chữ xanh đậm trên nền xanh đậm hơn một chút, hay trang trắng ngà quanh chữ trắng.
  const pads = [Math.max(RING + 3, Math.round(high * 0.15)), 7, 5];
  const wide = clip({ x: inner.x - pads[0]!, y: inner.y - pads[0]!, w: inner.w + pads[0]! * 2, h: inner.h + pads[0]! * 2 }, bm.w, bm.h);
  const lab: Planes = { box: wide, v: new Float32Array(wide.w * wide.h * 3) };
  for (let i = 0; i < wide.w * wide.h; i++) {
    const p = ((wide.y + Math.floor(i / wide.w)) * bm.w + wide.x + (i % wide.w)) * 4;
    lab.v.set(oklab(bm.data[p]!, bm.data[p + 1]!, bm.data[p + 2]!), i * 3);
  }
  let patch = false;
  for (const strict of [1, 0.4]) {
    for (const pad of pads) {
      const read = around(bm, lab, inner, near, lines, pad, strict);
      if (read === SAME_COLOUR) patch = true;
      else if (read && (strict === 1 || isInk(read))) return read;
    }
  }
  return { why: patch ? SAME_COLOUR : "what surrounds the box has the colour of the letters. Either the box reaches outside the panel the text sits on (draw it inside), or text and background really are that close, and then it fails" };
}

/** Màu OKLab của từng điểm trong một vùng, ba số liền nhau. */
interface Planes {
  box: Box;
  v: Float32Array;
}

/** Đo với vành rộng `pad` quanh khung; không trả gì khi viền ngoài cùng của vành mang màu chữ. */
function around(bm: Bitmap, lab: Planes, inner: Box, near: RGB, lines: number, pad: number, strict: number): Read | typeof SAME_COLOUR | undefined {
  const area = clip({ x: inner.x - pad, y: inner.y - pad, w: inner.w + pad * 2, h: inner.h + pad * 2 }, bm.w, bm.h);
  const size = area.w * area.h;
  const inside = (i: number): boolean => {
    const [x, y] = [area.x + (i % area.w), area.y + Math.floor(i / area.w)];
    return x >= inner.x && x < inner.x + inner.w && y >= inner.y && y < inner.y + inner.h;
  };
  const far = (i: number, c: Lab): number => {
    const q = ((area.y + Math.floor(i / area.w) - lab.box.y) * lab.box.w + area.x + (i % area.w) - lab.box.x) * 3;
    return Math.hypot(lab.v[q]! - c[0], lab.v[q + 1]! - c[1], lab.v[q + 2]! - c[2]);
  };
  const at = (i: number): number => ((area.y + Math.floor(i / area.w)) * bm.w + area.x + (i % area.w)) * 4;
  const said = oklab(...near);
  const first = new Uint8Array(size);
  let some = 0;
  for (let i = 0; i < size; i++) if (inside(i) && far(i, said) < NEAR * strict) some += first[i] = 1;
  if (some < FEW) return { why: `nothing in the box is close to ${toHex(...near)}: its main colours are ${mainColours(bm, inner)}` };
  // Lõi nét: điểm có cả bốn láng giềng cùng màu, để mép khử răng cưa không kéo màu đi.
  const core = new Uint8Array(size);
  let cores = 0;
  for (let i = 0; i < size; i++) if (first[i] && first[i - 1] && first[i + 1] && first[i - area.w] && first[i + area.w]) cores += core[i] = 1;
  const use = cores >= FEW ? core : first;
  const inks = new Mid();
  for (let i = 0; i < size; i++) if (use[i]) inks.add(bm.data, at(i));
  const real = oklab(...inks.rgb);
  const on = new Uint8Array(size);
  for (let i = 0; i < size; i++) if (far(i, real) < SAME * strict) on[i] = 1;
  // Viền ngoài cùng nằm cách khung vài điểm: chữ không ra tới đó, nên màu chữ có mặt ở đó tức là nền cũng mang màu ấy.
  let [edge, hit] = [0, 0];
  for (let i = 0; i < size; i++) {
    const [x, y] = [i % area.w, Math.floor(i / area.w)];
    if (x && y && x < area.w - 1 && y < area.h - 1) continue;
    edge++;
    hit += on[i]!;
  }
  if (hit / edge > 0.12) return undefined;
  const patch = patched(on, inside, area.w, area.h, inner.h / Math.max(1, lines));
  const body = new Uint8Array(size);
  let bodies = 0;
  for (let i = 0; i < size; i++) if (use[i] && on[i]) bodies += body[i] = 1;
  if (bodies < FEW) return { why: "too few letter pixels to measure: use a larger export of the picture" };
  const read = measure(bm, area, on, body, 2.3, lines);
  if (patch && !(isInk(read) && read.ratio < 2.9)) return SAME_COLOUR;
  if (!isInk(read)) return read;
  // Khung và độ trải chỉ tính nét nằm trong vùng đã khoanh; nét của dòng bên cạnh chỉ dùng để không lấy nhầm làm nền.
  const ink = Uint8Array.from(on, (v, i) => (v && inside(i) ? 1 : 0));
  const own = measure(bm, area, ink, body, 2.3, lines);
  const faint = faintest(bm, area, on, body, 2.3, lines);
  // Trong ảnh phẳng không biết mảng ấy là chữ cái hay là một vệt nền: chỉ biết ở đó nền và chữ gần như một màu.
  const doubt = faint && faint.ratio < read.ratio - 0.05 ? `${faint.n === 1 ? "one spot" : `${faint.n} spots`} the size of a letter ${faint.n === 1 ? "has" : "have"} nearly the colour of the letters behind it (${toHex(...faint.fg)} on ${toHex(...faint.bg)}): a letter there cannot be read` : undefined;
  return { ...read, ...(isInk(own) ? { box: own.box, spreads: own.spreads, holes: own.holes } : {}), ...(doubt ? { doubt } : {}) };
}

/** Chữ của một lớp Photoshop: khuôn nét có sẵn, từng điểm một. `k`: ảnh đã thu nhỏ mấy lần so với tệp. */
export function inkByMask(bm: Bitmap, box: Box, mask: Uint8Array, k: number, lines: number): Read {
  const small = { x: Math.floor(box.x / k), y: Math.floor(box.y / k), w: Math.ceil(box.w / k) + 1, h: Math.ceil(box.h / k) + 1 };
  const area = clip({ x: small.x - RING - 3, y: small.y - RING - 3, w: small.w + 2 * RING + 6, h: small.h + 2 * RING + 6 }, bm.w, bm.h);
  if (area.w < 4 || area.h < 4) return { why: "the layer is outside the picture" };
  const sum = new Float32Array(area.w * area.h);
  let most = 0;
  for (let y = 0; y < box.h; y++) {
    const ay = Math.floor((box.y + y) / k) - area.y;
    if (ay < 0 || ay >= area.h) continue;
    for (let x = 0; x < box.w; x++) {
      const ax = Math.floor((box.x + x) / k) - area.x;
      if (ax >= 0 && ax < area.w) sum[ay * area.w + ax]! += mask[y * box.w + x]! / (k * k);
    }
  }
  for (const v of sum) most = Math.max(most, v);
  const body = Uint8Array.from(sum, (v) => (v >= Math.max(24, most * 0.92) ? 1 : 0));
  if (body.reduce((a, v) => a + v, 0) < 12) return { why: "the layer has no visible letters" };
  const on = Uint8Array.from(sum, (v) => (v > 16 ? 1 : 0));
  const parts = coloursOf(bm, area, on, body);
  // Một lớp hay có vài màu ("Giảm" trắng, "20%" vàng) hoặc màu chuyển: đo từng màu, lấy màu kém nhất. Lấy trung vị cả lớp thì chữ xanh lá trên nền trắng từng lọt (30/12/2026).
  const reads = parts.map((b) => measure(bm, area, on, b, 1.5, lines, parts.length > 1)).filter(isInk);
  const worst = reads.sort((a, b) => a.ratio - b.ratio)[0] ?? measure(bm, area, on, body, 1.5, lines);
  const faint = isInk(worst) ? faintest(bm, area, on, body, 1.5, lines) : undefined;
  if (!isInk(worst) || !faint || faint.ratio >= worst.ratio) return worst;
  const out: Ink = { ...worst, fg: faint.fg, bg: faint.bg, ratio: faint.ratio, dark: Math.min(worst.dark, luminance(...faint.bg)), light: Math.max(worst.light, luminance(...faint.bg)), lost: { n: faint.n, of: faint.of } };
  delete out.rim;
  return out;
}

/** Các màu chiếm từ một phần mười nét chữ trở lên, và mọi chữ cái mang màu khác hẳn những màu đó: mã giảm giá hai ký tự là phần nhỏ nhất của dòng mà lại là phần phải đọc được. */
function coloursOf(bm: Bitmap, area: Box, on: Uint8Array, body: Uint8Array): Uint8Array[] {
  const key = (i: number): number => {
    const p = ((area.y + Math.floor(i / area.w)) * bm.w + area.x + (i % area.w)) * 4;
    return ((bm.data[p]! >> 3) << 10) | ((bm.data[p + 1]! >> 3) << 5) | (bm.data[p + 2]! >> 3);
  };
  const by = new Map<number, number>();
  let total = 0;
  for (let i = 0; i < body.length; i++) if (body[i]) by.set(key(i), (by.get(key(i)) ?? 0) + (total += 1, 1));
  const labOf = (q: number): Lab => oklab(((q >> 10) << 3) + 4, (((q >> 5) & 31) << 3) + 4, ((q & 31) << 3) + 4);
  let rest = [...by].map(([q, n]) => ({ q, n, lab: labOf(q) })).sort((a, b) => b.n - a.n);
  const sets: Array<Set<number>> = [];
  const least = Math.max(12, total / 10);
  for (let left = total; left >= least && rest.length && sets.length < 6; ) {
    const near = rest.filter((r) => labDist(r.lab, rest[0]!.lab) < 0.1);
    const n = near.reduce((a, r) => a + r.n, 0);
    if (n >= least) sets.push(new Set(near.map((r) => r.q)));
    left -= n;
    rest = rest.filter((r) => !near.includes(r));
  }
  const pick = (take: (i: number) => boolean): Uint8Array => Uint8Array.from(body, (v, i) => (v && take(i) ? 1 : 0));
  const out = sets.map((s) => pick((i) => s.has(key(i))));
  const { tag, n } = pieces(on, area.w, area.h);
  const own = Array.from({ length: n + 1 }, () => ({ all: 0, odd: 0 }));
  for (let i = 0; i < body.length; i++) {
    if (!body[i]) continue;
    const one = own[tag[i]!]!;
    one.all++;
    if (!sets.some((s) => s.has(key(i)))) one.odd++;
  }
  const odd = own.map((q) => q.all >= 12 && q.odd > q.all * 0.7);
  if (sets.length && odd.includes(true)) out.push(pick((i) => odd[tag[i]!]!));
  return out.length ? out : [body];
}

function fromLab([L, a, b]: Lab): RGB | undefined {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  if (lin.some((v) => v < -0.002 || v > 1.002)) return undefined;
  return lin.map((v) => Math.round(255 * clamp01(clamp01(v) <= 0.0031308 ? 12.92 * clamp01(v) : 1.055 * clamp01(v) ** (1 / 2.4) - 0.055))) as RGB;
}

/** Màu gần màu cũ nhất, cùng sắc, đủ tương phản với cả chỗ tối nhất lẫn sáng nhất của nền. Không có màu nào thì phải lót nền. */
export function passing(fg: RGB, dark: number, light: number, need: number): RGB | undefined {
  const [L, a, b] = oklab(...fg);
  let best: { c: RGB; far: number } | undefined;
  for (let i = 0; i <= 100; i++) {
    const l = i / 100;
    for (let keep = 1; keep >= 0; keep -= 0.1) {
      const c = fromLab([l, a * keep, b * keep]);
      if (!c) continue;
      const y = luminance(...c);
      const far = Math.abs(l - L) + (1 - keep) * 0.05;
      if (Math.min(ratio(y, dark), ratio(y, light)) >= need + 0.1 && (!best || far < best.far)) best = { c, far };
      break;
    }
  }
  return best?.c;
}

// ---- Cả bức ảnh ----

export interface Look {
  /** Phần "khác màu với xung quanh" rơi vào từng khung, 0–1. */
  pull: number[];
  /** Số họ màu đậm chiếm hơn 1% ảnh. */
  hues: number;
  /** Phần diện tích có màu gắt. */
  vivid: number;
  /** Bản đồ thu nhỏ của `pull`, 0–1, để vẽ lên tờ soát. */
  map: { w: number; h: number; v: Float64Array };
}

/** Chỗ nào khác màu với xung quanh nhiều nhất, ở ba tỉ lệ. Là gợi ý tính từ màu, không phải đo mắt người. */
export function look(bm: Bitmap, boxes: Box[]): Look {
  const w = Math.min(270, bm.w);
  const h = Math.max(1, Math.round((bm.h / bm.w) * w));
  const lab: Lab[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [x0, x1, y0, y1] = [Math.floor((x * bm.w) / w), Math.max(Math.floor((x * bm.w) / w) + 1, Math.floor(((x + 1) * bm.w) / w)), Math.floor((y * bm.h) / h), Math.max(Math.floor((y * bm.h) / h) + 1, Math.floor(((y + 1) * bm.h) / h))];
      const s = [0, 0, 0];
      let n = 0;
      for (let v = y0; v < Math.min(bm.h, y1); v++) for (let u = x0; u < Math.min(bm.w, x1); u++, n++) for (let c = 0; c < 3; c++) s[c]! += bm.data[(v * bm.w + u) * 4 + c]!;
      lab.push(oklab(s[0]! / n, s[1]! / n, s[2]! / n));
    }
  }
  const sums = [0, 1, 2].map((c) => {
    const t = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        row += lab[y * w + x]![c]!;
        t[(y + 1) * (w + 1) + x + 1] = t[y * (w + 1) + x + 1]! + row;
      }
    }
    return t;
  });
  const mean = (t: Float64Array, x: number, y: number, r: number): number => {
    const [x0, y0, x1, y1] = [Math.max(0, x - r), Math.max(0, y - r), Math.min(w, x + r + 1), Math.min(h, y + r + 1)];
    return (t[y1 * (w + 1) + x1]! - t[y0 * (w + 1) + x1]! - t[y1 * (w + 1) + x0]! + t[y0 * (w + 1) + x0]!) / ((x1 - x0) * (y1 - y0));
  };
  const v = new Float64Array(w * h);
  for (const [near, far] of [[1, 12], [3, 28], [6, 52]] as const) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) v[y * w + x]! += Math.hypot(...sums.map((t) => mean(t, x, y, near) - mean(t, x, y, far)));
  }
  // Ảnh một màu: chỉ còn sai số của phép cộng, chia ra là số vô nghĩa.
  let [total, most] = [0, 0];
  for (const x of v) {
    total += x * x;
    most = Math.max(most, x);
  }
  const k = w / bm.w;
  const pull = boxes.map((b) => {
    let s = 0;
    for (let y = Math.max(0, Math.floor(b.y * k)); y < Math.min(h, Math.ceil((b.y + b.h) * k)); y++) for (let x = Math.max(0, Math.floor(b.x * k)); x < Math.min(w, Math.ceil((b.x + b.w) * k)); x++) s += v[y * w + x]! ** 2;
    return total > 1e-9 ? s / total : 0;
  });
  const by = new Map<number, number>();
  let vivid = 0;
  for (const [, a, b] of lab) {
    const chroma = Math.hypot(a, b);
    if (chroma > 0.1) vivid++;
    if (chroma > 0.055) {
      const hue = Math.floor((((Math.atan2(b, a) * 180) / Math.PI + 360) % 360) / 30);
      by.set(hue, (by.get(hue) ?? 0) + 1);
    }
  }
  return { pull, hues: [...by.values()].filter((n) => n / lab.length > 0.01).length, vivid: vivid / lab.length, map: { w, h, v: v.map((x) => (most > 1e-6 ? x / most : 0)) } };
}
