import type { OfficeKind } from "./pkg.js";
import type { XNode } from "./xml.js";

/** Các phép xét chữ dùng chung cho Word, PowerPoint, Excel và PDF. */

export type DocKind = OfficeKind | "pdf";

export interface DocFinding {
  gate: "hard" | "soft";
  check: string;
  /** Chỗ đứng đọc được: "paragraph 12", "slide 3 · Title 1", "Kho!H12", "page 2". */
  where: string;
  detail: string;
  /** Ai sửa: lệnh fix-doc, agent (cần hiểu ý), hay tệp nguồn (PDF không sửa thẳng). */
  fix: "fix-doc" | "agent" | "source";
}

export interface DocReport {
  /** "12 slides", "3 sheets, 420 cells"… */
  size: string;
  findings: DocFinding[];
  /** Số đo đáng biết mà không phải lỗi. */
  notes: string[];
  /** Phông dùng cho chữ, nhiều trước ít sau: để biết bộ vẽ có thay phông không. */
  fonts?: string[];
  /** Phép đo mà đọc tệp thôi chưa đủ để kết luận, và vì sao. */
  gaps?: Record<string, string>;
  /** Công thức chưa biết kết quả nằm ở chỗ không in ra: vẽ cả tệp cũng không thấy. */
  unseen?: string;
}

export const snippet = (s: string, n = 48): string => {
  const one = s.replace(/\s+/g, " ").trim();
  const chars = [...one];
  return chars.length > n ? `${chars.slice(0, n - 1).join("").trimEnd()}…` : one;
};
export const quote = (s: string, n?: number): string => `"${snippet(s, n)}"`;

/** "12 slides", "1 slide". */
export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** Thêm vào danh sách của một khoá. Chép lại cả danh sách mỗi lần thêm thì cột 20.000 ô mất cả phút. */
export function into<K, T>(m: Map<K, T[]>, k: K, v: T): void {
  const list = m.get(k);
  if (list) list.push(v);
  else m.set(k, [v]);
}

/** Vài chỗ đầu, rồi còn bao nhiêu. */
export const places = (list: string[], n = 3): string => (list.length > n ? `${list.slice(0, n).join(", ")} and ${list.length - n} more` : list.join(", "));

/** Chữ giữ chỗ của khuôn mẫu. "TODO" chỉ tính khi viết hoa: "todo" là chữ thường gặp trong tiếng Tây Ban Nha. */
const PLACEHOLDER = [
  /\blorem ipsum\b/i,
  /(?:^|[^\p{L}])(TODO|FIXME|TBD)(?![\p{L}\p{N}])/u,
  // "[Ghi chú]", "[Nhập khẩu]", "[Type C]", phím "[Enter]" là chữ thường; chữ giữ chỗ thì nói phải điền gì.
  /\[\s*(?:(?:insert|enter|add|your|điền|nhập|chèn|ghi)\s+(?!(?:chú|khẩu|kho|hàng|nhớ|âm|đè|môn|cuộc|học|tịch|viện|nhận)(?!\p{L}))[^\]]{1,60}|type\s+(?![\p{L}\d-]{1,3}\s*\])[^\]]{1,60}|(?:company name|tên công ty)[^\]]{0,60})\]?/iu,
  /\bclick (?:or tap )?(?:here )?to (?:add|edit|enter)\b/i,
  /(?:bấm|nhấp|nhấn)(?: hoặc (?:gõ|nhấn|chạm)(?: nhẹ)?)? (?:vào đây để (?:thêm|nhập|chỉnh sửa)|để (?:thêm|nhập|chỉnh sửa) (?:kiểu|văn bản|tiêu đề|phụ đề|nội dung|ghi chú|chữ|hình|ảnh|biểu tượng))/iu,
];
export function placeholderIn(s: string): string | undefined {
  for (const re of PLACEHOLDER) {
    const m = re.exec(s);
    if (m) return snippet(m[1] ?? m[0]);
  }
  return undefined;
}

/** Chữ có dấu chỉ tiếng Việt dùng. "é", "ô", "ã" có trong nhiều tiếng nên không tính. */
const VIET = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/iu;
export const isVietnamese = (s: string): boolean => VIET.test(s.normalize("NFC"));
/**
 * Cả bài là tiếng Việt: từ một phần ba số từ mang chữ chỉ tiếng Việt có. Đo 29/12/2026 trên tài liệu của kit: bài tiếng Việt 39–57%,
 * bài tiếng Anh có vài tên Việt dưới 1%. Tài liệu song ngữ nằm giữa hai mức đó, nên không tính.
 */
