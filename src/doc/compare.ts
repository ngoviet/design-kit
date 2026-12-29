import type { Log } from "./fix.js";
import type { OfficeFile } from "./pkg.js";
import type { ReadAs } from "./number-text.js";
import { Book, type Cell, isDateFormat, type Sheet } from "./sheet.js";
import { RUN_LOOK } from "./word.js";
import type { XNode } from "./xml.js";

/**
 * So tệp đã sửa với tệp gốc, từng phần tử một. Mỗi việc sửa khai trước những gì nó được đổi: "cha>con" là phần tử, "phần tử@thuộc tính" là thuộc tính.
 * Thứ gì ngoài danh sách mà khác đi là lỗi của kit, và tệp không được ghi ra.
 */
const FREE: Record<string, string[]> = {
  alt: ["wp:docPr@descr", "p:cNvPr@descr", "xdr:cNvPr@descr", "v:shape@alt", "wp:docPr>a:extLst", "p:cNvPr>a:extLst", "xdr:cNvPr>a:extLst"],
  heading: [...["pStyle", "pageBreakBefore", "numPr", "pBdr", "shd", "spacing", "ind", "contextualSpacing", "jc", "outlineLvl"].map((x) => `w:pPr>w:${x}`), ...["rFonts", ...Object.keys(RUN_LOOK)].map((x) => `w:rPr>w:${x}`)],
  spacing: ["w:pPr>w:spacing", "w:pPr>w:contextualSpacing"],
  "table-header": ["w:trPr>w:tblHeader", "a:tblPr@firstRow", "a:tc>a:txBody>a:p>a:r>a:rPr@b", "a:tc>a:txBody>a:p>a:r>a:rPr>a:solidFill", "a:tc>a:txBody>a:p>a:fld>a:rPr@b", "a:tc>a:txBody>a:p>a:fld>a:rPr>a:solidFill", "s:sheetView>s:pane", "s:sheetView>s:selection", "s:sheetView@topLeftCell"],
  language: ["w:rPr>w:lang", "a:rPr@lang"],
  "doc-title": ["cp:coreProperties>dc:title"],
  "slide-title": ["p:nvPr>p:ph", "p:cNvSpPr@txBox", "p:sp>p:spPr>a:noFill", "p:sp>p:spPr>a:ln", "p:sp>p:spPr>a:effectLst", "p:sp>p:txBody>a:lstStyle", "a:bodyPr>a:noAutofit", ...["vert", "wrap", "lIns", "tIns", "rIns", "bIns", "numCol", "anchor", "anchorCtr"].map((x) => `a:bodyPr@${x}`)],
  geometry: ["p:pic>p:spPr>a:xfrm"],
  "number-text": ["s:cellXfs@count", "s:numFmts@count", "s:calcPr@fullCalcOnLoad"],
  "negative-red": ["s:numFmt@formatCode"],
  "column-width": ["s:worksheet>s:cols"],
  print: ["s:sheetPr>s:pageSetUpPr", ...["paperSize", "orientation", "fitToWidth", "fitToHeight", "scale", "r:id"].map((x) => `s:pageSetup@${x}`)],
};
/** Phần tử được nối thêm con vào cuối; các con có sẵn vẫn phải y nguyên. */
const GROWS: Record<string, string[]> = { heading: ["w:styles"], "number-text": ["s:cellXfs", "s:numFmts"] };
/** Hộp chứa, kèm cha hợp lệ của nó: không còn gì bên trong thì coi như không có, vì lệnh sửa có thể phải tạo ra chúng. Nằm dưới cha khác thì là tệp hỏng. */
const BOX: Record<string, RegExp> = {
  "w:pPr": /^w:p$/, "w:rPr": /^w:(r|pPr)$/, "w:trPr": /^w:tr$/, "a:rPr": /^a:(r|fld|br)$/, "a:tblPr": /^a:tbl$/, "a:lstStyle": /:(txBody|txbx|rich|txPr)$/,
  "s:sheetPr": /^s:worksheet$/, "s:pageSetup": /^s:worksheet$/, "s:sheetViews": /^s:worksheet$/, "s:sheetView": /^s:sheetViews$/, "s:definedNames": /^s:workbook$/, "s:calcPr": /^s:workbook$/, "s:numFmts": /^s:styleSheet$/,
};

/**
 * Đoạn được phép mất đi khi dồn dòng trống. Viết riêng ở đây, không hỏi lại phán đoán của bước sửa: lớp chặn mà dùng chính phán đoán đó thì nó sai đâu, lớp chặn
 * bỏ qua đó.
 */
