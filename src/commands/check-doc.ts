import { type BigIntStats, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, relative, resolve } from "node:path";
import { type FlagSpec, parseCommandArgs } from "../args.js";
import { launchBrowser, lazyBrowser } from "../browser.js";
import { offPaper, withoutAreas } from "../doc/area.js";
import { checkCharts } from "../doc/charts.js";
import { checksFor, DOC_CHECKS } from "../doc/checks.js";
import { drawPdf, type DrawnDoc, DrawError, sheetsOf } from "../doc/draw.js";
import { keptFindings } from "../doc/kept.js";
import { checkPdf, contrastFindings } from "../doc/pdf.js";
import { findPdfjs } from "../doc/pdfjs.js";
import { DocError, OfficeFile } from "../doc/pkg.js";
import { findSoffice, Renderer, RenderError } from "../doc/render.js";
import { Book, checkSheets, faultsIn } from "../doc/sheet.js";
import { checkSlides } from "../doc/slides.js";
import { count, type DocFinding, type DocKind, type DocReport, places, snippet } from "../doc/text.js";
import { checkWord } from "../doc/word.js";
import { AxiError, fail } from "../errors.js";
import type { Runtime } from "../runtime.js";
import { slugOf } from "./check-image.js";

/** Khuôn mẫu và bản có macro mở bằng cùng cấu trúc với bản thường. */
export const EXT: Record<string, DocKind> = {
  ".docx": "docx", ".docm": "docx", ".dotx": "docx", ".dotm": "docx", ".pptx": "pptx", ".pptm": "pptx", ".potx": "pptx", ".potm": "pptx", ".ppsx": "pptx", ".ppsm": "pptx", ".xlsx": "xlsx", ".xlsm": "xlsx", ".xltx": "xlsx", ".xltm": "xlsx", ".pdf": "pdf",
};
const OLD = new Set([".doc", ".dot", ".ppt", ".pps", ".xls", ".xlsb", ".rtf", ".odt", ".odp", ".ods"]);
const PAGES = 200;

const gateList = (gate: "hard" | "soft"): string => DOC_CHECKS.filter((c) => Object.values(c.gate).includes(gate)).map((c) => `${c.id} (${Object.entries(c.gate).filter(([, g]) => g === gate).map(([k]) => k).join(", ")})`).join(", ");

export const CHECK_DOC_HELP = `usage: design-kit check-doc <file|dir>... [flags]
description: Check Word, PowerPoint, Excel and PDF files before they go out. Structure is read from the file itself; contrast is measured on the drawn pages (Office files are turned into PDF by LibreOffice, then every page is drawn in the browser twice, with and without its text). Reads only: nothing in the file changes
flags[9]:
  --against <original>: also compare the content with the file this one was restyled or rebuilt from (one Word, PowerPoint or Excel file, same kind). Lost or changed content is hard; added, moved and punctuation are soft. The same number with other separators, straight or curly quotes, and a paragraph split in two count as the same
  --no-render: read the structure only; contrast is listed as not measured and does not fail --strict. A PDF has nothing to read without drawing it, so --strict fails it
  --office: draw with the Microsoft Office installed on this Windows machine instead of LibreOffice, to see what readers with Office see (opens read-only, macros off; refuses while that Office app is open, and does not open a file that would make it contact another machine)
  --pages <n>: draw at most n pages of a file (default ${PAGES})
  --shots <dir>: page sheet folder (default .design-kit/shots/docs, which git ignores: the sheets show the content of the file); --no-shots to skip
  --no-shots: do not save page sheets
  --strict: exit 1 when a file has a hard failure, a hard check could not be measured, or a folder holds files in an old format
  --full: every finding
  --limit <n>: at most n findings (default 40)
checks[${DOC_CHECKS.length}]:
${DOC_CHECKS.map((c) => `  ${c.id}: ${c.what}`).join("\n")}
gates[3]:
  hard: ${gateList("hard")}
  soft: ${gateList("soft")}
  human: reading order, whether alt text and titles say the right thing, hierarchy and look: open the page sheets
fix[3]:
  fix-doc: \`design-kit fix-doc <file> --ra <new file>\` can do it without knowing what the document means
  agent: someone who understands the content has to write or decide it
  source: a PDF is not edited; fix the file it was made from and export again
notes[5]:
  Needs for drawing: pdf.js (\`design-kit setup --docs\` downloads the pinned version) and, for Office files, LibreOffice (DK_SOFFICE, PATH, or its usual folder). A missing one is reported as "not measured", never as a pass
  A font that is not installed here is drawn with a stand-in: the notes name it, and line breaks may differ from the author's machine
  Old .doc, .xls, .ppt and password-locked files are not read: save them as .docx, .xlsx, .pptx first. Folders are read one level deep
  Passing does not mean PDF/UA or WCAG conformance: about a third of those rules need a person
  Thresholds and sources: docs/tieu-chi-tai-lieu-va-hinh.md
examples[5]:
  design-kit check-doc bao-gia.docx --strict
  design-kit check-doc tai-lieu/ --no-render
  design-kit check-doc gioi-thieu.pptx --office
  design-kit check-doc bao-gia-dep.docx --against bao-gia.docx --strict
  design-kit check-doc catalogue.pdf --pages 20
`;

