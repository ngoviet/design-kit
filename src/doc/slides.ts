import { pixelSize } from "./pictures.js";
import type { OfficeFile } from "./pkg.js";
import { gridFaults } from "./sums.js";
import { altProblem, type AltPlace, count, distinct, type DocFinding, type DocReport, FontCount, LangCount, placeholderIn, places, quote, titleProblem } from "./text.js";
import { numberLike } from "./word.js";
import type { XNode } from "./xml.js";

/** 1 inch = 914.400 EMU; 1 px ở 96 dpi = 9.525 EMU; 1 pt = 12.700 EMU. */
const PX = 9525;
const INCH = 914_400;
export const PT = 12_700;
/** Ngưỡng hình học: docs/tieu-chi-tai-lieu-va-hinh.md, mục 1. */
const OUT_PX = 8;
const OVERLAP = 0.12;
const STRETCH = 0.05;
const MARGIN = 0.5;
const MIN_PT = 18;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Shape {
  node: XNode;
  /** p:sp, p:pic, p:graphicFrame, p:cxnSp. */
  tag: string;
  props: XNode | undefined;
  name: string;
  ph: { type: string; idx: string | undefined } | undefined;
  /** Khung trên slide, đã qua các nhóm và phép xoay; undefined khi không nơi nào ghi. */
  box: Box | undefined;
  /** Hệ số phóng của các nhóm bọc ngoài, theo bề ngang và bề đứng. */
  scale: [number, number];
  /** Nhóm bọc ngoài cùng. */
  group: XNode | undefined;
  /** Khung chữ của nó và khung tương ứng ở bố cục, trang chủ. */
  bodies: XNode[];
}
export interface Slide {
  n: number;
  part: string;
  root: XNode;
  layout: XNode | undefined;
  master: XNode | undefined;
  theme: Map<string, string>;
  shapes: Shape[];
}

const num = (v: string | undefined): number => Number(v ?? NaN);
const phOf = (n: XNode): Shape["ph"] => {
  const nv = n.kids.find((k) => /^p:nv\w+Pr$/.test(k.name));
  const ph = nv?.at("p:nvPr", "p:ph");
  return ph ? { type: ph.attr("type") ?? "obj", idx: ph.attr("idx") } : undefined;
};
const isTitle = (t: string | undefined): boolean => t === "title" || t === "ctrTitle";
/** Loại ô ở trang chủ mà một ô trên slide dựa vào. */
const masterType = (t: string): string => (isTitle(t) ? "title" : /^(dt|ftr|sldNum)$/.test(t) ? t : "body");

function findPh(root: XNode | undefined, ph: NonNullable<Shape["ph"]>, onMaster: boolean): XNode | undefined {
  const all = (root?.at("p:cSld", "p:spTree")?.all("p:sp", "p:pic", "p:graphicFrame") ?? []).map((n) => ({ n, ph: phOf(n) })).filter((x) => x.ph);
  if (onMaster) return all.find((x) => masterType(x.ph!.type) === masterType(ph.type))?.n;
  return (all.find((x) => ph.idx !== undefined && x.ph!.idx === ph.idx) ?? all.find((x) => x.ph!.type === ph.type || (isTitle(ph.type) && isTitle(x.ph!.type))))?.n;
}

const xfrmOf = (n: XNode | undefined): XNode | undefined => n?.at("p:spPr", "a:xfrm") ?? n?.at("p:xfrm");
function boxOf(x: XNode | undefined): (Box & { rot: number }) | undefined {
  const [ox, oy, w, h] = [num(x?.at("a:off")?.attr("x")), num(x?.at("a:off")?.attr("y")), num(x?.at("a:ext")?.attr("cx")), num(x?.at("a:ext")?.attr("cy"))];
  return [ox, oy, w, h].some(Number.isNaN) ? undefined : { x: ox!, y: oy!, w: w!, h: h!, rot: (num(x?.attr("rot") ?? "0") / 60_000) % 360 };
}
/** Khung chữ nhật bao quanh một khung đã xoay. */
function turned(b: Box & { rot: number }): Box {
  if (!b.rot) return { x: b.x, y: b.y, w: b.w, h: b.h };
  const a = (b.rot * Math.PI) / 180;
  const w = Math.abs(b.w * Math.cos(a)) + Math.abs(b.h * Math.sin(a));
  const h = Math.abs(b.w * Math.sin(a)) + Math.abs(b.h * Math.cos(a));
  return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h };
}

