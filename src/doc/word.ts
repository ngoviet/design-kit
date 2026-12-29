import type { OfficeFile } from "./pkg.js";
import { gridFaults } from "./sums.js";
import { altProblem, type AltPlace, count, distinct, type DocFinding, type DocReport, FontCount, LangCount, placeholderIn, places, quote, titleProblem } from "./text.js";
import type { XNode } from "./xml.js";

/** Cờ bật tắt của OOXML: có thẻ là bật, trừ khi ghi rõ 0, false, off. */
export const onOff = (n: XNode | undefined): boolean => !!n && !/^(0|false|off)$/i.test(n.attr("w:val") ?? "1");

/** Kiểu, phông chủ đề và mặc định của một tệp Word: tra được giá trị thật của một lượt chữ dù nó không ghi gì. */
export class WordStyles {
  private readonly byId = new Map<string, XNode>();
  private readonly normal: XNode | undefined;
  private readonly defaults: XNode | undefined;
  private readonly paraDefaults: XNode | undefined;
  private readonly theme = new Map<string, string>();
  readonly part: string | undefined;
  constructor(f: OfficeFile) {
    this.part = f.target(f.main, { type: "styles" });
    const root = f.xml(this.part);
    for (const s of root?.each("w:style") ?? []) {
      const id = s.attr("w:styleId");
      if (id) this.byId.set(id, s);
    }
    this.normal = [...this.byId.values()].find((s) => s.attr("w:type") === "paragraph" && /^(1|true|on)$/i.test(s.attr("w:default") ?? ""));
    this.defaults = root?.at("w:docDefaults", "w:rPrDefault", "w:rPr");
    this.paraDefaults = root?.at("w:docDefaults", "w:pPrDefault", "w:pPr");
    const fonts = f.xml(f.target(f.main, { type: "theme" }))?.all("a:fontScheme")[0];
    for (const [key, tag] of [["major", "a:majorFont"], ["minor", "a:minorFont"]] as const) {
      const face = fonts?.at(tag, "a:latin")?.attr("typeface");
      if (face) this.theme.set(key, face);
    }
  }
  /** Một kiểu rồi tới các kiểu nó dựa vào. */
  chain(id: string | undefined): XNode[] {
    const out: XNode[] = [];
    let s = id === undefined ? this.normal : this.byId.get(id);
    while (s && !out.includes(s)) {
      out.push(s);
      const base = s.at("w:basedOn")?.attr("w:val");
      s = base === undefined ? undefined : this.byId.get(base);
    }
    return out;
  }
  name(id: string | undefined): string {
    return (id === undefined ? undefined : this.byId.get(id)?.at("w:name")?.attr("w:val")) ?? "";
  }
  /** Mã của kiểu đoạn mang tên này; tên trong tệp là tên tiếng Anh ở mọi bản Word. Kiểu chữ có thể trùng tên, mà gán nó cho đoạn thì Word bỏ qua. */
  idOf(name: string): string | undefined {
    return [...this.byId].find(([, s]) => (s.attr("w:type") ?? "paragraph") === "paragraph" && s.at("w:name")?.attr("w:val")?.toLowerCase() === name)?.[0];
  }
  get normalId(): string | undefined {
    return this.normal?.attr("w:styleId");
  }
  has(id: string): boolean {
    return this.byId.has(id);
  }
  /** Các chỗ mà một kiểu đoạn lấy một thẻ: kiểu đó, các kiểu nó dựa vào, rồi mặc định của cả tệp. */
  given(id: string | undefined, group: "w:pPr" | "w:rPr", tag: string): XNode[] {
    return [...this.chain(id).map((s) => s.at(group, tag)), (group === "w:pPr" ? this.paraDefaults : this.defaults)?.at(tag)].filter((x): x is XNode => !!x);
  }
  /** Các chỗ khai thuộc tính đoạn, gần nhất trước. */
  private paraProps(p: XNode): XNode[] {
    return [p.at("w:pPr"), ...this.chain(p.at("w:pPr", "w:pStyle")?.attr("w:val")).map((s) => s.at("w:pPr")), this.paraDefaults].filter((x): x is XNode => !!x);
  }
  /** Một thuộc tính của đoạn, ví dụ ("w:spacing", "w:before"): từng thuộc tính thừa hưởng riêng. */
  para(p: XNode, tag: string, attr: string): string | undefined {
    return this.paraProps(p).map((x) => x.at(tag)?.attr(attr)).find((v) => v !== undefined);
  }
  paraTag(p: XNode, tag: string): XNode | undefined {
    return this.paraProps(p).map((x) => x.at(tag)).find(Boolean);
  }
  /** Các chỗ khai thuộc tính chữ, gần nhất trước. */
  private runProps(p: XNode, r: XNode): XNode[] {
    const own = r.at("w:rPr");
    const char = own?.at("w:rStyle")?.attr("w:val");
    const styles = [...(char === undefined ? [] : this.chain(char)), ...this.chain(p.at("w:pPr", "w:pStyle")?.attr("w:val"))];
    return [own, ...styles.map((s) => s.at("w:rPr")), this.defaults].filter((x): x is XNode => !!x);
  }
  font(p: XNode, r: XNode): string | undefined {
    for (const rp of this.runProps(p, r)) {
      const f = rp.at("w:rFonts");
      const theme = f?.attr("w:hAnsiTheme") ?? f?.attr("w:asciiTheme");
      if (theme) return this.theme.get(theme.slice(0, 5));
      const face = f?.attr("w:hAnsi") ?? f?.attr("w:ascii");
      if (face) return face;
    }
    return undefined;
  }
  /** Cỡ chữ tính bằng pt; Word mặc định 10 pt khi không nơi nào ghi. */
  size(p: XNode, r: XNode): number {
    for (const rp of this.runProps(p, r)) {
      const v = Number(rp.at("w:sz")?.attr("w:val"));
      if (v) return v / 2;
    }
    return 10;
  }
  bold(p: XNode, r: XNode): boolean {
    for (const rp of this.runProps(p, r)) {
      const b = rp.at("w:b");
      if (b) return onOff(b);
    }
    return false;
  }
  lang(p: XNode, r: XNode): string | undefined {
    for (const rp of this.runProps(p, r)) {
      const l = rp.at("w:lang")?.attr("w:val");
      if (l) return l;
    }
    return undefined;
  }
  /** Ngôn ngữ khai ở chính lượt chữ hay ở kiểu của nó, không phải lấy từ mặc định của cả tệp. */
  langSet(p: XNode, r: XNode): boolean {
    return this.runProps(p, r).some((x) => x !== this.defaults && !!x.at("w:lang")?.attr("w:val"));
  }
  /** Thẻ định dạng gần nhất của một lượt chữ, kể cả từ kiểu. */
  runTag(p: XNode, r: XNode, tag: string): XNode | undefined {
    return this.runProps(p, r).map((x) => x.at(tag)).find(Boolean);
  }
  /** Dấu cách của lượt chữ này có vẽ ra gì không: gạch chân, tô nền, kẻ khung, gạch ngang. */
  drawsBlank(p: XNode, r: XNode): boolean {
    return ["w:u", "w:highlight", "w:shd", "w:bdr", "w:strike", "w:dstrike", "w:em"].some((tag) => {
      const n = this.runProps(p, r).map((x) => x.at(tag)).find(Boolean);
      return !!n && (tag === "w:shd" ? !/^(auto|ffffff)$/i.test(n.attr("w:fill") ?? "auto") : !/^(none|nil|0|false|off|white)$/i.test(n.attr("w:val") ?? "1"));
    });
  }
  /** Cấp tiêu đề 1–9, hay undefined. Tên kiểu trong tệp luôn là "heading 1", kể cả ở Word tiếng Việt. */
  level(p: XNode): number | undefined {
    const own = p.at("w:pPr", "w:outlineLvl")?.attr("w:val");
    const chain = this.chain(p.at("w:pPr", "w:pStyle")?.attr("w:val"));
    const lvl = own ?? chain.map((s) => s.at("w:pPr", "w:outlineLvl")?.attr("w:val")).find((v) => v !== undefined);
    if (lvl !== undefined) return Number(lvl) < 9 ? Number(lvl) + 1 : undefined;
    const m = chain.map((s) => /^heading (\d)$/i.exec(s.at("w:name")?.attr("w:val") ?? "")).find(Boolean);
    return m ? Number(m[1]) : undefined;
  }
  align(p: XNode): string {
    const own = p.at("w:pPr", "w:jc")?.attr("w:val");
    return own ?? this.chain(p.at("w:pPr", "w:pStyle")?.attr("w:val")).map((s) => s.at("w:pPr", "w:jc")?.attr("w:val")).find(Boolean) ?? "left";
  }
}