const FLAGS: Record<string, FlagSpec> = {
  against: { type: "string", hint: "--against <original>" },
  "no-render": { type: "boolean", hint: "--no-render" },
  office: { type: "boolean", hint: "--office" },
  pages: { type: "string", hint: "--pages <n>" },
  shots: { type: "string", hint: "--shots <dir>" },
  "no-shots": { type: "boolean", hint: "--no-shots" },
  strict: { type: "boolean", hint: "--strict" },
};

/** Những gì có trong thư mục mà lệnh không đọc: tệp kiểu cũ, và số thư mục con. */
export interface Skipped {
  old: string[];
  folders: number;
}

/** Tệp tài liệu trong các đường dẫn đã cho; thư mục đọc một tầng. Bỏ tệp khoá `~$ten.docx` mà Office để lại khi đang mở. */
export function expandDocs(inputs: string[], cwd: string, command = "check-doc", skipped: Skipped = { old: [], folders: 0 }): string[] {
  const out: string[] = [];
  for (const i of inputs) {
    const p = resolve(cwd, i);
    if (!existsSync(p)) fail(`No such file or folder: ${i}`, "VALIDATION_ERROR", [`Run \`design-kit ${command} --help\` for usage`]);
    if (statSync(p).isDirectory()) {
      const all = readdirSync(p, { withFileTypes: true });
      const inside = all.filter((d) => !d.isDirectory() && !d.name.startsWith("~$")).map((d) => d.name).sort();
      const found = inside.filter((f) => EXT[extname(f).toLowerCase()]).map((f) => join(p, f));
      const old = inside.filter((f) => OLD.has(extname(f).toLowerCase()));
      skipped.old.push(...old.map((f) => join(p, f)));
      skipped.folders += all.filter((d) => d.isDirectory() && !d.name.startsWith(".")).length;
      if (!found.length) fail(`No Word, PowerPoint, Excel or PDF file in ${i}`, "VALIDATION_ERROR", [...(old.length ? [`Not read: ${places(old)}. Save them as .docx, .pptx, .xlsx or .pdf first`] : []), "Folders are read one level deep"]);
      out.push(...found);
    } else {
      const ext = extname(p).toLowerCase();
      if (OLD.has(ext)) fail(`${basename(p)}: ${ext} is not read`, "VALIDATION_ERROR", ["Save it as .docx, .pptx, .xlsx or .pdf first (LibreOffice: `soffice --headless --convert-to docx <file>`)"]);
      if (!EXT[ext]) fail(`${basename(p)}: not a Word, PowerPoint, Excel or PDF file`, "VALIDATION_ERROR", ["Ads, flyers, Photoshop, Illustrator, CorelDRAW: design-kit check-art; video and captions: design-kit check-video; logos and icons: design-kit check-image; pages: design-kit check"]);
      out.push(p);
    }
  }
  return [...new Set(out)];
}