export class Deck {
  readonly w: number;
  readonly h: number;
  readonly slides: Slide[] = [];
  /** Kiểu chữ mặc định của khung chữ thường. */
  readonly defaults: XNode | undefined;
  constructor(readonly f: OfficeFile) {
    const root = f.xml(f.main)!;
    this.w = num(root.at("p:sldSz")?.attr("cx")) || 12_192_000;
    this.h = num(root.at("p:sldSz")?.attr("cy")) || 6_858_000;
    this.defaults = root.at("p:defaultTextStyle");
    const ids = root.at("p:sldIdLst")?.each("p:sldId") ?? [];
    ids.forEach((id, i) => {
      const part = f.target(f.main, { id: id.attr("r:id") });
      const slide = f.xml(part);
      if (!part || !slide) return;
      const layoutPart = f.target(part, { type: "slideLayout" });
      const masterPart = layoutPart && f.target(layoutPart, { type: "slideMaster" });
      const layout = f.xml(layoutPart);
      const master = f.xml(masterPart);
      const fonts = f.xml(masterPart && f.target(masterPart, { type: "theme" }))?.all("a:fontScheme")[0];
      const theme = new Map<string, string>();
      for (const [ref, tag] of [["+mj-lt", "a:majorFont"], ["+mn-lt", "a:minorFont"]] as const) {
        const face = fonts?.at(tag, "a:latin")?.attr("typeface");
        if (face) theme.set(ref, face);
      }
      this.slides.push({ n: i + 1, part, root: slide, layout, master, theme, shapes: shapesOf(slide, layout, master) });
    });
  }

  /** Các nơi khai cỡ, phông, độ đậm cho một lượt chữ, gần nhất trước: lượt chữ, khung, ô ở bố cục, ô ở trang chủ, kiểu của trang chủ, mặc định cả bộ. */
  props(s: Slide, sh: Shape, p: XNode, r: XNode): XNode[] {
    const key = `a:lvl${(num(p.at("a:pPr")?.attr("lvl") ?? "0") || 0) + 1}pPr`;
    const def = (x: XNode | undefined): XNode | undefined => x?.at(key, "a:defRPr");
    const styles = s.master?.at("p:txStyles");
    const base = sh.ph ? styles?.at(isTitle(sh.ph.type) ? "p:titleStyle" : masterType(sh.ph.type) === "body" ? "p:bodyStyle" : "p:otherStyle") : this.defaults;
    return [r.at("a:rPr"), ...sh.bodies.map((b) => def(b.at("a:lstStyle"))), def(base), def(this.defaults)].filter((x): x is XNode => !!x);
  }
  /** Cỡ chữ người xem thấy, tính cả phần PowerPoint tự co cho vừa khung. */
  size(s: Slide, sh: Shape, p: XNode, r: XNode): number {
    const own = this.props(s, sh, p, r).map((x) => num(x.attr("sz"))).find((v) => v > 0) ?? 1800;
    const shrink = num(sh.bodies[0]?.at("a:bodyPr", "a:normAutofit")?.attr("fontScale")?.replace("%", "000"));
    return (own / 100) * (shrink > 0 ? shrink / 100_000 : 1);
  }
  font(s: Slide, sh: Shape, p: XNode, r: XNode): string | undefined {
    const face = this.props(s, sh, p, r).map((x) => x.at("a:latin")?.attr("typeface")).find(Boolean) ?? "+mn-lt";
    return face.startsWith("+") ? s.theme.get(face) : face;
  }
  bold(s: Slide, sh: Shape, p: XNode, r: XNode): boolean {
    return /^(1|true)$/.test(this.props(s, sh, p, r).map((x) => x.attr("b")).find((v) => v !== undefined) ?? "0");
  }
}

