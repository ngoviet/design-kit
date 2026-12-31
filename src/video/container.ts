/**
 * Đọc cấu trúc của MP4, MOV và WebM: có những luồng nào, dài bao lâu, từng khung hình nằm ở đâu trong tệp. Chỉ đọc bảng mục lục, không giải mã.
 * Tệp là của người lạ, nên mọi độ dài đọc từ tệp đều qua kiểm biên; sai thì ném VideoError.
 */
export class VideoError extends Error {}

export interface Sample {
  from: number;
  size: number;
  /** Lúc hiện ra và hiện bao lâu, tính bằng giây. */
  t: number;
  d: number;
  key: boolean;
}
export interface Track {
  kind: "video" | "sound" | "captions" | "other";
  /** Tên mà WebCodecs hiểu ("avc1.64001f"); undefined là loại nén mà trình duyệt không giải được. */
  codec: string | undefined;
  /** Tên cho người đọc. */
  name: string;
  /** Cỡ của khung hình sau khi giải mã, và cỡ lúc hiện (điểm ảnh không vuông thì hai cỡ khác nhau). */
  w: number;
  h: number;
  shown: { w: number; h: number };
  /** Điện thoại quay dọc hay ghi khung nằm ngang kèm một góc xoay. */
  turn: 0 | 90 | 180 | 270;
  setup?: Buffer;
  /** Cách đổi sang RGB, theo tên của WebCodecs. Chỉ ghi cho VP8 và VP9: H.264, HEVC, AV1 mang nó trong luồng hình và bộ giải mã tự đọc. */
  colour?: { primaries: string; transfer: string; matrix: string; fullRange: boolean };
  /** Dải sáng rộng (PQ, HLG): ngưỡng chớp của nó tính khác. */
  hdr: boolean;
  samples: Sample[];
}
export interface Movie {
  format: "MP4" | "MOV" | "WebM";
  seconds: number;
  tracks: Track[];
  /** Mục lục nằm sau phần hình: trang web phải tải hết tệp mới phát được. */
  late: boolean;
}

/** Cỡ người xem thấy: đã xoay, điểm ảnh đã vuông. */
export function sizeOf(t: Track): { w: number; h: number } {
  const s = t.shown.w && t.shown.h ? t.shown : { w: t.w, h: t.h };
  return t.turn % 180 ? { w: s.h, h: s.w } : s;
}

/** Hơn chừng này khung hình (khoảng năm giờ ở 60 hình một giây) thì mục lục hỏng, hay tệp quá dài cho một lượt soát. */
const MANY = 1_200_000;
const CODECS: Record<string, string> = { avc1: "H.264", avc3: "H.264", hvc1: "HEVC", hev1: "HEVC", dvh1: "HEVC", dvhe: "HEVC", vp08: "VP8", vp09: "VP9", av01: "AV1", mp4v: "MPEG-4 Part 2", mp4a: "AAC", "ac-3": "AC-3", "ec-3": "E-AC-3", Opus: "Opus", fLaC: "FLAC", apch: "ProRes", apcn: "ProRes", apcs: "ProRes", apco: "ProRes", ap4h: "ProRes", jpeg: "Motion JPEG" };
const PRIMARIES: Record<number, string> = { 1: "bt709", 5: "bt470bg", 6: "smpte170m", 9: "bt2020", 12: "smpte432" };
const TRANSFER: Record<number, string> = { 1: "bt709", 6: "smpte170m", 8: "linear", 13: "iec61966-2-1", 16: "pq", 18: "hlg" };
const MATRIX: Record<number, string> = { 0: "rgb", 1: "bt709", 5: "bt470bg", 6: "smpte170m", 9: "bt2020-ncl" };
const colourOf = (primaries: number, transfer: number, matrix: number, fullRange: boolean): NonNullable<Track["colour"]> | undefined => (MATRIX[matrix] ? { primaries: PRIMARIES[primaries] ?? "bt709", transfer: TRANSFER[transfer] ?? "bt709", matrix: MATRIX[matrix], fullRange } : undefined);
/**
 * Trình duyệt phát VP9 theo hệ màu ghi trong khung hình, còn WebCodecs coi mọi VP9 là BT.709 (đo 31/12/2026, Edge 159): video nhỏ nén theo BT.601 lệch tới 13 trên 255.
 * Khung độc lập đầu tiên của VP9 dạng 0 ghi hệ màu ở byte thứ năm.
 */