export function mostlyVietnamese(s: string): boolean {
  const words = s.normalize("NFC").match(/\p{L}+/gu) ?? [];
  return words.length >= 8 && words.filter((w) => VIET.test(w)).length >= words.length / 3;
}

/** Phông mã cũ của Việt Nam (TCVN3, VNI): chữ gõ dưới chúng không phải Unicode. */
export const isLegacyFont = (f: string): boolean => /^\.?Vn[A-Z]/.test(f) || /^VNI[- ]/i.test(f);
/** Phông ký hiệu, công thức, emoji: không tính là một họ phông chữ. */
/** Con chữ chỉ đọc đúng khi còn đúng phông này: bộ mã cũ, hay phông hình vẽ. */
export const codedFont = (f: string | undefined): boolean => !!f && (isLegacyFont(f) || isSymbolFont(f));
export const isSymbolFont = (f: string): boolean => /^(symbol|wingdings|webdings|marlett|opensymbol|cambria math|.*(emoji|symbols?|icons?)\b.*|ms gothic|ms mincho)/i.test(f);
/** Họ phông, bỏ chữ chỉ độ đậm: "Segoe UI Semibold" cùng họ với "Segoe UI". */
export const family = (f: string): string => f.trim().replace(/\s+(thin|extra ?light|light|semi ?light|regular|medium|semi ?bold|demi ?bold|bold|extra ?bold|black|heavy|italic)$/i, "");