function shapesOf(slide: XNode, layout: XNode | undefined, master: XNode | undefined): Shape[] {
  const out: Shape[] = [];
  type Move = { x: (v: number) => number; y: (v: number) => number; kx: number; ky: number };
  const go = (tree: XNode, m: Move, group: XNode | undefined): void => {
    for (let n of tree.kids) {
      if (n.name === "mc:AlternateContent") n = n.at("mc:Choice")?.kids[0] ?? n;
      if (n.name === "p:grpSp") {
        const x = n.at("p:grpSpPr", "a:xfrm");
        const b = boxOf(x);
        const [cx, cy, cw, ch] = [num(x?.at("a:chOff")?.attr("x")), num(x?.at("a:chOff")?.attr("y")), num(x?.at("a:chExt")?.attr("cx")), num(x?.at("a:chExt")?.attr("cy"))] as [number, number, number, number];
        const kx = b && cw ? b.w / cw : 1;
        const ky = b && ch ? b.h / ch : 1;
        go(n, b && !Number.isNaN(cx) ? { x: (v) => m.x(b.x + (v - cx) * kx), y: (v) => m.y(b.y + (v - cy) * ky), kx: m.kx * kx, ky: m.ky * ky } : m, group ?? n);
        continue;
      }
      if (!/^p:(sp|pic|graphicFrame|cxnSp)$/.test(n.name)) continue;
      const ph = phOf(n);
      const up = ph ? [findPh(layout, ph, false), findPh(master, ph, true)] : [];
      const raw = [n, ...up].map((k) => boxOf(xfrmOf(k))).find(Boolean);
      const props = n.kids.find((k) => /^p:nv\w+Pr$/.test(k.name))?.at("p:cNvPr");
      const box = raw && turned({ x: m.x(raw.x), y: m.y(raw.y), w: raw.w * m.kx, h: raw.h * m.ky, rot: raw.rot });
      out.push({ node: n, tag: n.name, props, name: props?.attr("name") || n.name.slice(2), ph, box, scale: [m.kx, m.ky], group, bodies: [n, ...up].map((k) => k?.at("p:txBody")).filter((b): b is XNode => !!b) });
    }
  };
  const tree = slide.at("p:cSld", "p:spTree");
  if (tree) go(tree, { x: (v) => v, y: (v) => v, kx: 1, ky: 1 }, undefined);
  return out;
}

export const runsIn = (p: XNode): XNode[] => p.kids.filter((k) => k.name === "a:r" || k.name === "a:fld");
export const textIn = (p: XNode): string => p.kids.map((k) => (k.name === "a:br" ? "\n" : (k.at("a:t")?.text ?? ""))).join("");
const bodyText = (b: XNode | undefined): string => (b?.each("a:p") ?? []).map(textIn).join("\n").trim();
export const shapeText = (sh: Shape): string => (sh.tag === "p:sp" ? bodyText(sh.node.at("p:txBody")) : "");
/** Số trang, ngày, chân trang: nhỏ và sát mép là lệ thường. */
export const isFurniture = (sh: Shape): boolean => /^(sldNum|dt|ftr|hdr)$/.test(sh.ph?.type ?? "");

/** Đoạn chữ của một khung: chữ trong ô, hoặc chữ trong từng ô bảng. */
export const parasOf = (sh: Shape): XNode[] => (sh.tag === "p:sp" ? (sh.node.at("p:txBody")?.each("a:p") ?? []) : sh.node.all("a:tc").flatMap((c) => c.at("a:txBody")?.each("a:p") ?? []));

export function titleShape(s: Slide): Shape | undefined {
  return s.shapes.find((x) => isTitle(x.ph?.type) && shapeText(x));
}
/**
 * Khung chữ đang đóng vai tiêu đề mà không phải ô tiêu đề: một đoạn, chữ to nhất slide, nằm ở một phần ba trên. Khi nó là khung chữ duy nhất
 * (bên dưới là bảng, ảnh, biểu đồ) thì không có chữ nào để so, nên phải to cỡ tiêu đề thật.
 */
/** Con số khoe to giữa slide ("24.800.000 đ", "+35%", "1,2 tỷ đồng"): to nhất, nhưng không phải tên của slide. */
const FIGURE = /^[^\p{L}\d]*\d[\d\s.,]*\s*[%$€₫+x]?\s*(?:(?:nghìn|ngàn|triệu|tr|tỷ|tỉ|vnđ|vnd|đồng|đ|usd|k|m|b|cái|chiếc|bộ|khách|đơn|ngày|giờ|lần|điểm)(?!\p{L})[./\s]*)*$/iu;
/** Dấu ngoặc kép to, biểu tượng, "Q4", "T11": vật trang trí hay nhãn, đọc lên không biết slide nói gì. */
const ORNAMENT = (t: string): boolean => !/\p{L}{2}/u.test(t) || /^\p{L}{1,2}\s?\d{1,4}(\s*[/-]\s*\d{2,4})?$/u.test(t);
export function titleCandidate(d: Deck, s: Slide): Shape | undefined {
  const shown = s.shapes.filter((x) => x.tag === "p:sp" && x.box && !isFurniture(x) && shapeText(x));
  const texts = shown.filter((x) => !FIGURE.test(shapeText(x)) && !ORNAMENT(shapeText(x))).map((sh) => ({ sh, size: Math.max(0, ...parasOf(sh).flatMap((p) => runsIn(p).map((r) => d.size(s, sh, p, r)))) }));
  const top = Math.max(0, ...texts.map((t) => t.size));
  const best = texts.filter((t) => t.size === top);
  const one = best.length === 1 ? best[0]!.sh : undefined;
  const rest = s.shapes.some((x) => x.tag === "p:pic" || x.tag === "p:graphicFrame");
  if (!one || (shown.length < 2 && !(rest && top >= 24)) || one.ph || one.group) return undefined;
  const t = shapeText(one);
  return !t.includes("\n") && t.length <= 120 && one.box!.y + one.box!.h / 2 < d.h / 3 ? one : undefined;
}

