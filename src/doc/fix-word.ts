import { type Answers, known, type Log, type Say, type Step } from "./fix.js";
import { DocError, type OfficeFile } from "./pkg.js";
import { codedFont, count, langFor, LangCount, quote, titleProblem } from "./text.js";
import { blocksOf, crowded, fakeHeadings, firstRowText, OFF, onOff, paraText, PUSH, RUN_LOOK, runsOf, runText, spacerRuns, typedNumber, wordParts, wordPlaces, WordStyles, wordTables, wordTitle } from "./word.js";
import { escapeXml, type Patch, type XNode } from "./xml.js";

/** Thứ tự con trong lược đồ của Word (ECMA-376, wml.xsd). */
const PPR = ["w:pStyle", "w:keepNext", "w:keepLines", "w:pageBreakBefore", "w:framePr", "w:widowControl", "w:numPr", "w:suppressLineNumbers", "w:pBdr", "w:shd", "w:tabs", "w:suppressAutoHyphens", "w:kinsoku", "w:wordWrap", "w:overflowPunct", "w:topLinePunct", "w:autoSpaceDE", "w:autoSpaceDN", "w:bidi", "w:adjustRightInd", "w:snapToGrid", "w:spacing", "w:ind", "w:contextualSpacing", "w:mirrorIndents", "w:suppressOverlap", "w:jc", "w:textDirection", "w:textAlignment", "w:textboxTightWrap", "w:outlineLvl", "w:divId", "w:cnfStyle", "w:rPr", "w:sectPr", "w:pPrChange"];
const RPR = ["w:ins", "w:del", "w:moveFrom", "w:moveTo", "w:rStyle", "w:rFonts", "w:b", "w:bCs", "w:i", "w:iCs", "w:caps", "w:smallCaps", "w:strike", "w:dstrike", "w:outline", "w:shadow", "w:emboss", "w:imprint", "w:noProof", "w:snapToGrid", "w:vanish", "w:webHidden", "w:color", "w:spacing", "w:w", "w:kern", "w:position", "w:sz", "w:szCs", "w:highlight", "w:u", "w:effect", "w:bdr", "w:shd", "w:fitText", "w:vertAlign", "w:rtl", "w:cs", "w:em", "w:lang", "w:eastAsianLayout", "w:specVanish", "w:oMath", "w:rPrChange"];
const TRPR = ["w:cnfStyle", "w:divId", "w:gridBefore", "w:gridAfter", "w:wBefore", "w:wAfter", "w:cantSplit", "w:trHeight", "w:tblHeader", "w:tblCellSpacing", "w:jc", "w:hidden", "w:ins", "w:del", "w:trPrChange"];

/** Viết thẻ và thuộc tính bằng đúng tiền tố của tệp. */
function pen(n: XNode): { el: (name: string, attrs?: Record<string, string>, inner?: string) => string; at: string } {
  const at = n.attrPrefix;
  if (at === undefined) throw new DocError("the file declares its Word namespace in an unusual way, which this command does not write");
  return {
    at,
    el: (name, attrs = {}, inner = "") => {
      const head = `<${n.prefix}${name}${Object.entries(attrs).map(([k, v]) => ` ${at}${k}="${escapeXml(v)}"`).join("")}`;
      return inner ? `${head}>${inner}</${n.prefix}${name}>` : `${head}/>`;
    },
  };
}

