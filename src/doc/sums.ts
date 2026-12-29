import { habitOf, readNumber } from "./number-text.js";
import { quote } from "./text.js";

/**
 * Phép tính trong một bảng: số lượng × đơn giá = thành tiền, dòng cộng, dòng thuế. Word và PowerPoint không tự tính, nên sửa một số mà quên số kia là chuyện thường,
 * và sai ở báo giá là sai tiền. Không đoán bảng đang tính gì: phép nhân chỉ được nhận khi chính phần lớn các hàng cho thấy nó, rồi mới báo hàng lệch.
 */
export interface SumCell {
  text: string;
  /** Đã biết là số (Excel); để trống thì đọc từ chữ. */
  value?: number;
}
/** Bảng gõ tay của Word, PowerPoint: hàng đầu không có con số nào thì là hàng tiêu đề. */
export function gridFaults(grid: string[][]): string[] {
  const headed = !!grid[0]?.some((t) => t.trim()) && grid[0].every((t) => !/^\d[\d.,\s]*$/.test(t.trim()));
  const rows = headed ? grid.slice(1) : grid;
  return rows.length < 2 ? [] : sumFaults(headed ? grid[0]!.map((t) => t.trim()) : [], rows.map((r) => r.map((text) => (text.trim() ? { text } : undefined))), (i) => `row ${i + (headed ? 2 : 1)}`).map((x) => x.detail);
}
export interface SumFault {
  /** Thứ tự trong các hàng đã đưa vào, từ 0. */
  row: number;
  col: number;
  /** Lệch ở dòng cộng, dòng thuế; không thì lệch ở một phép nhân. */
  total: boolean;
  detail: string;
}

/** Dòng cộng. "Tổng đài", "Tổng kho", "Cộng tác viên" là tên hàng, tên việc, không phải dòng cộng. */
export const TOTAL = /^((tổng(?!\s+(đài|hợp|công ty|kho|thầu|giám|quan|thể|đại lý|cục|lực|phổ))|cộng(?!\s+(hoà|hòa|tác|sự|đồng|hưởng)))|total|sub-?total|grand total|sum)(?!\p{L})/iu;
/** Dòng "tổng" mà không phải tổng của các hàng trên. */
const NET = /(lợi nhuận|lãi|lỗ|còn lại|chênh lệch|còn phải|bình quân|trung bình|profit|balance|due|average)/iu;
/** Đơn giá, tỉ lệ, bình quân: dòng cộng ở cột này không phải tổng của cột. */
const RATE = /(đơn giá|unit price|rate|tỉ lệ|tỷ lệ|%|bình quân|trung bình|average|avg|số dư|còn lại|l[uũ][yỹ] kế|balance|(^|[^\p{L}])tồn(?!\p{L}))/iu;
const AMOUNT = /(tiền|giá|doanh thu|doanh số|chi phí|số lượng|khối lượng|amount|price|total|qty|quantity|revenue|cost|(^|[^\p{L}])(sl|tổng|cộng)(?!\p{L}))/iu;
/** Cột làm thành tiền khác đi so với số lượng × đơn giá. */
const TWIST = /(chiết khấu|giảm|discount|thuế|vat|gtgt|hệ số|phụ phí|phụ cấp|thưởng|khấu trừ|tạm ứng|bảo hiểm|(^|[^\p{L}])ck(?!\p{L}))/iu;
/** Dòng đứng trong bảng mà không phải một món cộng thêm: số mang sang từ kỳ trước, phần "trong đó" đã nằm trong dòng trên. */
const ASIDE = /^[-–+\s]*(trong đó|of which|(số )?(dư|tồn)( kho)? đầu|đầu kỳ|mang sang)(?!\p{L})/iu;
const TAX = /(thuế|vat|gtgt|tax)/iu;
const MORE = /(thuế|vat|gtgt|tax|vận chuyển|giao hàng|lắp đặt|phí|ship|fee)/iu;
const LESS = /(giảm|chiết khấu|khuyến mại|khuyến mãi|discount)/iu;
const MONEY = /(tiền|giá|vnđ|vnd|đồng|₫|doanh thu|doanh số|chi phí|amount|price|total|cost)/iu;

