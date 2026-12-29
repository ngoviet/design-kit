import { leans, readAs } from "./compare.js";
import { type Content, contentOf, type Grid, isGrid, type Piece, sizeOf, type Spot, spotKey, type Thing } from "./content.js";
import { valueOf } from "./formula.js";
import type { OfficeFile } from "./pkg.js";
import { sayDate } from "./number-text.js";
import { AMOUNT, type Book, type Cell, CODE, colName, inRange, isDateFormat, MONEY, seenAs, type Sheet, typedBy } from "./sheet.js";
import { count, type DocFinding, into, places, quote, snippet } from "./text.js";
import { moveRefs } from "./uses.js";

/**
 * Bản đã làm đẹp còn đủ nội dung của bản gốc không. `compare.ts` canh lệnh sửa của kit nên đòi từng phần tử y nguyên; ở đây thì dựng lại cả tệp cũng được,
 * miễn chữ, số, công thức, hình, biểu đồ, liên kết, bình luận còn đủ. Mất hay đổi là lỗi cứng; thêm vào, đổi chỗ, đổi dấu câu là lỗi mềm để người làm tự soát.
 */

// ---- So chữ ----
interface Token {
  key: string;
  raw: string;
  /** Vị trí trong đoạn đã dọn. */
  from: number;
  to: number;
  /** Dấu câu: mất nó thì câu vẫn nói điều đó. Dấu lớn hơn, cộng trừ, ký hiệu tiền không thuộc loại này. */
  minor: boolean;
  /** Đoạn thứ mấy trong danh sách đang so. */
  of: number;
}
/** Ngoặc cong hay thẳng, gạch dài hay ngắn, "…" hay "...", dấu cách kép, chữ dựng sẵn hay ghép dấu: cùng một nội dung. */
const tidy = (s: string): string => signed(s.normalize("NFC").replace(/[\u{200b}-\u{200d}\u{2060}\u{feff}\u{ad}]/gu, "").replace(/[“”„‟«»″]/g, '"').replace(/[‘’‚‛′]/g, "'").replace(/[‐‑‒–—−]/g, "-").replace(/…/g, "...").replace(/\s+/g, " ").trim());
/** Cả ô, cả đoạn chỉ là một số tiền viết âm theo lối kế toán: "(350.000.000)", "- 350.000.000 đ", "350.000.000-". Dấu của nó là nội dung, không phải dấu câu. */
function signed(s: string): string {
  const m = /^(?:\(\s*(\d[\d.,]*)\s*\)|-\s+(\d[\d.,]*)|(\d[\d.,]*)\s*-)(\s*\p{L}{1,5}|\s*[₫$€%])?$/u.exec(s);
  const n = m?.[1] ?? m?.[2] ?? m?.[3];
  // "(3)", "- 5" thường là số thứ tự, dấu đầu dòng.
  return n && n.replace(/\D/g, "").length > 3 ? `-${n}${m![4] ?? ""}` : s;
}
const TOKEN = /(?<![\p{L}\p{N}])-?\d+(?:[.,:/]\d+)*|[\p{L}\p{M}]+|\d+|[^\s\p{L}\p{M}\d]/gu;

