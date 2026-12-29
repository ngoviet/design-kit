import { faultOf, valueOf } from "./formula.js";
import { bareDigits, habitOf, looksNumeric, readNumber, type Reading, sayDate, spacedDigits } from "./number-text.js";
import { DocError, type OfficeFile } from "./pkg.js";
import { type SumCell, type SumFault, sumFaults, TOTAL } from "./sums.js";
import { altProblem, type AltPlace, count, distinct, type DocFinding, type DocReport, FontCount, into, isVietnamese, placeholderIn, places, quote, titleProblem } from "./text.js";
import { type How, shifted, type Use, usesOf } from "./uses.js";
import type { XNode } from "./xml.js";

export const colName = (n: number): string => (n > 26 ? colName(Math.floor((n - 1) / 26)) : "") + String.fromCharCode(65 + ((n - 1) % 26));
export const colNumber = (s: string): number => [...s.toUpperCase()].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
const push = <K, V>(m: Map<K, V[]>, k: K, v: V): void => {
  const list = m.get(k);
  if (list) list.push(v);
  else m.set(k, [v]);
};

export interface Cell {
  node: XNode;
  ref: string;
  row: number;
  col: number;
  style: number;
  /** Chữ hiện trong ô chữ; undefined khi ô là số, lôgic, lỗi. */
  text: string | undefined;
  num: number | undefined;
  error: string | undefined;
  /** Công thức; ô theo công thức dùng chung thì là công thức gốc đã dời tới ô này. "" khi tệp không ghi ra (bảng dữ liệu của What-If). */
  formula: string | undefined;
  /** Chữ trong ô mang nhiều định dạng: số mũ chú thích, giá cũ gạch ngang đứng cạnh giá mới. */
  rich: boolean;
}
export interface Sheet {
  name: string;
  index: number;
  part: string;
  root: XNode;
  hidden: boolean;
  cells: Cell[];
  at: Map<string, Cell>;
  rows: number[];
  cols: number;
  /** Hàng tiêu đề của bảng dữ liệu, nếu nhận ra. Tiêu đề hai hàng thì là hàng dưới cùng, ngay trên dữ liệu. */
  head: number | undefined;
  /** Hàng đầu của phần tiêu đề: khác `head` khi tiêu đề có hai, ba hàng. */
  top: number | undefined;
  merged: Range[];
}
/** Một chỗ công thức đọc tới; `range` là undefined khi chỉ lúc tính mới biết đọc đâu. */
interface Read {
  range: Range | undefined;
  how: How;
}
export interface Formula {
  sheet: Sheet;
  cell: Cell;
  reads: Read[];
  ranges: Range[];
  /** Còn thứ không lần ra được nó đọc ô nào. */
  loose: boolean;
}
/** Thứ dựa vào kiểu của ô, hay đưa nguyên ô ra. `cell` có khi đó là một công thức. */
interface Reader extends Read {
  by: string;
  sheet?: Sheet;
  cell?: Cell;
}
interface TableInfo {
  range: Range;
  columns: string[];
  header: boolean;
}
export interface CellStyle {
  node: XNode;
  format: string;
  font: string | undefined;
  size: number;
  bold: boolean;
  filled: boolean;
}

/** Mã định dạng có sẵn của Excel hay gặp; số khác trong dải ngày được coi là ngày. */
const BUILTIN: Record<number, string> = {
  0: "General", 1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 11: "0.00E+00", 14: "dd/mm/yyyy", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "h:mm", 21: "h:mm:ss", 22: "dd/mm/yyyy h:mm",
  37: "#,##0_);(#,##0)", 38: "#,##0_);[Red](#,##0)", 39: "#,##0.00_);(#,##0.00)", 40: "#,##0.00_);[Red](#,##0.00)", 45: "mm:ss", 46: "[h]:mm:ss", 47: "mm:ss.0", 49: "@",
};
const bare = (code: string): string => code.replace(/"[^"]*"|\\.|\[[^\]]*\]|[_*]./g, "");
export const isDateFormat = (code: string): boolean => /[dyhsm]/i.test(bare(code).replace(/general/gi, ""));
/** Thứ tự ngày, tháng, năm mà một mã định dạng hiện ra ("dmy", "mdy", "ymd"); undefined khi nó không hiện đủ ba thứ. */
export const dateOrder = (code: string): string | undefined => /^(dmy|mdy|ymd)/.exec((bare(code).toLowerCase().match(/d+|m+|y+|h+|s+/g) ?? []).map((t) => t[0]).join(""))?.[1];

/** Bề ngang của một chữ số so với cỡ chữ. Cột rộng "10" của phông Arial 11 là 80 điểm ảnh, của Calibri 11 là 70: coi như nhau thì trang in tràn mà không hay. */
const DIGIT: Record<string, number> = { calibri: 0.507, carlito: 0.507, arial: 0.556, helvetica: 0.556, "liberation sans": 0.556, "times new roman": 0.5, "liberation serif": 0.5, "aptos narrow": 0.5, cambria: 0.554, tahoma: 0.546, verdana: 0.636, "segoe ui": 0.539, roboto: 0.562 };

export class Book {
  readonly sheets: Sheet[] = [];
  readonly styles: CellStyle[] = [];
  readonly stylesPart: string | undefined;
  readonly from1904: boolean;
  /** Phông của kiểu Normal: độ rộng cột tính bằng số chữ số của phông này. `digit` là bề ngang một chữ số, tính bằng điểm ảnh ở 96 dpi. */
  readonly base: { size: number; digit: number };
  /** Tên đã đặt (cả vùng in, hàng in lặp), khoá là "tên#số thứ tự trang tính"; tên của cả tệp thì để trống phần sau. */
  readonly names = new Map<string, string>();
  /** Bảng của Excel theo tên, viết thường. */
  private readonly tables = new Map<string, TableInfo>();
  /** Như `names`, khoá viết thường: Excel không phân biệt hoa thường. */
  private readonly named = new Map<string, string>();
  private read: Formula[] | undefined;
  private typed: Reader[] | undefined;
  constructor(readonly f: OfficeFile) {
    const root = f.xml(f.main)!;
    this.from1904 = /^(1|true)$/.test(root.at("s:workbookPr")?.attr("date1904") ?? "0");
    for (const n of root.at("s:definedNames")?.each("s:definedName") ?? []) {
      const key = `${n.attr("name")}#${n.attr("localSheetId") ?? ""}`;
      this.names.set(key, n.text);
      this.named.set(key.toLowerCase(), n.text);
    }
    this.stylesPart = f.target(f.main, { type: "styles" });
    const st = f.xml(this.stylesPart);
    const codes = new Map((st?.at("s:numFmts")?.each("s:numFmt") ?? []).map((n) => [Number(n.attr("numFmtId")), n.attr("formatCode") ?? "General"]));
    const fonts = st?.at("s:fonts")?.each("s:font") ?? [];
    const fills = st?.at("s:fills")?.each("s:fill") ?? [];
    const normal = fonts[Number(st?.at("s:cellStyleXfs", "s:xf")?.attr("fontId") ?? 0)];
    const size = Number(normal?.at("s:sz")?.attr("val") ?? 11) || 11;
    this.base = { size, digit: Math.round(((DIGIT[(normal?.at("s:name")?.attr("val") ?? "calibri").toLowerCase()] ?? 0.53) * size * 96) / 72) };
    for (const x of st?.at("s:cellXfs")?.each("s:xf") ?? []) {
      const id = Number(x.attr("numFmtId") ?? 0);
      const font = fonts[Number(x.attr("fontId") ?? 0)];
      const b = font?.at("s:b");
      const fill = fills[Number(x.attr("fillId") ?? 0)]?.at("s:patternFill")?.attr("patternType");
      this.styles.push({
        node: x, format: codes.get(id) ?? BUILTIN[id] ?? (id >= 27 && id <= 58 ? "dd/mm/yyyy" : "General"),
        font: font?.at("s:name")?.attr("val"), size: Number(font?.at("s:sz")?.attr("val") ?? 11), bold: !!b && !/^(0|false)$/.test(b.attr("val") ?? "1"), filled: fill !== undefined && fill !== "none" && fill !== "gray125",
      });
    }
    const shared = (f.xml(f.target(f.main, { type: "sharedStrings" }))?.each("s:si") ?? []).map((n) => ({ text: richText(n), rich: isRich(n) }));
    (root.at("s:sheets")?.each("s:sheet") ?? []).forEach((s, index) => {
      const part = f.target(f.main, { id: s.attr("r:id") });
      const tree = f.xml(part);
      if (!part || !tree) throw new DocError(`the sheet "${s.attr("name") ?? ""}" is listed but its part is not in the package: the file is damaged, so open it in Excel and save it again`);
      if (tree.name === "s:worksheet") this.sheets.push(this.sheetOf(s.attr("name") ?? "", index, part, tree, /hidden/i.test(s.attr("state") ?? ""), shared));
    });
    for (const s of this.sheets) for (const r of f.rels(s.part).filter((x) => x.type === "table")) {
      const t = f.xml(r.target);
      const at = rangesOf(t?.attr("ref") ?? "")[0];
      if (!at) continue;
      const header = t!.attr("headerRowCount") !== "0";
      this.tables.set((t!.attr("displayName") ?? t!.attr("name") ?? "").toLowerCase(), { range: { ...at, sheet: s.name }, header, columns: (t!.at("s:tableColumns")?.each("s:tableColumn") ?? []).map((c) => (c.attr("name") ?? "").toLowerCase()) });
      if (header) s.head ??= at.r1;
    }
  }

  /** Mọi công thức trong tệp cùng những vùng nó đọc tới, lần theo cả tên đã đặt, bảng, và dải nhiều trang tính. */
  get formulas(): Formula[] {
    return (this.read ??= this.sheets.flatMap((s) => s.cells.flatMap((cell) => {
      if (cell.formula === undefined) return [];
      const reads = this.resolve((cell.formula && usesOf(cell.formula)) || [{ anywhere: true, how: "type" }], s, cell);
      return [{ sheet: s, cell, reads, ranges: reads.flatMap((x) => x.range ?? []), loose: reads.some((x) => !x.range) }];
    })));
  }

  /** Hàng tiêu đề của các bảng Excel (Insert, Table): ô ở đó phải là chữ, Excel coi số là tệp hỏng. */
  tableHeads(s: Sheet): Range[] {
    return [...this.tables.values()].filter((t) => t.header && t.range.sheet === s.name).map((t) => ({ ...t.range, r2: t.range.r1 }));
  }

