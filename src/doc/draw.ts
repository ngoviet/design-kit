import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { AxiError } from "../errors.js";

/** Chữ cùng màu, cùng nền, cùng cỡ trên một trang: một dòng phát hiện, không phải mỗi chữ một dòng. */
export interface Ink {
  text: string;
  n: number;
  pt: number;
  bold: boolean;
  /** Tỉ lệ tương phản; 1 là không thấy nét chữ nào trên trang. */
  ratio: number;
  /** Mức phải đạt: 3 với chữ lớn (18 pt, hay 14 pt đậm), 4,5 với chữ thường. */
  need: number;
  fg: string;
  bg: string;
}
/** Một dòng chữ của trang, cho check-art: chỗ đứng tính bằng điểm ảnh của `picture`. */
export interface DrawnLine extends Omit<Ink, "n"> {
  font: string;
  box: { x: number; y: number; w: number; h: number };
  /** Độ chói tối nhất và sáng nhất của nền dưới dòng, bỏ 5% mỗi đầu: màu gợi ý phải đạt với cả hai. */
  dark: number;
  light: number;
  /** Số chữ cái có trong tệp mà không thấy trên trang, và số chữ cái của dòng. */
  lost: number;
  of: number;
  /** Dòng nằm nghiêng: khung chỉ là hộp bao, trùm cả những thứ quanh nó. */
  tilted: boolean;
}
export interface Large {
  size: number;
  relative: boolean;
}
export interface DrawnPage {
  n: number;
  w: number;
  h: number;
  /** Chữ của trang, để tìm chữ giữ chỗ. */
  text: string;
  letters: number;
  /** Chữ chép ra thành ký tự rác: ô thay thế, vùng dùng riêng. */
  garbled: number;
  /** Phần diện tích trang do ảnh phủ. */
  pictures: number;
  /** Có nét vẽ véc-tơ. */
  paths: boolean;
  /** Chữ đứng ngoài thẻ và cũng không phải vật trang trí. */
  untagged: number;
  figures: Array<{ alt: string }>;
  fonts: Array<{ name: string; embedded: boolean }>;
  measured: number;
  low: Ink[];
  /** Ảnh trang thu nhỏ, chỗ trượt tương phản có khung. */
  shot: string;
  /** Chỉ có khi vẽ cho check-art: từng dòng chữ, bức hình của trang, và ảnh điểm đặt trên trang. */
  art?: { lines: DrawnLine[]; picture: string; photos: Array<{ w: number; h: number; ppi: number; share: number }>; /** Mẩu chữ ẩn: lớp nhận dạng chữ của bản quét. Không ai thấy chúng, mà chữ người ta thấy thì nằm trong ảnh. */ ghosts: number };
}
export interface DrawnDoc {
  pages: DrawnPage[];
  total: number;
  title: string;
  /** Trình đọc hiện tiêu đề thay cho tên tệp. */
  showsTitle: boolean;
  lang: string;
  tagged: boolean;
  producer: string;
}
/** PDF không mở được: khoá mật khẩu, hỏng. */
export class DrawError extends Error {}

/**
 * Địa chỉ giả của trang đo; mọi yêu cầu do `drawPdf` trả lời. Phải là localhost (đo 29/12/2026, Edge 159): với tên miền khác, kể cả đuôi
 * ".invalid", Edge đi hỏi thêm gì đó và giữ việc đóng trình duyệt lại 6,3 giây khi nó mới mở chưa tới một giây; đuôi ".local" còn đứng thêm
 * 2 giây mỗi lần mở trang vì Windows dò mDNS. Cổng 9 nằm trong danh sách cấm của trình duyệt: yêu cầu nào lọt ra cũng không đi đâu được.
 */
const ORIGIN = "http://localhost:9";
const MIME: Record<string, string> = { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".html": "text/html" };
/** Mỗi trang một lần gọi, quá hạn thì trang đó hỏng chứ không treo cả lệnh. */
const PAGE_MS = 60_000;

/**
 * PDF vào trình duyệt theo từng khúc. Một gói lệnh gửi cho trình duyệt không được quá 100 MB, mà base64 làm dữ liệu to thêm một phần ba: gửi một lần thì tệp 80 MB
 * làm đứt kênh, lệnh đứng gần ba phút rồi báo "browser has been closed" (đo 30/12/2026; tệp 70 MB mất 2,4 giây).
 */
const PIECE = 16 * 1024 * 1024;

const inTime = <T>(work: Promise<T>, what: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([work, new Promise<never>((_, no) => (timer = setTimeout(() => no(new DrawError(`${what} took over ${PAGE_MS / 1000} s`)), PAGE_MS)))]).finally(() => clearTimeout(timer));
};

/** Lỗi bất ngờ của một tệp là chuyện của tệp đó: nói tên việc đang làm, để tệp khác trong cùng lượt vẫn được báo. Thiếu trình duyệt thì là chuyện của cả lượt. */
const own = (what: string) => (e: unknown): never => {
  if (e instanceof DrawError || e instanceof AxiError) throw e;
  throw new DrawError(`${what} cannot be read (${String((e as Error).message ?? e).split("\n")[0]!.replace(/^[\w.]+: /, "").slice(0, 160)})`);
};

