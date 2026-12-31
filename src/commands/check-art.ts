import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, relative, resolve } from "node:path";
import type { Page } from "playwright-core";
import { type FlagSpec, parseCommandArgs } from "../args.js";
import { CdrError, isOldCdr, readCdr } from "../art/cdr.js";
import { judgeCharts } from "../art/charts.js";
import { ART_CHECKS, type ArtCheck, type ArtKind } from "../art/checks.js";
import { type Code, findCodes, findInCut, judgeCodes, nameOf, overlaps } from "../art/codes.js";
import { type Box, inkByColour, inkByMask, isInk, look, type Read } from "../art/ink.js";
import { type ArtPage, fontFindings, judge, type Judged, piled, placeFindings, plainFont, printFindings, type Show, type Words } from "../art/judge.js";
import { type Place, PLACES } from "../art/places.js";
import { PsdError, readPsd } from "../art/psd.js";
import { parseRegions, type Regions } from "../art/regions.js";
import { shootArt } from "../art/sheet.js";
import { wholePicture } from "../art/whole.js";
import { launchBrowser, lazyBrowser } from "../browser.js";
import { drawPdf, DrawError } from "../doc/draw.js";
import { findPdfjs } from "../doc/pdfjs.js";
import { count, type DocFinding, placeholderIn, places, quote } from "../doc/text.js";
import { AxiError, fail } from "../errors.js";
import { type Bitmap, grayOver, parseHex } from "../image/pixels.js";
import { naturalSize, renderImage } from "../image/render.js";
import { edgeWidth } from "../image/sharp.js";
import type { Runtime } from "../runtime.js";
import { slugOf, sniff } from "./check-image.js";

const READS = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".bmp", ".psd", ".psb", ".ai", ".pdf", ".cdr", ".cdt"]);
/** Tệp thiết kế mà kit không đọc, và đường đi qua một định dạng đọc được. */
const EXPORT: Record<string, string> = {
  ".indd": "InDesign: File, Export, Adobe PDF", ".idml": "InDesign: File, Export, Adobe PDF", ".eps": "open it in Illustrator and save a PDF", ".fig": "Figma: Export as PDF or PNG", ".xd": "Adobe XD: File, Export, PNG or PDF",
  ".sketch": "Sketch: Export as PDF or PNG", ".afdesign": "Affinity: File, Export, PDF", ".afphoto": "Affinity: File, Export, PNG", ".afpub": "Affinity: File, Export, PDF", ".tif": "save it as PNG", ".tiff": "save it as PNG", ".heic": "save it as JPEG or PNG",
  ".svg": "a logo or icon goes to `design-kit check-image`; for a poster export a PNG or PDF",
};
const PAGES = 20;
const DISPLAY = 360;
/** Ảnh lớn hơn thế này thì thu nhỏ trước khi đo: một gói gửi qua trình duyệt không được quá 100 MB. */
const MOST = 12_000_000;
/** Ảnh nặng hơn thế này thì gửi vào trình duyệt từng khúc, cùng lý do: ảnh 81 MB gửi một lần làm đứt kênh, và mọi tệp sau nó mất theo (30/12/2026). */
const HEAVY = 40 * 1024 * 1024;
const PIECE = 16 * 1024 * 1024;
const NO_REGIONS = "nobody has said where the text is";
/** Trang mà Illustrator đặt vào phần PDF khi tệp lưu không kèm bản PDF. */
const EMPTY_AI = /saved without PDF Content/i;

const list = (gate: ArtCheck["gate"]): string => ART_CHECKS.filter((c) => c.gate === gate).map((c) => `${c.id}${c.with === "charts" ? " (for charts you box)" : c.with ? ` (with --${c.with})` : ""}`).join(", ");

export const CHECK_ART_HELP = `usage: design-kit check-art <file|dir>... [flags]
description: Check ads, posts, covers, banners and flyers, and the design files they come from: PNG, JPEG, WebP, AVIF, GIF, BMP, Photoshop (.psd, .psb), Illustrator (.ai) and PDF, such as an export from Canva; CorelDRAW (.cdr) is read but not drawn. Live text is found in the file. Text that is only pixels has to be pointed at in a regions file: you read the words and box them, the command measures. It reports contrast, size on a phone, margins, fonts and the rules of the place it is posted, names the nearest colour that passes, and saves a review sheet
flags[9]:
  --regions <file.json>: where the text and the main items are (default: <picture name>.regions.json beside the file), one file at a time
  --for <${Object.keys(PLACES).join("|")}>: check size, shape and covered parts for that place
  --display <px>: width the picture is shown at (default ${DISPLAY}, a phone)
  --print <WxH in mm|file>: judge it as print at that size (file: the size stored in a PDF, .ai or .psd)
  --pages <n>: at most n pages or artboards of a file (default ${PAGES})
  --shots <dir>: review sheet folder (default .design-kit/shots/art, which git ignores); --no-shots to skip
  --no-shots: do not save review sheets
  --strict: exit 1 when a file has a hard failure or a hard check could not be measured
  --full: every finding (--limit <n>: at most n, default 40)
checks[${ART_CHECKS.length}]:
${ART_CHECKS.map((c) => `  ${c.id}: ${c.what}`).join("\n")}
gates[3]:
  hard: ${list("hard")}
  soft: ${list("soft")}
  human: open the sheet: is the offer clear at a glance, does the order still show in grayscale and when blurred, are the words right
regions[6]:
  Shape: {"size":[1080,1350],"text":[{"text":"SALE CUỐI NĂM","box":[120,130,712,112],"color":"#ffe600","bold":true}],"items":[{"name":"product","box":[60,770,225,300]}]}
  size is the width and height the numbers refer to: give the size of the picture as you see it, the command scales. Without it, numbers are pixels of the file (points in a PDF or .ai)
  box is [left, top, width, height], close around the letters and inside the panel they sit on; one entry per block of one colour and one size, \\n where a line breaks
  color is the colour of the letters, near enough; px (font size) only when you know it; page for files with several pages
  A picture without any text: {"text":[]}. A file with several pages: "pages":[1,3] lists the pages you looked at, so a page without boxes counts as a page without text
notes[6]:
  The first run saves a sheet with a ruler: read the numbers off it, write the regions file, run again
  Font sizes in a flat picture are estimated from the letters: within -12 to +15% on 16 text fonts, up to 25% off on decorative ones. Only a miss beyond 15% is reported; when the words do not fit their box the size is "not measured", and px in the regions file settles it
  Photoshop: colours are measured on the merged picture stored in the file; CMYK, 32-bit and files saved without that picture are "not measured". Illustrator: save with Create PDF Compatible File on
  Canva has no file of its own on your disk: download PDF Print (keeps live text) or PNG and check that
  Nothing here scores beauty: where colour differs most is a hint computed from the pixels, not eye tracking
  Thresholds and sources: docs/tieu-chi-tai-lieu-va-hinh.md
examples[5]:
  design-kit check-art quang-cao.png
  design-kit check-art quang-cao.png --for reels --strict
  design-kit check-art to-roi.psd
  design-kit check-art to-roi.ai --print file
  design-kit check-art canva-export.pdf --display 800
`;

