// Dựng tệp Photoshop, CorelDRAW và ảnh điểm nhỏ bằng mã cho các test check-art. Chữ trong PSD là các vạch dọc: đủ để đo màu, không cần phông.
import { deflateSync } from "node:zlib";
import type { Bitmap } from "../src/image/pixels.js";
import { crc32 } from "../src/doc/zip.js";
import { pack } from "./doc-mau.js";

export type C = [number, number, number];
export interface T {
  text: string;
  box: { x: number; y: number; w: number; h: number };
  /** Một màu, hay nhiều màu chia đều bề ngang. */
  colors: C[];
  size: number;
  scale?: number;
  font?: string;
  /** Cỡ riêng của từng đoạn, cùng số với `colors`. */
  sizes?: number[];
  hidden?: boolean;
  /** Nằm trong nhóm này. */
  group?: string;
  noMask?: boolean;
}
export interface P {
  w: number;
  h: number;
  bg: C | ((x: number, y: number) => C);
  texts?: T[];
  hiddenGroups?: string[];
  /** Khoá của khối chia nhóm: nhóm lồng sâu dùng "lsdk". */
  divider?: "lsct" | "lsdk";
  merged?: boolean;
  mode?: number;
  depth?: 8 | 16 | 32;
  dpi?: number;
  big?: boolean;
  method?: 0 | 1 | 2 | 3;
}

const u16 = (n: number): Buffer => { const b = Buffer.alloc(2); b.writeUInt16BE(n & 0xffff); return b; };
const u32 = (n: number): Buffer => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const f64 = (n: number): Buffer => { const b = Buffer.alloc(8); b.writeDoubleBE(n); return b; };
const wide = (s: string): Buffer => Buffer.from(s, "utf16le").swap16();
const ascii = (s: string): Buffer => Buffer.from(s, "latin1");
const even = (b: Buffer): Buffer => (b.length % 2 ? Buffer.concat([b, Buffer.alloc(1)]) : b);

/** Nét của vạch: vạch rộng 6 điểm cách nhau 8 điểm, hai mép nửa đục như chữ khử răng cưa. */
export const stroke = (x: number): number => (x % 14 < 6 ? (x % 14 === 0 || x % 14 === 5 ? 128 : 255) : 0);

/** Các dòng của một hay nhiều kênh, nén theo kiểu đã chọn. */
function pressed(lines: Buffer[], method: number, big: boolean, depth: number): Buffer {
  if (method === 0) return Buffer.concat(lines);
  if (method === 1) {
    const rows = lines.map((l) => {
      const out: Buffer[] = [];
      for (let i = 0; i < l.length; ) {
        let n = 1;
        while (n < 128 && i + n < l.length && l[i + n] === l[i]) n++;
        if (n > 2) {
          out.push(Buffer.from([257 - n, l[i]!]));
          i += n;
        } else {
          const from = i;
          while (i < l.length && i - from < 128 && !(l[i] === l[i + 1] && l[i] === l[i + 2])) i++;
          out.push(Buffer.from([i - from - 1]), l.subarray(from, i));
        }
      }
      return Buffer.concat(out);
    });
    return Buffer.concat([...rows.map((r) => (big ? u32(r.length) : u16(r.length))), ...rows]);
  }
  if (method === 2) return deflateSync(Buffer.concat(lines));
  return deflateSync(Buffer.concat(lines.map((l) => {
    const o = Buffer.alloc(l.length);
    if (depth === 8) for (let i = 0; i < l.length; i++) o[i] = (l[i]! - (i ? l[i - 1]! : 0)) & 255;
    else for (let i = 0; i < l.length; i += 2) o.writeUInt16BE((l.readUInt16BE(i) - (i ? l.readUInt16BE(i - 2) : 0)) & 0xffff, i);
    return o;
  })));
}

function engine(t: T): Buffer {
  const string = (s: string): Buffer => Buffer.concat([ascii("("), Buffer.from([...Buffer.concat([Buffer.from([0xfe, 0xff]), wide(s)])].flatMap((c) => ([0x28, 0x29, 0x5c].includes(c) ? [0x5c, c] : [c]))), ascii(")")]);
  const each = Math.ceil(t.text.length / t.colors.length);
  const runs = t.colors.map((c, i) => `<< /StyleSheet << /StyleSheetData << /Font 1 /FontSize ${t.sizes?.[i] ?? t.size}.0 /FillColor << /Type 1 /Values [ 1.0 ${c.map((v) => (v / 255).toFixed(5)).join(" ")} ] >> >> >> >>`).join(" ");
  // Đoạn cuối chỉ là dấu xuống dòng, mang cỡ mặc định: Photoshop luôn ghi như vậy, và nó không phải chữ người xem thấy.
  return Buffer.concat([
    ascii("\n\n<<\n /EngineDict << /Editor << /Text "), string(`${t.text}\r`), ascii(` >> /StyleRun << /RunArray [ ${runs} << /StyleSheet << /StyleSheetData << /Font 0 /FontSize 3.0 >> >> >> ] /RunLengthArray [ ${t.colors.map(() => each).join(" ")} 1 ] >> >>\n /ResourceDict << /FontSet [ << /Name `),
    string("AdobeInvisFont"), ascii(" /Script 0 >> << /Name "), string(t.font ?? "Arial-BoldMT"), ascii(" /Script 0 >> ] /TheNormalStyleSheet 0 /StyleSheetSet [ << /Name "), string("Normal (RGB)"), ascii(" /StyleSheetData << /Font 0 /FontSize 12.0 >> >> ] >>\n>>"),
  ]);
}

