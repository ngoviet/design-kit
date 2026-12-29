import { differences } from "./compare.js";
import { newTotals, SHEET_STEPS } from "./fix-sheet.js";
import { SLIDE_STEPS } from "./fix-slides.js";
import { WORD_STEPS } from "./fix-word.js";
import type { ReadAs } from "./number-text.js";
import { DocError, OfficeFile, type OfficeKind } from "./pkg.js";
import { Book, type ColumnAnswer, sheetAlts } from "./sheet.js";
import { Deck, slideAlts } from "./slides.js";
import { type AltPlace, places, quote } from "./text.js";
import { onOff, wordAlts } from "./word.js";

/** Những gì chỉ người hiểu nội dung nói được. */
export interface Answers {
  title?: string;
  /** Chữ thay thế theo tên hình; null khi hình chỉ để trang trí. */
  alt?: Record<string, string | null>;
  /** Cấp tiêu đề theo đoạn (Word). */
  headings?: Record<string, number>;
  /** Bảng có hàng đầu đúng là hàng tiêu đề (Word, PowerPoint). */
  tables?: Record<string, true>;
  /** Cách đọc số, ngày của một cột (Excel). */
  columns?: Record<string, ColumnAnswer>;
}
export type Say = (where: string, what: string, n?: number) => void;
/** Sổ chung của một lượt sửa. */
export interface Log {
  /** Điều người dùng nên biết mà không phải một chỗ sửa. */
  notes: string[];
  /** Ô chữ đã thành số, "phần!ô": giá trị, đã đọc theo lối nào, và người dùng có nói cách đọc cột đó không. Bước so cuối đọc lại từng ô theo đúng lối đã khai. */
  numbers: Map<string, { value: number; as: ReadAs; told: boolean }>;
  /** Ô công thức đã bỏ giá trị lưu sẵn vì giá trị đó tính từ số cũ. */
  stale: Set<string>;
}
/** Một việc sửa. Mỗi việc mở lại tệp từ byte của việc trước, nên vị trí vá luôn khớp với tệp đang vá. */
export interface Step {
  check: string;
  run: (f: OfficeFile, say: Say, a: Answers, log: Log) => void;
}
export interface Done {
  check: string;
  n: number;
  where: string;
  what: string;
}

export const altsOf = (f: OfficeFile): AltPlace[] => (f.kind === "docx" ? wordAlts(f) : f.kind === "pptx" ? slideAlts(new Deck(f)) : sheetAlts(new Book(f)));

const alts: Step = {
  check: "alt",
  run: (f, say, a, log) => {
    const list = altsOf(f);
    known("picture", a.alt, list.map((x) => x.where));
    for (const [where, text] of Object.entries(a.alt ?? {})) {
      const o = list.find((x) => x.where === where)!;
      if (text === null && o.attr !== "descr") {
        log.notes.push(`${where} is an old-style (VML) picture, which cannot be marked as decoration: give it a short description, or insert the picture again in Word`);
        continue;
      }
      const p = f.patch(o.part);
      p.setAttr(o.props, o.attr, text ?? "");
      if (text === null) {
        const { prefix, decl } = o.props.drawing;
        const list = o.props.at("a:extLst");
        const mark = '<adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/>';
        const ext = (ns: string): string => `<${prefix}ext${ns} uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}">${mark}</${prefix}ext>`;
        if (list) p.insert(list, ext(decl), "a:ext", []);
        else p.insert(o.props, `<${prefix}extLst${decl}>${ext("")}</${prefix}extLst>`, "a:extLst", ["a:hlinkClick", "a:hlinkHover", "a:extLst"]);
      }
      say(where, text === null ? "marked as decoration" : `alt text set to ${quote(text)}`);
    }
  },
};

