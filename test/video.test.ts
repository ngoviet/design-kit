import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { readMovie, type Track, VideoError } from "../src/video/container.js";
import { Clip } from "../src/video/decode.js";
import { type Flash, FlashMeter, gridFor } from "../src/video/flash.js";
import { Scenes } from "../src/video/scenes.js";
import { box, type Coded, encode, gif, mp4, studio, webm } from "./video-mau.js";

let browser: Browser;
let page: Page;
let clip: Clip;
let coded: Coded;
beforeAll(async () => {
  browser = (await launchBrowser(process.env)).browser;
  page = await studio(browser);
  clip = await Clip.open(browser);
  coded = await encode(page, { w: 320, h: 180, seconds: 2, draw: "g.fillStyle = i < 30 ? '#204060' : '#d0c090'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(10, 10, 60, 30);" });
}, 120_000);
afterAll(async () => {
  await clip.close();
  await browser.close();
});
const film = (b: Buffer): Track => readMovie(b).tracks.find((t) => t.kind === "video")!;
/** Thẻ video của trình duyệt đọc cùng tệp đó ra sao: một bộ đọc khác hẳn. */
const played = (b: Buffer, type: string): Promise<{ d: number; w: number; h: number; px: number[] } | undefined> => page.evaluate(async ({ s, type }) => {
  const v = document.createElement("video");
  v.muted = true;
  v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type }));
  const ok = await new Promise<boolean>((k) => {
    v.onseeked = () => k(true);
    v.onerror = () => k(false);
    v.onloadeddata = () => (v.currentTime = 0.5);
    setTimeout(() => k(false), 8000);
  });
  if (!ok) return undefined;
  const c = new OffscreenCanvas(v.videoWidth, v.videoHeight).getContext("2d")!;
  c.drawImage(v, 0, 0);
  const at = (x: number, y: number): number => c.getImageData(x, y, 1, 1).data[0]!;
  return { d: v.duration, w: v.videoWidth, h: v.videoHeight, px: [at(30, 25), at(v.videoWidth - 30, 25), at(30, v.videoHeight - 25), at(v.videoWidth - 30, v.videoHeight - 25)] };
}, { s: b.toString("base64"), type });