function nameColour(b: Buffer, t: Track): void {
  if (!/^VP[89]$/.test(t.name)) delete t.colour;
  else if (!t.colour && t.name === "VP9") {
    const s = t.samples.find((x) => x.key && x.from + 5 <= b.length);
    if (!s || b[s.from]! >> 4 !== 8 || b.readUIntBE(s.from + 1, 3) !== 0x498342) return;
    const colour = colourOf(1, 1, ({ 1: 6, 2: 1, 3: 6, 5: 9 } as Record<number, number>)[b[s.from + 4]! >> 5] ?? -1, !!(b[s.from + 4]! & 16));
    if (colour) t.colour = colour;
  }
}
const hex = (n: number, wide = 2): string => n.toString(16).padStart(wide, "0");
const two = (n: number): string => String(n).padStart(2, "0");

export function readMovie(b: Buffer): Movie {
  if (b.length < 16) throw new VideoError("too short to be a video");
  if (b.readUInt32BE(0) === 0x1a45dfa3) return readWebm(b);
  if (/^(ftyp|moov|mdat|wide|free|skip|styp)$/.test(b.toString("latin1", 4, 8))) return readMp4(b);
  throw new VideoError("not an MP4, MOV or WebM file, whatever its name says");
}

// ---- MP4 và MOV ----
interface Atom {
  type: string;
  from: number;
  to: number;
}
function atoms(b: Buffer, from: number, to: number, lax = false): Atom[] {
  const out: Atom[] = [];
  let at = from;
  while (at + 8 <= to) {
    let size = b.readUInt32BE(at);
    let head = 8;
    if (size === 1) {
      if (at + 16 > to) break;
      size = Number(b.readBigUInt64BE(at + 8));
      head = 16;
    } else if (size === 0) size = to - at;
    if (size < head) {
      // QuickTime kết thúc một danh sách bằng bốn byte 0.
      if (lax) break;
      throw new VideoError("its index is damaged");
    }
    out.push({ type: b.toString("latin1", at + 4, at + 8), from: at + head, to: Math.min(to, at + size) });
    // Hộp dài quá phần còn lại: tệp bị cắt cụt, mà khung nào thiếu thì bước giải mã sẽ kể ra.
    if (at + size > to) break;
    at += size;
  }
  return out;
}
class Reader {
  constructor(private readonly b: Buffer, private at: number, private readonly end: number) {}
  private take(n: number): number {
    if (this.at + n > this.end) throw new VideoError("its index is damaged");
    this.at += n;
    return this.at - n;
  }
  get left(): number {
    return this.end - this.at;
  }
  skip(n: number): this {
    this.take(n);
    return this;
  }
  u8(): number {
    return this.b.readUInt8(this.take(1));
  }
  u16(): number {
    return this.b.readUInt16BE(this.take(2));
  }
  u32(): number {
    return this.b.readUInt32BE(this.take(4));
  }
  i32(): number {
    return this.b.readInt32BE(this.take(4));
  }
  u64(): number {
    return Number(this.b.readBigUInt64BE(this.take(8)));
  }
  text(n: number): string {
    return this.b.toString("latin1", this.take(n), this.at);
  }
  bytes(): Buffer {
    return Buffer.from(this.b.subarray(this.at, this.end));
  }
  /** Số dòng của một bảng, mỗi dòng ít nhất "each" byte: nhiều hơn chỗ còn lại là bảng hỏng. */
  rows(each: number): number {
    const n = this.u32();
    if (n > MANY || n * each > this.left) throw new VideoError("its index is damaged");
    return n;
  }
}