/** Mở PDF bằng pdf.js trong trình duyệt của cổng, đo từng trang. Trang không ra mạng: mọi yêu cầu đều do hàm này trả lời. */
export async function drawPdf(browser: Browser, pdfjs: string, pdf: Buffer, opts: { pages: number; /** Vẽ cho check-art: chữ từ cỡ này là chữ lớn (chữ đậm: từ 7/9 cỡ đó), tính bằng pt, hay bằng phần của bề rộng trang. */ large?: Large }): Promise<DrawnDoc> {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1 }).catch(own("the PDF"));
  try {
    const page = await ctx.newPage();
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== ORIGIN) return route.abort();
      if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>design-kit</title>" });
      if (url.pathname === "/doc.pdf") return route.fulfill({ contentType: "application/pdf", body: pdf.subarray(Number(url.searchParams.get("at")), Number(url.searchParams.get("at")) + PIECE) });
      const file = join(pdfjs, decodeURIComponent(url.pathname).replace(/\.\./g, ""));
      return existsSync(file) ? route.fulfill({ contentType: MIME[extname(file)] ?? "application/octet-stream", body: readFileSync(file) }) : route.fulfill({ status: 404, body: "" });
    });
    await page.goto(`${ORIGIN}/`);
    await page.addScriptTag({ type: "module", content: 'import * as p from "/build/pdf.min.mjs"; p.GlobalWorkerOptions.workerSrc = "/build/pdf.worker.min.mjs"; window.dkPdf = p;' });
    await page.waitForFunction(() => "dkPdf" in window, undefined, { timeout: PAGE_MS });
    const facts = await inTime(openDoc(page, pdf.length), "opening the PDF");
    if ("error" in facts) throw new DrawError(facts.error);
    const pages: DrawnPage[] = [];
    for (let n = 1; n <= Math.min(facts.total, opts.pages); n++) pages.push(await inTime(measurePage(page, n, opts.large), `page ${n}`).catch(own(`page ${n}`)));
    return { ...facts, pages };
  } catch (e) {
    return own("the PDF")(e);
  } finally {
    // Trình duyệt đã chết thì đóng cũng hỏng: đừng để lỗi đó che lỗi thật.
    await ctx.close().catch(() => undefined);
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any -- pdf.js chạy trong trang, kit không mang kiểu của nó */
const openDoc = (page: Page, size: number): Promise<Omit<DrawnDoc, "pages"> | { error: string }> =>
  page.evaluate(async ({ size, piece }) => {
    const w = window as any;
    try {
      const data = new Uint8Array(size);
      for (let at = 0; at < size; at += piece) data.set(new Uint8Array(await (await fetch(`/doc.pdf?at=${at}`)).arrayBuffer()), at);
      w.dkDoc = await w.dkPdf.getDocument({ data, cMapUrl: "/cmaps/", cMapPacked: true, standardFontDataUrl: "/standard_fonts/", wasmUrl: "/wasm/", iccUrl: "/iccs/", fontExtraProperties: true, isEvalSupported: false }).promise;
    } catch (e) {
      const name = (e as Error).name;
      return { error: name === "PasswordException" ? "the PDF is locked with a password" : `the PDF does not open (${(e as Error).message.split("\n")[0]})` };
    }
    const { info, metadata } = await w.dkDoc.getMetadata();
    const [mark, prefs] = await Promise.all([w.dkDoc.getMarkInfo().catch(() => null), w.dkDoc.getViewerPreferences().catch(() => null)]);
    // pdf.js 6 trả Map, bản 5 trả object thường: đọc nhầm kiểu thì PDF nào cũng thành "không có thẻ" (29/12/2026).
    const on = (from: any, key: string): boolean => !!(from instanceof Map ? from.get(key) : from?.[key]);
    return {
      total: w.dkDoc.numPages as number, title: String(metadata?.get("dc:title") || info?.Title || ""), lang: String(info?.Language ?? ""), tagged: on(mark, "Marked"), producer: String(info?.Producer ?? ""),
      showsTitle: on(prefs, "DisplayDocTitle"),
    };
  }, { size, piece: PIECE });

const measurePage = (page: Page, n: number, large?: Large): Promise<DrawnPage> =>
  page.evaluate(async ({ n, large }: { n: number; large?: Large | undefined }) => {
    const w = window as any;
    const pdf = w.dkPdf;
    const OPS = pdf.OPS as Record<string, number>;
    const pg = await w.dkDoc.getPage(n);
    const size = pg.getViewport({ scale: 1 });
    // Ba điểm ảnh một pt: nét chữ thường của cỡ 8 pt rộng hơn hai điểm, nên có điểm nằm trọn trong nét.
    const scale = Math.min(3, 2600 / Math.max(size.width, size.height));
    const TEXT = new Set([OPS["showText"], OPS["showSpacedText"], OPS["nextLineShowText"], OPS["nextLineSetSpacingShowText"]]);
    // Bỏ mọi lệnh tô, vẽ, đặt ảnh, giữ lệnh đổi trạng thái: chỉ còn nét chữ trên nền trong suốt.
    const DRAWS = new Set(["stroke", "closeStroke", "fill", "eoFill", "fillStroke", "eoFillStroke", "closeFillStroke", "closeEOFillStroke", "shadingFill", "rawFillPath", "paintImageMaskXObject", "paintImageMaskXObjectGroup", "paintImageMaskXObjectRepeat", "paintImageXObject", "paintInlineImageXObject", "paintInlineImageXObjectGroup", "paintImageXObjectRepeat", "paintSolidColorImageMask"].map((k) => OPS[k]).filter((v) => v !== undefined));
    const drawsOnly = (fn: number, args: any): boolean => DRAWS.has(fn) || (fn === OPS["constructPath"] && DRAWS.has(args?.[0]));
    const paint = async (viewport: any, text: boolean | "only"): Promise<ImageData & { canvas?: HTMLCanvasElement }> => {
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(viewport.width));
      cv.height = Math.max(1, Math.round(viewport.height));
      const g = cv.getContext("2d", { willReadFrequently: true })!;
      await pg.render({ canvasContext: g, canvas: cv, viewport, ...(text === true ? {} : text ? { background: "rgba(0,0,0,0)", operationsFilter: (i: number, list: any) => !drawsOnly(list.fnArray[i], list.argsArray[i]) } : { operationsFilter: (i: number, list: any) => !TEXT.has(list.fnArray[i]) }) }).promise;
      return Object.assign(g.getImageData(0, 0, cv.width, cv.height), { canvas: cv });
    };
    const vp = pg.getViewport({ scale });
    const full = await paint(vp, true);
    const bare = await paint(vp, false);
    const alone = large === undefined ? undefined : await paint(vp, "only");

    // ---- Lệnh vẽ: thẻ, ảnh, phông ----
    const ops = await pg.getOperatorList();
    const fontIds = new Set<string>();
    const tags: boolean[] = [];
    let untagged = 0;
    let pictures = 0;
    const photos: Array<{ w: number; h: number; ppi: number; share: number }> = [];
    let paths = false;
    let hiddenMode = false;
    /** Chữ vẽ ở chế độ ẩn, bỏ dấu cách: để biết một mẩu chữ không thấy là lớp ẩn của bản quét hay là chữ thật bị che. */
    let ghost = "";
    let mode = 0;
    const modes: number[] = [];
    const plain = (s: string): string => s.normalize("NFKC").replace(/\s+/g, "");
    type M = [number, number, number, number, number, number];
    const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    let ctm: M = [1, 0, 0, 1, 0, 0];
    const stack: M[] = [];
    ops.fnArray.forEach((fn: number, i: number) => {
      const args = ops.argsArray[i];
      if (fn === OPS["save"] || fn === OPS["paintFormXObjectBegin"]) modes.push(mode);
      else if (fn === OPS["restore"] || fn === OPS["paintFormXObjectEnd"]) mode = modes.pop() ?? mode;
      else if (fn === OPS["setTextRenderingMode"]) mode = args[0];
      else if (TEXT.has(fn) && mode === 3) ghost += plain((args as any[]).flat().map((g) => g?.unicode ?? "").join(""));
      if (fn === OPS["save"]) stack.push(ctm);
      else if (fn === OPS["restore"] || fn === OPS["paintFormXObjectEnd"]) ctm = stack.pop() ?? ctm;
      else if (fn === OPS["transform"]) ctm = mul(ctm, Array.from(args) as M);
      else if (fn === OPS["paintFormXObjectBegin"]) {
        stack.push(ctm);
        if (args?.[0]) ctm = mul(ctm, Array.from(args[0]) as M);
      } else if (fn === OPS["paintImageXObject"] || fn === OPS["paintInlineImageXObject"] || fn === OPS["paintImageMaskXObject"]) {
        const area = Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]);
        pictures += area;
        const [w0, h0] = fn === OPS["paintInlineImageXObject"] ? [args[0]?.width, args[0]?.height] : [args[1], args[2]];
        if (fn !== OPS["paintImageMaskXObject"] && w0 > 0 && h0 > 0) photos.push({ w: w0, h: h0, ppi: (Math.min(w0 / Math.hypot(ctm[0], ctm[1]), h0 / Math.hypot(ctm[2], ctm[3])) * 72) / (size.userUnit || 1), share: area / ((size.width * size.height) / (size.userUnit || 1) ** 2) });
      }
      else if (fn === OPS["constructPath"]) paths = true;
      else if (fn === OPS["setFont"]) fontIds.add(args[0]);
      else if (fn === OPS["setTextRenderingMode"] && args[0] % 4 === 3) hiddenMode = true;
      else if (fn === OPS["beginMarkedContent"] || fn === OPS["beginMarkedContentProps"]) tags.push(args?.[0] === "Artifact" || (args?.[1] !== null && args?.[1] !== undefined && args[0] !== "OC"));
      else if (fn === OPS["endMarkedContent"]) tags.pop();
      else if (TEXT.has(fn) && !tags.includes(true)) untagged += (args[0] as any[]).filter((g) => g?.unicode?.trim?.()).length;
    });
    const fontOf = (id: string): any => (pg.commonObjs.has(id) ? pg.commonObjs.get(id) : pg.objs.has(id) ? pg.objs.get(id) : undefined);
    const fonts = [...fontIds].map(fontOf).filter(Boolean).map((f: any) => ({ name: String(f.name ?? f.loadedName).replace(/^[A-Z]{6}\+/, ""), embedded: !f.missingFile || !!f.isType3Font }));

    // ---- Hình trong cây thẻ ----
    const figures: Array<{ alt: string }> = [];
    const visit = (t: any): void => {
      if (t?.role === "Figure") figures.push({ alt: String(t.alt ?? "") });
      for (const k of t?.children ?? []) if (k.role) visit(k);
    };
    visit(await pg.getStructTree().catch(() => null));

    // ---- Tương phản ----
    const lin = (c: number): number => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lum = (r: number, g: number, b: number): number => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const ratioOf = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const hex = (c: number[]): string => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
    const mid = (v: number[]): number => v.sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
    type Box = { x0: number; y0: number; x1: number; y1: number };
    /**
     * Màu chữ là màu của các điểm khác nền nhiều nhất; nền là các điểm ngay dưới thân chữ, lấy phần kém nhất nên chữ trên ảnh chụp không lọt.
     * pdf.js gộp hai màu chữ liền nhau thành một mẩu, nên từng chữ cái còn được xét riêng: "Giảm 20%" trắng rồi "đến hết tháng" xanh đậm trên nền xanh đậm từng
     * được chấm 16:1 (30/12/2026). `keen`: chữ nhạt tới mức nào so với màu chính thì không còn đổ cho khử răng cưa. `upright`: dòng chạy dọc.
     */
    interface Got { ratio: number; fg: string; bg: string; dark: number; light: number }
    const coloursOf = (a: ImageData, b: ImageData, ink: Array<[number, number]>, most: number): { fg: number[]; bg: number[] } => {
      const core = ink.filter(([d]) => d >= most * 0.92).map(([, p]) => p);
      const at = (img: ImageData): number[] => [0, 1, 2].map((k) => mid(core.map((p) => img.data[p + k]!)));
      return { fg: at(a), bg: at(b) };
    };
    /** Màu của cụm này chỉ là màu chung của cả dòng bị khử răng cưa làm nhạt đi. */
    const sameInk = (main: { fg: number[] }, one: { fg: number[]; bg: number[] }, keen: number): boolean => {
      const [v, u] = [main.fg.map((c, k) => c - one.bg[k]!), one.fg.map((c, k) => c - one.bg[k]!)];
      const share = v.reduce((t, c, k) => t + c * u[k]!, 0) / (v.reduce((t, c) => t + c * c, 0) || 1);
      return share >= keen && Math.hypot(...u.map((c, k) => c - share * v[k]!)) < 30;
    };
    /** Chữ cái gần như trùng màu với chỗ nó đứng. Chỉ hỏi khi vẽ cho check-art: một chữ số mất hút ở cuối dòng dài thì dưới một phần mười dòng, và phép đo cả dòng bỏ qua nó. */
    const vanishes = (one: { fg: number[]; bg: number[] }): boolean => large !== undefined && ratioOf(lum(one.fg[0]!, one.fg[1]!, one.fg[2]!), lum(one.bg[0]!, one.bg[1]!, one.bg[2]!)) < 1.6;
    /** Chữ cái kém nằm trong một dòng cùng màu: màu gợi ý phải đạt ở mọi chỗ dòng đó đi qua, không chỉ ở chỗ kém. */
    const spread = (whole: Got, one: Got, same: boolean): Got => (same ? { ...one, dark: Math.min(whole.dark, one.dark), light: Math.max(whole.light, one.light) } : one);
    const measure = (a: ImageData, b: ImageData, box: Box, keen: number, upright: boolean): Got | undefined => {
      const [x0, y0, x1, y1] = [Math.max(0, Math.floor(box.x0)), Math.max(0, Math.floor(box.y0)), Math.min(a.width, Math.ceil(box.x1)), Math.min(a.height, Math.ceil(box.y1))];
      const ink: Array<[number, number]> = [];
      let most = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const p = (y * a.width + x) * 4;
          const d = Math.max(Math.abs(a.data[p]! - b.data[p]!), Math.abs(a.data[p + 1]! - b.data[p + 1]!), Math.abs(a.data[p + 2]! - b.data[p + 2]!));
          if (d > 6) ink.push([d, p]);
          if (d > most) most = d;
        }
      }
      if (!ink.length) return undefined;
      const main = coloursOf(a, b, ink, most);
      const whole = against(b, main, { x0, y0, x1, y1 });
      let worst = whole;
      const [long, tall] = upright ? [y1 - y0, x1 - x0] : [x1 - x0, y1 - y0];
      const along = (p: number): number => (upright ? Math.floor(p / 4 / a.width) - y0 : ((p / 4) % a.width) - x0);
      const cross = (p: number): number => (upright ? ((p / 4) % a.width) - x0 : Math.floor(p / 4 / a.width) - y0);
      const part = new Int32Array(long + 1).fill(-1);
      for (const [, p] of ink) part[along(p)] = 0;
      const parts: Array<{ lo: number; hi: number; top: number; low: number; most: number; ink: Array<[number, number]> }> = [];
      for (let i = 0; i < long; i++) {
        if (part[i] === -1) continue;
        if (!i || part[i - 1] === -1) parts.push({ lo: i, hi: i, top: Infinity, low: -1, most: 0, ink: [] });
        parts.at(-1)!.hi = i;
        part[i] = parts.length - 1;
      }
      for (const q of ink) {
        const s = parts[part[along(q[1])]!]!;
        const c = cross(q[1]);
        s.ink.push(q);
        s.most = Math.max(s.most, q[0]);
        s.top = Math.min(s.top, c);
        s.low = Math.max(s.low, c);
      }
      for (const s of parts) {
        // Dấu chấm, dấu phẩy, mẩu nét ở mép: quá nhỏ để có một điểm ảnh nằm trọn trong nét.
        if (s.hi - s.lo < Math.max(2, tall * 0.12) || s.low - s.top < tall * 0.3 || s.ink.length < 12) continue;
        const own = coloursOf(a, b, s.ink, s.most);
        if (sameInk(main, own, keen) && !vanishes(own)) continue;
        const one = against(b, own, upright ? { x0, x1, y0: y0 + s.lo, y1: y0 + s.hi + 1 } : { x0: x0 + s.lo, x1: x0 + s.hi + 1, y0, y1 });
        if (one.ratio < worst.ratio) worst = spread(whole, one, sameInk(main, own, keen));
      }
      return worst;
    };
    /** Một màu chữ so với nền trong một khung. */
    const against = (b: ImageData, { fg, bg }: { fg: number[]; bg: number[] }, { x0, y0, x1, y1 }: Box): Got => {
      const l = lum(fg[0]!, fg[1]!, fg[2]!);
      const high = y1 - y0;
      const down = Math.max(1, Math.floor(high / 24));
      const across = Math.max(1, Math.floor(((x1 - x0) * high) / down / 1200));
      const rows: Array<Array<{ v: number; p: number }>> = [];
      for (let y = y0; y < y1; y += down) {
        const row: Array<{ v: number; p: number }> = [];
        for (let x = x0; x < x1; x += across) {
          const p = (y * b.width + x) * 4;
          row.push({ v: lum(b.data[p]!, b.data[p + 1]!, b.data[p + 2]!), p });
        }
        rows.push(row);
      }
      // Vạch mảnh chạy ngang thân chữ (giá cũ gạch bỏ) là nét vẽ nên có mặt trong bản không chữ, mà nó không phải nền: chữ đen gạch vạch đen từng ra 1:1.
      const each = rows.map((r) => mid(r.map((q) => q.v)));
      const usual = mid([...each]);
      const off = each.map((v) => ratioOf(v, usual) > 1.1);
      const thin = Math.max(3, Math.round((high * 0.22) / down));
      const line = off.map(() => false);
      for (let i = 1; i < off.length; i++) {
        if (!off[i] || off[i - 1]) continue;
        let end = i;
        while (off[end]) end++;
        if (end < off.length && end - i <= thin) line.fill(true, i, end);
      }
      const under = rows.flatMap((r, i) => (line[i] ? [] : r.map(({ v, p }) => ({ r: ratioOf(l, v), p })))).sort((p, q) => p.r - q.r);
      const ratio = under[Math.floor(under.length / 10)]!.r;
      // Chữ nằm vắt qua hai nền: tỉ lệ là của phần kém, nên màu nền báo ra cũng phải là của phần đó. Bản 0.8.0 từng báo "3,68:1, #ffffff trên #000000" (30/12/2026).
      const there = under.slice(Math.floor(under.length * 0.06), Math.floor(under.length * 0.14) + 1);
      const poor = Math.abs(ratioOf(l, lum(bg[0]!, bg[1]!, bg[2]!)) / ratio - 1) > 0.1 ? [0, 1, 2].map((k) => mid(there.map((q) => b.data[q.p + k]!))) : bg;
      const v = rows.flatMap((r, i) => (line[i] ? [] : r.map((q) => q.v))).sort((p, q) => p - q);
      return { ratio, fg: hex(fg), bg: hex(poor), dark: v[Math.floor(v.length * 0.05)]!, light: v[Math.floor(v.length * 0.95)]! };
    };
    /** Khung của một dòng theo chính hướng của nó: gốc ở đầu đường chân, `u` dọc theo dòng, `v` vuông góc. */
    interface Frame { box: Box; x: number; y: number; ux: number; uy: number; vx: number; vy: number; len: number; px: number; turned: boolean; upright: boolean }
    /** Đi qua từng điểm ảnh nằm trong thân chữ của dòng; `along`: cách đầu dòng bao xa. */
    const walk = (f: Frame, img: ImageData, each: (p: number, along: number) => void): void => {
      const det = f.ux * f.vy - f.uy * f.vx || 1;
      for (let y = Math.max(0, Math.floor(f.box.y0)); y < Math.min(img.height, Math.ceil(f.box.y1)); y++) {
        for (let x = Math.max(0, Math.floor(f.box.x0)); x < Math.min(img.width, Math.ceil(f.box.x1)); x++) {
          const [dx, dy] = [x + 0.5 - f.x, y + 0.5 - f.y];
          const [along, up] = [(dx * f.vy - dy * f.vx) / det, (f.ux * dy - f.uy * dx) / det];
          if (along >= 0 && along < f.len && up >= 0.02 * f.px && up <= 0.68 * f.px) each((y * img.width + x) * 4, along);
        }
      }
    };
    const differ = (a: ImageData, b: ImageData, p: number): number => Math.max(Math.abs(a.data[p]! - b.data[p]!), Math.abs(a.data[p + 1]! - b.data[p + 1]!), Math.abs(a.data[p + 2]! - b.data[p + 2]!));
    /** Tách theo khe trống dọc dòng. `at`: chỗ đứng của từng phần tử dọc dòng. */
    const groups = (at: number[], len: number): Int32Array => {
      const cell = new Int32Array(Math.ceil(len) + 2).fill(-1);
      for (const s of at) cell[Math.floor(s)] = 0;
      let n = -1;
      for (let i = 0; i < cell.length; i++) if (cell[i] !== -1) cell[i] = i && cell[i - 1] !== -1 ? n : ++n;
      return cell;
    };
    /** Dòng nằm nghiêng: hộp bao của nó trùm cả thứ khác, nên nền chỉ lấy ngay dưới nét chữ (bản vẽ không chữ có đủ). */
    const slanted = (a: ImageData, b: ImageData, f: Frame, keen: number): Got | undefined => {
      const ink: Array<[number, number]> = [];
      const at: number[] = [];
      walk(f, a, (p, along) => {
        const d = differ(a, b, p);
        if (d <= 6) return;
        ink.push([d, p]);
        at.push(along);
      });
      if (!ink.length) return undefined;
      const main = coloursOf(a, b, ink, ink.reduce((m, [d]) => Math.max(m, d), 0));
      const cell = groups(at, f.len);
      const parts: Array<Array<[number, number]>> = [];
      ink.forEach((q, i) => (parts[cell[Math.floor(at[i]!)]!] ??= []).push(q));
      const under = (one: { fg: number[] }, part: Array<[number, number]>): Got => {
        const l = lum(one.fg[0]!, one.fg[1]!, one.fg[2]!);
        const all = part.map(([, p]) => ({ p, v: lum(b.data[p]!, b.data[p + 1]!, b.data[p + 2]!) })).map((q) => ({ ...q, r: ratioOf(l, q.v) })).sort((p, q) => p.r - q.r);
        const there = all.slice(Math.floor(all.length * 0.06), Math.floor(all.length * 0.14) + 1);
        const v = all.map((q) => q.v).sort((p, q) => p - q);
        return { ratio: all[Math.floor(all.length / 10)]!.r, fg: hex(one.fg), bg: hex([0, 1, 2].map((k) => mid(there.map((q) => b.data[q.p + k]!)))), dark: v[Math.floor(v.length * 0.05)]!, light: v[Math.floor(v.length * 0.95)]! };
      };
      const whole = under(main, ink);
      let worst = whole;
      for (const part of parts) {
        if (part.length < Math.max(12, f.px * 0.5)) continue;
        const own = coloursOf(a, b, part, part.reduce((m, [d]) => Math.max(m, d), 0));
        if (sameInk(main, own, keen) && !vanishes(own)) continue;
        const one = under(own, part);
        if (one.ratio < worst.ratio) worst = spread(whole, one, sameInk(main, own, keen));
      }
      return worst;
    };
    /** Chữ cái có nét trong tệp mà trên trang không thấy: bị hình khác che, hay trùng hẳn màu nền. */
    const lostOf = (f: Frame): { lost: number; of: number } => {
      if (!alone) return { lost: 0, of: 0 };
      const at: number[] = [];
      const gone: boolean[] = [];
      let most = 0;
      walk(f, alone, (p) => (most = Math.max(most, alone.data[p + 3]!)));
      const least = Math.max(24, most * 0.5);
      const row = alone.width * 4;
      walk(f, alone, (p, along) => {
        // Chỉ hỏi ở đường bao của nét: chữ trắng viền đỏ trên nền trắng thì ruột chữ trùng màu nền mà viền vẫn cho thấy cả chữ.
        if (alone.data[p + 3]! < least || [p - 4, p + 4, p - row, p + row].every((q) => (alone.data[q + 3] ?? 0) >= least)) return;
        at.push(along);
        gone.push(differ(full, bare, p) <= 6);
      });
      const cell = groups(at, f.len);
      const parts: Array<{ n: number; gone: number }> = [];
      at.forEach((s, i) => {
        const one = (parts[cell[Math.floor(s)]!] ??= { n: 0, gone: 0 });
        one.n++;
        if (gone[i]) one.gone++;
      });
      // Dấu chấm, dấu phẩy nhỏ hơn thế này nhiều.
      const real = parts.filter((q) => q.n >= Math.max(6, f.px * 0.5));
      // Chữ nghiêng, chữ viết tay dính liền nhau thành một cụm: che mất một phần ba cụm dài cũng là mất chữ. Đường bao của một chữ cái dài chừng ba, bốn lần cỡ chữ.
      return { lost: real.filter((q) => q.gone >= q.n * (q.n > f.px * 8 ? 0.3 : 0.5)).length, of: real.length };
    };
    const from = large && large.size * (large.relative ? size.width : 1);
    const [big, bigBold] = from === undefined ? [17.95, 13.95] : [from, (from * 7) / 9];
    const needOf = (pt: number, bold: boolean): number => (pt >= big || (bold && pt >= bigBold) ? 3 : 4.5);
    const lines: Array<{ key: string; text: string; pt: number; bold: boolean; need: number; ratio: number; fg: string; bg: string; font: string; box: { x: number; y: number; w: number; h: number }; dark: number; light: number; lost: number; of: number; tilted: boolean }> = [];
    let ghosts = 0;
    const passes = (ratio: number, need: number): boolean => ratio >= need - 0.05;
    const text = await pg.getTextContent();
    let letters = 0;
    let garbled = 0;
    let measured = 0;
    const low = new Map<string, Ink & { boxes: Box[]; item: any; torn: boolean }>();
    /** Dòng đang đọc dở: bộ vẽ cắt một dòng thành nhiều khúc khi phông thiếu chữ, mà người đọc cần thấy cả dòng. */
    let line: { key: string; base: number; end: number; px: number; text: string } | undefined;
    /** Khung thân chữ: từ đường chân lên bảy phần mười cỡ chữ, bỏ mép để không dính ô bên cạnh. */
    const boxOf = (it: any, v: any): Frame => {
      const t = pdf.Util.transform(v.transform, it.transform) as M;
      const px = Math.hypot(t[2], t[3]);
      const len = it.width * v.scale * (v.userUnit || 1);
      const [ux, uy] = [t[0], t[1]].map((c) => c / (Math.hypot(t[0], t[1]) || 1)) as [number, number];
      const [vx, vy] = [t[2] / (px || 1), t[3] / (px || 1)];
      const xs = [0, len].flatMap((d) => [0.02, 0.68].map((k) => t[4] + ux * d + vx * px * k));
      const ys = [0, len].flatMap((d) => [0.02, 0.68].map((k) => t[5] + uy * d + vy * px * k));
      return { box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, x: t[4], y: t[5], ux, uy, vx, vy, len, px, turned: Math.min(Math.abs(ux), Math.abs(uy)) > 0.05, upright: Math.abs(uy) > Math.abs(ux) };
    };
    for (const it of text.items) {
      const s: string = it.str ?? "";
      const chars = (s.match(/[\p{L}\p{N}]/gu) ?? []).length;
      const bad = (s.match(/[\p{Co}\p{Cn}\p{Cc}]|�/gu) ?? []).length;
      letters += chars;
      const f = fontOf(it.fontName);
      // Chấm đầu dòng, ô đánh dấu của Word là ký tự dùng riêng trong phông ký hiệu: không phải chữ hỏng.
      if (!/symbol|dingbats|webdings|wingdings/i.test(f?.name ?? "")) garbled += bad;
      if (!chars && !bad) continue;
      const frame = boxOf(it, vp);
      const { box, px, turned, upright } = frame;
      const pt = px / scale;
      // Chữ chìm nghiêng cỡ lớn ("BẢN NHÁP") trong tài liệu: nhạt là cố ý. Ở tờ quảng cáo thì tiêu đề nghiêng là chữ như mọi chữ khác. Chữ nằm ngoài trang thì không ai thấy.
      if ((turned && pt > 36 && large === undefined) || pt < 1 || box.x1 <= 0 || box.y1 <= 0 || box.x0 >= full.width || box.y0 >= full.height) continue;
      const bold = !!f?.bold || !!f?.black || /bold|black|heavy/i.test(f?.name ?? "");
      const need = needOf(pt, bold);
      const tilted = large !== undefined && turned;
      let m = tilted ? slanted(full, bare, frame, 0.6) : measure(full, bare, box, 0.6, upright);
      const { lost, of } = m && large !== undefined ? lostOf(frame) : { lost: chars, of: chars };
      // Khối nằm đè lên chữ có mặt trong hộp dòng mà không phải nền của phần chữ còn thấy: hỏi nền ngay dưới nét, không thì lời khuyên thành "đặt tấm nền sau chữ".
      const torn = large !== undefined && !!m && lost > 0;
      if (m && torn && !passes(m.ratio, need)) m = slanted(full, bare, frame, 0.6) ?? m;
      // Lớp chữ ẩn của bản quét. Với tài liệu, một trang có chữ ẩn thì mẩu nào không thấy cũng bỏ qua; với quảng cáo thì phải đúng là mẩu ẩn đó.
      if (!m && (large === undefined ? hiddenMode : ghost.includes(plain(s)))) {
        ghosts++;
        continue;
      }
      measured++;
      const got = m ?? { ratio: 1, fg: "none", bg: "none", dark: 0, light: 0 };
      const key = `${got.fg} ${got.bg} ${pt.toFixed(1)} ${bold}`;
      if (large !== undefined) {
        const font = String(f?.name ?? "").replace(/^[A-Z]{6}\+/, "");
        const last = tilted || lines.at(-1)?.tilted ? undefined : lines.at(-1);
        const [w1, h1] = [box.x1 - box.x0, box.y1 - box.y0];
        // Một dòng thường tới thành nhiều mẩu vì chỉnh khoảng cách chữ: nối lại khi cùng phông, cùng cỡ, cùng đường chân.
        if (last && last.font === font && Math.abs(last.pt - pt) < 0.1 && Math.abs(last.box.y + last.box.h - box.y1) < 2 && box.x0 - last.box.x - last.box.w < px && box.x0 > last.box.x) {
          last.text += (box.x0 - last.box.x - last.box.w > px * 0.15 && !/\s$/.test(last.text) ? " " : "") + s;
          last.box.w = box.x1 - last.box.x;
          last.lost += lost;
          last.of += of;
          // Mẩu không thấy đâu là mấy chữ cái bị mất của dòng, không phải cả dòng bị mất.
          if (last.fg === "none" ? m : m && got.ratio < last.ratio) Object.assign(last, { key, ...got });
        } else lines.push({ key, text: s, pt, bold, need, ...got, font, box: { x: box.x0, y: box.y0, w: w1, h: h1 }, lost, of, tilted });
      }
      if (m && passes(m.ratio, need)) continue;
      const seen = low.get(key);
      const joined = seen && line?.key === key && Math.abs(line.base - box.y1) < 2 && box.x0 - line.end < px ? line : undefined;
      if (!seen) low.set(key, { text: s, n: 1, pt, bold, need, ratio: got.ratio, fg: got.fg, bg: got.bg, boxes: [box], item: it, torn });
      else if (joined) {
        const last = seen.boxes.at(-1)!;
        last.x1 = Math.max(last.x1, box.x1);
        if (seen.text === joined.text) seen.text += (box.x0 - joined.end > px * 0.15 && !/\s$/.test(joined.text) ? " " : "") + s;
        if (s.length > String(seen.item.str).length) seen.item = it;
      } else {
        seen.n++;
        seen.boxes.push(box);
        if (seen.text.length < 24 && s.length > seen.text.length) Object.assign(seen, { text: s, item: it });
      }
      line = { key, base: box.y1, end: box.x1, px, text: joined && seen ? seen.text : s };
    }
    // Chữ nhỏ nét mảnh: không điểm ảnh nào nằm trọn trong nét thì màu đọc được nhạt hơn màu thật. Vẽ lại riêng chỗ đó cho to rồi mới kết luận.
    const PART = 1592;
    for (const [key, x] of low) {
      if (x.fg === "none") continue;
      const zoom = Math.max(scale * 2, Math.min(24, 72 / x.pt));
      const frame = boxOf(x.item, pg.getViewport({ scale: zoom }));
      const { box: near, upright } = frame;
      // Dòng dài thì vẽ từng khúc và lấy khúc kém nhất. Bản 0.8.0 chỉ vẽ 1600 điểm đầu: chữ trắng chạy từ nền đen sang nền xám nhạt được đo lại đúng phần nền đen, và phát hiện bị xoá (30/12/2026).
      let m: ReturnType<typeof measure>;
      for (let y = near.y0; y < near.y1; y += PART) {
        for (let left = near.x0; left < near.x1; left += PART) {
          const [bw, bh] = [Math.min(PART, near.x1 - left) + 8, Math.min(PART, near.y1 - y) + 8];
          const v = pg.getViewport({ scale: zoom, offsetX: 4 - left, offsetY: 4 - y });
          const crop = { transform: v.transform, width: bw, height: bh, scale: zoom, rotation: v.rotation, viewBox: v.viewBox, userUnit: v.userUnit, offsetX: v.offsetX, offsetY: v.offsetY, rawDims: v.rawDims, clone: () => crop };
          const [a, b] = [await paint(crop, true), await paint(crop, false)];
          const part = { x0: 4, y0: 4, x1: bw - 4, y1: bh - 4 };
          const one = (large !== undefined && frame.turned) || x.torn ? slanted(a, b, { ...frame, box: part, x: frame.x + 4 - left, y: frame.y + 4 - y }, 0.9) : measure(a, b, part, 0.9, upright);
          if (one && (!m || one.ratio < m.ratio)) m = one;
        }
      }
      if (m && m.ratio > x.ratio) {
        Object.assign(x, m);
        for (const q of lines) if (q.key === key) Object.assign(q, m);
      }
      if (passes(x.ratio, x.need)) low.delete(key);
    }

    // ---- Ảnh trang cho tờ soát ----
    const g = full.canvas!.getContext("2d")!;
    const picture = large === undefined ? "" : full.canvas!.toDataURL("image/png");
    // Viền trắng dưới viền hồng: khung thấy được trên mọi nền.
    for (const [w0, c] of [[9, "#ffffff"], [4, "#d4006a"]] as const) {
      g.lineWidth = w0;
      g.strokeStyle = c;
      for (const x of low.values()) for (const b of x.boxes) g.strokeRect(b.x0 - 8, b.y0 - 8, b.x1 - b.x0 + 16, b.y1 - b.y0 + 18);
    }
    const small = document.createElement("canvas");
    small.width = size.width > size.height ? 1200 : 900;
    small.height = Math.round((small.width * size.height) / size.width);
    const sg = small.getContext("2d")!;
    sg.imageSmoothingQuality = "high";
    sg.drawImage(full.canvas!, 0, 0, small.width, small.height);
    pg.cleanup();
    return {
      n, w: size.width, h: size.height, text: text.items.map((i: any) => (i.str ?? "") + (i.hasEOL ? "\n" : "")).join("").slice(0, 60_000), letters, garbled, pictures: Math.min(1, pictures / ((size.width * size.height) / ((size.userUnit || 1) ** 2 || 1))), paths, untagged, figures, fonts, measured,
      low: [...low.values()].map(({ text, n, pt, bold, need, ratio, fg, bg }) => ({ text, n, pt, bold, need, ratio, fg, bg })).sort((a, b) => a.ratio - b.ratio), shot: small.toDataURL("image/png"),
      ...(large === undefined ? {} : { art: { lines: lines.map(({ text, pt, bold, need, ratio, fg, bg, font, box, dark, light, lost, of, tilted }) => ({ text, pt, bold, need, ratio, fg, bg, font, box, dark, light, lost, of, tilted })), picture, photos, ghosts } }),
    };
  }, { n, large });
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Tờ soát: vài trang cạnh nhau trên một ảnh, để người và agent nhìn cả tệp trong một hai lần mở. */
export async function sheetsOf(browser: Browser, title: string, pages: Array<{ n: number; label: string; shot: string }>, wide: boolean, save: (n: number) => string): Promise<string[]> {
  const per = 6;
  // Ít trang thì mỗi trang to hơn, để đọc được chữ ngay trên tờ soát.
  const across = Math.min(pages.length, wide ? 2 : 3);
  const each = wide ? (across === 1 ? 1200 : 760) : ([900, 760, 520][across - 1] ?? 520);
  const out: string[] = [];
  const ctx = await browser.newContext({ viewport: { width: across * each + (across - 1) * 18 + 40, height: 400 }, deviceScaleFactor: 1 });
  try {
    const page = await ctx.newPage();
    for (let i = 0; i < pages.length; i += per) {
      await page.setContent(
        `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:20px;background:#d9dde2;font:14px/1.4 system-ui,sans-serif;color:#1c2126}h1{font-size:16px;margin:0 0 14px}main{display:grid;grid-template-columns:repeat(${across},1fr);gap:18px}figure{margin:0}img{width:100%;display:block;background:#fff;box-shadow:0 1px 4px #0004}figcaption{padding-top:6px}</style><h1></h1><main></main>`,
      );
      await page.evaluate(async (a: { title: string; pages: Array<{ label: string; shot: string }> }) => {
        document.querySelector("h1")!.textContent = a.title;
        await Promise.all(a.pages.map(async (p) => {
          const f = document.createElement("figure");
          const img = new Image();
          img.src = p.shot;
          const c = document.createElement("figcaption");
          c.textContent = p.label;
          f.append(img, c);
          document.querySelector("main")!.append(f);
          await img.decode();
        }));
      }, { title: pages.length > per ? `${title} · sheet ${i / per + 1} of ${Math.ceil(pages.length / per)}` : title, pages: pages.slice(i, i + per) });
      const path = save(i / per + 1);
      await page.screenshot({ path, fullPage: true });
      out.push(path);
    }
  } finally {
    await ctx.close();
  }
  return out;
}
