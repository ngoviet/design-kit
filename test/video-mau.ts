import type { Browser, Page } from "playwright-core";

/** Video mẫu dựng bằng mã: trình duyệt vẽ và nén, rồi đóng gói ở đây. Không có tệp video nào trong repo. */
export interface Chunk {
  data: Buffer;
  t: number;
  d: number;
  key: boolean;
}
export interface Coded {
  w: number;
  h: number;
  codec: string;
  setup?: Buffer;
  chunks: Chunk[];
}
export interface Draw {
  w?: number;
  h?: number;
  fps?: number;
  seconds?: number;
  codec?: string;
  /** Thân hàm vẽ, nhận g (canvas 2D), t (giây), w, h, i (khung thứ mấy). */
  draw: string;
  /** Khung độc lập cách nhau bao nhiêu khung. */
  every?: number;
}

export async function studio(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.route("**/*", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>x</title>" }));
  await page.goto("http://localhost:9/");
  return page;
}
export async function encode(page: Page, o: Draw): Promise<Coded> {
  const a = { w: 320, h: 180, fps: 30, seconds: 2, codec: "vp09.00.10.08", every: 30, ...o };
  const got = await page.evaluate(async (a) => {
    const out: Array<{ b64: string; t: number; key: boolean }> = [];
    let setup: string | undefined;
    const b64 = (d: Uint8Array): string => {
      let s = "";
      for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000));
      return btoa(s);
    };
    let bad: unknown;
    const enc = new VideoEncoder({
      output: (c, meta) => {
        const d = new Uint8Array(c.byteLength);
        c.copyTo(d);
        out.push({ b64: b64(d), t: c.timestamp / 1e6, key: c.type === "key" });
        const s = meta?.decoderConfig?.description;
        if (s) setup ??= b64(s instanceof ArrayBuffer ? new Uint8Array(s) : new Uint8Array((s as ArrayBufferView).buffer as ArrayBuffer));
      },
      error: (e) => (bad = e),
    });
    enc.configure({ codec: a.codec, width: a.w, height: a.h, bitrate: 4_000_000, framerate: a.fps, ...(a.codec.startsWith("avc1") ? { avc: { format: "avc" as const } } : {}) });
    const cv = new OffscreenCanvas(a.w, a.h);
    const g = cv.getContext("2d")!;
    const draw = new Function("g", "t", "w", "h", "i", a.draw) as (g: unknown, t: number, w: number, h: number, i: number) => void;
    for (let i = 0; i < a.fps * a.seconds; i++) {
      draw(g, i / a.fps, a.w, a.h, i);
      const f = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / a.fps), duration: Math.round(1e6 / a.fps) });
      enc.encode(f, { keyFrame: i % a.every === 0 });
      f.close();
      while (enc.encodeQueueSize > 4) await new Promise((ok) => setTimeout(ok, 1));
    }
    await enc.flush();
    if (bad) throw bad;
    return { out, setup };
  }, a);
  return { w: a.w, h: a.h, codec: a.codec, ...(got.setup ? { setup: Buffer.from(got.setup, "base64") } : {}), chunks: got.out.map((c) => ({ data: Buffer.from(c.b64, "base64"), t: c.t, d: 1 / a.fps, key: c.key })) };
}

// ---- Đóng gói MP4 ----
const u32 = (...n: number[]): Buffer => Buffer.concat(n.map((x) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(x >>> 0);
  return b;
}));
const u16 = (...n: number[]): Buffer => Buffer.concat(n.map((x) => Buffer.from([x >> 8, x & 255])));
export const box = (type: string, ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, "latin1"), body]);
};
const SCALE = 90_000;
const TURN: Record<number, number[]> = { 0: [65_536, 0, 0, 65_536], 90: [0, 65_536, -65_536, 0], 180: [-65_536, 0, 0, -65_536], 270: [0, -65_536, 65_536, 0] };