export function psd(p: P): Buffer {
  const { w, h, depth = 8, big = false, method = 1, mode = 3 } = p;
  const size = (n: number): Buffer => (big ? Buffer.concat([u32(0), u32(n)]) : u32(n));
  const texts = p.texts ?? [];
  const at = (x: number, y: number): C => {
    let c = typeof p.bg === "function" ? p.bg(x, y) : p.bg;
    for (const t of texts) {
      if (t.hidden || p.hiddenGroups?.includes(t.group ?? "")) continue;
      const [dx, dy] = [x - t.box.x, y - t.box.y];
      if (dx < 0 || dy < 0 || dx >= t.box.w || dy >= t.box.h) continue;
      const a = stroke(dx) / 255;
      const ink = t.colors[Math.min(t.colors.length - 1, Math.floor((dx / t.box.w) * t.colors.length))]!;
      c = c.map((v, i) => Math.round(v * (1 - a) + ink[i]! * a)) as C;
    }
    return c;
  };
  const sample = (v: number): Buffer => (depth === 8 ? Buffer.from([v]) : u16(v * 257));
  const row = (n: number, f: (x: number) => number): Buffer => Buffer.concat(Array.from({ length: n }, (_, x) => sample(f(x))));
  const block = (key: string, data: Buffer): Buffer => Buffer.concat([ascii("8BIM"), ascii(key), u32(even(data).length), even(data)]);

  const layers: Array<{ head: Buffer; body: Buffer }> = [];
  const layer = (name: string, box: T["box"], hidden: boolean, extra: Buffer[], channels: Array<{ id: number; lines: Buffer[] }>): void => {
    const data = channels.map((c) => ({ id: c.id, b: Buffer.concat([u16(method), pressed(c.lines, method, big, depth)]) }));
    const label = ascii(name.normalize("NFD").replace(/[^ -~]/g, ""));
    const padded = Buffer.concat([Buffer.from([label.length]), label]);
    const more = Buffer.concat([u32(0), u32(0), padded, Buffer.alloc((4 - (padded.length % 4)) % 4), block("luni", Buffer.concat([u32(name.length), wide(name)])), ...extra]);
    layers.push({
      head: Buffer.concat([u32(box.y), u32(box.x), u32(box.y + box.h), u32(box.x + box.w), u16(data.length), ...data.flatMap((c) => [u16(c.id), size(c.b.length)]), ascii("8BIMnorm"), Buffer.from([255, 0, hidden ? 2 : 0, 0]), u32(more.length), more]),
      body: Buffer.concat(data.map((c) => c.b)),
    });
  };
  const none = { x: 0, y: 0, w: 0, h: 0 };
  const text = (t: T): void => {
    const type = Buffer.concat([
      u16(1), ...[1, 0, 0, t.scale ?? 1, t.box.x, t.box.y].map(f64), u16(50), u32(16), u32(1), u16(0), u32(0), ascii("TxLr"), u32(2),
      u32(0), ascii("Txt TEXT"), u32(t.text.length + 1), wide(t.text.replace(/\n/g, "\r")), u16(0), u32(10), ascii("EngineDatatdta"), u32(engine(t).length), engine(t),
    ]);
    const lines = Array.from({ length: t.box.h }, () => row(t.box.w, stroke));
    layer(t.text.slice(0, 20), t.box, !!t.hidden, [block("TySh", type)], t.noMask ? [] : [{ id: -1, lines }, ...[0, 1, 2].map((id) => ({ id, lines: lines.map((l) => Buffer.alloc(l.length, 90)) }))]);
  };
  const groups = [...new Set(texts.map((t) => t.group).filter((g) => g !== undefined))];
  for (const t of texts.filter((x) => x.group === undefined)) text(t);
  for (const g of groups) {
    layer("</Layer group>", none, false, [block(p.divider ?? "lsct", u32(3))], []);
    for (const t of texts.filter((x) => x.group === g)) text(t);
    layer(g, none, !!p.hiddenGroups?.includes(g), [block(p.divider ?? "lsct", u32(1))], []);
  }
  const info = even(Buffer.concat([u16(layers.length), ...layers.map((l) => l.head), ...layers.map((l) => l.body)]));
  const section = depth === 8
    ? Buffer.concat([size(layers.length ? info.length : 0), layers.length ? info : Buffer.alloc(0), u32(0)])
    : Buffer.concat([size(0), u32(0), ascii("8BIM"), ascii(depth === 16 ? "Lr16" : "Lr32"), size(info.length), info, Buffer.alloc((4 - (info.length % 4)) % 4)]);

  const resource = (id: number, data: Buffer): Buffer => Buffer.concat([ascii("8BIM"), u16(id), u16(0), u32(data.length), even(data)]);
  const res = Buffer.concat([resource(1005, Buffer.concat([u32((p.dpi ?? 72) * 65536), u16(1), u16(1), u32((p.dpi ?? 72) * 65536), u16(1), u16(1)])), resource(1057, Buffer.concat([u32(1), Buffer.from([p.merged === false ? 0 : 1]), u32(0), u32(0), u32(1)]))]);
  const channels = mode === 1 ? 1 : mode === 4 ? 4 : 3;
  const picture = Array.from({ length: channels }, (_, c) => Array.from({ length: h }, (_2, y) => row(w, (x) => at(x, y)[Math.min(c, 2)]!))).flat();
  return Buffer.concat([ascii("8BPS"), u16(big ? 2 : 1), Buffer.alloc(6), u16(channels), u32(h), u32(w), u16(depth), u16(mode), u32(0), u32(res.length), res, size(section.length), section, u16(method), pressed(picture, method, big, depth)]);
}

