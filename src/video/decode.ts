import type { Browser, Page } from "playwright-core";
import { type Sample, sizeOf, type Track } from "./container.js";
import type { Grid } from "./flash.js";

/**
 * Giải mã khung hình bằng WebCodecs của trình duyệt. Trang nằm ở localhost vì WebCodecs chỉ mở ở nơi an toàn; mọi yêu cầu mạng đều do hàm này trả lời, không ra ngoài.
 * Tệp đi vào từng khúc nhỏ: một gói lệnh gửi cho trình duyệt không được quá 100 MB, và khung hình giải ra chiếm bộ nhớ gấp trăm lần lúc nén.
 */
const ORIGIN = "http://localhost:9";
const PIECE = 6 * 1024 * 1024;
const MANY = 60;
const STUCK = 60_000;
/** Ảnh chụp khung hình để người và agent xem: cạnh dài không quá ngần này. */
const SHOT = 1920;

export class DecodeError extends Error {}
export interface Shot {
  t: number;
  png: string;
  w: number;
  h: number;
}
interface Cells {
  times: number[];
  b64: string;
  fail?: string;
}
/** Mọi thứ trang cần biết về luồng hình. Gửi lại ở mỗi lần chụp, để lần chụp không dựa vào video mở trước đó. */
interface Opening {
  codec: string;
  setup?: string;
  colour?: Track["colour"];
  turn: number;
  w: number;
  h: number;
}
interface InPage {
  start(a: Opening & { cols: number; rows: number }): Promise<string | undefined>;
  feed(a: { list: Array<[size: number, t: number, key: boolean]>; b64: string; last: boolean }): Promise<Cells>;
  grab(a: Opening & { list: Array<[size: number, t: number, key: boolean]>; b64: string; at: number; most: number }): Promise<{ t: number; png: string; w: number; h: number } | { fail: string }>;
  still(a: { b64: string; cols: number; rows: number; most: number; at?: number[] }): Promise<{ total: number; w: number; h: number; ends: number; cells: Cells; shots: Array<{ t: number; png: string; w: number; h: number }>; fail?: string }>;
}
type Host = Window & { dkClip: InPage };