interface Raw extends Track {
  id: number;
  scale: number;
}
function readMp4(b: Buffer): Movie {
  const top = atoms(b, 0, b.length);
  const moov = top.find((a) => a.type === "moov");
  if (!moov) throw new VideoError(top.some((a) => a.type === "mdat") ? "the file has pictures but no index (moov): the recording or the download stopped before the end" : "no index (moov) in it");
  const brand = top[0]?.type === "ftyp" ? b.toString("latin1", top[0].from, top[0].from + 4) : "qt  ";
  const inside = atoms(b, moov.from, moov.to, true);
  const mvhd = inside.find((a) => a.type === "mvhd");
  let seconds = 0;
  if (mvhd) {
    const r = new Reader(b, mvhd.from, mvhd.to);
    const long = r.u32() >>> 24 === 1;
    r.skip(long ? 16 : 8);
    const scale = r.u32();
    seconds = scale ? (long ? r.u64() : r.u32()) / scale : 0;
  }
  const tracks = inside.filter((a) => a.type === "trak").map((a) => trackOf(b, a)).filter((t): t is Raw => !!t);
  if (inside.some((a) => a.type === "mvex")) pieces(b, top, atoms(b, inside.find((a) => a.type === "mvex")!.from, inside.find((a) => a.type === "mvex")!.to, true), tracks);
  const mdat = top.find((a) => a.type === "mdat");
  for (const t of tracks) {
    order(t);
    nameColour(b, t);
  }
  return { format: brand === "qt  " ? "MOV" : "MP4", seconds: Math.max(seconds < 1e6 ? seconds : 0, ...tracks.map((t) => lengthOf(t.samples))), tracks, late: !!mdat && mdat.from < moov.from };
}
const lengthOf = (s: Sample[]): number => s.reduce((a, x) => Math.max(a, x.t + x.d), 0);
/** Khung đầu tiên hiện ra ở giây 0. */
function order(t: Track): void {
  const first = t.samples.reduce((a, s) => Math.min(a, s.t), Infinity);
  if (first !== Infinity && first !== 0) for (const s of t.samples) s.t -= first;
}

function trackOf(b: Buffer, trak: Atom): Raw | undefined {
  const kids = atoms(b, trak.from, trak.to, true);
  const find = (list: Atom[], type: string): Atom | undefined => list.find((a) => a.type === type);
  const into = (a: Atom | undefined): Atom[] => (a ? atoms(b, a.from, a.to, true) : []);
  const mdia = into(find(kids, "mdia"));
  const [tkhd, mdhd, hdlr] = [find(kids, "tkhd"), find(mdia, "mdhd"), find(mdia, "hdlr")];
  const stbl = into(find(into(find(mdia, "minf")), "stbl"));
  if (!tkhd || !mdhd || !hdlr) return undefined;
  const kind = new Reader(b, hdlr.from, hdlr.to).skip(8).text(4);
  const r = new Reader(b, tkhd.from, tkhd.to);
  const long = r.u32() >>> 24 === 1;
  const id = r.skip(long ? 16 : 8).u32();
  r.skip(4 + (long ? 8 : 4) + 16);
  // Ma trận 3 × 3: a b u, c d v, x y w. Quay 90 độ thì a = d = 0.
  const [a = 0, across = 0, , , d = 0] = Array.from({ length: 9 }, () => r.i32());
  const turn = a < 0 && d < 0 ? 180 : a === 0 && d === 0 && across !== 0 ? (across > 0 ? 90 : 270) : 0;
  const shown = { w: Math.round(r.u32() / 65_536), h: Math.round(r.u32() / 65_536) };
  const q = new Reader(b, mdhd.from, mdhd.to);
  const scale = q.u32() >>> 24 === 1 ? q.skip(16).u32() : q.skip(8).u32();
  const t: Raw = { id, scale: scale || 1, kind: kind === "vide" ? "video" : kind === "soun" ? "sound" : /^(text|sbtl|subt|clcp)$/.test(kind) ? "captions" : "other", codec: undefined, name: "", w: 0, h: 0, shown, turn, hdr: false, samples: [] };
  const stsd = find(stbl, "stsd");
  if (stsd) {
    const entry = atoms(b, stsd.from + 8, stsd.to, true)[0];
    if (entry) {
      t.name = CODECS[entry.type] ?? entry.type.trim();
      if (t.kind === "video") picture(b, entry, t);
    }
  }
  if (t.kind === "video") t.samples = samplesOf(b, stbl, t.scale);
  else {
    const stts = find(stbl, "stts");
    // Tiếng và phụ đề chỉ cần biết dài bao lâu.
    if (stts) {
      const s = new Reader(b, stts.from, stts.to).skip(4);
      let long2 = 0;
      for (let n = s.rows(8); n > 0; n--) long2 += s.u32() * s.u32();
      if (long2) t.samples = [{ from: 0, size: 0, t: 0, d: long2 / t.scale, key: true }];
    }
  }
  return t;
}

