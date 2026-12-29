import type { Answers, Log, Say, Step } from "./fix.js";
import { valueOf } from "./formula.js";
import { DocError, type OfficeFile } from "./pkg.js";
import { sayDate } from "./number-text.js";
import { Book, type Cell, colName, columnKey, dateOrder, fitPlan, type Formula, freezable, frozen, isDateFormat, locked, lockedFormat, LONG, narrowColumns, printInfo, OVER, redCells, sections, type Sheet, sheetTitle, textNumbers } from "./sheet.js";
import { count, places, quote, titleProblem } from "./text.js";
import { element, escapeXml, type Patch, type XNode } from "./xml.js";

/** Thứ tự con trong lược đồ của Excel (ECMA-376, sml.xsd). */
const WORKSHEET = ["s:sheetPr", "s:dimension", "s:sheetViews", "s:sheetFormatPr", "s:cols", "s:sheetData", "s:sheetCalcPr", "s:sheetProtection", "s:protectedRanges", "s:scenarios", "s:autoFilter", "s:sortState", "s:dataConsolidate", "s:customSheetViews", "s:mergeCells", "s:phoneticPr", "s:conditionalFormatting", "s:dataValidations", "s:hyperlinks", "s:printOptions", "s:pageMargins", "s:pageSetup", "s:headerFooter", "s:rowBreaks", "s:colBreaks", "s:customProperties", "s:cellWatches", "s:ignoredErrors", "s:smartTags", "s:drawing", "s:legacyDrawing", "s:legacyDrawingHF", "s:picture", "s:oleObjects", "s:controls", "s:webPublishItems", "s:tableParts", "s:extLst"];
const WORKBOOK = ["s:fileVersion", "s:fileSharing", "s:workbookPr", "s:workbookProtection", "s:bookViews", "s:sheets", "s:functionGroups", "s:externalReferences", "s:definedNames", "s:calcPr", "s:oleSize", "s:customWorkbookViews", "s:pivotCaches", "s:smartTagPr", "s:smartTagTypes", "s:webPublishing", "s:fileRecoveryPr", "s:webPublishObjects", "s:extLst"];

const attrsOf = (n: XNode, but: string[] = []): Record<string, string> => Object.fromEntries(n.attrs.filter((a) => !but.includes(a.name)).map((a) => [a.raw, a.value]));

// ---- Số và ngày lưu thành chữ ----

