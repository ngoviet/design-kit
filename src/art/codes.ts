import type { ReadResult } from "zxing-wasm/reader";
import { type DocFinding, placeholderIn, quote } from "../doc/text.js";
import { type Bitmap, LIN, median, toHex } from "../image/pixels.js";
import type { Box, RGB } from "./ink.js";
import type { ArtMark, ArtRow } from "./sheet.js";
import { decode } from "./zxing.js";

/**
 * Mã QR và mã vạch trong một bức hình: tìm, đọc, rồi đo trên chính các ô của nó. Ngưỡng và nguồn: docs/tieu-chi-tai-lieu-va-hinh.md, mục 4.
 * Nội dung mã chỉ được đọc, không bao giờ được mở: địa chỉ trong mã là của người lạ.
 */
type P = { x: number; y: number };
export interface Code {
  format: string;
  text: string;
  /** Bốn góc theo chiều của mã: trên trái, trên phải, dưới phải, dưới trái. */
  at: [P, P, P, P];
  box: Box;
  /** Bộ đọc không giải được, dù hình đúng là một mã QR. */
  broken?: true;
  inverted: boolean;
  /** Phần sửa lỗi chưa phải dùng tới, 0 đến 1. Chỉ mã hai chiều có. */
  spare?: number;
  level?: string;
  cells?: { n: number; dark: (x: number, y: number) => boolean };
  /** Mã tìm thấy trên một mảnh cắt ở cỡ thật của ảnh lớn: `at` tính trên mảnh đó, `k` là số điểm của bức hình cho một điểm của mảnh. */
  from?: { bm: Bitmap; k: number };
}
/** Số đo của một mã, tính bằng ô. */
export interface CodeSize {
  /** Cạnh một ô, tính bằng điểm ảnh của bức hình. */
  cell: number;
  /** Phần trống quanh mã, mỗi phía bao nhiêu ô, tới tối đa số ô cần có. "edge" là hết hình trước khi gặp mực. */
  quiet: Array<{ side: string; cells: number; need: number; edge: boolean }>;
  dark: RGB;
  light: RGB;
  /** Chênh lệch độ phản xạ giữa ô sáng và ô đậm, 0 đến 1; và riêng dưới ánh sáng đỏ. */
  contrast: number;
  red: number;
}

const NAMES: Record<string, string> = { QRCode: "QR code", MicroQRCode: "Micro QR code", RMQRCode: "rMQR code", DataMatrix: "Data Matrix", Aztec: "Aztec code", PDF417: "PDF417 code", EAN13: "EAN-13 barcode", EAN8: "EAN-8 barcode", UPCA: "UPC-A barcode", UPCE: "UPC-E barcode", Code128: "Code 128 barcode", Code39: "Code 39 barcode", ITF: "ITF barcode", ITF14: "ITF-14 barcode" };
export const nameOf = (format: string): string => NAMES[format] ?? `${format} code`;
const around = (at: P[]): Box => {
  const [x, y] = [Math.min(...at.map((p) => p.x)), Math.min(...at.map((p) => p.y))];
  return { x, y, w: Math.max(1, Math.max(...at.map((p) => p.x)) - x), h: Math.max(1, Math.max(...at.map((p) => p.y)) - y) };
};

/** Ba ô vuông định vị của mã QR, mỗi ô bảy hàng: khung đậm, khung sáng, lõi đậm. */
const FINDER = ["1111111", "1000001", "1011101", "1011101", "1011101", "1000001", "1111111"];
/**
 * Phần ô khớp với ba ô vuông định vị. Hoa văn, chữ, thẻ trong giao diện hay làm bộ đọc tưởng là mã QR hỏng (11 lần trên 580 ảnh chụp không có mã,
 * 31/12/2026), nên mã không giải được chỉ tính là mã khi cả ba ô vuông có mặt.
 */
