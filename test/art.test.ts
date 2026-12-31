// Các phần thuần tính toán của check-art: đọc PSD, đọc CDR, tách nét chữ, phán xét. Không mở trình duyệt.
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { CdrError, isOldCdr, readCdr } from "../src/art/cdr.js";
import { inkByColour, inkByMask, type Ink, isInk, look, passing, type Read } from "../src/art/ink.js";
import { type ArtPage, fontFindings, judge, placeFindings, plainFont, printFindings, type Show, type Words } from "../src/art/judge.js";
import { PLACES } from "../src/art/places.js";
import { parseEngine, PsdError, readPsd } from "../src/art/psd.js";
import { parseRegions } from "../src/art/regions.js";
import { wholePicture } from "../src/art/whole.js";
import { luminance, ratio } from "../src/image/pixels.js";
import { bitmap, type C, cdr, pngOf, psd, stroke, type T } from "./art-mau.js";

const NAVY: C = [16, 32, 64];
const WHITE: C = [255, 255, 255];
const title: T = { text: "Nồi cơm điện", box: { x: 20, y: 30, w: 140, h: 24 }, colors: [WHITE], size: 24 };
/** Điểm ảnh RGB của PNG do bộ đọc PSD ghi ra. */
function pixels(png: Buffer): { w: number; h: number; at: (x: number, y: number) => number[]; chunks: string[] } {
  const parts: Buffer[] = [];
  const chunks: string[] = [];
  for (let i = 8; i < png.length; i += png.readUInt32BE(i) + 12) {
    chunks.push(png.toString("latin1", i + 4, i + 8));
    if (chunks.at(-1) === "IDAT") parts.push(png.subarray(i + 8, i + 8 + png.readUInt32BE(i)));
  }
  const [w, h, raw] = [png.readUInt32BE(16), png.readUInt32BE(20), inflateSync(Buffer.concat(parts))];
  return { w, h, chunks, at: (x, y) => [...raw.subarray(y * (w * 3 + 1) + 1 + x * 3, y * (w * 3 + 1) + 4 + x * 3)] };
}
const got = (r: Read): Ink => {
  if (!isInk(r)) throw new Error(r.why);
  return r;
};

describe("đọc PSD", () => {
  for (const method of [0, 1, 2, 3] as const) for (const depth of [8, 16] as const) for (const big of [false, true]) {
    it(`nén kiểu ${method}, ${depth} bit, ${big ? "PSB" : "PSD"}: chữ, khuôn nét và ảnh ghép`, () => {
      const f = readPsd(psd({ w: 200, h: 90, bg: NAVY, texts: [title], method, depth, big, dpi: 300 }));
      expect([f.w, f.h, f.mode, f.depth, f.dpi, f.layers, f.blind]).toEqual([200, 90, "RGB", depth, 300, 1, undefined]);
      const t = f.texts[0]!;
      expect([t.layer, t.text, t.sizes, t.fonts, t.colors, t.bold, t.box]).toEqual(["Nồi cơm điện", "Nồi cơm điện", [24], ["Arial-BoldMT"], [WHITE], true, title.box]);
      expect([...t.mask!.v.subarray(140 * 5, 140 * 5 + 16)]).toEqual(Array.from({ length: 16 }, (_, x) => stroke(x)));
      const png = pixels(f.picture(1).png);
      expect([png.w, png.h, png.at(2, 2), png.at(22, 40), png.at(30, 40)]).toEqual([200, 90, NAVY, WHITE, NAVY]);
    });
  }
  it("cỡ chữ nhân với phép phóng của lớp; đoạn chỉ có dấu xuống dòng không tính", () => {
    const f = readPsd(psd({ w: 200, h: 90, bg: NAVY, texts: [{ ...title, scale: 2.5, colors: [WHITE, [255, 200, 0]], sizes: [10, 16] }] }));
    expect(f.texts[0]!.sizes).toEqual([25, 40]);
    expect(f.texts[0]!.colors).toHaveLength(2);
  });
  it("lớp tắt, và lớp trong nhóm tắt, chỉ được đếm; nhóm lồng sâu ghi bằng khoá lsdk cũng vậy", () => {
    for (const divider of ["lsct", "lsdk"] as const) {
      const f = readPsd(psd({ w: 200, h: 90, bg: NAVY, divider, hiddenGroups: ["cũ"], texts: [title, { ...title, text: "Tắt", hidden: true }, { ...title, text: "Bản cũ", group: "cũ" }, { ...title, text: "Bản mới", group: "mới" }] }));
      expect([f.texts.map((t) => t.text), f.hiddenTexts, f.layers]).toEqual([["Nồi cơm điện", "Bản mới"], 2, 4]);
    }
  });
  it("không có bức hình đo được thì nói vì sao, chữ vẫn đọc được", () => {
    const why = (o: object): string | undefined => {
      const f = readPsd(psd({ w: 60, h: 60, bg: NAVY, texts: [{ ...title, box: { x: 4, y: 4, w: 40, h: 20 } }], ...o }));
      expect(f.texts).toHaveLength(1);
      expect(() => f.picture(1)).toThrow(PsdError);
      return f.blind;
    };
    expect(why({ merged: false })).toContain("Maximize PSD and PSB File Compatibility");
    expect(why({ mode: 4 })).toContain("CMYK");
    expect(why({ mode: 9 })).toContain("Lab");
    expect(why({ depth: 32 })).toContain("32 bits");
  });
  it("lớp chữ tràn ra ngoài ảnh: khuôn nét chỉ giữ phần nằm trong ảnh", () => {
    const f = readPsd(psd({ w: 100, h: 60, bg: NAVY, texts: [{ ...title, box: { x: -14, y: 50, w: 140, h: 24 } }] }));
    expect(f.texts[0]!.box).toEqual({ x: -14, y: 50, w: 140, h: 24 });
    expect(f.texts[0]!.mask!.at).toEqual({ x: 0, y: 50, w: 100, h: 10 });
    expect([...f.texts[0]!.mask!.v.subarray(0, 16)]).toEqual(Array.from({ length: 16 }, (_, x) => stroke(x + 14)));
  });
  it("ảnh xám ra ba kênh bằng nhau; thu nhỏ thì lấy trung bình", () => {
    const f = readPsd(psd({ w: 41, h: 20, bg: (x) => (x % 2 ? [200, 200, 200] : [100, 100, 100]), mode: 1 }));
    expect(pixels(f.picture(1).png).at(1, 0)).toEqual([200, 200, 200]);
    const half = f.picture(2);
    expect([half.w, half.h, pixels(half.png).at(3, 3)]).toEqual([20, 10, [150, 150, 150]]);
  });
  it("tệp cắt cụt hay bị phá ở bất cứ đâu cũng chỉ ném PsdError", () => {
    const whole = psd({ w: 60, h: 40, bg: NAVY, texts: [{ ...title, box: { x: 4, y: 4, w: 40, h: 20 } }] });
    let cut = 0;
    const open = (b: Buffer): void => {
      try {
        const f = readPsd(b);
        if (!f.blind) f.picture(1);
      } catch (e) {
        if (!(e instanceof PsdError)) throw e;
        cut++;
      }
    };
    for (let n = 4; n < whole.length; n += 7) open(whole.subarray(0, n));
    expect(cut).toBeGreaterThan(100);
    for (let i = 4; i < whole.length; i += 3) {
      const b = Buffer.from(whole);
      b[i] = 255;
      open(b);
    }
    expect(() => readPsd(Buffer.from("GIF89a"))).toThrow("not a Photoshop file");
  }, 60_000);
  it("EngineData: dấu ngoặc đã thoát, số, mảng, ngoặc đóng thừa", () => {
    expect(parseEngine(Buffer.from("<< /A (a\\)b) /B [ 1 -2.5 true ] /C << /D (x) >> >> >> ]", "latin1"))).toEqual({ A: "a)b", B: [1, -2.5, true], C: { D: "x" } });
    expect(parseEngine(Buffer.from("[[[[", "latin1"))).toEqual([[[[]]]]);
  });
});