export const OFF = { val: "0" };
/** Những gì làm nên dáng chữ, kèm giá trị của Word khi không nơi nào khai. */
export const RUN_LOOK: Record<string, Record<string, string>> = {
  b: OFF, bCs: OFF, i: OFF, iCs: OFF, caps: OFF, smallCaps: OFF, strike: OFF, dstrike: OFF, outline: OFF, shadow: OFF, emboss: OFF, imprint: OFF, color: { val: "auto" }, spacing: OFF, w: { val: "100" }, kern: OFF, position: OFF,
  sz: { val: "20" }, szCs: { val: "20" }, highlight: { val: "none" }, u: { val: "none" }, effect: { val: "none" }, bdr: { val: "nil" }, shd: { val: "clear", color: "auto", fill: "auto" }, vertAlign: { val: "baseline" }, em: { val: "none" },
};

const SKIP_IN = new Set(["w:txbxContent", "mc:Fallback", "w:del", "w:moveFrom", "w:pPr", "w:rPr"]);
/** Các lượt chữ của chính đoạn này: không lấy chữ trong khung chữ neo vào đoạn, không lấy chữ đã xoá khi theo dõi thay đổi. */
export function runsOf(p: XNode): XNode[] {
  const out: XNode[] = [];
  const go = (n: XNode): void => {
    for (const k of n.kids) {
      if (SKIP_IN.has(k.name)) continue;
      if (k.name === "w:r") out.push(k);
      go(k);
    }
  };
  go(p);
  return out;
}
export const runText = (r: XNode): string => r.kids.map((k) => (k.name === "w:t" ? k.text : k.name === "w:tab" ? "\t" : k.name === "w:br" || k.name === "w:cr" ? "\n" : k.name === "w:noBreakHyphen" ? "-" : "")).join("");
export const paraText = (p: XNode): string => runsOf(p).map(runText).join("");