/** Ảnh điểm trong bộ nhớ, tô theo hàm. */
export function bitmap(w: number, h: number, at: (x: number, y: number) => C): Bitmap {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...at(x, y), 255], (y * w + x) * 4);
  return { w, h, data };
}

/** PNG 8 bit, có hay không có kênh trong suốt. */
export function pngOf(w: number, h: number, at: (x: number, y: number) => number[], alpha = false): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([ascii(type), data]);
    return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
  };
  const lines = Array.from({ length: h }, (_, y) => Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, (_2, x) => at(x, y)).flat())]));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", Buffer.concat([u32(w), u32(h), Buffer.from([8, alpha ? 6 : 2, 0, 0, 0])])), chunk("IDAT", deflateSync(Buffer.concat(lines))), chunk("IEND", Buffer.alloc(0))]);
}

const RDF = 'xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:i="http://namespace.corel.com/cdr/metadata/1.0/fileinfo/" xmlns:c="http://namespace.corel.com/cdr/metadata/1.0/"';
/** Gói CorelDRAW tối thiểu: chỉ các phần mà kit đọc. */
export const cdr = (o: { fonts?: string[]; texts?: string[]; links?: string[]; type?: string } = {}): Buffer =>
  pack({
    mimetype: o.type ?? "application/x-vnd.corel.zcf.draw.document+zip",
    "META-INF/metadata.xml": `<?xml version="1.0" encoding="UTF-8"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF ${RDF}><rdf:Description><c:ProductName>CorelDRAW 2020</c:ProductName><i:FontsUsed><rdf:Bag>${(o.fonts ?? ["Arial"]).map((f) => `<rdf:li>${f}</rdf:li>`).join("")}</rdf:Bag></i:FontsUsed><i:NumPages>2</i:NumPages><i:PageDimensions>210 x 297 mm</i:PageDimensions><i:BitmapInfo><i:LinkPaths><rdf:Bag>${(o.links ?? []).map((f) => `<rdf:li>${f}</rdf:li>`).join("")}</rdf:Bag></i:LinkPaths></i:BitmapInfo></rdf:Description></rdf:RDF></x:xmpmeta>`,
    "META-INF/textinfo.xml": `<?xml version="1.0" encoding="UTF-8"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF ${RDF}><rdf:Description xmlns="http://namespace.corel.com/Cdr/metadata">${(o.texts ?? ["Nồi cơm điện &amp; chảo"]).map((t) => `<TextStream><TextRun break="para">${t}</TextRun></TextStream>`).join("")}</rdf:Description></rdf:RDF></x:xmpmeta>`,
    "previews/page1.png": pngOf(8, 8, () => [200, 30, 30]),
  });