/** Câu trả lời trỏ tới một chỗ không có trong tệp: dừng và nói rõ, vì im lặng thì người gọi tưởng đã sửa. */
export function known(kind: string, asked: Record<string, unknown> | undefined, have: string[]): void {
  for (const k of Object.keys(asked ?? {})) if (!have.includes(k)) throw new DocError(`no ${kind} called "${k}" in this file. Here: ${places(have.map((x) => `"${x}"`), 8) || "none"}`);
}

const STEPS: Record<OfficeKind, Step[]> = { docx: [alts, ...WORD_STEPS], pptx: [alts, ...SLIDE_STEPS], xlsx: [alts, ...SHEET_STEPS] };
/** Các việc `--skip› bỏ được, theo tên phép đo mà chúng sửa. */
export const FIXABLE = [...new Set(Object.values(STEPS).flatMap((s) => s.map((x) => x.check)))];

/** Tác giả đã khoá tệp hay ký số: vá thẳng vào XML là đi vòng qua ý của họ. */
export function lockedBy(f: OfficeFile): string | undefined {
  if (f.signed) return "it is digitally signed, and any change breaks the signature: change it in Office, then sign again";
  const root = f.xml(f.main)!;
  const settings = f.kind === "docx" ? f.xml(f.target(f.main, { type: "settings" })) : undefined;
  const on = (v: string | undefined): boolean => /^(1|true|on)$/i.test(v ?? "0");
  const guard = settings?.at("w:documentProtection");
  if (guard && on(guard.attr("w:enforcement")) && guard.attr("w:edit") !== "none") return "editing is restricted (Review, Restrict Editing): remove the restriction first";
  const pass = settings?.at("w:writeProtection") ?? root.at("p:modifyVerifier") ?? root.at("s:fileSharing");
  if (pass?.attrs.some((a) => /hash|password|salt/i.test(a.name))) return "it needs a password to be changed: open it with the password and save a copy without it first";
  return undefined;
}

export interface Repair {
  bytes: Buffer;
  done: Done[];
  notes: string[];
}
/** Sửa phần chắc chắn của một tệp Office trong bộ nhớ. Ném DocError khi tệp không cho sửa hay câu trả lời trỏ sai chỗ. */
export function repair(bytes: Buffer, skip: ReadonlySet<string>, answers: Answers): Repair {
  const first = new OfficeFile(bytes);
  const lock = lockedBy(first);
  if (lock) throw new DocError(lock);
  if (first.twice) throw new DocError(`the package holds two parts called ${first.twice}, so it is unclear which one a reader sees: open the file in Office and save it again first`);
  if (answers.headings && first.kind !== "docx") throw new DocError("headings are for Word files only");
  if (answers.columns && first.kind !== "xlsx") throw new DocError("columns are for Excel files only");
  if (answers.tables && first.kind === "xlsx") throw new DocError("tables are for Word and PowerPoint files only");
  const done: Done[] = [];
  const log: Log = { notes: [], numbers: new Map(), stale: new Set() };
  let now = bytes;
  for (const step of STEPS[first.kind]) {
    if (skip.has(step.check)) continue;
    const f = new OfficeFile(now);
    step.run(f, (where, what, n = 1) => done.push({ check: step.check, n, where, what }), answers, log);
    if (f.touched.length) now = f.save();
  }
  // Mở lại và so với bản gốc: khác biệt nào nằm ngoài những thứ được phép đổi là lỗi của kit, và tệp hỏng thì không được ghi ra.
  const last = new OfficeFile(now);
  const odd = differences(first, last, new Set(done.map((d) => d.check)), log);
  if (odd.length) throw new Error(`the repaired copy differs from the original where nothing should change (${odd.slice(0, 3).join("; ")}). Nothing was written; please report this to design-kit`);
  if (done.length && first.kind === "docx" && onOff(first.xml(first.target(first.main, { type: "settings" }))?.at("w:trackRevisions"))) log.notes.push("Track Changes is on in this file, but these fixes are not recorded as revisions: compare the two files in Word (Review, Compare) to see them");
  return { bytes: now, done, notes: [...log.notes, ...newTotals(first, last, log.stale)] };
}