const LOUD = /^w:(numPr|pBdr|framePr|sectPr|pageBreakBefore|pPrChange|outlineLvl)$/;
function blankLine(p: XNode): boolean {
  if (p.name !== "w:p") return false;
  const box = p.at("w:pPr");
  if (box?.kids.some((k) => LOUD.test(k.name)) || !/^(auto|ffffff)$/i.test(box?.at("w:shd")?.attr("w:fill") ?? "auto")) return false;
  // Trong đoạn chỉ còn lượt chữ rỗng, dấu soát chính tả, dấu trang _GoBack; dấu cách có gạch chân hay nền màu thì người xem thấy nó.
  const loud = (r: XNode): boolean => (r.at("w:rPr")?.kids ?? []).some((k) => /^w:(u|highlight|bdr|strike|dstrike|em)$/.test(k.name) ? !/^(none|nil|0|false|off|white)$/i.test(k.attr("w:val") ?? "1") : k.name === "w:shd" && !/^(auto|ffffff)$/i.test(k.attr("w:fill") ?? "auto"));
  return p.kids.every((k) => {
    if (k.name !== "w:r") return /^w:(pPr|proofErr|bookmarkEnd)$/.test(k.name) || (k.name === "w:bookmarkStart" && k.attr("w:name") === "_GoBack");
    return k.kids.every((x) => x.name === "w:rPr" || (x.name === "w:t" && !x.text.trim() && !(x.text && loud(k))));
  });
}

/**
 * Số thẻ thuộc tính viết thừa: hộp thuộc tính (w:pPr, a:rPr…) và mỗi thẻ trong hộp chỉ được có một. Đếm trên cả cây, vì phần được phép đổi thì bước so từng
 * phần tử không nhìn vào.
 */
function doubled(root: XNode): number {
  let n = 0;
  const go = (x: XNode): void => {
    const names = x.kids.map((k) => k.name).filter((k) => /Pr$/.test(x.name) || /Pr$/.test(k));
    n += names.length - new Set(names).size;
    // Hộp thuộc tính phải đứng đầu đoạn, đầu lượt chữ.
    if (/^(w:[pr]|a:[pr])$/.test(x.name) && x.kids.findIndex((k) => k.name === `${x.name}Pr`) > 0) n++;
    x.kids.forEach(go);
  };
  go(root);
  return n;
}