/** Một thẻ con cần đặt: tên, thuộc tính, và ruột khi thẻ đó chưa có. */
type Put = [tag: string, attrs: Record<string, string>, inner?: string];
/** Đặt các thẻ con của w:pPr hay w:rPr, tạo hộp đó nếu chưa có. Thẻ đã có thì chỉ đổi thuộc tính. */
function put(p: Patch, owner: XNode, box: "pPr" | "rPr", puts: Put[]): void {
  const { el, at } = pen(owner);
  const order = box === "pPr" ? PPR : RPR;
  const has = owner.at(`w:${box}`);
  const fresh: Put[] = [];
  for (const [tag, attrs, inner] of puts) {
    const old = has?.at(`w:${tag}`);
    if (old) for (const [k, v] of Object.entries(attrs)) p.setAttr(old, `w:${k}`, v, at + k);
    else if (has) p.insert(has, el(tag, attrs, inner), `w:${tag}`, order);
    else fresh.push([tag, attrs, inner]);
  }
  if (!fresh.length) return;
  const xml = el(box, {}, inOrder(fresh, order).map((x) => el(...x)).join(""));
  // Đoạn trống, lượt chữ trống thường viết là một thẻ tự đóng (<w:p/>, <w:r/>): `insert` mở nó ra, chèn thẳng là hộp rơi ra ngoài.
  p.insert(owner, xml, `w:${box}`, owner.name === "w:pPr" ? PPR : []);
}
const inOrder = (puts: Put[], order: string[]): Put[] => [...puts].sort((a, b) => order.indexOf(`w:${a[0]}`) - order.indexOf(`w:${b[0]}`));

// ---- Đoạn trống để cách dòng ----

/** Chiều cao dòng tự nhiên của phông, tính theo cỡ chữ; đo trong Edge 29/12/2026 (Word cho đúng 1,15 với Arial). Phông khác lấy 1,2. */
const LINE: Record<string, number> = { Arial: 1.15, "Arial Narrow": 1.147, "Times New Roman": 1.149, Calibri: 1.221, "Calibri Light": 1.221, Cambria: 1.172, "Segoe UI": 1.33, Tahoma: 1.207, Verdana: 1.215, Georgia: 1.136, Garamond: 1.125, "Trebuchet MS": 1.161, "Palatino Linotype": 1.349, "Be Vietnam Pro": 1.265 };
/** "Tự động" của trang web là 14 pt. */
const AUTO = 280;

function blankLine(st: WordStyles, p: XNode): number {
  const mark = p.at("w:pPr") ?? p;
  const size = Math.max(st.size(p, mark), ...runsOf(p).map((r) => st.size(p, r)));
  const natural = size * 20 * (LINE[st.font(p, mark) ?? ""] ?? 1.2);
  const line = Number(st.para(p, "w:spacing", "w:line") ?? 240) || 240;
  const rule = st.para(p, "w:spacing", "w:lineRule") ?? "auto";
  return rule === "exact" ? line : rule === "atLeast" ? Math.max(line, natural) : (natural * line) / 240;
}
function space(st: WordStyles, p: XNode, side: "before" | "after"): number {
  if (/^(1|true|on)$/i.test(st.para(p, "w:spacing", `w:${side}Autospacing`) ?? "0")) return AUTO;
  // beforeLines tính bằng phần trăm của một dòng 12 pt, và thắng before.
  const lines = Number(st.para(p, "w:spacing", `w:${side}Lines`) ?? 0);
  return lines ? lines * 2.4 : Number(st.para(p, "w:spacing", `w:${side}`) ?? 0) || 0;
}
const styleOf = (p: XNode): string | undefined => p.at("w:pPr", "w:pStyle")?.attr("w:val");
const tight = (st: WordStyles, p: XNode): boolean => onOff(st.paraTag(p, "w:contextualSpacing"));

/**
 * Bỏ đoạn trống, dời đúng chiều cao của chúng thành khoảng cách trước của đoạn kế dưới. Luật đo bằng Word thật (29/12/2026): giữa hai đoạn Word lấy số
 * lớn hơn trong "sau" của đoạn trên và "trước" của đoạn dưới; chỉ khi tệp bật doNotUseHTMLParagraphAutoSpacing thì cộng cả hai. LibreOffice luôn cộng.
 */
