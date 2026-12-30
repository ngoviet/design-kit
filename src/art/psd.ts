import { deflateSync, inflateSync } from "node:zlib";
import { crc32 } from "../doc/zip.js";

/**
 * Tệp Photoshop, chỉ đọc: khổ, hệ màu, lớp chữ (chữ, phông, cỡ, màu, khuôn nét) và ảnh ghép mà Photoshop lưu sẵn. Không dựng lại lớp: máy đo đúng
 * bức hình Photoshop đã vẽ, tệp nào không lưu bức đó thì nói là chưa đo. Đặc tả: adobe.com/devnet-apps/photoshop/fileformatashtml (đọc 30/12/2026).
 */
export interface PsdText {
  /** Tên lớp. */
  layer: string;
  text: string;
  /** Khung nét chữ trên ảnh, tính bằng điểm ảnh của tệp. */
  box: { x: number; y: number; w: number; h: number };
  /** Các cỡ chữ đã nhân phép biến hình của lớp, từ nhỏ tới lớn. */
  sizes: number[];
  fonts: string[];
  colors: Array<[number, number, number]>;
  bold: boolean;
  /** Độ đục của từng điểm trong `at`, phần khung nằm trong ảnh; thiếu khi kênh đó không đọc được hay quá lớn. */
  mask?: { at: PsdText["box"]; v: Uint8Array };
}
export interface PsdFile {
  w: number;
  h: number;
  mode: string;
  depth: number;
  dpi: number;
  layers: number;
  texts: PsdText[];
  /** Lớp chữ đang tắt, hoặc nằm trong nhóm đang tắt: người xem không thấy, nên không đo. */
  hiddenTexts: number;
  /** Vì sao không có bức hình để đo; undefined là có. */
  blind?: string;
  /** Bức hình Photoshop lưu sẵn, thu nhỏ `k` lần mỗi chiều, thành PNG mang theo hồ sơ màu để trình duyệt đổi về sRGB. */
  picture(k: number): { png: Buffer; w: number; h: number };
}
/** Tệp hỏng, cụt hoặc không phải PSD: lời lỗi cho người dùng. */
export class PsdError extends Error {}

const MODES = ["Bitmap", "Grayscale", "Indexed", "RGB", "CMYK", "", "", "Multichannel", "Duotone", "Lab"];
/** Trần cho một mảng giải nén, và cho mọi khuôn nét của một tệp cộng lại: con số bịa trong tệp hỏng không được ăn hết bộ nhớ (tệp 638 KB khai 16 lớp 20.000 × 20.000 từng lấy 6,3 GB, 30/12/2026). */
const MAX_AREA = 400_000_000;
const MAX_TEXTS = 2000;
/** Khoá có độ dài 8 byte trong PSB. */
const WIDE = new Set(["LMsk", "Lr16", "Lr32", "Layr", "Mt16", "Mt32", "Mtrn", "Alph", "FMsk", "lnk2", "FEid", "FXid", "PxSD"]);

class Reader {
  constructor(readonly b: Buffer, public at = 0, readonly end = b.length) {}
  private step(n: number): number {
    const from = this.at;
    if (n < 0 || from + n > this.end) throw new PsdError("the file is cut short or damaged");
    this.at = from + n;
    return from;
  }
  u8 = (): number => this.b.readUInt8(this.step(1));
  u16 = (): number => this.b.readUInt16BE(this.step(2));
  i16 = (): number => this.b.readInt16BE(this.step(2));
  u32 = (): number => this.b.readUInt32BE(this.step(4));
  i32 = (): number => this.b.readInt32BE(this.step(4));
  f64 = (): number => this.b.readDoubleBE(this.step(8));
  /** Độ dài: 4 byte trong PSD, 8 byte trong PSB. */
  size = (wide: boolean): number => (wide ? Number(this.b.readBigUInt64BE(this.step(8))) : this.u32());
  text = (n: number): string => this.b.toString("latin1", this.step(n), this.at);
  bytes = (n: number): Buffer => this.b.subarray(this.step(n), this.at);
  sub = (n: number): Reader => new Reader(this.b, this.step(n), this.at);
}

/** Một dòng nén PackBits vào `out`; dữ liệu thừa hay thiếu thì phần còn lại để nguyên. */
function unpack(src: Buffer, out: Uint8Array): void {
  let o = 0;
  for (let i = 0; i < src.length && o < out.length; ) {
    const n = src.readInt8(i++);
    if (n >= 0) {
      const take = Math.min(n + 1, src.length - i, out.length - o);
      out.set(src.subarray(i, i + take), o);
      i += n + 1;
      o += take;
    } else if (n !== -128) {
      out.fill(src[i++] ?? 0, o, Math.min(out.length, o + 1 - n));
      o += 1 - n;
    }
  }
}