export function finders(n: number, dark: (x: number, y: number) => boolean): number {
  let worst = 1;
  for (const [x0, y0] of [[0, 0], [n - 7, 0], [0, n - 7]] as const) {
    let ok = 0;
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (dark(x0 + x, y0 + y) === (FINDER[y]![x] === "1")) ok++;
    worst = Math.min(worst, ok / 49);
  }
  return worst;
}

function codeOf(r: ReadResult): Code | undefined {
  const at: Code["at"] = [r.position.topLeft, r.position.topRight, r.position.bottomRight, r.position.bottomLeft];
  const s = r.symbol;
  const cells = s && s.width >= 10 && s.width === s.height && s.data.length >= s.width * s.height ? { n: s.width, dark: (x: number, y: number): boolean => s.data[y * s.width + x]! < 128 } : undefined;
  if (!r.isValid && !(r.format === "QRCode" && cells && cells.n >= 21 && finders(cells.n, cells.dark) >= 0.85)) return undefined;
  let extra: { UEC?: unknown; ECLevel?: unknown } = {};
  try {
    extra = JSON.parse(r.extra || "{}") as typeof extra;
  } catch {
    // Phần thêm của thư viện: thiếu thì chỉ mất số ô sửa lỗi còn dư.
  }
  return {
    format: r.format, text: r.isValid ? r.text : "", at, box: around(at), inverted: r.isInverted, ...(r.isValid ? {} : { broken: true as const }),
    ...(typeof extra.UEC === "number" ? { spare: extra.UEC } : {}), ...(typeof extra.ECLevel === "string" ? { level: extra.ECLevel } : {}), ...(cells ? { cells } : {}),
  };
}

const share = (a: Box, b: Box): number => {
  const [w, h] = [Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)];
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0;
};
export const overlaps = (a: Box, b: Box): boolean => share(a, b) > 0.3;

/**
 * Mã nhạt trên tấm trắng đặt giữa nền đậm: bộ đọc không thấy gì cả (ô #c8c8c8 trên trắng, 31/12/2026), và cổng sẽ im lặng cho qua đúng cái mã khó quét nhất.
 * Kéo từng khoảng độ sáng ra hết cỡ rồi tìm lại; hai khoảng liền nhau chồng lên nhau 16 mức để cặp màu nào cũng nằm gọn trong một khoảng. Khoảng cuối kéo
 * mạnh gấp đôi: màu nhạt trên giấy trắng là kiểu hay gặp nhất.
 */
const FAINT = [[0, 4], [48, 4], [96, 4], [144, 4], [192, 4], [224, 8]] as const;
/** Mọi mã trong hình. Mã đọc được đứng trước; mã hỏng nằm đè lên một mã đọc được là cùng một mã đọc hai lần. */
export async function findCodes(bm: Bitmap): Promise<Code[]> {
  const options = { returnErrors: true, textMode: "Plain", tryHarder: true } as const;
  const all = (await decode(bm, options)).flatMap((r) => codeOf(r) ?? []);
  const light = new Uint8Array(bm.w * bm.h);
  for (let i = 0; i < light.length; i++) light[i] = (bm.data[i * 4]! * 306 + bm.data[i * 4 + 1]! * 601 + bm.data[i * 4 + 2]! * 117 + 512) >> 10;
  const copy: Bitmap = { w: bm.w, h: bm.h, data: new Uint8ClampedArray(light.length * 4).fill(255) };
  for (const [from, gain] of FAINT) {
    for (let i = 0; i < light.length; i++) copy.data[i * 4] = copy.data[i * 4 + 1] = copy.data[i * 4 + 2] = (light[i]! - from) * gain;
    // Chỉ nhận mã đọc được: kéo tương phản làm hoa văn nào cũng gắt lên, và "mã hỏng" lúc đó không còn nói lên gì.
    all.push(...(await decode(copy, options)).flatMap((r) => (r.isValid ? (codeOf(r) ?? []) : [])));
  }
  const out: Code[] = [];
  for (const c of all.sort((a, b) => Number(a.broken ?? 0) - Number(b.broken ?? 0))) if (!out.some((o) => overlaps(o.box, c.box))) out.push(c);
  return out;
}