function spacing(f: OfficeFile, say: Say): void {
  const body = f.xml(f.main)!.at("w:body");
  if (!body) return;
  const st = new WordStyles(f);
  const blocks = blocksOf(body);
  const { label } = wordPlaces(blocks);
  const list = spacerRuns(blocks, st).filter((r) => r.length <= PUSH);
  if (!crowded(list)) return;
  const p = f.patch(f.main);
  const adds = onOff(f.xml(f.target(f.main, { type: "settings" }))?.at("w:compat", "w:doNotUseHTMLParagraphAutoSpacing"));
  const para = (b: XNode | undefined): XNode | undefined => (b?.name === "w:p" ? b : undefined);
  const gap = (a: XNode | undefined, b: XNode | undefined): number => {
    const same = !!a && !!b && styleOf(a) === styleOf(b);
    const after = a && !(same && tight(st, a)) ? space(st, a, "after") : 0;
    const before = b && !(same && tight(st, b)) ? space(st, b, "before") : 0;
    return adds ? after + before : Math.max(after, before);
  };
  // Một đoạn có thể nhận cả khoảng trước lẫn khoảng sau, từ hai chỗ trống ở hai bên nó: gộp lại rồi đặt một lần, kẻo thành hai hộp thuộc tính.
  const wanted = new Map<XNode, Map<string, Record<string, string>>>();
  const want = (n: XNode, puts: Put[]): void => {
    const mine = wanted.get(n) ?? new Map<string, Record<string, string>>();
    for (const [tag, attrs] of puts) mine.set(tag, { ...mine.get(tag), ...attrs });
    wanted.set(n, mine);
  };
  const quiet = { beforeAutospacing: "0", beforeLines: "0" };
  let gone = 0;
  let places = 0;
  let first = "";
  for (const run of list) {
    const i = blocks.indexOf(run[0]!);
    const [prev, next] = [blocks[i - 1], blocks[i + run.length]];
    const stack = [para(prev), ...run, para(next)];
    const total = stack.slice(1).reduce((a, b, k) => a + gap(stack[k], b), 0) + run.reduce((a, b) => a + blankLine(st, b), 0);
    if (para(next)) {
      const n = para(next)!;
      const same = !!para(prev) && styleOf(prev!) === styleOf(n);
      const own = para(prev) && adds && !(same && tight(st, prev!)) ? space(st, prev!, "after") : 0;
      const set: Record<string, string> = { before: String(Math.max(0, Math.round(total - own))) };
      for (const [k, v] of Object.entries(quiet)) if (st.para(n, "w:spacing", `w:${k}`) !== undefined) set[k] = v;
      const sets: Put[] = [["spacing", set]];
      // Hai mục danh sách cùng kiểu: Word bỏ khoảng cách giữa chúng. Tắt lối đó cho riêng đoạn này, và giữ nó khít với mục kế dưới như cũ.
      if (same && tight(st, n)) {
        const below = para(blocks[i + run.length + 1]);
        if (below && styleOf(below) === styleOf(n)) set["after"] = "0";
        sets.push(["contextualSpacing", { val: "0" }]);
      }
      want(n, sets);
    } else if (next && prev) want(prev, [["spacing", { after: String(Math.round(total)), ...Object.fromEntries(["afterAutospacing", "afterLines"].filter((k) => st.para(prev, "w:spacing", `w:${k}`) !== undefined).map((k) => [k, "0"])) }]]); // bảng không có khoảng cách trước: để ở đoạn trên nó
    for (const s of run) p.remove(s);
    gone += run.length;
    places++;
    const near = blocks.slice(0, i).findLast((b) => label.has(b));
    if (!first) first = near ? `after ${label.get(near)}` : "at the top";
  }
  for (const [n, tags] of wanted) put(p, n, "pPr", [...tags]);
  if (gone) say(first, `${count(gone, "empty paragraph")} removed in ${count(places, "place")}, their height kept as space before the next paragraph`, gone);
}

// ---- Hàng tiêu đề của bảng ----

