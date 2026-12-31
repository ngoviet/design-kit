/**
 * Đếm chớp theo WCAG 2.3.1 trên một lưới ô phủ khung hình. Ngưỡng và nguồn: docs/tieu-chi-tai-lieu-va-hinh.md, mục 7.
 *
 * Một "lần chớp" là hai lần đổi ngược chiều, mỗi lần đổi độ sáng tương đối từ 0,1 trở lên mà bên tối dưới 0,8; chớp đỏ là hai lần đổi ra vào màu đỏ bão hoà.
 * Lỗi là quá ba lần trong một giây trên hơn một phần tư của trường nhìn 10 độ (khung 341 × 256 khi xem toàn màn hình 1024 × 768).
 */
export interface Grid {
  cols: number;
  rows: number;
  /** Khung 10 độ rộng bao nhiêu ô, và phải có bao nhiêu ô cùng chớp trong khung đó mới tính. */
  wide: number;
  high: number;
  need: number;
}
/** Cạnh một ô khi hình phủ màn hình 1024 × 768: khoảng nửa độ. Hoa văn nhỏ hơn thế thì tự san phẳng trong ô, đúng như phần ngoại lệ của WCAG. */
const CELL = 16;
export function gridFor(w: number, h: number): Grid {
  const k = Math.min(1024 / w, 768 / h);
  return { cols: Math.max(1, Math.round((w * k) / CELL)), rows: Math.max(1, Math.round((h * k) / CELL)), wide: Math.round(341 / CELL), high: 256 / CELL, need: Math.ceil((341 * 256 * 0.25) / CELL ** 2) };
}
/** Màu tuyến tính của ô được gửi dưới dạng căn bậc hai, 0 đến 255: bước nhảy lớn nhất về độ sáng là 0,008. */
export const OPEN = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2);

export interface Flash {
  /** "pattern": sọc hay ô cờ đảo sáng tối cùng lúc, mà nhìn trên lưới thì chữ cuộn nhanh cũng có thể giống vậy: chỉ nhắc, người xem quyết. */
  kind: "general" | "red" | "pattern";
  from: number;
  to: number;
  /** Phần của khung hình cùng chớp, 0 đến 1. */
  share: number;
  /** Số lần chớp trong một giây dày nhất. */
  times: number;
}

/** Bốn lần chớp trong một giây là tám lần đổi. */
const TURNS = 8;
const STEP = 0.1;
const DIM = 0.8;
/** Các ô đổi lệch nhau tới ngần này giây vẫn là cùng một lần chớp: hình mờ dần thì ô sáng qua ngưỡng trước ô tối. */
const TOGETHER = 0.045;

/** Những lần đổi gần nhất của từng ô, vòng tròn TURNS chỗ. Dấu của thời điểm là chiều đổi. */
class Turns {
  readonly at: Float64Array;
  private readonly n: Uint32Array;
  /** Lúc gần nhất mà ô này vừa đủ bốn lần chớp trong một giây. */
  readonly bad: Float64Array;
  constructor(readonly cells: number) {
    this.at = new Float64Array(cells * TURNS);
    this.n = new Uint32Array(cells);
    this.bad = new Float64Array(cells).fill(-1);
  }
  add(c: number, t: number, up: boolean): void {
    const n = this.n[c]!++;
    this.at[c * TURNS + (n % TURNS)] = up ? t + 1 : -t - 1;
    if (n >= TURNS - 1 && t - this.time(c, 0) <= 1.0005) this.bad[c] = t;
  }
  /** Lần đổi thứ k trong tám lần gần nhất, 0 là cũ nhất. */
  time(c: number, k: number): number {
    return Math.abs(this.at[c * TURNS + ((this.n[c]! + k) % TURNS)]!) - 1;
  }
  up(c: number): boolean {
    return this.at[c * TURNS + ((this.n[c]! + TURNS - 1) % TURNS)]! > 0;
  }
}

export class FlashMeter {
  private readonly cells: number;
  private readonly light: Turns;
  private readonly red: Turns;
  /** Đáy và đỉnh độ sáng kể từ lần đổi gần nhất, và chiều của lần đổi đó (0: chưa đổi lần nào). */
  private readonly low: Float32Array;
  private readonly high: Float32Array;
  private readonly way: Int8Array;
  /** Đang đỏ hay không, và màu gần nhất của hai trạng thái (u', v'). */
  private readonly isRed: Uint8Array;
  private readonly hue: Float32Array;
  private readonly found: Flash[] = [];
  private seen = 0;

  constructor(private readonly g: Grid) {
    this.cells = g.cols * g.rows;
    this.light = new Turns(this.cells);
    this.red = new Turns(this.cells);
    this.low = new Float32Array(this.cells);
    this.high = new Float32Array(this.cells);
    this.way = new Int8Array(this.cells);
    this.isRed = new Uint8Array(this.cells);
    this.hue = new Float32Array(this.cells * 4);
  }