describe("đọc mục lục của tệp video", () => {
  it("MP4, MP4 chia mảnh, MOV, WebM, WebM ghi trực tiếp: cùng những khung hình đó", () => {
    const all: Array<[string, Buffer, string]> = [["MP4", mp4(coded), "MP4"], ["mục lục ở cuối", mp4(coded, { late: true }), "MP4"], ["chia mảnh", mp4(coded, { pieces: 13 }), "MP4"], ["MOV", mp4(coded, { brand: "qt  " }), "MOV"], ["WebM", webm(coded), "WebM"], ["WebM trực tiếp", webm(coded, { live: true }), "WebM"]];
    for (const [name, b, format] of all) {
      const m = readMovie(b);
      const t = film(b);
      expect([name, m.format, t.samples.length, t.w, t.h, t.name]).toEqual([name, format, 60, 320, 180, "VP9"]);
      expect(m.seconds, name).toBeCloseTo(2, 1);
      t.samples.forEach((s, i) => {
        expect(b.subarray(s.from, s.from + s.size).equals(coded.chunks[i]!.data), `${name}, khung ${i}`).toBe(true);
        expect(s.key).toBe(coded.chunks[i]!.key);
        expect(Math.abs(s.t - coded.chunks[i]!.t)).toBeLessThan(0.002);
      });
    }
  });
  it("những cách đóng gói ít gặp hơn: vẫn đúng từng khung", () => {
    const all: Array<[string, Buffer]> = [
      ["mdat 64 bit", mp4(coded, { mdat: "wide" })], ["mdat 64 bit, mục lục ở cuối", mp4(coded, { mdat: "wide", late: true })], ["mdat bỏ trống độ dài", mp4(coded, { mdat: "open" })],
      ["mảnh kiểu gọn", mp4(coded, { pieces: 30, lean: true })], ["WebM theo nhóm", webm(coded, { groups: true })], ["WebM nhịp nửa mili giây", webm(coded, { tick: 500_000 })],
    ];
    for (const [name, b] of all) {
      const t = film(b);
      expect([name, t.samples.length]).toEqual([name, 60]);
      expect(readMovie(b).seconds, name).toBeCloseTo(2, 1);
      t.samples.forEach((s, i) => {
        expect(b.subarray(s.from, s.from + s.size).equals(coded.chunks[i]!.data), `${name}, khung ${i}`).toBe(true);
        expect([name, i, s.key]).toEqual([name, i, coded.chunks[i]!.key]);
        expect(Math.abs(s.t - coded.chunks[i]!.t)).toBeLessThan(0.002);
      });
    }
  });
  it("khung B: giờ hiện ra khác giờ giải mã, và khung hiện đầu tiên là giây 0", () => {
    const d = 1 / 30;
    const t = film(mp4({ ...coded, chunks: coded.chunks.slice(0, 4) }, { shift: [d, 3 * d, 0, 0] }));
    expect(t.samples.map((s) => Math.round(s.t * 30))).toEqual([0, 3, 1, 2]);
  });
  it("tên loại nén HEVC và AV1 đúng như trình duyệt đòi; HDR thì biết là HDR", () => {
    const hevc = Buffer.concat([Buffer.from([1, 1, 0x60, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 93]), Buffer.alloc(10)]);
    const ten = Buffer.concat([Buffer.from([1, 2, 0x20, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 120]), Buffer.alloc(10)]);
    const as = (entry: string, conf: string, data: Buffer): [string, string | undefined] => {
      const t = film(mp4(coded, { as: { entry, conf, data } }));
      return [t.name, t.codec];
    };
    expect(as("hvc1", "hvcC", hevc)).toEqual(["HEVC", "hvc1.1.6.L93.B0"]);
    expect(as("hev1", "hvcC", ten)).toEqual(["HEVC", "hev1.2.4.L120.B0"]);
    expect(as("av01", "av1C", Buffer.from([0x81, 0x04, 0x0c, 0]))).toEqual(["AV1", "av01.0.04M.08"]);
    expect(as("av01", "av1C", Buffer.from([0x81, 0x08, 0x4c, 0]))).toEqual(["AV1", "av01.0.08M.10"]);
    expect([mp4(coded, { colr: 16 }), mp4(coded, { colr: 18 }), mp4(coded, { colr: 1 }), mp4(coded), webm(coded, { hdr: 16 }), webm(coded, { hdr: 1 })].map((b) => film(b).hdr)).toEqual([true, true, false, false, true, false]);
  });
  it("hệ màu: lấy ở mục colr, mục Colour, hay ở chính khung hình VP9; loại nén khác thì để trình duyệt tự đọc", () => {
    expect(film(mp4(coded, { colr: 16 })).colour).toEqual({ primaries: "bt2020", transfer: "pq", matrix: "bt2020-ncl", fullRange: false });
    expect(film(webm(coded, { hdr: 18 })).colour).toMatchObject({ transfer: "hlg", matrix: "bt2020-ncl" });
    // Byte thứ năm của khung độc lập VP9: ba bit đầu là hệ màu (1 = BT.601, 2 = BT.709).
    const as = (space: number): Coded => ({ ...coded, chunks: coded.chunks.map((c, i) => (i ? c : { ...c, data: Buffer.concat([c.data.subarray(0, 4), Buffer.from([(space << 5) | (c.data[4]! & 31)]), c.data.subarray(5)]) })) });
    expect([film(mp4(as(1))).colour?.matrix, film(mp4(as(2))).colour?.matrix]).toEqual(["smpte170m", "bt709"]);
    const hevc = Buffer.concat([Buffer.from([1, 1, 0x60, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 93]), Buffer.alloc(10)]);
    expect(film(mp4(coded, { colr: 16, as: { entry: "hvc1", conf: "hvcC", data: hevc } })).colour).toBeUndefined();
  });
  it("WebM: H.264 lấy tên từ cấu hình của nó; khung gói chung thì nói là không đọc được", () => {
    const setup = Buffer.from([1, 0x64, 0, 0x28, 0xff, 0xe1, 0, 0]);
    expect(film(webm({ ...coded, codec: "avc1.640028", setup }))).toMatchObject({ name: "H.264", codec: "avc1.640028", setup });
    const b = webm(coded);
    const first = b.indexOf(Buffer.concat([Buffer.from([0x81, 0, 0, 0x80]), coded.chunks[0]!.data.subarray(0, 8)]));
    b[first + 3] = 0x82;
    expect(() => readMovie(b)).toThrow(/lacing/);
  });
  it("biết mục lục nằm trước hay sau phần hình, và có tiếng hay không", () => {
    expect([mp4(coded), mp4(coded, { late: true }), webm(coded)].map((b) => readMovie(b).late)).toEqual([false, true, false]);
    expect([mp4(coded, { sound: true }), mp4(coded)].map((b) => readMovie(b).tracks.some((t) => t.kind === "sound"))).toEqual([true, false]);
  });
  it("trình duyệt mở đúng những tệp mẫu này, và cùng ra cỡ, độ dài", async () => {
    for (const [b, type] of [[mp4(coded), "video/mp4"], [mp4(coded, { late: true }), "video/mp4"], [webm(coded), "video/webm"], [mp4(coded, { turn: 90 }), "video/mp4"]] as const) {
      const v = await played(b, type);
      const t = film(b);
      const shown = t.turn % 180 ? [t.shown.h, t.shown.w] : [t.shown.w, t.shown.h];
      expect([v?.w, v?.h]).toEqual(shown);
      expect(v!.d).toBeCloseTo(readMovie(b).seconds, 1);
    }
  });
  it("không phải video thì nói rõ là gì", () => {
    expect(() => readMovie(Buffer.from("<!doctype html><title>không phải</title>"))).toThrow(/not an MP4, MOV or WebM/);
    const b = mp4(coded, { late: true });
    expect(() => readMovie(b.subarray(0, b.length - 1500))).toThrow(/no index \(moov\)/);
  });
  it("cắt và ghi đè ở bất cứ đâu cũng không treo, không ném lỗi lạ", () => {
    const small: Coded = { ...coded, chunks: coded.chunks.slice(0, 6).map((c) => ({ ...c, data: c.data.subarray(0, 40) })) };
    for (const b of [mp4(small, { sound: true }), mp4(small, { pieces: 2 }), webm(small), webm(small, { live: true })]) {
      const t0 = Date.now();
      for (let i = 0; i < b.length; i++) for (const v of [0, 1, 0x7f, 0xff]) {
        const bad = Buffer.from(b);
        bad[i] = v;
        try {
          readMovie(bad);
        } catch (e) {
          if (!(e instanceof VideoError)) throw new Error(`byte ${i} = ${v}: ${String(e)}`, { cause: e });
        }
      }
      for (let i = 16; i < b.length; i += 3) try {
        readMovie(b.subarray(0, i));
      } catch (e) {
        if (!(e instanceof VideoError)) throw new Error(`cắt ở ${i}: ${String(e)}`, { cause: e });
      }
      expect(Date.now() - t0).toBeLessThan(20_000);
    }
  });
  it("mục lục khai hàng tỉ khung hình thì từ chối, không cấp bộ nhớ theo", () => {
    const b = mp4(coded);
    const at = b.indexOf("stsz") + 8;
    b.writeUInt32BE(100, at);
    b.writeUInt32BE(0xfffffff0, at + 4);
    expect(() => readMovie(b)).toThrow(VideoError);
    for (const table of ["stco", "stsc", "stts", "stss"]) {
      const c = mp4(coded);
      c.writeUInt32BE(0xfffffff0, c.indexOf(table) + 8);
      expect(() => readMovie(c), table).toThrow(VideoError);
    }
  });
});