/** Ô tiêu đề mà slide này thừa hưởng: ở bố cục, rồi ở trang chủ. */
export const titleAbove = (s: Slide): XNode[] => {
  const ph = { type: "title", idx: undefined };
  return [findPh(s.layout, ph, false), findPh(s.master, ph, true)].filter((x): x is XNode => !!x);
};
/**
 * Khung chữ mà lệnh sửa đổi được thành ô tiêu đề với dáng y như cũ: slide chưa có ô tiêu đề nào, khung không mang kiểu hình, không có định dạng riêng
 * theo cấp, chữ nằm ở cấp đầu. Khung khác thì phải có người xem.
 */
export function titleFix(d: Deck, s: Slide): Shape | undefined {
  const c = s.shapes.some((x) => isTitle(x.ph?.type)) ? undefined : titleCandidate(d, s);
  const body = c?.node.at("p:txBody");
  if (!c || !body?.at("a:bodyPr") || body.at("a:lstStyle")?.kids.length || c.node.at("p:style") || c.node.up("mc:AlternateContent")) return undefined;
  return body.each("a:p").every((p) => !num(p.at("a:pPr")?.attr("lvl") ?? "0")) ? c : undefined;
}

/** Ảnh bị kéo giãn: tỉ lệ khung so với tỉ lệ ảnh sau khi cắt. 1 là đúng tỉ lệ. */
export function stretch(f: OfficeFile, s: Slide, sh: Shape): number | undefined {
  const fill = sh.node.at("p:blipFill");
  if (!fill?.at("a:stretch")) return undefined;
  // Ảnh lấp khung có chừa lề hay tràn ra (fillRect có số): tỉ lệ khung không phải tỉ lệ ảnh hiện ra.
  if (fill.at("a:stretch", "a:fillRect")?.attrs.some((a) => Number.parseFloat(a.value))) return undefined;
  const part = f.target(s.part, { id: fill.at("a:blip")?.attr("r:embed") });
  const bytes = part ? f.bytes(part) : undefined;
  const px = bytes && pixelSize(bytes);
  const own = boxOf(xfrmOf(sh.node)) ?? (sh.box && { ...sh.box, rot: 0 });
  // Ảnh một, hai điểm kéo ra làm đường kẻ hay mảng màu: không có hình gì để méo.
  if (!px || Math.min(px.w, px.h) <= 4 || !own?.w || !own.h) return undefined;
  const cut = (k: string): number => (num(fill.at("a:srcRect")?.attr(k)?.replace("%", "000") ?? "0") || 0) / 100_000;
  const seen = (px.w * (1 - cut("l") - cut("r"))) / (px.h * (1 - cut("t") - cut("b")));
  const shown = (own.w * sh.scale[0]) / (own.h * sh.scale[1]);
  // Ảnh chụp dọc lưu nằm ngang kèm cờ xoay: khớp tỉ lệ đảo là đúng tỉ lệ.
  if (Math.abs(shown * seen - 1) < 0.02) return 1;
  return shown / seen;
}

/**
 * Các ảnh bị kéo giãn trên một slide. `free`: ảnh đứng riêng, không có gì đặt đè lên, nên thu nó về đúng tỉ lệ trong khung cũ không làm lệch thứ khác
 * (chú thích nằm trên ảnh sẽ rơi ra ngoài ảnh).
 */
export function bentPictures(d: Deck, s: Slide): Array<{ sh: Shape; k: number; free: boolean }> {
  return s.shapes.flatMap((sh, i) => {
    const k = sh.tag === "p:pic" ? stretch(d.f, s, sh) : undefined;
    if (k === undefined || Math.abs(k - 1) <= STRETCH || Math.abs(1 / k - 1) <= STRETCH) return [];
    const over = (x: Shape): boolean => !!x.box && !!sh.box && shared(x.box, sh.box) > 0.02 * Math.min(x.box.w * x.box.h, sh.box.w * sh.box.h);
    return [{ sh, k, free: !sh.group && !sh.node.up("mc:AlternateContent") && !s.shapes.slice(i + 1).some(over) }];
  });
}