/** Chạy trong trang: phải tự đủ, không dùng gì ngoài thân hàm. */
function install(): void {
  const bytes = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const text = (d: Uint8Array): string => {
    let s = "";
    for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
  const FINE = 4;
  let set = { turn: 0, w: 0, h: 0, cols: 1, rows: 1 };
  const configOf = (a: Opening): VideoDecoderConfig => ({ codec: a.codec, ...(a.setup ? { description: bytes(a.setup) } : {}), ...(a.colour ? { colorSpace: a.colour as VideoColorSpaceInit } : {}) });
  let small: OffscreenCanvasRenderingContext2D;
  let decoder: VideoDecoder | undefined;
  let fail: string | undefined;
  let done: Array<{ t: number; px: Uint8Array }> = [];
  /** Vẽ khung hình đã xoay đúng chiều, phủ kín khung cho trước. */
  const draw = (g: OffscreenCanvasRenderingContext2D, f: VideoFrame, w: number, h: number): void => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.translate(w / 2, h / 2);
    g.rotate((set.turn * Math.PI) / 180);
    const [a, b] = set.turn % 180 ? [h, w] : [w, h];
    g.drawImage(f, -a / 2, -b / 2, a, b);
  };
  const measure = (f: VideoFrame): Uint8Array => {
    const { cols, rows } = set;
    const wide = cols * FINE;
    small.setTransform(1, 0, 0, 1, 0, 0);
    small.fillStyle = "#fff";
    small.fillRect(0, 0, wide, rows * FINE);
    draw(small, f, wide, rows * FINE);
    const d = small.getImageData(0, 0, wide, rows * FINE).data;
    const px = new Uint8Array(cols * rows * 3);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) for (let k = 0; k < 3; k++) {
      let s = 0;
      for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) s += lin[d[((y * FINE + j) * wide + x * FINE + i) * 4 + k]!]!;
      px[(y * cols + x) * 3 + k] = Math.round(Math.sqrt(s / FINE ** 2) * 255);
    }
    return px;
  };
  const shoot = async (f: VideoFrame, most: number): Promise<{ t: number; png: string; w: number; h: number }> => {
    const k = Math.min(1, most / Math.max(set.w, set.h));
    const [w, h] = [Math.max(1, Math.round(set.w * k)), Math.max(1, Math.round(set.h * k))];
    const c = new OffscreenCanvas(w, h);
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    draw(g, f, w, h);
    return { t: f.timestamp / 1e6, png: text(new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer())), w, h };
  };
  const cells = (): Cells => {
    const n = done.length ? done[0]!.px.length : 0;
    const all = new Uint8Array(n * done.length);
    done.forEach((x, i) => all.set(x.px, i * n));
    const out: Cells = { times: done.map((x) => x.t), b64: text(all), ...(fail ? { fail } : {}) };
    done = [];
    return out;
  };
  const why = (e: unknown): string => ((e as Error).message || String(e)).slice(0, 200);
  const canvas = (): void => {
    small = new OffscreenCanvas(set.cols * FINE, set.rows * FINE).getContext("2d", { willReadFrequently: true })!;
    small.imageSmoothingQuality = "medium";
  };
  const queue = async (d: VideoDecoder, list: Array<[number, number, boolean]>, data: Uint8Array<ArrayBuffer>): Promise<void> => {
    let at = 0;
    for (const [size, t, key] of list) {
      if (d.state !== "configured") return;
      d.decode(new EncodedVideoChunk({ type: key ? "key" : "delta", timestamp: Math.round(t * 1e6), data: data.subarray(at, (at += size)) }));
      while (d.decodeQueueSize > 8) await new Promise((ok) => setTimeout(ok, 1));
    }
  };
  (window as unknown as Host).dkClip = {
    async start(a) {
      if (!("VideoDecoder" in window)) return "this browser has no WebCodecs";
      set = a;
      const config = configOf(a);
      const ok = await VideoDecoder.isConfigSupported(config).then((r) => r.supported, () => false);
      if (!ok) return "unsupported";
      canvas();
      decoder = new VideoDecoder({
        output: (f) => {
          done.push({ t: f.timestamp / 1e6, px: measure(f) });
          f.close();
        },
        error: (e) => (fail ??= why(e)),
      });
      decoder.configure(config);
      return undefined;
    },
    async feed({ list, b64, last }) {
      try {
        await queue(decoder!, list, bytes(b64));
        if (last && decoder!.state === "configured") await decoder!.flush();
      } catch (e) {
        fail ??= why(e);
      }
      return cells();
    },
    async grab({ list, b64, at, most, ...a }) {
      set = { ...set, ...a };
      const got: Array<Promise<{ t: number; png: string; w: number; h: number }>> = [];
      let bad: string | undefined;
      // Khung đứng gần giờ cần chụp nhất; các khung khác giải ra rồi bỏ.
      const want = Math.round(at * 1e6);
      const d = new VideoDecoder({
        output: (f) => {
          if (Math.abs(f.timestamp - want) <= 1) got.push(shoot(f, most).finally(() => f.close()));
          else f.close();
        },
        error: (e) => (bad ??= why(e)),
      });
      try {
        d.configure(configOf(a));
        await queue(d, list, bytes(b64));
        if (d.state === "configured") await d.flush();
      } catch (e) {
        bad ??= why(e);
      }
      if (d.state !== "closed") d.close();
      return got.length ? got[0]! : { fail: bad ?? "no picture came out" };
    },
    async still({ b64, cols, rows, most, at }) {
      const none = { total: 0, w: 0, h: 0, ends: 0, cells: { times: [], b64: "" }, shots: [] };
      if (!("ImageDecoder" in window)) return { ...none, fail: "this browser has no ImageDecoder" };
      const d = new ImageDecoder({ data: bytes(b64), type: "image/gif" });
      const shots: Array<{ t: number; png: string; w: number; h: number }> = [];
      let ends = 0;
      let i = 0;
      try {
        await d.tracks.ready;
        await d.completed;
        for (const total = d.tracks.selectedTrack!.frameCount; i < total; i++) {
          const { image } = await d.decode({ frameIndex: i });
          if (!i) {
            set = { turn: 0, w: image.displayWidth, h: image.displayHeight, cols, rows };
            canvas();
          }
          const t = image.timestamp / 1e6;
          if (at) {
            if (at.some((x) => Math.abs(x - t) < 1e-4)) shots.push(await shoot(image, most));
          } else done.push({ t, px: measure(image) });
          ends = t + (image.duration ?? 100_000) / 1e6;
          image.close();
        }
        return { total: i, w: set.w, h: set.h, ends, cells: cells(), shots };
      } catch (e) {
        return { total: i, w: set.w, h: set.h, ends, cells: cells(), shots, fail: why(e) };
      }
    },
  };
}

