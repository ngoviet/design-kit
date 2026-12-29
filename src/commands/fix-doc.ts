import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { type FlagSpec, listFlag, parseCommandArgs } from "../args.js";
import { altsOf, type Answers, FIXABLE, repair } from "../doc/fix.js";
import { slideTableAsks } from "../doc/fix-slides.js";
import { headingAsks, wordTableAsks } from "../doc/fix-word.js";
import { WordStyles, wordTitle } from "../doc/word.js";
import { DocError, OfficeFile } from "../doc/pkg.js";
import { Book, columnKey, textNumbers } from "../doc/sheet.js";
import { altProblem, count, type DocFinding, quote, titleProblem } from "../doc/text.js";
import { strayChar } from "../doc/xml.js";
import { fail } from "../errors.js";
import type { Runtime } from "../runtime.js";
import { bytesOf, EXT, expandDocs, openOffice, readOffice, sameFile } from "./check-doc.js";

export const FIX_DOC_HELP = `usage: design-kit fix-doc <file> --ra <new file> [flags]
description: Write a repaired copy of a Word, PowerPoint or Excel file. It fixes what needs no judgement (findings that check-doc marks fix-doc) plus what you answer; the original file is only read. Before anything is written the copy is compared with the original element by element, and any difference outside the listed fixes stops the command
flags[7]:
  --ra <new file>: where the copy goes, same extension as the original; never the original itself
  --dry-run: list what would change and what it needs to be told, write nothing
  --answers <file.json>: what only someone who knows the content can say (below)
  --title <text>: the document title in its properties
  --skip <check,check>: leave these alone (${FIXABLE.join(", ")})
  --force: replace the --ra file when it already exists
  --full: every row, not only the first 40
answers[5]:
  alt: {"slide 2 · Picture 4": "Two servers in a rack, the upper one switched off"}; null marks a picture as decoration
  headings: {"paragraph 3": 1} gives a Word paragraph that heading level
  tables: {"slide 3 · Table 2": true} confirms that the first row of a Word or PowerPoint table is its header row
  columns: {"Stock!C": ","} says how to read an Excel column: "," or "." is its decimal mark, "dmy" or "mdy" its date order, "text" leaves codes as they are
  title: same as --title
fixes[3]:
  docx: empty paragraphs used as spacing become space before the next paragraph; header rows marked; proofing language; title; headings and alt text you answer
  pptx: a text box that acts as the title becomes the title placeholder with the look it had; stretched pictures back to their proportions; table header row; proofing language; title; alt text you answer
  xlsx: numbers and dates stored as text become real ones (totals recalculate when Excel opens the file); red-only negatives get a minus sign; columns too narrow for their numbers; header row frozen and repeated in print; one page across; title; alt text you answer
notes[4]:
  Text is never rewritten, deleted or moved
  Refused: PDF (fix the file it came from), files that are signed, restricted or need a password to change; a protected sheet is left alone
  Only the changed parts of the package are rewritten; charts, macros, pictures are copied byte for byte
  Restyled the copy afterwards, by hand or with another tool? design-kit check-doc <restyled> --against <original> compares the words, numbers, formulas and pictures it can read in both files. Running fix-doc again starts from the original, without that restyle
  Contrast is not in its counts: that needs the pages drawn, which check-doc does. Run \`design-kit check-doc\` on the copy afterwards and look at its page sheets next to the original's
examples[4]:
  design-kit fix-doc bao-gia.docx --dry-run
  design-kit fix-doc bao-gia.docx --ra bao-gia-sua.docx
  design-kit fix-doc kho.xlsx --ra kho-sua.xlsx --answers tra-loi.json
  design-kit fix-doc gioi-thieu.pptx --ra gioi-thieu-sua.pptx --title "Giới thiệu nồi cơm điện" --skip geometry
`;

const FLAGS: Record<string, FlagSpec> = {
  ra: { type: "string", hint: "--ra <new file>" },
  "dry-run": { type: "boolean", hint: "--dry-run" },
  answers: { type: "string", hint: "--answers <file.json>" },
  title: { type: "string", hint: "--title <text>" },
  skip: { type: "string", hint: "--skip <check,check>" },
  force: { type: "boolean", hint: "--force" },
};