/** Từng dòng của một hay nhiều kênh liền nhau, mỗi mẫu rút về 8 bit. */
function rows(data: Buffer, method: number, w: number, h: number, channels: number, depth: number, big: boolean, each: (channel: number, y: number, row: Uint8Array) => void): void {
  const wide = depth / 8;
  const line = w * wide;
  const total = h * channels;
  const raw = new Uint8Array(line);
  const row = wide === 1 ? raw : new Uint8Array(w);
  const give = (n: number): void => {
    if (wide === 2) for (let x = 0; x < w; x++) row[x] = raw[x * 2]!;
    each(Math.floor(n / h), n % h, row);
  };
  if (method === 1) {
    const r = new Reader(data);
    const sizes = Array.from({ length: total }, () => (big ? r.u32() : r.u16()));
    sizes.forEach((n, i) => {
      raw.fill(0);
      unpack(r.bytes(n), raw);
      give(i);
    });
    return;
  }
  let flat = data;
  if (method === 2 || method === 3) {
    try {
      flat = inflateSync(data, { maxOutputLength: line * total });
    } catch {
      throw new PsdError("packed picture data does not unpack: the file is damaged");
    }
  } else if (method !== 0) throw new PsdError(`picture data is packed in an unknown way (${method})`);
  if (flat.length < line * total) throw new PsdError("the file is cut short or damaged");
  for (let n = 0; n < total; n++) {
    raw.set(flat.subarray(n * line, (n + 1) * line));
    // Nén kiểu 3 lưu hiệu với điểm đứng trước.
    if (method === 3 && wide === 1) for (let x = 1; x < line; x++) raw[x] = (raw[x]! + raw[x - 1]!) & 255;
    else if (method === 3) {
      for (let x = 2; x + 1 < line; x += 2) {
        const v = ((raw[x]! << 8) + raw[x + 1]! + (raw[x - 2]! << 8) + raw[x - 1]!) & 0xffff;
        raw[x] = v >> 8;
        raw[x + 1] = v & 255;
      }
    }
    give(n);
  }
}

type Engine = string | number | boolean | Engine[] | { [k: string]: Engine };
/** Khối "EngineData": từ điển kiểu PostScript giữ phông, cỡ, màu của từng đoạn chữ. */
export function parseEngine(b: Buffer): Engine {
  const root: Engine[] = [];
  const stack: Array<{ into: Engine[] | { [k: string]: Engine }; key?: string }> = [{ into: root }];
  const put = (v: Engine): void => {
    const top = stack.at(-1)!;
    if (Array.isArray(top.into)) top.into.push(v);
    else if (top.key !== undefined) {
      top.into[top.key] = v;
      delete top.key;
    }
  };
  for (let i = 0; i < b.length; ) {
    const c = b[i]!;
    if (c <= 32) i++;
    else if (c === 0x3c && b[i + 1] === 0x3c) {
      const v = Object.create(null) as { [k: string]: Engine };
      put(v);
      stack.push({ into: v });
      i += 2;
    } else if (c === 0x5b) {
      const v: Engine[] = [];
      put(v);
      stack.push({ into: v });
      i++;
    } else if (c === 0x5d || (c === 0x3e && b[i + 1] === 0x3e)) {
      if (stack.length > 1) stack.pop();
      i += c === 0x5d ? 1 : 2;
    } else if (c === 0x28) {
      const out: number[] = [];
      for (i++; i < b.length && b[i] !== 0x29; i++) {
        if (b[i] === 0x5c) i++;
        out.push(b[i] ?? 0);
      }
      i++;
      const s = Buffer.from(out);
      put(s[0] === 0xfe && s[1] === 0xff ? utf16(s.subarray(2)) : s.toString("latin1"));
    } else {
      let e = i + 1;
      while (e < b.length && b[e]! > 32 && ![0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x2f].includes(b[e]!)) e++;
      const word = b.toString("latin1", i, e);
      i = e;
      if (word[0] === "/") {
        const top = stack.at(-1)!;
        if (!Array.isArray(top.into)) top.key = word.slice(1);
      } else put(word === "true" ? true : word === "false" ? false : Number.isFinite(Number(word)) ? Number(word) : word);
    }
  }
  return root[0] ?? {};
}
const utf16 = (b: Buffer): string => Buffer.from(b.subarray(0, b.length & ~1)).swap16().toString("utf16le");
const dig = (e: Engine | undefined, ...path: string[]): Engine | undefined => path.reduce<Engine | undefined>((v, k) => (v && typeof v === "object" ? (v as { [k: string]: Engine })[k] : undefined), e);
const num = (e: Engine | undefined): number | undefined => (typeof e === "number" ? e : undefined);