const FLAGS: Record<string, FlagSpec> = {
  regions: { type: "string", hint: "--regions <file.json>" },
  for: { type: "string", hint: "--for <place>" },
  display: { type: "string", hint: "--display <px>" },
  print: { type: "string", hint: "--print <WxH in mm|file>" },
  pages: { type: "string", hint: "--pages <n>" },
  shots: { type: "string", hint: "--shots <dir>" },
  "no-shots": { type: "boolean", hint: "--no-shots" },
  strict: { type: "boolean", hint: "--strict" },
};

function expand(inputs: string[], cwd: string, unread: string[]): string[] {
  const out: string[] = [];
  for (const i of inputs) {
    const p = resolve(cwd, i);
    if (!existsSync(p)) fail(`No such file or folder: ${i}`, "VALIDATION_ERROR", ["Run `design-kit check-art --help` for usage"]);
    if (statSync(p).isDirectory()) {
      const all = readdirSync(p, { withFileTypes: true }).filter((d) => !d.isDirectory()).map((d) => d.name).sort();
      const found = all.filter((f) => READS.has(extname(f).toLowerCase()));
      unread.push(...all.filter((f) => EXPORT[extname(f).toLowerCase()]));
      if (!found.length) fail(`No picture or design file in ${i}`, "VALIDATION_ERROR", ["Folders are read one level deep"]);
      out.push(...found.map((f) => join(p, f)));
    } else {
      const ext = extname(p).toLowerCase();
      if (EXPORT[ext]) fail(`${basename(p)}: ${ext} is not read`, "VALIDATION_ERROR", [`${EXPORT[ext]}, then check that file`]);
      if (!READS.has(ext)) fail(`${basename(p)}: not a picture or a design file this command reads`, "VALIDATION_ERROR", ["Word, PowerPoint, Excel: `design-kit check-doc`; video and captions: `design-kit check-video`; logos and icons: `design-kit check-image`; pages: `design-kit check`"]);
      out.push(p);
    }
  }
  return [...new Set(out)];
}

/** Loại tệp theo ruột, không theo tên. */
function kindOf(b: Buffer): { kind: ArtKind; format: string } | { why: string } {
  const head = b.toString("latin1", 0, 1024);
  if (head.startsWith("8BPS")) return { kind: "psd", format: "psd" };
  if (head.includes("%PDF-")) return { kind: "pdf", format: "pdf" };
  if (head.startsWith("%!PS")) return { why: "an Illustrator or EPS file without a PDF part: open it in Illustrator and save it with Create PDF Compatible File on" };
  if (isOldCdr(b)) return { why: "a CorelDRAW file older than X4: open it in CorelDRAW and export a PDF or PNG" };
  if (head.startsWith("PK")) return { kind: "cdr", format: "cdr" };
  const format = sniff(b);
  if (format && format !== "svg" && format !== "ico") return { kind: "picture", format };
  return { why: "neither a picture nor a design file this command reads, whatever its name says" };
}

/** Độ trải và bề ngang của từng dòng khi vẽ bằng Arial và Times cỡ 100: chia cho số này thì cỡ chữ không còn phụ thuộc vào chính những chữ cái trong dòng. */
const norms = (page: Page, all: string[]): Promise<Array<{ spread: number; wide: number }>> =>
  page.evaluate((all: string[]) => {
    const cv = document.createElement("canvas");
    [cv.width, cv.height] = [2400, 260];
    const g = cv.getContext("2d", { willReadFrequently: true })!;
    const half = (v: Array<{ spread: number; wide: number }>): { spread: number; wide: number } => ({ spread: (v[0]!.spread + v[1]!.spread) / 2, wide: (v[0]!.wide + v[1]!.wide) / 2 });
    return all.map((s) => half(["Arial, 'Liberation Sans', sans-serif", "'Times New Roman', 'Liberation Serif', serif"].map((f) => {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, 2400, 260);
      g.fillStyle = "#000";
      g.font = `100px ${f}`;
      g.fillText(s.trim().slice(0, 60), 10, 160);
      const d = g.getImageData(0, 0, 2400, 260).data;
      let [n, sum, sq] = [0, 0, 0];
      for (let y = 0; y < 260; y++) for (let x = 0; x < 2400; x++) if (d[(y * 2400 + x) * 4]! < 128) {
        n++;
        sum += y;
        sq += y * y;
      }
      return { spread: n ? Math.sqrt(sq / n - (sum / n) ** 2) : 0, wide: g.measureText(s.trim()).width };
    })));
  }, all);

interface Drawn {
  page: ArtPage;
  bitmap: Bitmap;
  picture: string;
  /** Số trên thước ứng với một điểm của bức hình. */
  unit: number;
  unitName: string;
  /** Mã đã tìm sẵn, khi phải tìm trước lúc bỏ trang đo. */
  codes?: Code[];
  /** Khổ giấy của riêng trang này, khi soát như bản in. */
  paper?: { w: number; h: number };
}
/** Lời gọi không khớp với một tệp: khi soát nhiều tệp thì chỉ tệp đó chưa được đo, tệp khác vẫn có kết quả. */
class Misfit extends Error {}
interface Row {
  file: string;
  label: string;
  kind: ArtKind;
  size: string;
  findings: DocFinding[];
  notes: string[];
  gaps: Map<string, string>;
  sheets: string[];
}

/** Khung ghi theo một hình dạng khác thì mọi khung đều lệch chỗ: đo ra số của chỗ khác. */
function fits(r: Regions | undefined, w: number, h: number, pages: number, refuse: (what: string, how: string) => never): void {
  if (!r) return;
  const extra = [...(r.codes ?? []), ...r.charts];
  const beyond = [...r.text, ...r.items, ...extra].find((t) => t.page > pages);
  if (beyond) refuse(`the regions file has a box on page ${beyond.page}, and this file has ${count(pages, "page")}`, "Correct \"page\", or leave it out for a picture");
  if (r.size && Math.abs(r.size[0] / r.size[1] / (w / h) - 1) > 0.02) refuse(`the regions file is for a ${r.size.join(" × ")} picture, and this one is ${Math.round(w)} × ${Math.round(h)}`, "Give the size you read the boxes from; its shape must match the picture");
  const out = r.size ? undefined : [...r.text.map((t) => ({ name: quote(t.text, 28), box: t.box })), ...r.items, ...extra].find((t) => t.box.x + t.box.w > w * 1.02 || t.box.y + t.box.h > h * 1.02);
  if (out) refuse(`the box of ${out.name} reaches outside the ${Math.round(w)} × ${Math.round(h)} file`, "The numbers were read off a picture of another size: add \"size\": [width, height] of the picture you read them from");
}
/** Tệp khoanh vùng hay dùng chung cho ảnh đã xuất và tệp nguồn cùng tên: chữ nào tệp nguồn đã cho biết chính xác thì bỏ bản khoanh tay của nó. */
const wordsIn = (s: string): string[] => s.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const unlisted = (pointed: Words[], live: Words[]): Words[] => pointed.filter((t) => {
  // Phải là cùng chữ, ở cùng chỗ: một dòng ghi chú nhỏ còn sống nằm trong khung của tiêu đề vẽ chết từng làm cả tiêu đề bị bỏ qua (30/12/2026).
  const here = live.filter(({ box: b }) => Math.min(b.x + b.w, t.box.x + t.box.w) > Math.max(b.x, t.box.x) && Math.min(b.y + b.h, t.box.y + t.box.h) > Math.max(b.y, t.box.y));
  const known = new Set(here.flatMap((q) => wordsIn(q.text)));
  const mine = wordsIn(t.text);
  return !(mine.length && mine.filter((w) => known.has(w)).length >= mine.length * 0.6);
});