export function differences(old: OfficeFile, now: OfficeFile, did: ReadonlySet<string>, log: Log): string[] {
  const given = (...but: string[]): Set<string> => new Set([...did].filter((d) => !but.includes(d)).flatMap((d) => FREE[d] ?? []));
  /** Phần nới của "heading" chỉ dành cho đoạn đã đổi kiểu, của "spacing" chỉ dành cho đoạn trong bài: bảng kiểu dùng chung thì không ai được đổi. */
  const [outside, inPara, inHeading] = [given("heading", "spacing"), given("heading"), given()];
  let free = outside;
  const base = [...did].flatMap((d) => GROWS[d] ?? []);
  let grows = new Set(base);
  const allowed = (path: string[], end: string): boolean => {
    let key = end;
    for (let i = path.length - 1; i >= 0 && i >= path.length - 5; i--) {
      key = `${path[i]}>${key}`;
      if (free.has(key)) return true;
    }
    return false;
  };
  const attrs = (n: XNode, path: string[]): string[] =>
    n.attrs.filter((a) => !a.raw.startsWith("xmlns") && !free.has(`${n.name}@${a.name}`) && !allowed(path, `${n.name}@${a.name}`) && !(n.name === "s:sheetView" && a.name === "workbookViewId")).map((a) => `${a.name}=${a.value}`).sort();
  const bare = (n: XNode, path: string[]): boolean => !!BOX[n.name]?.test(path.at(-1) ?? "") && !attrs(n, path).length && !kids(n, path).length && !n.text.trim().replace(/<[\s\S]*/, "");
  const kids = (n: XNode, path: string[]): XNode[] => {
    const here = [...path, n.name];
    return n.kids.filter((k) =>
      !allowed(here, k.name)
      && !(did.has("spacing") && n.name === "w:body" && blankLine(k))
      && !(did.has("print") && k.name === "s:definedName" && k.attr("name") === "_xlnm.Print_Titles")
      && !bare(k, here));
  };
  const books = did.has("number-text") ? { old: new Book(old), now: new Book(now) } : undefined;

  const styleId = (n: XNode): string | undefined => n.at("w:pPr", "w:pStyle")?.attr("w:val");
  /** Chỗ khác đầu tiên giữa hai nút, hay undefined. */
  const walk = (a: XNode, b: XNode, path: string[], cell?: (a: XNode, b: XNode) => string | undefined): string | undefined => {
    if (a.name !== "w:p") return step(a, b, path, cell);
    const outer = free;
    free = styleId(a) === styleId(b) ? inPara : inHeading;
    const why = step(a, b, path, cell);
    free = outer;
    return why;
  };
  const step = (a: XNode, b: XNode, path: string[], cell?: (a: XNode, b: XNode) => string | undefined): string | undefined => {
    const at = [...path.slice(-2), a.name].join(" > ");
    if (a.name !== b.name) return `${at} became ${b.name}`;
    if (a.name === "s:c" && cell) return cell(a, b);
    const [x, y] = [attrs(a, path), attrs(b, path)];
    if (x.join("\n") !== y.join("\n")) return `${at}: attributes ${x.filter((v) => !y.includes(v)).join(" ") || "none"} became ${y.filter((v) => !x.includes(v)).join(" ") || "none"}`;
    const [p, q] = [kids(a, path), kids(b, path)];
    if (p.length !== q.length && !(grows.has(a.name) && q.length > p.length)) return `${at}: ${p.length} children became ${q.length}`;
    if (!a.kids.length && !b.kids.length && a.text !== b.text) return `${at}: text changed`;
    for (const [i, k] of p.entries()) {
      const why = walk(k, q[i]!, [...path, a.name], cell);
      if (why) return why;
    }
    return undefined;
  };

  /** Một ô của trang tính: số mới phải đúng bằng chữ cũ, công thức phải nguyên chữ, kiểu ô chỉ khác định dạng số. */
  const cellOf = (part: string) => {
    // Ô không ghi địa chỉ của nó thì địa chỉ là chỗ đứng trong hàng, nên tra theo nút chứ không theo thuộc tính.
    const [was, now] = [books!.old, books!.now].map((x) => new Map(x.sheets.find((y) => y.part === part)?.cells.map((c) => [c.node, c])));
    return (a: XNode, b: XNode): string | undefined => one(part, a, b, was!.get(a), now!.get(b));
  };
  const one = (part: string, a: XNode, b: XNode, s: Cell | undefined, t: Cell | undefined): string | undefined => {
    const key = `${part}!${s?.ref ?? a.attr("r") ?? ""}`;
    const want = log.numbers.get(key);
    if (want !== undefined) {
      const [f, g] = [books!.old.styles[s?.style ?? -1], books!.now.styles[t?.style ?? -1]];
      const again = s?.text === undefined ? undefined : readAs(s.text, want.as, books!.old.from1904);
      if (!s?.text || s.rich || !t || again === undefined || Math.abs(again - want.value) > Math.abs(again) * 1e-12 || t.num !== want.value || t.formula !== undefined || !g || isDateFormat(g.format) !== /^[dmy]{3}$/.test(want.as) || !(want.told || leans(s, want.as, books!.old, books!.old.sheets.find((y) => y.part === part)!) === "yes")) return `${key}: ${s?.text ?? "?"} became ${t?.num ?? "?"}`;
      const plain = (n: XNode | undefined): string => (n?.attrs ?? []).filter((x) => !/^(numFmtId|quotePrefix|applyNumberFormat)$/.test(x.name)).map((x) => `${x.name}=${x.value}`).sort().join() + (n?.kids.map((k) => k.outer).join("") ?? "");
      return f && plain(f.node) !== plain(g.node) ? `${key}: the cell look changed` : undefined;
    }
    const same = (n: XNode): string => n.attrs.filter((x) => !(log.stale.has(key) && x.name === "t")).map((x) => `${x.name}=${x.value}`).sort().join() + n.kids.filter((k) => !(log.stale.has(key) && k.name === "s:v")).map((k) => k.outer).join("");
    return same(a) === same(b) ? undefined : `${key} changed`;
  };

  const out: string[] = [];
  // Tệp chưa có phần siêu dữ liệu mà được đặt tiêu đề: thêm đúng phần đó, chỉ mang tiêu đề, và một dòng khai ở mỗi sổ của gói.
  const core = did.has("doc-title") && !old.xml(old.corePart) ? now.corePart : undefined;
  if (old.names.join("|") !== now.names.filter((n) => n !== core).join("|")) out.push("the list of parts changed");
  if (core && now.xml(core)?.kids.map((k) => k.name).join() !== "dc:title") out.push(`${core}: more than a title`);
  for (const name of old.names) {
    const register = !!core && /^(\[content_types\]\.xml|_rels\/\.rels)$/i.test(name);
    grows = new Set(register ? [...base, "ct:Types", "rel:Relationships"] : base);
    if (did.has("negative-red") && /styles\.xml$/i.test(name)) {
      const codes = (f: OfficeFile): string[] => f.xml(name)?.at("s:numFmts")?.each("s:numFmt").map((n) => n.attr("formatCode") ?? "") ?? [];
      const after = codes(now);
      const odd = codes(old).find((c, i) => after[i] !== c && (/\[[<>=]/.test(c) || after[i]?.length !== c.length + 1 || after[i]!.replace(/;((?:\[[^\]]*\])*)-/, ";$1") !== c));
      if (odd) out.push(`${name}: the number format ${odd} changed by more than a minus sign`);
    }
    if (register && now.xml(name)!.kids.length > old.xml(name)!.kids.length + 1) out.push(`${name}: more than one new entry`);
    if (now.packed(name)?.equals(old.packed(name)!)) continue;
    const [a, b] = /\.(xml|rels|vml)$/i.test(name) ? [old.xml(name), now.xml(name)] : [undefined, undefined];
    const why = a && b ? (walk(a, b, [], books && cellOf(name)) ?? (did.has("column-width") ? columns(a, b) : undefined)) : "changed";
    if (why) out.push(`${name}: ${why}`);
    else if (a && b && doubled(b) > doubled(a)) out.push(`${name}: a property is written twice`);
  }
  return out;
}

