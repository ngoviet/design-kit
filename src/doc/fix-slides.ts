import { type Answers, known, type Say, type Step } from "./fix.js";
import type { OfficeFile } from "./pkg.js";
import { bentPictures, Deck, deckTitle, headerFix, headerOn, ownFill, parasOf, rowText, runsIn, type Shape, shapeText, type Slide, slideTables, tableStyle, textIn, titleAbove, titleFix } from "./slides.js";
import { count, langFor, LangCount, quote, titleProblem } from "./text.js";
import { element, type Patch, type XNode } from "./xml.js";

/** Thứ tự con trong lược đồ DrawingML (ECMA-376, dml-main.xsd). */
const SP_PR = ["a:xfrm", "a:custGeom", "a:prstGeom", "a:noFill", "a:solidFill", "a:gradFill", "a:blipFill", "a:pattFill", "a:grpFill", "a:ln", "a:effectLst", "a:effectDag", "a:scene3d", "a:sp3d", "a:extLst"];
const BODY_PR = ["a:prstTxWarp", "a:noAutofit", "a:normAutofit", "a:spAutoFit", "a:scene3d", "a:sp3d", "a:flatTx", "a:extLst"];
const R_PR = ["a:ln", "a:noFill", "a:solidFill", "a:gradFill", "a:blipFill", "a:pattFill", "a:grpFill", "a:effectLst", "a:effectDag", "a:highlight", "a:uLnTx", "a:uLn", "a:uFillTx", "a:uFill", "a:latin", "a:ea", "a:cs", "a:sym", "a:hlinkClick", "a:hlinkMouseOver", "a:rtl", "a:extLst"];

/** Chép một nút DrawingML sang phần khác, viết bằng tiền tố của phần đó. */
const rewrite = (n: XNode, prefix: string): string =>
  element(prefix + n.name.slice(2), Object.fromEntries(n.attrs.filter((a) => !a.raw.startsWith("xmlns")).map((a) => [a.raw, a.value])), n.kids.filter((k) => k.name.startsWith("a:") && k.name !== "a:extLst").map((k) => rewrite(k, prefix)).join(""));
const local = (n: XNode | undefined): Record<string, string> => Object.fromEntries((n?.attrs ?? []).filter((a) => !a.raw.startsWith("xmlns")).map((a) => [a.raw, a.value]));

// ---- Tiêu đề slide ----

/**
 * Đổi một khung chữ thành ô tiêu đề. Ô tiêu đề lấy cỡ, phông, màu, canh lề từ trang chủ, nên mọi thứ khung này đang có (từ kiểu chữ mặc định của bộ slide)
 * phải ghi thẳng vào nó, kể cả những thứ "không có gì": không đậm, không gạch dưới, không dấu đầu dòng, không nền.
 */