/** Mọi hình cần chữ thay thế. Nhóm đã có chữ thay thế thì nói thay cho hình ở trong nó. */
export function slideAlts(d: Deck): AltPlace[] {
  return distinct(d.slides.flatMap((s) => s.shapes.flatMap((sh): AltPlace[] => {
    const kind = objectKind(sh);
    if (!kind || !sh.props) return [];
    const spoken = groupsOf(sh.node).some((g) => {
      const p = g.at("p:nvGrpSpPr", "p:cNvPr");
      return !!p && !altProblem(p.attr("descr"));
    });
    const silent = sh.props.all("adec:decorative").some((x) => /^(1|true)$/i.test(x.attr("val") ?? ""));
    return [{ where: `slide ${s.n} · ${sh.name}`, part: s.part, props: sh.props, attr: "descr", kind, alt: sh.props.attr("descr"), decorative: spoken || silent }];
  })));
}

export function checkSlides(f: OfficeFile): DocReport {
  const d = new Deck(f);
  const out: DocFinding[] = [];
  const add = (gate: DocFinding["gate"], check: string, where: string, detail: string, fix: DocFinding["fix"] = "agent"): void => void out.push({ gate, check, where, detail, fix });
  const fonts = new FontCount();
  const langs = new LangCount();
  const pictures = slideAlts(d);
  const tables = slideTables(d);
  let smallest = Infinity;

  for (const s of d.slides) {
    const here = `slide ${s.n}`;
    // ---- Tiêu đề slide ----
    if (!titleShape(s)) {
      const c = titleCandidate(d, s);
      const empty = s.shapes.some((x) => isTitle(x.ph?.type));
      add("hard", "slide-title", here, c ? `${quote(shapeText(c))} looks like the title but sits in a plain text box (${c.name}): the outline, the slide list and screen readers show no title` : `${empty ? "the title placeholder is empty" : "no title placeholder"}: the outline, the slide list and screen readers show no title`, titleFix(d, s) ? "fix-doc" : "agent");
    }
    // ---- Chữ ----
    const small: Array<{ size: number; text: string }> = [];
    for (const sh of s.shapes) {
      for (const p of parasOf(sh)) {
        for (const r of runsIn(p)) {
          const t = r.at("a:t")?.text ?? "";
          if (!t.trim()) continue;
          fonts.add(d.font(s, sh, p, r), t, here);
          langs.add(t, r.at("a:rPr")?.attr("lang"));
          if (isFurniture(sh)) continue;
          const size = d.size(s, sh, p, r);
          smallest = Math.min(smallest, size);
          if (size < MIN_PT - 0.05) small.push({ size, text: t });
        }
        const left = placeholderIn(textIn(p));
        if (left) add("hard", "placeholder", `${here} · ${sh.name}`, `placeholder text ${quote(left)} is still there`);
      }
    }
    if (small.length) {
      const min = small.reduce((a, b) => (b.size < a.size ? b : a));
      add("soft", "text-size", here, `${count(small.length, "text run")} under ${MIN_PT} pt, smallest ${+min.size.toFixed(1)} pt at ${quote(min.text, 32)} (inherited sizes and shrink-to-fit counted)`);
    }
    // ---- Hình, bảng ----
    for (const o of pictures) {
      const bad = o.part !== s.part || o.decorative ? undefined : altProblem(o.alt);
      if (bad) add("hard", "alt", o.where, `${o.kind}: ${bad}`);
    }
    for (const { t, where } of tables.filter((x) => x.s === s)) {
      const rows = t.each("a:tr");
      for (const x of gridFaults(rows.map((r) => r.each("a:tc").map((c) => bodyText(c.at("a:txBody")))))) add("hard", "sums", where, x);
      if (rows.length < 2 || (rows[0]?.each("a:tc").length ?? 0) < 2) continue;
      if (!headerOn(t)) add("hard", "table-header", where, `the table (${quote(rowText(t))}) has no header row switched on, so screen readers cannot name the columns`, headerFix(t) ? "fix-doc" : "agent");
      const merged = rows.flatMap((r) => r.each("a:tc")).filter((c) => num(c.attr("gridSpan")) > 1 || num(c.attr("rowSpan")) > 1).length;
      if (merged) add("soft", "table-simple", where, `${count(merged, "merged cell")}: a data table reads best as a plain rectangle`);
    }
    for (const g of geometry(d, s)) add("soft", "geometry", here, g.detail, g.fix);
  }
  // Chữ nằm thẳng ở bố cục, trang chủ hiện trên mọi slide dùng nó; ô giữ chỗ ở đó thì không hiện.
  const above = new Map<XNode, number>();
  const off = (n: XNode | undefined): boolean => /^(0|false)$/.test(n?.attr("showMasterSp") ?? "1");
  for (const s of d.slides) for (const n of [off(s.root) ? undefined : s.layout, off(s.root) || off(s.layout) ? undefined : s.master]) if (n && !above.has(n)) above.set(n, s.n);
  for (const [n, slide] of above) for (const sp of n.at("p:cSld", "p:spTree")?.all("p:sp") ?? []) {
    const left = phOf(sp) ? undefined : placeholderIn(bodyText(sp.at("p:txBody")));
    if (left) add("hard", "placeholder", `slide ${slide} · ${n.name === "p:sldLayout" ? "layout" : "slide master"}`, `placeholder text ${quote(left)} is still there, on every slide that uses this ${n.name === "p:sldLayout" ? "layout" : "master"}`);
  }
  out.push(...fonts.findings(), ...langs.findings("deck"));
  const title = titleProblem(f.title);
  if (title) add("soft", "doc-title", "properties", title, deckTitle(d) ? "fix-doc" : "agent");
  return {
    size: `${count(d.slides.length, "slide")}, ${count(pictures.length, "picture")}, ${+(d.w / INCH).toFixed(2)} × ${+(d.h / INCH).toFixed(2)} in`,
    findings: out,
    fonts: fonts.list.map((x) => x.font),
    notes: [
      ...fonts.note,
      ...(smallest < Infinity ? [`smallest text ${+smallest.toFixed(1)} pt, slide numbers and footers aside`] : []),
    ],
  };
}