const EXAMPLE = '{"alt": {"slide 2 · Picture 4": "…"}, "headings": {"paragraph 3": 1}, "columns": {"Stock!C": ","}, "title": "…"}';
/** Đọc tệp trả lời; sai chỗ nào thì nói chỗ đó, không lặng lẽ bỏ qua. */
function readAnswers(path: string, name: string): Answers {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8").replace(/^\u{feff}/u, ""));
  } catch (e) {
    fail(`--answers ${name}: ${(e as Error).message}`, "VALIDATION_ERROR", [`One JSON object: ${EXAMPLE}`]);
  }
  const bad = (what: string): never => fail(`--answers ${name}: ${what}`, "VALIDATION_ERROR", [`One JSON object: ${EXAMPLE}`]);
  const object = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
  if (!object(raw)) return bad("not a JSON object");
  const RULES: Record<string, (v: unknown) => boolean> = {
    alt: (v) => v === null || (typeof v === "string" && !!v.trim()),
    headings: (v) => Number.isInteger(v) && Number(v) >= 1 && Number(v) <= 9,
    tables: (v) => v === true,
    columns: (v) => typeof v === "string" && [",", ".", "dmy", "mdy", "text"].includes(v),
  };
  const WANT: Record<string, string> = { alt: "text, or null for a decorative picture", headings: "a level from 1 to 9", tables: "true", columns: '",", ".", "dmy", "mdy" or "text"' };
  for (const [key, v] of Object.entries(raw)) {
    if (key === "title") {
      if (typeof v !== "string") bad("title: not text");
    } else if (!RULES[key]) bad(`unknown key "${key}"; use title, alt, headings, tables, columns`);
    else if (!object(v)) bad(`${key}: not an object`);
    else for (const [k, x] of Object.entries(v)) if (!RULES[key](x)) bad(`${key}, "${k}": ${JSON.stringify(x)} is not ${WANT[key]}`);
  }
  return raw as Answers;
}
function vet(a: Answers): void {
  for (const [what, text] of [["title", a.title], ...Object.entries(a.alt ?? {}).map(([k, v]) => [`alt text for "${k}"`, v] as const)] as const) {
    const bad = text && strayChar(text);
    if (bad) fail(`${what}: it contains the character ${bad}, which no Office file can hold`, "VALIDATION_ERROR", ["Remove it: control characters often come along with text copied from another program"]);
  }
  const title = a.title === undefined ? undefined : titleProblem(a.title);
  if (title) fail(`title ${quote(a.title!)}: ${title}`, "VALIDATION_ERROR", ["Name the topic, the way a reader would look for this file"]);
  for (const [k, v] of Object.entries(a.alt ?? {})) {
    const bad = v === null ? undefined : altProblem(v);
    if (bad) fail(`alt text for "${k}": ${bad}`, "VALIDATION_ERROR", ["Say what the picture shows and why it is there, in one sentence; null when it is only decoration"]);
  }
}

/** Những câu chỉ người hiểu nội dung trả lời được, kèm đúng khoá để ghi vào tệp trả lời. */
function asksOf(f: OfficeFile): Array<{ in: string; key: string; now: string }> {
  const title = titleProblem(f.title);
  const guess = title && f.kind === "docx" ? wordTitle(f, new WordStyles(f), true) : undefined;
  return [
    ...altsOf(f).flatMap((o) => {
      const bad = o.decorative ? undefined : altProblem(o.alt);
      return bad ? [{ in: "alt", key: o.where, now: `${o.kind}: ${bad}` }] : [];
    }),
    ...(f.kind === "docx" ? headingAsks(f).map((h) => ({ in: "headings", key: h.where, now: `${quote(h.text, 60)} looks like a heading` })) : []),
    ...(f.kind === "docx" ? wordTableAsks(f) : f.kind === "pptx" ? slideTableAsks(f) : []).map((t) => ({ in: "tables", key: t.where, now: `is ${quote(t.text, 60)} the header row?` })),
    ...(f.kind === "xlsx" ? textNumbers(new Book(f)).flatMap((t) => {
      const two = t.reader ? [] : t.cells.filter((c) => !c.reading);
      return two.length ? [{ in: "columns", key: columnKey(t.sheet, t.col), now: t.why ?? `${quote(two[0]!.cell.text!, 24)} can be read two ways` }] : [];
    }) : []),
    ...(title ? [{ in: "title", key: "", now: guess ? `${title}; the first level 1 heading is ${quote(guess, 60)}` : title }] : []),
  ];
}