/** Tìm trên một mảnh cắt ở cỡ thật, trả về chỗ đứng trên bức hình đã thu nhỏ. `x`, `y` là góc của mảnh, tính trên bức hình. */
export async function findInCut(cut: Bitmap, x: number, y: number, k: number): Promise<Code[]> {
  return (await findCodes(cut)).map((c) => ({ ...c, box: { x: x + c.box.x * k, y: y + c.box.y * k, w: c.box.w * k, h: c.box.h * k }, from: { bm: cut, k } }));
}

/** Phép chiếu từ ô vuông đơn vị sang bốn góc của mã: mã nghiêng hay chụp xéo vẫn tới đúng ô. */
function project([a, b, c, d]: Code["at"]): (u: number, v: number) => P {
  const [dx1, dx2, sx] = [b.x - c.x, d.x - c.x, a.x - b.x + c.x - d.x];
  const [dy1, dy2, sy] = [b.y - c.y, d.y - c.y, a.y - b.y + c.y - d.y];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = det ? (sx * dy2 - dx2 * sy) / det : 0;
  const h = det ? (dx1 * sy - sx * dy1) / det : 0;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return { x: ((b.x - a.x + g * b.x) * u + (d.x - a.x + h * d.x) * v + a.x) / w, y: ((b.y - a.y + g * b.y) * u + (d.y - a.y + h * d.y) * v + a.y) / w };
  };
}

/** Bề ngang của EAN-13 là 95 vạch đơn vị; phần trống trái 11, phải 7. */
const EAN13 = { wide: 95, left: 11, right: 7 };
const QUIET = 4;