const groupsOf = (n: XNode): XNode[] => {
  const out: XNode[] = [];
  for (let g = n.up("p:grpSp"); g; g = g.up("p:grpSp")) out.push(g);
  return out;
};

/** Vật cần chữ thay thế; undefined với khung chữ, bảng, nét kẻ. */
function objectKind(sh: Shape): string | undefined {
  // Ảnh nằm trong nền của một khung không chữ: người xem thấy một tấm ảnh như mọi ảnh khác.
  if (sh.tag === "p:sp") return sh.node.at("p:spPr", "a:blipFill") && !shapeText(sh) ? "picture" : undefined;
  if (sh.tag === "p:pic") return sh.node.all("a:videoFile").length ? "video" : sh.node.all("a:audioFile").length ? "audio clip" : "picture";
  if (sh.tag !== "p:graphicFrame") return undefined;
  const uri = sh.node.all("a:graphicData")[0]?.attr("uri") ?? "";
  return /chart/i.test(uri) ? "chart" : /diagram/i.test(uri) ? "SmartArt" : /ole/i.test(uri) ? "embedded object" : undefined;
}

/** Mọi bảng trên các slide, kèm tên gọi dùng ở bảng phát hiện và tệp trả lời. */
export const slideTables = (d: Deck): Array<{ s: Slide; t: XNode; where: string }> =>
  distinct(d.slides.flatMap((s) => s.shapes.flatMap((sh) => {
    const t = sh.tag === "p:graphicFrame" ? sh.node.all("a:tbl")[0] : undefined;
    return t ? [{ s, t, where: `slide ${s.n} · ${sh.name}` }] : [];
  })));
/** Chữ của hàng đầu, để người đọc nhận ra bảng nào. */
export const rowText = (t: XNode): string => (t.at("a:tr")?.each("a:tc") ?? []).map((c) => bodyText(c.at("a:txBody"))).join(" | ");
/** Bảng đã bật hàng tiêu đề. */
export const headerOn = (t: XNode): boolean => /^(1|true)$/.test(t.at("a:tblPr")?.attr("firstRow") ?? "0");
/** Có khai kiểu tô hay không, kể cả khai "không tô". */
export const ownFill = (n: XNode | undefined): boolean => !!n?.kids.some((k) => /^a:(no|solid|grad|blip|patt|grp)Fill$/.test(k.name));
/** Kiểu bảng mà slide dùng; undefined với hai kiểu "không kiểu" của PowerPoint, vốn không vẽ gì riêng cho hàng đầu. */
export function tableStyle(t: XNode): string | undefined {
  const id = t.at("a:tblPr", "a:tableStyleId")?.text.trim();
  return id && !/^\{(2D5ABB26-0587-4C30-8999-92F81FD0307C|5940675A-B579-460E-94D1-54222C63F5DA)\}$/i.test(id) ? id : undefined;
}
/**
 * Bật hàng tiêu đề mà hình không đổi. Bảng có kiểu thì không: kiểu đó tô lại hàng đầu, và sọc màu bên dưới dời đi một hàng (đã thấy trong PowerPoint thật).
 * Khi ấy để người xem quyết.
 */