  /** Mọi thứ dựa vào kiểu của ô hay đưa nguyên ô ra: công thức, định dạng có điều kiện, danh sách chọn, nhãn của biểu đồ. */
  get readers(): Reader[] {
    return (this.typed ??= [...this.formulas.flatMap((x) => x.reads.filter((r) => r.how !== "value").map((r): Reader => ({ ...r, by: `the formula in ${x.sheet.name}!${x.cell.ref}`, sheet: x.sheet, cell: x.cell }))), ...this.sheets.flatMap((s) => this.rules(s)), ...this.labels()]);
  }

  private rules(s: Sheet): Reader[] {
    const words = (n: XNode, ...tags: string[]): string[] => n.kids.filter((k) => tags.includes(k.name)).map((k) => k.text);
    const formats = s.root.all("s:cfRule", "x14:cfRule").flatMap((r): Reader[] => {
      const over = rangesOf((r.parent!.attr("sqref") ?? words(r.parent!, "xm:sqref")[0] ?? "").replace(/\s+/g, ","));
      const first = over[0];
      if (!first) return [];
      const by = `the conditional format on ${s.name}!${colName(first.c1)}${first.r1}`;
      const kind = r.attr("type") ?? "";
      if (/text|beginsWith|endsWith/i.test(kind)) return over.map((range) => ({ range: { ...range, sheet: s.name }, how: "type", by }));
      if (kind !== "expression" && kind !== "cellIs") return [];
      // Địa chỉ trong luật viết theo ô đầu của vùng, và dời theo từng ô: trải nó ra khắp vùng.
      const [down, right] = [Math.max(...over.map((x) => x.r2)) - first.r1, Math.max(...over.map((x) => x.c2)) - first.c1];
      return words(r, "s:formula", "xm:f").flatMap((f) => usesOf(kind === "cellIs" ? `${colName(first.c1)}${first.r1}=(${f})` : f) ?? [{ anywhere: true, how: "type" } as const])
        .filter((u) => u.how !== "value")
        .flatMap((u) => {
          const loose = [/^\$?[A-Z]+\$/.test(u.ref ?? "$A$1") ? 0 : down, (u.ref ?? "$").startsWith("$") ? 0 : right] as const;
          return this.resolve([u], s, undefined).map((x): Reader => ({ how: "type", by, range: x.range && { ...x.range, r2: x.range.r2 + loose[0], c2: x.range.c2 + loose[1] } }));
        });
    });
    const lists = s.root.all("s:dataValidation", "x14:dataValidation").filter((v) => v.attr("type") === "list").flatMap((v) => {
      const f = words(v, "s:formula1")[0] ?? v.kids.find((k) => k.name === "x14:formula1")?.kids[0]?.text ?? "";
      return this.resolve((usesOf(f) ?? []).filter((u) => !u.anywhere), s, undefined).map((x): Reader => ({ ...x, how: "type", by: `the drop-down list on ${s.name}!${(v.attr("sqref") ?? words(v, "xm:sqref")[0] ?? "").split(" ")[0]}` }));
    });
    return [...formats, ...lists];
  }

  private labels(): Reader[] {
    const first = this.sheets[0];
    if (!first) return [];
    return this.f.names.filter((n) => /\/chart[^/]*\.xml$/i.test(n)).flatMap((n) => {
      const root = this.f.xml(n);
      return (root?.name === "c:chartSpace" ? root.all("c:strRef", "c:multiLvlStrRef") : []).flatMap((x) => this.resolve(usesOf(x.at("c:f")?.text ?? "") ?? [], first, undefined).map((r): Reader => ({ ...r, how: "type", by: "the labels of a chart" })));
    });
  }

  /** Các trang tính mà phần trước dấu "!" nói tới; "T1:T3" là cả dải, theo thứ tự thẻ. */
  private sheetsOf(on: string | undefined, s: Sheet): string[] {
    if (on === undefined) return [s.name];
    const find = (n: string): Sheet | undefined => this.sheets.find((x) => x.name.toLowerCase() === n.toLowerCase());
    const one = find(on);
    if (one) return [one.name];
    const [a, b] = on.split(":").map(find);
    return a && b ? this.sheets.filter((x) => x.index >= Math.min(a.index, b.index) && x.index <= Math.max(a.index, b.index)).map((x) => x.name) : [];
  }

