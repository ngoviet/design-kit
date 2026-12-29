import { colName, colNumber } from "./sheet.js";

/**
 * Một công thức đọc từng ô của nó theo lối nào. Ô chữ "1.250.000" đổi thành số thì tổng chỉ đúng hơn, nhưng VLOOKUP dò theo chữ, phép so với một chữ khác, hay
 * SUBSTITUTE thì ra kết quả khác. Bộ đọc này kể những chỗ chắc chắn vô hại; chỗ nào nó không hiểu đều tính là đọc theo kiểu của ô.
 */
export type How =
  /** Tính theo giá trị: ô thành số thì kết quả chỉ đúng hơn. */
  | "value"
  /** Đưa nguyên ô ra làm kết quả: ô đổi kiểu thì kết quả cũng đổi kiểu, nên phải xem tiếp ai đọc ô công thức này. */
  | "pass"
  /** Kết quả dựa vào việc ô là chữ, hay không chắc. */
  | "type";
export interface Use {
  /** Tên trang tính viết trước dấu "!"; "T1:T3" là mọi trang từ T1 tới T3. */
  on?: string;
  /** Địa chỉ ô, vùng. */
  ref?: string;
  /** Tên đã đặt, hay tên bảng. */
  name?: string;
  /** Phần trong ngoặc vuông của bảng: "[Đơn giá]", "[@[Số lượng]]". */
  part?: string;
  /** Vùng chỉ lúc tính mới biết (INDIRECT, OFFSET). */
  anywhere?: true;
  /** Bảng tra của VLOOKUP, HLOOKUP: chỉ cột (hàng) dò, hay chỉ phần còn lại. */
  slice?: "key-col" | "key-row" | "rest-col" | "rest-row";
  how: How;
}

const SHEET = "(?:'((?:[^']|'')+)'|([\\p{L}\\p{N}_.]+(?::[\\p{L}\\p{N}_.]+)?))!";
const CELL = "\\$?[A-Z]{1,3}\\$?\\d{1,7}";
const BRACKET = "\\[(?:[^\\[\\]']|'.|\\[(?:[^\\[\\]']|'.)*\\])*\\]";
const TOKEN = new RegExp(
  [
    `(?<text>"(?:[^"]|"")*")`,
    `(?:${SHEET})?(?<ref>${CELL}(?::${CELL})?|\\$?[A-Z]{1,3}:\\$?[A-Z]{1,3}|\\$?\\d{1,7}:\\$?\\d{1,7})(?![\\p{L}\\p{N}_(.\\[!])`,
    `(?<call>[\\p{L}_][\\p{L}\\p{N}_.]*)\\(`,
    `(?<num>\\d+(?:\\.\\d*)?(?:E[+-]?\\d+)?|\\.\\d+)(?![\\p{L}_])`,
    `(?<fault>#[A-Z][A-Z0-9/]*[!?]?)`,
    `(?:${SHEET})?(?:(?<name>[\\p{L}_\\\\][\\p{L}\\p{N}_.\\\\?]*)(?<part>${BRACKET})?|(?<own>${BRACKET}))`,
    "(?<op><>|<=|>=|[-+*/^&=<>%(),;:])",
    "(?<list>\\{[^}]*\\})",
    "(?<skip>[\\s@]+)",
  ].join("|"),
  "uy",
);