/** Cột nào cũng giữ nguyên kiểu, nhóm, trạng thái ẩn; bề rộng chỉ được tăng. */
function columns(a: XNode, b: XNode): string | undefined {
  const [x, y] = [a, b].map((n) => n.at("s:cols")?.each("s:col") ?? []) as [XNode[], XNode[]];
  const edges = new Set([...x, ...y].flatMap((c) => [Number(c.attr("min")), Number(c.attr("max")), Number(c.attr("max")) + 1]));
  const find = (list: XNode[], n: number): XNode | undefined => list.find((c) => n >= Number(c.attr("min")) && n <= Number(c.attr("max")));
  const look = (c: XNode | undefined): string => (c?.attrs ?? []).filter((t) => !/^(min|max|width|customWidth|bestFit)$/.test(t.name)).map((t) => `${t.name}=${t.value}`).sort().join();
  for (const n of edges) {
    const [p, q] = [find(x, n), find(y, n)];
    if (look(p) !== look(q)) return `column ${n}: its look changed`;
    if (p && Number(q?.attr("width") ?? 0) < Number(p.attr("width") ?? 0)) return `column ${n} became narrower`;
  }
  return undefined;
}

/** Đọc lại một ô chữ đúng theo lối mà bước sửa khai, viết riêng với `number-text.ts`: lối đó mà không hợp với cách viết của ô thì không ra số nào. */
export function readAs(text: string, as: ReadAs, from1904: boolean): number | undefined {
  if (/^[dmy]{3}$/.test(as)) {
    const n = (/^\s*(\d+)[/.-](\d+)[/.-](\d+)(?:[ T]+(\d+):(\d+)(?::(\d+))?)?\s*$/.exec(text) ?? []).slice(1).map((x) => Number(x ?? 0));
    const at = (k: string): number => n[as.indexOf(k)]!;
    if (!n.length) return undefined;
    const year = at("y") < 100 ? at("y") + (at("y") < 50 ? 2000 : 1900) : at("y");
    const t = new Date(Date.UTC(year, at("m") - 1, at("d"), n[3], n[4], n[5]));
    return t.getUTCDate() === at("d") && t.getUTCMonth() === at("m") - 1 ? (t.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000 - (from1904 ? 1462 : 0) : undefined;
  }
  const digits = text.replace(/[^\d.,]/g, "").replace(/[.,]$/, "");
  // Nhóm hàng nghìn không bắt đầu bằng số 0: "0.375" chỉ đọc được theo dấu chấm thập phân.
  const ok = as === "" ? /^\d+$/ : as === "," ? /^(\d+|[1-9]\d{0,2}(\.\d{3})+)(,\d+)?$/ : /^(\d+|[1-9]\d{0,2}(,\d{3})+)(\.\d+)?$/;
  if (!ok.test(digits)) return undefined;
  const v = Number(as === "," ? digits.replace(/\./g, "").replace(",", ".") : digits.replace(/,/g, ""));
  return (/^\s*([-−–(])|[-−–]\s*$/.test(text) ? -v : v) / (/%/.test(text) ? 100 : 1);
}
const digitsOf = (t: string): string => t.replace(/[^\d.,]/g, "").replace(/[.,]$/, "");
const DAY = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?!\d)/;
/** Ba chữ số sau dấu: hàng nghìn hay số lẻ đều viết như vậy. */
const twoWays = (t: string): boolean => /^[1-9]\d{0,2}[.,]\d{3}$/.test(digitsOf(t));
interface Evidence {
  /** Dấu thập phân mà các ô chỉ đọc được một cách đang theo. */
  marks: Set<ReadAs>;
  days: Set<ReadAs>;
  /** Tên cột ghi đơn vị là đồng. */
  dong: boolean;
}
const evidence = new WeakMap<Sheet, Map<number, Evidence>>();
function evidenceOf(s: Sheet, col: number): Evidence {
  const all = evidence.get(s) ?? new Map<number, Evidence>();
  evidence.set(s, all);
  const old = all.get(col);
  if (old) return old;
  const out: Evidence = { marks: new Set(), days: new Set(), dong: false };
  // Tên cột có thể nằm ở ô gộp của tầng trên: "Công nợ (đ)" trải trên "Đầu kỳ | Cuối kỳ".
  const head = s.head ?? 0;
  const over = s.cells.filter((x) => x.col !== col && x.row <= head && x.row >= (s.top ?? head) && s.merged.some((m) => m.r1 === x.row && m.c1 === x.col && col >= m.c1 && col <= m.c2)).map((x) => x.text ?? "");
  const name = [...over, ...s.cells.filter((x) => x.col === col && x.row <= head).map((x) => x.text ?? "")].join(" \n ");
  out.dong = /(^|[^\p{L}])(vnđ|vnd|₫)(?!\p{L})|\(\s*(đồng|đ)\s*[)/]/iu.test(name) && !/(nghìn|ngàn|triệu|tỷ|tỉ|1[.,]?000)/iu.test(name);
  for (const { row, text } of s.cells.filter((x) => x.col === col)) {
    // Trên hàng tiêu đề là đầu trang ("Tỷ giá 25,450.50"): lối viết ở đó không nói gì về cột.
    if (text === undefined || row <= head) continue;
    const day = DAY.exec(text);
    if (day?.[3]!.length === 4 && Number(day[1]) > 12) out.days.add("dmy");
    if (day?.[3]!.length === 4 && Number(day[2]) > 12) out.days.add("mdy");
    if (day || twoWays(text) || !/^\D{0,5}\d[\d.,\s]*\D{0,6}$/.test(text) || !/[.,]/.test(digitsOf(text))) continue;
    const [comma, dot] = [readAs(text, ",", false), readAs(text, ".", false)];
    if ((comma === undefined) !== (dot === undefined)) out.marks.add(comma === undefined ? "." : ",");
  }
  all.set(col, out);
  return out;
}
/**
 * Ô chữ hai nghĩa ("350.000", "03/04/2026") mà đọc theo lối `as`: chính ô đó hay cột đó nói đúng vậy ("yes"), nói ngược lại ("no"), hay không nói gì ("open").
 * Viết riêng với `textNumbers`, để bước đổi số và bước so không cùng sai một kiểu.
 */
export function leans(c: Cell, as: ReadAs, b: Book, s: Sheet): "yes" | "no" | "open" {
  const text = c.text ?? "";
  const say = (forIt: boolean, against: boolean): "yes" | "no" | "open" => (against ? "no" : forIt ? "yes" : "open");
  const seen = evidenceOf(s, c.col);
  if (as === "dmy" || as === "mdy") {
    const m = DAY.exec(text);
    const [x, y, full] = [Number(m?.[1]), Number(m?.[2]), m?.[3]?.length === 4];
    if (!m || (full && (x > 12 || y > 12 || x === y))) return "yes";
    return say(seen.days.has(as) || (full && as === "dmy" && b.vietnamese), seen.days.has(as === "dmy" ? "mdy" : "dmy"));
  }
  if ((as !== "," && as !== ".") || !twoWays(text)) return "yes";
  // Tiền đồng không có số lẻ: "350.000 đ" là ba trăm năm mươi nghìn, dù dấu là chấm hay phẩy.
  const mark = /[.,]/.exec(digitsOf(text))![0];
  const dong = seen.dong || /(₫|đ|vnd|đồng)\.?\s*$/iu.test(text);
  return say(seen.marks.has(as) || (dong && mark !== as), seen.marks.has(as === "," ? "." : ",") || (dong && mark === as));
}