/** Số chữ số sau dấu thập phân mà một mã định dạng hiện ra. */
const decimals = (code: string): number => /\.([0#?]+)/.exec(code.split(";")[0]!.replace(/"[^"]*"|\\./g, ""))?.[1]!.length ?? 0;

/** Mã định dạng chỉ hiện con số, không thêm đơn vị, không chia bớt, không có điều kiện. */
const PLAIN = /^(General|(#,##)?0(\.0+)?%?)$/;

/** Kiểu ô mới, thêm vào cuối bảng kiểu: kiểu cũ của mọi ô khác giữ nguyên số thứ tự. */
class Styles {
  private readonly made = new Map<string, number>();
  private readonly xfs: string[] = [];
  private readonly formats: string[] = [];
  private readonly root: XNode;
  private readonly p: Patch;
  private readonly codes = new Map<string, number>([["General", 0], ["0", 1], ["0.00", 2], ["#,##0", 3], ["#,##0.00", 4], ["0%", 9], ["0.00%", 10]]);
  private next = 164;
  constructor(private readonly b: Book) {
    const root = b.f.xml(b.stylesPart);
    if (!root?.at("s:cellXfs")) throw new DocError("the workbook has no cell styles part");
    this.root = root;
    this.p = b.f.patch(b.stylesPart!);
    for (const n of root.at("s:numFmts")?.each("s:numFmt") ?? []) {
      this.codes.set(n.attr("formatCode") ?? "", Number(n.attr("numFmtId")));
      this.next = Math.max(this.next, Number(n.attr("numFmtId")) + 1);
    }
  }
  /** Kiểu của ô này với định dạng số khác, và bỏ dấu nháy buộc thành chữ. */
  number(cell: Cell, code: string): number {
    const key = `${cell.style}|${code}`;
    const old = this.made.get(key);
    if (old !== undefined) return old;
    let id = this.codes.get(code);
    if (id === undefined) {
      id = this.next++;
      this.codes.set(code, id);
      this.formats.push(element(`${this.root.prefix}numFmt`, { numFmtId: String(id), formatCode: code }));
    }
    const base = this.b.style(cell)?.node ?? this.root.at("s:cellXfs", "s:xf");
    if (!base) throw new DocError("the workbook has no cell styles");
    this.xfs.push(base.clone({ numFmtId: String(id), applyNumberFormat: "1", quotePrefix: undefined }));
    const at = this.b.styles.length + this.xfs.length - 1;
    this.made.set(key, at);
    return at;
  }
  write(): void {
    const xfs = this.root.at("s:cellXfs")!;
    this.p.replace(xfs.close, xfs.close, this.xfs.join(""));
    this.p.setAttr(xfs, "count", String(this.b.styles.length + this.xfs.length));
    if (!this.formats.length) return;
    const list = this.root.at("s:numFmts");
    if (list) {
      this.p.replace(list.close, list.close, this.formats.join(""));
      this.p.setAttr(list, "count", String(list.kids.length + this.formats.length));
    } else this.p.replace(this.root.open, this.root.open, element(`${this.root.prefix}numFmts`, { count: String(this.formats.length) }, this.formats.join("")));
  }
}

/** Mọi ô công thức có kết quả đi theo các ô vừa đổi, trực tiếp hay qua công thức khác. */
function followers(b: Book, changed: Array<{ sheet: Sheet; cell: Cell }>): Formula[] {
  /** Hàng đã đổi, theo trang tính và cột. */
  const dirty = new Map<string, Set<number>>();
  const mark = (s: Sheet, c: Cell): void => {
    const key = `${s.name}#${c.col}`;
    const rows = dirty.get(key) ?? new Set<number>();
    dirty.set(key, rows.add(c.row));
  };
  for (const x of changed) mark(x.sheet, x.cell);
  const hit = (x: Formula): boolean =>
    x.loose || x.ranges.some((r) => [...dirty].some(([key, rows]) => {
      const cut = key.lastIndexOf("#");
      const col = Number(key.slice(cut + 1));
      if (key.slice(0, cut) !== r.sheet || col < r.c1 || col > r.c2) return false;
      if (r.r2 - r.r1 < rows.size) {
        for (let i = r.r1; i <= r.r2; i++) if (rows.has(i)) return true;
        return false;
      }
      return [...rows].some((n) => n >= r.r1 && n <= r.r2);
    }));
  let rest = b.formulas;
  const out: Formula[] = [];
  for (let more = true; more; ) {
    more = false;
    rest = rest.filter((x) => {
      if (!hit(x)) return true;
      mark(x.sheet, x.cell);
      out.push(x);
      more = true;
      return false;
    });
  }
  return out;
}

const show = (v: number): string => v.toLocaleString("en-US", { maximumFractionDigits: 4 });

function numbers(f: OfficeFile, say: Say, a: Answers, log: Log): void {
  const b = new Book(f);
  const told = a.columns ?? {};
  const known = new Set(b.sheets.flatMap((s) => Array.from({ length: s.cols }, (_, i) => columnKey(s, i + 1))));
  for (const key of Object.keys(told)) if (!known.has(key)) throw new DocError(`no column "${key}" in this file: write the sheet name, "!" and the column letter, such as "${[...known][0] ?? "Sheet1!A"}"`);
  const list = textNumbers(b, told);
  if (Object.keys(told).length) {
    // Câu trả lời đúng tên cột mà không đổi được gì thì nói ra, kẻo người gọi tưởng cột đó đã được đọc theo ý mình.
    const alone = textNumbers(b);
    for (const key of Object.keys(told)) {
      const [was, now] = [alone, list].map((all) => all.find((t) => columnKey(t.sheet, t.col) === key));
      if (was ? now?.sure === was.sure && now.cells.every((c, i) => c.reading && c.reading.value === was.cells[i]!.reading?.value) : !now) {
        log.notes.push(`the answer for ${key} changed nothing: ${was ? "every value there can be read one way only" : "no number or date there is stored as text"}`);
      }
    }
  }
  const changed: Array<{ sheet: Sheet; cell: Cell }> = [];
  let styles: Styles | undefined;
  for (const t of list) {
    const key = columnKey(t.sheet, t.col);
    if (!t.sure || t.reader || locked(t.sheet) || t.cells.some((c) => !c.reading)) {
      if (told[key] && t.reader) log.notes.push(`${key} was left as text: ${t.reader} may depend on it being text. Convert it by hand and check the result`);
      else if (told[key] && t.cells.some((c) => !c.reading)) throw new DocError(`${key}: ${quote(t.cells.find((c) => !c.reading)!.cell.text!)} cannot be read that way${t.why ? `: ${t.why}` : ""}. Look at the column again, or answer "text" to leave it`);
      continue;
    }
    // Số thật đang có trong cột mang định dạng nào thì ô mới theo định dạng đó, miễn là đọc lên vẫn ra đúng con số cũ: định dạng "$", "chia một nghìn" hay "%"
    // đóng trong nháy của ô bên cạnh làm "25.000.000 đ" thành $25,000,000. Ngày thì phải cùng thứ tự ngày, tháng: "01/11/2026" theo cột m/d/yy là thành 11/1/26.
    const near = new Map<string, number>();
    for (const c of t.sheet.cells) {
      const code = c.col === t.col && c.num !== undefined ? b.style(c)?.format : undefined;
      if (code && code !== "General" && code !== "@") near.set(code, (near.get(code) ?? 0) + 1);
    }
    const usual = [...near].sort((x, y) => y[1] - x[1])[0]?.[0];
    const p = f.patch(t.sheet.part);
    const done: Cell[] = [];
    for (const { cell, reading } of t.cells) {
      const n = cell.node;
      if (n.attr("cm") !== undefined || n.attr("vm") !== undefined) continue; // ô mang dữ liệu kèm (kiểu Stocks, Geography)
      const { value, format, as } = reading!;
      const like = usual !== undefined && (isDateFormat(format) ? dateOrder(usual) === dateOrder(format) && /yyy/i.test(usual) : PLAIN.test(usual) && PLAIN.test(format) && usual.includes("%") === format.includes("%") && decimals(usual) >= decimals(format)) ? usual : format;
      p.replace(n.start, n.end, element(n.raw, { ...attrsOf(n, ["t"]), s: String((styles ??= new Styles(b)).number(cell, like)) }, element(`${n.prefix}v`, {}, String(value))));
      log.numbers.set(`${t.sheet.part}!${cell.ref}`, { value, as, told: !!told[key] });
      done.push(cell);
    }
    if (!done.length) continue;
    if (told[key] && t.why) log.notes.push(`${key} was converted as you said, and still: ${t.why}`);
    changed.push(...done.map((cell) => ({ sheet: t.sheet, cell })));
    const date = isDateFormat(t.cells[0]!.reading!.format);
    say(key, `${count(done.length, date ? "date" : "number")} stored as text now ${done.length === 1 ? "a real" : "real"} ${date ? (done.length === 1 ? "date" : "dates") : done.length === 1 ? "number" : "numbers"}: ${places(t.cells.map((c) => `${c.cell.ref} ${quote(c.cell.text!, 16)} is ${date ? sayDate(c.reading!.value, b.from1904) : show(c.reading!.value)}`), 2)}`, done.length);
  }
  if (!styles) return;
  styles.write();
  const later = followers(b, changed);
  for (const { sheet, cell } of later) {
    const v = cell.node.at("s:v");
    if (!v) continue;
    const p = f.patch(sheet.part);
    p.remove(v);
    p.dropAttr(cell.node, "t");
    log.stale.add(`${sheet.part}!${cell.ref}`);
  }
  // Có công thức mà lệnh này không lần ra được hết thứ nó đọc thì cũng phải tính lại: để con số lưu sẵn cũ nằm đó là để người đọc tin một tổng sai.
  if (!b.formulas.length) return;
  const root = f.xml(f.main)!;
  const p = f.patch(f.main);
  const calc = root.at("s:calcPr");
  if (calc) p.setAttr(calc, "fullCalcOnLoad", "1");
  else p.insert(root, element(`${root.prefix}calcPr`, { fullCalcOnLoad: "1" }), "s:calcPr", WORKBOOK);
  if (calc?.attr("calcMode") === "manual") log.notes.push("this workbook calculates by hand (Formulas, Calculation Options): press F9 after opening it, so the totals below refresh");
}

/** Ô công thức sẽ hiện số khác sau khi sửa: người giữ sổ cần biết trước khi mở. */
export function newTotals(before: OfficeFile, after: OfficeFile, stale: ReadonlySet<string>): string[] {
  if (!stale.size) return [];
  const [old, now] = [new Book(before), new Book(after)];
  const out: string[] = [];
  let same = 0;
  for (const s of now.sheets) for (const c of s.cells) {
    if (!stale.has(`${s.part}!${c.ref}`)) continue;
    const was = old.sheets.find((x) => x.part === s.part)?.at.get(c.ref);
    const v = valueOf(now, s, c);
    if (v !== undefined && was?.num !== undefined && Math.abs(v - was.num) < 1e-9) same++;
    else if (v !== undefined) out.push(`${s.name}!${c.ref} was ${was?.error ?? (was?.num === undefined ? quote(was?.text ?? "") : show(was.num))}, will be ${show(v)}`);
  }
  const rest = stale.size - out.length - same;
  return [
    ...(out.length ? [`formulas that change once Excel recalculates: ${places(out, 6)}`] : []),
    ...(rest > 0 ? [`${count(rest, "more formula depends", "more formulas depend")} on the converted cells; Excel recalculates ${rest === 1 ? "it" : "them"} when the file opens`] : []),
  ];
}

// ---- Số âm chỉ tô đỏ ----

function negatives(f: OfficeFile, say: Say): void {
  const b = new Book(f);
  const used = new Set(b.sheets.filter((s) => !locked(s)).flatMap((s) => redCells(b, s)).map((c) => b.style(c)!.format));
  for (const n of f.xml(b.stylesPart)?.at("s:numFmts")?.each("s:numFmt") ?? []) {
    const code = n.attr("formatCode") ?? "";
    if (!used.has(code) || lockedFormat(b, code)) continue;
    const [pos, neg, ...rest] = sections(code);
    const fixed = [pos, neg!.replace(/^((?:\[[^\]]*\])*)/, "$1-"), ...rest].join(";");
    f.patch(b.stylesPart!).setAttr(n, "formatCode", fixed);
    say("number format", `${code} is now ${fixed}, so negatives carry a minus sign as well as red`);
  }
}

// ---- Cột hẹp hơn số ----

function widths(f: OfficeFile, say: Say): void {
  const b = new Book(f);
  for (const s of b.sheets) {
    if (locked(s)) continue;
    const need = new Map<number, number>();
    const narrow = narrowColumns(b, s).filter((x) => x.auto);
    for (const x of narrow) need.set(x.col, Math.max(need.get(x.col) ?? 0, Math.ceil((x.need + 0.4) * 100) / 100));
    if (!need.size) continue;
    const cols = s.root.at("s:cols");
    const list: Array<{ min: number; xml: string }> = [];
    const left = new Set(need.keys());
    for (const c of cols?.each("s:col") ?? []) {
      let from = Number(c.attr("min"));
      const to = Number(c.attr("max"));
      const put = (min: number, max: number, over: Record<string, string | undefined> = {}): void => {
        if (min <= max) list.push({ min, xml: c.clone({ min: String(min), max: String(max), ...over }) });
      };
      for (const n of [...need.keys()].filter((x) => x >= from && x <= to).sort((x, y) => x - y)) {
        put(from, n - 1);
        put(n, n, { width: String(Math.min(255, need.get(n)!)), customWidth: "1", bestFit: undefined });
        left.delete(n);
        from = n + 1;
      }
      put(from, to);
    }
    for (const n of left) list.push({ min: n, xml: element(`${s.root.prefix}col`, { min: String(n), max: String(n), width: String(Math.min(255, need.get(n)!)), customWidth: "1" }) });
    const xml = element(`${s.root.prefix}cols`, {}, list.sort((x, y) => x.min - y.min).map((x) => x.xml).join(""));
    const p = f.patch(s.part);
    if (cols) p.replace(cols.start, cols.end, xml);
    else p.insert(s.root, xml, "s:cols", WORKSHEET);
    const what = ["number", "text"].filter((k) => narrow.some((x) => x.kind === k)).map((k) => (k === "number" ? "numbers" : "text")).join(" and ");
    say(s.name, `${count(need.size, "column")} widened to fit the ${what}: ${places([...need.keys()].sort((x, y) => x - y).map(colName), 6)}`, need.size);
  }
}

// ---- Giữ yên hàng tiêu đề ----

function freeze(f: OfficeFile, say: Say): void {
  const b = new Book(f);
  for (const s of b.sheets) {
    const last = s.rows.at(-1) ?? 0;
    if (s.head === undefined || s.hidden || locked(s) || last - s.head <= 40 || frozen(s) || !freezable(s)) continue;
    const p = f.patch(s.part);
    const px = s.root.prefix;
    const view = s.root.at("s:sheetViews", "s:sheetView");
    const old = view?.at("s:pane");
    const cols = Number(old?.attr("xSplit") ?? 0);
    const at = `${colName(cols + 1)}${s.head + 1}`;
    const active = cols ? "bottomRight" : "bottomLeft";
    const pane = element(`${px}pane`, { ...(cols ? { xSplit: String(cols) } : {}), ySplit: String(s.head), topLeftCell: at, activePane: active, state: "frozen" });
    const inside = pane + element(`${px}selection`, { pane: active, activeCell: at, sqref: at });
    if (!view) p.insert(s.root, element(`${px}sheetViews`, {}, element(`${px}sheetView`, { workbookViewId: "0" }, inside)), "s:sheetViews", WORKSHEET);
    else {
      // Khung trên cùng bắt đầu từ ô ghi ở topLeftCell: đang cuộn tới giữa bảng mà giữ yên thì hàng tiêu đề nằm ngoài khung.
      p.dropAttr(view, "topLeftCell");
      for (const k of [...view.each("s:pane"), ...view.each("s:selection")]) p.remove(k);
      if (view.selfClosed) p.replace(view.open - 2, view.open, `>${inside}</${view.raw}>`);
      else p.replace(view.open, view.open, inside);
    }
    say(s.name, `row ${s.head} stays in view while scrolling`);
  }
}

// ---- In ----

function print(f: OfficeFile, say: Say): void {
  const b = new Book(f);
  const titles: Array<{ s: Sheet; ref: string }> = [];
  for (const s of b.sheets) {
    if (s.cells.length < 4 || s.hidden || locked(s)) continue;
    const info = printInfo(b, s);
    const plan = info.width * info.scale > info.room * OVER ? fitPlan(b, s) : undefined;
    if (plan) fit(f, s, plan);
    if (plan) say(s.name, `prints one page across${plan.landscape && !info.landscape ? ", on landscape paper" : ""}, at ${Math.round(plan.scale * 100)}% (text about ${+((info.size / info.scale) * plan.scale).toFixed(1)} pt)`);
    if (info.tall > LONG && !info.titles && s.head !== undefined) titles.push({ s, ref: `$${s.top}:$${s.head}` });
  }
  if (!titles.length) return;
  const root = f.xml(f.main)!;
  const p = f.patch(f.main);
  const px = root.prefix;
  const names = root.at("s:definedNames");
  const fresh: string[] = [];
  for (const { s, ref } of titles) {
    const full = `'${s.name.replace(/'/g, "''")}'!${ref}`;
    const old = names?.each("s:definedName").find((n) => n.attr("name") === "_xlnm.Print_Titles" && n.attr("localSheetId") === String(s.index));
    if (old) p.replace(old.open, old.close, escapeXml(`${old.text},${full}`)); // đã lặp cột: thêm hàng
    else fresh.push(element(`${px}definedName`, { name: "_xlnm.Print_Titles", localSheetId: String(s.index) }, escapeXml(full)));
    say(s.name, s.top === s.head ? `row ${s.head} repeats at the top of every printed page` : `rows ${s.top} to ${s.head} repeat at the top of every printed page`);
  }
  if (!fresh.length) return;
  if (names) p.replace(names.close, names.close, fresh.join(""));
  else p.insert(root, element(`${px}definedNames`, {}, fresh.join("")), "s:definedNames", WORKBOOK);
}

function fit(f: OfficeFile, s: Sheet, plan: { landscape: boolean; scale: number }): void {
  const p = f.patch(s.part);
  const px = s.root.prefix;
  const setup = s.root.at("s:pageSetup");
  // Người làm tự đặt chỗ ngắt trang: chế độ "co cho vừa" bỏ qua chúng, nên đặt tỉ lệ thay.
  const byHand = !!s.root.at("s:rowBreaks");
  const want: Record<string, string> = {
    ...(setup?.attr("paperSize") === undefined ? { paperSize: "9" } : {}),
    ...(plan.landscape ? { orientation: "landscape" } : {}),
    ...(byHand ? { scale: String(Math.floor(plan.scale * 100)) } : { fitToWidth: "1", fitToHeight: "0" }),
  };
  if (setup) {
    for (const [k, v] of Object.entries(want)) p.setAttr(setup, k, v);
    // Thiết lập riêng của máy in, lưu ở phần khác, còn ghi hướng giấy cũ.
    if (plan.landscape && setup.attr("orientation") !== "landscape") p.dropAttr(setup, "r:id");
  } else p.insert(s.root, element(`${px}pageSetup`, want), "s:pageSetup", WORKSHEET);
  if (byHand) return;
  const pr = s.root.at("s:sheetPr");
  const flag = pr?.at("s:pageSetUpPr");
  const el = element(`${px}pageSetUpPr`, { fitToPage: "1" });
  if (flag) p.setAttr(flag, "fitToPage", "1");
  else if (pr) p.insert(pr, el, "s:pageSetUpPr", ["s:tabColor", "s:outlinePr", "s:pageSetUpPr"]);
  else p.insert(s.root, element(`${px}sheetPr`, {}, el), "s:sheetPr", WORKSHEET);
}

export const SHEET_STEPS: Step[] = [
  { check: "number-text", run: numbers },
  { check: "negative-red", run: negatives },
  { check: "column-width", run: widths },
  { check: "table-header", run: freeze },
  { check: "print", run: print },
  {
    check: "doc-title",
    run: (f, say, a) => {
      const t = a.title ?? (titleProblem(f.title) ? sheetTitle(new Book(f)) : undefined);
      if (!t || t === f.title) return;
      f.setTitle(t);
      say("properties", `title set to ${quote(t)}`);
    },
  },
];