export const headerFix = (t: XNode): boolean => slideHeader(t) && !tableStyle(t);

/** Hàng đầu nhìn như hàng tiêu đề: ô nào cũng có chữ, không ô nào là số, và đậm hay có nền riêng. */
function slideHeader(t: XNode): boolean {
  const rows = t.each("a:tr").map((r) => r.each("a:tc"));
  const head = rows[0] ?? [];
  const texts = head.map((c) => bodyText(c.at("a:txBody")));
  const filled = (c: XNode): boolean => !!c.at("a:tcPr", "a:solidFill");
  const bold = (c: XNode): boolean => {
    const rs = c.all("a:r");
    return rs.length > 0 && rs.every((r) => r.at("a:rPr")?.attr("b") === "1");
  };
  return head.length > 1 && texts.every((x) => x && !numberLike(x)) && (head.every(bold) || (head.every(filled) && !(rows[1] ?? []).every(filled)));
}

/** Tên bộ slide để ghi vào siêu dữ liệu: tiêu đề của slide đầu. */
export function deckTitle(d: Deck): string | undefined {
  const first = d.slides[0];
  const sh = first && (titleShape(first) ?? titleCandidate(d, first));
  const t = sh && shapeText(sh).replace(/\s+/g, " ").trim();
  return t ? t.slice(0, 200) : undefined;
}

type Item = { sh: Shape; kind: "text" | "picture" | "table" | "chart"; box: Box; filled: boolean };
const right = (b: Box): number => b.x + b.w;
const bottom = (b: Box): number => b.y + b.h;
const shared = (a: Box, b: Box): number => Math.max(0, Math.min(right(a), right(b)) - Math.max(a.x, b.x)) * Math.max(0, Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y));

/**
 * Chỗ chữ thật sự chiếm trong khung, ước theo số chữ và cỡ chữ. Khung của ô giữ chỗ thường cao hơn chữ nhiều, nên hai khung chờm nhau chưa phải hai
 * dòng chữ đè nhau. Ước thiên về nhỏ (nửa em mỗi chữ): thà bỏ sót một chỗ chạm mép còn hơn báo oan.
 */
function inkBox(d: Deck, s: Slide, sh: Shape, box: Box): Box {
  const body = sh.node.at("p:txBody", "a:bodyPr");
  const pad = (k: string, d0: number): number => (Number.isNaN(num(body?.attr(k))) ? d0 : num(body?.attr(k)));
  const [l, r, t, b] = [pad("lIns", 91_440), pad("rIns", 91_440), pad("tIns", 45_720), pad("bIns", 45_720)] as [number, number, number, number];
  const room = Math.max(1, box.w - l - r);
  const wrap = body?.attr("wrap") !== "none";
  let h = 0;
  let w = 0;
  for (const p of parasOf(sh)) {
    const rs = runsIn(p);
    const size = Math.max(0, ...rs.map((x) => d.size(s, sh, p, x))) || 18;
    for (const line of textIn(p).split("\n")) {
      const len = [...line].length * size * 0.45 * PT;
      const rows = wrap ? Math.max(1, Math.ceil(len / room)) : 1;
      h += rows * size * 1.15 * PT;
      w = Math.max(w, wrap ? Math.min(room, len) : len);
    }
  }
  const anchor = [sh.node, ...sh.bodies.map((x) => x.parent!)].map((n) => n.at("p:txBody", "a:bodyPr")?.attr("anchor")).find(Boolean) ?? "t";
  const y = anchor === "b" ? bottom(box) - b - h : anchor === "ctr" ? box.y + (box.h - h) / 2 : box.y + t;
  const align = alignOf(d, s, sh);
  const x = align === "r" ? right(box) - r - w : align === "ctr" ? box.x + (box.w - w) / 2 : box.x + l;
  return { x, y, w, h };
}
function alignOf(d: Deck, s: Slide, sh: Shape): string {
  const p = parasOf(sh).find((x) => textIn(x).trim());
  const key = `a:lvl${(num(p?.at("a:pPr")?.attr("lvl") ?? "0") || 0) + 1}pPr`;
  const styles = s.master?.at("p:txStyles", isTitle(sh.ph?.type) ? "p:titleStyle" : "p:bodyStyle");
  return p?.at("a:pPr")?.attr("algn") ?? sh.bodies.map((b) => b.at("a:lstStyle", key)?.attr("algn")).find(Boolean) ?? (sh.ph ? styles?.at(key)?.attr("algn") : undefined) ?? "l";
}

