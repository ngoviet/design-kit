/**
 * Đọc số và ngày bị lưu thành chữ trong Excel. "1.234" là một nghìn hai trăm ba mươi tư ở Việt Nam và một phẩy hai ở Mỹ, "03/04/2026" cũng hai nghĩa: chỉ đổi khi
 * chính ô đó, hay các ô khác trong cùng cột, cho biết đang theo lối nào; còn lại để người hiểu dữ liệu quyết.
 */
/** Dấu thập phân đã dùng để đọc một số ("" khi số không có dấu nào phải chọn), hay thứ tự ngày tháng. Bước so cuối đọc lại ô gốc đúng theo lối này. */
export type ReadAs = "" | "," | "." | "dmy" | "mdy" | "ymd";
export interface Reading {
  value: number;
  /** Mã định dạng số giữ đúng dáng cũ. */
  format: string;
  as: ReadAs;
  /** Hai nghĩa, và nghĩa này có được nhờ thứ ở ngoài con số: ô khác trong cột, đơn vị, hay lời của người dùng. */
  chosen: boolean;
}

interface NumberShape {
  kind: "number";
  sign: 1 | -1;
  int: string;
  frac: string;
  vote: "," | "." | undefined;
  /** Ba chữ số sau dấu: hàng nghìn hay số lẻ đều viết như vậy. */
  unsure: boolean;
  /** "(3)", "500.000-": số âm, mà cũng có thể là số thứ tự, dấu gạch ngang. Chỉ người đọc mới biết. */
  doubt: boolean;
  grouped: boolean;
  /** Hàng nghìn tách bằng dấu cách: số tài khoản, số thẻ cũng viết như vậy. */
  spaced: boolean;
  percent: boolean;
  /** Đơn vị tiền đứng trước, đứng sau, đúng như đang viết. */
  before: string;
  after: string;
}
interface DateShape {
  kind: "date";
  d: number;
  m: number;
  y: number;
  vote: "dmy" | "mdy" | "ymd" | undefined;
  doubt: boolean;
  sep: string;
  wide: [boolean, boolean];
  shortYear: boolean;
  /** Phần của ngày, và mã định dạng của giờ. */
  time: number;
  clock: string;
}