/** Đếm chữ theo phông rồi nói: quá hai họ, và phông mã cũ. */
export class FontCount {
  private readonly by = new Map<string, { n: number; first: string }>();
  add(font: string | undefined, text: string, where: string): void {
    const n = (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
    if (!font || !n || isSymbolFont(font)) return;
    const f = family(font);
    const seen = this.by.get(f);
    if (seen) seen.n += n;
    else this.by.set(f, { n, first: where });
  }
  get list(): Array<{ font: string; share: number; first: string }> {
    const total = [...this.by.values()].reduce((a, x) => a + x.n, 0);
    return [...this.by].map(([font, x]) => ({ font, share: x.n / total, first: x.first })).sort((a, b) => b.share - a.share);
  }
  get note(): string[] {
    return this.list.length ? [`fonts: ${this.list.slice(0, 4).map((x) => `${x.font} ${Math.round(x.share * 100)}%`).join(", ")}`] : [];
  }
  findings(): DocFinding[] {
    const out: DocFinding[] = [];
    const old = this.list.filter((x) => isLegacyFont(x.font));
    if (old.length) {
      out.push({ gate: "soft", check: "fonts", where: old[0]!.first, fix: "agent", detail: `text set in ${old.map((x) => x.font).join(", ")}, a pre-Unicode Vietnamese font: search, copy and screen readers get the wrong letters. Convert the text to Unicode, then change the font` });
    }
    const now = this.list.filter((x) => !isLegacyFont(x.font));
    if (now.length > 2) {
      const pct = (s: number): string => (s < 0.01 ? "under 1%" : `${Math.round(s * 100)}%`);
      out.push({ gate: "soft", check: "fonts", where: now[2]!.first, fix: "agent", detail: `${now.length} font families, at most 2: ${now.slice(0, 5).map((x) => `${x.font} ${pct(x.share)}`).join(", ")}${now.length > 5 ? "…" : ""}; ${now[2]!.font} first appears here` });
    }
    return out;
  }
}

/** Chữ thay thế là tên tệp, đường dẫn hay tên máy đặt: đọc lên không ai hiểu hình có gì. */
const ALT_FILE = /\.(png|jpe?g|gif|bmp|svg|emf|wmf|tiff?|webp|heic|avif)\b/i;
const ALT_PATH = /^[a-z]:[\\/]|^\\\\|^(file|https?):\/\/|^\/(users|home|tmp|var)\//i;
const ALT_AUTO = /^(image|picture|photo|img|graphic|screenshot|chart|diagram|shape|object|hình ảnh|hình|ảnh|biểu đồ)[\s_-]*\d*$/iu;
export function altProblem(alt: string | undefined): string | undefined {
  const t = alt?.trim() ?? "";
  if (!t) return "no alt text";
  if (ALT_PATH.test(t)) return "alt text is a file path, which also shows folder names to every reader";
  if (ALT_FILE.test(t)) return `alt text ${quote(t)} is a file name`;
  if (ALT_AUTO.test(t)) return `alt text ${quote(t)} says nothing about the picture`;
  return undefined;
}

/** Một hình cần chữ thay thế, và chỗ ghi nó trong tệp. `where` là tên gọi dùng ở cả bảng phát hiện lẫn tệp trả lời của lệnh sửa. */
export interface AltPlace {
  where: string;
  part: string;
  props: XNode;
  attr: "descr" | "alt";
  kind: string;
  alt: string | undefined;
  decorative: boolean;
}
/** Hai hình trùng tên ở cùng một chỗ thì hình sau thêm "(2)", để mỗi tên chỉ đúng một hình. Tên "Ảnh (2)" có sẵn trong tệp thì vẫn là của hình đang mang nó. */
export function distinct<T extends { where: string }>(list: T[]): T[] {
  const own = new Set(list.map((x) => x.where));
  const used = new Set<string>();
  return list.map((x) => {
    let where = x.where;
    for (let n = 2; used.has(where); n++) if (!own.has(`${x.where} (${n})`)) where = `${x.where} (${n})`;
    used.add(where);
    return where === x.where ? x : { ...x, where };
  });
}

/** Tiêu đề trong siêu dữ liệu: có, và không phải tên máy đặt hay tên tệp. */
export function titleProblem(title: string): string | undefined {
  const t = title.trim();
  if (!t) return "the document has no title in its properties: an exported PDF shows the file name instead";
  if (/^(word document|document\d*|powerpoint presentation|pptxgenjs presentation|presentation\d*|untitled|book\d*|bản trình bày powerpoint|tài liệu\d*|slide 1)$/iu.test(t) || /\.(docx?|pptx?|xlsx?|pdf|indd|odt)$/i.test(t) || /^microsoft \w+ - /i.test(t)) {
    return `the title in its properties is ${quote(t)}, which does not name the topic`;
  }
  return undefined;
}

/** Từ chức năng tiếng Anh không trùng với chữ Việt không dấu ("to", "in", "do", "on" thì trùng). */
const ENGLISH = /\b(the|of|and|for|with|is|are|from|this|that|your|our|you|by|be|have|will|not|or)\b/gi;
const looksEnglish = (s: string): boolean => !isVietnamese(s) && (s.match(/\p{L}+/gu)?.length ?? 0) >= 5 && new Set(s.toLowerCase().match(ENGLISH)).size >= 2;
/**
 * Ngôn ngữ nên khai cho một lượt chữ. Trong câu tiếng Việt, lượt đang khai tiếng Anh hay không khai gì là của tiếng Việt, kể cả khi riêng nó không có
 * dấu ("cho", "trong"); chữ khai một tiếng khác hẳn (Trung, Pháp) thì người viết đã chọn. Câu tiếng Anh và câu không rõ tiếng thì giữ như cũ.
 */
export function langFor(sentence: string, run: string, old: string | undefined, mostlyViet: boolean): string | undefined {
  if (isVietnamese(run)) return "vi-VN";
  const loose = !old || /^en\b/i.test(old);
  if (isVietnamese(sentence)) return loose ? "vi-VN" : old;
  return loose && mostlyViet && !looksEnglish(sentence) ? "vi-VN" : old;
}

/** Ngôn ngữ khai cho chữ: ghi số chữ Việt theo ngôn ngữ đang khai. */
export class LangCount {
  private viet = 0;
  private wrong = 0;
  private none = 0;
  private total = 0;
  private readonly wrongAs = new Map<string, number>();
  add(text: string, lang: string | undefined): void {
    const n = (text.match(/\p{L}/gu) ?? []).length;
    this.total += n;
    if (!lang) this.none += n;
    if (!isVietnamese(text)) return;
    this.viet += n;
    if (lang && /^vi\b/i.test(lang)) return;
    this.wrong += n;
    this.wrongAs.set(lang ?? "none", (this.wrongAs.get(lang ?? "none") ?? 0) + n);
  }
  /** Phần lớn chữ là tiếng Việt. */
  get vietnamese(): boolean {
    return this.viet > this.total / 2;
  }
  findings(where: string): DocFinding[] {
    if (this.viet && this.wrong > this.viet / 5) {
      const as = [...this.wrongAs].sort((a, b) => b[1] - a[1])[0]![0];
      return [{ gate: "soft", check: "language", where, fix: "fix-doc", detail: `${Math.round((this.wrong / this.viet) * 100)}% of the Vietnamese text is declared ${as === "none" ? "in no language" : as}: spell-check underlines it, screen readers read it with the wrong voice, and an exported PDF carries the wrong language` }];
    }
    if (this.total && this.none > this.total / 2) return [{ gate: "soft", check: "language", where, fix: "agent", detail: "most of the text declares no language: set the proofing language, so screen readers pick the right voice" }];
    return [];
  }
}