/** Tệp đang bị chương trình khác giữ, hay không có quyền đọc: nói đúng tệp nào, thay vì bỏ cả lượt. */
export function bytesOf(path: string): Buffer {
  try {
    return readFileSync(path);
  } catch (e) {
    throw new DocError(`it cannot be read (${(e as NodeJS.ErrnoException).code ?? (e as Error).message}): close the program that holds it, or check who may read it, then run again`);
  }
}

const HOLDS = { docx: "a Word document", pptx: "a PowerPoint deck", xlsx: "an Excel workbook" };
/** Mở một tệp Office, và chỉ nhận khi ai cũng đọc nó như lệnh này đọc: ruột đúng với tên, mỗi phần chỉ có một bản. */
export function openOffice(path: string, bytes: Buffer): OfficeFile {
  const f = new OfficeFile(bytes);
  const ext = extname(path).toLowerCase();
  if (f.kind !== EXT[ext]) throw new DocError(`it holds ${HOLDS[f.kind]} but is named ${ext}, so the program that opens ${ext} files cannot read it: rename it to .${f.kind}, then run again`);
  if (f.twice) throw new DocError(`the package holds two parts called ${f.twice}, so it is unclear which one a reader sees: open the file in Office and save it again first`);
  return f;
}

/** Hai đường dẫn trỏ cùng một tệp, kể cả qua lối tắt, liên kết cứng, hay khác chữ hoa chữ thường. */
export function sameFile(a: string, b: string): boolean {
  if (!existsSync(b)) return false;
  // Liên kết cứng: hai tên khác nhau, một tệp. Chỉ số tệp trên ổ đĩa mới nói được, đường dẫn thì không.
  const [p, q] = [a, b].map((x) => statSync(x, { bigint: true })) as [BigIntStats, BigIntStats];
  if (p.ino !== 0n && p.ino === q.ino && p.dev === q.dev) return true;
  const [x, y] = [realpathSync.native(a), realpathSync.native(b)];
  return process.platform === "win32" ? x.toLowerCase() === y.toLowerCase() : x === y;
}

/** Bản gốc để so. Nó hỏng thì là lỗi của lời gọi, không phải lỗi của tệp đang soát. */
function original(path: string): OfficeFile {
  try {
    return openOffice(path, bytesOf(path));
  } catch (e) {
    if (e instanceof DocError) fail(`--against ${basename(path)}: ${e.message}`, "VALIDATION_ERROR");
    throw e;
  }
}

/** Đọc một tệp Office đã mở: phần không cần vẽ. */
export function readOffice(f: OfficeFile): DocReport {
  const r = f.kind === "docx" ? checkWord(f) : f.kind === "pptx" ? checkSlides(f) : checkSheets(f);
  const c = checkCharts(f);
  return { ...r, findings: [...r.findings, ...c.findings], ...(c.gaps.length ? { gaps: { ...r.gaps, chart: places(c.gaps, 2) } } : {}) };
}

/** Slide ẩn không có trong PDF, nên trang thứ n chưa chắc là slide thứ n. */
const slidesOf = (f: OfficeFile): Array<{ n: number; shown: boolean }> => (f.xml(f.main)?.at("p:sldIdLst")?.each("p:sldId") ?? []).map((id, i) => ({ n: i + 1, shown: !/^(0|false)$/.test(f.xml(f.target(f.main, { id: id.attr("r:id") }))?.attr("show") ?? "1") }));
const slideCount = (f: OfficeFile): number => slidesOf(f).length;
const hiddenSlides = (f: OfficeFile): number => slidesOf(f).filter((s) => !s.shown).length;
function pageNames(f: OfficeFile, total: number): (n: number) => string {
  if (f.kind === "xlsx") return (n) => `printed page ${n}`;
  if (f.kind === "docx") return (n) => `page ${n}`;
  const all = slidesOf(f);
  const map = total === all.length ? all : all.filter((s) => s.shown);
  return (n) => (map.length === total ? `slide ${map[n - 1]!.n}` : `page ${n}`);
}