export interface Sheet {
  w: number;
  h: number;
  /** Lệnh vẽ PDF, toạ độ gốc ở góc dưới trái. */
  draw: string;
  userUnit?: number;
  /** Ảnh xám vuông mấy điểm mỗi cạnh, gọi bằng "/Im Do". */
  picture?: number;
}
/** PDF viết tay, phông Helvetica: có những thứ trình duyệt không xuất ra được, như chữ ẩn, chữ xoay, UserUnit, mỗi trang một khổ. */
export function pdfOf(pages: Sheet[]): Buffer {
  const objects: string[] = ["<</Type/Catalog/Pages 2 0 R>>", `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 3} 0 R`).join(" ")}]>>`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"];
  for (const [i, p] of pages.entries()) {
    const n = 4 + i * 3;
    const px = p.picture ?? 1;
    objects.push(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${p.w} ${p.h}]${p.userUnit ? `/UserUnit ${p.userUnit}` : ""}/Resources<</Font<</F 3 0 R>>/XObject<</Im ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`,
      `<</Length ${p.draw.length}>>stream\n${p.draw}\nendstream`,
      `<</Type/XObject/Subtype/Image/Width ${px}/Height ${px}/ColorSpace/DeviceGray/BitsPerComponent 8/Length ${px * px}>>stream\n${"\x90".repeat(px * px)}\nendstream`,
    );
  }
  let out = "%PDF-1.7\n";
  const at = objects.map((o, i) => {
    const from = out.length;
    out += `${i + 1} 0 obj${o}endobj\n`;
    return from;
  });
  const table = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`;
  return ascii(out);
}
/** Một dòng chữ trong PDF viết tay. `mode`: 0 tô, 2 tô và viền, 3 ẩn. `turn`: độ nghiêng. */
export const line = (text: string, x: number, y: number, pt: number, ink: string, o: { mode?: number; turn?: number; more?: string } = {}): string => {
  const a = ((o.turn ?? 0) * Math.PI) / 180;
  return `q ${ink} rg ${o.more ?? ""} BT /F ${pt} Tf ${o.mode ?? 0} Tr ${[Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)].map((v) => v.toFixed(5)).join(" ")} ${x} ${y} Tm (${text}) Tj ET Q\n`;
};
/** Hình chữ nhật tô màu. */
export const block = (x: number, y: number, w: number, h: number, ink: string): string => `${ink} rg ${x} ${y} ${w} ${h} re f\n`;

/** Mã QR mức M của "https://github.com/ngoviet/design-kit", do thư viện `qrcode` 1.5.4 (một thư viện khác bộ đọc) sinh ra và chép lại ở đây. */
export const QR_REPO = [
  "#######.......#.#..##.#######",
  "#.....#...#.#.####..#.#.....#",
  "#.###.#.#...#..#..###.#.###.#",
  "#.###.#.#####....#.#..#.###.#",
  "#.###.#.##..##..#####.#.###.#",
  "#.....#.#########.#.#.#.....#",
  "#######.#.#.#.#.#.#.#.#######",
  "........#.####.....##........",
  "#.#####....#..#..#....#####..",
  "...#...##...#...#.###.###...#",
  "#.#..###...#...##.......#....",
  "#...##.#..#...###..##....#.#.",
  "..#...#....##....#.#.....##..",
  "#..##..#.....##....######...#",
  "..#..###.#.#####....##..###..",
  ".##.#..##...##..#.#######..#.",
  "..#.#######.#.#..###.#.#.##..",
  "##.#......#.....####.####.#.#",
  "#.###.##.#.#...###..#.###.#..",
  "#..##...###.#.#.#...###....#.",
  "#..#.##.###....#.#.######.###",
  "........##..###.#.#.#...#####",
  "#######..##..####..##.#.###..",
  "#.....#.##..##.#..###...#....",
  "#.###.#.#####.#..#..#####.#..",
  "#.###.#.###.#...#.###....####",
  "#.###.#.#.#.##.##..#########.",
  "#.....#.....#.#.....##.#.#.#.",
  "#######.######.###.#..###.#..",
];
export const plain = (w: number, h: number, bg: C): Bitmap => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...bg, 255], i);
  return { w, h, data };
};
export function fill(bm: Bitmap, x: number, y: number, w: number, h: number, c: C): void {
  for (let v = Math.max(0, Math.round(y)); v < Math.min(bm.h, Math.round(y + h)); v++) for (let u = Math.max(0, Math.round(x)); u < Math.min(bm.w, Math.round(x + w)); u++) bm.data.set([...c, 255], (v * bm.w + u) * 4);
}
/** Vẽ một ma trận ô ("#" là ô đậm), mỗi ô `cell` điểm. `light` để trống thì ô sáng là nền có sẵn. */
export function cells(bm: Bitmap, rows: string[], x: number, y: number, cell: number, dark: C, light?: C): void {
  if (light) fill(bm, x, y, rows[0]!.length * cell, rows.length * cell, light);
  rows.forEach((r, j) => [...r].forEach((ch, i) => ch === "#" && fill(bm, x + i * cell, y + j * cell, cell, cell, dark)));
}
