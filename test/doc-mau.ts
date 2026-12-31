// Dựng tệp Word, PowerPoint, Excel nhỏ bằng mã cho các test tài liệu. Không có tệp nhị phân trong repo: tệp Office thật giấu tên người, đường dẫn trong máy.
// Mỗi hàm cho một tệp SẠCH; test đổi đúng một chỗ để có tệp mang đúng một lỗi.
import { deflateSync } from "node:zlib";
import { OfficeFile } from "../src/doc/pkg.js";
import { crc32, writeZip } from "../src/doc/zip.js";

export const pack = (parts: Record<string, string | Buffer>): Buffer => writeZip([], new Map(), Object.entries(parts).map(([name, data]) => ({ name, data: Buffer.from(data as string) })));

/** Đổi một chỗ trong một phần của tệp đã dựng. Mẫu phải trúng, không thì bài thử đang chạy trên một tệp không hỏng. */
export function tweak(b: Buffer, part: string, from: string | RegExp, to: string): Buffer {
  const f = new OfficeFile(b);
  const src = f.bytes(part)!.toString("utf8");
  const next = src.replace(from, () => to);
  if (next === src) throw new Error(`${String(from)} is not in ${part}`);
  f.patch(part).replace(0, src.length, next);
  return f.save();
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const OOXML = "http://schemas.openxmlformats.org/";
const REL = `${OOXML}officeDocument/2006/relationships`;
export const rels = (list: Array<[id: string, type: string, target: string]>): string =>
  `${HEAD}<Relationships xmlns="${OOXML}package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.includes("/") ? type : `${REL}/${type}`}" Target="${target}"/>`).join("")}</Relationships>`;
const types = (list: Array<[part: string, type: string]>): string =>
  `${HEAD}<Types xmlns="${OOXML}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${list.map(([p, t]) => `<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-${t}+xml"/>`).join("")}</Types>`;