function picture(b: Buffer, entry: Atom, t: Track): void {
  if (entry.to - entry.from < 78) throw new VideoError("its index is damaged");
  [t.w, t.h] = [b.readUInt16BE(entry.from + 24), b.readUInt16BE(entry.from + 26)];
  for (const k of atoms(b, entry.from + 78, entry.to, true)) {
    const d = b.subarray(k.from, k.to);
    if (k.type === "avcC" && d.length >= 7) [t.codec, t.setup] = [`avc1.${hex(d[1]!)}${hex(d[2]!)}${hex(d[3]!)}`, Buffer.from(d)];
    else if (k.type === "hvcC" && d.length >= 23) [t.codec, t.setup] = [hevc(entry.type, d), Buffer.from(d)];
    else if (k.type === "vpcC" && d.length >= 8) t.codec = entry.type === "vp08" ? "vp8" : `vp09.${two(d[4]!)}.${two(d[5]!)}.${two(d[6]! >> 4)}`;
    else if (k.type === "av1C" && d.length >= 4) [t.codec, t.setup] = [`av01.${d[1]! >> 5}.${two(d[1]! & 31)}${d[2]! >> 7 ? "H" : "M"}.${d[2]! & 0x40 ? (d[2]! & 0x20 ? "12" : "10") : "08"}`, Buffer.from(d)];
    else if (k.type === "colr" && d.length >= 10 && /^ncl[xc]/.test(d.toString("latin1", 0, 4))) {
      t.hdr = [16, 18].includes(d.readUInt16BE(6));
      const colour = colourOf(d.readUInt16BE(4), d.readUInt16BE(6), d.readUInt16BE(8), !!((d[10] ?? 0) & 0x80));
      if (colour) t.colour = colour;
    }
  }
}
/** Tên loại nén HEVC theo ISO/IEC 14496-15, phụ lục E. */
function hevc(type: string, d: Buffer): string {
  let flags = d.readUInt32BE(2);
  let back = 0;
  for (let i = 0; i < 32; i++, flags >>>= 1) back = ((back << 1) | (flags & 1)) >>> 0;
  const tail = [...d.subarray(6, 12)];
  while (tail.length && !tail.at(-1)) tail.pop();
  return [`${type === "hev1" ? "hev1" : "hvc1"}.${["", "A", "B", "C"][d[1]! >> 6]}${d[1]! & 31}`, back.toString(16), `${d[1]! & 32 ? "H" : "L"}${d[12]!}`, ...tail.map((x) => x.toString(16))].join(".").toUpperCase().replace(/^HVC1/, "hvc1").replace(/^HEV1/, "hev1");
}