function headers(f: OfficeFile, say: Say, a: Answers): void {
  const doc = f.xml(f.main)!;
  const st = new WordStyles(f);
  const { whereIs } = wordPlaces(blocksOf(doc.at("w:body") ?? doc));
  const p = f.patch(f.main);
  const list = wordTables(doc, st, whereIs);
  known("table", a.tables, list.map((x) => x.where));
  for (const { where, t } of list) {
    const partly = t.depth > 1 && onOff(t.rows[0]?.at("w:trPr", "w:tblHeader"));
    if (t.header || !((t.data && (t.looksHeader || partly)) || (a.tables?.[where] && t.rows.length > 1))) continue;
    for (const row of t.rows.slice(0, t.depth)) {
      const { el, at } = pen(row);
      const pr = row.at("w:trPr");
      const old = pr?.at("w:tblHeader");
      if (old) p.setAttr(old, "w:val", "1", `${at}val`);
      else if (pr) p.insert(pr, el("tblHeader"), "w:tblHeader", TRPR);
      else {
        const from = row.at("w:tblPrEx")?.end ?? row.open;
        p.replace(from, from, el("trPr", {}, el("tblHeader")));
      }
    }
    say(where, t.depth > 1 ? `first ${t.depth} rows marked as header rows, so they repeat on every page` : "first row marked as the header row, so it repeats on every page");
  }
}

// ---- Ngôn ngữ ----

function language(f: OfficeFile, say: Say): void {
  const st = new WordStyles(f);
  const parts = wordParts(f);
  const langs = new LangCount();
  const texts = parts.flatMap((part) => f.xml(part)!.all("w:p").map((p) => ({ part, p, text: paraText(p), runs: runsOf(p).filter((r) => runText(r).trim()) })));
  for (const { p, runs } of texts) for (const r of runs) langs.add(runText(r), st.lang(p, r));
  if (!langs.findings("").some((x) => x.fix === "fix-doc")) return;
  const viet = langs.vietnamese;
  // Mặc định của cả tệp: chữ gõ thêm sau này, và ngôn ngữ của PDF xuất ra, đều lấy từ đây.
  const base = st.part ? f.xml(st.part)?.at("w:docDefaults", "w:rPrDefault", "w:rPr") : undefined;
  const from = base?.at("w:lang")?.attr("w:val");
  const move = viet && !!base && !/^vi\b/i.test(from ?? "");
  if (move) {
    const { el, at } = pen(base);
    const old = base.at("w:lang");
    if (old) f.patch(st.part!).setAttr(old, "w:val", "vi-VN", `${at}val`);
    else f.patch(st.part!).insert(base, el("lang", { val: "vi-VN" }), "w:lang", RPR);
  }
  let n = 0;
  for (const { part, p, text, runs } of texts) {
    for (const r of runs) {
      const old = st.lang(p, r);
      const want = langFor(text, runText(r), old, viet);
      // Sau khi đổi mặc định, lượt chữ không khai gì sẽ thành tiếng Việt.
      const now = move && old === from && !st.langSet(p, r) ? "vi-VN" : old;
      if (want === undefined || want === now) continue;
      put(f.patch(part), r, "rPr", [["lang", { val: want }]]);
      n++;
    }
  }
  say("document", `${[move ? "default language set to Vietnamese" : "", n ? `${count(n, "piece")} of text marked with the right language` : ""].filter(Boolean).join(", ")}`, n + (move ? 1 : 0));
}

// ---- Phần người hiểu nội dung trả lời ----

/** Dáng của đoạn. "Giữ cùng trang với đoạn sau" không nằm ở đây: tiêu đề nên có điều đó. */
const PARA_LOOK: Record<string, Record<string, string>> = { pageBreakBefore: OFF, shd: RUN_LOOK["shd"]!, contextualSpacing: OFF, jc: { val: "left" } };
/** Thẻ mà từng thuộc tính thừa hưởng riêng. */
const PARTS: Record<string, Record<string, string>> = {
  spacing: { before: "0", after: "0", line: "240", lineRule: "auto", beforeAutospacing: "0", afterAutospacing: "0", beforeLines: "0", afterLines: "0" },
  ind: { left: "0", right: "0", start: "0", end: "0", firstLine: "0", hanging: "0", leftChars: "0", rightChars: "0", firstLineChars: "0", hangingChars: "0" },
};
const FONTS = [["ascii", "asciiTheme"], ["hAnsi", "hAnsiTheme"], ["eastAsia", "eastAsiaTheme"], ["cs", "cstheme"]] as const;
const own = (n: XNode | undefined): Record<string, string> => Object.fromEntries((n?.attrs ?? []).filter((a) => a.name.startsWith("w:")).map((a) => [a.name.slice(2), a.value]));
const inside = (n: XNode, el: ReturnType<typeof pen>["el"]): string => n.kids.map((k) => el(k.name.slice(2), own(k), inside(k, el))).join("");