/** Giá trị của một số, không kể cách viết: "3.150.000", "3,150,000" và "3150000" là một; "01/11/2026" và "1/11/2026" cũng vậy. */
function numberKey(n: string): string {
  if (/[:/]/.test(n)) return n.replace(/(?<![\d.,])0+(?=\d)/g, "");
  const marks = n.match(/[.,]/g);
  if (!marks) return n;
  const parts = n.replace("-", "").split(/[.,]/);
  const last = parts.at(-1)!;
  const decimal = marks.length > 1 ? marks.at(-1) !== marks[0] : last.length !== 3 || parts[0]!.length > 3 || parts[0] === "0";
  const groups = decimal ? parts.slice(0, -1) : parts;
  // Số hiệu phiên bản, địa chỉ mạng, ngày viết bằng dấu chấm: không phải hàng nghìn, giữ nguyên văn.
  if (groups.length > 1 && (groups[0]!.length > 3 || groups.slice(1).some((g) => g.length !== 3))) return n;
  const frac = decimal ? last.replace(/0+$/, "") : "";
  return `${n.startsWith("-") ? "-" : ""}${groups.join("")}${frac ? `.${frac}` : ""}`;
}
function tokens(text: string, of = 0): Token[] {
  return [...tidy(text).matchAll(TOKEN)].map((m) => {
    const raw = m[0];
    return { raw, of, from: m.index, to: m.index + raw.length, key: /\d/.test(raw) ? numberKey(raw) : raw.toLowerCase(), minor: /^[.,;:!?"'()[\]\-*•·\\|_~]$/.test(raw) };
  });
}
const keyOf = (text: string): string => tokens(text).map((t) => t.key).join(" ");

/** Các cặp giống nhau theo đúng thứ tự, nhiều nhất có thể (Myers). Khác nhau quá `max` chỗ thì undefined. */
export function lcs(a: string[], b: string[], max: number): Array<[number, number]> | undefined {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const [n, m] = [a.length - head - tail, b.length - head - tail];
  const mid: Array<[number, number]> = [];
  if (n && m) {
    const v = new Int32Array(2 * max + 4);
    const off = max + 1;
    const trace: Int32Array[] = [];
    let done = false;
    for (let d = 0; d <= max && !done; d++) {
      trace.push(v.slice(off - d - 1, off + d + 2));
      for (let k = -d; k <= d && !done; k += 2) {
        let x = k === -d || (k !== d && v[off + k - 1]! < v[off + k + 1]!) ? v[off + k + 1]! : v[off + k - 1]! + 1;
        while (x < n && x - k < m && a[head + x] === b[head + x - k]) x++;
        v[off + k] = x;
        done = x >= n && x - k >= m;
      }
    }
    if (!done) return undefined;
    let [x, y] = [n, m];
    for (let d = trace.length - 1; d >= 0; d--) {
      const at = (k: number): number => trace[d]![k + d + 1]!;
      const k = x - y;
      const from = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
      const [px, py] = d ? [at(from), at(from) - from] : [0, 0];
      while (x > px && y > py) mid.push([head + --x, head + --y]);
      [x, y] = [px, py];
    }
  }
  return [...Array.from({ length: head }, (_, i): [number, number] => [i, i]), ...mid.reverse(), ...Array.from({ length: tail }, (_, i): [number, number] => [a.length - tail + i, b.length - tail + i])];
}

/** changed: mất hay đổi chữ; added: thêm chữ vào một đoạn cũ; minor: chỉ khác dấu câu; lost: mất cả đoạn; fresh: đoạn mới hoàn toàn. */
type Weight = "changed" | "added" | "minor" | "lost" | "fresh";
interface Change {
  weight: Weight;
  show: string;
  old?: number;
  now?: number;
}
function weigh(lost: Token[], put: Token[]): Weight {
  const [x, y] = [lost.filter((t) => !t.minor), put.filter((t) => !t.minor)];
  // "0903 123 456" thành "0903.123.456" hay "0903123456": cùng những nhóm chữ số ấy, hoặc một bên viết liền cả dãy dài. "192.168.1.1" thành "192.168.11" thì không.
  const digits = (l: Token[]): string[] => (l.every((t) => /^\d+([.,:/]\d+)*$/.test(t.raw) && !/^\d+\.\d+$/.test(t.key)) ? l.flatMap((t) => t.raw.split(/\D/)) : []);
  const [p, q] = [digits(x), digits(y)];
  if (p.length && p.join("") === q.join("") && (p.join() === q.join() || (Math.min(p.length, q.length) === 1 && p.join("").length >= 8))) return "minor";
  return x.length ? "changed" : y.length ? "added" : "minor";
}
/** Còn từ ngần này phần chữ thì coi là "đoạn đó đã sửa"; ít hơn thì vài chữ trùng chỉ là tình cờ. */
const SAME_PIECE = 0.5;
const AROUND = 3;

/**
 * Một từ có thể khớp với cùng từ đó ở một đoạn khác mà vẫn đúng thứ tự: kéo nó về đoạn mà từ đứng ngay sau, hay ngay trước nó, đã khớp.
 * Không kéo thì "Giao hàng trong 3 ngày" bị báo là sửa lan sang một câu chẳng liên quan.
 */
function settle(pairs: Array<[number, number]>, a: Token[], b: Token[]): Array<[number, number]> {
  const out = pairs.map(([i, j]): [number, number] => [i, j]);
  const pull = (k: number, near: number, step: 1 | -1): void => {
    const [i, j] = out[k]!;
    const [i2, j2] = out[near] ?? [0, 0];
    if (!out[near] || a[i]!.of !== a[i2]!.of || b[j]!.of === b[j2]!.of) return;
    for (let t = j2 + step; t !== j && b[t]!.of === b[j2]!.of; t += step) if (b[t]!.key === a[i]!.key) return void (out[k] = [i, t]);
  };
  for (let k = out.length - 2; k >= 0; k--) pull(k, k + 1, -1);
  for (let k = 1; k < out.length; k++) pull(k, k - 1, 1);
  return out;
}
const groups = (list: Token[]): Token[][] => list.reduce<Token[][]>((out, t) => {
  if (out.at(-1)?.[0]!.of === t.of) out.at(-1)!.push(t);
  else out.push([t]);
  return out;
}, []);

/** Hai danh sách đoạn chữ khác nhau ở đâu. Tách một đoạn làm hai, gộp hai đoạn làm một, đưa chữ vào ô bảng: không phải khác. */
function diffTexts(before: string[], after: string[]): Change[] {
  const [a, b] = [before, after].map((l) => l.flatMap((t, i) => tokens(t, i))) as [Token[], Token[]];
  const found = lcs(a.map((t) => t.key), b.map((t) => t.key), 4000);
  if (!found) return [{ weight: "changed", show: `the text differs in thousands of places: ${count(a.length, "word")} became ${count(b.length, "word")}, so compare it by hand` }];
  const all = settle(found, a, b);
  const real = (of: number, only?: ReadonlySet<number>): number => a.reduce((n, t, i) => n + (t.of === of && !t.minor && (!only || only.has(i)) ? 1 : 0), 0);
  const hit = new Set(all.map(([i]) => i));
  const kept = new Set([...new Set(all.map(([i]) => a[i]!.of))].filter((of) => real(of, hit) >= real(of) * SAME_PIECE));
  const pairs = all.filter(([i]) => kept.has(a[i]!.of));
  const linked = new Set(pairs.map(([i, j]) => `${a[i]!.of}>${b[j]!.of}`));
  const alive = new Set(pairs.map(([, j]) => b[j]!.of));
  /** Các từ này và vài từ hai bên, trong cùng một đoạn. */
  const around = (texts: string[], list: Token[], from: number, to: number, of: number): string => {
    let [lo, hi] = [Math.max(0, from - AROUND), Math.min(list.length, to + AROUND) - 1];
    while (lo < hi && list[lo]!.of !== of) lo++;
    while (hi > lo && list[hi]!.of !== of) hi--;
    const text = tidy(texts[of]!);
    return quote(`${list[lo]!.from ? "…" : ""}${text.slice(list[lo]!.from, list[hi]!.to)}${list[hi]!.to < text.length ? "…" : ""}`, 90);
  };
  const out: Change[] = [];
  let [i, j] = [0, 0];
  for (const [x, y] of [...pairs, [a.length, b.length] as [number, number]]) {
    const put = groups(b.slice(j, y));
    const at = (g: Token[], list: Token[], from: number): number => list.indexOf(g[0]!, from);
    for (const lost of groups(a.slice(i, x))) {
      const old = lost[0]!.of;
      if (!kept.has(old)) continue;
      const n = put.findIndex((g) => linked.has(`${old}>${g[0]!.of}`));
      const facing = n < 0 ? [] : put.splice(n, 1)[0]!;
      const now = facing[0]?.of ?? [b[j - 1]?.of, b[y]?.of].find((of) => of !== undefined && linked.has(`${old}>${of}`));
      const from = facing.length ? at(facing, b, j) : j;
      const was = around(before, a, at(lost, a, i), at(lost, a, i) + lost.length, old);
      const is = now === undefined ? was : around(after, b, from, from + facing.length, now);
      out.push({ weight: weigh(lost, facing), old, now, show: is === was ? `${was} lost ${quote(lost.map((t) => t.raw).join(" "), 40)}` : `${was} became ${is}` });
    }
    for (const g of put) if (alive.has(g[0]!.of)) out.push({ weight: weigh([], g), now: g[0]!.of, show: `${quote(g.map((t) => t.raw).join(" "), 40)} added in ${around(after, b, at(g, b, j), at(g, b, j) + g.length, g[0]!.of)}` });
    [i, j] = [x + 1, y + 1];
  }
  before.forEach((t, old) => { if (!kept.has(old) && tidy(t)) out.push({ weight: real(old) ? "lost" : "minor", old, show: quote(t, 90) }); });
  after.forEach((t, now) => { if (!alive.has(now) && tokens(t).some((x) => !x.minor)) out.push({ weight: "fresh", now, show: quote(t, 60) }); });
  return out;
}

const broken = (list: Change[]): number => list.filter((c) => c.weight === "changed" || c.weight === "lost").length;
/**
 * So cả danh sách một lượt thì thấy được đoạn tách đôi, đoạn gộp lại, nhưng nhiều câu cùng một khuôn ("Đợt 1: giao 20 chiếc…") thì câu này vay chữ của câu kia.
 * Nên thử thêm cách ghép từng đoạn với đoạn giống nó nhất, và lấy cách giải thích cần ít chỗ hỏng hơn.
 */
function diffPieces(before: string[], after: string[]): Change[] {
  const whole = diffTexts(before, after);
  if (!broken(whole) || before.length * after.length > 250_000) return whole;
  const bags = [before, after].map((l) => l.map((t) => {
    const m = new Map<string, number>();
    for (const x of tokens(t)) if (!x.minor) m.set(x.key, (m.get(x.key) ?? 0) + 1);
    return { m, n: [...m.values()].reduce((p, q) => p + q, 0) };
  }));
  const close = bags[0]!.flatMap((x, i) => bags[1]!.map((y, j) => ({ i, j, share: (2 * [...x.m].reduce((n, [k, v]) => n + Math.min(v, y.m.get(k) ?? 0), 0)) / (x.n + y.n || 1) }))).filter((p) => p.share >= 0.6).sort((p, q) => q.share - p.share || Math.abs(p.i - p.j) - Math.abs(q.i - q.j));
  const [mine, theirs] = [new Map<number, number>(), new Set<number>()];
  for (const { i, j } of close) if (!mine.has(i) && !theirs.has(j)) {
    mine.set(i, j);
    theirs.add(j);
  }
  const back = (list: Change[], from: number[], to: number[]): Change[] => list.map((c) => ({ ...c, ...(c.old === undefined ? {} : { old: from[c.old]! }), ...(c.now === undefined ? {} : { now: to[c.now]! }) }));
  const [restA, restB] = [before.map((_, i) => i).filter((i) => !mine.has(i)), after.map((_, j) => j).filter((j) => !theirs.has(j))];
  const paired = [...[...mine].flatMap(([i, j]) => back(diffTexts([before[i]!], [after[j]!]), [i], [j])), ...back(diffTexts(restA.map((i) => before[i]!), restB.map((j) => after[j]!)), restA, restB)];
  return broken(paired) <= broken(whole) ? paired.sort((p, q) => (p.old ?? before.length) - (q.old ?? before.length)) : whole;
}

// ---- So bảng và trang tính ----
interface Shift {
  row: (r: number) => number;
  col: (c: number) => number;
  /** Hàng, cột bị xoá: không ô nào của nó còn ở đâu, mà chỗ nó đáng lẽ dời tới đã là chỗ của hàng khác. */
  rowGone: (r: number) => boolean;
  colGone: (c: number) => boolean;
}
/** Hàng (hay cột) thứ i của bản gốc giờ là hàng nào: theo phiếu nhiều nhất, bằng phiếu thì theo độ dời chung; không có phiếu thì theo hàng đứng ngay trước. */
function lines(votes: Map<number, Map<number, number>>): [to: (i: number) => number, gone: (i: number) => boolean] {
  const shifts = new Map<number, number>();
  for (const [i, m] of votes) for (const [j, n] of m) shifts.set(j - i, (shifts.get(j - i) ?? 0) + n);
  const common = [...shifts].sort((p, q) => q[1] - p[1] || Math.abs(p[0]) - Math.abs(q[0]))[0]?.[0] ?? 0;
  const at = new Map([...votes].map(([i, m]) => [i, [...m].sort((p, q) => q[1] - p[1] || Math.abs(p[0] - i - common) - Math.abs(q[0] - i - common))[0]![0]]));
  const known = [...at.keys()].sort((p, q) => p - q);
  const held = new Set(at.values());
  const to = (i: number): number => {
    if (!at.has(i)) {
      let lo = 0;
      for (let hi = known.length; lo < hi; ) {
        const mid = (lo + hi) >> 1;
        if (known[mid]! < i) lo = mid + 1;
        else hi = mid;
      }
      const near = known[lo - 1] ?? known[lo];
      at.set(i, near === undefined ? i : i + at.get(near)! - near);
    }
    return at.get(i)!;
  };
  return [to, (i) => !votes.has(i) && held.has(to(i))];
}
/** Giá trị chỉ có một lần ở cả hai bên thì cho biết hàng và cột của nó đã dời đi đâu. */
function align(a: Grid, b: Grid): Shift {
  const once = (g: Grid): Map<string, Spot | undefined> => {
    const m = new Map<string, Spot | undefined>();
    for (const s of g.spots) m.set(keyOf(s.text), m.has(keyOf(s.text)) ? undefined : s);
    return m;
  };
  const other = once(b);
  const [rows, cols] = [new Map<number, Map<number, number>>(), new Map<number, Map<number, number>>()];
  const vote = (m: Map<number, Map<number, number>>, from: number, to: number): void => {
    if (!m.has(from)) m.set(from, new Map());
    m.get(from)!.set(to, (m.get(from)!.get(to) ?? 0) + 1);
  };
  for (const [k, s] of once(a)) {
    const t = s && other.get(k);
    if (!t) continue;
    vote(rows, s.r, t.r);
    vote(cols, s.c, t.c);
  }
  const [[row, rowGone], [col, colGone]] = [lines(rows), lines(cols)];
  return { row, col, rowGone, colGone };
}

/** Bảng nào của bản gốc ứng với bảng nào của bản mới: trang tính cùng tên trước, còn lại thì chung nhiều chữ nhất. */
function pairGrids(a: Grid[], b: Grid[], sheets: boolean): Map<Grid, Grid> {
  const out = new Map<Grid, Grid>();
  const free = new Set(b);
  const pair = (x: Grid, y: Grid): void => void (out.set(x, y), free.delete(y));
  if (sheets) for (const x of a) {
    const same = b.find((y) => y.where === x.where);
    if (same) pair(x, same);
  }
  const keys = new Map([...a, ...b].map((g) => [g, new Set(g.spots.map((s) => keyOf(s.text)))]));
  const all = a.filter((x) => !out.has(x)).flatMap((x, i) => [...free].map((y, j) => ({ x, y, far: Math.abs(i - j), share: [...keys.get(x)!].filter((k) => keys.get(y)!.has(k)).length / (keys.get(x)!.size || 1) })));
  for (const p of all.filter((q) => q.share >= SAME_PIECE).sort((p, q) => q.share - p.share || p.far - q.far)) if (!out.has(p.x) && free.has(p.y)) pair(p.x, p.y);
  return out;
}

/** Ô hiện gì, để ghi vào lời báo: ngày thì viết thành ngày. */
const plainly = (book: Book, c: Cell, n = 60): string => (c.text !== undefined ? quote(c.text, n) : (c.error ?? (book.isDate(c) ? sayDate(c.num!, book.from1904) : c.num === undefined ? "a blank" : String(+c.num.toPrecision(15)))));
/** Loại tiền mà một đoạn chữ hay một mã định dạng nói tới. */
const moneyIn = (s: string): Set<string> => new Set((s.replace(/\[\$-[^\]]*\]/g, "").match(/[$€£¥₫]|(?<!\p{L})(?:usd|eur|vnđ|vnd|đồng|đ)(?!\p{L})/giu) ?? []).map((m) => (/^(₫|vnđ|vnd|đồng|đ)$/iu.test(m) ? "đ" : /usd/i.test(m) ? "$" : /eur/i.test(m) ? "€" : m)));
/** Hai công thức làm cùng một việc thì cùng một chữ: bỏ dấu cách, dấu $, tiền tố của hàm mới. */
const plain = (f: string): string => f.split(/("(?:[^"]|"")*")/).map((p, i) => (i % 2 ? p : p.replace(/[\s$]/g, "").replace(/_xl(fn|ws)\./gi, "").replace(/'([\p{L}_][\p{L}\p{N}_.]*)'!/gu, "$1!").toUpperCase())).join("");
export function keptFindings(old: OfficeFile, now: OfficeFile): { findings: DocFinding[]; notes: string[] } {
  const [x, y] = [contentOf(old), contentOf(now)];
  const findings: DocFinding[] = [];
  const say = (gate: "hard" | "soft", where: string, detail: string): void => void findings.push({ gate, check: "kept", where, detail, fix: "agent" });
  const tally = { regrouped: 0, typed: 0, units: 0, elsewhere: 0, capitals: [] as string[], minor: [] as string[], added: [] as string[], moved: [] as string[], unmarked: [] as string[], computed: [] as string[], either: [] as string[], rounded: [] as string[], zeros: [] as string[], results: [] as string[] };
  /** Ô chữ đã thành số, gộp theo cột của bản gốc: để hỏi công thức nào từng dựa vào chữ ở đó. */
  const converted = new Map<string, { sheet: Sheet; cells: Cell[] }>();
  /** Tên cột của một ô: nơi ghi đơn vị. */
  const heads = new Map<Sheet, Map<number, string>>();
  const above = (s: Sheet, c: Cell): string => {
    let all = heads.get(s);
    if (!all) {
      heads.set(s, (all = new Map()));
      for (const k of s.cells) if (k.text && k.row <= (s.head ?? 0)) all.set(k.col, `${all.get(k.col) ?? ""} ${k.text}`);
    }
    return all.get(c.col) ?? "";
  };
  /** Hai đoạn cùng nội dung: chỉ còn đếm số viết lại dấu ngăn, và chữ hoa thành chữ thường. */
  const same = (a: string, b: string): void => {
    const [p, q] = [tokens(a), tokens(b)];
    if (p.some((t, i) => /\d/.test(t.key) && t.raw !== q[i]!.raw)) tally.regrouped++;
    if (p.some((t, i) => !/\d/.test(t.key) && t.raw !== q[i]!.raw)) tally.capitals.push(`${quote(a, 32)} became ${quote(b, 32)}`);
  };
  /** Báo chỗ khác giữa hai đoạn ứng với nhau; trả về true khi có mất hay đổi chữ. */
  const differ = (where: string, a: string, b: string): void => {
    if (keyOf(a) === keyOf(b)) return same(a, b);
    const all = diffTexts([a], [b]);
    if (all.some((c) => c.weight === "lost" || c.weight === "fresh")) return say("hard", where, `${quote(a, 80)} became ${quote(b, 80)}`);
    const hard = all.filter((c) => c.weight === "changed");
    if (hard.length) say("hard", where, places(hard.map((c) => c.show), 2));
    else for (const c of all) (c.weight === "added" ? tally.added : tally.minor).push(c.weight === "added" ? `${c.show} (${where})` : c.show);
  };

  // ---- Bảng, trang tính ----
  const [gridsA, gridsB] = [x, y].map((c) => c.flow.filter(isGrid)) as [Grid[], Grid[]];
  const pairs = pairGrids(gridsA, gridsB, !!x.book);
  const shifts = new Map([...pairs].map(([a, b]) => [a, align(a, b)]));
  const strayA: Piece[] = [];
  const strayB = new Map<Grid, Spot[]>();
  const claimed = new Set<Spot>();
  const lostRows: Array<{ g: Grid; spots: Spot[]; all: boolean }> = [];
  for (const [a, b] of pairs) {
    const to = shifts.get(a)!;
    const at = new Map(b.spots.map((s) => [spotKey(s.r, s.c), s]));
    const goal = (s: Spot): Spot | undefined => {
      if (s.cell && (to.rowGone(s.r) || to.colGone(s.c))) return undefined;
      const k = spotKey(to.row(s.r), to.col(s.c));
      return at.get(k) ?? at.get(b.covered.get(k) ?? "");
    };
    const miss = a.spots.filter((s) => !goal(s) || (keyOf(s.text) !== keyOf(goal(s)!.text) && !s.cell));
    if (a.spots.length >= 8 && miss.length > a.spots.length / 2) {
      const left = new Map<string, number>();
      for (const s of b.spots) left.set(keyOf(s.text), (left.get(keyOf(s.text)) ?? 0) + 1);
      const gone = a.spots.filter((s) => !left.get(keyOf(s.text)) || !left.set(keyOf(s.text), left.get(keyOf(s.text))! - 1));
      say("hard", b.where, `rearranged: only ${a.spots.length - miss.length} of ${count(a.spots.length, "value")} are still in the row and column they had, so check by hand that each one kept its meaning${gone.length ? `. Not found at all: ${places(gone.map((s) => quote(s.text, 32)), 5)}` : ""}`);
      for (const s of b.spots) claimed.add(s);
      continue;
    }
    const rows = new Map<number, Spot[]>();
    const cols = new Map<number, Spot[]>();
    for (const s of a.spots) {
      const t = goal(s);
      if (!t && s.cell && to.colGone(s.c) && !to.rowGone(s.r)) {
        into(cols, s.c, s);
        continue;
      }
      if (!t) {
        into(rows, s.r, s);
        continue;
      }
      claimed.add(t);
      const where = b.place(t.r, t.c);
      if (s.cell && t.cell) cellDiffers(where, x.book!, a.sheet!, s.cell, y.book!, b.sheet!, t.cell);
      else if (unitInHead(a, s, b, t)) tally.units++;
      else differ(where, s.text, t.text);
    }
    for (const spots of rows.values()) lostRows.push({ g: a, spots, all: !!spots[0]!.cell && to.rowGone(spots[0]!.r) });
    for (const [c, spots] of cols) say("hard", b.where, `column ${colName(c)} of the original is gone: ${count(spots.length, "cell")}, ${places(spots.map((s) => plainly(x.book!, s.cell!, 24)), 3)}`);
    const order = [...new Set(a.spots.filter((s) => goal(s)).map((s) => s.r))].sort((p, q) => p - q).map(to.row);
    if (order.some((r, i) => i && r < order[i - 1]!)) say("soft", b.where, "the rows are in another order than in the original");
    if (a.sheet && b.sheet) hiddenLines(a.sheet, b.sheet, to, b.where);
  }
  /** "150.000 đ" thành "150.000" dưới "Đơn giá (đ)": đơn vị dời lên tên cột, đúng như kit khuyên. Tên cột cũ đã có đơn vị thì càng không mất gì. */
  function unitInHead(a: Grid, s: Spot, b: Grid, t: Spot): boolean {
    const m = /^([-(]?\d[\d.,\s]*\)?)\s*(\D{1,16})$/u.exec(tidy(s.text));
    if (!m || t.r < 1 || keyOf(m[1]!) !== keyOf(t.text)) return false;
    const unit = m[2]!.trim().toLowerCase();
    const head = b.spots.filter((x) => x.r < Math.min(t.r, 2) && (x.c === t.c || b.covered.get(spotKey(x.r, t.c)) === spotKey(x.r, x.c))).map((x) => tidy(x.text).toLowerCase()).join(" ");
    // Tên cột nói "nghìn" mà ô không nói: 350.000 đ thành 350.000 nghìn đ.
    const scale = (s: string): string => (s.match(/(?<!\p{L})(nghìn|ngàn|triệu|tỷ|tỉ|thousand|million|billion)(?!\p{L})|(?<!\d)1[.,]?000(?!\d)/giu) ?? []).join();
    if (scale(unit) !== scale(head)) return false;
    const money = moneyIn(unit);
    return tokens(unit).every((w) => w.minor || tokens(head).some((h) => h.key === w.key)) || (money.size > 0 && [...money].every((k) => moneyIn(head).has(k)));
  }
  /** Một ô của bảng tính: giá trị, công thức, và chữ đã thành số. */
  function cellDiffers(where: string, b0: Book, s0: Sheet, a: Cell, b1: Book, s1: Sheet, b: Cell): void {
    const shows = (book: Book, c: Cell): string => (c.formula !== undefined ? "a formula" : plainly(book, c));
    const [was, now] = [b0.style(a)?.format ?? "General", b1.style(b)?.format ?? "General"];
    if (b.num !== undefined && (a.num !== undefined || a.text !== undefined) && was !== now) {
      const had = moneyIn(`${was} ${a.text ?? ""} ${above(s0, a)}`);
      const other = [...moneyIn(now)].filter((m) => !had.has(m) && (had.size || m !== "đ"));
      if (other.length) say("hard", where, `${shows(b0, a)} is now shown with the currency ${other.join(", ")}, which the original does not say`);
    }
    if (a.num !== undefined && b.num !== undefined && was !== now) {
      const [p, q] = [seenAs(a.num, was), seenAs(b.num, now)];
      const off = (v: number | undefined, real: number): boolean => v === undefined || Math.abs(v - real) > Math.abs(real) * 0.005;
      if (b.num && isDateFormat(was) !== isDateFormat(now)) say("hard", where, `${plainly(b0, a)} is now shown as ${isDateFormat(now) ? sayDate(b.num, b1.from1904) : (q ?? "nothing")}: ${isDateFormat(now) ? "a number that looks like a date" : "a date that looks like a number"}`);
      else if (b.num && (p === undefined) !== (q === undefined)) say("hard", where, q === undefined ? `${a.num} is still in the cell, but its number format shows nothing` : `${b.num}, hidden by its number format in the original, is visible now`);
      else if (b.num > 0 && (q ?? 0) < 0 && (p ?? 0) >= 0) say("hard", where, `${b.num} is shown with a minus sign now: the number format puts it in front of numbers that are not negative`);
      else if (b.num === 0 && (p === undefined) !== (q === undefined)) tally.zeros.push(`${where} ${q === undefined ? "is blank now" : "shows 0 now"}`);
      else if (off(q, b.num) && !off(p, a.num)) tally.rounded.push(`${where} ${b.num} is shown as ${q ?? "nothing"}`);
    }
    if (a.formula !== undefined) {
      const f = a.formula!;
      if (b.formula === undefined) return say("hard", where, `the formula =${snippet(f, 60)} is now ${shows(b1, b)}, which no longer follows the cells it read`);
      const onto = (n: string | undefined): Grid | undefined => gridsA.find((g) => (n === undefined ? g.sheet === s0 : g.where.toLowerCase() === n.toLowerCase()));
      const want = moveRefs(f, (n) => pairs.get(onto(n)!)?.where ?? n, (n, r, c) => {
        const m = shifts.get(onto(n)!);
        return m ? [m.row(r), m.col(c)] : [r, c];
      });
      const got = b.formula!;
      if (plain(want) !== plain(moveRefs(got, (n) => n, (_, r, c) => [r, c]))) say("hard", where, `the formula =${snippet(want, 60)} became =${snippet(got, 60)}`);
      else {
        const [was, is] = [a.num ?? a.text ?? a.error, b.num ?? b.text ?? b.error ?? valueOf(b1, s1, b)];
        if (was !== undefined && is !== undefined && (typeof was === "number" && typeof is === "number" ? Math.abs(was - is) > Math.abs(was) * 1e-9 : String(was) !== String(is))) tally.results.push(`${where} =${snippet(f, 32)} gave ${was}, now ${is}`);
      }
      return;
    }
    if (b.formula !== undefined) {
      const v = valueOf(b1, s1, b);
      const was = a.num ?? (a.text === undefined ? undefined : Number(numberKey(a.text)));
      if (v !== undefined && was !== undefined && Math.abs(v - was) > Math.abs(was) * 1e-9) return say("hard", where, `${shows(b0, a)} is now the formula =${snippet(b.formula!, 60)}, which gives ${+v.toPrecision(12)}`);
      return void tally.computed.push(`${where} ${shows(b0, a)} is now =${snippet(b.formula!, 40)}${v === undefined ? ", result not known here" : ""}`);
    }
    if (a.num !== undefined && b.num !== undefined) {
      const shift = (b0.from1904 ? 1462 : 0) - (b1.from1904 ? 1462 : 0);
      const v = b0.isDate(a) && b1.isDate(b) ? b.num - shift : b.num;
      if (Math.abs(a.num - v) > Math.abs(a.num) * 1e-12) say("hard", where, `${shows(b0, a)} became ${shows(b1, b)}`);
      return;
    }
    if (a.text !== undefined && b.num !== undefined) {
      const ways = (b1.isDate(b) ? ["dmy", "mdy", "ymd"] as const : ["", ",", "."] as const).filter((as) => {
        const v = readAs(a.text!, as, b1.from1904);
        return v !== undefined && Math.abs(v - b.num!) <= Math.abs(v) * 1e-9;
      });
      const became = `${shows(b0, a)} became ${shows(b1, b)}`;
      if (a.rich) return say("hard", where, `${became}: the text had more than one format inside, such as a footnote mark or a struck-out old figure, and they were joined into one number`);
      if (b1.tableHeads(s1).some((h) => inRange(h, b))) return say("hard", where, `${became} in the heading row of a table, where Excel only accepts text`);
      const seen = seenAs(b.num, now);
      if (seen === undefined || Math.abs(seen - b.num) > Math.abs(b.num) * 0.005) return say("hard", where, `${shows(b0, a)} is now shown as ${seen ?? "nothing"}: the number format cuts it`);
      if (!ways.length) return say("hard", where, became);
      // "0903123456" thành 903123456, mã 17 chữ số bị làm tròn: mất chữ số thật, tên cột nói gì cũng vậy. "02" ở cột số lượng thì không mất gì.
      const digits = a.text.replace(/\D/g, "");
      const dropped = /^\s*0\d+\s*$/.test(a.text) && !new RegExp(`0{${digits.length}}`).test(now) && (digits.length > 5 || !(MONEY.test(above(s0, a)) || AMOUNT.test(above(s0, a))));
      if (!b1.isDate(b) && (dropped || (/^\s*\d{16,}\s*$/.test(a.text) && digits !== String(BigInt(Math.round(b.num)))))) return say("hard", where, `${became}: ${dropped ? "the zeros in front are gone" : "Excel keeps 15 digits of a number, and this one had more"}, so keep it as text`);
      const words = `${above(s0, a)} ${above(s1, b)} ${now}`;
      const unit = (a.text.match(/[$€£¥₫]|\p{L}+/gu) ?? []).filter((w) => !words.toLowerCase().includes(w.toLowerCase()) && !b1.isDate(b));
      if (unit.some((w) => !/^(₫|đ|vnđ|vnd|đồng)$/iu.test(w))) return say("hard", where, `${became}, and ${quote(unit.join(" "), 24)} is not shown any more: put it in the number format or in the column heading`);
      if (CODE.test(above(s0, a)) && !b1.isDate(b)) say(/[#0],[#0]/.test(now) ? "hard" : "soft", where, `${became} in a column of codes: a code is text, and as a number it takes separators and loses zeros in front`);
      const sides = ways.map((as) => leans(a, as, b0, s0));
      const key = `${s0.index}#${a.col}`;
      const group = converted.get(key) ?? { sheet: s0, cells: [] };
      group.cells.push(a);
      converted.set(key, group);
      // "(3)", "500.000-": số âm, mà cũng có thể là số thứ tự, dấu gạch ngang.
      const vague = /^\s*\(\d{1,3}\)\s*$|\d\s*[-−–]\s*$/.test(a.text);
      if (sides.includes("yes") && !vague) return void tally.typed++;
      if (sides.includes("no")) return say("hard", where, `${became}, but the rest of its column is written the other way round`);
      if (MONEY.test(above(s0, a)) && !b1.isDate(b) && Math.abs(b.num) < 1000 && /\d[.,]\d{3}(?!\d)/.test(a.text)) return say("hard", where, `${became}: an amount written that way is normally in thousands. Ask whoever knows the data`);
      return void tally.either.push(`${where} ${became}`);
    }
    if (a.num !== undefined && b.text !== undefined) return say("hard", where, `the number ${shows(b0, a)} is now the text ${shows(b1, b)}: SUM skips it`);
    if (a.text !== undefined && b.text !== undefined) return differ(where, a.text, b.text);
    const raw = (c: Cell): string => c.error ?? c.node.at("s:v")?.text ?? "";
    if (raw(a) !== raw(b)) say("hard", where, `${raw(a) || "a blank"} became ${raw(b) || shows(b1, b)}`);
  }
  /** Hàng, cột đang hiện mà thành ẩn là người đọc mất nó; đang ẩn mà hiện ra là lộ thứ người viết đã giấu (giá vốn chẳng hạn). */
  function hiddenLines(a: Sheet, b: Sheet, to: Shift, where: string): void {
    const on = (v: string | undefined): boolean => /^(1|true)$/.test(v ?? "0");
    const rows = (s: Sheet): Set<number> => new Set((s.root.at("s:sheetData")?.each("s:row") ?? []).filter((r) => on(r.attr("hidden"))).map((r) => Number(r.attr("r"))));
    const cols = (s: Sheet): Set<number> => new Set((s.root.at("s:cols")?.each("s:col") ?? []).filter((c) => on(c.attr("hidden"))).flatMap((c) => Array.from({ length: Math.min(200, Number(c.attr("max")) - Number(c.attr("min")) + 1) }, (_, i) => Number(c.attr("min")) + i)));
    for (const [kind, p, q, list, move, name] of [["row", rows(a), rows(b), a.rows, to.row, String], ["column", cols(a), cols(b), [...new Set(a.cells.map((c) => c.col))], to.col, colName]] as const) {
      const now = list.filter((i) => !p.has(i) && q.has(move(i))).map((i) => name(move(i)));
      const open = list.filter((i) => p.has(i) && !q.has(move(i))).map((i) => name(move(i)));
      if (now.length) say("hard", where, `${count(now.length, kind)} with content now hidden: ${places(now, 6)}`);
      if (open.length) say("hard", where, `${count(open.length, kind)} hidden in the original and visible now: ${places(open, 6)}`);
    }
    if (a.hidden !== b.hidden) say("hard", where, a.hidden ? "a sheet hidden in the original is visible now" : "the sheet is now hidden");
  }

  /** Trên slide, con số chỉ có nghĩa cạnh nhãn của nó: hai đoạn trong một khung đổi thứ tự, hay con số sang ở chung khung với nhãn khác, thì phải có người xem. */
  function apart(p: Piece[], q: Piece[], match: ReadonlyMap<number, number>): void {
    const shapes = new Map<string, Array<[number, number]>>();
    for (const [i, j] of [...match].sort((u, v) => u[0] - v[0])) into(shapes, p[i]!.where, [i, j]);
    const mates = new Map<string, number[]>();
    q.forEach((x, j) => into(mates, x.where, j));
    for (const list of shapes.values()) {
      const mine = new Set(list.map(([, j]) => j));
      list.forEach(([i, j], k) => {
        if (list.length < 2 || !/\d/.test(p[i]!.text)) return;
        const others = mates.get(q[j]!.where)!.filter((x) => x !== j);
        const back = k > 0 && q[list[k - 1]![1]]!.where === q[j]!.where && list[k - 1]![1] > j;
        if (back || (others.length > 0 && !others.some((x) => mine.has(x)))) tally.moved.push(`${quote(p[i]!.text, 32)}, no longer after the text it stood with in ${p[i]!.where}`);
      });
    }
  }

  // Cả hàng không còn ở chỗ cũ: tìm nguyên hàng đó ở chỗ khác, kể cả ở bảng khác. Từng ô lẻ thì tìm trong cùng bảng, vì số ở nhầm hàng là sai nghĩa.
  const freeRows = new Map<string, Spot[]>();
  for (const g of gridsB) {
    const byRow = new Map<number, Spot[]>();
    for (const s of g.spots) if (!claimed.has(s)) into(byRow, s.r, s);
    for (const spots of byRow.values()) freeRows.set(spots.map((s) => keyOf(s.text)).join("|"), spots);
  }
  /** Ô chưa ứng với ô nào của bản gốc, theo nội dung. */
  const loose = new Map<Grid, Map<string, Spot[]>>();
  const goneRows = new Map<Grid, Spot[][]>();
  for (const { g, spots, all } of lostRows) {
    const whole = freeRows.get(spots.map((s) => keyOf(s.text)).join("|"));
    if (whole && spots.length > 1 && whole.every((s) => !claimed.has(s))) {
      for (const s of whole) claimed.add(s);
      tally.moved.push(`a row of ${g.where} (${quote(spots[0]!.text, 32)})`);
      continue;
    }
    if (all) {
      into(goneRows, g, spots);
      continue;
    }
    const b = pairs.get(g)!;
    let free = loose.get(b);
    if (!free) {
      loose.set(b, (free = new Map()));
      for (let i = b.spots.length; i--; ) into(free, keyOf(b.spots[i]!.text), b.spots[i]!);
    }
    for (const s of spots) {
      const list = s.cell?.formula === undefined ? free.get(keyOf(s.text)) : undefined;
      let t = list?.pop();
      while (t && claimed.has(t)) t = list!.pop();
      if (t) {
        claimed.add(t);
        say("hard", b.place(t.r, t.c), `${quote(s.text, 60)} is no longer next to the values it stood with (${g.place(s.r, s.c)} in the original)`);
      } else if (!s.cell && /\p{L}{2}/u.test(s.text)) strayA.push({ where: g.place(s.r, s.c), area: g.area, text: s.text, mark: "", auto: false });
      else say("hard", b.where, `${s.cell?.formula !== undefined ? `the formula =${snippet(s.cell.formula!, 60)}` : quote(s.text, 60)} is gone (${g.place(s.r, s.c)} in the original)`);
    }
  }
  for (const [g, list] of goneRows) {
    const say1 = (from: Spot[][]): void => {
      const [p, q] = [from[0]![0]!.r, from.at(-1)![0]!.r];
      say("hard", pairs.get(g)!.where, `${p === q ? `row ${p} of the original is` : `rows ${p} to ${q} of the original are`} gone: ${places(from[0]!.map((s) => (s.cell!.formula !== undefined ? `=${snippet(s.cell!.formula, 32)}` : plainly(x.book!, s.cell!, 32))), 4)}${p === q ? "" : ", …"}`);
    };
    const run: Spot[][] = [];
    for (const spots of list.sort((x, y) => x[0]!.r - y[0]!.r)) {
      if (run.length && spots[0]!.r > run.at(-1)![0]!.r + 1) say1(run.splice(0));
      run.push(spots);
    }
    if (run.length) say1(run);
  }
  for (const g of gridsB) if ([...pairs.values()].includes(g)) strayB.set(g, g.spots.filter((s) => !claimed.has(s)));
  if (x.book) {
    for (const g of gridsA) if (!pairs.has(g) && g.spots.length) say("hard", "workbook", `the sheet ${quote(g.where)} (${count(g.spots.length, "cell")}) is gone`);
    for (const [a, b] of pairs) if (a.where !== b.where) tally.moved.push(`the sheet ${quote(a.where, 32)}, now named ${quote(b.where, 32)}`);
    for (const g of gridsB) for (const s of strayB.get(g) ?? g.spots) tally.added.push(`${g.place(s.r, s.c)} ${s.cell?.formula !== undefined ? `=${snippet(s.cell.formula, 32)}` : quote(s.text, 40)}`);
  }

  // ---- Chữ ngoài bảng ----
  const cellsOf = (g: Grid, spots: Spot[]): Piece[] => spots.map((s) => ({ where: g.place(s.r, s.c), area: g.area, text: s.text, mark: "", auto: false }));
  const flat = (c: Content, mine: (g: Grid) => Piece[]): Piece[] => (c.book ? [] : c.flow.flatMap((f) => (isGrid(f) ? mine(f) : [f])));
  const a = flat(x, (g) => (pairs.has(g) ? strayA.filter((p) => p.where.startsWith(`${g.where},`)) : cellsOf(g, g.spots)));
  const b = flat(y, (g) => cellsOf(g, strayB.get(g) ?? g.spots));
  const [ka, kb] = [a, b].map((l) => l.map((p) => keyOf(p.text))) as [string[], string[]];
  const match = new Map(lcs(ka, kb, 2500) ?? []);
  const taken = new Set(match.values());
  const waiting = new Map<string, number[]>();
  kb.forEach((k, j) => { if (!taken.has(j)) into(waiting, k, j); });
  ka.forEach((k, i) => {
    const list = match.has(i) ? undefined : waiting.get(k);
    if (!list?.length) return;
    const j = list.splice(Math.max(0, list.findIndex((n) => b[n]!.area === a[i]!.area)), 1)[0]!;
    match.set(i, j);
    taken.add(j);
    // Trên slide, thứ tự các khung trong tệp là chuyện chồng lớp, không phải thứ tự đọc.
    if (old.kind !== "pptx" || a[i]!.area !== b[j]!.area) tally.moved.push(`${quote(a[i]!.text, 40)} from ${a[i]!.where} to ${b[j]!.where}`);
  });
  for (const [i, j] of match) {
    same(a[i]!.text, b[j]!.text);
    const [p, q] = [a[i]!, b[j]!];
    // PowerPoint lấy số tự động từ trang chủ, đọc riêng slide thì không biết: ở đó chỉ xét khi cả hai bên cùng gõ tay.
    if (p.mark && q.mark ? tidy(p.mark) !== tidy(q.mark) : p.mark ? !q.auto && old.kind === "docx" : p.auto && !q.auto && !q.mark) {
      const what = `${quote(`${p.mark} ${p.text}`, 40)}${q.mark ? ` is now ${quote(q.mark)}` : ""}`;
      // "Điều 5." là tên mà chỗ khác, văn bản khác gọi tới: mất hay đổi là đổi nội dung.
      if (/\p{L}{2}/u.test(p.mark)) say("hard", q.where, q.mark ? what : `${what} lost the ${quote(p.mark)} in front`);
      else tally.unmarked.push(what);
    }
  }
  if (old.kind === "pptx") apart(a, b, match);
  // Chân trang gõ ở từng slide dời lên trang chủ, số trang gõ tay thành số tự động, mục lục gõ tay thành mục lục thật: người đọc vẫn thấy đủ.
  const toc = y.things.some((t) => t.kind === "table of contents") && !x.things.some((t) => t.kind === "table of contents") ? new Set(kb) : undefined;
  const elsewhere = (p: Piece): boolean => {
    const text = p.text.trim();
    if (y.lines?.has(text.toLowerCase().replace(/\s+/g, " "))) return true;
    if (y.numbered?.has(p.area) && p.area === `slide ${text.replace(/^(trang|page|slide)\s+/iu, "")}`) return true;
    const entry = toc && /^(.*?\S)\s*(?:[.…_]{3,}\s*|\s)\d{1,4}$/u.exec(`${p.mark} ${text}`.trim())?.[1];
    return !!entry && (toc.has(keyOf(entry)) || toc.has(keyOf(entry.replace(/^\S+\s+/, ""))));
  };
  const [restA, restB] = [a.filter((p, i) => !match.has(i) && !(elsewhere(p) && ++tally.elsewhere)), b.filter((_, j) => !taken.has(j))];
  const gone = [...(x.lines ?? [])].filter(([k]) => !y.lines?.has(k) && !y.flow.some((p) => !isGrid(p) && p.text.trim().toLowerCase().replace(/\s+/g, " ") === k)).map(([, text]) => quote(text, 48));
  const logos = [...(x.backdrop ?? [])].filter((k) => !y.backdrop?.has(k) && !y.things.some((t) => t.key === k)).length;
  if (gone.length || logos) say("soft", "slide master", `no longer behind the slides: ${[...(logos ? [count(logos, "picture")] : []), ...gone.slice(0, 4)].join(", ")}${gone.length > 4 ? ` and ${gone.length - 4} more` : ""}. Right when the design was meant to change`);
  for (const c of restA.length || restB.length ? diffPieces(restA.map((p) => p.text), restB.map((p) => p.text)) : []) {
    const was = c.old === undefined ? undefined : `${restA[c.old]!.where} of the original`;
    const here = c.now === undefined ? undefined : restB[c.now]!.where;
    if (c.weight === "changed") say("hard", here ?? was ?? "text", c.show);
    else if (c.weight === "lost") say("hard", was!, `gone: ${c.show}`);
    else (c.weight === "minor" ? tally.minor : tally.added).push(c.weight === "minor" ? c.show : `${c.show} (${here})`);
  }

  // ---- Hình, biểu đồ, liên kết, bình luận… ----
  for (const kind of new Set([...x.things, ...y.things].map((t) => t.kind))) {
    const [p, q] = [x, y].map((c) => c.things.filter((t) => t.kind === kind)) as [Thing[], Thing[]];
    const left = new Map<string, Thing[]>();
    for (const t of q) into(left, t.key, t);
    const gone = p.filter((t) => !left.get(t.key)?.pop() && !(kind === "picture" && y.backdrop?.has(t.key)));
    const extra = [...left.values()].flat();
    const it = (n: number): string => count(n, kind, kind === "table of contents" ? "tables of contents" : undefined);
    if (gone.length) {
      const swapped = extra.length ? `; ${it(extra.length)} not in the original: ${places(extra.map((t) => t.say), 3)}${kind === "picture" ? ". A picture that was only resized or compressed looks like this too: say so" : kind === "chart" ? ". A chart whose numbers changed looks like this too" : ""}` : "";
      say(gone[0]!.soft ? "soft" : "hard", "document", `${gone.length} of ${it(p.length)} gone: ${places(gone.map((t) => t.say), 4)}${swapped}`);
    } else if (extra.length) {
      if (extra[0]!.strict) say("hard", "document", `${it(extra.length)} not in the original: ${places(extra.map((t) => t.say), 4)}`);
      else tally.added.push(`${it(extra.length)} (${places(extra.map((t) => t.say), 2)})`);
    }
  }

  // ---- Gộp những chỗ nhẹ ----
  const group = (list: string[], what: string): void => void (list.length && say("soft", "document", `${what}: ${places(list, 4)}`));
  group(tally.added, `${count(tally.added.length, "addition")} the original does not have`);
  group(tally.moved, `${count(tally.moved.length, "thing")} moved`);
  group(tally.minor, `punctuation or spacing changed in ${count(tally.minor.length, "place")}`);
  group(tally.capitals, `capitals changed in ${count(tally.capitals.length, "place")}`);
  group(tally.unmarked, `${count(tally.unmarked.length, "paragraph")} lost or changed the number in front, which other text may refer to`);
  group(tally.either, `${count(tally.either.length, "value")} that can be read two ways now ${tally.either.length === 1 ? "has" : "have"} one meaning, so ask whoever knows the data`);
  for (const g of converted.values()) {
    const by = typedBy(x.book!, g.sheet, g.cells);
    if (by) say("soft", `${g.sheet.name}!${colName(g.cells[0]!.col)}`, `${count(g.cells.length, "text value is a number", "text values are numbers")} now, and ${by} may have depended on the text: compare its result with the original`);
  }
  group(tally.zeros, `${count(tally.zeros.length, "zero")} shown another way`);
  group(tally.rounded, `${count(tally.rounded.length, "number is", "numbers are")} the same but shown with fewer digits`);
  group(tally.results, `${count(tally.results.length, "formula gives", "formulas give")} another result than in the original`);
  group(tally.computed, `${count(tally.computed.length, "typed value")} now calculated`);
  const notes = [`kept: compared ${sizeOf(x) || "an empty file"}`];
  if (tally.regrouped) notes.push(`kept: ${count(tally.regrouped, "text")} with a number written another way, same digits`);
  if (tally.elsewhere) notes.push(`kept: ${count(tally.elsewhere, "typed line")} now made by the slide master, a slide number or a table of contents`);
  if (tally.units) notes.push(`kept: ${count(tally.units, "unit")} moved from the cells to the column heading`);
  if (tally.typed) notes.push(`kept: ${count(tally.typed, "cell")} went from text to a number or a date, same digits`);
  return { findings, notes };
}