/** Mọi đối số đều được tính theo giá trị, và kết quả là số. */
const NUMERIC = new Set("SUM SUBTOTAL AGGREGATE AVERAGE MIN MAX PRODUCT SUMPRODUCT COUNT COUNTA COUNTBLANK ROUND ROUNDUP ROUNDDOWN MROUND CEILING CEILING.MATH FLOOR FLOOR.MATH INT TRUNC ABS SIGN SQRT POWER MOD QUOTIENT MEDIAN LARGE SMALL RANK RANK.EQ RANK.AVG STDEV STDEV.S STDEV.P VAR VAR.S VAR.P VALUE N DAY MONTH YEAR WEEKDAY WEEKNUM DATE EOMONTH EDATE DATEDIF DAYS NETWORKDAYS WORKDAY ISBLANK ROW ROWS COLUMN COLUMNS PMT".split(" "));
const FROM_SECOND = new Set(["IFS", "SUMIFS", "AVERAGEIFS", "MAXIFS", "MINIFS"]);
/** Đối số thứ `i` của hàm được đọc theo lối nào; "keep" là đưa nguyên ra làm kết quả của hàm. */
function role(fn: string, i: number): How | "keep" | "table" {
  if (NUMERIC.has(fn)) return "value";
  if (fn === "IF") return i ? "keep" : "type";
  if (fn === "IFS") return i % 2 ? "keep" : "type";
  if (fn === "IFERROR" || fn === "IFNA" || fn === "XLOOKUP" || fn === "LOOKUP") return fn.startsWith("IF") || i > 1 ? "keep" : "type";
  if (fn === "CHOOSE" || fn === "INDEX") return (fn === "INDEX") === (i === 0) ? "keep" : "value";
  if (fn === "SUMIF" || fn === "AVERAGEIF") return i === 2 ? "value" : "type";
  if (FROM_SECOND.has(fn)) return i ? "type" : "value";
  if (fn === "VLOOKUP" || fn === "HLOOKUP") return i === 1 ? "table" : i ? "value" : "type";
  return fn === "OFFSET" ? "value" : "type";
}
const COUNTS = new Set(["SUMIF", "AVERAGEIF", "SUMIFS", "AVERAGEIFS", "MAXIFS", "MINIFS", "COUNTIF", "COUNTIFS", "AND", "OR", "NOT", "MATCH", "XMATCH", "ISNUMBER", "ISTEXT", "LEN"]);

/** Một mẩu của công thức: các địa chỉ đứng trần trong đó còn chờ biết bị đọc theo lối nào. */
interface Bit {
  wait: Use[];
  /** Chắc chắn cho ra số hay lôgic. */
  number?: boolean;
  /** Chữ rỗng "". */
  empty?: boolean;
}
interface Frame {
  fn: string | undefined;
  args: Bit[];
  items: Array<Bit | string>;
}
const split = (items: Array<Bit | string>, at: RegExp): Array<Array<Bit | string>> => {
  const out: Array<Array<Bit | string>> = [[]];
  for (const x of items) if (typeof x === "string" && at.test(x)) out.push([]);
  else out.at(-1)!.push(x);
  return out;
};

/** Mọi chỗ một công thức đọc; undefined khi không hiểu cách viết của nó. */
export function usesOf(formula: string): Use[] | undefined {
  const out: Use[] = [];
  const mark = (b: Bit, how: How): void => {
    for (const u of b.wait) out.push({ ...u, how });
  };
  /** Cộng trừ nhân chia biến chữ thành số trước khi tính. Dấu cộng đứng đầu thì không: "=+B2" đưa nguyên B2 ra. */
  const math = (items: Array<Bit | string>): Bit => {
    const list = items[0] === "+" ? items.slice(1) : items;
    const bits = list.filter((x): x is Bit => typeof x !== "string");
    const ops = list.length > bits.length;
    if (!ops && bits.length < 2) return bits[0] ?? { wait: [] };
    const plain = !list.includes(":") && ops;
    for (const b of bits) mark(b, plain ? "value" : "type");
    return { wait: [], number: plain };
  };
  const joined = (items: Array<Bit | string>): Bit => {
    const bits = split(items, /^&$/).map(math);
    if (bits.length === 1) return bits[0]!;
    for (const b of bits) mark(b, "type");
    return { wait: [] };
  };
  const settle = (items: Array<Bit | string>): Bit => {
    const sides = split(items, /^(=|<>|<|>|<=|>=)$/).map(joined);
    if (sides.length === 1) return sides[0]!;
    // So với một con số, hay hỏi ô có trống không, thì ô là số chỉ làm phép so đúng hơn; so với chữ hay với ô khác thì không biết được.
    sides.forEach((s, i) => mark(s, [sides[i - 1], sides[i + 1]].every((x) => !x || x.number || x.empty) ? "value" : "type"));
    return { wait: [], number: true };
  };
  const close = (f: Frame): Bit => {
    const fn = f.fn!;
    const wait: Use[] = [];
    f.args.forEach((a, i) => {
      const how = role(fn, i);
      if (how === "keep") wait.push(...a.wait);
      else if (how === "table") {
        const line = fn === "VLOOKUP" ? "col" : "row";
        out.push(...a.wait.map((u): Use => ({ ...u, slice: `key-${line}`, how: "type" })));
        wait.push(...a.wait.map((u): Use => ({ ...u, slice: `rest-${line}` })));
      } else mark(a, how);
    });
    if (fn === "INDIRECT" || fn === "OFFSET") wait.push({ anywhere: true, how: "type" });
    return { wait, number: NUMERIC.has(fn) || COUNTS.has(fn) };
  };
  const stack: Frame[] = [{ fn: undefined, args: [], items: [] }];
  for (let at = 0; at < formula.length; at = TOKEN.lastIndex) {
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(formula);
    if (!m) return undefined;
    const g = m.groups!;
    const top = stack.at(-1)!;
    const on = (m[2] ?? m[8])?.replace(/''/g, "'") ?? m[3] ?? m[9];
    if (g["text"] !== undefined) top.items.push({ wait: [], empty: g["text"] === '""' });
    else if (g["num"] !== undefined || g["fault"] !== undefined || g["list"] !== undefined) top.items.push({ wait: [], number: g["num"] !== undefined });
    else if (g["ref"] !== undefined) top.items.push({ wait: [{ ...(on === undefined ? {} : { on }), ref: g["ref"], how: "pass" }] });
    else if (g["call"] !== undefined) stack.push({ fn: g["call"].toUpperCase().replace(/^_XLFN\.|^_XLWS\./g, "").replace(/^_XLWS\./, ""), args: [], items: [] });
    else if (g["name"] !== undefined || g["own"] !== undefined) {
      if (/^(TRUE|FALSE)$/i.test(g["name"] ?? "")) top.items.push({ wait: [], number: true });
      else top.items.push({ wait: [{ ...(on === undefined ? {} : { on }), ...(g["name"] === undefined ? {} : { name: g["name"] }), ...((g["part"] ?? g["own"]) === undefined ? {} : { part: g["part"] ?? g["own"]! }), how: "pass" }] });
    } else if (g["op"] === "(") stack.push({ fn: "", args: [], items: [] });
    else if (g["op"] === ")" || ((g["op"] === "," || g["op"] === ";") && top.fn)) {
      if (top.fn === undefined) return undefined;
      top.args.push(settle(top.items));
      top.items = [];
      if (g["op"] !== ")") continue;
      stack.pop();
      stack.at(-1)!.items.push(top.fn ? close(top) : top.args[0]!);
    } else if (g["op"] !== undefined) top.items.push(g["op"] === "," || g["op"] === ";" ? ":" : g["op"]);
  }
  if (stack.length > 1) return undefined;
  mark(settle(stack[0]!.items), "pass");
  return out;
}