const core = (title: string): string => `${HEAD}<cp:coreProperties xmlns:cp="${OOXML}package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">${title ? `<dc:title>${title}</dc:title>` : ""}<dc:creator>Người thử</dc:creator></cp:coreProperties>`;
const rootRels = (main: string): string => rels([["rId1", "officeDocument", main], ["rId2", `${OOXML}package/2006/relationships/metadata/core-properties`, "docProps/core.xml"]]);
const themeXml = `${HEAD}<a:theme xmlns:a="${OOXML}drawingml/2006/main" name="Thử"><a:themeElements><a:clrScheme name="Thử"><a:dk1><a:srgbClr val="1C2126"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F3A5F"/></a:dk2><a:lt2><a:srgbClr val="F2F4F7"/></a:lt2>${[1, 2, 3, 4, 5, 6].map((n) => `<a:accent${n}><a:srgbClr val="1F5FA8"/></a:accent${n}>`).join("")}<a:hlink><a:srgbClr val="1F5FA8"/></a:hlink><a:folHlink><a:srgbClr val="5B3E8C"/></a:folHlink></a:clrScheme><a:fontScheme name="Thử"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Thử"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${'<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

/** Ảnh PNG một màu. */
export function png(w: number, h: number, rgb: [number, number, number] = [31, 95, 168]): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const line = Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: w }, () => Buffer.from(rgb)))]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: h }, () => line)))), chunk("IEND", Buffer.alloc(0))]);
}

// ---- Word ----
const WNS = `xmlns:w="${OOXML}wordprocessingml/2006/main" xmlns:r="${REL}" xmlns:wp="${OOXML}drawingml/2006/wordprocessingDrawing" xmlns:a="${OOXML}drawingml/2006/main" xmlns:pic="${OOXML}drawingml/2006/picture"`;
/** Một đoạn Word. `run` là thuộc tính chữ, `ppr` là thuộc tính đoạn thêm vào sau kiểu. */
export const wp = (text: string, o: { style?: string; run?: string; ppr?: string } = {}): string =>
  `<w:p>${o.style || o.ppr ? `<w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ""}${o.ppr ?? ""}</w:pPr>` : ""}${text ? `<w:r>${o.run ? `<w:rPr>${o.run}</w:rPr>` : ""}<w:t xml:space="preserve">${text}</w:t></w:r>` : ""}</w:p>`;
export const wrow = (cells: string[], o: { header?: boolean; bold?: boolean; cell?: string } = {}): string =>
  `<w:tr>${o.header ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${cells.map((c) => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/>${o.cell ?? ""}</w:tcPr>${wp(c, o.bold ? { run: "<w:b/>" } : {})}</w:tc>`).join("")}</w:tr>`;
export const wtable = (rows: string[], border = "single"): string =>
  `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="${border}" w:sz="4" w:space="0" w:color="8A94A0"/>`).join("")}</w:tblBorders></w:tblPr><w:tblGrid>${'<w:gridCol w:w="3000"/>'.repeat(3)}</w:tblGrid>${rows.join("")}</w:tbl>`;
export const HEADER_ROW = ["Tên hàng", "Số lượng", "Thành tiền"];
export const picture = (alt: string | undefined, extra = ""): string =>
  `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="952500" cy="952500"/><wp:docPr id="1" name="Ảnh 1"${alt === undefined ? "" : ` descr="${alt}"`}>${extra}</wp:docPr><a:graphic><a:graphicData uri="${OOXML}drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="anh.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId9"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="952500" cy="952500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
export const LONG = "Nồi cơm điện giữ cho cơm nóng và mềm suốt cả buổi, đủ thời gian để cả nhà về ăn mà không phải hâm lại.";
export const WORD_BODY = [
  wp("Báo giá nồi cơm điện", { style: "Title" }),
  wp("Giới thiệu", { style: "Heading1" }),
  wp(LONG),
  wp("Bảng giá", { style: "Heading2" }),
  wtable([wrow(HEADER_ROW, { header: true, bold: true }), wrow(["Nồi cơm điện 3 lít", "2", "24.800.000"]), wrow(["Lòng nồi 3 lít", "8", "6.400.000"])]),
  picture("Nồi cơm điện màu đen, mặt trước có màn hình nhỏ"),
  wp(LONG),
];
const wstyle = (id: string, name: string, o: { ppr?: string; run?: string; def?: boolean } = {}): string =>
  `<w:style w:type="paragraph"${o.def ? ' w:default="1"' : ""} w:styleId="${id}"><w:name w:val="${name}"/>${o.def ? "" : '<w:basedOn w:val="Normal"/>'}${o.ppr ? `<w:pPr>${o.ppr}</w:pPr>` : ""}${o.run ? `<w:rPr>${o.run}</w:rPr>` : ""}</w:style>`;
export const WORD_STYLES = `${HEAD}<w:styles ${WNS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${wstyle("Normal", "Normal", { def: true })}${wstyle("Title", "Title", { run: '<w:b/><w:sz w:val="40"/>' })}${[1, 2, 3].map((n) => wstyle(`Heading${n}`, `heading ${n}`, { ppr: `<w:outlineLvl w:val="${n - 1}"/>`, run: "<w:b/>" })).join("")}</w:styles>`;
export function docx(body: string[] = WORD_BODY, o: { title?: string; styles?: string; parts?: Record<string, string | Buffer> } = {}): Buffer {
  return pack({
    "[Content_Types].xml": types([["word/document.xml", "officedocument.wordprocessingml.document.main"], ["word/styles.xml", "officedocument.wordprocessingml.styles"], ["docProps/core.xml", "package.core-properties"]]),
    "_rels/.rels": rootRels("word/document.xml"),
    "docProps/core.xml": core(o.title ?? "Báo giá nồi cơm điện"),
    "word/document.xml": `${HEAD}<w:document ${WNS}><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    "word/_rels/document.xml.rels": rels([["rId1", "styles", "styles.xml"], ["rId9", "image", "media/anh.png"]]),
    "word/styles.xml": o.styles ?? WORD_STYLES,
    "word/media/anh.png": png(20, 20),
    ...o.parts,
  });
}

/** Danh sách đánh số thật: `numId` 1 là 1. 2. 3., số 2 là "Điều 1.", số 3 là dấu chấm tròn. Ghép vào `parts`. */
const lvl = (fmt: string, text: string): string => `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/></w:lvl>`;
export const NUMBERS: Record<string, string> = {
  "word/_rels/document.xml.rels": rels([["rId1", "styles", "styles.xml"], ["rId9", "image", "media/anh.png"], ["rId40", "numbering", "numbering.xml"]]),
  "word/numbering.xml": `${HEAD}<w:numbering ${WNS}>${[lvl("decimal", "%1."), lvl("decimal", "Điều %1."), lvl("bullet", "•")].map((l, i) => `<w:abstractNum w:abstractNumId="${i}">${l}</w:abstractNum>`).join("")}${[1, 2, 3].map((n) => `<w:num w:numId="${n}"><w:abstractNumId w:val="${n - 1}"/></w:num>`).join("")}</w:numbering>`,
};
export const listed = (id: number): string => `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${id}"/></w:numPr>`;

// ---- PowerPoint ----
const PNS = `xmlns:a="${OOXML}drawingml/2006/main" xmlns:r="${REL}" xmlns:p="${OOXML}presentationml/2006/main"`;
const INCH = 914_400;
const xfrm = (b: number[], tag = "a"): string => `<${tag}:xfrm><a:off x="${Math.round(b[0]! * INCH)}" y="${Math.round(b[1]! * INCH)}"/><a:ext cx="${Math.round(b[2]! * INCH)}" cy="${Math.round(b[3]! * INCH)}"/></${tag}:xfrm>`;
let shapeId = 10;
export const prun = (text: string, attrs = 'lang="vi-VN"', inner = ""): string => `<a:p><a:r><a:rPr ${attrs}>${inner}</a:rPr><a:t>${text}</a:t></a:r></a:p>`;
/** Một khung chữ. `box` tính bằng inch; `ph` là loại ô giữ chỗ. */
export const pbox = (name: string, paras: string, o: { box?: number[]; ph?: string; body?: string; sp?: string } = {}): string =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${++shapeId}" name="${name}"/><p:cNvSpPr${o.ph ? "" : ' txBox="1"'}/><p:nvPr>${o.ph ? `<p:ph ${o.ph}/>` : ""}</p:nvPr></p:nvSpPr><p:spPr>${o.box ? xfrm(o.box) : ""}${o.ph ? "" : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'}${o.sp ?? ""}</p:spPr><p:txBody>${o.body ?? "<a:bodyPr/>"}<a:lstStyle/>${paras}</p:txBody></p:sp>`;
export const ppic = (name: string, box: number[], alt: string | undefined, extra = ""): string =>
  `<p:pic><p:nvPicPr><p:cNvPr id="${++shapeId}" name="${name}"${alt === undefined ? "" : ` descr="${alt}"`}>${extra}</p:cNvPr><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
const pcell = (t: string, bold: boolean, attrs = ""): string => `<a:tc${attrs}><a:txBody><a:bodyPr/><a:lstStyle/>${prun(t, `lang="vi-VN" sz="1800"${bold ? ' b="1"' : ""}`)}</a:txBody><a:tcPr/></a:tc>`;
export const ptable = (box: number[], rows: string[][], o: { firstRow?: boolean; merge?: boolean } = {}): string =>
  `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${++shapeId}" name="Bảng"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>${xfrm(box, "p")}<a:graphic><a:graphicData uri="${OOXML}drawingml/2006/table"><a:tbl><a:tblPr${o.firstRow === false ? "" : ' firstRow="1"'}/><a:tblGrid>${rows[0]!.map(() => `<a:gridCol w="${Math.round((box[2]! * INCH) / rows[0]!.length)}"/>`).join("")}</a:tblGrid>${rows.map((r, i) => `<a:tr h="457200">${r.map((t, j) => pcell(t, i === 0, o.merge && i === 1 && j < 2 ? (j ? ' hMerge="1"' : ' gridSpan="2"') : "")).join("")}</a:tr>`).join("")}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
export const TITLE = (t: string): string => pbox("Tiêu đề", prun(t), { ph: 'type="title"' });
export const SLIDES = [
  TITLE("Giữ cơm nóng cả buổi") + pbox("Ý chính", prun("Đủ ba giờ mà mặt cơm không khô"), { box: [1, 2, 6, 1] }) + ppic("Ảnh", [8, 2, 3, 3], "Nồi cơm điện đặt cạnh tủ bếp"),
  TITLE("Ba dòng máy") + ptable([1, 2, 10, 2], [["Dòng máy", "Dung tích", "Bảo hành"], ["Nhỏ", "1 lít", "24 tháng"], ["Vừa", "3 lít", "24 tháng"]]),
];
export const LAYOUT = TITLE("Bấm để sửa tiêu đề").replace("<p:spPr>", `<p:spPr>${xfrm([1, 0.6, 11, 1])}`);
const tree = (shapes: string): string => `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld>`;
const levels = (size: number): string => `<a:lvl1pPr algn="l"><a:defRPr sz="${size}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr>`;
export function pptx(slides: string[] = SLIDES, o: { title?: string; defaultSize?: number; layout?: string; image?: Buffer; attrs?: string[]; parts?: Record<string, string | Buffer> } = {}): Buffer {
  const n = slides.map((_, i) => i + 1);
  return pack({
    "[Content_Types].xml": types([["ppt/presentation.xml", "officedocument.presentationml.presentation.main"], ["ppt/slideMasters/slideMaster1.xml", "officedocument.presentationml.slideMaster"], ["ppt/slideLayouts/slideLayout1.xml", "officedocument.presentationml.slideLayout"], ["ppt/theme/theme1.xml", "officedocument.theme"], ["docProps/core.xml", "package.core-properties"], ...n.map((i): [string, string] => [`ppt/slides/slide${i}.xml`, "officedocument.presentationml.slide"])]),
    "_rels/.rels": rootRels("ppt/presentation.xml"),
    "docProps/core.xml": core(o.title ?? "Giữ cơm nóng cả buổi"),
    "ppt/presentation.xml": `${HEAD}<p:presentation ${PNS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${n.map((i) => `<p:sldId id="${255 + i}" r:id="rId${i + 1}"/>`).join("")}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle>${levels(o.defaultSize ?? 2000)}</p:defaultTextStyle></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": rels([["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ...n.map((i): [string, string, string] => [`rId${i + 1}`, "slide", `slides/slide${i}.xml`])]),
    "ppt/slideMasters/slideMaster1.xml": `${HEAD}<p:sldMaster ${PNS}>${tree(o.layout ?? LAYOUT)}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${levels(3200)}</p:titleStyle><p:bodyStyle>${levels(2000)}</p:bodyStyle><p:otherStyle>${levels(1800)}</p:otherStyle></p:txStyles></p:sldMaster>`,
    "ppt/slideMasters/_rels/slideMaster1.xml.rels": rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "theme", "../theme/theme1.xml"]]),
    "ppt/slideLayouts/slideLayout1.xml": `${HEAD}<p:sldLayout ${PNS}>${tree(o.layout ?? LAYOUT)}</p:sldLayout>`,
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels": rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]),
    "ppt/theme/theme1.xml": themeXml,
    "ppt/media/anh.png": o.image ?? png(30, 30),
    ...Object.fromEntries(slides.flatMap((s, i) => [
      [`ppt/slides/slide${i + 1}.xml`, `${HEAD}<p:sld ${PNS}${o.attrs?.[i] ?? ""}>${tree(s)}</p:sld>`],
      [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "image", "../media/anh.png"]])],
    ])),
    ...o.parts,
  });
}

// ---- Excel ----
const SNS = `xmlns="${OOXML}spreadsheetml/2006/main" xmlns:r="${REL}"`;
/** Kiểu ô của tệp mẫu: 0 thường, 1 tiêu đề đậm có nền, 2 số có dấu nhóm, 3 ngày, 4 dạng chữ, 5 số âm chỉ tô đỏ. */
export const RED = '#,##0;[Red]#,##0';
const sheetStyles = (red: string): string =>
  `${HEAD}<styleSheet ${SNS}><numFmts count="1"><numFmt numFmtId="164" formatCode="${red.replace(/"/g, "&quot;")}"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F2"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6">${[[0, 0, 0], [0, 1, 2], [3, 0, 0], [14, 0, 0], [49, 0, 0], [164, 0, 0]].map(([n, f, l]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="0" xfId="0" applyNumberFormat="1"/>`).join("")}</cellXfs></styleSheet>`;
/** Một ô: số, chữ, hay công thức ("=SUM(C2:C4)" kèm giá trị đã tính). `s` là kiểu ô ở trên. */
export type V = number | string | { f: string; v?: number | string; s?: number; e?: boolean } | { v: number | string; s: number } | undefined;
const col = (i: number): string => String.fromCharCode(65 + i);
const xml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
export const cells = (rows: V[][]): string =>
  rows.map((r, i) => `<row r="${i + 1}">${r.map((c, j) => {
    if (c === undefined) return "";
    const ref = `r="${col(j)}${i + 1}"`;
    const o = typeof c === "object" ? c : { v: c, s: i === 0 ? 1 : 0 };
    const s = ` s="${o.s ?? 0}"`;
    if ("f" in o) return `<c ${ref}${s}${o.e ? ' t="e"' : ""}><f>${xml(o.f)}</f>${o.v === undefined ? "" : `<v>${o.v}</v>`}</c>`;
    return typeof o.v === "number" ? `<c ${ref}${s}><v>${o.v}</v></c>` : `<c ${ref}${s} t="inlineStr"><is><t>${xml(String(o.v))}</t></is></c>`;
  }).join("")}</row>`).join("");
export const SHEET: V[][] = [
  ["Ngày", "Khách", "Thành tiền"],
  [{ v: 46327, s: 3 }, "Cửa hàng A", { v: 1250000, s: 2 }],
  [{ v: 46328, s: 3 }, "Cửa hàng B", { v: 980000, s: 2 }],
  [{ v: 46329, s: 3 }, "Cửa hàng C", { v: 2100000, s: 2 }],
  [undefined, "Cộng", { f: "SUM(C2:C4)", v: 4330000, s: 2 }],
];
export interface SheetOpts {
  name?: string;
  rows?: V[][];
  /** Chèn trước và sau <sheetData>. */
  before?: string;
  after?: string;
  widths?: number[];
}
export function xlsx(sheets: SheetOpts[] = [{}], o: { title?: string; names?: string; red?: string; parts?: Record<string, string | Buffer>; sheetRels?: string } = {}): Buffer {
  const n = sheets.map((_, i) => i + 1);
  return pack({
    "[Content_Types].xml": types([["xl/workbook.xml", "officedocument.spreadsheetml.sheet.main"], ["xl/styles.xml", "officedocument.spreadsheetml.styles"], ["docProps/core.xml", "package.core-properties"], ...n.map((i): [string, string] => [`xl/worksheets/sheet${i}.xml`, "officedocument.spreadsheetml.worksheet"])]),
    "_rels/.rels": rootRels("xl/workbook.xml"),
    "docProps/core.xml": core(o.title ?? "Doanh thu tháng 11"),
    "xl/workbook.xml": `${HEAD}<workbook ${SNS}><sheets>${sheets.map((s, i) => `<sheet name="${s.name ?? "Doanh thu"}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${o.names ?? ""}</workbook>`,
    "xl/_rels/workbook.xml.rels": rels([...n.map((i): [string, string, string] => [`rId${i}`, "worksheet", `worksheets/sheet${i}.xml`]), ["rId99", "styles", "styles.xml"]]),
    "xl/styles.xml": sheetStyles(o.red ?? "#,##0;[Red]-#,##0"),
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, `${HEAD}<worksheet ${SNS}>${s.before ?? ""}${s.widths ? `<cols>${s.widths.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : '<cols><col min="1" max="3" width="16" customWidth="1"/></cols>'}<sheetData>${cells(s.rows ?? SHEET)}</sheetData>${s.after ?? ""}</worksheet>`])),
    ...(o.sheetRels ? { "xl/worksheets/_rels/sheet1.xml.rels": o.sheetRels } : {}),
    ...o.parts,
  });
}

// ---- Biểu đồ ----
export interface Ser {
  name?: string;
  labels?: string[];
  values: Array<number | undefined>;
  format?: string;
  /** Bên trong c:spPr của dãy: màu tô, viền. */
  look?: string;
  /** Bên trong c:dLbls. */
  labelled?: string;
  /** Chèn sau màu: c:dPt của từng lát. */
  points?: string;
  /** Có thì ghi địa chỉ ô và bỏ số đã tính, như nhiều thư viện làm. */
  from?: { name?: string; labels: string; values: string };
}
const fillXml = (hex: string): string => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;
export const paint = (hex: string, line = ""): string => `${fillXml(hex)}${line ? `<a:ln w="19050">${fillXml(line)}</a:ln>` : ""}`;
export const slice = (i: number, hex: string, line = ""): string => `<c:dPt><c:idx val="${i}"/><c:spPr>${paint(hex, line)}</c:spPr></c:dPt>`;
export const typed = (i: number, text: string, field = false): string => `<c:dLbl><c:idx val="${i}"/><c:tx><c:rich><a:bodyPr/><a:p>${field ? `<a:fld id="{00000000-0000-0000-0000-000000000000}" type="VALUE"><a:t>${text}</a:t></a:fld>` : `<a:r><a:t>${text}</a:t></a:r>`}</a:p></c:rich></c:tx><c:showVal val="1"/></c:dLbl>`;
const pts = (list: Array<string | number | undefined>): string => `<c:ptCount val="${list.length}"/>${list.map((v, i) => (v === undefined ? "" : `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`)).join("")}`;
const ser = (s: Ser, i: number): string => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>${s.from?.name ?? "Sheet1!$B$1"}</c:f>${s.from ? "" : `<c:strCache>${pts([s.name ?? `Dãy ${i + 1}`])}</c:strCache>`}</c:strRef></c:tx>${s.look ? `<c:spPr>${s.look}</c:spPr>` : ""}${s.points ?? ""}${s.labelled ? `<c:dLbls>${s.labelled}</c:dLbls>` : ""}<c:cat><c:strRef><c:f>${s.from?.labels ?? "Sheet1!$A$2:$A$9"}</c:f>${s.from ? "" : `<c:strCache>${pts(s.labels ?? s.values.map((_, k) => `T${k + 1}`))}</c:strCache>`}</c:strRef></c:cat><c:val><c:numRef><c:f>${s.from?.values ?? "Sheet1!$B$2:$B$9"}</c:f>${s.from ? "" : `<c:numCache><c:formatCode>${(s.format ?? "General").replace(/"/g, "&quot;")}</c:formatCode>${pts(s.values)}</c:numCache>`}</c:numRef></c:val></c:ser>`;
export interface ChartOpts {
  /** barChart, areaChart, pieChart, lineChart, doughnutChart, bar3DChart… */
  kind?: string;
  grouping?: string;
  bars?: "col" | "bar";
  scaling?: string;
  /** Con của trục ngang: c:crossesAt, c:crosses. */
  crosses?: string;
  axis?: string;
  title?: string;
  /** Thêm một nhóm nữa trên cùng trục. */
  also?: { kind: string; series: Ser[] };
  ground?: string;
}
export function chartXml(series: Ser[], o: ChartOpts = {}): string {
  const kind = o.kind ?? "barChart";
  const round = /pie|doughnut/i.test(kind);
  const group = (k: string, list: Ser[]): string => `<c:${k}>${k.startsWith("bar") ? `<c:barDir val="${o.bars ?? "col"}"/>` : ""}${/pie|doughnut/i.test(k) ? "" : `<c:grouping val="${k.startsWith("line") ? "standard" : (o.grouping ?? "clustered")}"/>`}<c:varyColors val="${round ? 1 : 0}"/>${list.map(ser).join("")}${/pie|doughnut/i.test(k) ? "" : '<c:axId val="111"/><c:axId val="222"/>'}</c:${k}>`;
  return `${HEAD}<c:chartSpace xmlns:c="${OOXML}drawingml/2006/chart" xmlns:a="${OOXML}drawingml/2006/main" xmlns:r="${REL}"><c:chart>${o.title ? `<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:r><a:t>${o.title}</a:t></a:r></a:p></c:rich></c:tx></c:title>` : ""}<c:plotArea><c:layout/>${group(kind, series)}${o.also ? group(o.also.kind, o.also.series) : ""}${round ? "" : `<c:catAx><c:axId val="111"/><c:scaling/><c:delete val="0"/><c:axPos val="b"/><c:crossAx val="222"/>${o.crosses ?? '<c:crosses val="autoZero"/>'}</c:catAx><c:valAx><c:axId val="222"/><c:scaling>${o.scaling ?? '<c:min val="0"/>'}</c:scaling>${o.axis ?? '<c:delete val="0"/>'}<c:axPos val="l"/><c:crossAx val="111"/></c:valAx>`}${o.ground ? `<c:spPr>${fillXml(o.ground)}</c:spPr>` : ""}</c:plotArea></c:chart></c:chartSpace>`;
}
const chartRef = (id: string): string => `<a:graphicData uri="${OOXML}drawingml/2006/chart"><c:chart xmlns:c="${OOXML}drawingml/2006/chart" r:id="${id}"/></a:graphicData>`;
export const chartInWord = (chart: string): Buffer =>
  docx([...WORD_BODY, `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="4000000" cy="2400000"/><wp:docPr id="77" name="Biểu đồ 1" descr="Lượng bán ba tháng"/><a:graphic>${chartRef("rId50")}</a:graphic></wp:inline></w:drawing></w:r></w:p>`], {
    parts: { "word/_rels/document.xml.rels": rels([["rId1", "styles", "styles.xml"], ["rId9", "image", "media/anh.png"], ["rId50", "chart", "charts/chart1.xml"]]), "word/charts/chart1.xml": chart },
  });
export const chartInDeck = (chart: string): Buffer =>
  pptx([TITLE("Bán ra ba tháng") + `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="90" name="Biểu đồ 1" descr="Lượng bán ba tháng"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>${xfrm([1, 2, 8, 4], "p")}<a:graphic>${chartRef("rId50")}</a:graphic></p:graphicFrame>`], {
    parts: { "ppt/slides/_rels/slide1.xml.rels": rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId50", "chart", "../charts/chart1.xml"]]), "ppt/charts/chart1.xml": chart },
  });
export const chartInSheet = (chart: string, rows?: V[][]): Buffer =>
  xlsx([{ ...(rows ? { rows } : {}), after: '<drawing r:id="rId1"/>' }], {
    sheetRels: rels([["rId1", "drawing", "../drawings/drawing1.xml"]]),
    parts: {
      "xl/drawings/drawing1.xml": `${HEAD}<xdr:wsDr xmlns:xdr="${OOXML}drawingml/2006/spreadsheetDrawing" xmlns:a="${OOXML}drawingml/2006/main" xmlns:r="${REL}"><xdr:twoCellAnchor><xdr:from><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>10</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>16</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Biểu đồ 1" descr="Doanh thu ba cửa hàng"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic>${chartRef("rId1")}</a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`,
      "xl/drawings/_rels/drawing1.xml.rels": rels([["rId1", "chart", "../charts/chart1.xml"]]),
      "xl/charts/chart1.xml": chart,
    },
  });