/** Thuộc tính mà đoạn để cách dòng được mang: chúng chỉ dời chữ, không tự vẽ ra gì. */
const PLAIN_PPR = new Set(["pStyle", "keepNext", "keepLines", "widowControl", "suppressLineNumbers", "shd", "tabs", "suppressAutoHyphens", "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE", "autoSpaceDN", "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind", "contextualSpacing", "mirrorIndents", "jc", "textDirection", "textAlignment", "divId", "cnfStyle", "rPr"].map((x) => `w:${x}`));
/**
 * Đoạn trống chỉ để cách dòng. Kể ra thứ nó được mang chứ không kể thứ bị cấm: dòng chấm để điền tay, chỗ trống gạch chân, vạch màu, tài liệu con đều là đoạn
 * không chữ, và chẳng danh sách cấm nào kể hết. Dấu trang `_GoBack` do Word tự đặt thì được, miễn là nó mở và đóng ngay trong đoạn.
 */
function isSpacer(p: XNode, st: WordStyles): boolean {
  const seen = (tag: string): boolean => !!st.paraTag(p, tag);
  const fill = st.paraTag(p, "w:shd")?.attr("w:fill") ?? "auto";
  if (p.at("w:pPr")?.kids.some((k) => !PLAIN_PPR.has(k.name)) || seen("w:numPr") || seen("w:pBdr") || seen("w:framePr") || onOff(st.paraTag(p, "w:pageBreakBefore")) || !/^(auto|ffffff)$/i.test(fill)) return false;
  const marks = p.each("w:bookmarkStart").filter((b) => b.attr("w:name") === "_GoBack").map((b) => b.attr("w:id"));
  return p.kids.every((k) => {
    if (k.name === "w:r") return k.kids.every((x) => x.name === "w:rPr" || (x.name === "w:t" && !x.text.trim() && !(x.text && st.drawsBlank(p, k))));
    return k.name === "w:pPr" || k.name === "w:proofErr" || (/^w:bookmark(Start|End)$/.test(k.name) && marks.includes(k.attr("w:id")));
  });
}

/** Khối ở tầng thân bài, mở cả `w:sdt` (khung nội dung, mục lục). */
export function blocksOf(body: XNode): XNode[] {
  return body.kids.flatMap((k) => (k.name === "w:sdt" ? blocksOf(k.at("w:sdtContent") ?? k) : k.name === "w:p" || k.name === "w:tbl" ? [k] : []));
}

export interface WordTable {
  node: XNode;
  rows: XNode[];
  cols: number;
  merged: number;
  nested: number;
  /** Số hàng của phần tiêu đề: "Số lượng" trải trên "Nhập | Xuất | Tồn", còn "Tên hàng" gộp xuống hai hàng, thì là hai. */
  depth: number;
  /** Mọi hàng của phần tiêu đề được đánh dấu lặp lại. */
  header: boolean;
  /** Hàng đầu nhìn như hàng tiêu đề: ô nào cũng có chữ, không ô nào là số, và đậm hay có nền. */
  looksHeader: boolean;
  /** Bảng dữ liệu, không phải bảng để dàn trang (bảng không kẻ của đầu công văn, chỗ ký tên). */
  data: boolean;
}

/** Chữ của hàng đầu, để người đọc nhận ra bảng nào. */
export const firstRowText = (t: WordTable): string => cellsOf(t.rows[0]!).map(cellText).join(" | ");
const cellsOf = (row: XNode): XNode[] => row.kids.flatMap((k) => (k.name === "w:tc" ? [k] : k.name === "w:sdt" ? (k.at("w:sdtContent")?.each("w:tc") ?? []) : []));
const cellText = (c: XNode): string => c.all("w:p").map(paraText).join(" ").trim();
/** Chữ của bảng xếp theo lưới cột: ô gộp ngang nằm ở cột đầu của nó, nên ô "Cộng" kéo dài không đẩy con số sang cột khác. */
const gridOf = (t: WordTable): string[][] => t.rows.map((r) => {
  const line = Array<string>(Number(r.at("w:trPr", "w:gridBefore")?.attr("w:val") ?? 0) || 0).fill("");
  for (const c of cellsOf(r)) line.push(cellText(c), ...Array<string>(Math.max(0, (Number(c.at("w:tcPr", "w:gridSpan")?.attr("w:val") ?? 1) || 1) - 1)).fill(""));
  return line;
});
const visible = (b: XNode | undefined): boolean => !!b?.kids.some((k) => !/^(nil|none)$/.test(k.attr("w:val") ?? "nil"));
export const numberLike = (s: string): boolean => /^[\s\d.,%()+\-–/₫đ$€]*\d[\s\d.,%()+\-–/₫đ$€]*(vnđ|vnd|usd|kg|%)?$/i.test(s.trim());