describe("giải mã", () => {
  const play = async (b: Buffer, until = 100): Promise<Array<{ t: number; px: Uint8Array }>> => {
    const t = film(b);
    const out: Array<{ t: number; px: Uint8Array }> = [];
    const size = t.turn % 180 ? { w: t.h, h: t.w } : { w: t.w, h: t.h };
    expect(await clip.play(b, t, gridFor(size.w, size.h), until, (at, px) => out.push({ t: at, px }))).toEqual({});
    return out;
  };
  it("ra đủ khung, đúng giờ, đúng màu tuyến tính của từng ô", async () => {
    const got = await play(mp4(coded));
    expect(got.length).toBe(60);
    got.forEach((f, i) => expect(f.t).toBeCloseTo(i / 30, 2));
    const g = gridFor(320, 180);
    expect([g.cols, g.rows]).toEqual([64, 36]);
    // #204060: kênh lam 96/255 → tuyến tính 0,117 → căn bậc hai × 255 = 87.
    const last = (px: Uint8Array): number[] => [...px.subarray(px.length - 3)];
    for (const [i, want] of [[5, [30, 58, 88]], [50, [205, 191, 143]]] as const) last(got[i]!.px).forEach((v, k) => expect(Math.abs(v - want[k]!), `khung ${i}, kênh ${k}: ${v}`).toBeLessThanOrEqual(8));
  });
  it("--seconds dừng ở đúng giây đó", async () => {
    const got = await play(webm(coded), 1);
    expect(got.length).toBe(30);
  });
  it("video máy điện thoại quay dọc được xoay đúng chiều, cả lúc đo lẫn lúc chụp", async () => {
    for (const turn of [0, 90, 180, 270]) {
      const b = mp4(coded, { turn });
      const t = film(b);
      expect(t.turn).toBe(turn);
      const size = turn % 180 ? { w: 180, h: 320 } : { w: 320, h: 180 };
      const g = gridFor(size.w, size.h);
      const frames: Uint8Array[] = [];
      await clip.play(b, t, g, 9, (_, px) => frames.push(px));
      const white = (x: number, y: number): boolean => frames[15]![(Math.floor(y * g.rows) * g.cols + Math.floor(x * g.cols)) * 3]! > 180;
      const v = await played(b, "video/mp4");
      const mine = [white(30 / size.w, 25 / size.h), white(1 - 30 / size.w, 25 / size.h), white(30 / size.w, 1 - 25 / size.h), white(1 - 30 / size.w, 1 - 25 / size.h)];
      expect(mine.filter(Boolean).length, `xoay ${turn}`).toBe(1);
      expect(mine, `xoay ${turn}`).toEqual(v!.px.map((x) => x > 200));
      const s = await clip.grab(b, t, t.samples[15]!.t);
      expect([s!.w, s!.h]).toEqual([size.w, size.h]);
    }
  });
  it("chụp đúng khung ở đúng giờ, kể cả khung không tự đứng một mình", async () => {
    const b = mp4(coded);
    const t = film(b);
    const colour = async (at: number): Promise<number[]> => {
      const s = (await clip.grab(b, t, t.samples[at]!.t))!;
      return page.evaluate(async (src) => {
        const i = new Image();
        i.src = src;
        await i.decode();
        const g = new OffscreenCanvas(i.width, i.height).getContext("2d")!;
        g.drawImage(i, 0, 0);
        return [...g.getImageData(300, 170, 1, 1).data.subarray(0, 3)];
      }, s.png);
    };
    const near = (a: number[], b: number[]): void => a.forEach((v, k) => expect(Math.abs(v - b[k]!)).toBeLessThanOrEqual(8));
    near(await colour(29), [0x20, 0x40, 0x60]);
    near(await colour(41), [0xd0, 0xc0, 0x90]);
  });
  it("H.264 cũng vậy", async () => {
    const h264 = await encode(page, { w: 320, h: 180, seconds: 1, codec: "avc1.42001f", draw: "g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);" });
    const b = mp4(h264);
    expect(film(b).codec).toMatch(/^avc1\.42/);
    expect((await play(b)).length).toBe(30);
  });
  it("khung hình bị phá thì báo lỗi, không coi là xong", async () => {
    const b = mp4(coded);
    const t = film(b);
    for (const s of t.samples.slice(20, 40)) b.fill(0xff, s.from, s.from + s.size);
    const got = await clip.play(b, t, gridFor(320, 180), 9, () => undefined);
    expect(got.fail).toBeTruthy();
  });
});

