import { type Book, type Cell, colName, inRange, rangesOf, type Range, type Sheet } from "./sheet.js";

/**
 * Tính thử công thức đơn giản: cộng trừ nhân chia, SUM, SUBTOTAL, ROUND trên các ô có thật. Dùng để biết ô công thức chưa có giá trị lưu sẵn sẽ hiện số
 * nào, chứ không ghi số đó vào tệp: Excel tự tính khi mở. Gặp thứ gì khác thì trả undefined, không đoán.
 */
const TOKEN = /\s*(?:(\d+(?:\.\d+)?)(?![\p{L}\d.:])|((?:'(?:[^']|'')+'|[\p{L}\p{N}_.]+)!)?(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\$?[A-Z]{1,3}:\$?[A-Z]{1,3})(?![\p{L}\p{N}_(!])|([A-Z]+)\(|([-+*/(),;%])|(#REF!))/uy;
type Token = { num: number } | { ref: string } | { call: string } | { op: string } | { fault: string };
class Unknown extends Error {}
/** Công thức chắc chắn ra lỗi: chia cho 0, trỏ tới ô đã xoá, hay đọc một ô đang lỗi. */
class Fault extends Error {}

interface Outcome {
  value?: number;
  fault?: string;
}
const memo = new WeakMap<Cell, Outcome>();
/** Số lượt ghé ô còn được phép trong một tệp: bảng lớn cộng dồn từng dòng thì thôi, không để lệnh đứng. */
const budget = new WeakMap<Book, number>();
const hiddenRows = new WeakMap<Sheet, boolean>();
const BUDGET = 3_000_000;

export const valueOf = (b: Book, s: Sheet, cell: Cell): number | undefined => work(b, s, cell, 0).value;
/** Lỗi mà ô này đang hiện, hay sẽ hiện khi Excel tính. */
export const faultOf = (b: Book, s: Sheet, cell: Cell): string | undefined => work(b, s, cell, 0).fault;

function work(b: Book, s: Sheet, cell: Cell, depth: number): Outcome {
  if (cell.num !== undefined) return { value: cell.num };
  if (cell.error !== undefined) return { fault: cell.error };
  if (!cell.formula || cell.text !== undefined || depth > 200) return {};
  const seen = memo.get(cell);
  if (seen) return seen;
  memo.set(cell, {}); // đang tính: công thức vòng quanh gặp lại chính nó thì coi như không biết
  let out: Outcome = {};
  try {
    const value = new Reader(b, s, cell.formula, depth).run();
    if (Number.isFinite(value)) out = { value };
  } catch (e) {
    if (e instanceof Fault) out = { fault: e.message };
    else if (!(e instanceof Unknown)) throw e;
  }
  memo.set(cell, out);
  return out;
}

class Reader {
  private readonly tokens: Token[] = [];
  private i = 0;
  constructor(private readonly b: Book, private readonly s: Sheet, text: string, private readonly depth: number) {
    const src = text.trim();
    TOKEN.lastIndex = 0;
    let at = 0;
    while (at < src.length) {
      TOKEN.lastIndex = at;
      const m = TOKEN.exec(src);
      if (!m) throw new Unknown();
      at = TOKEN.lastIndex;
      this.tokens.push(m[1] !== undefined ? { num: Number(m[1]) } : m[3] !== undefined ? { ref: (m[2] ?? "") + m[3] } : m[4] !== undefined ? { call: m[4].toUpperCase() } : m[6] !== undefined ? { fault: m[6] } : { op: m[5]! });
    }
  }
  run(): number {
    const v = this.sum();
    if (this.i < this.tokens.length) throw new Unknown();
    return v;
  }
  private take(...ops: string[]): string | undefined {
    const t = this.tokens[this.i];
    if (t && "op" in t && ops.includes(t.op)) {
      this.i++;
      return t.op;
    }
    return undefined;
  }
  private sum(): number {
    let v = this.product();
    for (let op = this.take("+", "-"); op; op = this.take("+", "-")) v += (op === "+" ? 1 : -1) * this.product();
    return v;
  }
  private product(): number {
    let v = this.unary();
    for (let op = this.take("*", "/"); op; op = this.take("*", "/")) {
      const w = this.unary();
      if (op === "/" && w === 0) throw new Fault("#DIV/0!");
      v = op === "*" ? v * w : v / w;
    }
    return v;
  }
  private unary(): number {
    const sign = this.take("-", "+");
    if (sign) return (sign === "-" ? -1 : 1) * this.unary();
    let v = this.one();
    while (this.take("%")) v /= 100;
    return v;
  }
  private one(): number {
    const t = this.tokens[this.i++];
    if (!t) throw new Unknown();
    if ("num" in t) return t.num;
    if ("fault" in t) throw new Fault(t.fault);
    if ("ref" in t) {
      const list = this.cells(rangesOf(t.ref)[0]!);
      if (t.ref.includes(":")) throw new Unknown();
      return list[0] ? this.known(list[0].s, list[0].c) : 0;
    }
    if ("op" in t) {
      if (t.op !== "(") throw new Unknown();
      const v = this.sum();
      if (!this.take(")")) throw new Unknown();
      return v;
    }
    return this.call(t.call);
  }
  private call(name: string): number {
    if (!/^(SUM|SUBTOTAL|ROUND)$/.test(name)) throw new Unknown(); // trước khi tính đối số: IFERROR nuốt lỗi nằm trong nó
    const args: Array<number | Range> = [];
    do {
      const t = this.tokens[this.i];
      const next = this.tokens[this.i + 1];
      if (t && "ref" in t && next && "op" in next && /[,;)]/.test(next.op)) {
        this.i++;
        args.push(rangesOf(t.ref)[0]!);
      } else args.push(this.sum());
    } while (this.take(",", ";"));
    if (!this.take(")")) throw new Unknown();
    const plain = (x: number | Range | undefined): number => {
      if (typeof x === "number") return x;
      if (!x || x.c1 !== x.c2 || x.r1 !== x.r2) throw new Unknown();
      const c = this.cells(x)[0];
      return c ? this.known(c.s, c.c) : 0;
    };
    if (name === "ROUND" && args.length === 2) {
      const k = 10 ** plain(args[1]);
      const v = plain(args[0]);
      return (Math.sign(v) * Math.round(Math.abs(v) * k + 1e-9)) / k;
    }
    if (name === "SUBTOTAL" && (args[0] === 9 || args[0] === 109) && args.slice(1).every((x) => typeof x !== "number" && this.allRows(x, args[0] === 109))) return this.total(args.slice(1), true);
    if (name === "SUM") return this.total(args, false);
    throw new Unknown();
  }
  /** SUBTOTAL bỏ qua hàng đang bị lọc, kiểu 109 còn bỏ qua hàng ẩn: trang tính có chúng thì không tính thử. */
  private allRows(r: Range, hiddenToo: boolean): boolean {
    const s = this.sheet(r);
    if (s.root.at("s:autoFilter")) return false;
    if (!hiddenRows.has(s)) hiddenRows.set(s, s.root.at("s:sheetData")?.each("s:row").some((x) => /^(1|true)$/.test(x.attr("hidden") ?? "0")) ?? false);
    return !(hiddenToo && hiddenRows.get(s));
  }
  private sheet(r: Range): Sheet {
    const s = r.sheet === undefined ? this.s : this.b.sheets.find((x) => x.name === r.sheet);
    if (!s) throw new Unknown();
    return s;
  }
  /** SUM bỏ qua chữ; SUBTOTAL còn bỏ qua các ô SUBTOTAL khác. */
  private total(args: Array<number | Range>, nested: boolean): number {
    let v = 0;
    for (const a of args) {
      if (typeof a === "number") v += a;
      else for (const { s, c } of this.cells(a)) if (c.text === undefined && !(nested && /\bSUBTOTAL\s*\(/i.test(c.formula ?? ""))) v += this.known(s, c);
    }
    return v;
  }
  private cells(r: Range): Array<{ s: Sheet; c: Cell }> {
    const s = this.sheet(r);
    const one = r.c1 === r.c2 && r.r1 === r.r2;
    const left = (budget.get(this.b) ?? BUDGET) - (one ? 1 : s.cells.length);
    budget.set(this.b, left);
    if (left < 0) throw new Unknown();
    const list = one ? [s.at.get(`${colName(r.c1)}${r.r1}`)] : s.cells.filter((c) => inRange(r, c));
    return list.flatMap((c) => (c ? [{ s, c }] : []));
  }
  /** Ô không tính được thành NaN: cả phép tính thành "không biết", trừ khi nó đằng nào cũng ra lỗi. */
  private known(s: Sheet, c: Cell): number {
    const { value, fault } = work(this.b, s, c, this.depth + 1);
    if (fault !== undefined) throw new Fault(fault);
    return value ?? NaN;
  }
}