const REF = /"(?:[^"]|"")*"|\[[^\]]*\]|(?<![\p{L}\p{N}_.])((?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*(?::[\p{L}_][\p{L}\p{N}_.]*)?)!)?(\$?[A-Z]{1,3}\$?\d{1,7}(?::\$?[A-Z]{1,3}\$?\d{1,7})?|\$?[A-Z]{1,3}:\$?[A-Z]{1,3}|\$?\d{1,7}:\$?\d{1,7})(?![\p{L}\p{N}_(.!])/gu;
/** Viết lại mọi ô mà công thức trỏ tới. `to` nhận trang tính, hàng, cột, và hàng cột đó có dấu $ không. */
export function moveRefs(formula: string, sheet: (name: string | undefined) => string | undefined, to: (name: string | undefined, r: number, c: number, fixed: [boolean, boolean]) => [number, number]): string {
  return formula.replace(REF, (all: string, on: string | undefined, ref: string | undefined) => {
    if (!ref) return all;
    const name = on?.slice(0, -1).replace(/^'|'$/g, "").replace(/''/g, "'");
    const ends = ref.split(":").map((e) => {
      const m = /^(\$?)([A-Z]*)(\$?)(\d*)$/.exec(e)!;
      const [r, c] = to(name, Number(m[4] || 1), m[2] ? colNumber(m[2]) : 1, [m[3] === "$" || (!m[2] && m[1] === "$"), m[1] === "$"]);
      return `${m[2] ? m[1]! + colName(Math.max(1, c)) : ""}${m[4] ? m[3]! + String(Math.max(1, r)) : ""}`;
    });
    const now = sheet(name);
    return `${on ? `'${(now ?? name!).replace(/'/g, "''")}'!` : ""}${ends.join(":")}`;
  });
}
/** Công thức gốc của một dải kéo xuống, dời `down` hàng và `right` cột. */
export const shifted = (formula: string, down: number, right: number): string => moveRefs(formula, (n) => n, (_, r, c, [rowFixed, colFixed]) => [rowFixed ? r : r + down, colFixed ? c : c + right]);