/** Kiểu mới khai khác kiểu cũ chỗ nào thì ghi thẳng giá trị cũ vào lượt chữ này, để nó trông y như trước. */
function keepRun(st: WordStyles, r: XNode, from: string | undefined, to: string | undefined): Put[] {
  const pr = r.at("w:rPr");
  const char = pr?.at("w:rStyle")?.attr("w:val");
  const set = (tag: string): boolean => !!pr?.at(`w:${tag}`) || (char !== undefined && st.chain(char).some((s) => s.at("w:rPr", `w:${tag}`)));
  const out: Put[] = [];
  for (const [tag, none] of Object.entries(RUN_LOOK)) {
    if (set(tag)) continue;
    const [was, will] = [from, to].map((id) => st.given(id, "w:rPr", `w:${tag}`)[0]);
    const value = (n: XNode | undefined): Record<string, string> => (!n ? none : none === OFF && /^(b|i|.*(Cs|aps)|d?strike|outline|shadow|emboss|imprint)$/.test(tag) ? { val: onOff(n) ? "1" : "0" } : own(n));
    if (JSON.stringify(value(was)) !== JSON.stringify(value(will))) out.push([tag, value(was)]);
  }
  const fonts: Record<string, string> = {};
  for (const slot of FONTS) {
    const pick = (list: XNode[]): [string, string] | undefined => list.flatMap((n) => [slot[1], slot[0]].flatMap((k): Array<[string, string]> => (n.attr(`w:${k}`) === undefined ? [] : [[k, n.attr(`w:${k}`)!]])))[0];
    const mine = [pr?.at("w:rFonts"), ...(char === undefined ? [] : st.chain(char).map((s) => s.at("w:rPr", "w:rFonts")))].filter((x): x is XNode => !!x);
    const [was, will] = [from, to].map((id) => pick(st.given(id, "w:rPr", "w:rFonts")));
    if (!pick(mine) && will?.join() !== was?.join()) fonts[was?.[0] ?? slot[0]] = was?.[1] ?? "Times New Roman";
  }
  if (Object.keys(fonts).length) out.push(["rFonts", fonts]);
  return out;
}
/** Như trên, cho dáng của cả đoạn. */
function keepPara(st: WordStyles, para: XNode, from: string | undefined, to: string | undefined): Put[] {
  const ppr = para.at("w:pPr");
  const { el } = pen(para);
  const out: Put[] = [];
  const pair = (tag: string): Array<XNode[]> => [from, to].map((id) => st.given(id, "w:pPr", `w:${tag}`));
  for (const [tag, none] of Object.entries(PARA_LOOK)) {
    const [was, will] = pair(tag).map(([n]) => (!n ? none : none === OFF ? { val: onOff(n) ? "1" : "0" } : own(n)));
    if (!ppr?.at(`w:${tag}`) && JSON.stringify(was) !== JSON.stringify(will)) out.push([tag, was!]);
  }
  for (const [tag, none] of Object.entries(PARTS)) {
    const [was, will] = pair(tag).map((list) => (k: string): string | undefined => list.map((n) => n.attr(`w:${k}`)).find((v) => v !== undefined));
    const diff = Object.entries(none).filter(([k, zero]) => ppr?.at(`w:${tag}`)?.attr(`w:${k}`) === undefined && (was!(k) ?? zero) !== (will!(k) ?? zero)).map(([k, zero]) => [k, was!(k) ?? zero]);
    // Thụt vào và treo dòng đầu là một thuộc tính viết hai cách: ghi cả hai thì Word chỉ theo `hanging`, và dòng đầu hết thụt.
    const pairs = new Map(diff as Array<[string, string]>);
    if (tag === "ind") for (const end of ["", "Chars"]) {
      const [f1, f2] = [`firstLine${end}`, `hanging${end}`];
      const direct = (k: string): boolean => ppr?.at("w:ind")?.attr(`w:${k}`) !== undefined;
      if (direct(f1) || direct(f2)) [f1, f2].forEach((k) => pairs.delete(k));
      else if (pairs.has(f1) || pairs.has(f2)) {
        const keep = Number(was!(f2) ?? 0) ? f2 : f1;
        [f1, f2].forEach((k) => pairs.delete(k));
        pairs.set(keep, was!(keep) ?? "0");
      }
    }
    if (pairs.size) out.push([tag, Object.fromEntries(pairs)]);
  }
  const none: Record<string, string> = { numPr: el("ilvl", OFF) + el("numId", OFF), pBdr: ["top", "left", "bottom", "right"].map((k) => el(k, { val: "nil" })).join("") };
  for (const [tag, empty] of Object.entries(none)) {
    const [was, will] = pair(tag).map(([n]) => (n ? inside(n, el) : ""));
    if (!ppr?.at(`w:${tag}`) && was !== will) out.push([tag, {}, was || empty]);
  }
  return out;
}