function samplesOf(b: Buffer, stbl: Atom[], scale: number): Sample[] {
  const table = (type: string): Reader | undefined => {
    const a = stbl.find((x) => x.type === type);
    return a && new Reader(b, a.from, a.to).skip(4);
  };
  const [stsz, stts, stsc, ctts, stss, near, far] = ["stsz", "stts", "stsc", "ctts", "stss", "stco", "co64"].map(table);
  if (!stsz || !stts || !stsc || !(near ?? far)) return [];
  const same = stsz.u32();
  const n = same ? stsz.u32() : stsz.rows(4);
  if (n > MANY) throw new VideoError("its index is damaged");
  const chunks = far ? Array.from({ length: far.rows(8) }, () => far.u64()) : Array.from({ length: near!.rows(4) }, () => near!.u32());
  const runs = Array.from({ length: stsc.rows(12) }, () => ({ first: stsc.u32(), each: stsc.u32(), desc: stsc.u32() }));
  const out: Sample[] = [];
  let run = 0;
  for (let c = 0; c < chunks.length && out.length < n; c++) {
    while (runs[run + 1] && runs[run + 1]!.first <= c + 1) run++;
    let at = chunks[c]!;
    for (let k = runs[run]?.each ?? 0; k > 0 && out.length < n; k--) {
      const size = same || stsz.u32();
      out.push({ from: at, size, t: 0, d: 0, key: !stss });
      at += size;
    }
  }
  let i = 0;
  let clock = 0;
  for (let rows = stts.rows(8); rows > 0; rows--) {
    const [many, each] = [stts.u32(), stts.u32()];
    for (let k = 0; k < many && i < out.length; k++, clock += each) [out[i]!.t, out[i++]!.d] = [clock / scale, each / scale];
  }
  if (ctts) {
    i = 0;
    // Bản 0 khai số không dấu, nhưng nhiều phần mềm ghi số âm vào đó: đọc có dấu thì đúng cả hai.
    for (let rows = ctts.rows(8); rows > 0; rows--) {
      const [many, off] = [ctts.u32(), ctts.i32()];
      for (let k = 0; k < many && i < out.length; k++) out[i++]!.t += off / scale;
    }
  }
  if (stss) for (let rows = stss.rows(4); rows > 0; rows--) {
    const s = out[stss.u32() - 1];
    if (s) s.key = true;
  }
  return out;
}

/** MP4 chia mảnh (quay màn hình, tải từ luồng phát): mỗi mảnh "moof" mang mục lục của riêng nó. */
function pieces(b: Buffer, top: Atom[], mvex: Atom[], tracks: Raw[]): void {
  const base = new Map(mvex.filter((a) => a.type === "trex").map((a) => {
    const r = new Reader(b, a.from, a.to).skip(4);
    return [r.u32(), { d: r.skip(4).u32(), size: r.u32(), flags: r.u32() }] as const;
  }));
  const clock = new Map<number, number>();
  let total = 0;
  for (const moof of top.filter((a) => a.type === "moof")) for (const traf of atoms(b, moof.from, moof.to, true).filter((a) => a.type === "traf")) {
    const kids = atoms(b, traf.from, traf.to, true);
    const head = kids.find((a) => a.type === "tfhd");
    if (!head) continue;
    const r = new Reader(b, head.from, head.to);
    const f = r.u32() & 0xffffff;
    const id = r.u32();
    const t = tracks.find((x) => x.id === id);
    if (!t) continue;
    const start = f & 1 ? r.u64() : moof.from - 8;
    if (f & 2) r.skip(4);
    const own = { d: f & 8 ? r.u32() : (base.get(id)?.d ?? 0), size: f & 16 ? r.u32() : (base.get(id)?.size ?? 0), flags: f & 32 ? r.u32() : (base.get(id)?.flags ?? 0) };
    const tfdt = kids.find((a) => a.type === "tfdt");
    if (tfdt) {
      const q = new Reader(b, tfdt.from, tfdt.to);
      clock.set(id, q.u32() >>> 24 === 1 ? q.u64() : q.u32());
    }
    let now = clock.get(id) ?? 0;
    let at = start;
    for (const trun of kids.filter((a) => a.type === "trun")) {
      const q = new Reader(b, trun.from, trun.to);
      const g = q.u32() & 0xffffff;
      const n = q.u32();
      if ((total += n) > MANY) throw new VideoError("its index is damaged");
      if (g & 1) at = start + q.i32();
      const first = g & 4 ? q.u32() : undefined;
      for (let i = 0; i < n; i++) {
        const d = g & 0x100 ? q.u32() : own.d;
        const size = g & 0x200 ? q.u32() : own.size;
        const flags = g & 0x400 ? q.u32() : i === 0 && first !== undefined ? first : own.flags;
        const off = g & 0x800 ? q.i32() : 0;
        t.samples.push({ from: at, size, t: (now + off) / t.scale, d: d / t.scale, key: !(flags & 0x10000) });
        at += size;
        now += d;
      }
    }
    clock.set(id, now);
  }
}

