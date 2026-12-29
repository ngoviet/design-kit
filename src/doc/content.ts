import { createHash } from "node:crypto";
import type { OfficeFile } from "./pkg.js";
import { Book, type Cell, colName, mergedRanges, type Sheet } from "./sheet.js";
import { Deck, type Slide } from "./slides.js";
import { count, quote, snippet } from "./text.js";
import { blocksOf, onOff, runsOf, runText, wordPlaces, WordStyles } from "./word.js";
import type { XNode } from "./xml.js";

/** Nội dung của một tệp Office, bỏ hết cách trình bày: chữ theo thứ tự đọc, bảng theo lưới, và những thứ không phải chữ. Để so bản đã làm đẹp với bản gốc. */
export interface Piece {
  where: string;
  /** Slide hay vùng mà đoạn này thuộc về: chữ đổi chỗ trong cùng một slide là chuyện dàn trang. */
  area: string;
  text: string;
  /** Số thứ tự gõ tay ở đầu đoạn ("1)", "a."), và đoạn có được Word đánh số không. */
  mark: string;
  auto: boolean;
}
export interface Spot {
  r: number;
  c: number;
  text: string;
  cell?: Cell;
}
export interface Grid {
  where: string;
  area: string;
  place: (r: number, c: number) => string;
  spots: Spot[];
  /** Vị trí nằm dưới một ô gộp, và ô mang chữ của ô gộp đó. */
  covered: Map<string, string>;
  sheet?: Sheet;
}
export interface Thing {
  /** Tên gọi số ít bằng tiếng Anh, dùng thẳng trong lời báo. */
  kind: string;
  key: string;
  say: string;
  /** Mất nó thì tệp vẫn nói đủ điều cần nói: hiệu ứng, tô màu theo điều kiện. */
  soft?: true;
  /** Thêm nó cũng là đổi nội dung: slide đang hiện mà thành slide ẩn. */
  strict?: true;
}
export interface Content {
  flow: Array<Piece | Grid>;
  things: Thing[];
  book?: Book;
  /** Ảnh ở bố cục và trang chủ: dời logo từ từng slide vào đó thì không phải mất. */
  backdrop?: Set<string>;
  /** Chữ ở bố cục và trang chủ, không kể ô giữ chỗ: khoá để so, và nguyên văn. */
  lines?: Map<string, string>;
  /** Slide có số trang tự động. */
  numbered?: Set<string>;
}
export const isGrid = (x: Piece | Grid): x is Grid => "spots" in x;
export const spotKey = (r: number, c: number): string => `${r},${c}`;

/** Trường mà kết quả là chữ máy sinh, đổi theo trang giấy và ngày giờ: số trang, mục lục, tên tệp. */
const MACHINE = /^\s*(PAGE|NUMPAGES|SECTIONPAGES|SECTION|PAGEREF|TOC|DATE|TIME|SAVEDATE|PRINTDATE|FILENAME|FILESIZE|NUMWORDS|NUMCHARS|REVNUM|EDITTIME)(?![A-Z])/i;
const MARK = /^\s*((?:chương|phần|mục|điều|khoản|bước|phụ lục|chapter|section|article|part|step)\s+(?:\d{1,3}(?:\.\d{1,3})*|[ivxlc]+|\p{L})\s*[.:)]|\(?\d{1,3}(?:\.\d{1,3})*[.)/]|\(?\p{L}[.)/]|[ivx]+[.)/]|[-–—•●▪◦*+·❖➢➤✓✔►▶■□◆◇○→\u{f000}-\u{f0ff}])\s+(?=\S)/iu;
/** "- 12.500.000 đồng" đứng riêng một đoạn: có thể là số âm, nên dấu gạch không được coi là dấu đầu dòng. */
const BELOW_ZERO = /^\s*[-–—]\s+(?=\d{1,3}([.,])\d{3}(\1\d{3})*|\d{4,})[\d.,]+\s*\p{L}{0,5}\s*$/u;
/** Tách số hay dấu đầu dòng gõ tay. Dấu chấm tròn thì bỏ hẳn: đổi nó sang dấu tự động của phần mềm không mất gì. */
function piece(where: string, area: string, raw: string, auto = false): Piece {
  const m = BELOW_ZERO.test(raw) ? null : MARK.exec(raw);
  return { where, area, text: m ? raw.slice(m[0].length) : raw, mark: m && /[\p{L}\d]/u.test(m[1]!) ? m[1]! : "", auto };
}
const sha = (b: Buffer | undefined): string => createHash("sha1").update(b ?? "").digest("hex");
const byId = (f: OfficeFile, part: string, id: string | undefined): { target: string; external: boolean } | undefined => f.rels(part).find((r) => r.id === id);