function colourOf(e: Engine | undefined): [number, number, number] | undefined {
  const v = dig(e, "Values");
  if (!Array.isArray(v)) return undefined;
  const n = v.map((x) => Math.max(0, Math.min(1, num(x) ?? 0)));
  const byte = (x: number): number => Math.round(x * 255);
  if (n.length === 4) return [byte(n[1]!), byte(n[2]!), byte(n[3]!)];
  if (n.length === 2) return [byte(n[1]!), byte(n[1]!), byte(n[1]!)];
  if (n.length === 5) return [1, 2, 3].map((i) => byte((1 - n[i]!) * (1 - n[4]!))) as [number, number, number];
  return undefined;
}

/** Lớp chữ (khối TySh): ma trận biến hình, chữ, rồi EngineData. */
function readType(b: Buffer): Pick<PsdText, "text" | "sizes" | "fonts" | "colors" | "bold"> | undefined {
  const r = new Reader(b);
  r.u16();
  const m = Array.from({ length: 6 }, () => r.f64());
  const scale = Math.hypot(m[2]!, m[3]!);
  const mark = b.indexOf("Txt TEXT", 0, "latin1");
  if (mark < 0) return undefined;
  const t = new Reader(b, mark + 8);
  const text = utf16(t.bytes(t.u32() * 2)).replace(/\0+$/, "").replaceAll("\x03", "\n").replace(/\r\n?/g, "\n");
  const sizes = new Set<number>();
  const fonts = new Set<string>();
  const colors = new Map<string, [number, number, number]>();
  let bold = true;
  const eat = b.indexOf("EngineDatatdta", 0, "latin1");
  if (eat >= 0) {
    const d = new Reader(b, eat + 14);
    const e = parseEngine(d.bytes(d.u32()));
    const set = dig(e, "ResourceDict", "FontSet");
    const names = Array.isArray(set) ? set.map((f) => String(dig(f, "Name") ?? "")) : [];
    const base = dig(e, "ResourceDict", "StyleSheetSet");
    const normal = Array.isArray(base) ? dig(base[num(dig(e, "ResourceDict", "TheNormalStyleSheet")) ?? 0], "StyleSheetData") : undefined;
    const runs = dig(e, "EngineDict", "StyleRun", "RunArray");
    const lengths = dig(e, "EngineDict", "StyleRun", "RunLengthArray");
    let from = 0;
    (Array.isArray(runs) ? runs : []).forEach((run, i) => {
      const n = Array.isArray(lengths) ? (num(lengths[i]) ?? 0) : text.length;
      const part = text.slice(from, from + n);
      from += n;
      // Đoạn chỉ có dấu cách hay xuống dòng thường mang cỡ mặc định của Photoshop, không phải cỡ người xem thấy.
      if (!/[\p{L}\p{N}]/u.test(part)) return;
      const style = dig(run, "StyleSheet", "StyleSheetData");
      const of = (k: string): Engine | undefined => dig(style, k) ?? dig(normal, k);
      sizes.add(Math.round((num(of("FontSize")) ?? 12) * scale * 10) / 10);
      const font = names[num(of("Font")) ?? 0] ?? "";
      if (font) fonts.add(font);
      if (of("FauxBold") !== true && !/bold|black|heavy/i.test(font)) bold = false;
      const c = colourOf(of("FillColor"));
      if (c) colors.set(c.join(), c);
    });
  }
  return { text, sizes: [...sizes].sort((a, b2) => a - b2), fonts: [...fonts], colors: [...colors.values()], bold: bold && sizes.size > 0 };
}

interface Layer {
  name: string;
  box: { x: number; y: number; w: number; h: number };
  channels: Array<{ id: number; size: number }>;
  hidden: boolean;
  opacity: number;
  /** 0 lớp thường, 1 và 2 đầu nhóm, 3 cuối nhóm. */
  section: number;
  type?: Buffer;
}

