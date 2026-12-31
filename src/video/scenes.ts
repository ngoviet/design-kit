import type { Grid } from "./flash.js";

/** Chọn những khung đáng xem: mỗi cảnh một khung ở giữa cảnh, cảnh dài thì thêm. Và nhận ra dải đen làm sẵn trong hình. */
const CUT = 0.09;
const DRIFT = 0.13;
const LONG = 4;

export class Scenes {
  private readonly times: number[] = [];
  private readonly starts: number[] = [0];
  private readonly peak: Uint8Array;
  private last: Uint8Array | undefined;
  private first: Uint8Array | undefined;
  constructor(private readonly g: Grid) {
    this.peak = new Uint8Array(g.cols * g.rows);
  }
  push(t: number, px: Uint8Array): void {
    for (let c = 0; c < this.peak.length; c++) this.peak[c] = Math.max(this.peak[c]!, px[c * 3]!, px[c * 3 + 1]!, px[c * 3 + 2]!);
    const i = this.times.push(t) - 1;
    if (this.last && (far(this.last, px) > CUT || (far(this.first!, px) > DRIFT && t - this.times[this.starts.at(-1)!]! >= 1))) {
      this.starts.push(i);
      this.first = undefined;
    }
    this.last = px;
    this.first ??= px;
  }
  get frames(): number {
    return this.times.length;
  }

  /** Nhiều nhất "most" khung, theo thứ tự thời gian; "scenes" là số cảnh đếm được. */
  pick(most: number): { at: number[]; scenes: number } {
    const n = this.times.length;
    if (!n) return { at: [], scenes: 0 };
    const span = (s: { a: number; z: number }): number => this.times[s.z - 1]! - this.times[s.a]!;
    let list = this.starts.map((a, i) => ({ a, z: this.starts[i + 1] ?? n })).filter((s) => s.z > s.a);
    // Chuyển cảnh mờ dần tạo ra vài cảnh rất ngắn: chỉ xem chúng khi không còn cảnh nào khác.
    const real = list.filter((s) => span(s) >= 0.3);
    if (real.length) list = real;
    const scenes = list.length;
    list = list.sort((p, q) => span(q) - span(p)).slice(0, most);
    while (list.length < most) {
      const big = list.reduce((p, q) => (span(q) > span(p) ? q : p));
      if (span(big) <= LONG || big.z - big.a < 4) break;
      const mid = Math.floor((big.a + big.z) / 2);
      list.splice(list.indexOf(big), 1, { a: big.a, z: mid }, { a: mid, z: big.z });
    }
    return { at: list.map((s) => this.times[Math.floor((s.a + s.z - 1) / 2)]!).sort((p, q) => p - q), scenes };
  }

  /** Dải đen ở hai phía đối nhau, sát mép, không bao giờ sáng lên, và hình thật bắt đầu ngay cạnh nó. Phần của khung hình bị dải chiếm. */
  bars(): { say: string; share: number } | undefined {
    const { cols, rows } = this.g;
    const depth = (down: boolean, back: boolean): number => {
      const [n, across] = down ? [rows, cols] : [cols, rows];
      const at = (i: number): number[] => Array.from({ length: across }, (_, k) => {
        const deep = back ? n - 1 - i : i;
        return this.peak[down ? deep * cols + k : k * cols + deep]!;
      });
      let i = 0;
      while (i < n && at(i).every((v) => v <= 14)) i++;
      if (i < 1 || i >= n) return 0;
      // Phông nền đen thật sự thì mép chữ, mép vật không sáng dọc cả hàng.
      const edge = Math.min(n - 1, i + 1);
      return at(edge).filter((v) => v > 45).length >= across * 0.8 ? i : 0;
    };
    const [top, bottom, left, right] = [depth(true, false), depth(true, true), depth(false, false), depth(false, true)];
    if (top && bottom && (top + bottom) / rows >= 0.05) return { say: "at the top and bottom", share: (top + bottom) / rows };
    if (left && right && (left + right) / cols >= 0.05) return { say: "on the left and right", share: (left + right) / cols };
    return undefined;
  }
}
const far = (a: Uint8Array, b: Uint8Array): number => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i]! - b[i]!);
  return s / a.length / 255;
};