/** Ô gộp dọc bắt đầu ở hàng đầu kéo tới hàng nào thì tiêu đề tới hàng đó. Kéo quá ba hàng thì hàng đầu là dữ liệu, không phải tiêu đề. */
function headerDepth(rows: XNode[]): number {
  const cells = (r: XNode): Array<{ at: number; merge: XNode | undefined }> => {
    let at = Number(r.at("w:trPr", "w:gridBefore")?.attr("w:val") ?? 0) || 0;
    return cellsOf(r).map((c) => {
      const mine = { at, merge: c.at("w:tcPr", "w:vMerge") };
      at += Number(c.at("w:tcPr", "w:gridSpan")?.attr("w:val") ?? 1) || 1;
      return mine;
    });
  };
  let open = new Set(rows[0] ? cells(rows[0]).filter((x) => x.merge?.attr("w:val") === "restart").map((x) => x.at) : []);
  let n = 1;
  while (n < rows.length) {
    open = new Set(cells(rows[n]!).filter((x) => open.has(x.at) && x.merge && x.merge.attr("w:val") !== "restart").map((x) => x.at));
    if (!open.size) break;
    n++;
  }
  return n > 3 || n >= rows.length ? 1 : n;
}

export function tableOf(node: XNode, st: WordStyles): WordTable {
  const rows = node.kids.flatMap((k) => (k.name === "w:tr" ? [k] : k.name === "w:sdt" ? (k.at("w:sdtContent")?.each("w:tr") ?? []) : []));
  const span = (c: XNode): number => Number(c.at("w:tcPr", "w:gridSpan")?.attr("w:val") ?? 1) || 1;
  const cols = Math.max(0, ...rows.map((r) => cellsOf(r).reduce((a, c) => a + span(c), 0)));
  const cells = rows.flatMap(cellsOf);
  const merged = cells.filter((c) => span(c) > 1 || (c.at("w:tcPr", "w:vMerge")?.attr("w:val") === "restart")).length;
  const nested = cells.reduce((a, c) => a + c.each("w:tbl").length, 0);
  const styles = st.chain(node.at("w:tblPr", "w:tblStyle")?.attr("w:val"));
  const own = node.at("w:tblPr", "w:tblBorders");
  // Kiểu bảng có kẻ mà người làm tắt nét ở từng ô: đầu công văn, chỗ ký tên, không phải bảng dữ liệu.
  const bared = cells.length > 0 && cells.every((c) => (c.at("w:tcPr", "w:tcBorders")?.kids.length ?? 0) > 3 && !visible(c.at("w:tcPr", "w:tcBorders")));
  const ruled = !bared && (own ? visible(own) : styles.some((s) => visible(s.at("w:tblPr", "w:tblBorders"))));
  const cellRuled = cells.some((c) => visible(c.at("w:tcPr", "w:tcBorders")));
  const styledFirst = styles.some((s) => s.each("w:tblStylePr").some((x) => x.attr("w:type") === "firstRow")) && firstRowOn(node);
  const head = rows[0] ? cellsOf(rows[0]) : [];
  const texts = head.map(cellText);
  const filledIn = (c: XNode | undefined): boolean => !/^(auto|ffffff)$/i.test(c?.at("w:tcPr", "w:shd")?.attr("w:fill") ?? "auto");
  const strong = (c: XNode): boolean => {
    if (filledIn(c)) return true;
    const runs = c.all("w:p").flatMap((p) => runsOf(p).filter((r) => runText(r).trim()).map((r) => st.bold(p, r)));
    return runs.length > 0 && runs.every(Boolean);
  };
  // Bảng hai cột mà cột nhãn đậm (hay có nền) từ trên xuống: hàng đầu đậm vì nó cũng có nhãn, không phải vì nó là tiêu đề.
  const labels = cols === 2 && rows.length > 1 && rows.slice(1).every((r) => { const c = cellsOf(r)[0]; return !!c && strong(c) && filledIn(c) === filledIn(head[0]); });
  const looksHeader = rows.length > 1 && head.length > 1 && !labels && texts.every((t) => t && !numberLike(t) && !t.endsWith(":")) && (styledFirst || head.every(strong));
  const filled = cells.filter((c) => cellText(c)).length;
  // Bảng hai cột "nhãn: giá trị" có tiêu đề ở cột đầu, không ở hàng đầu.
  const keyValue = cols === 2 && !looksHeader;
  const data = rows.length > 1 && cols > 1 && filled > cells.length / 3 && (ruled || cellRuled || styledFirst) && !keyValue && !/xã hội chủ nghĩa việt nam/iu.test(texts.join(" ").normalize("NFC"));
  const depth = headerDepth(rows);
  return { node, rows, cols, merged, nested, depth, header: rows.length > 0 && rows.slice(0, depth).every((r) => onOff(r.at("w:trPr", "w:tblHeader"))), looksHeader, data };
}