/** Ký tự Windows không cho đứng trong tên. Dấu hai chấm là nguy nhất: "Báo giá 10:30.docx" ghi vào một luồng ẩn của tệp "Báo giá 10", tệp nhìn thấy có 0 byte, còn lệnh thì báo đã ghi. */
function badName(path: string): string | undefined {
  return process.platform === "win32" ? [...path.replace(/^(?:[\\/]{2}\?[\\/])?[a-z]:/i, "")].find((c) => '<>:"|?*'.includes(c) || c < " ") : undefined;
}

/** Ghi bản sao rồi đọc lại. Ghi đè thì ghi ra tệp tạm bên cạnh trước: hỏng giữa chừng (đầy ổ, mất mạng) thì tệp cũ còn nguyên. */
function put(out: string, bytes: Buffer, force: boolean, name: string): void {
  const over = force && existsSync(out);
  const target = over ? realpathSync.native(out) : out;
  const temp = join(dirname(target), `~dk-${process.pid}-${basename(target).slice(-40)}`);
  try {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(over ? temp : target, bytes, { flag: "wx" });
    if (over) renameSync(temp, target);
    if (!readFileSync(target).equals(bytes)) throw new Error("what is on disk differs from what was written");
  } catch (e) {
    if (over) rmSync(temp, { force: true });
    const code = (e as NodeJS.ErrnoException).code;
    fail(`${name} could not be written (${code ?? (e as Error).message})`, "IO_ERROR", [/^(EBUSY|EPERM|EACCES)$/.test(code ?? "") ? "Close the program that holds that file, or check that it and its folder may be written to, then run again" : "Give another name or folder", ...(over ? ["The file that was there is unchanged"] : [])]);
  }
}