  /** Một khung hình: ba byte (đỏ, lục, lam) cho mỗi ô, theo hàng. */
  push(t: number, px: Uint8Array): void {
    const first = !this.seen++;
    for (let c = 0; c < this.cells; c++) {
      const [r, g, b] = [OPEN[px[c * 3]!]!, OPEN[px[c * 3 + 1]!]!, OPEN[px[c * 3 + 2]!]!];
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (first) this.low[c] = this.high[c] = y;
      else {
        if (y < this.low[c]!) this.low[c] = y;
        if (y > this.high[c]!) this.high[c] = y;
        if (this.way[c]! <= 0 && y - this.low[c]! >= STEP && this.low[c]! < DIM) this.turn(c, t, y, 1);
        else if (this.way[c]! >= 0 && this.high[c]! - y >= STEP && y < DIM) this.turn(c, t, y, -1);
      }
      this.redness(c, t, r, g, b, first);
    }
    if (!this.look(t, this.light, "general")) this.look(t, this.light, "pattern");
    this.look(t, this.red, "red");
  }
  private turn(c: number, t: number, y: number, way: 1 | -1): void {
    this.way[c] = way;
    this.low[c] = this.high[c] = y;
    this.light.add(c, t, way > 0);
  }
  private redness(c: number, t: number, r: number, g: number, b: number, first: boolean): void {
    const sum = r + g + b;
    const den = r * (0.4124 + 15 * 0.2126 + 3 * 0.0193) + g * (0.3576 + 15 * 0.7152 + 3 * 0.1192) + b * (0.1805 + 15 * 0.0722 + 3 * 0.9505);
    // Gần đen thì màu là nhiễu: coi như xám.
    const [u, v] = sum < 0.01 ? [0.1978, 0.4683] : [(4 * (0.4124 * r + 0.3576 * g + 0.1805 * b)) / den, (9 * (0.2126 * r + 0.7152 * g + 0.0722 * b)) / den];
    const now = r >= 0.05 && r / sum >= 0.8 ? 1 : 0;
    const was = this.isRed[c]!;
    if (first) this.isRed[c] = now;
    else if (now !== was) {
      // Đổi trạng thái chỉ khi màu cũng cách xa trạng thái trước; chưa đủ xa thì vẫn coi là trạng thái cũ.
      if (Math.hypot(u - this.hue[c * 4 + was * 2]!, v - this.hue[c * 4 + was * 2 + 1]!) <= 0.2) return;
      this.red.add(c, t, now === 1);
      this.isRed[c] = now;
    }
    [this.hue[c * 4 + now * 2], this.hue[c * 4 + now * 2 + 1]] = [u, v];
  }

  private look(t: number, turns: Turns, kind: Flash["kind"]): boolean {
    const { cols, rows, need } = this.g;
    const left = new Set<number>();
    for (let c = 0; c < this.cells; c++) if (turns.bad[c]! >= t - TOGETHER) left.add(c);
    if (left.size < need) return false;
    // Cùng nhịp, cùng chiều, liền một khối: chữ cuộn nhanh cũng làm từng ô sáng tối liên tục, nhưng hàng này sáng lên lúc hàng kế bên tối đi.
    let best = 0;
    let since = t;
    for (const seed of left) {
      const block = [seed];
      left.delete(seed);
      // Hoa văn đảo màu thì mọi ô đổi ở cùng một khung hình, dù ngược chiều nhau; chữ cuộn thì mỗi hàng một lúc, nên ở đây phải khít hơn nhiều.
      const slack = kind === "pattern" ? (turns.time(seed, TURNS - 1) - turns.time(seed, 0)) / (TURNS - 1) / 5 : TOGETHER;
      const same = (a: number): boolean => {
        if (!left.has(a) || (kind !== "pattern" && turns.up(a) !== turns.up(seed))) return false;
        for (let k = 0; k < TURNS; k++) if (Math.abs(turns.time(a, k) - turns.time(seed, k)) > slack) return false;
        return true;
      };
      for (let i = 0; i < block.length; i++) {
        const c = block[i]!;
        const x = c % cols;
        for (const n of [x > 0 ? c - 1 : -1, x < cols - 1 ? c + 1 : -1, c - cols, c + cols]) if (n >= 0 && n < cols * rows && same(n)) {
          left.delete(n);
          block.push(n);
        }
      }
      if (block.length < need || block.length <= best || densest(block, this.g) < need) continue;
      best = block.length;
      since = turns.time(seed, 0);
    }
    if (!best) return false;
    // Bảy khoảng giữa tám lần đổi cho ra nhịp; hai lần đổi là một lần chớp.
    const times = Math.min(60, 7 / Math.max(0.01, t - since) / 2);
    const last = this.found.findLast((f) => f.kind === kind);
    if (last && since <= last.to + 1) [last.to, last.share, last.times] = [t, Math.max(last.share, best / this.cells), Math.max(last.times, times)];
    else this.found.push({ kind, from: since, to: t, share: best / this.cells, times });
    return true;
  }

  get flashes(): Flash[] {
    // Lúc chớp bắt đầu hay tắt, vài khung chỉ vừa đủ để thành "hoa văn": đã có lỗi thật ở đúng chỗ đó thì bỏ lời nhắc.
    return this.found.filter((f) => f.kind !== "pattern" || !this.found.some((o) => o.kind === "general" && o.from <= f.to + 1 && f.from <= o.to + 1));
  }
}

/** Trong khối ô đó, khung 10 độ đặt ở đâu thì chứa nhiều ô nhất, và chứa bao nhiêu. */
function densest(block: number[], { cols, rows, wide, high }: Grid): number {
  const sum = new Int32Array((cols + 1) * (rows + 1));
  const on = new Uint8Array(cols * rows);
  for (const c of block) on[c] = 1;
  const at = (x: number, y: number): number => sum[Math.min(rows, y) * (cols + 1) + Math.min(cols, x)]!;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) sum[(y + 1) * (cols + 1) + x + 1] = on[y * cols + x]! + at(x + 1, y) + at(x, y + 1) - at(x, y);
  let most = 0;
  for (let y = 0; y <= Math.max(0, rows - high); y++) for (let x = 0; x <= Math.max(0, cols - wide); x++) most = Math.max(most, at(x + wide, y + high) - at(x + wide, y) - at(x, y + high) + at(x, y));
  return most;
}