export function measureCode(bm: Bitmap, c: Code): CodeSize | undefined {
  const ean = c.format === "EAN13";
  const n = ean ? EAN13.wide : c.format === "QRCode" ? c.cells?.n : undefined;
  if (!n) return undefined;
  const side = (p: P, q: P): number => Math.hypot(p.x - q.x, p.y - q.y);
  // Với mã vạch, bộ đọc trả về điểm ảnh cuối cùng của vạch cuối chứ không phải mép ngoài của nó.
  const past = (p: P, q: P): P => ({ x: q.x + (q.x - p.x) / Math.max(1, side(p, q)), y: q.y + (q.y - p.y) / Math.max(1, side(p, q)) });
  const at: Code["at"] = ean ? [c.at[0], past(c.at[0], c.at[1]), past(c.at[3], c.at[2]), c.at[3]] : c.at;
  const to = project(at);
  const cell = (ean ? side(at[0], at[1]) : (side(c.at[0], c.at[1]) + side(c.at[1], c.at[2]) + side(c.at[2], c.at[3]) + side(c.at[3], c.at[0])) / 4) / n;
  if (!(cell > 0)) return undefined;
  const pixel = (p: P): RGB | undefined => {
    const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
    if (x < 0 || y < 0 || x >= bm.w || y >= bm.h) return undefined;
    const i = (y * bm.w + x) * 4;
    return [bm.data[i]!, bm.data[i + 1]!, bm.data[i + 2]!];
  };
  const shine = ([r, g, b]: RGB): number => 0.2126 * LIN[r]! + 0.7152 * LIN[g]! + 0.0722 * LIN[b]!;
  // Màu của ô đậm và ô sáng: trung vị ở giữa ô, nên logo nằm giữa mã không kéo lệch được.
  const [dark, light]: [RGB[], RGB[]] = [[], []];
  if (ean) {
    for (let i = 0; i < n * 8; i++) {
      const q = pixel(to((i + 0.5) / (n * 8), 0.5));
      if (q) dark.push(q);
    }
    dark.sort((p, q) => shine(p) - shine(q));
    light.push(...dark.splice(dark.length >> 1));
  } else for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const q = pixel(to((x + 0.5) / n, (y + 0.5) / n));
    if (q) (c.cells!.dark(x, y) ? dark : light).push(q);
  }
  if (!dark.length || !light.length) return undefined;
  const mid = (all: RGB[]): RGB => [0, 1, 2].map((k) => Math.round(median(all.map((q) => q[k]!)))) as RGB;
  const [d, l] = [mid(dark), mid(light)];
  const gap = shine(l) - shine(d);
  // Phần trống: đi ra ngoài từng nấc một, gặp thứ khác màu ô sáng thì dừng. Một chấm lẻ không tính, một vệt dài nửa ô thì tính.
  const need = ean ? [EAN13.left, EAN13.right] : [QUIET, QUIET, QUIET, QUIET];
  const names = ean ? ["left", "right"] : ["left", "right", "top", "bottom"];
  const step = Math.min(0.5, Math.max(1 / cell, 1 / 12));
  const quiet = names.map((name, k) => {
    // Bắt đầu cách mép một phần ba ô, và ít nhất một điểm rưỡi: ngay sát mép còn là phần nhoè của chính mã, và góc mã chỉ đúng tới một điểm ảnh.
    for (let far = Math.max(step / 2, 0.35, 1.5 / cell); far < need[k]!; far += step) {
      let [run, longest, out, seen] = [0, 0, 0, 0];
      // Mã vạch: chỉ hỏi ở quãng giữa chiều cao, vì chữ số in dưới vạch được phép nằm trong phần trống.
      for (let s = ean ? 0.3 : 0; s <= (ean ? 0.7 : 1); s += ean ? 0.05 : step / n) {
        const off = far / n;
        const q = pixel(name === "left" ? to(-off, s) : name === "right" ? to(1 + off, s) : name === "top" ? to(s, -off) : to(s, 1 + off));
        seen++;
        if (!q) out++;
        else if (Math.abs(shine(q) - shine(l)) > Math.abs(gap) / 2) longest = Math.max(longest, ++run);
        else run = 0;
      }
      if (out > seen / 2) return { side: name, cells: far - step / 2, need: need[k]!, edge: true };
      if (longest * (ean ? 2 : step) >= 0.5) return { side: name, cells: far - step / 2, need: need[k]!, edge: false };
    }
    return { side: name, cells: need[k]!, need: need[k]!, edge: false };
  });
  return { cell, quiet, dark: d, light: l, contrast: Math.abs(gap), red: LIN[l[0]]! - LIN[d[0]]! };
}