function readLayers(r: Reader, big: boolean, depth: number, w: number, h: number): { count: number; texts: PsdText[]; hiddenTexts: number } {
  const n = Math.abs(r.i16());
  const layers: Layer[] = [];
  for (let i = 0; i < n; i++) {
    const [top, left, bottom, right] = [r.i32(), r.i32(), r.i32(), r.i32()];
    const channels = Array.from({ length: r.u16() }, () => ({ id: r.i16(), size: r.size(big) }));
    r.bytes(8);
    const opacity = r.u8();
    r.u8();
    const flags = r.u8();
    r.u8();
    const x = r.sub(r.u32());
    x.bytes(x.u32());
    x.bytes(x.u32());
    const len = x.u8();
    let name = x.text(len);
    x.bytes(Math.min((4 - ((len + 1) % 4)) % 4, x.end - x.at));
    const layer: Layer = { name, box: { x: left, y: top, w: right - left, h: bottom - top }, channels, hidden: (flags & 2) !== 0, opacity, section: 0 };
    while (x.at + 12 <= x.end) {
      const sig = x.text(4);
      if (sig !== "8BIM" && sig !== "8B64") break;
      const key = x.text(4);
      const size = x.size(big && WIDE.has(key));
      const data = x.bytes(Math.min(size, x.end - x.at));
      if (size % 2 && x.at < x.end) x.u8();
      if (key === "TySh") layer.type = data;
      else if ((key === "lsct" || key === "lsdk") && data.length >= 4) layer.section = data.readUInt32BE(0);
      else if (key === "luni" && data.length >= 4) name = utf16(data.subarray(4, 4 + data.readUInt32BE(0) * 2)).replace(/\0+$/, "") || name;
    }
    layer.name = name;
    layers.push(layer);
  }
  // Lớp xếp từ dưới lên; đi từ trên xuống thì đầu nhóm gặp trước các lớp con của nó.
  const groups: boolean[] = [];
  const off = new Set<Layer>();
  for (const l of [...layers].reverse()) {
    if (l.section === 3) groups.pop();
    else if (l.section === 1 || l.section === 2) groups.push(l.hidden || l.opacity === 0);
    else if (l.hidden || l.opacity === 0 || groups.includes(true)) off.add(l);
  }
  const texts: PsdText[] = [];
  let left = MAX_AREA;
  let hiddenTexts = 0;
  for (const l of layers) {
    const type = l.type && texts.length < MAX_TEXTS ? readType(l.type) : undefined;
    for (const c of l.channels) {
      const data = r.bytes(c.size);
      if (!type || off.has(l) || c.id !== -1 || l.box.w <= 0 || l.box.h <= 0 || l.box.w * l.box.h > left || c.size < 2 || (depth !== 8 && depth !== 16)) continue;
      left -= l.box.w * l.box.h;
      // Lớp chữ được phép tràn ra ngoài ảnh; phần tràn thì không ai thấy.
      const at = { x: Math.max(0, l.box.x), y: Math.max(0, l.box.y), w: 0, h: 0 };
      at.w = Math.max(0, Math.min(w, l.box.x + l.box.w) - at.x);
      at.h = Math.max(0, Math.min(h, l.box.y + l.box.h) - at.y);
      const v = new Uint8Array(at.w * at.h);
      rows(data.subarray(2), data.readUInt16BE(0), l.box.w, l.box.h, 1, depth, big, (_, y, row) => {
        const to = y + l.box.y - at.y;
        if (to >= 0 && to < at.h) v.set(row.subarray(at.x - l.box.x, at.x - l.box.x + at.w), to * at.w);
      });
      texts.push({ layer: l.name, ...type, box: l.box, mask: { at, v } });
    }
    if (!type) continue;
    if (off.has(l)) hiddenTexts++;
    else if (texts.at(-1)?.layer !== l.name || texts.at(-1)?.box !== l.box) texts.push({ layer: l.name, ...type, box: l.box });
  }
  return { count: layers.filter((l) => l.section === 0).length, texts, hiddenTexts };
}

function encodePng(rgb: Uint8Array, w: number, h: number, icc: Buffer | undefined): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, "latin1");
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const lines = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) lines.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1);
  const profile = icc ? [chunk("iCCP", Buffer.concat([Buffer.from("psd\0\0", "latin1"), deflateSync(icc)]))] : [];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), ...profile, chunk("IDAT", deflateSync(lines, { level: 1 })), chunk("IEND", Buffer.alloc(0))]);
}

export function readPsd(b: Buffer): PsdFile {
  if (b.toString("latin1", 0, 4) !== "8BPS") throw new PsdError("not a Photoshop file");
  try {
    return parse(b);
  } catch (e) {
    // Số bịa trong tệp hỏng làm Buffer hay mảng văng RangeError: với người dùng đó là cùng một chuyện.
    if (e instanceof RangeError) throw new PsdError("the file is cut short or damaged");
    throw e;
  }
}