/** Các bảng của thân bài kèm tên gọi: hai bảng trong hai khung chữ neo ở cùng một đoạn vẫn mang hai tên, để câu trả lời chỉ tới đúng một bảng. */
export const wordTables = (doc: XNode, st: WordStyles, whereIs: (n: XNode) => string): Array<{ where: string; t: WordTable }> => distinct(doc.all("w:tbl").filter((x) => !x.up("w:tbl")).map((x) => ({ where: whereIs(x), t: tableOf(x, st) })));

/** Bảng bật định dạng riêng cho hàng đầu của kiểu bảng. Thiếu `w:tblLook` thì Word coi như tắt. */
function firstRowOn(t: XNode): boolean {
  const look = t.at("w:tblPr", "w:tblLook");
  const own = look?.attr("w:firstRow");
  if (own !== undefined) return /^(1|true|on)$/i.test(own);
  return (parseInt(look?.attr("w:val") ?? "0", 16) & 0x20) !== 0;
}

export const NUMBERED = /^((chương|phần|mục|điều|phụ lục|chapter|section|part|appendix)\s+[\divxlc]+(?![\p{L}\d])|[IVXLC]+[.)]\s|\d+(\.\d+)*[.)]?\s+\p{L})/iu;

/** Tên đoạn đã gõ sẵn số thứ tự ("2.Bảng giá", "A. Phạm vi", "2/ Bảng giá", "Câu 2. …"): rộng hơn `NUMBERED`, chỉ để biết có phải tắt số tự động của kiểu tiêu đề không. */
export const typedNumber = (text: string): boolean => NUMBERED.test(text) || /^(?:(?:chương|phần|mục|điều|khoản|câu|bước|bài|phụ lục|chapter|section|part|appendix|step|question)\s+)?(?:\d+(?:\.\d+)*|\p{L}|[ivxlc]+)\s*(?:[.)/:](?!\d)|[-–]\s)/iu.test(text);

/** Đoạn trông như tiêu đề mà không mang kiểu tiêu đề: ngắn, đậm hết hay to hơn chữ thường, đứng trước nội dung. */
export function fakeHeadings(blocks: XNode[], st: WordStyles): number[] {
  const sizes = new Map<number, number>();
  for (const p of blocks) if (p.name === "w:p") for (const r of runsOf(p)) sizes.set(st.size(p, r), (sizes.get(st.size(p, r)) ?? 0) + runText(r).length);
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;
  // Trước đoạn văn đầu tiên là đầu thư, trang bìa: tên công ty, tên văn bản in đậm ở đó không phải tiêu đề mục.
  const start = blocks.findIndex((b) => b.name === "w:p" && (st.level(b) || paraText(b).trim().length > 60));
  const out: number[] = [];
  blocks.forEach((p, i) => {
    if (p.name !== "w:p" || st.level(p)) return;
    const text = paraText(p).trim();
    if (text.length < 3 || text.length > 120 || !/\p{L}/u.test(text) || /[.;:,!?…]$/u.test(text) || /\t|\n/.test(text)) return;
    if (/^(title|subtitle|caption|toc|table of|header|footer|quote)/i.test(st.name(p.at("w:pPr", "w:pStyle")?.attr("w:val"))) || p.at("w:pPr", "w:numPr")) return;
    const runs = runsOf(p).filter((r) => runText(r).trim());
    if (!runs.every((r) => st.bold(p, r)) && !runs.every((r) => st.size(p, r) >= body + 2)) return;
    // Dòng giữa trang, đậm, thường là tên văn bản, quốc hiệu, chỗ ký; chỉ tính khi nó đánh số như tiêu đề.
    if ((i < start || !/^(left|both|start)$/.test(st.align(p))) && !NUMBERED.test(text)) return;
    const next = blocks.slice(i + 1).find((b) => b.name === "w:tbl" || paraText(b).trim());
    if (next) out.push(i);
  });
  return out;
}

/** Ảnh nằm trong nền của một khung không chữ: người đọc thấy một tấm ảnh như mọi ảnh khác. */
const filled = (d: XNode): boolean => d.all("wps:wsp").some((w) => !!w.at("wps:spPr", "a:blipFill")) && !d.all("w:t").some((t) => t.text.trim());