const inPage = <T extends { page: number; box: Box }>(all: T[], n: number, k: number): T[] => all.filter((r) => r.page === n).map((r) => ({ ...r, box: { x: r.box.x * k, y: r.box.y * k, w: r.box.w * k, h: r.box.h * k } }));

export async function checkArtCommand(args: string[], rt: Runtime): Promise<Record<string, unknown>> {
  const p = parseCommandArgs("check-art", args, FLAGS, { min: 1, max: Infinity, usage: "<file|dir>..." });
  const whole = (name: string, or: number, least: number): number => {
    const v = p.str(name) === undefined ? or : Number(p.str(name));
    if (!Number.isInteger(v) || v < least) fail(`--${name}: a whole number, ${least} or more`, "VALIDATION_ERROR");
    return v;
  };
  const pages = whole("pages", PAGES, 1);
  const display = whole("display", DISPLAY, 50);
  const goal = p.str("for");
  if (goal !== undefined && !Object.hasOwn(PLACES, goal)) fail(`--for ${goal}: not a place this command knows`, "VALIDATION_ERROR", [`Known: ${Object.keys(PLACES).join(", ")}`]);
  const place: Place | undefined = goal === undefined ? undefined : PLACES[goal];
  const print = p.str("print");
  const mm = /^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)$/i.exec(print ?? "");
  const paper = mm ? { w: Number(mm[1]), h: Number(mm[2]) } : undefined;
  if (print !== undefined && print !== "file" && !(paper && paper.w >= 5 && paper.h >= 5)) fail(`--print ${print}: width x height in mm, such as 210x297, or file`, "VALIDATION_ERROR");
  const unread: string[] = [];
  const files = expand(p.positionals, rt.cwd, unread);
  if (p.str("regions") !== undefined && files.length > 1) fail("--regions describes one file", "VALIDATION_ERROR", ["Run the command once per file, or put <picture name>.regions.json beside each picture"]);
  const shotsDir = p.bool("no-shots") ? undefined : resolve(rt.cwd, p.str("shots") ?? ".design-kit/shots/art");
  const rel = (f: string): string => relative(rt.cwd, f).replace(/\\/g, "/") || basename(f);
  const beside = (f: string): string => `${f.slice(0, -extname(f).length)}.regions.json`;
  const regionsOf = (f: string): Regions | undefined => {
    const own = p.str("regions");
    const path = own === undefined ? beside(f) : resolve(rt.cwd, own);
    if (own !== undefined && !existsSync(path)) fail(`No such file: ${own}`, "VALIDATION_ERROR");
    return existsSync(path) ? parseRegions(readFileSync(path, "utf8"), rel(path)) : undefined;
  };
  // Tệp khoanh vùng viết sai là lỗi của lời gọi: nói ngay, trước khi mở trình duyệt.
  const regions = new Map(files.map((f) => [f, regionsOf(f)]));
  const t0 = Date.now();
  let via = "";
  let pdfUsed = false;
  const lazy = lazyBrowser(async () => {
    const b = await launchBrowser(rt.env);
    via = b.via;
    return b.browser;
  });
  let desk: Page | undefined;
  // Trình duyệt chết vì một tệp thì tệp sau phải có trang mới, trong một trình duyệt mới.
  const page = async (): Promise<Page> => {
    if (desk && (desk.isClosed() || !desk.context().browser()?.isConnected())) desk = undefined;
    return (desk ??= await (await lazy.browser.newContext()).newPage());
  };
  const leave = async (): Promise<void> => {
    await desk?.context().close().catch(() => undefined);
    desk = undefined;
  };
  /** Địa chỉ của ảnh trong trang đo. */
  const srcOf = async (bytes: Buffer, format: string): Promise<string> => {
    if (bytes.length < HEAVY) return `data:image/${format};base64,${bytes.toString("base64")}`;
    const at = await page();
    await at.evaluate(() => void ((window as unknown as { dkParts: Uint8Array[] }).dkParts = []));
    for (let i = 0; i < bytes.length; i += PIECE) await at.evaluate((s) => void (window as unknown as { dkParts: Uint8Array[] }).dkParts.push(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))), bytes.subarray(i, i + PIECE).toString("base64"));
    return at.evaluate((type) => URL.createObjectURL(new Blob((window as unknown as { dkParts: Uint8Array<ArrayBuffer>[] }).dkParts, { type })), `image/${format}`);
  };
  /** Vẽ lại một phần ảnh ra JPEG hay ra điểm ảnh: `cut` là khung cần lấy, `to` là cỡ vẽ ra. */
  const redraw = async (src: string, cut: Box, to: { w: number; h: number }): Promise<string> => (await page()).evaluate(async ({ src, cut, to }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const cv = document.createElement("canvas");
    [cv.width, cv.height] = [to.w, to.h];
    const g = cv.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, to.w, to.h);
    g.drawImage(img, cut.x, cut.y, cut.w, cut.h, 0, 0, to.w, to.h);
    return cv.toDataURL("image/png");
  }, { src, cut, to });
  const bitmapOf = async (src: string, most = MOST): Promise<{ bm: Bitmap; w: number; h: number }> => {
    const n = await naturalSize(await page(), src);
    if (n.error || !n.nw) throw new DrawError(`the browser cannot draw it (${n.error ?? "no size"})`);
    const k = Math.min(1, Math.sqrt(most / (n.nw * n.nh)));
    const r = await renderImage(await page(), src, [{ w: Math.max(1, Math.round(n.nw * k)), h: Math.max(1, Math.round(n.nh * k)) }]);
    return { bm: r.bitmaps[0]!, w: n.nw, h: n.nh };
  };
  /** Chữ người xem đã khoanh: đo từng khung trên bức hình. `k`: từ đơn vị của tệp khoanh vùng sang điểm ảnh của bức hình. */
  const pointed = async (r: Regions, bm: Bitmap, n: number, k: number): Promise<Words[]> => {
    const mine = inPage(r.text, n, k);
    const reads = mine.map((t) => ({ t, lines: t.text.split("\n").map((s) => s.trim()).filter(Boolean) })).map(({ t, lines }) => ({ t, lines, read: inkByColour(bm, t.box, t.color, lines.length) }));
    const all = await norms(await page(), reads.flatMap((x) => x.lines));
    const over = new Map(piled(mine).flatMap(([a, b]) => [[a, b], [b, a]] as const));
    let from = 0;
    return reads.map(({ t, lines, read }, i): Words => {
      const norm = all.slice(from, (from += lines.length));
      const base = { text: t.text, bold: t.bold, box: isInk(read) ? read.box : t.box, ...inkFields(read) };
      const other = over.get(i);
      if (other !== undefined) base.doubt ??= `its box lies over the box of ${quote(mine[other]!.text, 28)}: draw each box around its own words only. If the words themselves run into each other, they fail`;
      /** Những chữ đã khai có đủ mặt trong khung không, khi đã biết cỡ. */
      const absent = (px: number): string | undefined => {
        if (!isInk(read)) return undefined;
        const loose = Math.max(px * 1.5, bm.w * 0.03);
        const [l, r, u, d] = [read.box.x - t.box.x, t.box.x + t.box.w - read.box.x - read.box.w, read.box.y - t.box.y, t.box.y + t.box.h - read.box.y - read.box.h];
        const side = Math.max(l, r, u, d) > loose ? `the box goes ${Math.round(Math.max(l, r, u, d) / k)} px past the last letter found` : undefined;
        const hole = !/\s{2}|\t/.test(t.text) && Math.max(0, ...read.holes) > px * 1.5 ? "there is a gap in the middle of the words" : undefined;
        const why = hole ?? side;
        return why && `${why}: draw the box close around the words. If words are there, something covers them, they fade out, or they have another colour (then give them their own entry)`;
      };
      const loose = t.px === undefined ? undefined : absent(t.px * k);
      if (loose) base.doubt ??= loose;
      if (t.px !== undefined) return { ...base, px: t.px * k, sure: true };
      const each = isInk(read) ? read.spreads.flatMap((s, i) => (/[\p{L}\p{N}]{2}/u.test(lines[i] ?? "") && norm[i]!.spread ? [(100 * s) / norm[i]!.spread] : [])).sort((a, b) => a - b) : [];
      const px = each[Math.floor(each.length / 2)];
      // Cỡ tính theo chiều cao phải hợp với bề ngang của chính những chữ đó. Lệch xa là khai thiếu chỗ xuống hàng hay thiếu chữ: hai dòng coi là một thì chữ
      // "to" gấp ba, và mức đòi hỏi tụt từ 4,5 xuống 3 (30/12/2026). Phông hẹp nhất và rộng nhất đã thử nằm trong khoảng 0,6 đến 1,6.
      const fit = px === undefined ? 1 : px / ((100 * base.box.w) / Math.max(1, ...norm.map((x) => x.wide)));
      const most = isInk(read) ? tallest(read.box.h, t.text) : undefined;
      if (px === undefined || fit < 0.55 || fit > 1.8) {
        if (px !== undefined) base.doubt ??= "the words do not fit the letters found in its box: write \\n where a line breaks. If that is right, part of the words is covered, faded or has another colour (then give it its own entry), or the letters are spread wide: then add their px";
        return { ...base, sure: false, ...(most === undefined ? {} : { most }), ...(px === undefined ? {} : { unsized: true as const }) };
      }
      const gap = absent(px);
      if (gap) base.doubt ??= gap;
      return { ...base, px, sure: false };
    });
  };

  /** Ảnh lớn đã thu nhỏ để đo màu thì ô của mã nhỏ có thể nhoè mất: hỏi lại trên từng mảnh cắt ở cỡ thật. */
  const codesOf = async (src: string, bm: Bitmap, size: { w: number; h: number }, wanted: Box[]): Promise<Code[]> => {
    const out = await findCodes(bm);
    const k = bm.w / size.w;
    if (k > 0.99) return out;
    const cut = async (b: Box): Promise<void> => {
      const [x, y] = [Math.max(0, Math.floor(b.x / k)), Math.max(0, Math.floor(b.y / k))];
      const [w, h] = [Math.min(size.w - x, Math.ceil(b.w / k)), Math.min(size.h - y, Math.ceil(b.h / k))];
      const [piece] = (await renderImage(await page(), await redraw(src, { x, y, w, h }, { w, h }), [{ w, h }])).bitmaps;
      for (const c of await findInCut(piece!, x * k, y * k, k)) {
        const same = out.findIndex((o) => overlaps(o.box, c.box));
        if (same < 0) out.push(c);
        else if (out[same]!.broken && !c.broken) out[same] = c;
      }
    };
    for (const b of wanted) if (!out.some((c) => !c.broken && overlaps(c.box, b))) await cut({ x: b.x - b.w * 0.2, y: b.y - b.h * 0.2, w: b.w * 1.4, h: b.h * 1.4 });
    // Còn hơn sáu phần mười cỡ thật thì ô nhỏ nhất in được vẫn đủ điểm ảnh.
    const tile = 3200 * k;
    if (k < 0.6) for (let y = 0; y < bm.h; y += tile * 0.8) for (let x = 0; x < bm.w; x += tile * 0.8) await cut({ x, y, w: tile, h: tile });
    return out;
  };

  const rows: Row[] = [];
  try {
    for (const file of files) {
      const row: Row = { file, label: rel(file), kind: "picture", size: "", findings: [], notes: [], gaps: new Map(), sheets: [] };
      rows.push(row);
      const said = regions.get(file);
      const hard = (detail: string): void => void row.findings.push({ gate: "hard", check: "file", where: "file", detail, fix: "source" });
      const refuse = (what: string, how: string): never => {
        if (files.length === 1) fail(`${row.label}: ${what}`, "VALIDATION_ERROR", [how]);
        throw new Misfit(`${what}. ${how}`);
      };
      const blindAll = (why: string): void => {
        for (const c of ART_CHECKS) if (!["fonts", "links", "place", "resolution"].includes(c.id)) row.gaps.set(c.id, why);
      };
      try {
        let bytes: Buffer;
        try {
          bytes = readFileSync(file);
        } catch (e) {
          throw new PsdError(`it cannot be read (${(e as NodeJS.ErrnoException).code ?? (e as Error).message}): close the program that holds it, or check who may read it, then run again`);
        }
        const is = kindOf(bytes);
        if ("why" in is) throw new PsdError(is.why);
        row.kind = is.kind;
        const drawn: Drawn[] = [];
        const facts = { w: 0, h: 0, vector: false, alpha: false, format: is.format };
        /** Trang thứ hai trở đi có khổ khác trang đầu: tệp Canva hay gộp nhiều khổ vào một PDF. */
        const others: Array<{ where: string; w: number; h: number }> = [];
        let onPaper = paper;
        const ppis: Array<{ where: string; ppi: number; paper: { w: number; h: number } }> = [];

        if (is.kind === "cdr") {
          const c = readCdr(bytes);
          row.size = `${count(c.pages, "page")}${c.size ? `, ${c.size}` : ""}`;
          const note = fontFindings(c.fonts.map((font) => ({ font, text: "Aa", where: "file" })));
          row.findings.push(...note.findings);
          const left = c.texts.map((t) => ({ t, left: placeholderIn(t) })).find((x) => x.left);
          if (left) row.findings.push({ gate: "hard", check: "placeholder", where: "file", detail: `placeholder text ${quote(left.left!)} is still there`, fix: "source" });
          if (c.links.length) row.findings.push({ gate: "soft", check: "links", where: "file", detail: `${count(c.links.length, "picture is", "pictures are")} linked from the author's disk (${places(c.links.map((l) => l.split(/[\\/]/).at(-1)!))}): a printer who gets this file gets a gap`, fix: "source" });
          const why = "CorelDRAW artwork is not drawn here, because LibreOffice sets its text wrong: export a PDF or PNG from CorelDRAW and check that";
          for (const x of ART_CHECKS) if (!["fonts", "links", "placeholder"].includes(x.id)) row.gaps.set(x.id, why);
          row.notes.push(`made with ${c.made}; ${count(c.texts.length, "text")}${c.fonts.length ? `; fonts: ${places(c.fonts, 6)}` : ""}`);
          if (c.preview && shotsDir) row.notes.push(`the small preview stored in the file: ${rel(save(shotsDir, `${slugOf(row.label)}-preview.png`, c.preview, p.str("shots") === undefined))}`);
          continue;
        }

        if (is.kind === "pdf") {
          const pdfjs = findPdfjs(rt.env);
          if (!pdfjs) {
            blindAll("pdf.js is not downloaded");
            for (const id of ["fonts", "place", "resolution"]) row.gaps.set(id, "pdf.js is not downloaded");
            continue;
          }
          pdfUsed = true;
          const doc = await drawPdf(lazy.browser, pdfjs, bytes, { pages, large: print === undefined ? { size: 24 / display, relative: true } : paper ? { size: 18 / ((paper.w / 25.4) * 72), relative: true } : { size: 18, relative: false } });
          const first = doc.pages[0]!;
          const size = (pt: number): number => Math.round((pt / 72) * 25.4);
          row.size = `${count(doc.total, "page")}, ${size(first.w)} × ${size(first.h)} mm`;
          if (doc.total > doc.pages.length) {
            if (p.str("pages") === undefined) blindAll(`only the first ${pages} of ${doc.total} pages were drawn (--pages)`);
            else row.notes.push(`drew the first ${pages} of ${doc.total} pages (--pages)`);
          }
          if (doc.pages.some((x) => EMPTY_AI.test(x.text))) {
            blindAll("Illustrator saved this file without its PDF part, so there is no artwork to draw: save it again with Create PDF Compatible File on, or export a PDF");
            for (const id of ["fonts", "place", "resolution"]) row.gaps.set(id, "the file has no PDF part");
            continue;
          }
          Object.assign(facts, { w: first.w, h: first.h, vector: true });
          fits(said, first.w, first.h, doc.total, refuse);
          for (const x of doc.pages) if (![first, ...others].some((o) => Math.abs(o.w - x.w) < 1 && Math.abs(o.h - x.h) < 1)) others.push({ where: `page ${x.n}`, w: x.w, h: x.h });
          for (const x of doc.pages) {
            // Một tệp hay gộp nhiều khổ (tờ A3 và danh thiếp): in theo khổ trong tệp thì mỗi trang một khổ.
            const sheet = print === undefined ? undefined : (paper ?? { w: size(x.w), h: size(x.h) });
            const { bm } = await bitmapOf(x.art!.picture);
            const k = bm.w / x.w;
            const words = x.art!.lines.map((l): Words => ({
              text: l.text.trim(), box: l.box, px: l.pt * k, sure: true, bold: l.bold, font: l.font, ...(l.tilted ? {} : { line: true as const }),
              ...(l.fg === "none" ? { unseen: true as const } : { ink: { fg: parseHex(l.fg), bg: parseHex(l.bg), ratio: l.ratio, dark: l.dark, light: l.light } }),
              ...(l.lost && l.fg !== "none" ? { lost: { n: l.lost, of: l.of, gone: true as const } } : {}),
            }));
            const live = words.length;
            // Trang nào người khoanh chưa nhắc tới thì chưa ai xem trang đó. Danh sách chữ trống là nói cả tệp không có chữ nào ngoài chữ sống.
            const seen = !!said && (doc.total === 1 || said.pages?.includes(x.n) || [...said.text, ...said.items, ...(said.codes ?? []), ...said.charts].some((t) => t.page === x.n) || (!said.text.length && !said.pages));
            if (said) words.push(...unlisted(await pointed(said, bm, x.n, bm.w / (said.size?.[0] ?? x.w)), words));
            const art: ArtPage = { n: x.n, w: bm.w, h: bm.h, words, items: said ? inPage(said.items, x.n, bm.w / (said.size?.[0] ?? x.w)) : [] };
            const which = doc.total > 1 ? `page ${x.n}` : "the artwork";
            const none = said ? `: box it, or list the page in "pages" when there is none` : "";
            if (!seen && x.art!.ghosts) art.blind = `${which} carries an invisible text layer, as a scan does, so the words people see are part of a picture, and ${NO_REGIONS}${none}`;
            else if (!seen && !live) art.blind = `${which} has no live text (letters turned to outlines, or a picture), and ${NO_REGIONS}${none}`;
            Object.assign(art, { unit: x.w / bm.w, unitName: "pt" });
            drawn.push({ page: art, bitmap: bm, picture: x.art!.picture, unit: x.w / bm.w, unitName: "points", ...(sheet ? { paper: sheet } : {}) });
            if (sheet) for (const q of x.art!.photos) if (q.share > 0.01) ppis.push({ where: `page ${x.n}`, ppi: q.ppi / (paper ? paper.w / 25.4 / (x.w / 72) : 1), paper: sheet });
          }
          if (doc.pages.some((x) => x.letters && (x.paths || x.art!.photos.length)) && !said) row.notes.push("only live text was measured: words painted into a picture or turned to outlines are not seen until a regions file points at them");
        } else if (is.kind === "psd") {
          const d = readPsd(bytes);
          Object.assign(facts, { w: d.w, h: d.h });
          fits(said, d.w, d.h, 1, refuse);
          row.size = `${d.w} × ${d.h} px, ${d.mode} ${d.depth}-bit, ${d.dpi} ppi`;
          row.notes.push(`${count(d.layers, "layer")}, ${count(d.texts.length, "live text")}${d.hiddenTexts ? `, ${d.hiddenTexts} hidden and not measured` : ""}`);
          if (print !== undefined) onPaper ??= { w: Math.round((d.w / d.dpi) * 25.4), h: Math.round((d.h / d.dpi) * 25.4) };
          const small = Math.max(1, Math.ceil(Math.sqrt((d.w * d.h) / MOST)));
          let blind = d.blind;
          let got: { bm: Bitmap; src: string } | undefined;
          if (!blind) {
            try {
              const src = `data:image/png;base64,${d.picture(small).png.toString("base64")}`;
              got = { bm: (await bitmapOf(src)).bm, src };
            } catch (e) {
              if (!(e instanceof PsdError)) throw e;
              blind = `the merged picture inside is damaged (${e.message}): export a PNG`;
            }
          }
          const k = got ? small : 1;
          const words = d.texts.map((t): Words => {
            const read: Read = !got ? { why: blind! } : t.mask ? inkByMask(got.bm, t.mask.at, t.mask.v, k, t.text.split("\n").length) : { why: "the outline of its letters is not stored in the file, or is too large to read" };
            return { text: t.text.trim() || t.layer, box: { x: t.box.x / k, y: t.box.y / k, w: t.box.w / k, h: t.box.h / k }, ...(t.sizes[0] ? { px: t.sizes[0] / k } : { most: tallest(t.box.h / k, t.text) }), sure: true, bold: t.bold, ...(t.fonts[0] ? { font: t.fonts[0] } : {}), ...inkFields(read) };
          });
          if (got && said) words.push(...unlisted(await pointed(said, got.bm, 1, got.bm.w / (said.size?.[0] ?? d.w)), words));
          const art: ArtPage = { n: 1, w: d.w / k, h: d.h / k, words, items: said && got ? inPage(said.items, 1, got.bm.w / (said.size?.[0] ?? d.w)) : [] };
          if (!d.texts.length && !said) art.blind = `the file has no live text layer, and ${NO_REGIONS}`;
          else if (!said) row.notes.push("only live text layers were measured: words painted into other layers are not seen until a regions file points at them");
          art.unit = k;
          if (got) drawn.push({ page: art, bitmap: got.bm, picture: got.src, unit: d.w / got.bm.w, unitName: "pixels", ...(onPaper ? { paper: onPaper } : {}) });
          else {
            const j = judge(art, { display, ...(onPaper ? { print: onPaper } : {}), ...(place ? { place } : {}) }, (id) => (id ? `text ${id}` : "picture"));
            row.findings.push(...j.findings);
            for (const [id, why] of j.gaps) row.gaps.set(id, why);
            for (const id of ["contrast", "code", "chart"]) row.gaps.set(id, blind!);
          }
          for (const t of d.texts) if (t.fonts.length > 1) row.notes.push(`${quote(t.text)} mixes ${places(t.fonts)}`);
          row.findings.push(...fontFindings(d.texts.flatMap((t) => t.fonts.map((font) => ({ font, text: t.text, where: `layer ${quote(t.layer, 28)}` })))).findings);
        } else {
          if (print === "file") refuse("a picture has no printed size of its own", "Give it: --print 210x297");
          const state = wholePicture(bytes, is.format);
          if (state.cut) throw new PsdError("the file is cut short: part of the picture is missing. Copy or download it again");
          const src = await srcOf(bytes, is.format);
          const { bm, w, h } = await bitmapOf(src);
          facts.alpha = is.format === "png" ? [4, 6].includes(bytes[25] ?? 0) || bytes.includes("tRNS") : false;
          let clear = false;
          for (let i = 0; i < bm.data.length; i += 4) {
            const a = bm.data[i + 3]!;
            if (a === 255) continue;
            clear = true;
            for (let c = 0; c < 3; c++) bm.data[i + c] = (bm.data[i + c]! * a + 255 * (255 - a)) / 255;
            bm.data[i + 3] = 255;
          }
          facts.alpha ||= clear;
          if (clear) row.notes.push("the picture has see-through parts, measured on white");
          Object.assign(facts, { w, h });
          row.size = `${w} × ${h} px`;
          fits(said, w, h, 1, refuse);
          {
            const [cw, ch] = [Math.min(1024, w), Math.min(1024, h)];
            const [x0, y0] = [(w - cw) >> 1, (h - ch) >> 1];
            let cut = new Uint8ClampedArray(cw * ch * 4);
            // Ảnh lớn đã bị thu nhỏ để đo màu: độ nét phải đo ở cỡ thật.
            if (bm.w !== w) cut = (await renderImage(await page(), await redraw(src, { x: x0, y: y0, w: cw, h: ch }, { w: cw, h: ch }), [{ w: cw, h: ch }])).bitmaps[0]!.data as typeof cut;
            else for (let y = 0; y < ch; y++) cut.set(bm.data.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
            const e = edgeWidth(grayOver({ w: cw, h: ch, data: cut }, [255, 255, 255]), cw, ch);
            if (e.edges < 50) row.gaps.set("sharpness", "too few strong edges in the middle of the picture: it is plain there, soft on purpose, or enlarged many times");
            else if (e.width > 3.5) row.findings.push({ gate: "soft", check: "sharpness", where: "picture", detail: `the strongest edges are ${Math.round(e.width * 10) / 10} px wide (straight exports 1.7–2.7, enlarged ×2 about 4): enlarged from a smaller picture, or soft on purpose. Export it again from the source at full size`, fix: "source" });
          }
          const k = bm.w / (said?.size?.[0] ?? w);
          const art: ArtPage = { n: 1, w: bm.w, h: bm.h, words: said ? await pointed(said, bm, 1, k) : [], items: said ? inPage(said.items, 1, k) : [] };
          if (!said) art.blind = NO_REGIONS;
          art.unit = w / bm.w;
          if (state.frames > 1) for (const id of ["contrast", "placeholder", "code", ...(place ? ["safe-zone"] : [])]) row.gaps.set(id, `the picture moves (${state.frames} frames) and only its first frame was measured: save the other frames as PNG and check them too`);
          // Tờ soát mở trong trang khác: ảnh nặng thì đưa bản đã vẽ lại, không đưa địa chỉ chỉ có ở trang đo.
          const picture = bytes.length < HEAVY ? src : await redraw(src, { x: 0, y: 0, w, h }, { w: bm.w, h: bm.h });
          const codes = await codesOf(src, bm, { w, h }, inPage(said?.codes ?? [], 1, k).map((c) => c.box));
          drawn.push({ page: art, bitmap: bm, picture, unit: w / bm.w, unitName: "pixels", codes, ...(onPaper ? { paper: onPaper } : {}) });
          if (bytes.length >= HEAVY) await leave();
        }

        if (onPaper && !facts.vector) ppis.push({ where: "picture", ppi: Math.min(facts.w / (onPaper.w / 25.4), facts.h / (onPaper.h / 25.4)), paper: onPaper });
        for (const size of new Set(ppis.map((q) => `${q.paper.w} ${q.paper.h}`))) {
          const mine = ppis.filter((q) => `${q.paper.w} ${q.paper.h}` === size);
          row.findings.push(...printFindings(mine, mine[0]!.paper));
        }
        if (place && facts.w) row.findings.push(...placeFindings(place, facts), ...others.flatMap((o) => placeFindings(place, { ...facts, w: o.w, h: o.h }).map((f) => ({ ...f, where: o.where }))));
        if (is.kind === "pdf") {
          const f = fontFindings(drawn.flatMap((d) => d.page.words.flatMap((t) => (t.font ? [{ font: t.font, text: t.text, where: `page ${d.page.n}` }] : []))));
          row.findings.push(...f.findings);
          row.notes.push(...f.note);
        } else if (is.kind === "psd") {
          const fonts = [...new Set(drawn.flatMap((d) => d.page.words.flatMap((t) => (t.font ? [plainFont(t.font)] : []))))];
          if (fonts.length) row.notes.push(`fonts: ${places(fonts, 6)}`);
        }
        if (["pdf", "psd"].includes(is.kind) && !drawn.some((d) => d.page.words.some((t) => t.font)) && !row.gaps.has("fonts")) row.gaps.set("fonts", "the file has no live text");
        const many = drawn.length > 1;
        for (const d of drawn) {
          const spot = many ? `page ${d.page.n}` : "";
          const scale = d.bitmap.w / (said?.size?.[0] ?? (is.kind === "pdf" ? d.page.w * d.unit : facts.w));
          const wanted = inPage(said?.codes ?? [], d.page.n, scale);
          const found = (d.codes ?? (await findCodes(d.bitmap))).filter((c) => !(c.broken && said?.codes && !wanted.some((w) => overlaps(w.box, c.box))));
          // Mã cũng là thứ không được để nút bấm che, dù người khoanh có nhắc tới hay không.
          if (place?.covered) for (const c of found) if (!d.page.items.some((x) => overlaps(x.box, c.box))) d.page.items.push({ name: nameOf(c.format), box: c.box });
          const show: Show = { display, ...(d.paper ? { print: d.paper } : {}), ...(place ? { place } : {}) };
          const j = judge(d.page, show, (id) => [many ? `page ${d.page.n}` : "", id ? `text ${id}` : many ? "" : "picture"].filter(Boolean).join(" "));
          const codes = await judgeCodes(d.bitmap, found, wanted, { display, unit: d.unit, ...(d.paper ? { mm: d.paper.w / d.bitmap.w } : {}) }, spot);
          const charts = judgeCharts(d.bitmap, inPage(said?.charts ?? [], d.page.n, scale).map((c) => ({ ...c, values: c.values.map((v) => (v.box ? { ...v, box: { x: v.box.x * scale, y: v.box.y * scale, w: v.box.w * scale, h: v.box.h * scale } } : v)) })), spot);
          row.findings.push(...j.findings, ...codes.findings, ...charts.findings);
          if (!found.length && !wanted.length && said && !said.codes) row.notes.push(`${spot ? `${spot}: ` : ""}no QR code or barcode was found; if you see one, box it in "codes", and if there is none, write "codes":[]`);
          row.notes.push(...codes.notes.map((n) => (spot ? `${spot}: ${n}` : n)));
          for (const [id, why] of j.gaps) if (!row.gaps.has(id)) row.gaps.set(id, why);
          if (charts.gaps.length && !row.gaps.has("chart")) row.gaps.set("chart", charts.gaps.join("; "));
          j.marks.push(...codes.marks, ...charts.marks);
          const l = look(d.bitmap, [...d.page.words.map((t) => t.box), ...d.page.items.map((x) => x.box)]);
          if (!many) row.notes.push(...lookNotes(d.page, l, j));
          if (shotsDir) {
            try {
              mkdirSync(shotsDir, { recursive: true });
              keepOut(shotsDir, p.str("shots") === undefined);
              const path = join(shotsDir, `${slugOf(row.label)}${many ? `-${d.page.n}` : ""}.png`);
              await shootArt(lazy.browser, {
                title: `${row.label}${many ? ` · page ${d.page.n}` : ""}`, sub: `${row.size}${place ? ` · for ${place.name}` : ""}${d.paper ? ` · printed ${d.paper.w} × ${d.paper.h} mm` : ""}${d.page.blind ? ` · ${d.page.blind}: read the boxes off the ruler` : ""}`,
                picture: d.picture, w: d.bitmap.w, h: d.bitmap.h, unit: d.unit, unitName: d.unitName, marks: j.marks, rows: [...j.rows, ...codes.rows, ...charts.rows], ...(place?.covered ? { covered: place.covered } : {}), display, map: l.map,
              }, path);
              row.sheets.push(path);
            } catch (e) {
              if (e instanceof AxiError) throw e;
              row.notes.push(`the review sheet was not saved (${String((e as Error).message).split("\n")[0]!.slice(0, 160)}): the measurements stand, but nobody has seen the picture`);
            }
          }
        }
      } catch (e) {
        // Thiếu trình duyệt hay lời gọi sai là chuyện của cả lượt; mọi lỗi khác là của riêng tệp này.
        if (e instanceof AxiError) throw e;
        // Lỗi lạ có thể là trình duyệt vừa chết hay trang đo kẹt: tệp sau bắt đầu lại từ trang mới.
        if (!(e instanceof Misfit || e instanceof PsdError || e instanceof CdrError)) await leave();
        if (e instanceof Misfit) for (const c of ART_CHECKS) row.gaps.set(c.id, e.message);
        else if (e instanceof PsdError || e instanceof CdrError || e instanceof DrawError) hard(e.message);
        else hard(`the check stopped on this file (${String((e as Error).message ?? e).split("\n")[0]!.slice(0, 160)}), so whatever is not listed here is not measured`);
      }
    }
  } finally {
    await lazy.close();
  }

  const measured = (c: ArtCheck, r: Row): boolean => (!c.only || c.only.includes(r.kind)) && (c.with !== "for" || (!!place && (c.id !== "safe-zone" || !!place.covered))) && (c.with !== "print" || print !== undefined) && (c.with !== "charts" || !!regions.get(r.file)?.charts.length);
  const hardOf = (r: Row): DocFinding[] => r.findings.filter((f) => f.gate === "hard");
  const failing = rows.filter((r) => hardOf(r).length);
  const soft = rows.reduce((a, r) => a + r.findings.length - hardOf(r).length, 0);
  const blind = rows.filter((r) => ART_CHECKS.some((c) => c.gate === "hard" && measured(c, r) && r.gaps.has(c.id)));
  const why = [...new Set(blind.flatMap((r) => ART_CHECKS.filter((c) => c.gate === "hard" && measured(c, r)).flatMap((c) => r.gaps.get(c.id) ?? [])))];
  const unmeasured = [blind.length ? `${count(blind.length, "file has", "files have")} hard checks left unmeasured (${places(why, 2)})` : "", unread.length ? `${count(unread.length, "file was", "files were")} not read (${places(unread)})` : ""].filter(Boolean);
  const many = rows.length > 1;
  const all = rows.flatMap((r) => r.findings.map((f) => ({ ...f, file: r.label }))).sort((a, b) => (a.gate === b.gate ? 0 : a.gate === "hard" ? -1 : 1));
  const out: Record<string, unknown> = {
    status: failing.length
      ? `fail: ${failing.length} of ${count(rows.length, "file")} ${failing.length === 1 ? "has" : "have"} hard failures (${rows.reduce((a, r) => a + hardOf(r).length, 0)} hard, ${soft} soft)${blind.length ? "; some checks are not measured" : ""}`
      : unmeasured.length ? `not fully measured: 0 hard failures in what was read, but ${unmeasured.join(", and ")}` : `pass: ${count(rows.length, "file")}, 0 hard failures, ${soft} soft`,
    shown: `${print === undefined ? `${display} px wide` : paper ? `printed ${paper.w} × ${paper.h} mm` : "printed at the size in the file"}${place ? `, for ${place.name}` : ""}; ${[pdfUsed ? "pdf.js" : "", via ? `via ${via}` : "nothing drawn"].filter(Boolean).join(", ")}; ${((Date.now() - t0) / 1000).toFixed(1)} s`,
    files: rows.map((r) => ({ file: r.label, kind: r.kind, size: r.size || "not read", hard: hardOf(r).length, soft: r.findings.length - hardOf(r).length })),
    checks: ART_CHECKS.filter((c) => rows.some((r) => measured(c, r))).map((c) => {
      const mine = rows.filter((r) => measured(c, r));
      const n = mine.reduce((a, r) => a + r.findings.filter((f) => f.check === c.id).length, 0);
      const gaps = mine.filter((r) => r.gaps.has(c.id) || r.findings.some((f) => f.check === "file"));
      return { check: c.id, gate: c.gate, result: [n ? count(n, "finding") : "", gaps.length ? `not measured${many && gaps.length < mine.length ? ` in ${count(gaps.length, "file")}` : ""}: ${gaps[0]!.gaps.get(c.id) ?? "the file finding stopped it"}` : ""].filter(Boolean).join("; ") || "ok" };
    }),
  };
  const limit = p.global.full ? Infinity : (p.global.limit ?? 40);
  const shown = all.slice(0, limit);
  if (shown.length < all.length) out["count"] = `${shown.length} of ${all.length} total`;
  out["findings"] = shown.length ? shown.map((f) => ({ gate: f.gate, ...(many ? { file: f.file } : {}), check: f.check, where: f.where, detail: f.detail })) : "0 findings found";
  const notes = rows.flatMap((r) => r.notes.map((n) => (many ? `${r.label}: ${n}` : n)));
  if (print !== undefined) notes.push("bleed, ink coverage and PDF/X are not checked: ask the printer for their profile");
  if (notes.length) out["notes"] = notes;

  const help: string[] = [];
  const sheets = rows.flatMap((r) => r.sheets);
  const mute = rows.find((r) => r.gaps.get("contrast")?.includes(NO_REGIONS));
  if (mute) help.push(`Look at ${mute.sheets[0] ? rel(mute.sheets[0]) : "the picture"}, write what you see into ${rel(beside(mute.file))}, then run again: {"size":[w,h],"text":[{"text":"the words","box":[left,top,width,height],"color":"#rrggbb"}],"items":[{"name":"product","box":[left,top,width,height]}]}; no text at all: {"text":[]}`);
  if (failing.length) help.push("Fix hard failures in the source file, export again and rerun the same command; soft ones need a fix or a written reason");
  if (rows.some((r) => r.kind === "picture" && r.findings.length)) help.push("No source file left? Rebuild the layout as a page with the kit's tokens, keep the product photo, and shoot it at the same size");
  if (unread.length) help.push(...[...new Set(unread.map((f) => extname(f).toLowerCase()))].map((e) => `${e}: ${EXPORT[e]}`));
  if (rows.some((r) => [...r.gaps.values()].some((g) => g.startsWith("pdf.js")))) help.push("Run `design-kit setup --docs` once to download pdf.js");
  if (sheets.length) help.push(`Open the ${sheets.length === 1 ? "sheet" : "sheets"} (${places(sheets.map(rel), 4)}) and judge what is not measured: is the offer clear at a glance, what stands out first, are the words right`);
  if (all.length > shown.length) help.push(`${all.length - shown.length} more findings: add --full`);
  out["help"] = help;
  if (p.bool("strict") && (failing.length || unmeasured.length)) process.exitCode = 1;
  return out;
}