function toTitle(d: Deck, s: Slide, sh: Shape): void {
  const p = d.f.patch(s.part);
  const [nv, sp, body] = [sh.node.at("p:nvSpPr")!, sh.node.at("p:spPr")!, sh.node.at("p:txBody")!];
  const a = body.at("a:bodyPr")!.prefix;
  const up = titleAbove(s);
  const type = up[0]?.at("p:nvSpPr", "p:nvPr", "p:ph")?.attr("type");
  p.insert(nv.at("p:nvPr")!, element(`${nv.prefix}ph`, { type: type === "ctrTitle" ? type : "title" }), "p:ph", ["p:ph"]);
  const box = nv.at("p:cNvSpPr");
  if (box?.attr("txBox") !== undefined) p.setAttr(box, "txBox", "0");
  // Nền, viền, bóng: khung chữ không ghi gì là không có gì, còn ô tiêu đề không ghi gì là lấy của bố cục.
  if (!ownFill(sp)) p.insert(sp, element(`${a}noFill`), "a:noFill", SP_PR);
  if (!sp.at("a:ln")) p.insert(sp, element(`${a}ln`, {}, element(`${a}noFill`)), "a:ln", SP_PR);
  if (!sp.at("a:effectLst") && !sp.at("a:effectDag")) p.insert(sp, element(`${a}effectLst`), "a:effectLst", SP_PR);

  const bp = body.at("a:bodyPr")!;
  for (const [k, v] of Object.entries({ vert: "horz", wrap: "square", lIns: "91440", tIns: "45720", rIns: "91440", bIns: "45720", numCol: "1", anchor: "t", anchorCtr: "0" })) if (bp.attr(k) === undefined) p.setAttr(bp, k, v);
  if (!["a:noAutofit", "a:normAutofit", "a:spAutoFit"].some((k) => bp.at(k))) p.insert(bp, element(`${a}noAutofit`), "a:noAutofit", BODY_PR);

  const base = d.defaults?.at("a:lvl1pPr");
  const def = base?.at("a:defRPr");
  const take = (from: XNode | undefined, name: string, otherwise: string): string => {
    const n = from?.at(name);
    return n ? rewrite(n, a) : otherwise;
  };
  const flat = (name: string, inner: string, attrs: Record<string, string>): string => element(a + name, {}, element(a + inner, attrs));
  const kin = (from: XNode | undefined, re: RegExp): string => (from?.kids.filter((k) => re.test(k.name)) ?? []).map((k) => rewrite(k, a)).join("");
  const outlined = up.some((n) => n.all("a:defRPr").some((x) => x.at("a:ln"))) || !!s.master?.at("p:txStyles", "p:titleStyle")?.all("a:defRPr").some((x) => x.at("a:ln"));
  const run = element(`${a}defRPr`, { sz: "1800", b: "0", i: "0", u: "none", strike: "noStrike", cap: "none", spc: "0", baseline: "0", ...local(def) }, [
    def?.at("a:ln") ? take(def, "a:ln", "") : outlined ? element(`${a}ln`, {}, element(`${a}noFill`)) : "",
    kin(def, /^a:(no|solid|grad|blip|patt|grp)Fill$/) || flat("solidFill", "schemeClr", { val: "tx1" }),
    take(def, "a:effectLst", element(`${a}effectLst`)),
    ...(["latin", "ea", "cs"] as const).map((k) => take(def, `a:${k}`, element(a + k, { typeface: { latin: "+mn-lt", ea: "+mn-ea", cs: "+mn-cs" }[k] }))),
  ].join(""));
  const style = element(`${a}lstStyle`, {}, element(`${a}lvl1pPr`, { marL: "0", indent: "0", algn: "l", ...local(base) }, [
    take(base, "a:lnSpc", flat("lnSpc", "spcPct", { val: "100000" })),
    take(base, "a:spcBef", flat("spcBef", "spcPts", { val: "0" })),
    take(base, "a:spcAft", flat("spcAft", "spcPts", { val: "0" })),
    kin(base, /^a:bu/) || element(`${a}buNone`),
    run,
  ].join("")));
  const old = body.at("a:lstStyle");
  if (old) p.replace(old.start, old.end, style);
  else p.replace(bp.end, bp.end, style);
}

function titles(f: OfficeFile, say: Say): void {
  const d = new Deck(f);
  for (const s of d.slides) {
    const sh = titleFix(d, s);
    if (!sh) continue;
    toTitle(d, s, sh);
    say(`slide ${s.n}`, `text box ${quote(shapeText(sh), 40)} is now the slide title, with the look it had`);
  }
}

// ---- Ảnh méo ----

function pictures(f: OfficeFile, say: Say): void {
  const d = new Deck(f);
  for (const s of d.slides) {
    for (const { sh, k, free } of bentPictures(d, s)) {
      const sp = sh.node.at("p:spPr");
      const [off, ext] = [sp?.at("a:xfrm", "a:off"), sp?.at("a:xfrm", "a:ext")];
      if (!free || !sp || !sh.box) continue;
      const n = (x: XNode | undefined, key: string, otherwise: number): number => Number(x?.attr(key) ?? otherwise);
      const old = { x: n(off, "x", sh.box.x), y: n(off, "y", sh.box.y), w: n(ext, "cx", sh.box.w), h: n(ext, "cy", sh.box.h) };
      // Thu chiều bị kéo dài, giữ nguyên tâm: ảnh vẫn nằm trong khung cũ, kể cả khi đang xoay.
      const w = Math.round(k > 1 ? old.w / k : old.w);
      const h = Math.round(k > 1 ? old.h : old.h * k);
      const at = { x: String(Math.round(old.x + (old.w - w) / 2)), y: String(Math.round(old.y + (old.h - h) / 2)) };
      const p = f.patch(s.part);
      if (off && ext) {
        for (const [node, key, v] of [[off, "x", at.x], [off, "y", at.y], [ext, "cx", String(w)], [ext, "cy", String(h)]] as const) p.setAttr(node, key, v);
      } else {
        const { prefix, decl } = sp.drawing;
        const el = element(`${prefix}xfrm`, {}, element(`${prefix}off`, at) + element(`${prefix}ext`, { cx: String(w), cy: String(h) }));
        p.insert(sp, el.replace(`${prefix}xfrm`, `${prefix}xfrm${decl}`), "a:xfrm", SP_PR);
      }
      say(`slide ${s.n} · ${sh.name}`, `back to its own proportions inside its old frame (${Math.round((k > 1 ? 1 - 1 / k : 1 - k) * 100)}% ${k > 1 ? "narrower" : "shorter"})`);
    }
  }
}

// ---- Hàng tiêu đề của bảng ----