describe("đếm chớp", () => {
  const grid = gridFor(1920, 1080);
  /** level(x, y, t): độ sáng tuyến tính, hay ba kênh, của ô ở (x, y) tính theo phần của khung hình. */
  const run = (level: (x: number, y: number, t: number) => number | number[], o: { fps?: number; seconds?: number; w?: number; h?: number } = {}): Flash[] => {
    const g = gridFor(o.w ?? 1920, o.h ?? 1080);
    const m = new FlashMeter(g);
    const fps = o.fps ?? 30;
    for (let i = 0; i < fps * (o.seconds ?? 3); i++) {
      const px = new Uint8Array(g.cols * g.rows * 3);
      for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
        const v = level((x + 0.5) / g.cols, (y + 0.5) / g.rows, i / fps);
        const c = typeof v === "number" ? [v, v, v] : v;
        c.forEach((q, k) => (px[(y * g.cols + x) * 3 + k] = Math.round(Math.sqrt(q) * 255)));
      }
      m.push(i / fps, px);
    }
    return m.flashes;
  };
  /** Sóng vuông: "hz" lần chớp một giây. */
  const beat = (t: number, hz: number): boolean => Math.floor(t * hz * 2 + 1e-6) % 2 === 1;
  it("khung 10 độ là 341 × 256 khi xem toàn màn hình", () => {
    expect(grid).toEqual({ cols: 64, rows: 36, wide: 21, high: 16, need: 86 });
    expect(gridFor(1080, 1920)).toMatchObject({ cols: 27, rows: 48 });
  });
  it("bốn lần một giây trở lên là lỗi, ba lần thì không", () => {
    for (const hz of [4, 5, 7.5, 10, 15]) expect(run((_x, _y, t) => (beat(t, hz) ? 0.9 : 0.05)).map((f) => f.kind), `${hz} lần`).toEqual(["general"]);
    for (const hz of [1, 2, 3]) expect(run((_x, _y, t) => (beat(t, hz) ? 0.9 : 0.05)), `${hz} lần`).toEqual([]);
  });
  it("nói đúng từ lúc nào tới lúc nào và mấy lần một giây", () => {
    const [f] = run((_x, _y, t) => (t >= 2 && t < 4 && beat(t, 6) ? 0.9 : 0.05), { seconds: 6 });
    expect(f!.from).toBeGreaterThan(1.9);
    expect(f!.from).toBeLessThan(2.3);
    expect(f!.to).toBeGreaterThan(3.7);
    expect(f!.to).toBeLessThan(4.1);
    expect(f!.times).toBeGreaterThan(5.3);
    expect(f!.times).toBeLessThan(6.7);
    expect(f!.share).toBe(1);
  });
  it("đổi chưa tới 10% độ sáng, hay bên tối đã sáng trên 0,8, thì không phải chớp", () => {
    expect(run((_x, _y, t) => (beat(t, 6) ? 0.38 : 0.3))).toEqual([]);
    expect(run((_x, _y, t) => (beat(t, 6) ? 0.45 : 0.3)).length).toBe(1);
    expect(run((_x, _y, t) => (beat(t, 6) ? 1 : 0.84))).toEqual([]);
    expect(run((_x, _y, t) => (beat(t, 6) ? 1 : 0.7)).length).toBe(1);
  });
  it("vùng chớp nhỏ hơn một phần tư khung 10 độ thì đạt, lớn hơn thì không", () => {
    const patch = (side: number) => (x: number, y: number, t: number): number => (Math.abs(x - 0.5) * 64 < side / 2 && Math.abs(y - 0.5) * 36 < side / 2 && beat(t, 6) ? 0.9 : 0.05);
    expect(run(patch(8))).toEqual([]);
    expect(run(patch(11)).length).toBe(1);
  });
  it("vùng chớp rộng nhưng mỏng, trải ra ngoài khung 10 độ, thì chỉ tính phần nằm trong khung", () => {
    const strip = (rows: number) => (_x: number, y: number, t: number): number => (y * 36 < rows && beat(t, 6) ? 0.9 : 0.05);
    expect(run(strip(3))).toEqual([]);
    expect(run(strip(5)).length).toBe(1);
  });
  it("sáng dần tối dần vẫn là chớp; ánh sáng không đều cũng vậy", () => {
    expect(run((_x, _y, t) => 0.45 + 0.4 * Math.sin(t * 5 * 2 * Math.PI), { fps: 60 }).length).toBe(1);
    expect(run((x, _y, t) => 0.05 + (0.2 + 0.6 * x) * (0.5 + 0.5 * Math.sin(t * 5 * 2 * Math.PI)), { fps: 60 }).length).toBe(1);
  });
  it("đỉnh hay đáy lên xuống không đều thì vẫn đếm đủ từng lần", () => {
    // Lên dốc xuống dốc mười đoạn một giây; một nửa số đỉnh (hay số đáy) chỉ tới 0,3.
    const ramp = (at: number[]) => (_x: number, _y: number, t: number): number => {
      const k = Math.floor(t * 10 + 1e-6);
      return at[k % 4]! + (at[(k + 1) % 4]! - at[k % 4]!) * (t * 10 - k);
    };
    for (const at of [[0.02, 0.6, 0.02, 0.3], [0.6, 0.02, 0.6, 0.35]]) expect(run(ramp(at), { fps: 60 }).map((f) => f.kind), at.join(" ")).toEqual(["general"]);
  });
  it("khung đầu tiên đã sáng thì chưa phải một lần đổi", () => {
    expect(run((_x, _y, t) => (t < 1 && !beat(t, 3.7) ? 0.9 : 0.05))).toEqual([]);
  });
  it("đỏ này sang đỏ kia, màu chỉ xê dịch chút ít quanh ngưỡng đỏ bão hoà: không phải chớp đỏ", () => {
    expect(run((_x, _y, t) => (beat(t, 6) ? [0.5, 0.055, 0.055] : [0.5, 0.07, 0.07]))).toEqual([]);
  });
  it("chớp đỏ tính riêng, dù độ sáng gần như không đổi", () => {
    // Đỏ bão hoà sáng 0,2126 · 0,6 = 0,128; xám cùng độ sáng 0,128.
    const red = (_x: number, _y: number, t: number): number[] => (beat(t, 6) ? [0.6, 0, 0] : [0.128, 0.128, 0.128]);
    expect(run(red).map((f) => f.kind)).toEqual(["red"]);
    const slow = (_x: number, _y: number, t: number): number[] => (beat(t, 3) ? [0.6, 0, 0] : [0.128, 0.128, 0.128]);
    expect(run(slow)).toEqual([]);
    const green = (_x: number, _y: number, t: number): number[] => (beat(t, 6) ? [0, 0.18, 0] : [0.128, 0.128, 0.128]);
    expect(run(green)).toEqual([]);
  });
  it("chữ cuộn nhanh không phải chớp: từng ô có sáng tối, nhưng hàng này lên thì hàng kia xuống", () => {
    for (const [pitch, speed] of [[2, 12], [3, 14], [2, 9]] as const) {
      const text = (_x: number, y: number, t: number): number => ((((y * 36 + t * speed) % pitch) + pitch) % pitch < pitch / 2 ? 0.7 : 0.05);
      expect(run(text).filter((f) => f.kind !== "pattern"), `dòng ${pitch} ô, ${speed} ô/giây`).toEqual([]);
      // Khoảng cách dòng thật hiếm khi tròn đúng hai ô, và khi đó cả lời nhắc cũng không có.
      const real = (_x: number, y: number, t: number): number => ((((y * 36 + t * speed) % (pitch + 0.13)) + pitch + 0.13) % (pitch + 0.13) < pitch / 2 ? 0.7 : 0.05);
      expect(run(real), `dòng ${pitch + 0.13} ô, ${speed} ô/giây`).toEqual([]);
    }
  });
  it("ô cờ, sọc đảo màu tại chỗ thì nhắc mềm, vì trên lưới nó giống chữ cuộn; chậm thì thôi", () => {
    const board = (hz: number) => (x: number, y: number, t: number): number => ((Math.floor(x * 24) + Math.floor(y * 13) + (beat(t, hz) ? 1 : 0)) % 2 ? 0.9 : 0.02);
    expect(run(board(6)).map((f) => f.kind)).toEqual(["pattern"]);
    expect(run(board(3))).toEqual([]);
    const one = (x: number, _y: number, t: number): number => (beat(t, 6) !== x < 0.5 ? 0.9 : 0.02);
    expect(run(one).map((f) => f.kind)).toEqual(["general"]);
  });
  it("nhiễu hạt, cắt cảnh nhanh hai lần một giây thì không báo", () => {
    let s = 7;
    const noise = (): number => (s = (s * 16_807) % 2_147_483_647) / 2_147_483_647;
    expect(run(() => 0.3 + 0.15 * noise())).toEqual([]);
    expect(run((x, y, t) => [0.1, 0.6, 0.25, 0.8, 0.05, 0.5][Math.floor(t * 2)]! * (0.5 + 0.5 * x * y), { seconds: 3 })).toEqual([]);
  });
});