/** Dấu cách thường, dấu cách không ngắt, dấu cách hẹp không ngắt: nơi khác dùng chúng để tách hàng nghìn. */
const SPACE = /[ \u{a0}\u{202f}]/gu;
const DATE = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})$/;
const YEAR_FIRST = /^(\d{4})([/.-])(\d{1,2})\2(\d{1,2})$/;
// Nhìn lùi ở đầu mỗi mẫu: không có nó thì ô có 32.000 dấu cách bị dò lại từ từng dấu cách một, năm ô mất 33 giây (30/12/2026).
const CLOCK = /(?<![ T])[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const DONG = /(?<!\s)\s*(?:₫|đ|vnđ|vnd|đồng)\.?$/iu;
const MONEY_AFTER = /(?<!\s)\s*(?:[$€£¥]|usd|eur)$/iu;
const MONEY_BEFORE = /^(?:[$€£¥]|usd|eur)\s*/iu;

function dateOf(raw: string): DateShape | undefined {
  const clock = CLOCK.exec(raw);
  const [h, min, sec] = clock ? [Number(clock[1]), Number(clock[2]), Number(clock[3] ?? 0)] : [0, 0, 0];
  if (h > 23 || min > 59 || sec > 59) return undefined;
  const t = clock ? raw.slice(0, clock.index) : raw;
  const rest = { time: (h * 3600 + min * 60 + sec) / 86_400, clock: clock ? ` ${clock[1]!.length > 1 ? "hh" : "h"}:mm${clock[3] ? ":ss" : ""}` : "", kind: "date" } as const;
  const iso = YEAR_FIRST.exec(t);
  if (iso) return { ...rest, y: Number(iso[1]), m: Number(iso[3]), d: Number(iso[4]), vote: "ymd", doubt: false, sep: iso[2]!, wide: [iso[4]!.length > 1, iso[3]!.length > 1], shortYear: false };
  const x = DATE.exec(t);
  if (!x) return undefined;
  const [a, b] = [Number(x[1]), Number(x[3])];
  const shortYear = x[4]!.length === 2;
  // Năm viết hai chữ số: "26/03/25" còn có thể là năm đứng trước, nên không ô nào tự nói được thứ tự.
  if (shortYear && x[2] !== "/") return undefined;
  return { ...rest, d: a, m: b, y: shortYear ? Number(x[4]) + (Number(x[4]) < 50 ? 2000 : 1900) : Number(x[4]), vote: shortYear ? undefined : a > 12 && b <= 12 ? "dmy" : b > 12 && a <= 12 ? "mdy" : undefined, doubt: shortYear, sep: x[2]!, wide: [x[1]!.length > 1, x[3]!.length > 1], shortYear };
}

/** `told`: có người nói cột này là số, nên "02" và "1250000000" cũng đọc được. Từ 16 chữ số thì Excel không giữ nổi, nên không bao giờ đọc. */
function shapeOf(raw: string, told = false): NumberShape | DateShape | undefined {
  let t = raw.trim();
  const date = dateOf(t);
  if (date) return date;
  let after = (DONG.exec(t) ?? MONEY_AFTER.exec(t))?.[0] ?? "";
  t = t.slice(0, t.length - after.length);
  const percent = /(?<!\s)\s*%$/.exec(t);
  if (percent) t = t.slice(0, percent.index);
  const wrapped = /^\((.*)\)$/.exec(t);
  if (wrapped) t = wrapped[1]!;
  const lead = /^[-−–](?=\s*[\d$€£¥])/.exec(t);
  t = t.replace(/^[-−–+]\s*/, "");
  const before = MONEY_BEFORE.exec(t)?.[0] ?? "";
  t = t.slice(before.length);
  if (before && after) return undefined;
  const tail = /[-−–]$/.test(t);
  if (tail) t = t.slice(0, -1);
  if (tail && (lead ?? wrapped)) return undefined;
  t = t.replace(SPACE, " ").trim();
  const spaced = /^\d{1,3}( \d{3})+(?:[.,]\d+)?$/.test(t);
  if (spaced) t = t.replace(/ /g, "");
  // Số 0 đứng đầu, hay dãy chữ số dài liền nhau: mã hàng, điện thoại, mã số thuế, số tài khoản, không phải lượng.
  if (/^\d{16,}$/.test(t) || (!told && (/^0\d/.test(t) || /^\d{10,}$/.test(t)))) return undefined;
  if (after && !/^\s/.test(after)) after = after.trim();
  const plain = /^\d+$/.test(t);
  const base = { kind: "number", sign: lead ?? wrapped ?? (tail || undefined) ? -1 : 1, percent: !!percent, before, after, grouped: spaced, spaced, unsure: false, doubt: tail || (!!wrapped && plain && !spaced) } as const;
  if (plain) return { ...base, int: t, frac: "", vote: undefined };
  const both = /^(\d{1,3}([.,])\d{3}(?:\2\d{3})*)([.,])(\d+)$/.exec(t);
  if (both && both[2] !== both[3]) return { ...base, int: both[1]!.replace(/[.,]/g, ""), frac: both[4]!, vote: both[3] as "," | ".", grouped: true };
  const groups = /^\d{1,3}([.,])\d{3}(?:\1\d{3})+$/.exec(t);
  if (groups) return { ...base, int: t.replace(/[.,]/g, ""), frac: "", vote: groups[1] === "." ? "," : ".", grouped: true };
  const one = /^(\d+)([.,])(\d+)$/.exec(t);
  if (!one) return undefined;
  // "0,125" chỉ có thể là số lẻ: không ai viết hàng nghìn bắt đầu bằng số 0.
  const unsure = one[3]!.length === 3 && one[1]!.length <= 3 && one[1] !== "0";
  return { ...base, int: one[1]!, frac: one[3]!, vote: unsure ? undefined : (one[2] as "," | "."), unsure };
}

/** Chữ này trông như số hay ngày (chưa nói đọc được chắc chắn). */
export const looksNumeric = (s: string): boolean => shapeOf(s) !== undefined;
/** Toàn chữ số mà chưa chắc là con số: "02" có thể là mã, "1250000000" có thể là số tài khoản hay một tỷ hai trăm năm mươi triệu. */
export const bareDigits = (s: string): boolean => /^\s*\d{2,}\s*$/.test(s) && !looksNumeric(s);
/** Con số tách hàng nghìn bằng dấu cách. */
export const spacedDigits = (s: string): boolean => {
  const x = shapeOf(s);
  return x?.kind === "number" && x.spaced;
};

/** Dấu thập phân và thứ tự ngày tháng mà các ô chữ này đang theo; undefined khi không ô nào nói rõ, hay chúng cãi nhau. */
export interface Habit {
  decimal: "," | "." | undefined;
  day: "dmy" | "mdy" | undefined;
  /** Có ô chắc chắn là số lẻ mà viết đúng ba chữ số sau dấu: khi đó "1.250" đọc thành 1,25 mới hợp lối viết của cột. */
  three: boolean;
}
export function habitOf(texts: string[]): Habit & { clash: boolean } {
  const dec = new Set<string>();
  const day = new Set<string>();
  let three = false;
  for (const s of texts.map((t) => shapeOf(t))) {
    if (s?.kind === "number" && s.vote) {
      dec.add(s.vote);
      three ||= s.frac.length === 3;
    }
    if (s?.kind === "date" && s.vote && s.vote !== "ymd") day.add(s.vote);
  }
  return { decimal: dec.size === 1 ? ([...dec][0] as "," | ".") : undefined, day: day.size === 1 ? ([...day][0] as "dmy" | "mdy") : undefined, three, clash: dec.size > 1 || day.size > 1 };
}

/** Số ngày kiểu Excel; undefined khi ngày không có thật (31/02). */
function serial(y: number, m: number, d: number, from1904: boolean): number | undefined {
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  if (back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d || y < 1901 || y > 2199) return undefined;
  return Math.round((t - Date.UTC(1899, 11, 30)) / 86_400_000) - (from1904 ? 1462 : 0);
}

/** Ngày kiểu Excel viết ra không thể hiểu hai cách: "1 Nov 2026". */
export const sayDate = (value: number, from1904: boolean): string => {
  const d = new Date(Date.UTC(1899, 11, 30) + (value + (from1904 ? 1462 : 0)) * 86_400_000);
  return `${d.getUTCDate()} ${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

/**
 * Đọc một ô chữ theo thói quen đã biết; undefined khi còn hai cách hiểu. `thousands`: tiền đồng không có số lẻ, nên ba chữ số sau dấu là hàng nghìn.
 * `told`: có người hiểu dữ liệu đã nói cách đọc, hay chỉ đọc để tính thử chứ không ghi lại.
 */
export function readNumber(raw: string, habit: Omit<Habit, "three"> & { three?: boolean }, opts: { thousands: boolean; from1904: boolean; told?: boolean }): Reading | undefined {
  const s = shapeOf(raw, !!opts.told);
  if (!s || (s.doubt && !opts.told)) return undefined;
  if (s.kind === "date") {
    const order = s.vote ?? habit.day;
    if (!order) return undefined;
    const day = order === "mdy" ? serial(s.y, s.d, s.m, opts.from1904) : serial(s.y, s.m, s.d, opts.from1904);
    if (day === undefined) return undefined;
    // Hiện lại đúng chữ đang có: thứ tự, dấu ngăn, số 0 đứng đầu, giờ.
    const [x, y] = (order === "mdy" ? ["m", "d"] : ["d", "m"]).map((c, i) => (s.wide[i] ? c + c : c)) as [string, string];
    const year = s.shortYear ? "yy" : "yyyy";
    return { value: s.time ? Number((day + s.time).toPrecision(15)) : day, format: (order === "ymd" ? [year, y, x] : [x, y, year]).join(s.sep) + s.clock, as: order, chosen: !s.vote };
  }
  let { int, frac, grouped } = s;
  let as: ReadAs = s.vote ?? "";
  if (s.unsure) {
    const mark = /[.,]/.exec(raw)![0] as "," | ".";
    const thousand = habit.decimal ? habit.decimal !== mark : opts.thousands || DONG.test(raw.trim()) ? true : undefined;
    // Cột chỉ có "12.5" mà gặp "1.250": không ai viết 1,25 thành ba chữ số lẻ ở riêng một ô.
    if (thousand === undefined || (!thousand && !opts.told && habit.three === false)) return undefined;
    if (thousand) [int, frac, grouped] = [int + frac, "", true];
    as = (mark === ".") === thousand ? "," : ".";
  } else if (s.vote && habit.decimal && s.vote !== habit.decimal) return undefined;
  const whole = Number(`${int}${frac ? `.${frac}` : ""}`) * s.sign;
  const zeros = frac ? `.${"0".repeat(frac.length)}` : "";
  // Số viết liền thì vẫn viết liền: ô chỉ đổi từ chữ sang số, không đổi dáng.
  const unit = (text: string): string => (text ? `${/^\s/.test(text) ? " " : ""}"${text.trimStart()}"` : "");
  const code = `${unit(s.before)}${grouped ? "#,##0" : "0"}${zeros}${s.percent ? "%" : ""}${unit(s.after)}`;
  return { value: s.percent ? Number((whole / 100).toPrecision(15)) : whole, format: code === "0" ? "General" : code, as, chosen: s.unsure || s.doubt };
}