/** Khung vẽ gần nhất chứa nút này: logo nằm trong khung chữ là hình của chính nó, không phải của khung chữ. */
const frameOf = (n: XNode): XNode | undefined => {
  let up = n.parent;
  while (up && up.name !== "wp:inline" && up.name !== "wp:anchor") up = up.parent;
  return up;
};
/** Vật cần chữ thay thế trong một phần Word: ảnh, biểu đồ, SmartArt. Khung chữ và nét kẻ thì không. */
export function wordObjects(root: XNode): Array<{ kind: string; props: XNode; alt: string | undefined; decorative: boolean }> {
  const out: ReturnType<typeof wordObjects> = [];
  for (const d of root.all("wp:inline", "wp:anchor")) {
    const props = d.at("wp:docPr");
    if (!props) continue;
    const has = (...names: string[]): boolean => d.all(...names).some((x) => frameOf(x) === d);
    const kind = has("c:chart", "cx:chart") ? "chart" : has("dgm:relIds") ? "SmartArt" : has("pic:pic") || filled(d) ? "picture" : undefined;
    if (!kind) continue;
    out.push({ kind, props, alt: props.attr("descr") || props.attr("title"), decorative: props.all("adec:decorative").some((x) => /^(1|true)$/i.test(x.attr("val") ?? "")) });
  }
  // Ảnh VML của tệp cũ, chỉ khi nó không phải bản dự phòng (`all` đã bỏ `mc:Fallback`).
  for (const v of root.all("v:shape")) if (v.at("v:imagedata")) out.push({ kind: "picture", props: v, alt: v.attr("alt"), decorative: false });
  return out;
}

/** Các phần có chữ người đọc thấy: thân bài, đầu trang, chân trang, chú thích. */
export function wordParts(f: OfficeFile): string[] {
  return [f.main, ...f.rels(f.main).filter((r) => !r.external && /^(header|footer|footnotes|endnotes)$/.test(r.type)).map((r) => r.target)].filter((n, i, all) => f.has(n) && all.indexOf(n) === i);
}

/** Chỗ đứng đọc được của mọi thứ trong thân bài: "paragraph 6", "table 2", đếm như người đọc đếm. Đoạn không chữ (chỉ có ảnh) thì gọi theo thứ đứng trước nó. */
export function wordPlaces(blocks: XNode[]): { label: Map<XNode, string>; whereIs: (n: XNode) => string } {
  const label = new Map<XNode, string>();
  const beside = new Map<XNode, string>();
  let np = 0;
  let nt = 0;
  let last = "";
  for (const b of blocks) {
    if (b.name === "w:tbl" || paraText(b).trim()) label.set(b, (last = b.name === "w:tbl" ? `table ${++nt}` : `paragraph ${++np}`));
    else beside.set(b, last ? `after ${last}` : "at the top");
  }
  const whereIs = (n: XNode): string => {
    let at: XNode | undefined = n;
    while (at && !label.has(at) && !beside.has(at)) at = at.parent;
    return at ? (label.get(at) ?? beside.get(at)!) : "body";
  };
  return { label, whereIs };
}

/** Mọi hình cần chữ thay thế trong thân bài. */
export function wordAlts(f: OfficeFile): AltPlace[] {
  const doc = f.xml(f.main)!;
  const { whereIs } = wordPlaces(blocksOf(doc.at("w:body") ?? doc));
  return distinct(wordObjects(doc).map((o) => {
    const name = o.props.attr("name");
    return { where: `${whereIs(o.props)} · ${o.kind}${name ? ` ${name}` : ""}`, part: f.main, props: o.props, attr: o.props.name === "v:shape" ? "alt" : "descr", kind: o.kind, alt: o.alt, decorative: o.decorative };
  }));
}

