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
export async function drawPdf(browser: Browser, pdfjs: string, pdf: Buffer, opts: { pages: number }): Promise<DrawnDoc> {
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
    for (let n = 1; n <= Math.min(facts.total, opts.pages); n++) pages.push(await inTime(measurePage(page, n), `page ${n}`).catch(own(`page ${n}`)));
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

const measurePage = (page: Page, n: number): Promise<DrawnPage> =>
  page.evaluate(async (n: number) => {
    const w = window as any;
    const pdf = w.dkPdf;
    const OPS = pdf.OPS as Record<string, number>;
    const pg = await w.dkDoc.getPage(n);
    const size = pg.getViewport({ scale: 1 });
    // Ba điểm ảnh một pt: nét chữ thường của cỡ 8 pt rộng hơn hai điểm, nên có điểm nằm trọn trong nét.
    const scale = Math.min(3, 2600 / Math.max(size.width, size.height));
    const TEXT = new Set([OPS["showText"], OPS["showSpacedText"], OPS["nextLineShowText"], OPS["nextLineSetSpacingShowText"]]);
    const paint = async (viewport: any, text: boolean): Promise<ImageData & { canvas?: HTMLCanvasElement }> => {
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(viewport.width));
      cv.height = Math.max(1, Math.round(viewport.height));
      const g = cv.getContext("2d", { willReadFrequently: true })!;
      await pg.render({ canvasContext: g, canvas: cv, viewport, ...(text ? {} : { operationsFilter: (i: number, list: any) => !TEXT.has(list.fnArray[i]) }) }).promise;
      return Object.assign(g.getImageData(0, 0, cv.width, cv.height), { canvas: cv });
    };
    const vp = pg.getViewport({ scale });
    const full = await paint(vp, true);
    const bare = await paint(vp, false);

    // ---- Lệnh vẽ: thẻ, ảnh, phông ----
    const ops = await pg.getOperatorList();
    const fontIds = new Set<string>();
    const tags: boolean[] = [];
    let untagged = 0;
    let pictures = 0;
    let paths = false;
    let hiddenMode = false;
    type M = [number, number, number, number, number, number];
    const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    let ctm: M = [1, 0, 0, 1, 0, 0];
    const stack: M[] = [];
    ops.fnArray.forEach((fn: number, i: number) => {
      const args = ops.argsArray[i];
      if (fn === OPS["save"]) stack.push(ctm);
      else if (fn === OPS["restore"] || fn === OPS["paintFormXObjectEnd"]) ctm = stack.pop() ?? ctm;
      else if (fn === OPS["transform"]) ctm = mul(ctm, Array.from(args) as M);
      else if (fn === OPS["paintFormXObjectBegin"]) {
        stack.push(ctm);
        if (args?.[0]) ctm = mul(ctm, Array.from(args[0]) as M);
      } else if (fn === OPS["paintImageXObject"] || fn === OPS["paintInlineImageXObject"] || fn === OPS["paintImageMaskXObject"]) pictures += Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]);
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
    /** Màu chữ là màu của các điểm khác nền nhiều nhất; nền là các điểm ngay dưới thân chữ, lấy phần kém nhất nên chữ trên ảnh chụp không lọt. */
    const measure = (a: ImageData, b: ImageData, box: Box): { ratio: number; fg: string; bg: string } | undefined => {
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
      const core = ink.filter(([d]) => d >= most * 0.92).map(([, p]) => p);
      const at = (img: ImageData, k: number): number => mid(core.map((p) => img.data[p + k]!));
      const fg = [at(a, 0), at(a, 1), at(a, 2)];
      const bg = [at(b, 0), at(b, 1), at(b, 2)];
      const l = lum(fg[0]!, fg[1]!, fg[2]!);
      const high = y1 - y0;
      const down = Math.max(1, Math.floor(high / 24));
      const across = Math.max(1, Math.floor(((x1 - x0) * high) / down / 1200));
      const rows: number[][] = [];
      for (let y = y0; y < y1; y += down) {
        const row: number[] = [];
        for (let x = x0; x < x1; x += across) {
          const p = (y * a.width + x) * 4;
          row.push(lum(b.data[p]!, b.data[p + 1]!, b.data[p + 2]!));
        }
        rows.push(row);
      }
      // Vạch mảnh chạy ngang thân chữ (giá cũ gạch bỏ) là nét vẽ nên có mặt trong bản không chữ, mà nó không phải nền: chữ đen gạch vạch đen từng ra 1:1.
      const each = rows.map((r) => mid([...r]));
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
      const under = rows.flatMap((r, i) => (line[i] ? [] : r.map((v) => ratioOf(l, v)))).sort((p, q) => p - q);
      return { ratio: under[Math.floor(under.length / 10)]!, fg: hex(fg), bg: hex(bg) };
    };
    const needOf = (pt: number, bold: boolean): number => (pt >= 17.95 || (bold && pt >= 13.95) ? 3 : 4.5);
    const passes = (ratio: number, need: number): boolean => ratio >= need - 0.05;
    const text = await pg.getTextContent();
    let letters = 0;
    let garbled = 0;
    let measured = 0;
    const low = new Map<string, Ink & { boxes: Box[]; item: any }>();
    /** Dòng đang đọc dở: bộ vẽ cắt một dòng thành nhiều khúc khi phông thiếu chữ, mà người đọc cần thấy cả dòng. */
    let line: { key: string; base: number; end: number; px: number; text: string } | undefined;
    /** Khung thân chữ: từ đường chân lên bảy phần mười cỡ chữ, bỏ mép để không dính ô bên cạnh. */
    const boxOf = (it: any, v: any): { box: Box; px: number; turned: boolean } => {
      const t = pdf.Util.transform(v.transform, it.transform) as M;
      const px = Math.hypot(t[2], t[3]);
      const len = it.width * v.scale;
      const [ux, uy] = [t[0], t[1]].map((c) => c / (Math.hypot(t[0], t[1]) || 1)) as [number, number];
      const [vx, vy] = [t[2] / (px || 1), t[3] / (px || 1)];
      const xs = [0, len].flatMap((d) => [0.02, 0.68].map((k) => t[4] + ux * d + vx * px * k));
      const ys = [0, len].flatMap((d) => [0.02, 0.68].map((k) => t[5] + uy * d + vy * px * k));
      return { box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, px, turned: Math.min(Math.abs(ux), Math.abs(uy)) > 0.05 };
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
      const { box, px, turned } = boxOf(it, vp);
      const pt = px / scale;
      // Chữ chìm nghiêng cỡ lớn ("BẢN NHÁP"): nhạt là cố ý. Chữ nằm ngoài trang thì không ai thấy.
      if ((turned && pt > 36) || pt < 1 || box.x1 <= 0 || box.y1 <= 0 || box.x0 >= full.width || box.y0 >= full.height) continue;
      const bold = !!f?.bold || !!f?.black || /bold|black|heavy/i.test(f?.name ?? "");
      const need = needOf(pt, bold);
      const m = measure(full, bare, box);
      if (!m && hiddenMode) continue; // lớp chữ ẩn của bản quét
      measured++;
      if (m && passes(m.ratio, need)) continue;
      const got = m ?? { ratio: 1, fg: "none", bg: "none" };
      const key = `${got.fg} ${got.bg} ${pt.toFixed(1)} ${bold}`;
      const seen = low.get(key);
      const joined = seen && line?.key === key && Math.abs(line.base - box.y1) < 2 && box.x0 - line.end < px ? line : undefined;
      if (!seen) low.set(key, { text: s, n: 1, pt, bold, need, ratio: got.ratio, fg: got.fg, bg: got.bg, boxes: [box], item: it });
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
    for (const [key, x] of low) {
      if (x.fg === "none") continue;
      const zoom = Math.max(scale * 2, Math.min(24, 72 / x.pt));
      const near = boxOf(x.item, pg.getViewport({ scale: zoom })).box;
      const [bw, bh] = [Math.min(1600, near.x1 - near.x0 + 8), Math.min(1600, near.y1 - near.y0 + 8)];
      const v = pg.getViewport({ scale: zoom, offsetX: 4 - near.x0, offsetY: 4 - near.y0 });
      const crop = { transform: v.transform, width: bw, height: bh, scale: zoom, rotation: v.rotation, viewBox: v.viewBox, userUnit: v.userUnit, offsetX: v.offsetX, offsetY: v.offsetY, rawDims: v.rawDims, clone: () => crop };
      const [a, b] = [await paint(crop, true), await paint(crop, false)];
      const m = measure(a, b, { x0: 4, y0: 4, x1: bw - 4, y1: bh - 4 });
      if (m && m.ratio > x.ratio) Object.assign(x, m);
      if (passes(x.ratio, x.need)) low.delete(key);
    }

    // ---- Ảnh trang cho tờ soát ----
    const g = full.canvas!.getContext("2d")!;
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
    };
  }, n);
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