const inTime = <T>(work: Promise<T>, what: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([work, new Promise<never>((_, no) => (timer = setTimeout(() => no(new DecodeError(`${what} took over ${STUCK / 1000} s`)), STUCK)))]).finally(() => clearTimeout(timer));
};
type OnFrame = (t: number, px: Uint8Array) => void;
const unpack = (c: Cells, each: OnFrame): void => {
  const all = Buffer.from(c.b64, "base64");
  const n = c.times.length ? all.length / c.times.length : 0;
  c.times.forEach((t, i) => each(t, all.subarray(i * n, (i + 1) * n)));
};
const opening = (t: Track): Opening => ({ codec: t.codec!, ...(t.setup ? { setup: t.setup.toString("base64") } : {}), ...(t.colour ? { colour: t.colour } : {}), turn: t.turn, ...sizeOf(t) });
const pack = (b: Buffer, list: Sample[]): { list: Array<[number, number, boolean]>; b64: string } => ({ list: list.map((s) => [s.size, s.t, s.key]), b64: Buffer.concat(list.map((s) => b.subarray(s.from, s.from + s.size))).toString("base64") });

export class Clip {
  private constructor(private readonly page: Page) {}
  static async open(browser: Browser): Promise<Clip> {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.route("**/*", (r) => (r.request().url() === `${ORIGIN}/` ? r.fulfill({ contentType: "text/html", body: "<!doctype html><title>design-kit</title>" }) : r.abort()));
    await page.goto(`${ORIGIN}/`);
    await page.evaluate(install);
    return new Clip(page);
  }
  /** Trang thường, để vẽ và đo ảnh chụp. */
  get desk(): Page {
    return this.page;
  }
  async close(): Promise<void> {
    await this.page.context().close().catch(() => undefined);
  }

  /** Giải mã mọi khung hình bắt đầu trước giây "until". Trả về lý do nếu trình duyệt không giải được. */
  async play(b: Buffer, t: Track, g: Grid, until: number, each: OnFrame): Promise<{ unsupported?: string; fail?: string }> {
    const no = await inTime(this.page.evaluate((a) => (window as unknown as Host).dkClip.start(a), { ...opening(t), cols: g.cols, rows: g.rows }), "opening the video");
    if (no) return { unsupported: no };
    const list = t.samples.slice(0, t.samples.findLastIndex((s) => s.t < until) + 1);
    for (let i = 0; i < list.length; ) {
      const some: Sample[] = [];
      for (let bytes = 0; i < list.length && some.length < MANY && (!some.length || bytes + list[i]!.size <= PIECE); i++) {
        some.push(list[i]!);
        bytes += list[i]!.size;
      }
      const got = await inTime(this.page.evaluate((a) => (window as unknown as Host).dkClip.feed(a), { ...pack(b, some), last: i >= list.length }), `decoding at ${some[0]!.t.toFixed(1)} s`);
      unpack(got, (at, px) => at < until && each(at, px));
      if (got.fail) return { fail: got.fail };
    }
    return {};
  }

  /** Chụp khung hình hiện ở đúng giờ "at" (giờ của một khung có thật): giải lại từ khung độc lập gần nhất phía trước. */
  async grab(b: Buffer, t: Track, at: number): Promise<Shot | undefined> {
    const me = t.samples.findIndex((s) => Math.abs(s.t - at) < 1e-4);
    if (me < 0) return undefined;
    let from = me;
    // Vài khung đứng sau khung độc lập trong tệp lại hiện ra trước nó và tựa vào đoạn trước nữa (máy điện thoại quay HEVC): phải lùi thêm một đoạn.
    while (from > 0 && !(t.samples[from]!.key && t.samples[from]!.t <= t.samples[me]!.t)) from--;
    // Khung cần chụp có thể tựa vào vài khung đứng sau nó trong tệp.
    const list = t.samples.slice(from, me + 1);
    const got = await inTime(this.page.evaluate((a) => (window as unknown as Host).dkClip.grab(a), { ...opening(t), ...pack(b, list), at, most: SHOT }), `taking the picture at ${at.toFixed(1)} s`);
    return "fail" in got ? undefined : { ...got, png: `data:image/png;base64,${got.png}` };
  }

  /** Ảnh GIF động: lượt đầu đo mọi khung, lượt sau (có "at") chụp. */
  async gif(b: Buffer, g: Grid, at?: number[]): Promise<{ total: number; w: number; h: number; ends: number; frames: Array<{ t: number; px: Uint8Array }>; shots: Shot[]; fail?: string }> {
    const got = await inTime(this.page.evaluate((a) => (window as unknown as Host).dkClip.still(a), { b64: b.toString("base64"), cols: g.cols, rows: g.rows, most: SHOT, ...(at ? { at } : {}) }), "reading the GIF");
    const frames: Array<{ t: number; px: Uint8Array }> = [];
    unpack(got.cells, (t, px) => frames.push({ t, px }));
    return { ...got, frames, shots: got.shots.map((s) => ({ ...s, png: `data:image/png;base64,${s.png}` })) };
  }
}