function headings(f: OfficeFile, say: Say, a: Answers, log: Log): void {
  const want = Object.entries(a.headings ?? {});
  if (!want.length) return;
  const st = new WordStyles(f);
  const blocks = blocksOf(f.xml(f.main)!.at("w:body")!);
  const { label } = wordPlaces(blocks);
  const byName = new Map([...label].filter(([b]) => b.name === "w:p").map(([b, name]) => [name, b]));
  // Cấp nào tệp đã có tiêu đề thật, ở bất kỳ đâu (cả trong ô bảng), thì đoạn mới theo đúng kiểu mà chúng dùng, kể cả kiểu riêng của mẫu.
  const real = new Map<number, Map<string, number>>();
  for (const b of wordParts(f).flatMap((part) => f.xml(part)!.all("w:p"))) {
    const [level, id] = [st.level(b), styleOf(b)];
    if (!level || id === undefined || b.at("w:pPr", "w:outlineLvl") || !paraText(b).trim()) continue;
    const ids = real.get(level) ?? new Map<string, number>();
    real.set(level, ids.set(id, (ids.get(id) ?? 0) + 1));
  }
  const p = f.patch(f.main);
  const made = new Map<number, string>();
  for (const [where, level] of want) {
    const para = byName.get(where);
    if (!para) throw new DocError(`no "${where}" in this file: headings go on body paragraphs, "paragraph 1" to "paragraph ${byName.size}"`);
    if (st.level(para) === level) {
      log.notes.push(`${where} ${quote(paraText(para), 40)} is a level ${level} heading already, so it was left as it is`);
      continue;
    }
    const usual = [...(real.get(level) ?? [])].sort((x, y) => y[1] - x[1])[0]?.[0];
    // Phông TCVN3, VNI, phông ký hiệu: con chữ chỉ đúng khi còn phông đó, nên đoạn này giữ dáng của nó thay vì theo các tiêu đề khác.
    const coded = runsOf(para).some((r) => runText(r).trim() && codedFont(st.font(para, r)));
    const like = coded ? undefined : usual;
    let id = usual ?? st.idOf(`heading ${level}`) ?? made.get(level);
    if (id === undefined) {
      const root = f.xml(st.part);
      if (!root) throw new DocError("the file has no style sheet, so there is no heading style to use");
      id = `Heading${level}`;
      while (st.has(id)) id += "x";
      made.set(level, id);
      const { el, at } = pen(root);
      const based = st.normalId;
      const link = (tag: string): string => (based === undefined ? "" : el(tag, { val: based }));
      const inner = [el("name", { val: `heading ${level}` }), link("basedOn"), link("next"), el("uiPriority", { val: "9" }), el("qFormat"), el("pPr", {}, el("keepNext") + el("outlineLvl", { val: String(level - 1) }))].join("");
      f.patch(st.part!).replace(root.close, root.close, `<${root.prefix}style ${at}type="paragraph" ${at}styleId="${id}">${inner}</${root.prefix}style>`);
    }
    const sets: Put[] = [["pStyle", { val: id }]];
    if (like !== undefined) {
      for (const r of runsOf(para)) for (const tag of ["w:rFonts", "w:b", "w:bCs", "w:color", "w:sz", "w:szCs"]) {
        const x = r.at("w:rPr", tag);
        if (x) p.remove(x);
      }
      // Kiểu tiêu đề tự đánh số mà chữ đã gõ sẵn số: giữ số gõ tay, không để hiện hai số.
      if (typedNumber(paraText(para).trim()) && st.given(id, "w:pPr", "w:numPr").length && !para.at("w:pPr", "w:numPr")) sets.push(["numPr", {}, pen(para).el("ilvl", OFF) + pen(para).el("numId", OFF)]);
    } else {
      // Chưa có: tiêu đề là chuyện cấu trúc, dáng giữ y như người làm đã đặt. Kiểu vừa tạo thì chỉ dựa vào kiểu thường.
      const [from, to] = [styleOf(para), st.has(id) ? id : st.normalId];
      sets.push(...keepPara(st, para, from, to));
      // Dấu xuống dòng cũng có cỡ chữ, và nó kéo cao dòng cuối của đoạn.
      const ppr = para.at("w:pPr");
      const mark = inOrder(keepRun(st, ppr ?? para, from, to), RPR);
      if (ppr?.at("w:rPr")) put(p, ppr, "rPr", mark);
      else if (mark.length) sets.push(["rPr", {}, mark.map((x) => pen(para).el(...x)).join("")]);
      for (const r of runsOf(para)) {
        const keep = keepRun(st, r, from, to);
        if (keep.length) put(p, r, "rPr", keep);
      }
    }
    // Cấp ghi thẳng vào đoạn thắng cấp của kiểu: để lại thì đoạn vẫn là chữ thường.
    const direct = para.at("w:pPr", "w:outlineLvl");
    if (direct) p.remove(direct);
    put(p, para, "pPr", sets);
    say(where, `${quote(paraText(para), 40)} is now a level ${level} heading, ${like === undefined ? "with the look it had" : "styled like the others at that level"}`);
  }
}