export interface Pack {
  brand?: string;
  /** Mục lục nằm sau phần hình. */
  late?: boolean;
  turn?: number;
  sound?: boolean;
  /** Chia mảnh: mỗi mảnh bao nhiêu khung. */
  pieces?: number;
  /** Độ dài khai trong mục lục, nếu khác thật. */
  seconds?: number;
  colr?: number;
  /** Khung hiện ra lệch bao nhiêu giây so với lúc giải mã (khung B). */
  shift?: number[];
  /** Độ dài phần hình ghi bằng 64 bit, hay bỏ trống ("tới hết tệp"). */
  mdat?: "wide" | "open";
  /** Mảnh kiểu gọn: cờ mặc định ghi một lần, chỉ khung đầu mang cờ riêng. */
  lean?: boolean;
  /** Khai loại nén khác, để thử phần đọc cấu hình. */
  as?: { entry: string; conf: string; data: Buffer };
}
export function mp4(c: Coded, o: Pack = {}): Buffer {
  const total = c.chunks.reduce((a, x) => Math.max(a, x.t + x.d), 0);
  const ticks = (s: number): number => Math.round(s * SCALE);
  const kind = o.as ? o.as.entry : c.codec.startsWith("avc1") ? "avc1" : c.codec === "vp8" ? "vp08" : "vp09";
  const conf = o.as ? box(o.as.conf, o.as.data) : kind === "avc1" ? box("avcC", c.setup!) : box("vpcC", Buffer.from([1, 0, 0, 0, 0, kind === "vp08" ? 0 : 10, 0x82, 2, 2, 2, 0, 0]));
  const colr = o.colr ? [box("colr", Buffer.from("nclx"), u16(9, o.colr, 9), Buffer.from([0]))] : [];
  const entry = box(kind, Buffer.alloc(6), u16(1), Buffer.alloc(16), u16(c.w, c.h), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24, 0xffff), conf, ...colr);
  const list = o.pieces ? [] : c.chunks;
  const keys = list.flatMap((x, i) => (x.key ? [i + 1] : []));
  const head = (at: number): Buffer => {
    const stbl = box("stbl", box("stsd", u32(0, 1), entry), box("stts", u32(0, list.length ? 1 : 0), ...(list.length ? [u32(list.length, ticks(c.chunks[0]!.d))] : [])), box("stss", u32(0, keys.length, ...keys)), ...(o.shift ? [box("ctts", u32(0, list.length, ...list.flatMap((_, i) => [1, ticks(o.shift![i] ?? 0)])))] : []), box("stsc", u32(0, list.length ? 1 : 0), ...(list.length ? [u32(1, list.length, 1)] : [])), box("stsz", u32(0, 0, list.length, ...list.map((x) => x.data.length))), box("stco", u32(0, list.length ? 1 : 0, ...(list.length ? [at] : []))));
    const turn = o.turn ?? 0;
    const [a, b, d, e] = TURN[turn]!;
    const tkhd = box("tkhd", u32(3, 0, 0, 1, 0, ticks(o.seconds ?? total), 0, 0, 0, 0), u32(a!, b!, 0, d!, e!, 0, 0, 0, 0x40000000), u32(c.w * 65_536, c.h * 65_536));
    const trak = box("trak", tkhd, box("mdia", box("mdhd", u32(0, 0, 0, SCALE, ticks(total)), u16(0x55c4, 0)), box("hdlr", u32(0, 0), Buffer.from("vide"), Buffer.alloc(13)), box("minf", box("vmhd", u32(1, 0, 0)), box("dinf", box("dref", u32(0, 1), box("url ", u32(1)))), stbl)));
    const sound = box("trak", box("tkhd", u32(3, 0, 0, 2, 0, ticks(total), 0, 0, 0, 0), u32(65_536, 0, 0, 0, 65_536, 0, 0, 0, 0x40000000, 0, 0)), box("mdia", box("mdhd", u32(0, 0, 0, SCALE, ticks(total)), u16(0x55c4, 0)), box("hdlr", u32(0, 0), Buffer.from("soun"), Buffer.alloc(13)), box("minf", box("stbl", box("stsd", u32(0, 1), box("mp4a", Buffer.alloc(28))), box("stts", u32(0, 1, 1, ticks(total)))))));
    return box("moov", box("mvhd", u32(0, 0, 0, SCALE, ticks(o.seconds ?? total), 0x10000), Buffer.alloc(10), u16(0), u32(65_536, 0, 0, 0, 65_536, 0, 0, 0, 0x40000000), Buffer.alloc(24), u32(3)), trak, ...(o.sound ? [sound] : []), ...(o.pieces ? [box("mvex", box("trex", u32(0, 1, 1, 0, 0, 0)))] : []));
  };
  const ftyp = box("ftyp", Buffer.from(o.brand ?? "isom"), u32(0), Buffer.from("isom"));
  if (o.pieces) {
    const parts = [ftyp, head(0)];
    for (let i = 0; i < c.chunks.length; i += o.pieces) {
      const some = c.chunks.slice(i, i + o.pieces);
      const plain = (offset: number): Buffer => box("moof", box("mfhd", u32(0, i + 1)), box("traf", box("tfhd", u32(0x20000, 1)), box("tfdt", u32(0, ticks(some[0]!.t))), box("trun", u32(0x701, some.length, offset, ...some.flatMap((x) => [ticks(x.d), x.data.length, x.key ? 0x2000000 : 0x1010000])))));
      const lean = (offset: number): Buffer => box("moof", box("mfhd", u32(0, i + 1)), box("traf", box("tfhd", u32(0x20028, 1, ticks(some[0]!.d), 0x1010000)), box("tfdt", u32(0, ticks(some[0]!.t))), box("trun", u32(0x205, some.length, offset, 0x2000000, ...some.map((x) => x.data.length)))));
      const moof = o.lean ? lean : plain;
      parts.push(moof(moof(0).length + 8), box("mdat", ...some.map((x) => x.data)));
    }
    return Buffer.concat(parts);
  }
  const all = Buffer.concat(list.map((x) => x.data));
  const mdat = o.mdat === "wide" ? Buffer.concat([u32(1), Buffer.from("mdat"), u32(0, all.length + 16), all]) : o.mdat === "open" ? Buffer.concat([u32(0), Buffer.from("mdat"), all]) : box("mdat", all);
  const skip = o.mdat === "wide" ? 16 : 8;
  return o.late ? Buffer.concat([ftyp, mdat, head(ftyp.length + skip)]) : Buffer.concat([ftyp, head(ftyp.length + head(0).length + skip), mdat]);
}