  private resolve(uses: Use[], s: Sheet, cell: Cell | undefined, depth = 0): Read[] {
    return uses.flatMap((u): Read[] => {
      const cut = (r: Range): Range => (u.slice === "key-col" ? { ...r, c2: r.c1 } : u.slice === "rest-col" ? { ...r, c1: r.c1 + 1 } : u.slice === "key-row" ? { ...r, r2: r.r1 } : u.slice === "rest-row" ? { ...r, r1: r.r1 + 1 } : r);
      if (u.anywhere || depth > 8) return [{ range: undefined, how: u.how }];
      if (u.ref !== undefined) return this.sheetsOf(u.on, s).flatMap((name) => rangesOf(u.ref!).map((r) => ({ range: cut({ ...r, sheet: name }), how: u.how })));
      const inside = (t: TableInfo): boolean => !!cell && t.range.sheet === s.name && inRange(t.range, cell);
      const table = u.name === undefined ? [...this.tables.values()].find(inside) : this.tables.get(u.name.toLowerCase());
      if (table) {
        const text = (u.part ?? "").slice(1, -1);
        const cols = (/\[/.test(text) ? [...text.matchAll(/\[((?:[^[\]']|'.)*)\]/g)].map((m) => m[1]!) : [text.replace(/^@/, "")]).filter((x) => x && !x.startsWith("#")).map((x) => table.columns.indexOf(x.replace(/'(.)/g, "$1").toLowerCase()));
        const known = cols.length > 0 && !cols.includes(-1);
        return [{ range: cut(known ? { ...table.range, c1: table.range.c1 + Math.min(...cols), c2: table.range.c1 + Math.max(...cols) } : table.range), how: u.how }];
      }
      const home = u.on === undefined ? s : (this.sheets.find((x) => x.name.toLowerCase() === u.on!.toLowerCase()) ?? s);
      const text = u.name === undefined ? undefined : (this.named.get(`${u.name}#${home.index}`.toLowerCase()) ?? this.named.get(`${u.name}#`.toLowerCase()));
      // Tên chưa đặt thì Excel hiện #NAME?, không đọc ô nào.
      if (text === undefined) return [];
      const inner = usesOf(text) ?? [{ anywhere: true, how: "type" } as const];
      return this.resolve(inner.map((x) => (x.how === "pass" ? { ...x, how: u.how, ...(u.slice ? { slice: u.slice } : {}) } : x)), home, cell, depth + 1);
    });
  }

  private sheetOf(name: string, index: number, part: string, root: XNode, hidden: boolean, shared: Array<{ text: string; rich: boolean }>): Sheet {
    const cells: Cell[] = [];
    /** Ô đầu của mỗi công thức dùng chung: các ô kéo theo nó chỉ ghi số hiệu, không ghi công thức. */
    const masters = new Map<string, Cell>();
    let row = 0;
    for (const r of root.at("s:sheetData")?.each("s:row") ?? []) {
      row = Number(r.attr("r") ?? row + 1);
      let col = 0;
      for (const node of r.each("s:c")) {
        const ref = node.attr("r");
        col = ref ? colNumber(ref.replace(/\d+$/, "")) : col + 1;
        const t = node.attr("t") ?? "n";
        const v = node.at("s:v")?.text;
        const f = node.at("s:f");
        const inline = t === "inlineStr" ? node.at("s:is") : undefined;
        const text = t === "s" ? shared[Number(v)]?.text : t === "str" ? v : t === "inlineStr" ? richText(inline) : undefined;
        if (v === undefined && text === undefined && !f) continue;
        const group = f?.attr("t") === "shared" ? f.attr("si") : undefined;
        const master = group === undefined || f?.text.trim() ? undefined : masters.get(group);
        cells.push({ node, rich: t === "s" ? !!shared[Number(v)]?.rich : isRich(inline), ref: `${colName(col)}${row}`, row, col, style: Number(node.attr("s") ?? 0), text, num: t === "n" && v !== undefined && v !== "" ? Number(v) : undefined, error: t === "e" ? v : undefined, formula: master ? shifted(master.formula!, row - master.row, col - master.col) : f?.text });
        if (group !== undefined && f!.text.trim()) masters.set(group, cells.at(-1)!);
      }
    }
    const s: Sheet = { name, index, part, root, hidden, cells, at: new Map(cells.map((c) => [c.ref, c])), rows: [...new Set(cells.map((c) => c.row))], cols: cells.reduce((a, c) => Math.max(a, c.col), 0), head: undefined, top: undefined, merged: [] };
    s.merged = mergedRanges(s);
    s.head = headRow(s, this.styles);
    s.top = s.head === undefined ? undefined : headTop(s, s.head);
    return s;
  }

  style(c: Cell): CellStyle | undefined {
    return this.styles[c.style];
  }
  isDate(c: Cell): boolean {
    return c.num !== undefined && isDateFormat(this.style(c)?.format ?? "General");
  }
  /** Tệp viết tiếng Việt: ngày luôn là ngày/tháng/năm. */
  get vietnamese(): boolean {
    return (this.viet ??= this.mostlyViet());
  }
  // Hỏi một lần cho mỗi ô ngày: đếm lại cả tệp mỗi lần thì 16.000 hàng mất gần ba phút.
  private viet: boolean | undefined;
  private mostlyViet(): boolean {
    let viet = 0;
    let all = 0;
    for (const s of this.sheets) for (const c of s.cells) if (c.text && /\p{L}{2}/u.test(c.text)) {
      all++;
      if (isVietnamese(c.text)) viet++;
    }
    return viet > all / 3;
  }
}

/** Nhiều lượt chữ, hay một lượt mang số mũ, gạch ngang: phần chữ nào là con số thì chỉ người đọc mới biết. */
const isRich = (n: XNode | undefined): boolean => {
  const runs = n?.each("s:r") ?? [];
  return runs.length > 1 || runs.some((r) => !!r.at("s:rPr", "s:strike") || !!r.at("s:rPr", "s:vertAlign"));
};
const richText = (n: XNode | undefined): string => (n ? (n.at("s:t") ? n.each("s:t").map((t) => t.text).join("") : n.each("s:r").map((r) => r.at("s:t")?.text ?? "").join("")) : "");

/** Chữ ở một chỗ, kể cả khi chỗ đó nằm trong một ô gộp mà chữ ghi ở góc trên bên trái. */
const textAt = (s: Sheet, row: number, col: number): string | undefined => {
  const own = s.at.get(`${colName(col)}${row}`)?.text?.trim();
  const m = own ? undefined : s.merged.find((x) => inRange(x, { row, col }));
  return own || (m && s.at.get(`${colName(m.c1)}${m.r1}`)?.text?.trim()) || undefined;
};
/**
 * Hàng tiêu đề: trong 15 hàng đầu, hàng đầu tiên mà gần hết các cột có chữ (không phải số), và hàng kế dưới là dữ liệu. Khối "Khách hàng: | Cửa hàng A" ở đầu báo giá
 * cũng có chữ kín hàng, nên hàng tiêu đề còn phải rộng gần bằng phần lớn các hàng dưới nó.
 */
function headRow(s: Sheet, styles: CellStyle[]): number | undefined {
  const top = s.rows.slice(0, 15);
  const byRow = new Map<number, Cell[]>();
  for (const c of s.cells) if (c.row <= (top.at(-1) ?? 0) + 1) push(byRow, c.row, c);
  const wide = new Map<number, number>();
  for (const c of s.cells) wide.set(c.row, (wide.get(c.row) ?? 0) + 1);
  for (const [i, r] of top.entries()) {
    const row = byRow.get(r)!;
    const next = byRow.get(r + 1);
    // Ô gộp dọc chạm tới hàng này từ trên ("Mã KH" cạnh "Đầu kỳ | Cuối kỳ") cũng là tên cột; ô gộp còn chạy xuống nữa thì tiêu đề chưa hết.
    const down = s.merged.filter((m) => m.r2 > m.r1 && m.r2 - m.r1 < 3 && s.at.get(`${colName(m.c1)}${m.r1}`)?.text?.trim());
    const above = down.filter((m) => m.r1 < r && m.r2 >= r).length;
    // "2025 | 2026" dưới "Doanh thu" là tên cột, không phải số liệu.
    const year = (c: Cell): boolean => above > 0 && /^(19|20)\d\d$/.test(c.text?.trim() ?? String(c.num));
    const words = row.filter((c) => (c.text?.trim() && !looksNumeric(c.text)) || year(c));
    const names = words.length + above;
    if (!next || names < 2 || names < 0.6 * Math.max(row.length + above, next.length) || down.some((m) => m.r1 <= r && m.r2 > r) || words.some((c) => c.text?.trim().endsWith(":"))) continue;
    const under = s.rows.slice(i + 1).map((n) => wide.get(n)!).sort((x, y) => x - y);
    if (names < 0.6 * under[Math.floor(under.length * 0.75)]!) continue;
    const strong = (c: Cell): boolean => !!styles[c.style]?.bold || !!styles[c.style]?.filled;
    if (next.some((c) => c.num !== undefined || c.formula !== undefined || (c.text && looksNumeric(c.text))) || (row.every(strong) && !next.every(strong))) return r;
  }
  return undefined;
}

/** Hàng đầu của phần tiêu đề: theo các ô gộp dọc chạm tới hàng tiêu đề, và hàng tên nhóm ("Công nợ" trải trên "Đầu kỳ | Cuối kỳ") nằm ngay trên. */
function headTop(s: Sheet, head: number): number {
  const across = s.merged.filter((m) => m.r2 === head - 1 && m.c2 > m.c1 && m.c2 - m.c1 + 1 < s.cols * 0.8 && s.at.get(`${colName(m.c1)}${m.r1}`)?.text?.trim());
  const grouped = across.length > 0 && s.cells.some((c) => c.row === head && across.some((m) => c.col >= m.c1 && c.col <= m.c2));
  return Math.min(head, ...(grouped ? across.map((m) => m.r1) : []), ...s.merged.filter((m) => m.r1 < head && m.r2 === head).map((m) => m.r1));
}
/** Tên của một cột, gom cả các hàng của phần tiêu đề: "Công nợ Đầu kỳ". */
export function headerOf(s: Sheet, col: number): string {
  if (s.head === undefined) return "";
  const out = new Set<string>();
  for (let r = s.top ?? s.head; r <= s.head; r++) out.add(textAt(s, r, col) ?? "");
  return [...out].filter(Boolean).join(" ");
}

const word = (list: string): RegExp => new RegExp("(^|[^\\p{L}])(" + list + ")(?!\\p{L})", "iu");
/** Cột chứa mã, số điện thoại, số tài khoản…: chữ số ở đó không phải lượng. */
export const CODE = word("mã|số (?:hđ|hợp đồng|hóa đơn|hoá đơn|chứng từ|ct|điện thoại|đt|tài khoản|tk|máy|lô|se-?ri|sê-?ri|thẻ|thứ tự|mục|hiệu|nhà)|ký hiệu|sđt|đt|hotline|zalo|ip|phone|tel|mobile|fax|cccd|cmnd|cmt|mst|stk|barcode|sku|code|serial|imei|zip|postal|biển số|hộ chiếu|passport");
/** Chữ vừa có ở cột mã vừa có ở cột số liệu ("Doanh thu năm 2025", "Tiền điện thoại", "Số dư tài khoản"): chỉ coi là mã khi tên cột không nói tới lượng nào. */
const MAYBE_CODE = word("năm|year|id|lot|lô|model|version|phiên bản|stt|tt|no|mục|điện thoại|tài khoản|account|tk|số phiếu|số đơn");
export const MONEY = new RegExp(`₫|${word("tiền|(?<!đánh )giá|vnđ|vnd|(?<!hợp )đồng(?! (?:hồ|bộ|phục))|doanh thu|doanh số|chi phí|công nợ|thanh toán|lương|phí|thuế|tổng|cộng(?! (?:tác|đồng))|số dư|dư nợ|dư có|cước|lãi").source}`, "iu");
export const AMOUNT = /(số lượng|sl|khối lượng|trọng lượng|cân nặng|dung tích|diện tích|thể tích|ngày|tháng|hạn|qty|quantity|amount|price|cost|total|sum|revenue|date|due|weight)/iu;
/** Số đã tách từ hai nhóm nghìn trở lên, hay vừa có nhóm vừa có số lẻ: không ai viết mã hàng như vậy, nên khỏi cần tên cột nói. */
const PLAIN_AMOUNT = /^\D{0,5}\d{1,3}(?:([.,])\d{3}(?:\1\d{3})+|\.\d{3},\d+|,\d{3}\.\d+)\D{0,6}$/u;
/** Tên cột ghi rõ đơn vị là đồng, không phải nghìn đồng, triệu đồng, và không phải "lõi đồng". */
const inDong = (header: string): boolean => (word("vnđ|vnd|₫").test(header) || /\(\s*(đồng|đ)\s*(\/[^()]*)?\)/iu.test(header)) && !/(nghìn|ngàn|triệu|tỷ|tỉ|1[.,]?000|10{3,})/iu.test(header);

/** Hàm chỉ đếm ô: đếm được cả mã phiếu, nên không nói các ô đó là lượng. */
const COUNTING = /^\s*\+?(?:COUNTA|COUNTBLANK|ROWS|SUBTOTAL\(\s*(?:3|103)\b)/i;
/** Có công thức nào tính trên các ô này không: bằng chứng rằng chúng là lượng. */
const counted = (list: Formula[], s: Sheet, cells: Cell[]): boolean => {
  const col = cells[0]?.col ?? 0;
  return list.some((x) => !COUNTING.test(x.cell.formula ?? "") && x.reads.some(({ range: r, how }) => how === "value" && r?.sheet === s.name && col >= r.c1 && col <= r.c2 && cells.some((c) => inRange(r, c))));
};
/**
 * Ai dựa vào việc các ô này (cùng một cột) là chữ: đổi kiểu là đổi kết quả của họ. Công thức chỉ đưa nguyên ô ra thì xem tiếp ai đọc công thức đó.
 */
export function typedBy(b: Book, s: Sheet, cells: Cell[], seen = new Map<string, Set<number>>()): string | undefined {
  const col = cells[0]!.col;
  const key = `${s.name}#${col}`;
  const old = seen.get(key) ?? new Set<number>();
  const rows = new Set(cells.map((c) => c.row).filter((r) => !old.has(r)));
  if (!rows.size) return undefined;
  seen.set(key, new Set([...old, ...rows]));
  const [top, bottom] = [[...rows].reduce((x, y) => Math.min(x, y)), [...rows].reduce((x, y) => Math.max(x, y))];
  const hit = (r: Range): boolean => {
    if (r.sheet !== s.name || col < r.c1 || col > r.c2 || r.r2 < top || r.r1 > bottom) return false;
    if (r.r2 - r.r1 >= rows.size) return [...rows].some((n) => n >= r.r1 && n <= r.r2);
    for (let i = r.r1; i <= r.r2; i++) if (rows.has(i)) return true;
    return false;
  };
  const passed = new Map<string, { sheet: Sheet; cells: Cell[] }>();
  for (const x of b.readers) {
    if (!x.range) return `${x.by}, which uses INDIRECT, OFFSET or something else this command cannot follow,`;
    if (x.how === "pass" && !x.cell) continue;
    if (!hit(x.range)) continue;
    if (x.how === "type") return x.by;
    const to = `${x.sheet!.name}#${x.cell!.col}`;
    const group = passed.get(to) ?? { sheet: x.sheet!, cells: [] };
    group.cells.push(x.cell!);
    passed.set(to, group);
  }
  for (const g of passed.values()) {
    const by = typedBy(b, g.sheet, g.cells, seen);
    if (by) return by;
  }
  return undefined;
}

/**
 * Các hàng chỉ mang nhãn dù chữ ở đó trông như số: mọi hàng tới hàng tiêu đề, hàng đầu của bảng Excel, hàng "(1) (2) (3)" dưới tiêu đề của mẫu biểu kế toán, hàng năm
 * "2023 2024 2025".
 */
function labelRows(b: Book, s: Sheet): (c: { row: number; col: number }) => boolean {
  const last = s.head ?? s.rows[0] ?? 0;
  const heads = b.tableHeads(s);
  const rows = new Map<number, string[]>();
  for (const c of s.cells) if (c.row > last && c.row <= last + 20) push(rows, c.row, (c.text ?? String(c.num ?? "")).trim());
  const labels = new Set<number>();
  for (const [row, texts] of rows) {
    const full = texts.filter(Boolean);
    const digits = full.map((t) => /^\(?(\d{1,2})\)?(\s*=.*)?$/.exec(t)?.[1]).filter((t) => t !== undefined).map(Number);
    const index = digits.length > 1 && digits.every((n, i) => !i || n === digits[i - 1]! + 1) && full.every((t) => /^\(?([\dA-ZĐ]{1,2})\)?(\s*=.*)?$/.test(t));
    const years = full.filter((t) => /^(19|20)\d\d$/.test(t)).length;
    if (index || (years > 1 && full.every((t) => /^(19|20)\d\d$/.test(t) || !looksNumeric(t)))) labels.add(row);
  }
  return (c) => c.row <= last || labels.has(c.row) || heads.some((h) => inRange(h, c));
}

/** Người hiểu dữ liệu nói cách đọc một cột: dấu thập phân, thứ tự ngày tháng, hay "đây là mã, để yên". */
export type ColumnAnswer = "," | "." | "dmy" | "mdy" | "text";
export const columnKey = (s: Sheet, col: number): string => `${s.name}!${colName(col)}`;

export interface TextNumbers {
  sheet: Sheet;
  col: number;
  cells: Array<{ cell: Cell; reading: Reading | undefined }>;
  /** Ô có nhiều định dạng chữ trong một con số ("12¹", giá cũ gạch ngang cạnh giá mới): không cách đọc nào cứu được, phải có người xem. */
  mixed: Cell[];
  /** Có bằng chứng cột này là lượng: có số thật bên cạnh, công thức tính tới, hay tên cột nói vậy. */
  sure: boolean;
  /** Thứ dựa vào việc các ô này là chữ: đổi kiểu là đổi kết quả của nó. */
  reader: string | undefined;
  /** Vì sao có ô chưa đọc được, khi lý do không phải là "đọc được hai cách". */
  why: string | undefined;
}

/** Bốn nhóm không quá 255: địa chỉ IP, không phải 192 tỷ. */
const isIp = (t: string): boolean => /^\d{1,3}(\.\d{1,3}){3}$/.test(t) && t.split(".").every((x) => Number(x) <= 255);
const currencyOf = (t: string): string | undefined => (/\$|usd/i.test(t) ? "USD" : /€|eur/i.test(t) ? "EUR" : /£|gbp/i.test(t) ? "GBP" : /¥|cny|jpy|rmb/i.test(t) ? "¥" : /₫|vnd|vnđ|đ/iu.test(t) ? "VND" : undefined);

/**
 * Các ô nằm dưới bảng (sau hàng trống đầu tiên, hay sau dòng cộng) mà nhãn bên trái nói là mã: "Số tài khoản | 123456789" đứng ở cột "Thành tiền" thì tên cột đó
 * không nói gì về nó.
 */
function footCodes(s: Sheet): (c: Cell) => boolean {
  if (s.head === undefined) return () => false;
  const rows = s.rows.filter((r) => r > s.head!);
  const first = new Map<number, string>();
  for (const c of s.cells) if (c.row > s.head && !first.has(c.row) && c.text?.trim() && !looksNumeric(c.text)) first.set(c.row, c.text.trim());
  const end = rows.find((r, i) => (rows[i + 1] ?? r + 1) > r + 1 || TOTAL.test(first.get(r) ?? "")) ?? Infinity;
  return (c) => {
    if (c.row <= end) return false;
    for (let col = c.col - 1; col > 0; col--) {
      const t = s.at.get(`${colName(col)}${c.row}`)?.text?.trim();
      if (t && !looksNumeric(t)) return t.length <= 40 && (CODE.test(t) || MAYBE_CODE.test(t)) && !MONEY.test(t);
    }
    return false;
  };
}
/** Bảng không nhận ra hàng tiêu đề: chữ gần nhất phía trên con số đầu tiên của cột, chỉ dùng để biết cột đó có phải mã không. */
function labelAbove(s: Sheet, cells: Cell[]): string {
  const at = cells.find((c) => c.num !== undefined || (c.text !== undefined && (looksNumeric(c.text) || bareDigits(c.text))));
  for (let r = (at?.row ?? 0) - 1; at && r > 0 && r >= at.row - 3; r--) {
    const t = textAt(s, r, at.col);
    if (t && !looksNumeric(t)) return t.length <= 40 ? t : "";
  }
  return "";
}
/** Ngày thật và ngày dạng chữ chung một cột mà ngày thật nào cũng tới mồng 12, ngày dạng chữ nào cũng sau mồng 12: dấu hiệu máy cài kiểu Mỹ đã đọc ngược ngày và tháng. */
function halfSwapped(b: Book, cells: Cell[], texts: Cell[]): string | undefined {
  const real = cells.filter((c) => c.formula === undefined && b.isDate(c)).map((c) => ({ c, day: new Date(Date.UTC(1899, 11, 30) + (c.num! + (b.from1904 ? 1462 : 0)) * 86_400_000) }));
  if (real.length < 2 || texts.length < 2 || real.some((x) => x.day.getUTCDate() > 12) || !texts.every((c) => habitOf([c.text!]).day)) return undefined;
  const odd = real.find((x) => x.day.getUTCDate() !== x.day.getUTCMonth() + 1);
  if (!odd) return undefined;
  const back = new Date(Date.UTC(odd.day.getUTCFullYear(), odd.day.getUTCDate() - 1, odd.day.getUTCMonth() + 1));
  const say = (d: Date): string => sayDate((d.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000, false);
  return `every real date in the column falls on day 1 to 12 and every date stored as text after day 12: the import probably swapped day and month, so ${odd.c.ref}, now ${say(odd.day)}, may mean ${say(back)}. Compare with the source and export it again`;
}

/** Số và ngày lưu thành chữ, gộp theo cột, kèm cách đọc khi chỉ còn một nghĩa. */
export function textNumbers(b: Book, told: Record<string, ColumnAnswer> = {}): TextNumbers[] {
  const found: Array<Omit<TextNumbers, "cells"> & { list: Cell[]; header: string; quantity: boolean; blocked: boolean }> = [];
  for (const s of b.sheets) {
    const cols = new Map<number, Cell[]>();
    const label = labelRows(b, s);
    const foot = footCodes(s);
    for (const c of s.cells) if (!label(c) && !(c.text !== undefined && foot(c))) push(cols, c.col, c);
    for (const [col, cells] of cols) {
      const said = told[columnKey(s, col)];
      if (said === "text") continue;
      const header = headerOf(s, col);
      const amount = !!said || MONEY.test(header) || AMOUNT.test(header);
      const plain = cells.filter((c) => c.text !== undefined && c.formula === undefined);
      // "02", "1250000000" đứng giữa các số khác: chưa chắc là số, mà đổi phần còn lại thì tổng ra một con số trông hợp lý nhưng thiếu.
      const stiff = plain.filter((c) => bareDigits(c.text!));
      const texts = plain.filter((c) => looksNumeric(c.text!) || (stiff.length > 0 && bareDigits(c.text!)));
      const name = header || labelAbove(s, cells);
      if (!texts.length || (!said && (CODE.test(name) || (MAYBE_CODE.test(name) && !MONEY.test(name) && !AMOUNT.test(name))))) continue;
      if (!said && !MONEY.test(header) && texts.every((c) => isIp(c.text!.trim()))) continue;
      const adds = (list: Cell[]): boolean => counted(b.formulas, s, list);
      if (stiff.length && !said) {
        // Cột chỉ có mã, số điện thoại, tháng "01": không nói gì. Cột số liệu có một số toàn chữ số dài thì phải hỏi.
        if (stiff.length === texts.length && !MONEY.test(header) && !adds(stiff)) continue;
        if (!amount && stiff.some((c) => /^\s*0/.test(c.text!)) && !adds(texts)) continue;
      }
      // Cột chữ có vài ô toàn chữ số (số nhà, ghi chú): không phải cột số. Cột tiền mà nhiều ô ghi "Liên hệ" thì vẫn là cột tiền.
      const words = cells.filter((c) => c.text?.trim() && !looksNumeric(c.text)).length;
      const real = cells.filter((c) => c.num !== undefined).length;
      if (!amount && words > texts.length + real) continue;
      const [list, mixed] = [texts.filter((c) => !c.rich), texts.filter((c) => c.rich)];
      const kinds = new Map<string, Cell>();
      for (const c of list) { const k = currencyOf(c.text!); if (k && !kinds.has(k)) kinds.set(k, c); }
      const two = [...kinds.values()];
      const swapped = halfSwapped(b, cells, list);
      const long = stiff.find((c) => !c.rich);
      const why = two.length > 1 ? `the column mixes currencies (${two.slice(0, 2).map((c) => `${c.ref} ${quote(c.text!, 16)}`).join(", ")}), and as plain numbers a total would add them as one` : (swapped ?? (long && `${long.ref} ${quote(long.text!, 24)} may be a code or an amount`));
      found.push({ sheet: s, col, header, why, blocked: two.length > 1 || (!said && !!swapped), list, mixed, reader: typedBy(b, s, texts), quantity: amount || cells.some((c) => c.num !== undefined && c.formula === undefined), sure: real > 0 || amount || texts.filter((c) => PLAIN_AMOUNT.test(c.text!.trim())).length * 2 >= texts.length || adds(texts) });
    }
  }
  // Chữ Việt thì ngày đứng trước tháng, trừ khi một cột nào đó trong tệp chứng tỏ có dữ liệu lấy từ phần mềm viết tháng trước.
  const foreign = found.some((x) => x.list.some((c) => habitOf([c.text!]).day === "mdy"));
  const day = foreign || !b.vietnamese ? undefined : "dmy";
  return found.map(({ list, header, quantity, blocked, ...x }) => {
    // Bằng chứng chỉ lấy trong chính cột đó: cột trọng lượng "0.125" không nói gì về cột giá "350.000" bên cạnh.
    const own = habitOf(list.map((c) => c.text!));
    const said = told[columnKey(x.sheet, x.col)];
    const habit = {
      decimal: said === "," || said === "." ? said : own.decimal,
      day: said === "dmy" || said === "mdy" ? said : (own.day ?? day),
      three: own.three,
    };
    const read = (c: Cell): Reading | undefined => {
      if (blocked || (own.clash && !said) || (!quantity && spacedDigits(c.text!))) return undefined;
      return readNumber(c.text!, habit, { thousands: inDong(header), told: !!said, from1904: b.from1904 });
    };
    return { ...x, cells: list.map((cell) => ({ cell, reading: read(cell) })) };
  });
}

export interface Range {
  sheet: string | undefined;
  c1: number;
  r1: number;
  c2: number;
  r2: number;
}
const REF = /(?<![\p{L}\p{N}_.])(?:'((?:[^']|'')+)'!|([\p{L}\p{N}_.]+)!)?(?:\$?([A-Z]{1,3})\$?(\d{1,7})(?::\$?([A-Z]{1,3})\$?(\d{1,7}))?|\$?([A-Z]{1,3}):\$?([A-Z]{1,3})|\$?(\d{1,7}):\$?(\d{1,7}))(?![\p{L}\p{N}_(])/gu;
/** Các ô, vùng mà một công thức đọc tới. Chữ trong nháy kép không phải địa chỉ. */
export function rangesOf(formula: string): Range[] {
  return [...formula.replace(/"[^"]*"/g, '""').matchAll(REF)].map((m) => {
    const sheet = m[1]?.replace(/''/g, "'") ?? m[2];
    if (m[7]) return { sheet, c1: colNumber(m[7]), r1: 1, c2: colNumber(m[8]!), r2: 1_048_576 };
    if (m[9]) return { sheet, c1: 1, r1: Number(m[9]), c2: 16_384, r2: Number(m[10]) };
    const [c1, r1] = [colNumber(m[3]!), Number(m[4])];
    return { sheet, c1, r1, c2: m[5] ? colNumber(m[5]) : c1, r2: m[6] ? Number(m[6]) : r1 };
  });
}
export const inRange = (r: Range, c: { col: number; row: number }): boolean => c.col >= r.c1 && c.col <= r.c2 && c.row >= r.r1 && c.row <= r.r2;

const TOTALS = /\b(SUM|SUBTOTAL|AGGREGATE)\s*\(/i;
/** Công thức cộng một cột mà bỏ sót dòng số nằm liền: ngay trên ô tổng, hay ngay trên dòng đầu của vùng. */
function shortSums(b: Book, s: Sheet): Array<{ cell: Cell; missed: number[]; direct: boolean }> {
  const out: ReturnType<typeof shortSums> = [];
  const known = new Map<string, boolean>();
  const label = labelRows(b, s);
  /** Dòng mang số từ kỳ trước sang: "Cộng số phát sinh" chừa nó ra là đúng. */
  const carried = new Set(s.cells.filter((c) => c.text && /^\s*(?:số )?(?:dư|tồn)(?: kho)? đầu|(?:^|[^\p{L}])đầu kỳ(?!\p{L})|mang sang/iu.test(c.text)).map((c) => c.row));
  const isTotal = (c: Cell | undefined): boolean => c?.formula !== undefined && TOTALS.test(c.formula);
  const isNumber = (col: number, row: number): boolean => {
    const ref = `${colName(col)}${row}`;
    const old = known.get(ref);
    if (old !== undefined) return old;
    const c = s.at.get(ref);
    // Công thức chưa có giá trị lưu sẵn (tệp do script tạo, hay vừa sửa) thì vẫn là một dòng số.
    const is = !!c && !label(c) && !carried.has(row) && !isTotal(c) && (c.num !== undefined || (c.text !== undefined ? looksNumeric(c.text) : c.formula !== undefined && c.error === undefined));
    known.set(ref, is);
    return is;
  };
  /** Tổng đặt ở cột khác, gộp theo cột được cộng. */
  const beside = new Map<number, Array<{ cell: Cell; a: number; b: number }>>();
  const direct: Array<{ cell: Cell; col: number; a: number; b: number }> = [];
  /** Các vùng đã có tổng nào đó cộng tới, theo cột. */
  const covered = new Map<number, Array<{ a: number; b: number }>>();
  for (const cell of s.cells) {
    const m = cell.formula === undefined ? null : /^\+?(?:SUM\(|SUBTOTAL\(\s*(?:9|109)\s*[,;]\s*)\$?([A-Z]{1,3})\$?(\d+):\$?([A-Z]{1,3})\$?(\d+)\s*\)$/i.exec(cell.formula.trim());
    if (!m || m[1]!.toUpperCase() !== m[3]!.toUpperCase()) continue;
    const col = colNumber(m[1]!);
    const [a, z] = [Number(m[2]), Number(m[4])];
    into(covered, col, { a, b: z });
    if (col !== cell.col || cell.row <= z) into(beside, col, { cell, a, b: z });
    else direct.push({ cell, col, a, b: z });
  }
  for (const [col, list] of covered) {
    const runs: typeof list = [];
    for (const x of list.sort((p, q) => p.a - q.a)) {
      const top = runs.at(-1);
      if (top && x.a <= top.b + 1) top.b = Math.max(top.b, x.b);
      else runs.push({ ...x });
    }
    covered.set(col, runs);
  }
  for (const { cell, col, a, b: z } of direct) {
    const other = (r: number): boolean => covered.get(col)!.some((x) => r >= x.a && r <= x.b);
    const missed: number[] = [];
    // Vùng bắt đầu bằng một dòng cộng ("Tạm tính", rồi "Thuế"): các dòng hàng phía trên đã nằm trong dòng cộng đó.
    if (!isTotal(s.at.get(`${colName(col)}${a}`))) for (let r = a - 1; r > 0 && isNumber(col, r); r--) if (!other(r)) missed.unshift(r);
    for (let r = z + 1; r < cell.row; r++) if (isNumber(col, r) && !other(r)) missed.push(r);
    if (missed.length) out.push({ cell, missed, direct: true });
  }
  // Tổng cộng dồn, tổng theo từng tháng: mỗi công thức chừa ra những hàng mà công thức kia cộng. Chỉ hàng không công thức nào cộng tới mới là bỏ sót.
  for (const [col, list] of beside) {
    const runs: Array<{ a: number; b: number; first: Cell; last: Cell }> = [];
    for (const x of list.sort((p, q) => p.a - q.a || p.b - q.b)) {
      const top = runs.at(-1);
      if (!top || x.a > top.b + 1) runs.push({ a: x.a, b: x.b, first: x.cell, last: x.cell });
      else if (x.b > top.b) Object.assign(top, { b: x.b, last: x.cell });
    }
    runs.forEach((run, i) => {
      const [above, below]: [number[], number[]] = [[], []];
      for (let r = run.a - 1; r > (runs[i - 1]?.b ?? 0) && isNumber(col, r); r--) above.unshift(r);
      for (let r = run.b + 1; r < (runs[i + 1]?.a ?? Infinity) && isNumber(col, r); r++) below.push(r);
      if (above.length || below.length) out.push({ cell: below.length ? run.last : run.first, missed: [...above, ...below], direct: false });
    });
  }
  return out;
}

/** Các phần của một mã định dạng: số dương, số âm, số 0, chữ. Phần để trống cũng là một phần: "0;-0;;@" giấu số 0. */
export function sections(code: string): string[] {
  const out = [""];
  for (const [m] of code.matchAll(/"[^"]*"|\\.|\[[^\]]*\]|[\s\S]/g)) if (m === ";") out.push("");
  else out[out.length - 1] += m;
  return out;
}
/** Các ký tự hiện ra bên cạnh con số: dấu trừ, ngoặc, đơn vị, mũi tên. */
const marks = (part: string): string => part.replace(/\[[^\]]*\]|[_*]./g, "").replace(/E[+-]/gi, "").replace(/["\\\s0#?.,%]/g, "");
/** Phần số âm chỉ tô đỏ, không hiện thêm ký tự nào mà số dương không có. Định dạng có điều kiện ("[>=10]…;[Red]…" tô đỏ hàng sắp hết) thì phần thứ hai không phải số âm. */
export function redOnlyNegative(code: string): boolean {
  const [pos = "", neg] = sections(code);
  return !!neg && !/\[[<>=]/.test(code) && /\[(red|đỏ|color ?(3|9|30))\]/iu.test(neg) && [...marks(neg)].every((c) => marks(pos).includes(c));
}

/** Trang đang khoá cũng dùng mã định dạng này: đổi mã là đổi cách hiện của trang đó, nên lệnh sửa để yên. */
export const lockedFormat = (b: Book, code: string): boolean => b.sheets.some((s) => locked(s) && s.cells.some((c) => b.style(c)?.format === code));

/** Các ô số mang định dạng đó, kể cả ô công thức chưa có giá trị lưu sẵn. */
export const redCells = (b: Book, s: Sheet): Cell[] => s.cells.filter((c) => (c.num !== undefined || (c.formula !== undefined && c.text === undefined)) && redOnlyNegative(b.style(c)?.format ?? "General"));

/** Phần của mã định dạng mà Excel dùng cho giá trị `v`: theo điều kiện "[>=10]" nếu có, không thì dương; âm; không. Phần cuối có "@" là của ô chữ. */
function sectionFor(v: number, code: string): string {
  const all = sections(code);
  if (all.length > 1 && bare(all.at(-1)!).includes("@")) all.pop();
  const rules = all.map((s) => /\[(<=|>=|<>|<|>|=)(-?[\d.]+)\]/.exec(s));
  if (!rules.some(Boolean)) return (v < 0 ? all[1] : v === 0 ? all[2] : undefined) ?? all[0]!;
  const holds = (op: string, n: number): boolean => (op === "<=" ? v <= n : op === ">=" ? v >= n : op === "<>" ? v !== n : op === "<" ? v < n : op === ">" ? v > n : v === n);
  return all.find((_, i) => { const r = rules[i]; return r ? holds(r[1]!, Number(r[2])) : i > 0; }) ?? all.at(-1)!;
}
/** Con số mà người đọc thấy khi ô mang giá trị `v` hiện theo mã định dạng này: đã làm tròn, đã chia bớt nghìn, số dương mà có dấu trừ gõ sẵn thì thành âm. undefined khi ô hiện trống. */
export function seenAs(v: number, code: string): number | undefined {
  const one = sectionFor(v, code);
  const digits = bare(one);
  if (!one && code) return undefined;
  if (!one || /general|@|\/|E[+-]/i.test(digits) || isDateFormat(one)) return v;
  if (!/[0#?]/.test(digits)) return v ? undefined : 0;
  const scale = 100 ** (digits.match(/%/g)?.length ?? 0);
  const cut = 1000 ** (/[0#?](,+)(?![0#?,])/.exec(digits)?.[1]!.length ?? 0);
  const fine = 10 ** (/\.([0#?]+)/.exec(digits)?.[1]!.length ?? 0);
  const typed = v > 0 && /[-−(]/.test(one.replace(/\[[^\]]*\]|[_*]./g, "").split(/[0#?]/)[0]!);
  return (Math.sign(v) * (typed ? -1 : 1) * Math.round(Number(((Math.abs(v) * scale * fine) / cut).toPrecision(15)))) / fine / scale;
}

/** Số chữ mà một ô số chiếm khi hiện ra, theo mã định dạng. Ước lượng để biết ô có thành #### không. */
export function shownLength(v: number, code: string): number {
  const one = sections(code)[0] || "General";
  if (/general|^@$/i.test(one)) return Number.isInteger(v) ? String(v).length : Math.min(String(v).length, 6);
  if (isDateFormat(one)) return one.replace(/["\\]|\[[^\]]*\]/g, "").length;
  const literal = [...one.matchAll(/"([^"]*)"|\\(.)|_(.)/g)].reduce((a, m) => a + (m[1]?.length ?? 1), 0);
  const digits = bare(one);
  const dec = /\.([0#?]+)/.exec(digits)?.[1]!.length ?? 0;
  const pct = digits.includes("%");
  const int = Math.trunc(Math.abs(pct ? v * 100 : v)).toString();
  // Dấu nhóm, dấu thập phân hẹp hơn chữ số.
  return int.length + (/[#0],[#0]/.test(digits) ? Math.floor((int.length - 1) / 3) * 0.5 : 0) + (dec ? dec + 0.5 : 0) + (v < 0 ? 0.7 : 0) + (pct ? 1.5 : 0) + literal;
}

/** Bề ngang ước chừng của một dòng chữ, đơn vị là một chữ số như bề ngang cột của Excel. Dấu tiếng Việt không làm chữ rộng ra. */
export function textLength(s: string): number {
  let sum = 0;
  for (const c of s.normalize("NFD").replace(/\p{M}/gu, "")) sum += /[\s.,:;'!|ijl()[\]{}/\\-]/i.test(c) && c !== "J" && c !== "L" ? 0.5 : /[frt]/.test(c) ? 0.65 : /[mwMW%@]/.test(c) ? 1.6 : /\p{Lu}/u.test(c) ? 1.1 : 0.94;
  return sum;
}

/** Cột nằm dưới một tấm ảnh neo theo hai ô: nới cột là ảnh bị kéo bẹt. */
function underPictures(b: Book, s: Sheet): Set<number> {
  const at = (a: XNode, end: "xdr:from" | "xdr:to"): number => Number(a.at(end, "xdr:col")?.text ?? 0);
  return new Set((b.f.xml(b.f.target(s.part, { type: "drawing" }))?.all("xdr:twoCellAnchor") ?? []).filter((a) => a.all("xdr:pic").length)
    .flatMap((a) => Array.from({ length: Math.max(0, at(a, "xdr:to") - at(a, "xdr:from")) }, (_, i) => at(a, "xdr:from") + 1 + i)));
}

export interface Narrow {
  kind: "number" | "text";
  col: number;
  /** Bề ngang vừa đủ cho ô dài nhất. */
  need: number;
  cells: Cell[];
  /** Nới ra là xong, không cần ai xem. */
  auto: boolean;
}
/** Chữ dài hơn mức này thì nên xuống dòng trong ô, không nên nới cột. */
const WIDEST = 50;
/** Các cột hẹp hơn thứ nằm trong: số hiện thành ####, chữ bị ô có dữ liệu bên cạnh che mất phần đuôi. */
export function narrowColumns(b: Book, s: Sheet): Narrow[] {
  const width = colWidths(s);
  const merged = mergedRanges(s);
  const pinned = underPictures(b, s);
  const out = new Map<string, Narrow>();
  const add = (kind: Narrow["kind"], cell: Cell, need: number): void => {
    const x = out.get(`${kind}${cell.col}`) ?? { kind, col: cell.col, need: 0, cells: [], auto: true };
    x.need = Math.max(x.need, need);
    x.cells.push(cell);
    x.auto = !pinned.has(cell.col) && (kind === "number" || x.need <= WIDEST);
    out.set(`${kind}${cell.col}`, x);
  };
  for (const { cell, need } of tooNarrow(b, s)) add("number", cell, need);
  const rows = new Map<number, Cell[]>();
  for (const c of s.cells) push(rows, c.row, c);
  for (const cell of s.cells) {
    if (!cell.text?.trim() || !width(cell.col) || merged.some((m) => inRange(m, cell))) continue;
    const st = b.style(cell);
    const align = st?.node.at("s:alignment");
    const on = (k: string): boolean => /^(1|true)$/.test(align?.attr(k) ?? "0");
    // Chữ canh trái tràn sang các ô trống bên phải; xuống dòng, co cỡ, xoay hay canh khác thì tính cách khác.
    if (!/^(general|left)$/.test(align?.attr("horizontal") ?? "general") || on("wrapText") || on("shrinkToFit") || Number(align?.attr("textRotation") ?? 0) || cell.text.includes("\n")) continue;
    const next = Math.min(Infinity, ...rows.get(cell.row)!.filter((c) => c.col > cell.col).map((c) => c.col));
    if (next === Infinity) continue;
    let room = 0;
    for (let c = cell.col; c < next; c++) room += width(c);
    const need = textLength(cell.text.trim()) * ((st?.size ?? b.base.size) / b.base.size) * (st?.bold ? 1.05 : 1) + 0.72;
    // Ước chừng nên chỉ báo khi hụt rõ: từ một phần mười trở lên.
    if (need > room * 1.1) add("text", cell, need * 1.04);
  }
  return [...out.values()];
}

/** Các ô số không vừa cột, tính cả lề trong của ô. Ô gộp thì rộng hơn cột nên bỏ qua. */
export function tooNarrow(b: Book, s: Sheet): Array<{ cell: Cell; need: number }> {
  const width = colWidths(s);
  const merged = mergedRanges(s);
  return s.cells.flatMap((cell) => {
    const v = width(cell.col) ? valueOf(b, s, cell) : undefined;
    if (v === undefined) return [];
    const need = shownLength(v, b.style(cell)?.format ?? "General") * ((b.style(cell)?.size ?? b.base.size) / b.base.size) + 0.72;
    return need > width(cell.col) + 0.05 && !merged.some((m) => inRange(m, cell)) ? [{ cell, need }] : [];
  });
}
export const mergedRanges = (s: Sheet): Range[] => (s.root.at("s:mergeCells")?.each("s:mergeCell") ?? []).flatMap((m) => rangesOf(m.attr("ref") ?? ""));

export interface PrintInfo {
  /** Bề ngang phần được in và bề ngang giấy còn dùng được, inch. */
  width: number;
  room: number;
  /** Bề ngang còn dùng được khi để giấy đứng, giấy ngang. */
  rooms: [number, number];
  landscape: boolean;
  /** Số trang theo chiều dọc, ước theo chiều cao hàng. */
  tall: number;
  /** Đã đặt co cho vừa bề ngang. */
  fit: boolean;
  scale: number;
  /** Đã khai hàng lặp lại. */
  titles: boolean;
  /** Cỡ chữ hay gặp nhất, sau khi co. */
  size: number;
}
/** Bề ngang cột theo đơn vị "số chữ số" của Excel. */
export function colWidths(s: Sheet): (col: number) => number {
  const base = Number(s.root.at("s:sheetFormatPr")?.attr("defaultColWidth") ?? NaN) || 9.14;
  const defs = (s.root.at("s:cols")?.each("s:col") ?? []).map((c) => ({ min: Number(c.attr("min")), max: Number(c.attr("max")), w: /^(1|true)$/.test(c.attr("hidden") ?? "0") ? 0 : Number(c.attr("width") ?? base) }));
  return (col) => defs.find((d) => col >= d.min && col <= d.max)?.w ?? base;
}
const PAPER: Record<number, [number, number]> = { 1: [8.5, 11], 3: [11, 17], 5: [8.5, 14], 8: [11.69, 16.54], 9: [8.27, 11.69], 11: [5.83, 8.27] };
export function printInfo(b: Book, s: Sheet): PrintInfo {
  const setup = s.root.at("s:pageSetup");
  const m = s.root.at("s:pageMargins");
  const [pw, ph] = PAPER[Number(setup?.attr("paperSize") ?? 9)] ?? PAPER[9]!;
  const wide = setup?.attr("orientation") === "landscape";
  const margin = (k: string, d: number): number => Number(m?.attr(k) ?? d);
  const sides = margin("left", 0.7) + margin("right", 0.7);
  const rooms: [number, number] = [pw - sides, ph - sides];
  const room = rooms[wide ? 1 : 0];
  const high = (wide ? pw : ph) - margin("top", 0.75) - margin("bottom", 0.75);
  const w = colWidths(s);
  // Đã khai vùng in thì chỉ những cột trong đó mới ra giấy.
  const area = rangesOf(b.names.get(`_xlnm.Print_Area#${s.index}`) ?? "");
  let chars = 0;
  for (let c = 1; c <= (area.length ? Math.min(16_384, Math.max(...area.map((r) => r.c2))) : s.cols); c++) if (!area.length || area.some((r) => c >= r.c1 && c <= r.c2)) chars += w(c);
  const width = (chars * b.base.digit) / 96;
  const line = Number(s.root.at("s:sheetFormatPr")?.attr("defaultRowHeight") ?? 15);
  // Hàng không ghi chiều cao thì Excel tự nới theo chữ to nhất trong hàng.
  const auto = new Map<number, number>();
  for (const c of s.cells) auto.set(c.row, Math.max(auto.get(c.row) ?? line, (b.style(c)?.size ?? 11) * 1.32));
  const heights = new Map([...auto, ...(s.root.at("s:sheetData")?.each("s:row") ?? []).filter((r) => r.attr("ht") !== undefined).map((r) => [Number(r.attr("r")), Number(r.attr("ht"))] as const)]);
  let pt = 0;
  for (let r = 1; r <= (s.rows.at(-1) ?? 0); r++) pt += heights.get(r) ?? line;
  const fit = /^(1|true)$/.test(s.root.at("s:sheetPr", "s:pageSetUpPr")?.attr("fitToPage") ?? "0") && Number(setup?.attr("fitToWidth") ?? 1) === 1;
  const scale = fit ? Math.min(1, room / width) : Number(setup?.attr("scale") ?? 100) / 100;
  const sizes = new Map<number, number>();
  for (const c of s.cells) sizes.set(b.style(c)?.size ?? 11, (sizes.get(b.style(c)?.size ?? 11) ?? 0) + 1);
  const size = [...sizes].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 11;
  return { width, room, rooms, landscape: wide, tall: (pt * scale) / 72 / high, fit, scale, titles: /\$\d+:\$\d+/.test(b.names.get(`_xlnm.Print_Titles#${s.index}`) ?? ""), size: size * scale };
}

/** Bảng dài từ mức này (tính bằng trang giấy) thì in lặp hàng tiêu đề: khổ giấy, máy in, phần mềm khác nhau chừng một phần mười là vài hàng cuối sang trang hai. */
export const LONG = 0.9;

/** Trang tính đang khoá: người làm ra nó không muốn ai sửa, nên lệnh sửa cũng không. */
export const locked = (s: Sheet): boolean => /^(1|true)$/.test(s.root.at("s:sheetProtection")?.attr("sheet") ?? "0");

/**
 * Cách co cho vừa một trang bề ngang: giấy đứng trước, chữ co quá thì giấy ngang. Undefined khi phải có người quyết: giấy ngang cũng phải co quá nửa, hay
 * người làm đã tự đặt chỗ ngắt cột.
 */
/** Bảng rộng hơn giấy chừng này thì cột cuối sang trang khác. Excel không châm chước, nên chỉ chừa sai số làm tròn. */
export const OVER = 1.003;
export function fitPlan(b: Book, s: Sheet): { landscape: boolean; scale: number } | undefined {
  const p = printInfo(b, s);
  const [up, across] = p.rooms.map((r) => Math.min(1, r / p.width)) as [number, number];
  const landscape = p.landscape || up < 0.75;
  const scale = landscape ? across : up;
  return scale < 0.5 || s.root.at("s:colBreaks") ? undefined : { landscape, scale };
}

/** Giữ yên hàng tiêu đề được mà không đụng tới cách xem người làm đã chọn: chưa chia khung (hay mới giữ yên cột), hàng tiêu đề nằm gần đầu trang. */
export function freezable(s: Sheet): boolean {
  const view = s.root.at("s:sheetViews", "s:sheetView");
  const pane = view?.at("s:pane");
  return !!s.head && s.head <= 10 && view?.attr("view") !== "pageLayout" && (!pane || (/^frozen/.test(pane.attr("state") ?? "") && !Number(pane.attr("ySplit") ?? 0)));
}

/** Tên bảng tính để ghi vào siêu dữ liệu: dòng chữ to nhất nằm trên hàng tiêu đề của trang đầu. Hai dòng cùng cỡ thì không đoán. */
export function sheetTitle(b: Book): string | undefined {
  const s = b.sheets.find((x) => !x.hidden && x.cells.length);
  if (!s?.head) return undefined;
  const top = s.cells.filter((c) => c.row < s.head! && c.text !== undefined && /\p{L}{2}/u.test(c.text) && c.text.trim().length <= 120).map((c) => ({ text: c.text!, size: b.style(c)?.size ?? 11 }));
  const most = Math.max(0, ...top.map((x) => x.size));
  const best = top.filter((x) => x.size === most);
  return best.length === 1 ? best[0]!.text.replace(/\s+/g, " ").trim() : undefined;
}

/** Mọi ảnh và biểu đồ cần chữ thay thế. */
export function sheetAlts(b: Book): AltPlace[] {
  return distinct(b.sheets.flatMap((s) => {
    const part = b.f.target(s.part, { type: "drawing" });
    return (b.f.xml(part)?.all("xdr:pic", "xdr:graphicFrame", "xdr:sp").filter((o) => o.name !== "xdr:sp" || (!!o.at("xdr:spPr", "a:blipFill") && !o.all("a:t").some((t) => t.text.trim()))) ?? []).flatMap((o): AltPlace[] => {
      const props = o.kids.find((k) => /^xdr:nv\w+Pr$/.test(k.name))?.at("xdr:cNvPr");
      const decorative = !!props?.all("adec:decorative").some((x) => /^(1|true)$/i.test(x.attr("val") ?? ""));
      return part && props ? [{ where: `${s.name} · ${props.attr("name") ?? "object"}`, part, props, attr: "descr", kind: o.name === "xdr:graphicFrame" ? "chart" : "picture", alt: props.attr("descr"), decorative }] : [];
    });
  }));
}

/** Hàng tiêu đề đang được giữ yên khi cuộn. */
export const frozen = (s: Sheet): boolean => {
  const pane = s.root.at("s:sheetViews", "s:sheetView", "s:pane");
  return /^frozen/.test(pane?.attr("state") ?? "") && Number(pane?.attr("ySplit") ?? 0) > 0;
};

/** Con số gõ tay không khớp với phép tính của chính bảng đó. Ô có công thức thì thôi: công thức nói rõ nó tính gì, và `sum-range` đã soát vùng cộng. */
function wrongSums(b: Book, s: Sheet): SumFault[] {
  if (s.head === undefined || s.cols > 40) return [];
  const label = labelRows(b, s);
  const rows = s.rows.filter((r) => r > s.head! && !label({ row: r, col: 1 })).slice(0, 5000);
  const grid = rows.map((r) => Array.from({ length: s.cols }, (_, i): SumCell | undefined => {
    const c = s.at.get(`${colName(i + 1)}${r}`);
    if (!c || c.error || b.isDate(c)) return undefined;
    const v = c.text === undefined ? valueOf(b, s, c) : undefined;
    if (v === undefined) return c.text?.trim() ? { text: c.text } : undefined;
    return { value: v, text: b.style(c)?.format.includes(",") ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(+v.toFixed(4)) };
  }));
  return sumFaults(Array.from({ length: s.cols }, (_, i) => headerOf(s, i + 1)), grid, (i) => `row ${rows[i]}`)
    .map((x) => ({ ...x, row: rows[x.row]! }))
    .filter((x) => s.at.get(`${colName(x.col + 1)}${x.row}`)?.formula === undefined);
}

/** Một ngày viết theo mã định dạng của ô. */
const showDate = (v: number, code: string, from1904: boolean): string => {
  const d = new Date(Date.UTC(1899, 11, 30) + (v + (from1904 ? 1462 : 0)) * 86_400_000);
  const two = (n: number, t: string): string => (t.length > 1 ? String(n).padStart(2, "0") : String(n));
  return bare(code).replace(/y+|m+|d+/gi, (t) => (/y/i.test(t) ? String(d.getUTCFullYear()).slice(t.length > 2 ? 0 : 2) : two(/m/i.test(t) ? d.getUTCMonth() + 1 : d.getUTCDate(), t))).replace(/\s.*$/, "");
};

/** Con số đúng mà cách hiện dễ đọc nhầm: số tiền liền một dãy, tỉ lệ dài ngoằng, một cột ngày viết hai lối. */
function hardToRead(b: Book, s: Sheet): Array<{ cell: Cell; detail: string }> {
  const out: Array<{ cell: Cell; detail: string }> = [];
  const cols = new Map<number, Cell[]>();
  for (const c of s.cells) if (c.row > (s.head ?? 0)) push(cols, c.col, c);
  const plain: Array<{ cell: Cell; v: number }> = [];
  const long: typeof plain = [];
  const texts = new Map(textNumbers(b).filter((t) => t.sheet === s).map((t) => [t.col, t.cells]));
  for (const [col, cells] of cols) {
    const header = headerOf(s, col);
    // ---- Ngày ---- (tháng viết bằng chữ thì không nhầm được)
    const days = [
      ...cells.flatMap((cell) => (b.isDate(cell) ? [{ cell, code: b.style(cell)!.format, shown: showDate(cell.num!, b.style(cell)!.format, b.from1904) }] : [])),
      ...(texts.get(col) ?? []).flatMap((t) => (t.reading && isDateFormat(t.reading.format) ? [{ cell: t.cell, code: t.reading.format, shown: t.cell.text!.trim() }] : [])),
    ].filter((x) => !/mmm/i.test(bare(x.code)));
    const [dmy, mdy] = ["dmy", "mdy"].map((o) => days.find((x) => dateOrder(x.code) === o));
    if (dmy && mdy) out.push({ cell: mdy.cell, detail: `column ${colName(col)} shows ${dmy.cell.ref} ${dmy.shown} day first and ${mdy.cell.ref} ${mdy.shown} month first: the same digits stand for two dates` });
    else if (mdy && b.vietnamese) out.push({ cell: mdy.cell, detail: `column ${colName(col)} shows the month first (${mdy.cell.ref} ${mdy.shown}) in a Vietnamese file, where it is read as the day` });
    // ---- Số ----
    const amount = MONEY.test(header) || AMOUNT.test(header);
    if (CODE.test(header) || (MAYBE_CODE.test(header) && !amount)) continue;
    const nums = cells.flatMap((cell) => {
      const code = sections(b.style(cell)?.format ?? "General")[0] || "General";
      const v = cell.num ?? (cell.formula !== undefined && cell.text === undefined && !cell.error ? valueOf(b, s, cell) : undefined);
      return v === undefined || isDateFormat(code) || /[@%/]|E[+-]/i.test(bare(code)) ? [] : [{ cell, v, code: bare(code) }];
    });
    const bare5 = nums.filter((x) => Math.abs(x.v) >= 10_000 && !x.code.includes(","));
    if (bare5.length > 1 && (amount || bare5.some((x) => x.cell.formula !== undefined) || counted(b.formulas, s, bare5.map((x) => x.cell)))) plain.push(bare5[0]!);
    const raw = nums.filter((x) => /general/i.test(x.code) && /\.\d{5}|e-/.test(String(x.v)));
    if (raw.length > 1) long.push(raw[0]!);
  }
  const list = (xs: typeof plain): string => places(xs.map((x) => `column ${colName(x.cell.col)} (${x.cell.ref} ${+x.v.toPrecision(6)})`));
  if (plain.length) out.push({ cell: plain[0]!.cell, detail: `amounts of five digits or more with no thousands separator: ${places(plain.map((x) => `column ${colName(x.cell.col)} (${x.cell.ref} ${x.v})`))}` });
  if (long.length) out.push({ cell: long[0]!.cell, detail: `ratios shown as raw decimals: ${list(long)}. Use a percentage, or fewer decimals` });
  return out;
}

const DEFAULT_NAME = /^(sheet|trang[_ ]?tính|feuil|tabelle|hoja|лист|工作表|シート)\s*\d+( \(\d+\))?$/iu;

export function checkSheets(f: OfficeFile): DocReport {
  const b = new Book(f);
  const out: DocFinding[] = [];
  const notes: string[] = [];
  const add = (gate: DocFinding["gate"], check: string, where: string, detail: string, fix: DocFinding["fix"] = "agent"): void => void out.push({ gate, check, where, detail, fix });
  const fonts = new FontCount();
  let formulas = 0;
  let filled = 0;
  /** Công thức chưa có kết quả lưu sẵn mà cũng không tính thử được: có lỗi hay không thì phải vẽ ra mới biết. */
  let pending = 0;
  const unseen: string[] = [];

  for (const t of textNumbers(b)) {
    const { sheet, cells, mixed } = t;
    if (mixed.length) add(t.sure ? "hard" : "soft", "number-text", `${sheet.name}!${mixed[0]!.ref}`, `${count(mixed.length, "number")} in column ${colName(t.col)} ${mixed.length === 1 ? "is" : "are"} text with more than one format inside (${places(mixed.map((c) => `${c.ref} ${quote(c.text!, 16)}`))}), such as a footnote mark or a struck-out old figure: SUM skips it. Type the number alone and put the rest in another cell or a note`);
    if (!cells.length) continue;
    const known = cells.filter((c) => c.reading).length;
    const all = known === cells.length;
    add(t.sure ? "hard" : "soft", "number-text", `${sheet.name}!${cells[0]!.cell.ref}`,
      `${count(cells.length, "number or date", "numbers or dates")} in column ${colName(t.col)} stored as text (${places(cells.map((c) => `${c.cell.ref} ${quote(c.cell.text!, 16)}`))}): SUM skips them without a word${known < cells.length ? `. ${t.why ? `${t.why[0]!.toUpperCase()}${t.why.slice(1)}` : `${known ? `${cells.length - known} of them can` : "They can"} be read two ways, so say which one is meant`}` : ""}${t.reader ? `. Convert them by hand and check the result: ${t.reader} may depend on them being text` : ""}`,
      all && t.sure && !t.reader && !locked(sheet) ? "fix-doc" : "agent");
  }

  const pictures = sheetAlts(b);
  for (const s of b.sheets) {
    filled += s.cells.length;
    /** Lệnh sửa làm được khi trang không khoá. */
    const auto = (can = true): DocFinding["fix"] => (can && !locked(s) ? "fix-doc" : "agent");
    const cell = (c: Cell): string => `${s.name}!${c.ref}`;
    for (const c of s.cells) {
      if (c.formula !== undefined) formulas++;
      fonts.add(b.style(c)?.font, c.text ?? String(c.num ?? ""), cell(c));
      const left = c.text ? placeholderIn(c.text) : undefined;
      if (left) add("hard", "placeholder", cell(c), `placeholder text ${quote(left)} is still there`);
    }
    // ---- Công thức ----
    const errors = s.cells.flatMap((c) => {
      const e = faultOf(b, s, c);
      return e && e !== "#N/A" ? [`${c.ref} ${e}`] : [];
    });
    if (errors.length) add("hard", "formula-error", `${s.name}!${errors[0]!.split(" ")[0]}`, `${count(errors.length, "cell shows an error", "cells show an error")}: ${places(errors)}`);
    const unknown = s.cells.filter((c) => c.formula !== undefined && c.num === undefined && c.text === undefined && valueOf(b, s, c) === undefined && !faultOf(b, s, c));
    pending += unknown.length;
    const area = rangesOf(b.names.get(`_xlnm.Print_Area#${s.index}`) ?? "");
    const shut = new Set((s.root.at("s:sheetData")?.each("s:row") ?? []).filter((r) => /^(1|true)$/.test(r.attr("hidden") ?? "0")).map((r) => Number(r.attr("r"))));
    const wide = colWidths(s);
    unseen.push(...unknown.filter((c) => s.hidden || shut.has(c.row) || !wide(c.col) || (area.length > 0 && !area.some((r) => inRange(r, c)))).map(cell));
    // ---- Đầu trang, chân trang in ----
    for (const h of s.root.at("s:headerFooter")?.kids ?? []) {
      const left = placeholderIn(h.text.replace(/&(?:"[^"]*"|K[\dA-F+-]{6}|\d+|[A-Z&])/gi, " "));
      if (left) add("hard", "placeholder", `${s.name} · printed ${/header/i.test(h.name) ? "header" : "footer"}`, `placeholder text ${quote(left)} is still there`);
    }
    for (const x of shortSums(b, s)) {
      add(x.direct ? "hard" : "soft", "sum-range", cell(x.cell), `=${x.cell.formula} leaves out ${count(x.missed.length, "row")} of numbers next to its range (row ${places(x.missed.map(String), 4)})`);
    }
    const wrong = s.hidden ? [] : wrongSums(b, s);
    if (wrong.length) add("soft", "sums", `${s.name}!${colName(wrong[0]!.col + 1)}${wrong[0]!.row}`, `${places(wrong.map((x) => x.detail), 3)}`);
    // ---- Định dạng ----
    const red = redCells(b, s)[0];
    if (red) {
      add("hard", "negative-red", cell(red), `number format ${b.style(red)!.format} shows negatives in red only: in a black-and-white print or to a colour-blind reader they look positive`, auto(!lockedFormat(b, b.style(red)!.format)));
    }
    for (const can of [true, false]) {
      const narrow = narrowColumns(b, s).filter((x) => x.auto === can);
      const [cut, hidden] = (["number", "text"] as const).map((k) => narrow.filter((x) => x.kind === k)) as [Narrow[], Narrow[]];
      const total = (list: Narrow[]): number => list.reduce((a, x) => a + x.cells.length, 0);
      const why = can ? "" : ". Widening it stretches the picture above it, or makes the sheet too wide: wrap the text or move the picture";
      if (cut.length) add("soft", "column-width", cell(cut[0]!.cells[0]!), `${count(total(cut), "number")} wider than the column, which Excel shows as #### or rounded: ${places(cut.map((x) => `column ${colName(x.col)}`))}${why}`, auto(can));
      if (hidden.length) add("soft", "column-width", cell(hidden[0]!.cells[0]!), `text cut off in ${count(total(hidden), "cell")}, because the next cell is not empty: ${places(hidden.map((x) => `column ${colName(x.col)} (${quote(x.cells[0]!.text!, 28)})`))}${why}`, auto(can));
    }
    if (!s.hidden) for (const x of hardToRead(b, s)) add("soft", "number-format", cell(x.cell), x.detail);
    // ---- Bảng ----
    for (const t of f.rels(s.part).filter((r) => r.type === "table")) {
      const table = f.xml(t.target);
      if (table?.attr("headerRowCount") === "0") add("hard", "table-header", `${s.name}!${table.attr("ref") ?? ""}`, `table ${table.attr("displayName") ?? ""} has its header row switched off`);
    }
    const last = s.rows.at(-1) ?? 0;
    if (s.head !== undefined && !s.hidden && last - s.head > 40 && !frozen(s)) add("soft", "table-header", `${s.name}!${s.head}:${s.head}`, `${last - s.head} rows under the header row and it scrolls out of view: freeze it`, auto(freezable(s)));
    const merged = mergedRanges(s).filter((r) => s.head !== undefined && r.r1 >= s.head && r.r1 < last).map((r) => `${colName(r.c1)}${r.r1}:${colName(r.c2)}${r.r2}`);
    if (merged.length) add("soft", "table-simple", `${s.name}!${merged[0]}`, `${count(merged.length, "merged range")} inside the data (${places(merged)}): sorting, filtering and screen readers trip over them`);
    // ---- Trang tính ----
    const drawing = f.xml(f.target(s.part, { type: "drawing" }));
    const objects = drawing?.all("xdr:pic", "xdr:graphicFrame") ?? [];
    if (!s.cells.length && !objects.length && !s.hidden) add("soft", "sheet-name", s.name, "a blank sheet: delete it");
    else if (DEFAULT_NAME.test(s.name)) add("soft", "sheet-name", s.name, "a default name: say what the sheet holds");
    for (const o of pictures) {
      const bad = o.part !== f.target(s.part, { type: "drawing" }) || o.decorative ? undefined : altProblem(o.alt);
      if (bad) add("hard", "alt", o.where, `${o.kind}: ${bad}`);
    }
    // ---- In ----
    if (s.cells.length < 4 || s.hidden) continue;
    const p = printInfo(b, s);
    if (p.width * p.scale > p.room * OVER) {
      add("soft", "print", s.name, `prints ${Math.ceil((p.width * p.scale) / p.room)} pages wide (${p.width.toFixed(p.width - p.room < 0.1 ? 2 : 1)} in of columns on ${p.room.toFixed(p.width - p.room < 0.1 ? 2 : 1)} in of paper): fit it to one page across`, auto(!!fitPlan(b, s)));
    }
    if (p.tall > LONG && !p.titles && (p.tall > 1.05 || s.head !== undefined)) {
      add("soft", "print", s.name, p.tall > 1.05 ? `about ${Math.ceil(p.tall)} pages long and the header row prints on the first one only` : "fills about one page: on other paper or another printer the last rows move to a second page, which has no header row", auto(s.head !== undefined));
    }
    notes.push(`${s.name}: prints at ${Math.round(p.scale * 100)}%, text about ${+p.size.toFixed(1)} pt on paper`);
  }
  out.push(...fonts.findings());
  const title = titleProblem(f.title);
  if (title) add("soft", "doc-title", "properties", title, sheetTitle(b) ? "fix-doc" : "agent");
  return { size: `${count(b.sheets.length, "sheet")}, ${count(filled, "cell")}, ${count(formulas, "formula")}`, findings: out, notes: [...fonts.note, ...notes], fonts: fonts.list.map((x) => x.font), ...(pending ? { gaps: { "formula-error": `${count(pending, "formula carries", "formulas carry")} no stored result` } } : {}), ...(unseen.length ? { unseen: `${count(unseen.length, "formula without a stored result sits", "formulas without a stored result sit")} where nothing prints (${places(unseen)}): open the file in Excel, save it, then check again` } : {}) };
}

/** Lỗi và ô tràn đọc được trên một trang in. */
export const faultsIn = (text: string): string[] => text.match(/#(?:DIV\/0!|REF!|VALUE!|NUM!|NULL!|NAME\?)/g) ?? [];