export function checkWord(f: OfficeFile): DocReport {
  const st = new WordStyles(f);
  const doc = f.xml(f.main)!;
  const body = doc.at("w:body");
  const blocks = body ? blocksOf(body) : [];
  const out: DocFinding[] = [];
  const add = (gate: DocFinding["gate"], check: string, where: string, detail: string, fix: DocFinding["fix"] = "agent"): void => void out.push({ gate, check, where, detail, fix });
  const { label, whereIs } = wordPlaces(blocks);

  // ---- Chữ: phông, ngôn ngữ, chữ giữ chỗ ----
  const fonts = new FontCount();
  const langs = new LangCount();
  for (const part of wordParts(f)) {
    const root = f.xml(part)!;
    const place = part === f.main ? undefined : part.split("/").at(-1)!.replace(/\d*\.xml$/, "");
    for (const p of root.all("w:p")) {
      const where = place ?? whereIs(p);
      for (const r of runsOf(p)) {
        const t = runText(r);
        if (!t.trim()) continue;
        fonts.add(st.font(p, r), t, where);
        langs.add(t, st.lang(p, r));
      }
      const left = placeholderIn(paraText(p));
      if (left) add("hard", "placeholder", where, `placeholder text ${quote(left)} is still there`);
    }
  }
  out.push(...fonts.findings(), ...langs.findings("document"));

  // ---- Hình ----
  const pictures = wordAlts(f);
  for (const o of pictures) {
    const bad = o.decorative ? undefined : altProblem(o.alt);
    if (bad) add("hard", "alt", o.where, bad);
  }

  // ---- Bảng ----
  const tables = wordTables(doc, st, whereIs);
  for (const { where, t } of tables) {
    if (!t.data) continue;
    if (!t.header) {
      const partly = t.depth > 1 && onOff(t.rows[0]?.at("w:trPr", "w:tblHeader"));
      // Hàng đầu có con số ("Số phiếu | PX-0012") mà không có dáng tiêu đề: có thể là mẫu điền nhãn và giá trị, loại đó không có hàng tiêu đề nào để đánh dấu.
      const form = !t.looksHeader && !partly && /\d/.test(firstRowText(t));
      add(form ? "soft" : "hard", "table-header", where, partly ? `only the first of its ${t.depth} header rows is marked, so the next page shows half a header (${quote(firstRowText(t))})` : `the first row (${quote(firstRowText(t))}) is not marked as a header row, so it does not repeat on the next page and screen readers cannot name the columns${form ? ". A form made of labels and values has no header row: leave that one" : ""}`, t.looksHeader || partly ? "fix-doc" : "agent");
    }
    if (t.merged || t.nested) add("soft", "table-simple", where, `${[t.merged ? count(t.merged, "merged cell") : "", t.nested ? count(t.nested, "table") + " inside a cell" : ""].filter(Boolean).join(", ")}: a data table reads best as a plain rectangle`);
  }

  for (const { where, t } of tables) for (const x of gridFaults(gridOf(t))) add("hard", "sums", where, x);

  // ---- Tiêu đề ----
  const heads = blocks.filter((b) => b.name === "w:p" && paraText(b).trim()).map((p) => ({ p, level: st.level(p) })).filter((h): h is { p: XNode; level: number } => !!h.level);
  heads.forEach((h, i) => {
    const before = heads[i - 1]?.level ?? 0;
    if (i > 0 && h.level > before + 1) add("soft", "heading", whereIs(h.p), `heading ${quote(paraText(h.p))} jumps from level ${before} to level ${h.level}`);
  });
  const fake = fakeHeadings(blocks, st);
  if (fake.length > 1 || (fake.length && heads.length)) {
    add("soft", "heading", whereIs(blocks[fake[0]!]!), `${count(fake.length, "paragraph looks like a heading", "paragraphs look like headings")} but ${fake.length === 1 ? "uses" : "use"} no heading style: ${places(fake.map((i) => `${whereIs(blocks[i]!)} ${quote(paraText(blocks[i]!), 32)}`))}. Navigation, a table of contents and screen readers miss them`);
  }

  // ---- Khoảng cách ----
  const all = spacerRuns(blocks, st);
  const runs = all.filter((r) => r.length <= PUSH);
  if (crowded(runs) || all.length > runs.length) {
    const after = (r: XNode[]): string => {
      const i = blocks.indexOf(r[0]!);
      const prev = blocks.slice(0, i).reverse().find((b) => label.has(b));
      return prev ? `after ${label.get(prev)}` : "at the top";
    };
    // Cả chục dòng trống liền nhau thường là để đẩy phần sau sang trang: đổi thành khoảng cách thì trang vẫn vỡ khi chữ phía trên dài ra.
    for (const r of all) if (r.length > PUSH) add("soft", "spacing", after(r), `${count(r.length, "empty paragraph")} in a row: if they are there to start a new page, use a page break (Ctrl+Enter), which stays right when the text above grows`);
    if (crowded(runs)) add("soft", "spacing", after(runs[0]!), `${count(runs.flat().length, "empty paragraph")} used as spacing in ${count(runs.length, "place")}: set space before or after in the style instead, so a page break never leaves a gap at the top`, "fix-doc");
  }
  const padded = blocks.filter((b) => b.name === "w:p" && /[ \xa0]{3,}/.test(paraText(b).trimEnd()));
  if (padded.length) add("soft", "spacing", whereIs(padded[0]!), `${count(padded.length, "paragraph lines", "paragraphs line")} text up with runs of spaces (${places(padded.map(whereIs))}): use a tab stop, an indent or a table without borders`);

  const title = titleProblem(f.title);
  if (title) add("soft", "doc-title", "properties", title, wordTitle(f, st) ? "fix-doc" : "agent");

  // Nội dung chèn nguyên từ tệp HTML, RTF hay Word khác: nó nằm ở phần riêng, người đọc thấy mà phép đo ở đây thì không.
  const imported = doc.all("w:altChunk", "w:subDoc");
  const words = blocks.reduce((a, b) => a + b.all("w:t").reduce((n, t) => n + (t.text.match(/\S+/g)?.length ?? 0), 0), 0);
  return {
    size: [count([...label.keys()].filter((b) => b.name === "w:p").length, "paragraph"), count(tables.length, "table"), count(pictures.length, "picture"), count(words, "word")].join(", "),
    findings: out,
    notes: fonts.note,
    fonts: fonts.list.map((x) => x.font),
    ...(imported.length ? { gaps: Object.fromEntries(["placeholder", "alt", "table-header", "table-simple", "fonts", "language", "heading", "spacing", "sums"].map((id) => [id, `${count(imported.length, "part is", "parts are")} imported from another file and only Word opens ${imported.length === 1 ? "it" : "them"}: save the document in Word, then check again`])) } : {}),
  };
}