function parse(b: Buffer): PsdFile {
  const r = new Reader(b, 4);
  const version = r.u16();
  if (version !== 1 && version !== 2) throw new PsdError(`a Photoshop file of an unknown version (${version})`);
  const big = version === 2;
  r.bytes(6);
  const channels = r.u16();
  const h = r.u32();
  const w = r.u32();
  const depth = r.u16();
  const mode = MODES[r.u16()] || "unknown";
  if (!w || !h) throw new PsdError("the file is cut short or damaged");
  r.bytes(r.u32());

  // ---- Tài nguyên: độ phân giải, hồ sơ màu, có lưu ảnh ghép hay không ----
  const res = r.sub(r.u32());
  let dpi = 72;
  let merged = true;
  let icc: Buffer | undefined;
  while (res.at + 12 <= res.end) {
    res.text(4);
    const id = res.u16();
    const len = res.u8();
    res.bytes(len + ((len + 1) % 2));
    const size = res.u32();
    const data = res.bytes(Math.min(size, res.end - res.at));
    if (size % 2 && res.at < res.end) res.u8();
    if (id === 1005 && data.length >= 4) dpi = Math.round((data.readUInt32BE(0) / 65536) * 100) / 100 || 72;
    else if (id === 1057 && data.length >= 5) merged = data[4] !== 0;
    else if (id === 1039 && data.length > 128) icc = Buffer.from(data);
  }

  // ---- Lớp ----
  let found = { count: 0, texts: [] as PsdText[], hiddenTexts: 0 };
  const all = r.sub(r.size(big));
  if (all.end - all.at > 4) {
    const info = all.sub(all.size(big));
    if (info.end - info.at > 2) found = readLayers(info, big, depth, w, h);
    if (all.end - all.at >= 4) all.bytes(all.u32());
    // Tệp 16 và 32 bit để danh sách lớp trong một khối riêng ở cuối phần này.
    while (all.at + 12 <= all.end) {
      const sig = all.text(4);
      if (sig !== "8BIM" && sig !== "8B64") break;
      const key = all.text(4);
      const size = all.size(big && WIDE.has(key));
      const data = all.sub(Math.min(size, all.end - all.at));
      all.bytes(Math.min((4 - (size % 4)) % 4, all.end - all.at));
      if ((key === "Lr16" || key === "Lr32" || key === "Layr") && data.end - data.at > 2) found = readLayers(data, big, depth, w, h);
    }
  }

  // ---- Ảnh ghép ----
  const space = mode === "RGB" ? 3 : mode === "Grayscale" ? 1 : 0;
  const body = r.at;
  const blind = !merged
    ? "the file was saved without its merged picture: in Photoshop turn on Preferences, File Handling, Maximize PSD and PSB File Compatibility and save again, or export a PNG"
    : !space
      ? `the file is ${mode}, and its colours on screen depend on a print profile this command does not apply: export a PNG or JPEG in sRGB`
      : depth !== 8 && depth !== 16
        ? `the file has ${depth} bits per channel: export a PNG or JPEG in sRGB`
        : w * h > MAX_AREA || channels < space || b.length - body < 3
          ? "the merged picture is missing or too large: export a PNG"
          : undefined;
  const profile = icc && icc.toString("latin1", 16, 20) === "RGB " && space === 3 ? icc : undefined;
  return {
    w, h, mode, depth, dpi, layers: found.count, texts: found.texts, hiddenTexts: found.hiddenTexts, ...(blind ? { blind } : {}),
    picture(k: number) {
      if (blind) throw new PsdError(blind);
      const [ow, oh] = [Math.max(1, Math.floor(w / k)), Math.max(1, Math.floor(h / k))];
      const sum = new Uint32Array(ow * oh * 3);
      const method = b.readUInt16BE(body);
      rows(b.subarray(body + 2), method, w, h, channels, depth, big, (c, y, row) => {
        const oy = Math.floor(y / k);
        if (c >= space || oy >= oh) return;
        for (let x = 0; x < ow * k; x++) sum[(oy * ow + Math.floor(x / k)) * 3 + c]! += row[x]!;
      });
      const rgb = new Uint8Array(ow * oh * 3);
      for (let i = 0; i < ow * oh; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.round(sum[i * 3 + (space === 3 ? c : 0)]! / (k * k));
      return { png: encodePng(rgb, ow, oh, profile), w: ow, h: oh };
    },
  };
}