describe("đọc CDR", () => {
  it("lấy phông, khổ, chữ, ảnh liên kết và ảnh xem trước", () => {
    const f = readCdr(cdr({ fonts: ["Arial", "Mali"], links: ["D:\\anh\\noi.tif"] }));
    expect([f.made, f.size, f.pages, f.fonts, f.links, f.texts]).toEqual(["CorelDRAW 2020", "210 x 297 mm", 2, ["Arial", "Mali"], ["D:\\anh\\noi.tif"], ["Nồi cơm điện & chảo"]]);
    expect(f.preview!.toString("latin1", 1, 4)).toBe("PNG");
  });
  it("gói zip khác, gói hỏng, và tệp đời cũ", () => {
    expect(() => readCdr(cdr({ type: "application/epub+zip" }))).toThrow(CdrError);
    expect(() => readCdr(cdr().subarray(0, 300))).toThrow(CdrError);
    expect(isOldCdr(Buffer.from("RIFF\0\0\0\0CDRAvrsn", "latin1"))).toBe(true);
    expect(isOldCdr(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1"))).toBe(false);
  });
});

/** Vạch chữ trong khung 140 × 24 tại (20, 30), trên nền tuỳ ý. */
const board = (ink: C | ((x: number) => C), bg: (x: number, y: number) => C) => bitmap(200, 90, (x, y) => {
  const [dx, dy] = [x - 20, y - 30];
  const base = bg(x, y);
  if (dx < 0 || dy < 0 || dx >= 140 || dy >= 24) return base;
  const a = stroke(dx) / 255;
  const c = typeof ink === "function" ? ink(dx) : ink;
  return base.map((v, i) => Math.round(v * (1 - a) + c[i]! * a)) as C;
});
const BOX = { x: 16, y: 26, w: 148, h: 32 };
const MASK = Uint8Array.from({ length: 140 * 24 }, (_, i) => stroke(i % 140));
const both = (bm: ReturnType<typeof board>, near: C): Ink[] => [got(inkByColour(bm, BOX, near, 1)), got(inkByMask(bm, title.box, MASK, 1, 1))];

describe("tách nét chữ", () => {
  it("ra đúng màu chữ, màu nền, tỉ lệ, khung; màu khai chỉ cần gần đúng", () => {
    for (const r of both(board([200, 60, 40], () => NAVY), [215, 70, 60])) {
      expect(r.fg).toEqual([200, 60, 40]);
      expect(r.bg).toEqual(NAVY);
      expect(r.ratio).toBeCloseTo(ratio(luminance(200, 60, 40), luminance(...NAVY)), 5);
      expect(r.box.y).toBe(30);
      expect(r.box.h).toBe(24);
    }
  });
  it("chữ vắt qua hai nền: tỉ lệ và màu nền cùng nói về phần kém", () => {
    for (const r of both(board(WHITE, (x) => (x < 120 ? NAVY : [240, 200, 180])), WHITE)) {
      expect(r.bg).toEqual([240, 200, 180]);
      expect(r.ratio).toBeCloseTo(ratio(1, luminance(240, 200, 180)), 5);
      expect(r.light).toBeGreaterThan(r.dark * 10);
    }
  });
  it("lớp nhiều màu: màu kém nhất quyết định, dù nó chiếm ít hơn", () => {
    const bm = board((x) => (x < 100 ? [20, 20, 20] : [0, 255, 0]), () => WHITE);
    const r = got(inkByMask(bm, title.box, MASK, 1, 1));
    expect(r.fg).toEqual([0, 255, 0]);
    expect(r.ratio).toBeLessThan(1.5);
  });
  it("lớp hai màu trên hai nền: mỗi màu so với nền của chính nó", () => {
    const box = { x: 20, y: 30, w: 560, h: 24 };
    const inked = (x: number, y: number): boolean => x >= 20 && x < 580 && y >= 30 && y < 54 && (x - 20) % 14 < 6;
    const bm = bitmap(600, 90, (x, y) => ((x < 300) === inked(x, y) ? WHITE : NAVY));
    const mask = Uint8Array.from({ length: 560 * 24 }, (_, i) => ((i % 560) % 14 < 6 ? 255 : 0));
    expect(got(inkByMask(bm, box, mask, 1, 1)).ratio).toBeGreaterThan(12);
  });
  it("hai chữ cái cuối dòng gần trùng màu nền: dưới một phần mười nét vẫn là lỗi; cùng chỗ đó mà màu rõ thì không", () => {
    const wide = { x: 20, y: 30, w: 560, h: 24 };
    const mask = Uint8Array.from({ length: 560 * 24 }, (_, i) => stroke(i % 560));
    const tail = (c: C) => bitmap(620, 90, (x, y) => {
      const a = x >= 20 && x < 580 && y >= 30 && y < 54 ? stroke(x - 20) / 255 : 0;
      return WHITE.map((v, i) => Math.round(v * (1 - a) + (x >= 552 ? c : ([20, 20, 20] as C))[i]! * a)) as C;
    });
    const bad = got(inkByMask(tail([255, 255, 240]), wide, mask, 1, 1));
    expect([bad.fg, bad.ratio < 1.1, bad.lost]).toEqual([[255, 255, 240], true, { n: 2, of: 40 }]);
    const good = got(inkByMask(tail([170, 0, 20]), wide, mask, 1, 1));
    expect([good.ratio > 6, good.lost]).toEqual([true, undefined]);
  });
  it("chữ cái đứng trên một miếng gần màu chữ: lớp Photoshop thì là lỗi, ảnh phẳng thì là chưa chắc", () => {
    const wide = { x: 20, y: 30, w: 560, h: 24 };
    const mask = Uint8Array.from({ length: 560 * 24 }, (_, i) => stroke(i % 560));
    const bm = bitmap(620, 90, (x, y) => {
      const a = x >= 20 && x < 580 && y >= 30 && y < 54 ? stroke(x - 20) / 255 : 0;
      return (x >= 550 && x < 566 ? ([214, 214, 214] as C) : NAVY).map((v) => Math.round(v * (1 - a) + 255 * a)) as C;
    });
    const layer = got(inkByMask(bm, wide, mask, 1, 1));
    expect([layer.bg, layer.lost]).toEqual([[214, 214, 214], { n: 1, of: 40 }]);
    const flat = got(inkByColour(bm, { x: 16, y: 26, w: 568, h: 32 }, WHITE, 1));
    expect(flat.ratio).toBeGreaterThan(10);
    expect(flat.doubt).toContain("one spot the size of a letter has nearly the colour of the letters behind it");
  });
  it("mảng cùng màu chữ nằm trong khung thì không đo; nằm ngoài khung thì đo", () => {
    const bm = board(WHITE, (x, y) => (x >= 120 && x < 175 && y >= 24 && y < 62 ? WHITE : NAVY));
    expect((inkByColour(bm, BOX, WHITE, 1) as { why: string }).why).toContain("a patch with the colour of the letters");
    expect(got(inkByColour(bm, { x: 18, y: 28, w: 88, h: 28 }, WHITE, 1)).bg).toEqual(NAVY);
  });
  it("viền ôm kín nét được ghi riêng; viền một bên thì không", () => {
    // Nét dày 20, cách nhau 60, viền đỏ dày 6 quanh nét, trên nền gần trắng.
    const at = (red: (d: number) => boolean) => bitmap(400, 140, (x, y) => {
      const [dx, dy] = [((x - 40) % 60) - 30, Math.max(40 - y, y - 99)];
      if (x < 40 || x >= 340) return [235, 235, 235];
      const side = Math.abs(dx) - 10;
      if (side < 0 && dy < 0) return WHITE;
      return Math.max(side, dy) < 6 && red(dx) ? [170, 0, 20] : [235, 235, 235];
    });
    const box = { x: 30, y: 30, w: 320, h: 80 };
    const all = got(inkByColour(at(() => true), box, WHITE, 1));
    expect([all.ratio < 1.5, all.rim?.c]).toEqual([true, [170, 0, 20]]);
    expect(got(inkByColour(at((d) => d > 0), box, WHITE, 1)).rim).toBeUndefined();
  });
  it("ảnh rất lớn được thu nhỏ để đo, khung và độ trải vẫn trả về cỡ thật", () => {
    const bm = bitmap(3400, 1100, (x, y) => (x >= 200 && x < 3200 && y >= 200 && y < 900 && (x - 200) % 200 < 80 ? WHITE : NAVY));
    const r = got(inkByColour(bm, { x: 180, y: 180, w: 3040, h: 740 }, WHITE, 1));
    expect([r.fg, r.bg]).toEqual([WHITE, NAVY]);
    expect([Math.abs(r.box.x - 200) < 8, Math.abs(r.box.h - 700) < 12, Math.abs(r.spreads[0]! - 202) < 5, Math.abs(r.holes[0]! - 120) < 8]).toEqual([true, true, true, true]);
  });
  it("ảnh thu nhỏ hai lần vẫn đo đúng chỗ", () => {
    const small = bitmap(100, 45, (x, y) => (x >= 10 && x < 80 && y >= 15 && y < 27 && (x - 10) % 7 < 3 ? WHITE : NAVY));
    const mask = Uint8Array.from({ length: 140 * 24 }, (_, i) => ((i % 140) % 14 < 6 ? 255 : 0));
    const r = got(inkByMask(small, title.box, mask, 2, 1));
    expect([r.fg, r.bg]).toEqual([WHITE, NAVY]);
  });
  it("khai sai màu: nói các màu có trong khung, không trả số", () => {
    const r = inkByColour(board([200, 60, 40], () => NAVY), BOX, [0, 200, 0], 1);
    expect(isInk(r)).toBe(false);
    expect((r as { why: string }).why).toMatch(/nothing in the box is close to #00c800: its main colours are #102040, #c83c28/);
  });
  it("khung trùm ra ngoài tấm nền mang màu chữ thì không đo; vẽ gọn trong tấm nền thì đo được", () => {
    const bm = board(WHITE, (x, y) => (x > 10 && x < 170 && y > 20 && y < 64 ? NAVY : WHITE));
    expect((inkByColour(bm, { x: 2, y: 12, w: 176, h: 60 }, WHITE, 1) as { why: string }).why).toContain("outside the panel");
    expect(got(inkByColour(bm, { x: 20, y: 30, w: 140, h: 24 }, WHITE, 1)).bg).toEqual(NAVY);
  });
  it("nút chữ trắng, lề 6 điểm, trên trang trắng: vẫn đo được nền của nút", () => {
    const bm = board(WHITE, (x, y) => (x >= 14 && x < 166 && y >= 24 && y < 60 ? NAVY : WHITE));
    expect(got(inkByColour(bm, { x: 20, y: 30, w: 140, h: 24 }, WHITE, 1)).bg).toEqual(NAVY);
  });
  it("chữ cùng màu với nền: không trả số nào", () => {
    expect(isInk(inkByColour(bitmap(200, 90, () => WHITE), BOX, WHITE, 1))).toBe(false);
  });
  it("khung nằm ngoài ảnh, lớp không có nét", () => {
    expect(isInk(inkByColour(board(WHITE, () => NAVY), { x: 400, y: 10, w: 50, h: 20 }, WHITE, 1))).toBe(false);
    expect((inkByMask(board(WHITE, () => NAVY), title.box, new Uint8Array(140 * 24), 1, 1) as { why: string }).why).toContain("no visible letters");
  });
  it("hai dòng: mỗi dòng một độ trải, không gộp thành một chữ cao gấp ba", () => {
    const bm = bitmap(200, 120, (x, y) => (x >= 20 && x < 160 && (x - 20) % 14 < 6 && ((y >= 20 && y < 40) || (y >= 60 && y < 80)) ? WHITE : NAVY));
    const box = { x: 16, y: 16, w: 150, h: 68 };
    const two = got(inkByColour(bm, box, WHITE, 2)).spreads;
    expect(two).toHaveLength(2);
    for (const s of two) expect(s).toBeCloseTo(5.8, 1);
    expect(got(inkByColour(bm, box, WHITE, 1)).spreads[0]).toBeGreaterThan(20);
  });
});

describe("màu gợi ý", () => {
  it("giữ sắc cũ, đủ mức ở cả chỗ tối lẫn chỗ sáng của nền", () => {
    const [dark, light] = [luminance(255, 170, 60), luminance(255, 200, 120)];
    const c = passing([255, 45, 45], dark, light, 4.5)!;
    expect(Math.min(ratio(luminance(...c), dark), ratio(luminance(...c), light))).toBeGreaterThanOrEqual(4.5);
    expect(c[0]).toBeGreaterThan(c[1] * 3);
  });
  it("nền chạy từ đen tới trắng: không màu nào đạt", () => {
    expect(passing([255, 0, 0], 0, 1, 4.5)).toBeUndefined();
  });
  it("nền gần đen: màu tối phải sáng lên chứ không tối đi", () => {
    const c = passing([20, 20, 60], 0.01, 0.01, 4.5)!;
    expect(luminance(...c)).toBeGreaterThan(0.2);
  });
});

describe("cả bức ảnh", () => {
  it("chỗ khác màu nhất nằm ở vật nổi trên nền phẳng", () => {
    const l = look(bitmap(300, 300, (x, y) => (x > 200 && x < 240 && y > 200 && y < 240 ? [230, 30, 30] : [235, 235, 235])), [{ x: 180, y: 180, w: 80, h: 80 }, { x: 0, y: 0, w: 100, h: 100 }]);
    expect(l.pull[0]).toBeGreaterThan(0.8);
    expect(l.pull[1]).toBeLessThan(0.02);
    expect(l.hues).toBe(1);
  });
  it("ảnh một màu không chia cho 0", () => {
    const l = look(bitmap(40, 40, () => [90, 90, 90]), [{ x: 0, y: 0, w: 10, h: 10 }]);
    expect([l.pull, l.hues, l.vivid]).toEqual([[0], 0, 0]);
  });
});

// ---- Phán xét ----
const word = (o: Partial<Words> = {}): Words => ({ text: "Giảm giá cuối năm", box: { x: 200, y: 200, w: 300, h: 40 }, px: 60, sure: true, bold: false, ink: { fg: [0, 0, 0], bg: WHITE, ratio: 21 }, ...o });
const page = (words: Words[], o: Partial<ArtPage> = {}): ArtPage => ({ n: 1, w: 1080, h: 1350, words, items: [], ...o });
const say = (words: Words[], show: Partial<Show> = {}, o: Partial<ArtPage> = {}) => judge(page(words, o), { display: 360, ...show }, (id) => (id ? `text ${id}` : "picture"));
const list = (j: { findings: Array<{ gate: string; check: string }> }): string[] => j.findings.map((f) => `${f.gate} ${f.check}`);
const inked = (r: number): Words["ink"] => ({ fg: [120, 120, 120], bg: WHITE, ratio: r });

describe("phán xét", () => {
  it("chữ rõ, đủ to, đủ lề: không phát hiện", () => {
    const j = say([word()]);
    expect(j.findings).toEqual([]);
    expect([j.gaps.size, j.rows[0]!.contrast, j.rows[0]!.size, j.rows[0]!.state]).toEqual([0, "21:1, needs 4.5:1", "20 px", "ok"]);
  });
  it("mức đòi hỏi theo cỡ lúc hiện, không theo cỡ trong tệp", () => {
    // 60 px trên ảnh 1080 chỉ còn 20 px trên điện thoại: chưa phải chữ lớn.
    expect(list(say([word({ ink: inked(3.6) })]))).toEqual(["hard contrast"]);
    expect(list(say([word({ ink: inked(3.6) })], { display: 600 }))).toEqual([]);
    expect(list(say([word({ ink: inked(3.6), bold: true })]))).toEqual([]);
    expect(list(say([word({ ink: inked(2.9), px: 200 })]))).toEqual(["hard contrast"]);
  });
  it("cỡ chỉ ước được mà nằm sát mốc chữ lớn thì là lỗi mềm và nói vì sao", () => {
    const j = say([word({ ink: inked(3.6), px: 70, sure: false })]);
    expect(list(j)).toEqual(["soft contrast"]);
    expect(j.findings[0]!.detail).toContain("enough only if the letters are really 24 px");
    expect(list(say([word({ ink: inked(3.6), px: 50, sure: false })]))).toEqual(["hard contrast"]);
    expect(list(say([word({ ink: inked(2.5), px: 70, sure: false })]))).toEqual(["hard contrast"]);
    const unknown = word({ ink: inked(3.6), sure: false });
    delete unknown.px;
    expect(list(say([unknown]))).toEqual(["soft contrast"]);
  });
  it("gợi ý màu đạt được, hoặc nói phải lót nền", () => {
    expect(say([word({ ink: inked(2) })]).findings[0]!.detail).toMatch(/the nearest colour that passes here is #[\da-f]{6}/);
    expect(say([word({ ink: { ...inked(1.5)!, dark: 0, light: 1 } })]).findings[0]!.detail).toContain("put a plain panel behind the text");
  });
  it("cùng cặp màu là một phát hiện, có đếm", () => {
    const j = say([word({ ink: inked(2) }), word({ ink: inked(2) }), word({ ink: { fg: [200, 0, 0], bg: WHITE, ratio: 2 } })]);
    expect(list(j)).toEqual(["hard contrast", "hard contrast"]);
    expect(j.findings[0]!.detail).toContain("and 1 more");
  });
  it("chữ có trong tệp mà không thấy trên hình; chữ không tách được", () => {
    const bare = word();
    delete bare.ink;
    expect(say([{ ...bare, unseen: true }]).findings[0]!.detail).toContain("cannot be seen");
    const j = say([{ ...bare, why: "vì thế này" }]);
    expect([j.findings, j.gaps.get("contrast"), j.rows[0]!.state]).toEqual([[], '"Giảm giá cuối năm": vì thế này', "unknown"]);
  });
  it("chữ nhỏ: cỡ ước được chỉ báo khi thiếu quá cả sai số", () => {
    expect(list(say([word({ px: 35 })]))).toEqual(["soft text-size"]);
    expect(list(say([word({ px: 36 })]))).toEqual([]);
    expect(list(say([word({ px: 34, sure: false })]))).toEqual([]);
    expect(say([word({ px: 24, sure: false })]).findings[0]!.detail).toContain("about 8 px. Use 36 px or more in a file 1080 px wide");
    // Ảnh rộng 4.000 điểm được thu nhỏ để đo: số khuyên phải theo tệp, làm đúng số đó thì lần sau phải đạt (30/12/2026).
    expect(say([word({ px: 24 })], {}, { unit: 4 }).findings[0]!.detail).toContain("Use 144 px or more in a file 4320 px wide");
    expect(say([word({ px: 24 })], {}, { unit: 0.5, unitName: "pt" }).findings[0]!.detail).toContain("Use 18 pt or more in a file 540 pt wide");
    expect(say([word({ unsized: true, sure: false })]).gaps.get("text-size")).toContain("does not fit its box");
  });
  it("không biết cỡ: cỡ lớn nhất có thể vẫn dưới mốc thì đòi 4,5; không thì nói là chưa đo, không cho qua", () => {
    const loose = word({ sure: false, ink: inked(3.6) });
    delete loose.px;
    expect(list(say([{ ...loose, most: 60 }]))).toEqual(["hard contrast"]);
    const maybe = say([{ ...loose, most: 90 }]);
    expect(list(maybe)).toEqual(["soft contrast"]);
    expect(maybe.gaps.get("contrast")).toContain("depending on its size, which is not known");
    expect(maybe.gaps.get("text-size")).toContain("add its px");
    expect(say([{ ...loose, ink: inked(9), most: 90 }]).gaps.has("contrast")).toBe(false);
    expect(say([{ ...loose, ink: inked(9), most: 30 }]).findings[0]!.detail).toContain("1 text is under 12 px");
  });
  it("con số có thể không nói về mọi chữ: đạt thì thành chưa đo, trượt thì vẫn trượt", () => {
    const j = say([word({ doubt: "che mất một phần" })]);
    expect([j.findings, j.gaps.get("contrast"), j.rows[0]!.state]).toEqual([[], '"Giảm giá cuối năm": che mất một phần', "unknown"]);
    expect(list(say([word({ doubt: "che mất một phần", ink: inked(2) })]))).toEqual(["hard contrast"]);
    // Kể hết một lần, gom theo lý do: nêu mỗi câu đầu tiên thì phải chạy đi chạy lại mới thấy câu sau.
    const many = say([word({ doubt: "lý do một" }), word({ text: "Miễn phí", doubt: "lý do hai" }), word({ text: "Bảo hành", doubt: "lý do một" })]);
    expect(many.gaps.get("contrast")).toBe('"Giảm giá cuối năm", "Bảo hành": lý do một; "Miễn phí": lý do hai');
  });
  it("chữ cái bị che: một phát hiện cho cả trang; viền giữ được chữ thì là lỗi mềm", () => {
    const j = say([word({ lost: { n: 2, of: 14 } }), word({ text: "Miễn phí", lost: { n: 1, of: 7 } })]);
    expect(list(j)).toEqual(["hard contrast"]);
    expect(j.findings[0]!.detail).toContain('letters are missing in "Giảm giá cuối năm" (about 2 of 14), "Miễn phí" (about 1 of 7)');
    // Phần còn thấy cũng kém thì là hai lỗi khác nhau, sửa hai cách khác nhau: không được nuốt mất cái nào.
    const both = say([word({ lost: { n: 5, of: 14, gone: true }, ink: inked(2) })]);
    expect(list(both)).toEqual(["hard contrast", "hard contrast"]);
    expect(both.findings.map((f) => f.detail).join()).not.toContain("nearly the colour");
    const held = (r: number) => say([word({ ink: { ...inked(1.3)!, rim: { c: [170, 0, 20], ratio: r } } })]);
    expect(list(held(6))).toEqual(["soft contrast"]);
    expect(held(6).findings[0]!.detail).toContain("only the outline or shadow around the letters (#aa0014, 6.00:1)");
    expect(list(held(2))).toEqual(["hard contrast"]);
  });
  it("hai dòng in đè lên nhau; bóng của chính nó và số mờ to phía sau thì không tính", () => {
    const at = (text: string, y: number, o: Partial<Words> = {}) => word({ text, line: true, box: { x: 200, y, w: 500, h: 40 }, ...o });
    expect(say([at("Nồi cơm điện", 200), at("Quà tặng chảo", 210)]).findings.map((f) => f.detail)).toEqual(['printed over each other: "Nồi cơm điện" and "Quà tặng chảo". Move one of them']);
    // Cùng cỡ thì hai màu khác hẳn nhau vẫn là đè lên nhau.
    expect(list(say([at("Nồi cơm điện", 200), at("Quà tặng chảo", 210, { ink: { fg: [225, 225, 225], bg: [0, 0, 0], ratio: 15 } })]))).toEqual(["hard contrast"]);
    expect(list(say([at("Nồi cơm điện", 200), at("Nồi cơm điện", 204)]))).toEqual([]);
    expect(list(say([at("Nồi cơm điện", 200), at("Quà tặng chảo", 236)]))).toEqual([]);
    expect(list(say([at("01", 100, { px: 300, box: { x: 200, y: 100, w: 330, h: 200 }, ink: { fg: [225, 225, 225], bg: WHITE, ratio: 5 } }), at("Quà tặng chảo", 210)]))).toEqual([]);
    // Phông thiếu chữ "ệ": từ bị cắt làm ba mẩu, mẩu một chữ lấn sang mẩu bên.
    expect(list(say([at("m đi", 200, { box: { x: 200, y: 200, w: 90, h: 40 } }), at("ệ", 200, { box: { x: 270, y: 200, w: 30, h: 40 } })]))).toEqual([]);
  });
  it("chữ sát mép, chữ chạy ra ngoài mép", () => {
    const j = say([word({ box: { x: 20, y: 200, w: 300, h: 40 } }), word({ box: { x: 900, y: 200, w: 300, h: 40 } }), word({ box: { x: 40, y: 200, w: 300, h: 40 } })]);
    expect(list(j)).toEqual(["soft edge"]);
    expect(j.findings[0]!.detail).toMatch(/^2 texts .* 1\.9%, .* runs over it/);
  });
  it("chữ giữ chỗ", () => {
    expect(list(say([word({ text: "Lorem ipsum dolor" })]))).toEqual(["hard placeholder"]);
  });
  it("chưa ai nói chữ ở đâu: bốn phép đo ghi là chưa đo", () => {
    const j = say([], {}, { blind: "chưa biết" });
    expect([...j.gaps.keys()]).toEqual(["contrast", "placeholder", "text-size", "edge"]);
    expect([...say([], { place: PLACES["reels"]! }, { blind: "chưa biết" }).gaps.keys()]).toContain("safe-zone");
  });
  it("vùng bị che: chữ và vật chính đều phải nằm ngoài", () => {
    const show = { place: PLACES["reels"]! };
    const tall = { w: 1080, h: 1920 };
    expect(list(say([word()], show, tall))).toEqual([]);
    expect(list(say([word({ box: { x: 200, y: 1300, w: 300, h: 40 } })], show, tall))).toEqual(["hard safe-zone"]);
    expect(say([word()], show, { ...tall, items: [{ name: "nút mua", box: { x: 100, y: 1500, w: 400, h: 200 } }] }).findings[0]!.detail).toContain("nút mua (100%) sits");
    // Vùng an toàn của ảnh bìa YouTube là khung giữa, nên chữ sát trái cũng bị cắt.
    expect(list(say([word({ box: { x: 100, y: 550, w: 200, h: 40 } })], { place: PLACES["youtube-banner"]!, display: 2048 }, { w: 2048, h: 1152 }))).toEqual(["hard safe-zone"]);
  });
  it("phần diện tích chữ, ảnh sản phẩm không được có chữ", () => {
    const big = word({ box: { x: 60, y: 40, w: 900, h: 450 } });
    expect(list(say([big], { place: PLACES["zalo"]! }, { w: 1024, h: 533 }))).toEqual(["hard place"]);
    expect(list(say([word()], { place: PLACES["zalo"]! }, { w: 1024, h: 533 }))).toEqual([]);
    expect(list(say([word()], { place: PLACES["merchant"]! }))).toEqual(["hard place"]);
  });
  it("in ra giấy thì tính bằng pt", () => {
    const show = { print: { w: 210, h: 297 } };
    // 2480 điểm trên 210 mm: 60 điểm là 14,4 pt.
    const wide = { w: 2480, h: 3508 };
    expect(say([word()], show, wide).rows[0]!.size).toBe("14.4 pt");
    expect(list(say([word({ ink: inked(3.6) })], show, wide))).toEqual(["hard contrast"]);
    expect(list(say([word({ ink: inked(3.6), bold: true })], show, wide))).toEqual([]);
    expect(say([word({ px: 25 })], show, wide).findings[0]!.detail).toContain("under 8 pt when printed 210 mm wide");
  });
});

describe("nơi đăng, bản in, phông", () => {
  const facts = { w: 1080, h: 1350, vector: false, alpha: false, format: "png" };
  const at = (place: string, o: object = {}): string[] => placeFindings(PLACES[place]!, { ...facts, ...o }).map((f) => f.gate);
  it("cỡ, tỉ lệ, định dạng", () => {
    expect(at("instagram")).toEqual([]);
    expect(at("instagram", { h: 1920 })).toEqual(["hard"]);
    expect(at("reels", { h: 1920 })).toEqual([]);
    expect(at("reels")).toEqual(["hard"]);
    expect(at("link", { w: 500, h: 262 })).toEqual(["hard"]);
    expect(at("link", { w: 800, h: 420 })).toEqual(["soft"]);
    expect(at("google-play", { w: 1024, h: 500 })).toEqual([]);
    expect(at("google-play", { w: 1024, h: 500, alpha: true })).toEqual(["hard"]);
    expect(at("google-play", { w: 1024, h: 500, format: "webp" })).toEqual(["hard"]);
    expect(at("google-play", { w: 2048, h: 1000 })).toEqual(["hard"]);
    // Hình véc-tơ xuất cỡ nào cũng được, chỉ tỉ lệ là cố định.
    expect(at("reels", { w: 270, h: 480, vector: true })).toEqual([]);
    expect(at("reels", { w: 300, h: 400, vector: true })).toEqual(["hard"]);
  });
  it("độ phân giải theo khổ in; khổ lớn có ngưỡng riêng", () => {
    const ppi = (n: number, w = 210, h = 297): string[] => printFindings([{ where: "picture", ppi: n }], { w, h }).map((f) => f.gate);
    expect([ppi(300), ppi(180), ppi(120)]).toEqual([[], ["soft"], ["hard"]]);
    expect([ppi(120, 594, 841), ppi(80, 594, 841)]).toEqual([[], ["soft"]]);
    expect(printFindings([{ where: "page 1", ppi: 200 }, { where: "page 2", ppi: 90 }], { w: 210, h: 297 })[0]).toMatchObject({ gate: "hard", where: "page 2" });
  });
  it("họ phông: bỏ phần kiểu trong tên PostScript, giữ tên phông mã cũ", () => {
    expect(["Arial-BoldMT", "TimesNewRomanPS-ItalicMT", "TimesNewRomanPSMT", "Montserrat-Bold", "VNI-Times", ".VnTime"].map(plainFont)).toEqual(["Arial", "TimesNewRoman", "TimesNewRoman", "Montserrat", "VNI-Times", ".VnTime"]);
    const f = (...fonts: string[]): string[] => fontFindings(fonts.map((font) => ({ font, text: "Nồi cơm", where: "x" }))).findings.map((x) => x.detail);
    expect(f("Arial-BoldMT", "ArialMT", "Montserrat-Bold")).toEqual([]);
    expect(f("Arial", "Montserrat-Bold", "Georgia")[0]).toContain("3 font families");
    expect(f("VNI-Times")[0]).toContain("pre-Unicode");
  });
});

describe("tệp khoanh vùng", () => {
  const ok = { text: [{ text: "SALE", box: [1, 2, 3, 4], color: "#fe0" }] };
  const err = (v: unknown): string => {
    try {
      parseRegions(typeof v === "string" ? v : JSON.stringify(v), "a.regions.json");
    } catch (e) {
      return (e as Error).message;
    }
    return "";
  };
  it("đọc đủ trường, màu ba số, mặc định trang 1", () => {
    expect(parseRegions(JSON.stringify({ size: [100, 50], ...ok, items: [{ name: "nồi", box: [0, 0, 9, 9], page: 2 }] }), "a")).toEqual({ size: [100, 50], text: [{ text: "SALE", box: { x: 1, y: 2, w: 3, h: 4 }, color: [255, 238, 0], bold: false, page: 1 }], items: [{ name: "nồi", box: { x: 0, y: 0, w: 9, h: 9 }, page: 2 }], charts: [] });
    expect(parseRegions('{"text":[]}', "a")).toEqual({ text: [], items: [], charts: [] });
    expect(parseRegions('{"text":[],"codes":[]}', "a").codes).toEqual([]);
    expect(parseRegions('{"text":[],"codes":[{"box":[1,2,3,4],"says":"0912"}]}', "a").codes).toEqual([{ name: "QR code", box: { x: 1, y: 2, w: 3, h: 4 }, page: 1, says: "0912" }]);
    expect(parseRegions('{"text":[],"pages":[1,3]}', "a").pages).toEqual([1, 3]);
  });
  it("sai chỗ nào nói chỗ đó", () => {
    expect(err("{")).toContain("not JSON");
    expect(err([])).toContain('"text" list');
    expect(err({ ...ok, texts: [] })).toContain('does not know "texts"');
    expect(err({ text: [{ ...ok.text[0], colour: "#fff" }] })).toContain('does not know "colour"');
    expect(err({ text: [{ ...ok.text[0], box: [1, 2, 0, 4] }] })).toContain("text[0].box");
    expect(err({ text: [{ ...ok.text[0], color: "vàng" }] })).toContain("text[0].color");
    expect(err({ text: [{ ...ok.text[0], text: " " }] })).toContain("text[0].text");
    expect(err({ ...ok, items: [{ box: [1, 2, 3, 4] }] })).toContain("items[0].name");
    expect(err({ ...ok, size: [0, 5] })).toContain('"size"');
    for (const pages of [[], [0], 2, ["1"]]) expect(err({ ...ok, pages })).toContain('"pages"');
  });
});

describe("tệp ảnh có đủ không, có mấy khung", () => {
  const png = pngOf(30, 20, () => [10, 20, 30]);
  const block = (n: number): number[] => [n, ...Array.from({ length: n }, () => 7), 0];
  const gif = (frames: number, end = true): Buffer => Buffer.from([...Buffer.from("GIF89a"), 4, 0, 4, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255, ...Array.from({ length: frames }, () => [0x21, 0xf9, ...block(4), 0x2c, 0, 0, 0, 0, 4, 0, 4, 0, 0, 2, ...block(5)]).flat(), ...(end ? [0x3b] : [])]);
  const webp = (kinds: string[]): Buffer => {
    const body = Buffer.concat([Buffer.from("WEBP"), ...kinds.map((k) => Buffer.concat([Buffer.from(k), Buffer.from([3, 0, 0, 0]), Buffer.alloc(4)]))]);
    const head = Buffer.from("RIFF0000");
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body]);
  };
  it("tệp nguyên vẹn: một khung", () => {
    for (const [b, f] of [[png, "png"], [gif(1), "gif"], [webp(["VP8 "]), "webp"], [Buffer.from([0xff, 0xd8, 0xff, 0xda, 1, 0xff, 0, 2, 0xff, 0xd9]), "jpeg"]] as const) expect([f, wholePicture(b, f)]).toEqual([f, { cut: false, frames: 1 }]);
  });
  it("tệp cụt ở mọi chỗ", () => {
    for (let n = 9; n < png.length; n += 7) expect(wholePicture(png.subarray(0, n), "png").cut).toBe(true);
    expect(wholePicture(gif(2, false), "gif").cut).toBe(true);
    expect(wholePicture(webp(["VP8 "]).subarray(0, 20), "webp").cut).toBe(true);
    expect(wholePicture(Buffer.from([0xff, 0xd8, 0xff, 0xd9, 0xff, 0xda, 1, 2, 3]), "jpeg").cut).toBe(true);
    const bmp = Buffer.alloc(60);
    bmp.writeUInt32LE(100, 2);
    expect(wholePicture(bmp, "bmp").cut).toBe(true);
  });
  it("ảnh động", () => {
    expect(wholePicture(gif(3), "gif").frames).toBe(3);
    expect(wholePicture(webp(["VP8X", "ANIM", "ANMF", "ANMF"]), "webp").frames).toBe(2);
    const moving = Buffer.concat([png.subarray(0, 33), Buffer.from([0, 0, 0, 8]), Buffer.from("acTL"), Buffer.from([0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0]), png.subarray(33)]);
    expect(wholePicture(moving, "png")).toEqual({ cut: false, frames: 5 });
  });
});