/** CRC-16/CCITT-FALSE, thứ EMVCo dùng cho trường 63. */
export const crc16 = (s: string): string => {
  let c = 0xffff;
  for (const b of Buffer.from(s, "utf8")) {
    c ^= b << 8;
    for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
};
/** Các trường của một chuỗi EMVCo: hai số mã, hai số độ dài, rồi giá trị. */
function fields(s: string): Map<string, string> | undefined {
  const out = new Map<string, string>();
  for (let i = 0; i < s.length; ) {
    const [id, len] = [s.slice(i, i + 2), Number(s.slice(i + 2, i + 4))];
    if (!/^\d\d$/.test(id) || !/^\d\d$/.test(s.slice(i + 2, i + 4)) || i + 4 + len > s.length) return undefined;
    out.set(id, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  return out;
}
/** Địa chỉ dành riêng cho ví dụ (RFC 2606), và địa chỉ chỉ có trong mạng nội bộ. */
const SAMPLE = /(^|\.)(example\.(com|org|net)|example|test|invalid)$/i;
const INSIDE = /^((127|10)(\.\d{1,3}){3}|(192\.168|169\.254|172\.(1[6-9]|2\d|3[01]))(\.\d{1,3}){2}|\[?::1\]?)$|(^|\.)(localhost|local|lan|internal)$/i;

/** Nội dung của mã nói gì, và có gì chắc chắn sai trong đó. */
export function contentOf(text: string): { says: string; fault?: string; notes: string[] } {
  const notes: string[] = [];
  if (!text.trim()) return { says: "nothing", fault: "is empty: scanning it does nothing", notes };
  if (/^0002\d\d/.test(text)) {
    const all = fields(text);
    const sum = /6304([\da-f]{4})$/i.exec(text)?.[1]?.toUpperCase();
    if (!all || !sum) return { says: "a payment code", fault: "is a payment code cut short: a bank app refuses it. Make it again", notes };
    const right = crc16(text.slice(0, -4));
    if (sum !== right) return { says: "a payment code", fault: `is a payment code whose checksum is wrong (${sum}, should be ${right}): somebody edited its content by hand, and a bank app refuses it. Make it again`, notes };
    const pay = fields(all.get("38") ?? "");
    const who = fields(pay?.get("01") ?? "");
    const money = all.get("54");
    const purpose = fields(all.get("62") ?? "")?.get("08");
    const says = [pay?.get("00") === "A000000727" ? "VietQR payment" : "payment code", who?.get("00") ? `bank ${who.get("00")}` : "", who?.get("01") ? `account ${who.get("01")}` : "", money ? `amount ${money}${all.get("53") === "704" ? " VND" : ""}` : "no amount set", purpose ? `note ${quote(purpose)}` : ""].filter(Boolean).join(", ");
    return { says, notes };
  }
  const url = /^(https?):\/\/([^/?#\s]+)/i.exec(text);
  const says = quote(text.replace(/^(WIFI:.*?P:)[^;]*/i, "$1…"), 90);
  if (url) {
    const host = url[2]!.replace(/^.*@/, "").replace(/:\d+$/, "");
    if (SAMPLE.test(host)) return { says, fault: `leads to ${host}, an address kept for examples: put the real one in`, notes };
    if (INSIDE.test(host)) return { says, fault: `leads to ${host}, which exists only inside your own network: nobody outside can open it`, notes };
    if (url[1]!.toLowerCase() === "http") notes.push(`${quote(text, 60)} is http, not https: a phone warns about it`);
  }
  const left = placeholderIn(text);
  return { says, ...(left ? { fault: `still holds placeholder text ${quote(left)}` } : {}), notes };
}

export interface Wanted {
  name: string;
  box: Box;
  says?: string;
}
export interface CodeShow {
  /** Bề rộng lúc xem, tính bằng điểm ảnh; bỏ khi soát bản in. */
  display: number;
  /** Bao nhiêu mm trên giấy ứng với một điểm ảnh của bức hình. */
  mm?: number;
  /** Một điểm ảnh của bức hình là mấy đơn vị của tệp. */
  unit: number;
}
export interface JudgedCodes {
  findings: DocFinding[];
  marks: ArtMark[];
  rows: ArtRow[];
  notes: string[];
}
/** Bốn điểm in cho một ô trên máy in 300 dpi. */
const CELL_MM = 0.33;
const EAN_MM = { from: 0.26, to: 0.66 };
/** Sai số của phép đo phần trống, tính bằng ô: góc mã lệch tới gần nửa ô khi mã nghiêng, cộng nửa điểm ảnh. */
const loose = (cell: number): number => 0.4 + 0.5 / cell;
const squash = (s: string): string => s.normalize("NFC").toLowerCase().replace(/[\s.\-–]/g, "");

export async function judgeCodes(whole: Bitmap, found: Code[], wanted: Wanted[], show: CodeShow, where: string): Promise<JudgedCodes> {
  const out: JudgedCodes = { findings: [], marks: [], rows: [], notes: [] };
  const list: Array<{ c?: Code; w?: Wanted; box: Box }> = found.map((c) => {
    const w = wanted.find((x) => overlaps(x.box, c.box));
    return { c, box: c.box, ...(w ? { w } : {}) };
  });
  for (const w of wanted) if (!list.some((x) => x.w === w)) list.push({ w, box: w.box });
  for (const [i, { c, w, box }] of list.entries()) {
    const id = `Q${i + 1}`;
    let state: ArtMark["state"] = "ok";
    const add = (gate: DocFinding["gate"], check: string, detail: string): void => {
      state = "bad";
      out.findings.push({ gate, check, where: `${where}${where ? " " : ""}code ${id}`, detail, fix: "source" });
    };
    if (!c || c.broken) {
      add("hard", "code", c ? "this QR code cannot be read: too much of it is covered, damaged or redrawn. Make it again, and keep any logo small and in the middle" : `nothing readable where ${quote(w!.name)} should be: the code is damaged, covered, too small or too blurred. Export it larger or make it again`);
      out.marks.push({ id, box, state });
      out.rows.push({ id, text: w?.name ?? "QR code", contrast: "", size: "", state });
      continue;
    }
    const name = nameOf(c.format);
    const says = contentOf(c.text);
    out.notes.push(`code ${id}: ${name}, ${says.says}`, ...says.notes);
    if (says.fault) add("hard", "code", `the ${name} ${says.fault}`);
    if (w?.says && !squash(c.text).includes(squash(w.says))) add("hard", "code", `the ${name} holds ${says.says}, and not ${quote(w.says)} as the picture says`);
    const { bm, k } = c.from ?? { bm: whole, k: 1 };
    const m = measureCode(bm, c);
    const unit = show.unit * k;
    if (!m) {
      out.notes.push(`code ${id}: a ${name} is read, but its size and margins are not judged`);
      out.marks.push({ id, box, state });
      out.rows.push({ id, text: `${name}: ${says.says}`, contrast: "", size: "", state });
      continue;
    }
    const cells = (v: number): string => String(Math.max(0, Math.round(v * 10) / 10));
    const px = (v: number): string => `${Math.ceil(v * m.cell * unit)} px`;
    const thing = c.format === "EAN13" ? "bar units" : "cells";
    const tight = m.quiet.filter((q) => q.cells < q.need - loose(m.cell));
    const inked = tight.filter((q) => !q.edge);
    if (inked.length) add("hard", "code", `the ${name} needs an empty margin of ${c.format === "EAN13" ? "11 bar units on the left and 7 on the right" : `${QUIET} cells on every side`}, and something stands ${inked.map((q) => `${cells(q.cells)} ${thing} away on the ${q.side}`).join(", ")}. Keep ${px(Math.max(...inked.map((q) => q.need)))} clear, or make the code smaller inside its panel`);
    const cut = tight.filter((q) => q.edge);
    if (cut.length) add("soft", "code-print", `the picture ends ${cut.map((q) => `${cells(q.cells)} ${thing} from the ${name} on the ${q.side}`).join(", ")}: whatever is put next to it there will stand in its margin. Add ${px(Math.max(...cut.map((q) => q.need)))} of plain background`);
    if (c.inverted) add("soft", "code-print", `the ${name} is light on dark: most new phones read that, many shop scanners and older apps do not. Use dark cells on a light panel`);
    const [dark, light] = [toHex(...m.dark), toHex(...m.light)];
    if (m.contrast < 0.2) add("hard", "code", `the cells (${dark}) and what is behind them (${light}) differ by ${Math.round(m.contrast * 100)}% in reflected light, and under 20% fails ISO/IEC 15415. Use dark cells on white`);
    else if (m.contrast < 0.4) add("soft", "code-print", `the cells (${dark}) and what is behind them (${light}) differ by only ${Math.round(m.contrast * 100)}% in reflected light: 40% or more reads well, black on white gives nearly 100%`);
    if (show.mm !== undefined && !c.inverted && m.contrast >= 0.2 && m.red < 0.2) add("soft", "code-print", `${dark} on ${light} looks the same under the red light of a shop scanner, so only a camera can read the printed ${name}. Use black, dark blue or dark green cells`);
    if (c.spare !== undefined && c.spare < 0.25) add("soft", "code-print", `${Math.round((1 - c.spare) * 100)}% of the error correction of this ${name} is already used up${c.level ? ` (level ${c.level})` : ""}, by a logo, a redrawn shape or damage: a scratch or a bad angle stops it. Make the logo smaller, or make the code at level H`);
    const wide = m.cell * k * (show.mm ?? 0);
    if (show.mm !== undefined) {
      if (c.format === "EAN13" && (wide < EAN_MM.from - 0.005 || wide > EAN_MM.to + 0.005)) add("hard", "code", `the thinnest bar prints ${wide.toFixed(2)} mm wide, and a till reads ${EAN_MM.from} to ${EAN_MM.to} mm: print the barcode ${Math.round((wide < EAN_MM.from ? EAN_MM.from : EAN_MM.to) * EAN13.wide)} mm wide`);
      if (c.format === "QRCode" && wide < CELL_MM) add("soft", "code-print", `each cell prints ${wide.toFixed(2)} mm wide, and a 300 dpi printer needs ${CELL_MM} mm for four dots: print the code ${Math.ceil(CELL_MM * c.cells!.n)} mm wide, or put less in it`);
    } else if (!(await readsAt(bm, c, (show.display * 2 * k) / whole.w))) {
      add("soft", "code-print", `shown ${show.display} px wide, each cell of the ${name} is ${((m.cell * k * show.display) / whole.w).toFixed(1)} px and it no longer reads from a sharp screen: make it larger in the picture, or put less in it`);
    }
    out.marks.push({ id, box, state });
    out.rows.push({ id, text: `${name}: ${says.says}`, fg: dark, bg: light, contrast: `${Math.round(m.contrast * 100)}%`, size: show.mm === undefined ? `${(m.cell * unit).toFixed(1)} px a cell` : `${wide.toFixed(2)} mm a cell`, state });
  }
  return out;
}

/** Thu nhỏ quanh mã rồi đọc lại: máy ảnh thấy màn hình chứ không thấy tệp. */
async function readsAt(bm: Bitmap, c: Code, k: number): Promise<boolean> {
  if (k >= 1) return true;
  const b = around(c.at);
  const pad = Math.max(b.w, b.h) * 0.25;
  const [x0, y0] = [Math.max(0, Math.floor(b.x - pad)), Math.max(0, Math.floor(b.y - pad))];
  const [x1, y1] = [Math.min(bm.w, Math.ceil(b.x + b.w + pad)), Math.min(bm.h, Math.ceil(b.y + b.h + pad))];
  const [w, h] = [Math.max(1, Math.round((x1 - x0) * k)), Math.max(1, Math.round((y1 - y0) * k))];
  const small: Bitmap = { w, h, data: new Uint8ClampedArray(w * h * 4) };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [ax, bx] = [x0 + Math.floor(x / k), Math.max(x0 + Math.floor(x / k) + 1, Math.min(x1, x0 + Math.floor((x + 1) / k)))];
    const [ay, by] = [y0 + Math.floor(y / k), Math.max(y0 + Math.floor(y / k) + 1, Math.min(y1, y0 + Math.floor((y + 1) / k)))];
    const sum = [0, 0, 0];
    let seen = 0;
    for (let v = ay; v < by && v < bm.h; v++) for (let u = ax; u < bx && u < bm.w; u++) {
      const i = (v * bm.w + u) * 4;
      for (let q = 0; q < 3; q++) sum[q]! += bm.data[i + q]!;
      seen++;
    }
    small.data.set([...sum.map((s) => s / Math.max(1, seen)), 255], (y * w + x) * 4);
  }
  return (await findCodes(small)).some((o) => !o.broken && o.text === c.text);
}