describe("GIF động", () => {
  it("đọc đủ khung và giờ", async () => {
    const g = gridFor(320, 180);
    const got = await clip.gif(gif(320, 180, [0, 1, 0, 1, 2], 20), g);
    expect([got.total, got.w, got.h]).toEqual([5, 320, 180]);
    expect(got.ends).toBeCloseTo(1, 2);
    expect(got.frames.map((f) => Math.round(f.t * 10) / 10)).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
    expect(got.frames.map((f) => f.px[0]! > 128)).toEqual([false, true, false, true, true]);
  });
  it("hỏng ở giữa thì vẫn nói được đã đọc tới đâu", async () => {
    const b = Buffer.concat([box("junk", Buffer.alloc(20))]);
    expect((await clip.gif(b, gridFor(10, 10))).fail).toBeTruthy();
  });
});

describe("chia cảnh, dải đen", () => {
  const g = gridFor(640, 360);
  const film = (seconds: number, level: (x: number, y: number, t: number) => number, fps = 10): Scenes => {
    const s = new Scenes(g);
    for (let i = 0; i < seconds * fps; i++) s.push(i / fps, Uint8Array.from({ length: g.cols * g.rows * 3 }, (_, k) => level(((k / 3) | 0) % g.cols, Math.floor(k / 3 / g.cols), i / fps)));
    return s;
  };
  it("mỗi cảnh một ảnh ở giữa cảnh; cảnh dài thì thêm ảnh", () => {
    const cut = film(9, (_x, _y, t) => [40, 200, 90][Math.floor(t / 3)]!);
    expect(cut.pick(3)).toEqual({ at: [1.4, 4.4, 7.4], scenes: 3 });
    expect(cut.pick(12).at).toHaveLength(3);
    expect(cut.pick(2).at).toHaveLength(2);
    const long = film(12, () => 90).pick(12);
    expect(long.scenes).toBe(1);
    expect(long.at.length).toBeGreaterThan(2);
  });
  it("đổi dần không có chỗ cắt vẫn ra nhiều cảnh; vài khung chuyển mờ thì không thành cảnh", () => {
    expect(film(6, (_x, _y, t) => 20 + t * 35).pick(12).scenes).toBeGreaterThan(2);
    // Hai cảnh ba giây, ở giữa là ba khung nhảy màu.
    expect(film(6.3, (_x, _y, t) => (t < 2.95 ? 30 : t < 3.05 ? 80 : t < 3.15 ? 130 : t < 3.25 ? 180 : 230)).pick(12).scenes).toBe(2);
  });
  it("không có khung nào, hay chỉ có vài khung, vẫn trả lời được", () => {
    expect(new Scenes(g).pick(5)).toEqual({ at: [], scenes: 0 });
    expect(film(0.2, () => 90).pick(5)).toEqual({ at: [0], scenes: 1 });
  });
  it("dải đen trên dưới, hay hai bên; một bên thôi thì không tính", () => {
    expect(film(1, (_x, y) => (y < 5 || y >= g.rows - 5 ? 4 : 150)).bars()).toMatchObject({ say: "at the top and bottom" });
    expect(film(1, (x) => (x < 14 || x >= g.cols - 14 ? 4 : 150)).bars()).toMatchObject({ say: "on the left and right" });
    expect(film(1, (_x, y) => (y < 8 ? 4 : 150)).bars()).toBeUndefined();
    expect(film(1, (x) => (x < 14 ? 4 : 150)).bars()).toBeUndefined();
  });
  it("cảnh tối, chữ trên nền đen, dải có lúc sáng lên: không phải dải đen", () => {
    expect(film(1, () => 4).bars()).toBeUndefined();
    expect(film(1, (x, y) => (y > 12 && y < 20 && x > 10 && x < 40 ? 240 : 4)).bars()).toBeUndefined();
    expect(film(2, (_x, y, t) => ((y < 5 || y >= g.rows - 5) && t < 1.5 ? 4 : 150)).bars()).toBeUndefined();
  });
});