// ---- Đóng gói WebM ----
const el = (id: number[], ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from(id), Buffer.from([0x08]), u32(body.length), body]);
};
/** "live": máy ghi trực tiếp, không quay lại điền độ dài của cụm và của cả tệp. */
/** "groups": khung nằm trong BlockGroup thay cho SimpleBlock. "tick": một nhịp đồng hồ dài mấy nano giây. "hdr": số hiệu đường cong sáng trong mục Colour. */
export function webm(c: Coded, o: { live?: boolean; each?: number; groups?: boolean; tick?: number; hdr?: number } = {}): Buffer {
  const tick = o.tick ?? 1_000_000;
  const beats = (s: number): number => Math.round((s * 1e9) / tick);
  const name = c.codec.startsWith("avc1") ? "V_MPEG4/ISO/AVC" : c.codec === "vp8" ? "V_VP8" : "V_VP9";
  const total = c.chunks.reduce((a, x) => Math.max(a, x.t + x.d), 0);
  const real = Buffer.alloc(8);
  real.writeDoubleBE((total * 1e9) / tick);
  const info = el([0x15, 0x49, 0xa9, 0x66], el([0x2a, 0xd7, 0xb1], u32(tick)), ...(o.live ? [] : [el([0x44, 0x89], real)]));
  const tracks = el([0x16, 0x54, 0xae, 0x6b], el([0xae], el([0xd7], Buffer.from([1])), el([0x83], Buffer.from([1])), el([0x86], Buffer.from(name)), ...(c.setup ? [el([0x63, 0xa2], c.setup)] : []), el([0xe0], el([0xb0], u16(c.w)), el([0xba], u16(c.h)), ...(o.hdr ? [el([0x55, 0xb0], el([0x55, 0xb1], Buffer.from([9])), el([0x55, 0xba], Buffer.from([o.hdr])))] : []))));
  const open = (id: number[], ...parts: Buffer[]): Buffer => (o.live ? Buffer.concat([Buffer.from(id), Buffer.from([1, 255, 255, 255, 255, 255, 255, 255]), ...parts]) : el(id, ...parts));
  const each = o.each ?? 20;
  const clusters: Buffer[] = [];
  for (let i = 0; i < c.chunks.length; i += each) {
    const some = c.chunks.slice(i, i + each);
    const from = beats(some[0]!.t);
    const block = (x: Chunk, flags: number): Buffer[] => [Buffer.from([0x81]), u16(beats(x.t) - from), Buffer.from([flags]), x.data];
    clusters.push(open([0x1f, 0x43, 0xb6, 0x75], el([0xe7], u32(from)), ...some.map((x) => (o.groups ? el([0xa0], el([0xa1], ...block(x, 0)), ...(x.key ? [] : [el([0xfb], Buffer.from([1]))])) : el([0xa3], ...block(x, x.key ? 0x80 : 0))))));
  }
  return Buffer.concat([el([0x1a, 0x45, 0xdf, 0xa3], el([0x42, 0x82], Buffer.from("webm"))), open([0x18, 0x53, 0x80, 0x67], info, tracks, ...clusters)]);
}

/** GIF động nhiều khung một màu, để thử chớp: mỗi khung là một số thứ tự trong bảng bốn màu. */
export function gif(w: number, h: number, frames: number[], delay: number, colours = ["000000", "ffffff", "ff0000", "777777"]): Buffer {
  const out = [Buffer.from("GIF89a"), Buffer.from([w & 255, w >> 8, h & 255, h >> 8, 0x91, 0, 0]), Buffer.from(colours.join(""), "hex"), Buffer.from([0x21, 0xff, 11]), Buffer.from("NETSCAPE2.0"), Buffer.from([3, 1, 0, 0, 0])];
  for (const f of frames) {
    // Mã LZW dài ba bit; xoá bảng sau mỗi hai điểm nên độ dài mã không bao giờ đổi.
    const bits: number[] = [];
    for (let i = 0; i < w * h; i++) {
      if (i % 2 === 0) bits.push(4);
      bits.push(f);
    }
    bits.push(5);
    const bytes: number[] = [];
    let [acc, n] = [0, 0];
    for (const b of bits) {
      acc |= b << n;
      n += 3;
      while (n >= 8) {
        bytes.push(acc & 255);
        acc >>= 8;
        n -= 8;
      }
    }
    if (n) bytes.push(acc);
    out.push(Buffer.from([0x21, 0xf9, 4, 0, delay & 255, delay >> 8, 0, 0, 0x2c, 0, 0, 0, 0, w & 255, w >> 8, h & 255, h >> 8, 0, 2]));
    for (let i = 0; i < bytes.length; i += 255) out.push(Buffer.from([Math.min(255, bytes.length - i)]), Buffer.from(bytes.slice(i, i + 255)));
    out.push(Buffer.from([0]));
  }
  return Buffer.concat([...out, Buffer.from([0x3b])]);
}