/** Viết một số theo lối của một ô đang có, để người đọc so được bằng mắt. */
function like(v: number, text: string): string {
  const mark = /\d([.,])\d{3}(?!\d)/.exec(text)?.[1];
  return mark ? v.toLocaleString(mark === "." ? "vi-VN" : "en-US", { maximumFractionDigits: 2 }) : String(+v.toFixed(2));
}
/** Bỏ ký hiệu tiền nước ngoài, số 0 đứng đầu của "02 bộ": ở đây chỉ đọc để tính, không ghi lại. */
const bare = (s: string): string => s.trim().replace(/^[-–(]?\s*(?:[$€£¥]|usd|eur)\s*(?=\d)/iu, (m) => m.replace(/[^-–(]/gu, "")).replace(/(?<=\d)\s*(?:[$€£¥]|usd|eur)$/iu, "").replace(/^0+(?=\d)/, "");
const decimals = (v: number): number => String(v).split(".")[1]?.length ?? 0;
/** Hai số bằng nhau khi tính tới việc làm tròn: tới số lẻ đang viết, hay tới trăm, tới nghìn khi phần làm tròn không quá một phần nghìn. */
const near = (want: number, got: number): boolean => {
  const zeros = Number.isInteger(got) && got !== 0 ? Math.min(3, /0*$/.exec(String(Math.abs(got)))![0].length) : 0;
  return Math.abs(want - got) <= Math.max(0.5 * 10 ** -decimals(got), Math.min(0.5 * 10 ** zeros, Math.abs(want) * 0.001)) + 1e-9;
};

/** `row`: tên người đọc gọi một hàng, ví dụ "row 4" với hàng tiêu đề là hàng 1. */
export function sumFaults(head: string[], rows: Array<Array<SumCell | undefined>>, row: (i: number) => string): SumFault[] {
  const cols = Math.max(head.length, 0, ...rows.map((r) => r.length));
  const texts = rows.flatMap((r) => r.flatMap((c) => (c && c.value === undefined ? [bare(c.text)] : [])));
  // Bảng lẫn hai lối viết ("1.900.000" và "2,670,000"): số nào tự nói được thì vẫn đọc được, chỉ số hai nghĩa là phải nhìn tên cột.
  const habit = habitOf(texts);
  // Hàng "…" là chỗ người viết đã rút gọn: không cộng được.
  if (texts.some((t) => /^(…|\.{3,})$/.test(t.trim()))) return [];
  const read = (c: SumCell | undefined, col: number): number | undefined => {
    if (!c || c.value !== undefined) return c?.value;
    const t = bare(c.text);
    if (/^([-–—]|miễn phí|tặng|free)$/iu.test(t)) return 0;
    const opts = { thousands: MONEY.test(head[col] ?? "") || !head[col], from1904: false, told: true };
    // "2 bộ", "10 lít": con số đứng trước đơn vị.
    const got = readNumber(t, habit, opts) ?? (/^\d[\d.,]*\s+\p{L}/u.test(t) ? readNumber(t.replace(/\s+\p{L}.*$/u, ""), habit, opts) : undefined);
    return got && !/y/.test(got.format) ? got.value : undefined;
  };
  const nums = rows.map((r) => Array.from({ length: cols }, (_, c) => read(r[c], c)));
  const label = (i: number): string => rows[i]!.find((c) => c?.text.trim() && /\p{L}{2}/u.test(c.text))?.text.trim() ?? "";
  const total = rows.map((_, i) => TOTAL.test(label(i)));
  const textAt = (i: number, c: number): string => rows[i]![c]?.text.trim() ?? "";
  /** Mức phần trăm viết ở hàng đó: 0,08 với "Thuế GTGT 8%". */
  const percent = (i: number): number | undefined => {
    const m = /(\d+(?:[.,]\d+)?)\s*%/.exec(rows[i]!.map((x) => x?.text ?? "").join(" "))?.[1];
    return m === undefined ? undefined : Number(m.replace(",", ".")) / 100;
  };
  const name = (i: number): string => (label(i) ? ` (${quote(label(i), 32)})` : "");
  const column = (c: number): string => (head[c] ? quote(head[c], 24) : `column ${c + 1}`);
  const numeric = Array.from({ length: cols }, (_, c) => nums.filter((r) => r[c] !== undefined).length > 1);

  // ---- Số lượng × đơn giá ----
  let best: { a: number; b: number; c: number; ok: number[]; bad: number[] } | undefined;
  for (let c = 2; c < cols; c++) for (let b = Math.max(1, c - 8); b < c; b++) for (let a = Math.max(0, c - 9); a < b; a++) {
    if (!numeric[a] || !numeric[b] || !numeric[c]) continue;
    const full = nums.flatMap((r, i) => (!total[i] && r[a] !== undefined && r[b] !== undefined && r[c] !== undefined ? [i] : []));
    const ok = full.filter((i) => near(nums[i]![a]! * nums[i]![b]!, nums[i]![c]!));
    // 1 × giá = giá thì hàng nào cũng đúng, và các hàng giống hệt nhau thì khớp tình cờ: phải có hàng cho thấy đây thật là phép nhân, và ít nhất hai kết quả khác nhau.
    const real = ok.some((i) => nums[i]![c] && nums[i]![a] !== 1 && nums[i]![b] !== 1);
    if (!real || new Set(ok.map((i) => nums[i]![c])).size < 2 || ok.length < full.length * 0.6 || ok.length <= (best?.ok.length ?? 0)) continue;
    const twisted = (i: number): boolean => head.some((h, k) => k !== a && k !== b && k !== c && TWIST.test(h) && (nums[i]![k] !== 0 && !!textAt(i, k)));
    best = { a, b, c, ok, bad: full.filter((i) => !ok.includes(i) && !twisted(i)) };
  }
  const out: SumFault[] = [];
  const wrong = new Map<number, number>();
  if (best) for (const i of best.bad) {
    const { a, b, c } = best;
    const want = nums[i]![a]! * nums[i]![b]!;
    wrong.set(i, want);
    out.push({ row: i, col: c, total: false, detail: `${row(i)}${name(i)}: ${textAt(i, a)} × ${textAt(i, b)} is ${like(want, textAt(i, c))}, but ${column(c)} says ${textAt(i, c)}` });
  }

  // ---- Dòng cộng đầu tiên, rồi thuế và dòng cộng kế sau nó ----
  const sumsOf = (c: number): void => {
    const at = total.findIndex((t, i) => t && nums[i]![c] !== undefined);
    // Hàng tiêu đề thứ hai, dòng tên phần ở đầu bảng: chưa có số nào thì chưa phải dòng hàng.
    const from = nums.findIndex((r) => r[c] !== undefined);
    const above = nums.map((r, i) => ({ i, v: r[c] })).slice(Math.max(0, from), Math.max(0, at));
    const items = above.filter((x): x is { i: number; v: number } => x.v !== undefined && !total[x.i]);
    // Ô chữ ("Liên hệ") giữa các con số: tổng không tính được. "Tổng lợi nhuận", "tổng còn lại" thì không phải phép cộng.
    // Bảng một món: chỉ tin khi chính hàng đó cho thấy số lượng × đơn giá = thành tiền.
    const alone = (i: number): boolean => nums[i]!.some((x, a) => a < c && x !== undefined && x !== 1 && nums[i]!.some((y, k) => k > a && k < c && y !== undefined && y !== 1 && !!nums[i]![c] && near(x * y, nums[i]![c]!)));
    if (at < 0 || !items.length || (items.length < 2 && !alone(items[0]!.i)) || NET.test(label(at)) || above.some((x) => x.v === undefined && textAt(x.i, c))) return;
    const said = nums[at]![c]!;
    const add = (list: number[]): number => list.reduce((x, y) => x + y, 0);
    const slack = 0.5 * (items.length + 1) * 10 ** -Math.max(...[said, ...items.map((x) => x.v)].map(decimals));
    const fits = (want: number): boolean => Math.abs(want - said) <= slack;
    const priced = (x: { i: number }): boolean => !!best && nums[x.i]![best.a] !== undefined && nums[x.i]![best.b] !== undefined;
    // Bảng chia phần: hàng tên phần mang sẵn tổng của phần đó. Hàng giảm giá, chi phí có khi viết số dương mà là trừ đi.
    const sums = [items, items.filter(priced), items.filter((x) => !priced(x))].filter((l) => l.length > 1 || l === items).map((l) => add(l.map((x) => x.v)));
    sums.push(add(items.map((x) => (LESS.test(label(x.i)) ? -Math.abs(x.v) : x.v))));
    const aside = items.findIndex((x) => ASIDE.test(label(x.i)));
    if (aside >= 0) sums.push(add(items.filter((x) => !ASIDE.test(label(x.i))).map((x) => x.v)), add(items.slice(0, aside).map((x) => x.v)));
    // "Tổng cộng (đã gồm VAT 8%)": nói mức thì nhân vào, không nói mức thì không biết mà phán.
    const extra = TAX.test(label(at)) ? 1 : LESS.test(label(at)) ? -1 : 0;
    const share = extra ? percent(at) : undefined;
    const before = /(trước|chưa|excl|before)/iu.test(label(at));
    if (extra && !before && share === undefined) return;
    const ways = share === undefined ? sums : [...sums, ...sums.map((w) => w * (1 + extra * share))];
    if (!ways.some((w) => fits(w) || (share !== undefined && near(w, said)))) {
      const mended = add(items.map((x) => (best?.c === c ? (wrong.get(x.i) ?? x.v) : x.v)));
      if (wrong.size && fits(mended)) {
        for (const f of out) if (f.col === c) f.detail += `. ${quote(label(at), 24)} agrees with ${like(wrong.get(f.row)!, textAt(f.row, c))}`;
      } else out.push({ row: at, col: c, total: true, detail: `${row(at)}: ${quote(label(at), 32)} says ${textAt(at, c)}, but the rows above add up to ${like(sums[0]!, textAt(at, c))}` });
    }
    // Sau dòng cộng: "Thuế GTGT 8%", "Giảm giá", rồi "Tổng cộng".
    let run = said;
    for (let i = at + 1; i < rows.length; i++) {
      const v = nums[i]![c];
      if (v === undefined) return;
      const rate = i === at + 1 && TAX.test(label(i)) && !total[i] ? percent(i) : undefined;
      if (rate !== undefined && !near(said * rate, v)) out.push({ row: i, col: c, total: true, detail: `${row(i)}: ${quote(label(i), 32)} says ${textAt(i, c)}, but ${+(rate * 100).toFixed(2)}% of ${textAt(at, c)} is ${like(said * rate, textAt(i, c))}` });
      if (!total[i]) {
        if (!MORE.test(label(i)) && !LESS.test(label(i))) return;
        run += LESS.test(label(i)) ? -Math.abs(v) : v;
        continue;
      }
      if (i > at + 1 && Math.abs(run - v) > 1.5) out.push({ row: i, col: c, total: true, detail: `${row(i)}: ${quote(label(i), 32)} says ${textAt(i, c)}, but ${quote(label(at), 24)} and the rows after it come to ${like(run, textAt(i, c))}` });
      return;
    }
  };
  for (let c = 0; c < cols; c++) if (c === best?.c || (c !== best?.a && c !== best?.b && AMOUNT.test(head[c] ?? "") && !RATE.test(head[c] ?? ""))) sumsOf(c);
  if (best) for (const c of [best.a, best.b]) if (/(số lượng|khối lượng|qty|quantity|(^|[^\p{L}])sl(?!\p{L}))/iu.test(head[c] ?? "")) sumsOf(c);
  return out.sort((x, y) => x.row - y.row || x.col - y.col);
}