const COLOUR = /^a:(scheme|srgb|prst|sys|hsl|scrgb)Clr$/;
/** Màu chữ mà kiểu bảng đang cho một phần của bảng. */
function styleColour(f: OfficeFile, id: string, part: string): XNode | undefined {
  const list = f.xml(f.target(f.main, { type: "tableStyles" }))?.each("a:tblStyle") ?? [];
  return list.find((x) => x.attr("styleId")?.toLowerCase() === id.toLowerCase())?.at(part, "a:tcTxStyle")?.kids.find((k) => COLOUR.test(k.name));
}
function setRun(p: Patch, run: XNode, a: string, attrs: Record<string, string>, fill = ""): void {
  const pr = run.at("a:rPr");
  if (!pr) {
    p.replace(run.open, run.open, element(`${a}rPr`, attrs, fill));
    return;
  }
  for (const [k, v] of Object.entries(attrs)) p.setAttr(pr, k, v);
  if (fill) p.insert(pr, fill, "a:solidFill", R_PR);
}
function headers(f: OfficeFile, say: Say, a: Answers): void {
  const list = slideTables(new Deck(f));
  known("table", a.tables, list.map((x) => x.where));
  for (const { s, t, where } of list) {
    if (headerOn(t) || !(headerFix(t) || (a.tables?.[where] && t.each("a:tr").length > 1))) continue;
    const p = f.patch(s.part);
    const pr = t.at("a:tblPr");
    if (pr) p.setAttr(pr, "firstRow", "1");
    else p.replace(t.open, t.open, element(`${t.prefix}tblPr`, { firstRow: "1" }));
    const id = tableStyle(t);
    const firstCol = /^(1|true)$/.test(pr?.attr("firstCol") ?? "0");
    // Kiểu bảng đổi chữ hàng đầu thành đậm và màu khác. Ô có nền riêng thì giữ màu chữ và độ đậm đang có, không thì chữ trắng rơi trên nền sáng.
    if (id) t.at("a:tr")!.each("a:tc").forEach((c, i) => {
      if (!ownFill(c.at("a:tcPr"))) return;
      const old = (firstCol && i === 0 ? styleColour(f, id, "a:firstCol") : undefined) ?? styleColour(f, id, "a:wholeTbl");
      const colour = element(`${t.prefix}solidFill`, {}, old ? rewrite(old, t.prefix) : element(`${t.prefix}schemeClr`, { val: "tx1" }));
      for (const r of c.all("a:r", "a:fld")) {
        const own = r.at("a:rPr");
        setRun(p, r, t.prefix, own?.attr("b") === undefined ? { b: firstCol && i === 0 ? "1" : "0" } : {}, ownFill(own) ? "" : colour);
      }
    });
    say(where, `header row switched on${id ? "; its table style may now draw that row, and the colour bands under it, differently" : ""}`);
  }
}
/** Bảng chưa rõ hàng đầu có phải hàng tiêu đề không: người xem nói. */
export const slideTableAsks = (f: OfficeFile): Array<{ where: string; text: string }> =>
  slideTables(new Deck(f)).filter(({ t }) => t.each("a:tr").length > 1 && t.at("a:tr")!.each("a:tc").length > 1 && !headerOn(t) && !headerFix(t)).map(({ t, where }) => ({ where, text: rowText(t) }));

// ---- Ngôn ngữ ----

function language(f: OfficeFile, say: Say): void {
  const d = new Deck(f);
  const langs = new LangCount();
  const list = d.slides.flatMap((s) => s.shapes.flatMap((sh) => parasOf(sh).map((p) => ({ s, text: textIn(p), runs: runsIn(p).filter((r) => r.at("a:t")?.text.trim()) }))));
  const lang = (r: XNode): string | undefined => r.at("a:rPr")?.attr("lang");
  for (const { runs } of list) for (const r of runs) langs.add(r.at("a:t")!.text, lang(r));
  if (!langs.findings("").some((x) => x.fix === "fix-doc")) return;
  let n = 0;
  for (const { s, text, runs } of list) {
    for (const r of runs) {
      const want = langFor(text, r.at("a:t")!.text, lang(r), langs.vietnamese);
      if (want === undefined || want === lang(r)) continue;
      setRun(f.patch(s.part), r, r.prefix, { lang: want });
      n++;
    }
  }
  if (n) say("deck", `${count(n, "piece")} of text marked with the right language`, n);
}

export const SLIDE_STEPS: Step[] = [
  { check: "slide-title", run: titles },
  { check: "geometry", run: pictures },
  { check: "table-header", run: headers },
  { check: "language", run: language },
  {
    check: "doc-title",
    run: (f, say, a) => {
      const t = a.title ?? (titleProblem(f.title) ? deckTitle(new Deck(f)) : undefined);
      if (!t || t === f.title) return;
      f.setTitle(t);
      say("properties", `title set to ${quote(t)}`);
    },
  },
];