/** Bảng chưa rõ hàng đầu có phải hàng tiêu đề không: người xem nói. */
export function wordTableAsks(f: OfficeFile): Array<{ where: string; text: string }> {
  const doc = f.xml(f.main)!;
  const st = new WordStyles(f);
  const { whereIs } = wordPlaces(blocksOf(doc.at("w:body") ?? doc));
  return wordTables(doc, st, whereIs).filter(({ t }) => t.data && !t.header && !t.looksHeader).map(({ where, t }) => ({ where, text: firstRowText(t) }));
}

/** Đoạn trông như tiêu đề mà chưa mang kiểu: người hiểu bài nói cấp nào. */
export function headingAsks(f: OfficeFile): Array<{ where: string; text: string }> {
  const body = f.xml(f.main)!.at("w:body");
  if (!body) return [];
  const blocks = blocksOf(body);
  const { label } = wordPlaces(blocks);
  return fakeHeadings(blocks, new WordStyles(f)).map((i) => ({ where: label.get(blocks[i]!)!, text: paraText(blocks[i]!).trim() }));
}

export const WORD_STEPS: Step[] = [
  { check: "heading", run: headings },
  { check: "spacing", run: spacing },
  { check: "table-header", run: headers },
  { check: "language", run: language },
  {
    check: "doc-title",
    run: (f, say, a) => {
      const t = a.title ?? (titleProblem(f.title) ? wordTitle(f, new WordStyles(f)) : undefined);
      if (!t || t === f.title) return;
      f.setTitle(t);
      say("properties", `title set to ${quote(t)}`);
    },
  },
];