const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** Phông của tệp mà bản vẽ không có: máy này thiếu phông, đã vẽ bằng phông khác. */
export function swappedFonts(own: string[], drawn: DrawnDoc): string[] {
  const got = [...new Set(drawn.pages.flatMap((p) => p.fonts.map((f) => plain(f.name))))];
  return own.filter((f) => !got.some((g) => g.startsWith(plain(f)) || plain(f).startsWith(g.replace(/(ps)?mt$|(bold|italic|regular|oblique)+$/g, ""))));
}

/** Tệp dài hơn số trang đã vẽ. Người dùng tự đặt --pages thì chỉ ghi chú; dừng ở trần mặc định thì là chưa đo hết, --strict không cho đạt. */
export function shortfall(total: number, pages: number, asked: boolean): { gap?: string; note?: string } {
  if (total <= pages) return {};
  return asked ? { note: `drew the first ${pages} of ${total} pages (--pages)` } : { gap: `only the first ${pages} of ${total} pages were drawn (--pages)` };
}

/**
 * Công thức chưa có kết quả lưu sẵn thì bộ vẽ đã tính chúng: đọc lỗi ngay trên trang in. LibreOffice hiện #NAME? cả khi gặp hàm mới của Excel mà nó
 * chưa biết, nên với bản vẽ của nó thì #NAME? chưa phải là lỗi của tệp.
 */