function geometry(d: Deck, s: Slide): Array<{ detail: string; fix: DocFinding["fix"] }> {
  const out: Array<{ detail: string; fix: DocFinding["fix"] }> = [];
  const items = s.shapes.flatMap((sh): Item[] => {
    if (!sh.box || isFurniture(sh)) return [];
    const spPr = sh.node.at("p:spPr");
    const filled = !!spPr?.kids.some((k) => /^a:(solidFill|gradFill|blipFill|pattFill)$/.test(k.name)) || (!!sh.node.at("p:style") && !spPr?.at("a:noFill"));
    if (sh.tag === "p:sp" && shapeText(sh)) return [{ sh, kind: "text", box: sh.box, filled }];
    if (sh.tag === "p:pic") return [{ sh, kind: "picture", box: sh.box, filled }];
    if (sh.tag === "p:graphicFrame") return [{ sh, kind: sh.node.all("a:tbl").length ? "table" : "chart", box: sh.box, filled }];
    return [];
  });
  const name = (i: Item): string => i.sh.name;
  // ---- Ra ngoài khung: ảnh tràn mép là lối thiết kế thường gặp, chữ, bảng, biểu đồ thì bị cắt ----
  const over = items.filter((i) => i.kind !== "picture").map((i) => {
    const b = i.kind === "text" ? inkBox(d, s, i.sh, i.box) : i.box;
    return { i, px: Math.max(-b.x, -b.y, right(b) - d.w, bottom(b) - d.h) / PX };
  }).filter((x) => x.px > OUT_PX);
  if (over.length) out.push({ fix: "agent", detail: `runs past the slide edge: ${places(over.map((x) => `${name(x.i)} by ${Math.round(x.px)} px`))}` });
  // ---- Đè nhau ----
  const hits: string[] = [];
  items.forEach((a, i) => {
    for (const b of items.slice(i + 1)) {
      if (a.sh.group && a.sh.group === b.sh.group) continue;
      if (a.kind === "picture" && b.kind === "picture") continue;
      const [ba, bb] = [a, b].map((x) => (x.kind === "text" ? inkBox(d, s, x.sh, x.box) : x.box)) as [Box, Box];
      const area = shared(ba, bb);
      const least = Math.min(ba.w * ba.h, bb.w * bb.h);
      if (!least || area / least <= OVERLAP) continue;
      // Chữ nằm gọn trên ảnh, trong biểu đồ, hay trong một ô có nền: cố ý đặt lên.
      const [small, big] = ba.w * ba.h <= bb.w * bb.h ? [a, b] : [b, a];
      if (small.kind === "text" && area / least > 0.9 && (big.kind === "picture" || big.kind === "chart" || (big.kind === "text" && big.filled && !small.filled))) continue;
      hits.push(`${name(a)} and ${name(b)} (${Math.round((area / least) * 100)}% of the smaller)`);
    }
  });
  if (hits.length) out.push({ fix: "agent", detail: `overlap: ${places(hits)}` });
  // ---- Ảnh méo ----
  const bent = bentPictures(d, s);
  for (const free of [true, false]) {
    const list = bent.filter((x) => x.free === free);
    if (!list.length) continue;
    const how = places(list.map((x) => `${x.sh.name} ${x.k > 1 ? "wider" : "narrower"} than its own proportions by ${Math.round((x.k > 1 ? x.k - 1 : 1 / x.k - 1) * 100)}%`));
    out.push({ fix: free ? "fix-doc" : "agent", detail: `picture stretched: ${how}${free ? "" : " (grouped, or something sits on it, so moving it needs a look)"}` });
  }
  // ---- Lề ----
  const near = items.filter((i) => i.kind === "text" && !i.filled).map((i) => {
    const b = inkBox(d, s, i.sh, i.box);
    const [edge, px] = ([["left", b.x], ["top", b.y], ["right", d.w - right(b)], ["bottom", d.h - bottom(b)]] as Array<[string, number]>).sort((x, y) => x[1] - y[1])[0]!;
    return { i, edge, inch: px / INCH };
  }).filter((x) => x.inch < MARGIN - 0.02 && x.inch * INCH > -OUT_PX * PX);
  if (near.length) out.push({ fix: "agent", detail: `text closer than ${MARGIN} in to the slide edge: ${places(near.map((x) => `${name(x.i)} ${Math.max(0, x.inch).toFixed(2)} in from the ${x.edge}`))}` });
  return out;
}