// ---- WebM ----
const WEBM: Record<string, [codec: string, name: string]> = { V_VP8: ["vp8", "VP8"], V_VP9: ["vp09.00.51.08", "VP9"], V_AV1: ["av01.0.13M.08", "AV1"], "V_MPEG4/ISO/AVC": ["avc1.640033", "H.264"] };
/** Phần tử EBML: mã, rồi độ dài; độ dài toàn số 1 nghĩa là "tới hết" (máy ghi trực tiếp không quay lại điền). */
function* elements(b: Buffer, from: number, to: number): Generator<{ id: number; from: number; to: number; open: boolean }> {
  let at = from;
  while (at < to) {
    const wide = Math.clz32(b[at]!) - 23;
    if (wide > 4 || at + wide >= to) return;
    const id = b.readUIntBE(at, wide);
    at += wide;
    const many = Math.clz32(b[at]!) - 23;
    if (many > 8 || at + many > to) return;
    let size = b[at]! & (0xff >> many);
    let open = size === 0xff >> many;
    for (let i = 1; i < many; i++) {
      size = size * 256 + b[at + i]!;
      open &&= b[at + i] === 0xff;
    }
    at += many;
    const end = open ? to : Math.min(to, at + size);
    yield { id, from: at, to: end, open };
    if (!open && at + size > to) return;
    at = end;
  }
}
const uint = (b: Buffer, e: { from: number; to: number }): number => {
  let v = 0;
  for (let i = e.from; i < Math.min(e.to, e.from + 8); i++) v = v * 256 + b[i]!;
  return v;
};
const real = (b: Buffer, e: { from: number; to: number }): number => (e.to - e.from === 4 ? b.readFloatBE(e.from) : e.to - e.from === 8 ? b.readDoubleBE(e.from) : 0);