export function drawnFaults(drawn: DrawnDoc, names: (n: number) => string, office: boolean): { finding?: DocFinding; gap?: string } {
  const all = drawn.pages.flatMap((p) => faultsIn(p.text).map((e) => ({ n: p.n, e })));
  const sure = all.filter((x) => office || x.e !== "#NAME?");
  const unsure = all.length - sure.length;
  // Cột hẹp thì lỗi cũng hiện thành "###", như một con số quá dài: không biết sau đó là gì.
  const hashed = drawn.pages.filter((p) => /(?<![\p{L}\p{N}#])#{3,}(?!\p{L})/u.test(p.text)).map((p) => names(p.n));
  return {
    ...(sure.length ? { finding: { gate: "hard", check: "formula-error", where: names(sure[0]!.n), fix: "agent", detail: `${count(sure.length, "cell shows an error", "cells show an error")} once calculated: ${places([...new Set(sure.map((x) => `${x.e} on ${names(x.n)}`))])}` } } : {}),
    ...(unsure ? { gap: `LibreOffice shows #NAME? in ${count(unsure, "cell")}: a function it does not know, or a misspelt name` } : hashed.length ? { gap: `a column is too narrow for its value, shown as ### on ${places(hashed)}: it can hide an error` } : {}),
  };
}

interface Row {
  file: string;
  label: string;
  kind: DocKind;
  report: DocReport;
  /** Phép đo chưa đo được, và vì sao. */
  gaps: Map<string, string>;
  sheets: string[];
}

export async function checkDocCommand(args: string[], rt: Runtime): Promise<Record<string, unknown>> {
  const p = parseCommandArgs("check-doc", args, FLAGS, { min: 1, max: Infinity, usage: "<file|dir>..." });
  const pages = p.str("pages") === undefined ? PAGES : Number(p.str("pages"));
  if (!Number.isInteger(pages) || pages < 1) fail("--pages: a whole number, 1 or more", "VALIDATION_ERROR");
  if (p.bool("office") && p.bool("no-render")) fail("--office draws the pages, --no-render does not: pick one", "VALIDATION_ERROR");
  const skipped: Skipped = { old: [], folders: 0 };
  const files = expandDocs(p.positionals, rt.cwd, "check-doc", skipped);
  const source = p.str("against");
  // Thư mục thì chỉ còn cách đoán lấy tệp nào, mà đoán sai là so với một tệp khác hẳn.
  if (source !== undefined && existsSync(resolve(rt.cwd, source)) && statSync(resolve(rt.cwd, source)).isDirectory()) fail(`--against ${source} is a folder: name the original file`, "VALIDATION_ERROR");
  const against = source === undefined ? undefined : expandDocs([source], rt.cwd)[0]!;
  if (against) {
    const [a, b] = [EXT[extname(files[0]!).toLowerCase()], EXT[extname(against).toLowerCase()]];
    if (files.length > 1) fail("--against compares one file with its original", "VALIDATION_ERROR", ["Run the command once per file"]);
    if (a !== b || a === "pdf") fail(`--against needs two Word, two PowerPoint or two Excel files, not .${a} and .${b}`, "VALIDATION_ERROR");
    if (sameFile(files[0]!, against)) fail("--against is the file being checked: compared with itself, every file passes", "VALIDATION_ERROR", ["Name the original it was made from"]);
  }
  const draw = !p.bool("no-render");
  const shotsDir = !draw || p.bool("no-shots") ? undefined : resolve(rt.cwd, p.str("shots") ?? ".design-kit/shots/docs");
  const rel = (f: string): string => relative(rt.cwd, f).replace(/\\/g, "/") || basename(f);
  const t0 = Date.now();

  const pdfjs = draw ? findPdfjs(rt.env) : undefined;
  const soffice = draw && !p.bool("office") ? findSoffice(rt.env) : undefined;
  const noPdfjs = "pdf.js is not downloaded";
  const noOffice = "LibreOffice was not found";
  const renderer = pdfjs && (soffice || p.bool("office")) ? new Renderer(rt.env, soffice, p.bool("office")) : undefined;
  let via = "";
  const lazy = lazyBrowser(async () => {
    const b = await launchBrowser(rt.env);
    via = b.via;
    return b.browser;
  });
  const rows: Row[] = [];
  try {
    for (const file of files) {
      const kind = EXT[extname(file).toLowerCase()]!;
      const row: Row = { file, label: rel(file), kind, report: { size: "", findings: [], notes: [] }, gaps: new Map(), sheets: [] };
      rows.push(row);
      const gap = (why: string): void => {
        for (const c of checksFor(kind)) if (c.drawn || kind === "pdf") row.gaps.set(c.id, why);
      };
      try {
        const bytes = bytesOf(file);
        const office = kind === "pdf" ? undefined : openOffice(file, bytes);
        if (office) {
          row.report = readOffice(office);
          for (const [id, why] of Object.entries(row.report.gaps ?? {})) row.gaps.set(id, why);
          if (against) {
            const kept = keptFindings(original(against), office);
            row.report.findings.push(...kept.findings);
            row.report.notes.push(...kept.notes);
          }
          const linked = office.outside.filter((r) => r.type === "image").map((r) => snippet(r.target, 60));
          if (linked.length) row.report.notes.push(`${count(linked.length, "picture is", "pictures are")} linked, not stored in the file (${places(linked, 2)}): a reader who cannot reach ${linked.length === 1 ? "it" : "them"} sees an empty box`);
        } else if (!bytes.subarray(0, 1024).includes("%PDF-")) throw new DocError("not a PDF, whatever its name says");
        if (!draw) {
          gap("--no-render");
          continue;
        }
        const missing = [pdfjs ? "" : noPdfjs, office && !soffice && !p.bool("office") ? noOffice : ""].filter(Boolean);
        if (!pdfjs || missing.length) {
          gap(missing.join(", and "));
          continue;
        }
        const drawn = await drawPdf(lazy.browser, pdfjs, office ? await renderer!.pdf(bytes, office) : bytes, { pages });
        const names = office ? pageNames(office, drawn.total) : (n: number) => `page ${n}`;
        if (office) {
          row.report.findings.push(...contrastFindings(drawn, names, "agent"));
          const swapped = swappedFonts(row.report.fonts ?? [], drawn);
          if (swapped.length) row.report.notes.push(`drawn without ${places(swapped)}, not installed here: line breaks may differ from the author's machine`);
        } else row.report = checkPdf(drawn);
        const hidden = office?.kind === "pptx" ? hiddenSlides(office) : 0;
        if (hidden && drawn.total < slideCount(office!)) row.report.notes.push(`${count(hidden, "hidden slide was", "hidden slides were")} not drawn, so their contrast is not measured`);
        const cut = shortfall(drawn.total, pages, p.str("pages") !== undefined);
        const off = office?.kind === "xlsx" ? offPaper(new Book(office)) : [];
        if (off.length) {
          // Người mở bảng tính thấy cả ô nằm ngoài vùng in, mà trang in thì không có: vẽ thêm một bản không vùng in, chỉ để đo màu chữ.
          const all = await drawPdf(lazy.browser, pdfjs, await renderer!.pdf(withoutAreas(office!, off.map((o) => o.sheet)), office!), { pages });
          const seen = new Set(drawn.pages.flatMap((x) => x.low.map((l) => `${l.fg} ${l.bg}`)));
          for (const x of all.pages) x.low = x.low.filter((l) => !seen.has(`${l.fg} ${l.bg}`));
          row.report.findings.push(...contrastFindings(all, (n) => `page ${n} without the print area`, "agent"));
          const more = shortfall(all.total, pages, p.str("pages") !== undefined);
          if (more.gap) cut.gap ??= `${more.gap}, once the print area is lifted`;
          row.report.notes.push(`${places(off.map((o) => `${o.sheet.name}: ${count(o.cells.length, "cell")} outside the print area (${places(o.cells, 3)})`), 3)}: contrast measured, not on the page sheet`);
        }
        if (row.gaps.has("formula-error")) {
          const seen = drawnFaults(drawn, names, p.bool("office"));
          if (seen.finding && !row.report.findings.some((x) => x.check === "formula-error")) row.report.findings.push(seen.finding);
          const why = seen.gap ?? row.report.unseen;
          if (why) row.gaps.set("formula-error", why);
          else if (!cut.gap && !cut.note) row.gaps.delete("formula-error");
        }
        if (cut.gap) gap(cut.gap);
        if (cut.note) row.report.notes.push(cut.note);
        if (shotsDir) {
          try {
            mkdirSync(shotsDir, { recursive: true });
            // Tờ soát hiện nội dung của tệp (tên khách, giá, công nợ): thư mục mặc định tự nằm ngoài git của dự án đang mở. Thư mục người dùng chọn thì để yên.
            if (p.str("shots") === undefined && !existsSync(join(shotsDir, ".gitignore"))) writeFileSync(join(shotsDir, ".gitignore"), "*\n");
            const marks = drawn.pages.map((x) => ({ n: x.n, shot: x.shot, label: `${names(x.n)}${x.low.length ? ` · low contrast in ${count(x.low.reduce((a, l) => a + l.n, 0), "place")}` : ""}` }));
            row.sheets = await sheetsOf(lazy.browser, `${row.label} · ${row.report.size}`, marks, (drawn.pages[0]?.w ?? 0) > (drawn.pages[0]?.h ?? 1), (n) => join(shotsDir, `${slugOf(row.label)}-${n}.png`));
          } catch (e) {
            // Tờ soát để người xem, không phải phép đo: ghi không được thì số đo vẫn giữ.
            if (e instanceof AxiError) throw e;
            row.report.notes.push(`the page sheet was not saved (${String((e as Error).message).split("\n")[0]!.slice(0, 160)}): the measurements stand, but nobody has seen the pages`);
          }
        }
      } catch (e) {
        // Thiếu trình duyệt thì không tệp nào đo được. Mọi lỗi khác là của riêng tệp này: tệp đọc được vẫn phải có kết quả.
        if (e instanceof AxiError) throw e;
        if (e instanceof DocError) row.report.findings.push({ gate: "hard", check: "file", where: "file", detail: e.message, fix: "agent" });
        else if (e instanceof RenderError || e instanceof DrawError) gap(e.message);
        else row.report.findings.push({ gate: "hard", check: "file", where: "file", detail: `the check stopped on this file (${String((e as Error).message ?? e).split("\n")[0]!.slice(0, 160)}), so whatever is not listed here is not measured`, fix: "agent" });
      }
    }
  } finally {
    await lazy.close();
    renderer?.close();
  }

  const hard = (r: Row): DocFinding[] => r.report.findings.filter((f) => f.gate === "hard");
  const hardGaps = (r: Row): string[] => [...r.gaps.keys()].filter((id) => DOC_CHECKS.find((c) => c.id === id)!.gate[r.kind] === "hard");
  const failing = rows.filter((r) => hard(r).length);
  const old = skipped.old.map((f) => basename(f));
  // --no-render là người dùng tự chọn chỉ đọc cấu trúc; riêng PDF thì không vẽ là chưa đọc được gì, nên không bao giờ gọi là đạt.
  const blind = rows.filter((r) => hardGaps(r).length && (draw || r.kind === "pdf"));
  const unread = [...new Set(rows.flatMap(hardGaps))];
  const soft = rows.reduce((a, r) => a + r.report.findings.filter((f) => f.gate === "soft").length, 0);
  const why = [...new Set(blind.flatMap((r) => [...r.gaps.values()]))];
  const unmeasured = [blind.length ? `${count(blind.length, "file has", "files have")} hard checks left unmeasured (${why.join("; ")})` : "", old.length ? `${count(old.length, "file in an old format was", "files in an old format were")} not read (${places(old)})` : ""].filter(Boolean);
  const all = rows.flatMap((r) => r.report.findings.map((f) => ({ ...f, file: r.label }))).sort((a, b) => (a.gate === b.gate ? 0 : a.gate === "hard" ? -1 : 1));
  const many = rows.length > 1;
  const out: Record<string, unknown> = {
    status: failing.length
      ? `fail: ${failing.length} of ${count(rows.length, "file")} ${failing.length === 1 ? "has" : "have"} hard failures (${rows.reduce((a, r) => a + hard(r).length, 0)} hard, ${soft} soft)`
      : unmeasured.length
        ? `not fully measured: 0 hard failures in what was read, but ${unmeasured.join(", and ")}`
        : `pass: ${count(rows.length, "file")}, 0 hard failures, ${soft} soft${draw ? "" : ` (structure only: ${unread.join(", ")} not measured)`}`,
    renders: `${[...new Set([rows.some((r) => r.kind !== "pdf") && renderer ? renderer.via : "", pdfjs ? "pdf.js" : "", via ? `via ${via}` : ""])].filter(Boolean).join(", ") || "nothing drawn"}; ${((Date.now() - t0) / 1000).toFixed(1)} s`,
    files: rows.map((r) => ({ file: r.label, kind: r.kind, size: r.report.size || "not read", hard: hard(r).length, soft: r.report.findings.length - hard(r).length })),
    checks: DOC_CHECKS.filter((c) => (!c.against || against) && rows.some((r) => c.gate[r.kind])).map((c) => {
      const mine = rows.filter((r) => c.gate[r.kind]);
      const hits = mine.map((r) => r.report.findings.filter((f) => f.check === c.id).length);
      const n = hits.reduce((a, b) => a + b, 0);
      const gaps = mine.filter((r) => r.gaps.has(c.id) || r.report.findings.some((f) => f.check === "file"));
      const reason = gaps[0]?.gaps.get(c.id) ?? "the file finding stopped it";
      // Phép đo cứng mà lần này chỉ thấy lỗi mềm (hàng tiêu đề cuộn mất) thì nói rõ, kẻo cột gate nói một đằng, phát hiện nói một nẻo.
      const mild = mine.every((r) => r.report.findings.every((f) => f.check !== c.id || f.gate === "soft")) && mine.some((r) => c.gate[r.kind] === "hard");
      const parts = [n ? `${count(n, "finding")}${mild ? ", soft" : ""}${many ? ` in ${count(hits.filter(Boolean).length, "file")}` : ""}` : "", gaps.length ? `not measured${many && gaps.length < mine.length ? ` in ${count(gaps.length, "file")}` : ""}: ${reason}` : ""].filter(Boolean);
      return { check: c.id, gate: [...new Set(mine.map((r) => c.gate[r.kind]))].join("/"), result: parts.join("; ") || "ok" };
    }),
  };
  const limit = p.global.full ? Infinity : (p.global.limit ?? 40);
  const shown = all.slice(0, limit);
  if (shown.length < all.length) out["count"] = `${shown.length} of ${all.length} total`;
  out["findings"] = shown.length ? shown.map((f) => ({ gate: f.gate, ...(many ? { file: f.file } : {}), check: f.check, where: f.where, fix: f.fix, detail: f.detail })) : "0 findings found";
  const notes = rows.flatMap((r) => r.report.notes.map((n) => (many ? `${r.label}: ${n}` : n)));
  if (against) notes.push(`kept: the original is ${rel(against)}`);
  if (skipped.folders) notes.push(`${count(skipped.folders, "subfolder was", "subfolders were")} not read: folders are read one level deep`);
  if (notes.length) out["notes"] = notes;

  const help: string[] = [];
  if (failing.length) help.push("Fix hard failures, then rerun the same command; soft ones need a fix or a written reason");
  const auto = rows.filter((r) => r.report.findings.some((f) => f.fix === "fix-doc"));
  if (auto.length) help.push(`Findings marked fix-doc: \`design-kit fix-doc "${auto[0]!.label}" --ra <new file>\` writes a repaired copy${auto.length > 1 ? `, one file at a time (${auto.length} files here)` : ""}`);
  if (all.some((f) => f.fix === "agent")) help.push("Findings marked agent need someone who knows the content: write the alt text, choose the title, say what an ambiguous number means");
  if (all.some((f) => f.fix === "source")) help.push("Findings marked source: change the file the PDF was made from, then export it again");
  if (old.length) help.push(`Save ${places(old)} as .docx, .pptx, .xlsx or .pdf, then check again (LibreOffice: \`soffice --headless --convert-to docx <file>\`)`);
  if (all.length > shown.length) help.push(`${all.length - shown.length} more findings: add --full`);
  if (why.some((w) => w.includes(noPdfjs))) help.push("Run `design-kit setup --docs` once to download pdf.js, or pass --no-render to read the structure only");
  if (!draw && blind.length) help.push("A PDF can only be read by drawing it: drop --no-render for PDF files");
  if (why.some((w) => w.includes(noOffice))) help.push("Install LibreOffice or point DK_SOFFICE at its soffice program; on Windows with Microsoft Office, --office draws with that; --no-render reads the structure only");
  const sheets = rows.flatMap((r) => r.sheets);
  if (sheets.length) help.push(`Open the page sheets (${places(sheets.map(rel), 4)}) and judge what is not measured: reading order, hierarchy, whether the look fits`);
  out["help"] = help;
  if (p.bool("strict") && (failing.length || unmeasured.length)) process.exitCode = 1;
  return out;
}