/** Ảnh, biểu đồ, vật nhúng, liên kết, phim và tiếng của một phần (thân bài, một slide, hình của một trang tính). */
function shown(f: OfficeFile, part: string, where: string): Thing[] {
  const root = f.xml(part);
  if (!root) return [];
  const out: Thing[] = [];
  // Xoá khung hình mà quên quan hệ thì biểu đồ vẫn nằm trong gói, nhưng không ai thấy nó nữa: chỉ tính thứ mà trang còn trỏ tới.
  const xml = root.outer;
  const used = (id: string): boolean => xml.includes(`"${id}"`) || xml.includes(`'${id}'`);
  for (const n of root.all("a:blip", "v:imagedata")) {
    const r = byId(f, part, n.attr("r:embed") ?? n.attr("r:link") ?? n.attr("r:id"));
    if (r) out.push({ kind: "picture", key: r.external ? r.target : sha(f.bytes(r.target)), say: `${where} (${snippet(r.target.split("/").at(-1)!, 40)})` });
  }
  for (const r of f.rels(part)) {
    if (!used(r.id)) continue;
    if (/^chart(Ex)?$/.test(r.type) && !r.external) {
      out.push(chart(f, r.target, where));
      for (const t of f.xml(r.target)?.all("c:title") ?? []) {
        const text = t.all("a:t").map((x) => x.text).join("").trim();
        if (text) out.push({ kind: "chart or axis title", key: text.toLowerCase(), say: quote(text, 40) });
      }
    }
    else if (/^(oleObject|package|control)$/.test(r.type)) out.push({ kind: "embedded object", key: r.external ? r.target : sha(f.bytes(r.target)), say: where });
    // Một đoạn phim khai hai quan hệ (video, media) tới cùng một tệp.
    else if (/^(video|audio)$/.test(r.type)) out.push({ kind: `${r.type} clip`, key: r.external ? r.target : sha(f.bytes(r.target)), say: where });
  }
  for (const n of root.all("w:hyperlink", "a:hlinkClick", "s:hyperlink")) {
    const r = byId(f, part, n.attr("r:id"));
    if (r?.external) out.push({ kind: "link", key: r.target.replace(/\/$/, ""), say: snippet(r.target, 60) });
  }
  return out;
}
/** Biểu đồ là các con số của nó. Bảng tính thì so ô mà nó đọc, vì nhiều thư viện ghi lại biểu đồ mà không ghi số đã tính. */
function chart(f: OfficeFile, part: string, where: string): Thing {
  const root = f.xml(part);
  const series = root?.all("c:ser") ?? [];
  const num = (s: string): string => (s.trim() && !Number.isNaN(Number(s)) ? String(+Number(s).toPrecision(12)) : s.trim());
  const key = series.map((s) => (f.kind === "xlsx" ? s.all("c:f").map((n) => n.text.replace(/[$'\s]/g, "")) : s.all("c:v").map((n) => num(n.text))).join("¦")).sort().join("\n");
  const title = root?.all("c:title")[0]?.all("a:t").map((t) => t.text).join("").trim() || series[0]?.at("c:tx")?.all("c:v")[0]?.text;
  return { kind: "chart", key: series.length ? key : sha(f.bytes(part)), say: `${where}${title ? ` ${quote(title, 40)}` : ""}` };
}
const macros = (f: OfficeFile): Thing[] => f.names.filter((n) => /vbaProject\.bin$/i.test(n)).map((n) => ({ kind: "macro project", key: sha(f.bytes(n)), say: n }));

function wordContent(f: OfficeFile): Content {
  const st = new WordStyles(f);
  const doc = f.xml(f.main)!;
  const flow: Content["flow"] = [];
  const things: Thing[] = [];
  const nums = f.xml(f.target(f.main, { type: "numbering" }));
  /** Đoạn mang số tự động, không phải dấu chấm tròn. */
  const auto = (p: XNode): boolean => {
    const own = st.paraTag(p, "w:numPr");
    const id = own?.at("w:numId")?.attr("w:val");
    if (!id || id === "0") return false;
    const abs = nums?.each("w:num").find((n) => n.attr("w:numId") === id)?.at("w:abstractNumId")?.attr("w:val");
    // Trỏ tới một danh sách không có thật: Word không vẽ số nào.
    if (abs === undefined) return false;
    const level = own?.at("w:ilvl")?.attr("w:val") ?? "0";
    const fmt = nums?.each("w:abstractNum").find((n) => n.attr("w:abstractNumId") === abs)?.each("w:lvl").find((l) => l.attr("w:ilvl") === level)?.at("w:numFmt")?.attr("w:val");
    return !/^(bullet|none)$/.test(fmt ?? "decimal");
  };
  const field = (code: string): void => {
    const [name = "", first = ""] = code.trim().split(/\s+/);
    const web = /^HYPERLINK\s+"([a-z]+:[^"]+)"/i.exec(code.trim());
    if (web) things.push({ kind: "link", key: web[1]!.replace(/\/$/, ""), say: snippet(web[1]!, 60) });
    else if (/^TOC$/i.test(name)) things.push({ kind: "table of contents", key: "", say: "the field that builds it" });
    else if (/^(MERGEFIELD|DOCPROPERTY|DOCVARIABLE|INCLUDETEXT|INCLUDEPICTURE)$|^=/i.test(name)) things.push({ kind: "field", key: `${name} ${first}`.toUpperCase(), say: snippet(code, 40) });
    else if (/^(PAGE|NUMPAGES)$/i.test(name)) things.push({ kind: "page-number field", key: name.toUpperCase(), say: name.toUpperCase(), soft: true });
  };
  const read = (root: XNode, area: string, name: (n: XNode) => string): void => {
    const open: Array<{ code: string; on: boolean; machine: boolean }> = [];
    const hush = (): boolean => open.some((x) => !x.on || x.machine);
    const boxes: XNode[] = [];
    const words = (n: XNode): string => n.kids.map((k) => {
      switch (k.name) {
        case "w:pPr": case "w:rPr": case "mc:Fallback": case "w:del": case "w:moveFrom": case "w:softHyphen": return "";
        case "w:txbxContent": boxes.push(k); return "";
        case "w:r": return onOff(k.at("w:rPr", "w:vanish")) ? "" : words(k);
        case "w:fldChar": {
          const type = k.attr("w:fldCharType");
          const top = open.at(-1);
          if (type === "begin") open.push({ code: "", on: false, machine: false });
          else if (type === "separate" && top) Object.assign(top, { on: true, machine: MACHINE.test(top.code) });
          else if (top) {
            open.pop();
            // Liên kết và số trang bên trong mục lục là của mục lục.
            if (!hush()) field(top.code);
          }
          return "";
        }
        case "w:instrText": if (open.length) open.at(-1)!.code += k.text; return "";
        case "w:fldSimple": {
          const code = k.attr("w:instr") ?? "";
          if (!hush()) field(code);
          return MACHINE.test(code) ? "" : words(k);
        }
        case "w:t": case "m:t": return hush() ? "" : k.text;
        case "w:tab": case "w:ptab": case "w:br": case "w:cr": return " ";
        case "w:noBreakHyphen": return "-";
        case "w:sym": return hush() ? "" : String.fromCodePoint(parseInt(k.attr("w:char") ?? "", 16) || 32);
        default: return words(k);
      }
    }).join("");
    const block = (n: XNode, cell?: string[]): void => {
      for (const k of n.kids) {
        if (k.name === "w:p") {
          const raw = words(k);
          if (cell) cell.push(raw);
          else flow.push(piece(name(k), area, raw, auto(k)));
          for (const b of boxes.splice(0)) block(b);
        } else if (k.name === "w:tbl") table(k);
        else if (!/^(mc:Fallback|w:del|w:moveFrom|w:sectPr|w:tblPr|w:trPr|w:tcPr|w:sdtPr)$/.test(k.name)) block(k, cell);
      }
    };
    const table = (t: XNode): void => {
      const where = name(t);
      const g: Grid = { where, area, place: (r, c) => `${where}, row ${r + 1}, column ${c + 1}`, spots: [], covered: new Map() };
      flow.push(g);
      const above = new Map<number, string>();
      t.kids.flatMap((k) => (k.name === "w:tr" ? [k] : k.name === "w:sdt" ? (k.at("w:sdtContent")?.each("w:tr") ?? []) : [])).forEach((row, r) => {
        let c = Number(row.at("w:trPr", "w:gridBefore")?.attr("w:val") ?? 0) || 0;
        for (const cell of row.kids.flatMap((k) => (k.name === "w:tc" ? [k] : k.name === "w:sdt" ? (k.at("w:sdtContent")?.each("w:tc") ?? []) : []))) {
          const span = Number(cell.at("w:tcPr", "w:gridSpan")?.attr("w:val") ?? 1) || 1;
          const merge = cell.at("w:tcPr", "w:vMerge");
          const lines: string[] = [];
          block(cell, lines);
          const text = lines.join(" ").trim();
          const down = merge && merge.attr("w:val") !== "restart" && !text ? above.get(c) : undefined;
          const here = down ?? spotKey(r, c);
          if (merge) above.set(c, here);
          if (text) g.spots.push({ r, c, text });
          for (let i = 0; i < span; i++) if (spotKey(r, c + i) !== here) g.covered.set(spotKey(r, c + i), here);
          c += span;
        }
      });
    };
    block(root);
  };
  const body = doc.at("w:body") ?? doc;
  const { whereIs } = wordPlaces(blocksOf(body));
  read(body, "body", whereIs);
  const parts = [f.main];
  const seen = new Set<string>();
  for (const n of doc.all("w:headerReference", "w:footerReference")) {
    const part = f.target(f.main, { id: n.attr("r:id") });
    const root = f.xml(part);
    if (!part || !root || seen.has(part)) continue;
    seen.add(part);
    parts.push(part);
    const kind = n.name === "w:headerReference" ? "header" : "footer";
    read(root, kind, () => kind);
  }
  for (const [type, tag] of [["footnotes", "w:footnote"], ["endnotes", "w:endnote"]] as const) {
    const part = f.target(f.main, { type });
    // Chú thích mà trong bài không còn dấu dẫn tới nó thì người đọc không thấy.
    const cited = new Set(doc.all(`${tag}Reference`).map((n) => n.attr("w:id")));
    const list = f.xml(part)?.each(tag).filter((n) => !/separator|notice/i.test(n.attr("w:type") ?? "") && cited.has(n.attr("w:id"))) ?? [];
    if (part && list.length) parts.push(part);
    list.forEach((n, i) => read(n, type, () => `${tag.slice(2)} ${i + 1}`));
  }
  // SmartArt, chữ mờ "BẢN NHÁP" sau trang: chữ nằm ngoài các đoạn văn.
  for (const p of parts) {
    const root = f.xml(p)!;
    const area = p === f.main ? "body" : "header";
    for (const d of root.all("dgm:relIds")) for (const n of f.xml(f.target(p, { id: d.attr("r:dm") }))?.all("dgm:pt") ?? []) flow.push(piece("SmartArt", area, n.all("a:t").map((t) => t.text).join("")));
    for (const n of root.all("v:textpath")) flow.push(piece("a watermark or WordArt", area, n.attr("string") ?? ""));
  }
  // Đầu trang của trang đầu, trang chẵn thường chép lại của trang thường: mỗi dòng chữ tính một lần.
  const once = new Set<string>();
  const kept = flow.filter((x) => isGrid(x) || (x.text.trim() !== "" && (!/^(header|footer)$/.test(x.area) || (!once.has(x.area + x.text) && !!once.add(x.area + x.text)))));
  for (const p of parts) {
    things.push(...shown(f, p, p === f.main ? "in the text" : "in a header, footer or note"));
    for (const n of f.xml(p)!.all("w:ins", "w:del", "w:moveFrom", "w:moveTo")) {
      const text = n.all("w:t", "w:delText").map((t) => t.text).join("");
      if (text.trim()) things.push({ kind: "tracked change", key: `${n.name} ${text}`, say: `${/ins|To/.test(n.name) ? "inserted" : "deleted"} ${quote(text, 32)}` });
    }
    for (const n of f.xml(p)!.all("w:altChunk", "w:subDoc")) {
      const r = byId(f, p, n.attr("r:id"));
      things.push({ kind: "imported part", key: !r ? "" : r.external ? r.target : sha(f.bytes(r.target)), say: snippet(r?.target ?? "no target", 40) });
    }
    // Giá cũ gạch ngang, số mũ, chữ ẩn: xoá định dạng là đổi nghĩa.
    for (const n of f.xml(p)!.all("w:p")) {
      const runs = runsOf(n);
      const text = (yes: (r: XNode) => boolean): string => runs.filter(yes).map(runText).join("").replace(/\s+/g, " ").trim();
      const struck = text((r) => onOff(st.runTag(n, r, "w:strike")) || onOff(st.runTag(n, r, "w:dstrike")));
      if (struck) things.push({ kind: "struck-out text", key: struck, say: quote(struck, 40) });
      const raised = text((r) => /^(super|sub)script$/.test(st.runTag(n, r, "w:vertAlign")?.attr("w:val") ?? "") && !r.at("w:footnoteReference") && !r.at("w:endnoteReference"));
      if (/\d/.test(raised)) things.push({ kind: "raised or lowered figure", key: raised, say: quote(raised, 40), soft: true });
      const secret = text((r) => onOff(r.at("w:rPr", "w:vanish")));
      if (secret) things.push({ kind: "hidden text", key: secret, say: quote(secret, 40) });
    }
    // Dòng để điền tay: đoạn không chữ mà có vạch, do tab có dấu dẫn hay chỗ trống gạch chân.
    for (const n of f.xml(p)!.all("w:p")) {
      const blank = n.all("w:r").filter((r) => r.kids.some((k) => k.name === "w:tab" || (k.name === "w:t" && !!k.text)));
      const led = st.paraTag(n, "w:tabs")?.each("w:tab").some((t) => /^(dot|hyphen|underscore|heavy|middleDot)$/.test(t.attr("w:leader") ?? "")) ?? false;
      if (blank.length && !n.all("w:t").some((t) => t.text.trim()) && blank.some((r) => st.drawsBlank(n, r) || (led && r.kids.some((k) => k.name === "w:tab")))) things.push({ kind: "fill-in line", key: "", say: "a line to write on", soft: true });
    }
    for (const n of f.xml(p)!.all("w:sdtPr", "w:ffData")) {
      const kind = n.kids.find((k) => /(^|:)(checkbox|checkBox|dropDownList|comboBox|ddList|date|picture)$/.test(k.name));
      if (kind) things.push({ kind: "form control", key: kind.name.split(":").at(-1)!.toLowerCase(), say: kind.name.split(":").at(-1)! });
    }
  }
  const noted = new Set(parts.flatMap((p) => f.xml(p)!.all("w:commentReference", "w:commentRangeStart").map((n) => n.attr("w:id"))));
  for (const n of f.xml(f.target(f.main, { type: "comments" }))?.each("w:comment") ?? []) {
    if (!noted.has(n.attr("w:id"))) continue;
    const text = n.all("w:t").map((t) => t.text).join("");
    things.push({ kind: "comment", key: text.trim(), say: quote(text, 40) });
  }
  return { flow: kept, things: [...things, ...macros(f)] };
}

/** Chữ của một đoạn trên slide, bỏ số trang và ngày tự động. */
const slideText = (p: XNode): string => p.kids.map((k) => (k.name === "a:br" ? " " : k.name === "a:fld" && /^(slidenum|datetime)/i.test(k.attr("type") ?? "") ? "" : (k.at("a:t")?.text ?? k.all("m:t").map((t) => t.text).join("")))).join("");
const slideCell = (c: XNode): string => (c.at("a:txBody")?.each("a:p") ?? []).map(slideText).join(" ").trim();
function slideGrid(t: XNode, where: string, area: string): Grid {
  const g: Grid = { where, area, place: (r, c) => `${where}, row ${r + 1}, column ${c + 1}`, spots: [], covered: new Map() };
  t.each("a:tr").forEach((row, r) => row.each("a:tc").forEach((cell, c) => {
    const text = slideCell(cell);
    if (text && !/^(1|true)$/.test(cell.attr("hMerge") ?? cell.attr("vMerge") ?? "0")) g.spots.push({ r, c, text });
    const [w, h] = [Number(cell.attr("gridSpan") ?? 1), Number(cell.attr("rowSpan") ?? 1)];
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (i || j) g.covered.set(spotKey(r + i, c + j), spotKey(r, c));
  }));
  return g;
}
function slideContent(f: OfficeFile): Content {
  const flow: Content["flow"] = [];
  const things: Thing[] = [];
  const backdrop = new Set<string>();
  const lines = new Map<string, string>();
  const numbered = new Set<string>();
  for (const s of new Deck(f).slides) {
    const area = `slide ${s.n}`;
    if (/^(0|false)$/.test(s.root.attr("show") ?? "1")) things.push({ kind: "hidden slide", key: s.root.all("a:t").map((t) => t.text).join(" ").replace(/\s+/g, " ").trim(), say: area, strict: true });
    const layout = f.target(s.part, { type: "slideLayout" });
    for (const p of [layout, layout && f.target(layout, { type: "slideMaster" })]) if (p) for (const t of shown(f, p, "")) if (t.kind === "picture") backdrop.add(t.key);
    for (const p of [layout, layout && f.target(layout, { type: "slideMaster" })]) for (const sp of f.xml(p)?.all("p:sp") ?? []) if (!sp.all("p:ph").length) for (const n of sp.at("p:txBody")?.each("a:p") ?? []) {
      const text = slideText(n).trim();
      if (text) lines.set(text.toLowerCase().replace(/\s+/g, " "), text);
    }
    if (s.root.all("a:fld").some((n) => /^slidenum/i.test(n.attr("type") ?? ""))) numbered.add(area);
    for (const sh of s.shapes) {
      if (/^(1|true)$/.test(sh.props?.attr("hidden") ?? "0")) continue;
      const where = `${area} · ${sh.name}`;
      const t = sh.tag === "p:graphicFrame" ? sh.node.all("a:tbl")[0] : undefined;
      if (t) flow.push(slideGrid(t, where, area));
      else for (const p of sh.node.at("p:txBody")?.each("a:p") ?? []) flow.push(piece(where, area, slideText(p)));
      for (const p of sh.node.all("a:p")) {
        const struck = p.each("a:r").filter((r) => /^(sng|dbl)Strike$/.test(r.at("a:rPr")?.attr("strike") ?? "")).map((r) => r.at("a:t")?.text ?? "").join("").replace(/\s+/g, " ").trim();
        if (struck) things.push({ kind: "struck-out text", key: struck, say: `${quote(struck, 40)} on ${area}` });
        const raised = p.each("a:r").filter((r) => Number.parseInt(r.at("a:rPr")?.attr("baseline") ?? "0")).map((r) => r.at("a:t")?.text ?? "").join("").trim();
        if (/\d/.test(raised)) things.push({ kind: "raised or lowered figure", key: raised, say: `${quote(raised, 40)} on ${area}`, soft: true });
      }
      const smart = f.xml(f.target(s.part, { id: sh.node.all("dgm:relIds")[0]?.attr("r:dm") }));
      for (const p of smart?.all("dgm:pt") ?? []) flow.push(piece(where, area, p.all("a:t").map((x) => x.text).join("")));
    }
    flow.push(...speakerNotes(f, s));
    things.push(...shown(f, s.part, `on ${area}`));
    if (s.root.at("p:timing")?.all("p:cTn").some((n) => n.attr("presetClass"))) things.push({ kind: "animated slide", key: area, say: area, soft: true });
    for (const r of f.rels(s.part).filter((x) => x.type === "comments")) for (const n of f.xml(r.target)?.all("p:text", "a:t") ?? []) things.push({ kind: "comment", key: n.text.trim(), say: `${quote(n.text, 40)} on ${area}` });
  }
  return { flow: flow.filter((x) => isGrid(x) || x.text.trim() !== ""), things: [...things, ...macros(f)], backdrop, lines, numbered };
}
function speakerNotes(f: OfficeFile, s: Slide): Piece[] {
  const root = f.xml(f.target(s.part, { type: "notesSlide" }));
  return (root?.all("p:sp") ?? []).filter((n) => n.all("p:ph")[0]?.attr("type") === "body").flatMap((n) => n.at("p:txBody")?.each("a:p") ?? []).map((p) => piece(`slide ${s.n} · speaker notes`, `notes of slide ${s.n}`, slideText(p)));
}

function bookContent(f: OfficeFile): Content {
  const b = new Book(f);
  const things: Thing[] = [];
  const flow = b.sheets.map((s): Grid => {
    const covered = new Map<string, string>();
    for (const m of mergedRanges(s)) if ((m.r2 - m.r1 + 1) * (m.c2 - m.c1 + 1) < 20_000) for (let r = m.r1; r <= m.r2; r++) for (let c = m.c1; c <= m.c2; c++) if (r !== m.r1 || c !== m.c1) covered.set(spotKey(r, c), spotKey(m.r1, m.c1));
    const drawing = f.target(s.part, { type: "drawing" });
    if (drawing) things.push(...shown(f, drawing, `on ${s.name}`));
    things.push(...shown(f, s.part, `on ${s.name}`));
    for (const n of f.xml(f.target(s.part, { type: "comments" }))?.all("s:comment") ?? []) {
      const text = n.all("s:t").map((t) => t.text).join("");
      things.push({ kind: "comment", key: text.trim(), say: `${quote(text, 40)} on ${s.name}!${n.attr("ref") ?? ""}` });
    }
    for (const n of s.root.all("s:dataValidation")) things.push({ kind: "drop-down or entry rule", key: `${n.attr("type")} ${n.at("s:formula1")?.text ?? ""}`, say: `${s.name}!${snippet(n.attr("sqref") ?? "", 30)}` });
    const rules = s.root.all("s:cfRule").length;
    for (let i = 0; i < rules; i++) things.push({ kind: "conditional format", key: s.name, say: s.name, soft: true });
    for (const r of f.rels(s.part)) if (r.type === "pivotTable") things.push({ kind: "pivot table", key: f.xml(r.target)?.attr("name") ?? "", say: `on ${s.name}` });
    return {
      where: s.name, area: s.name, place: (r, c) => `${s.name}!${colName(c)}${r}`, covered, sheet: s,
      spots: s.cells.filter((c) => c.formula !== undefined || c.num !== undefined || c.error !== undefined || !!c.text?.trim() || c.node.attr("t") === "b").map((c) => ({ r: c.row, c: c.col, text: c.text ?? c.error ?? (c.num === undefined ? (c.node.at("s:v")?.text ?? "") : String(+c.num.toPrecision(15))), cell: c })),
    };
  });
  for (const k of b.names.keys()) if (!/^_xlnm\.|^_xlfn/i.test(k)) things.push({ kind: "defined name", key: k.split("#")[0]!, say: k.split("#")[0]! });
  return { flow, things: [...things, ...macros(f)], book: b };
}

export const contentOf = (f: OfficeFile): Content => (f.kind === "docx" ? wordContent(f) : f.kind === "pptx" ? slideContent(f) : bookContent(f));
/** "11 paragraphs, 1 table, 2 pictures": nói rõ đã so những gì. */
export function sizeOf(c: Content): string {
  const grids = c.flow.filter(isGrid);
  const kinds = new Map<string, number>();
  for (const t of c.things) kinds.set(t.kind, (kinds.get(t.kind) ?? 0) + 1);
  const pieces = c.flow.length - grids.length;
  return [...(pieces ? [count(pieces, "piece of text", "pieces of text")] : []), ...(grids.length ? [`${count(grids.reduce((a, g) => a + g.spots.length, 0), "cell")} in ${count(grids.length, c.book ? "sheet" : "table")}`] : []), ...[...kinds].map(([k, n]) => count(n, k, k === "table of contents" ? "tables of contents" : undefined))].join(", ");
}