export async function fixDocCommand(args: string[], rt: Runtime): Promise<Record<string, unknown>> {
  const p = parseCommandArgs("fix-doc", args, FLAGS, { min: 1, max: 1, usage: "<file> --ra <new file>" });
  const arg = p.positionals[0]!;
  const file = resolve(rt.cwd, arg);
  if (existsSync(file) && statSync(file).isDirectory()) fail(`${arg} is a folder: fix-doc takes one file at a time`, "VALIDATION_ERROR", ["design-kit fix-doc <file> --ra <new file>"]);
  expandDocs([arg], rt.cwd, "fix-doc");
  const ext = extname(file).toLowerCase();
  if (EXT[ext] === "pdf") fail("a PDF is not edited: line breaks, tags and fonts are fixed in the file it was made from", "VALIDATION_ERROR", ["Fix the Word, PowerPoint or page source with fix-doc, then export the PDF again with tags on"]);
  const dry = p.bool("dry-run");
  const ra = p.str("ra");
  if (!ra && !dry) fail("--ra is required (where to write the repaired copy)", "VALIDATION_ERROR", [`Example: design-kit fix-doc ${arg} --ra ${arg.slice(0, -ext.length)}-sua${ext}`, "Or --dry-run to see what would change"]);
  const out = ra === undefined ? undefined : resolve(rt.cwd, ra);
  if (out) {
    const bad = badName(out);
    if (bad) fail(`--ra ${ra}: a Windows file name cannot hold ${JSON.stringify(bad)}`, "VALIDATION_ERROR", ["Write a time as 10h30, a ratio as 3-1"]);
    if (sameFile(file, out)) fail("--ra is the original file: the copy needs another name", "VALIDATION_ERROR", ["fix-doc never writes over the file it reads"]);
    if (extname(out).toLowerCase() !== ext) fail(`--ra ${ra}: the copy keeps the original's extension (${ext})`, "VALIDATION_ERROR", ["Convert between formats in Office or LibreOffice"]);
    if (existsSync(out) && statSync(out).isDirectory()) fail(`--ra ${ra} is a folder: give a file name`, "VALIDATION_ERROR");
    if (existsSync(out) && !p.bool("force") && !dry) fail(`${ra} already exists, so nothing was written`, "VALIDATION_ERROR", ["Give another name, or add --force to replace it"]);
  }
  const skip = new Set(listFlag(p, "skip") ?? []);
  for (const s of skip) if (!FIXABLE.includes(s)) fail(`--skip ${s}: not something fix-doc changes`, "VALIDATION_ERROR", [`Use ${FIXABLE.join(", ")}`]);
  const answers: Answers = p.str("answers") === undefined ? {} : readAnswers(resolve(rt.cwd, p.str("answers")!), p.str("answers")!);
  if (p.str("title") !== undefined) answers.title = p.str("title")!.trim();
  vet(answers);

  let first: OfficeFile;
  let result: ReturnType<typeof repair>;
  let before: DocFinding[];
  try {
    const bytes = bytesOf(file);
    first = openOffice(file, bytes);
    before = readOffice(first).findings;
    result = repair(bytes, skip, answers);
  } catch (e) {
    if (e instanceof DocError) fail(`${arg} was not changed: ${e.message}`, "VALIDATION_ERROR");
    throw e;
  }
  const { done } = result;
  const last = done.length ? new OfficeFile(result.bytes) : first;
  const left = done.length ? readOffice(last).findings : before;
  if (done.length && out && !dry) put(out, result.bytes, p.bool("force"), ra!);

  const rel = (f: string): string => relative(rt.cwd, f).replace(/\\/g, "/") || f;
  const tally = (list: DocFinding[]): string => `${list.filter((f) => f.gate === "hard").length} hard, ${list.filter((f) => f.gate === "soft").length} soft`;
  const kinds = new Set(done.map((d) => d.check)).size;
  const same = first.names.filter((n) => last.packed(n)?.equals(first.packed(n)!)).length;
  const limit = p.global.full ? Infinity : (p.global.limit ?? 40);
  const asks = asksOf(last);
  const order = [...left].sort((a, b) => (a.gate === b.gate ? 0 : a.gate === "hard" ? -1 : 1));
  const cut = (n: number): string[] => (n > limit ? [`${n - limit} more: add --full`] : []);
  const blind = "contrast not counted, check-doc measures it";
  const report: Record<string, unknown> = {
    status: done.length ? `${dry ? "would fix" : "fixed"} ${count(done.reduce((a, d) => a + d.n, 0), "thing")} in ${count(kinds, "check")}; findings ${tally(before)} → ${tally(left)} (${blind})` : `nothing to fix without being told more: ${tally(left)} ${left.length === 1 ? "finding" : "findings"} left (${blind})`,
    file: rel(file),
    written: !done.length ? "nothing written: no change" : dry || !out ? "dry run: nothing written" : `${rel(out)} (${Math.ceil(result.bytes.length / 1024)} KB)`,
    ...(done.length ? { kept: `${same} of ${first.names.length} parts copied byte for byte; the other ${first.names.length - same} differ from the original only in the fixes below` } : {}),
    fixed: done.length ? done.slice(0, limit).map((d) => ({ check: d.check, where: d.where, what: d.what })) : "0 fixes",
    left: order.length ? order.slice(0, limit).map((f) => ({ gate: f.gate, check: f.check, where: f.where, fix: f.fix, detail: f.detail })) : "0 findings left",
  };
  report["asks"] = asks.length ? asks.slice(0, limit) : "0 asks: nothing left that only a reader can answer for fix-doc";
  if (result.notes.length) report["notes"] = result.notes;
  const help: string[] = [];
  const ask = asks.find((x) => x.key) ?? asks[0];
  if (ask) {
    const sample = ask.key ? `{"${ask.in}": {${JSON.stringify(ask.key)}: ${{ headings: "1", tables: "true", columns: '","' }[ask.in] ?? '"what it shows"'}}}` : '{"title": "what the document is about"}';
    help.push(`The asks need someone who knows the content: write a JSON file such as ${sample} and run fix-doc on the original again with --answers <file.json>${done.length && !dry ? " --force" : ""}`);
  }
  if (dry && done.length) help.push(`Run again with --ra <new file>${ext} instead of --dry-run to write the copy`);
  if (done.length && out && !dry) help.push(`Run \`design-kit check-doc "${rel(out)}" --strict\`: it also draws the pages and measures contrast, which these counts leave out. Then put its page sheets next to the original's: a fix must not change what the reader sees except where the list says so`);
  help.push(...cut(done.length), ...cut(order.length).filter(() => order.length !== done.length));
  report["help"] = help;
  return report;
}