/**
 * Các dãy đoạn trống dùng để cách dòng, theo thứ tự. Đoạn trống giữa hai bảng, hay sau bảng ở cuối bài, là đoạn Word bắt phải có: không tính.
 * Đoạn trống mà kiểu của nó vẽ ra thứ gì (dấu đầu dòng, đường kẻ) hay ngắt trang, và đoạn trong khung nội dung, cũng không phải chỗ cách dòng.
 */
export function spacerRuns(blocks: XNode[], st: WordStyles): XNode[][] {
  const out: XNode[][] = [];
  const blank = (b: XNode | undefined): boolean => b?.name === "w:p" && b.parent?.name === "w:body" && isSpacer(b, st);
  for (let i = 0; i < blocks.length; i++) {
    if (!blank(blocks[i])) continue;
    const run = [blocks[i]!];
    while (blank(blocks[i + 1])) run.push(blocks[++i]!);
    const prev = blocks[i - run.length];
    const next = blocks[i + 1];
    if (prev?.name === "w:tbl" && (!next || next.name === "w:tbl")) run.shift();
    // Chiều cao của chúng không có chỗ để dời tới: bảng ở đầu trang (chừa chỗ cho giấy in sẵn đầu thư), hay đoạn dưới luôn sang trang mới.
    const boxed = (b: XNode | undefined): boolean => b?.name === "w:p" && (visible(st.paraTag(b, "w:pBdr")) || !/^(auto|ffffff)$/i.test(st.paraTag(b, "w:shd")?.attr("w:fill") ?? "auto"));
    // Hai đoạn cùng có khung hay nền thì nhập làm một khi hết dòng trống ở giữa; cạnh hình, bảng cho chữ chạy vòng thì khoảng cách bị hình nuốt mất.
    const above = blocks.slice(Math.max(0, i - run.length - 2), i - run.length + 1);
    const floats = above.some((b) => b.all("wp:anchor").some((a) => !a.at("wp:wrapNone")) || b.all("w:pict").length > 0 || !!b.at("w:tblPr", "w:tblpPr")) || !!next?.all("wp:anchor", "w:pict").length;
    const stuck = (boxed(prev) && boxed(next)) || floats || (!prev && next?.name === "w:tbl") || (next?.name === "w:p" && onOff(st.paraTag(next, "w:pageBreakBefore")));
    if (run.length && (prev || next) && !stuck) out.push(run);
  }
  return out;
}
/** Nhiều tới mức đáng nói: quá hai đoạn trống trong cả bài, hay hai đoạn liền nhau. Một dòng trống lẻ thì để yên. */
/** Nhiều dòng trống liền nhau hơn mức này thì không còn là khoảng cách giữa hai đoạn. */
export const PUSH = 8;
export const crowded = (runs: XNode[][]): boolean => runs.flat().length > 2 || runs.some((r) => r.length > 1);

/** Tiêu đề có ở mọi văn bản, không nói văn bản này về việc gì. */
const STOCK = /^(mục lục|lời (?:cảm ơn|nói đầu|mở đầu|cam đoan|tựa)|(?:phần )?mở đầu|giới thiệu|tổng quan|tóm tắt|cộng h(?:oà|òa) xã hội|(?:table of )?contents|introduction|overview|abstract|summary|foreword|preface|acknowledge?ments?)(?!\p{L})/iu;
/**
 * Tên văn bản để tự ghi vào siêu dữ liệu: đoạn kiểu Title; không có thì tiêu đề cấp 1, khi nó là dòng chữ đầu tiên, là tiêu đề cấp 1 duy nhất và nói được
 * chuyện riêng của văn bản này. Còn lại chỉ gợi ý (`guess`), vì "MỤC LỤC", "Điều 1. Đối tượng" ghi vào tên tệp thì không ai được nhắc xem lại nữa.
 */
export function wordTitle(f: OfficeFile, st: WordStyles, guess = false): string | undefined {
  const body = f.xml(f.main)?.at("w:body");
  const ps = body ? blocksOf(body).filter((b) => b.name === "w:p" && paraText(b).trim()) : [];
  const own = ps.find((p) => /^title$/i.test(st.name(p.at("w:pPr", "w:pStyle")?.attr("w:val")))) ?? ps.find((p) => st.level(p) === 1 && (guess || (p === ps[0] && ps.filter((x) => st.level(x) === 1).length === 1 && !typedNumber(paraText(p).trim()))) && !STOCK.test(paraText(p).trim().normalize("NFC")));
  const t = own && paraText(own).replace(/\s+/g, " ").trim();
  return t ? t.slice(0, 200) : undefined;
}