const inkFields = (r: Read): Pick<Words, "ink" | "why" | "doubt" | "lost"> => (isInk(r) ? { ink: { fg: r.fg, bg: r.bg, ratio: r.ratio, dark: r.dark, light: r.light, ...(r.rim ? { rim: r.rim } : {}) }, ...(r.doubt ? { doubt: r.doubt } : {}), ...(r.lost ? { lost: r.lost } : {}) } : { why: r.why });
/** Cỡ chữ lớn nhất có thể khi nét cao chừng đó. Có chữ hoa, chữ số hay chữ có thân cao thì nét cao ít nhất 0,62 cỡ chữ; chỉ có chữ thấp như "acem" thì 0,45. Mỗi dòng thêm vào cao ít nhất một cỡ chữ. */
function tallest(high: number, text: string): number {
  const lines = text.split("\n").filter((s) => s.trim()).length || 1;
  return high / (lines - 1 + (/[\p{Lu}\p{N}bdfhklđ]/u.test(text) ? 0.62 : 0.45));
}

/** Thư mục mặc định nằm ngoài git của dự án đang mở: tờ soát hiện nội dung chưa công bố. Thư mục người dùng chọn thì để yên. */
export function keepOut(dir: string, own: boolean): void {
  if (own && !existsSync(join(dir, ".gitignore"))) writeFileSync(join(dir, ".gitignore"), "*\n");
}
export function save(dir: string, name: string, data: Buffer, own: boolean): string {
  mkdirSync(dir, { recursive: true });
  keepOut(dir, own);
  writeFileSync(join(dir, name), data);
  return join(dir, name);
}

function lookNotes(p: ArtPage, l: ReturnType<typeof look>, j: Judged): string[] {
  const out: string[] = [];
  const sizes = [...new Set(j.rows.map((r) => r.size).filter((s) => s !== "not known"))];
  if (sizes.length > 1) out.push(`text sizes as shown: ${places(sizes, 8)}`);
  out.push(`colour: ${count(l.hues, "strong hue family", "strong hue families")}, ${Math.round(l.vivid * 100)}% of the picture vivid`);
  const names = [...p.words.map((t) => quote(t.text, 24)), ...p.items.map((x) => x.name)];
  if (names.length) {
    const top = names.map((name, i) => ({ name, v: l.pull[i]! })).sort((a, b) => b.v - a.v).slice(0, 4).map((x) => `${x.name} ${Math.round(x.v * 100)}%`);
    const rest = Math.max(0, 1 - l.pull.reduce((a, v) => a + v, 0));
    out.push(`colour differs from its surroundings mostly at: ${top.join(", ")}, everything else ${Math.round(rest * 100)}% (a hint, not eye tracking)`);
  }
  return out;
}