function readWebm(b: Buffer): Movie {
  const [tracks, byNumber]: [Track[], Map<number, Track>] = [[], new Map()];
  let [scale, long, clock, total] = [1_000_000, 0, 0, 0];
  const block = (e: { from: number; to: number }, key: boolean): void => {
    const wide = Math.clz32(b[e.from]!) - 23;
    if (wide > 4 || e.from + wide + 3 > e.to) return;
    const t = byNumber.get(b.readUIntBE(e.from, wide) - 2 ** (7 * wide));
    if (t?.kind !== "video") return;
    const at = e.from + wide;
    if (b[at + 2]! & 6) throw new VideoError("its pictures are packed in a way this command does not read (lacing)");
    if (++total > MANY) throw new VideoError("its index is damaged");
    t.samples.push({ from: at + 3, size: e.to - at - 3, t: ((clock + b.readInt16BE(at)) * scale) / 1e9, d: 0, key });
  };
  /** Đọc một cụm khung hình. Cụm không ghi độ dài thì kết thúc ở chỗ cụm kế tiếp bắt đầu: trả về chỗ đó. */
  const cluster = (from: number, to: number): number | undefined => {
    for (const e of elements(b, from, to)) {
      if (e.id === 0x1f43b675) return e.from;
      if (e.id === 0xe7) clock = uint(b, e);
      else if (e.id === 0xa3) block(e, !!(b[e.from + (Math.clz32(b[e.from]!) - 23) + 2]! & 0x80));
      else if (e.id === 0xa0) {
        const kids = [...elements(b, e.from, e.to)];
        const pic = kids.find((k) => k.id === 0xa1);
        if (pic) block(pic, !kids.some((k) => k.id === 0xfb));
      }
    }
    return undefined;
  };
  const segment = (from: number, to: number): void => {
    for (const e of elements(b, from, to)) {
      if (e.id === 0x1549a966) for (const k of elements(b, e.from, e.to)) {
        if (k.id === 0x2ad7b1) scale = uint(b, k) || scale;
        if (k.id === 0x4489) long = real(b, k);
      }
      if (e.id === 0x1654ae6b) for (const k of elements(b, e.from, e.to)) if (k.id === 0xae) webmTrack(b, k, tracks, byNumber);
      if (e.id === 0x1f43b675) for (let next: number | undefined = e.from; next !== undefined; ) next = cluster(next, e.to);
    }
  };
  for (const e of elements(b, 0, b.length)) if (e.id === 0x18538067) segment(e.from, e.to);
  if (!tracks.length) throw new VideoError("no pictures or sound in it");
  for (const t of tracks) {
    const times = t.samples.map((s) => s.t).sort((p, q) => p - q);
    const usual = times.length > 1 ? (times.at(-1)! - times[0]!) / (times.length - 1) : 0;
    t.samples.forEach((s, i) => (s.d = Math.max(0, (t.samples[i + 1]?.t ?? s.t + usual) - s.t) || usual));
    order(t);
    nameColour(b, t);
  }
  return { format: "WebM", seconds: Math.max((long * scale) / 1e9, ...tracks.map((t) => lengthOf(t.samples))), tracks, late: false };
}
function webmTrack(b: Buffer, at: { from: number; to: number }, tracks: Track[], byNumber: Map<number, Track>): void {
  const t: Track = { kind: "other", codec: undefined, name: "", w: 0, h: 0, shown: { w: 0, h: 0 }, turn: 0, hdr: false, samples: [] };
  let number = 0;
  for (const e of elements(b, at.from, at.to)) {
    if (e.id === 0xd7) number = uint(b, e);
    else if (e.id === 0x83) t.kind = ({ 1: "video", 2: "sound", 17: "captions" } as const)[uint(b, e)] ?? "other";
    else if (e.id === 0x86) {
      const id = b.toString("latin1", e.from, e.to).replace(/\0+$/, "");
      [t.codec, t.name] = WEBM[id] ?? [undefined, id.replace(/^[VAS]_/, "")];
    } else if (e.id === 0x63a2) t.setup = Buffer.from(b.subarray(e.from, e.to));
    else if (e.id === 0xe0) for (const k of elements(b, e.from, e.to)) {
      if (k.id === 0xb0) t.w = uint(b, k);
      else if (k.id === 0xba) t.h = uint(b, k);
      else if (k.id === 0x54b0) t.shown.w = uint(b, k);
      else if (k.id === 0x54ba) t.shown.h = uint(b, k);
      else if (k.id === 0x55b0) {
        const said = new Map([...elements(b, k.from, k.to)].map((c) => [c.id, uint(b, c)]));
        t.hdr = [16, 18].includes(said.get(0x55ba) ?? 0);
        const colour = colourOf(said.get(0x55bb) ?? 1, said.get(0x55ba) ?? 1, said.get(0x55b1) ?? -1, said.get(0x55b9) === 2);
        if (colour) t.colour = colour;
      }
    }
  }
  t.shown = { w: t.shown.w || t.w, h: t.shown.h || t.h };
  if (t.name === "H.264" && t.setup && t.setup.length >= 7) t.codec = `avc1.${hex(t.setup[1]!)}${hex(t.setup[2]!)}${hex(t.setup[3]!)}`;
  else if (t.name !== "AV1") delete t.setup;
  tracks.push(t);
  byNumber.set(number, t);
}
