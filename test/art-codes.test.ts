// Mã QR, mã vạch trong ảnh: đọc, đo viền trắng, màu, phần sửa lỗi, nội dung. Mọi hình vẽ thẳng ra điểm ảnh, không mở trình duyệt.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { prepareZXingModule, writeBarcode, type WriterOptions } from "zxing-wasm/writer";
import { contentOf, crc16, findCodes, finders, judgeCodes, measureCode, type Wanted } from "../src/art/codes.js";
import type { Bitmap } from "../src/image/pixels.js";
import { type C, cells, fill, plain, QR_REPO } from "./art-mau.js";

const [BLACK, WHITE]: [C, C] = [[0, 0, 0], [255, 255, 255]];
const REPO = "https://github.com/ngoviet/design-kit";
beforeAll(() => {
  prepareZXingModule({ overrides: { wasmBinary: readFileSync(createRequire(import.meta.url).resolve("zxing-wasm/writer/zxing_writer.wasm")).buffer as ArrayBuffer } });
});
/** Ma trận ô của một nội dung bất kỳ. */
async function make(text: string, o: WriterOptions = { format: "QRCode" }): Promise<string[]> {
  const { symbol: s, error } = await writeBarcode(text, { ...o, scale: 1, withQuietZones: false } as WriterOptions);
  if (error) throw new Error(error);
  return Array.from({ length: s.height }, (_, y) => Array.from({ length: s.width }, (_, x) => (s.data[y * s.width + x]! < 128 ? "#" : ".")).join(""));
}
/** Một mã đứng giữa tờ nền, quanh nó `quiet` ô trắng rồi tới màu nền. */
function poster(rows: string[], o: { cell?: number; quiet?: number; dark?: C; light?: C; bg?: C; draw?: (bm: Bitmap, x: number, y: number, cell: number) => void } = {}): Bitmap {
  const { cell = 8, quiet = 4, dark = BLACK, light = WHITE, bg = [30, 60, 110] } = o;
  const bm = plain(900, 900, bg);
  const [x, y] = [240, 200];
  fill(bm, x - quiet * cell, y - quiet * cell, (rows[0]!.length + 2 * quiet) * cell, (rows.length + 2 * quiet) * cell, light);
  cells(bm, rows, x, y, cell, dark, light);
  o.draw?.(bm, x, y, cell);
  return bm;
}
const judged = async (bm: Bitmap, o: { wanted?: Wanted[]; display?: number; mm?: number } = {}): Promise<string[]> =>
  (await judgeCodes(bm, await findCodes(bm), o.wanted ?? [], { display: o.display ?? 900, unit: 1, ...(o.mm ? { mm: o.mm } : {}) }, "")).findings.map((f) => `${f.gate} ${f.check}: ${f.detail}`);

describe("đọc mã", () => {
  it("đọc được mã do thư viện khác sinh ra, đo đúng cỡ ô và viền trắng", async () => {
    const bm = poster(QR_REPO, { cell: 9 });
    const [c, ...more] = await findCodes(bm);
    expect(more).toEqual([]);
    expect(c).toMatchObject({ format: "QRCode", text: REPO, inverted: false, level: "M", spare: 1 });
    const m = measureCode(bm, c!)!;
    expect(m.cell).toBeCloseTo(9, 0);
    expect(m.quiet.map((q) => [q.side, Math.round(q.cells), q.edge])).toEqual([["left", 4, false], ["right", 4, false], ["top", 4, false], ["bottom", 4, false]]);
    expect(m).toMatchObject({ dark: BLACK, light: WHITE });
    expect(await judged(bm)).toEqual([]);
  });
  it("hình không có mã thì không có gì; hoa văn ô vuông không thành mã hỏng", async () => {
    const bm = plain(700, 700, WHITE);
    for (let i = 0; i < 700; i++) fill(bm, (i * 37) % 690, (i * 91) % 690, 11, 11, i % 3 ? BLACK : [200, 40, 40]);
    expect(await findCodes(bm)).toEqual([]);
    expect(finders(21, () => true)).toBeLessThan(0.85);
  });
  it("mã bị che quá nhiều mà ba ô định vị còn nguyên: là mã hỏng, không phải là không có mã", async () => {
    const bm = poster(QR_REPO, { draw: (b, x, y, k) => fill(b, x + 9 * k, y + 9 * k, 14 * k, 12 * k, [220, 40, 40]) });
    const found = await findCodes(bm);
    expect(found.map((c) => [c.format, c.broken])).toEqual([["QRCode", true]]);
    expect(await judged(bm)).toEqual([expect.stringMatching(/^hard code: this QR code cannot be read/)]);
  });
  it("mã đã khai mà không đọc được ở chỗ đó là lỗi, kể cả khi máy không thấy gì giống mã", async () => {
    const bm = plain(600, 600, WHITE);
    const wanted = [{ name: "mã đặt hàng", box: { x: 100, y: 100, w: 200, h: 200 } }];
    expect(await judged(bm, { wanted })).toEqual([expect.stringMatching(/^hard code: nothing readable where "mã đặt hàng" should be/)]);
    expect(await judged(poster(QR_REPO), { wanted: [{ name: "mã", box: { x: 235, y: 195, w: 250, h: 250 } }] })).toEqual([]);
  });
});

describe("viền trắng", () => {
  it.each([[1, 1], [2, 2], [3, 3]])("nền đậm cách mã %d ô", async (quiet, n) => {
    const [only, ...more] = await judged(poster(QR_REPO, { quiet }));
    expect(more).toEqual([]);
    expect(only).toMatch(/^hard code: the QR code needs an empty margin of 4 cells on every side/);
    const far = [...only!.matchAll(/([\d.]+) cells away/g)].map((m) => Number(m[1]));
    expect(far).toHaveLength(4);
    for (const f of far) expect(Math.abs(f - n)).toBeLessThan(0.35);
  });
  it("một dòng chữ đứng sát phía dưới: chỉ báo phía đó", async () => {
    const near = (gap: number) => poster(QR_REPO, { quiet: 10, draw: (b, x, y, k) => { for (let i = 0; i < 12; i++) fill(b, x + i * 18, y + (QR_REPO.length + gap) * k, 8, 20, [40, 40, 40]); } });
    expect(await judged(near(2))).toEqual([expect.stringMatching(/2 cells away on the bottom\. /)]);
    expect(await judged(near(4.2))).toEqual([]);
  });
  it("nền sáng khác màu trắng vẫn là chỗ trống", async () => {
    expect(await judged(poster(QR_REPO, { quiet: 0, bg: [255, 240, 200] }))).toEqual([]);
  });
  it("ảnh hết trước khi đủ viền: mềm, vì chưa biết nó sẽ nằm cạnh cái gì", async () => {
    const n = QR_REPO.length;
    const bm = plain((n + 2) * 8, (n + 10) * 8, WHITE);
    cells(bm, QR_REPO, 8, 40, 8, BLACK);
    expect(await judged(bm)).toEqual([expect.stringMatching(/^soft code-print: the picture ends 1 cells from the QR code on the left, 1 cells from the QR code on the right/)]);
  });
  it("mã xoay 20 độ vẫn đo đúng", async () => {
    const turn = (quiet: number): Bitmap => {
      const src = poster(QR_REPO, { quiet, cell: 10 });
      const bm = plain(900, 900, [30, 60, 110]);
      const [c, s] = [Math.cos(0.35), Math.sin(0.35)];
      for (let y = 0; y < 900; y++) for (let x = 0; x < 900; x++) {
        const [u, v] = [Math.round(c * (x - 450) + s * (y - 450) + 400), Math.round(-s * (x - 450) + c * (y - 450) + 360)];
        if (u >= 0 && v >= 0 && u < 900 && v < 900) bm.data.set(src.data.subarray((v * 900 + u) * 4, (v * 900 + u) * 4 + 4), (y * 900 + x) * 4);
      }
      return bm;
    };
    expect(await judged(turn(5))).toEqual([]);
    expect(await judged(turn(2))).toEqual([expect.stringMatching(/^hard code: the QR code needs an empty margin/)]);
  });
});

describe("ô rất nhỏ", () => {
  it.each([2, 2.5, 3])("ô %d điểm ảnh: góc mã lệch một điểm không thành thiếu viền, mà thiếu thật thì vẫn thấy", async (cell) => {
    const hard = async (quiet: number): Promise<string[]> => (await judged(poster(QR_REPO, { cell, quiet }))).filter((s) => s.startsWith("hard"));
    expect(await hard(4)).toEqual([]);
    expect(await hard(1.5)).toEqual([expect.stringMatching(/needs an empty margin/)]);
  });
});

describe("màu và phần sửa lỗi", () => {
  it("sáng trên đậm là mềm; ô xám nhạt thì mềm, gần trùng nền thì cứng", async () => {
    expect(await judged(poster(QR_REPO, { dark: WHITE, light: [20, 24, 40], bg: [20, 24, 40] }))).toEqual([expect.stringMatching(/^soft code-print: the QR code is light on dark/)]);
    expect(await judged(poster(QR_REPO, { dark: [208, 208, 208] }))).toEqual([expect.stringMatching(/^soft code-print: the cells \(#d0d0d0\).*differ by only 37%/)]);
    expect(await judged(poster(QR_REPO, { dark: [236, 236, 236] }))).toEqual([expect.stringMatching(/^hard code: the cells \(#ececec\).*differ by 16%.*ISO\/IEC 15415/)]);
    expect(await judged(poster(QR_REPO, { dark: [140, 140, 140] }))).toEqual([]);
  });
  it("mã nhạt trên tấm trắng giữa nền đậm vẫn được tìm ra: không thấy thì cổng im lặng cho qua", async () => {
    const found = await findCodes(poster(QR_REPO, { dark: [222, 222, 222] }));
    expect(found.map((c) => c.text)).toEqual([REPO]);
    expect(await judged(poster(QR_REPO, { dark: [150, 150, 150], light: [185, 185, 185], bg: [20, 20, 20] }))).toEqual([expect.stringMatching(/^hard code: .*under 20% fails/)]);
  });
  it("đỏ trên trắng: máy ảnh đọc được, máy quét ở quầy thì không, nên chỉ nói khi in", async () => {
    const red = poster(QR_REPO, { dark: [235, 20, 30] });
    expect(await judged(red)).toEqual([]);
    expect(await judged(red, { mm: 0.1 })).toEqual([expect.stringMatching(/^soft code-print: #eb141e on #ffffff looks the same under the red light/)]);
    expect(await judged(poster(QR_REPO, { dark: [20, 40, 160] }), { mm: 0.1 })).toEqual([]);
  });
  it("logo ăn gần hết phần sửa lỗi", async () => {
    const h = await make(REPO, { format: "QRCode", options: "ecLevel=H" });
    const logo = (size: number) => poster(h, { cell: 7, draw: (b, x, y, k) => { const o = ((h.length - size) / 2) * k; fill(b, x + o, y + o, size * k, size * k, [230, 120, 20]); } });
    expect(await judged(logo(7))).toEqual([]);
    expect(await judged(logo(15))).toEqual([expect.stringMatching(/^soft code-print: \d+% of the error correction of this QR code is already used up \(level H\)/)]);
  });
});

describe("cỡ", () => {
  it("in: ô nhỏ hơn bốn điểm in thì nói bề rộng cần có", async () => {
    // Ô 8 điểm ảnh; 0,03 mm mỗi điểm ảnh là ô 0,24 mm.
    const [only, ...more] = await judged(poster(QR_REPO), { mm: 0.03 });
    expect(more).toEqual([]);
    expect(only).toContain(`each cell prints 0.24 mm wide, and a 300 dpi printer needs 0.33 mm for four dots: print the code ${Math.ceil(0.33 * QR_REPO.length)} mm wide`);
    expect(await judged(poster(QR_REPO), { mm: 0.05 })).toEqual([]);
  });
  it("trên màn hình: thu về cỡ xem mà không đọc được nữa thì nói", async () => {
    expect(await judged(poster(QR_REPO, { cell: 6 }), { display: 360 })).toEqual([]);
    expect(await judged(poster(QR_REPO, { cell: 3 }), { display: 120 })).toEqual([expect.stringMatching(/^soft code-print: shown 120 px wide, each cell of the QR code is 0\.4 px and it no longer reads/)]);
  });
  it("EAN-13: bề rộng vạch khi in, và phần trống 11 bên trái, 7 bên phải", async () => {
    const [bars] = await make("8931234567897", { format: "EAN13" });
    const shelf = (o: { left?: number; right?: number } = {}): Bitmap => {
      const bm = plain(700, 400, [200, 60, 40]);
      fill(bm, 100 - (o.left ?? 12) * 4, 80, (95 + (o.left ?? 12) + (o.right ?? 8)) * 4, 200, WHITE);
      cells(bm, Array.from({ length: 30 }, () => bars!), 100, 100, 4, BLACK);
      return bm;
    };
    const [c] = await findCodes(shelf());
    expect(c).toMatchObject({ format: "EAN13", text: "8931234567897" });
    expect(await judged(shelf(), { mm: 0.33 / 4 })).toEqual([]);
    expect(await judged(shelf(), { mm: 0.2 / 4 })).toEqual([expect.stringMatching(/^hard code: the thinnest bar prints 0\.20 mm wide, and a till reads 0\.26 to 0\.66 mm: print the barcode 25 mm wide/)]);
    expect(await judged(shelf({ right: 3 }), { mm: 0.33 / 4 })).toEqual([expect.stringMatching(/^hard code: the EAN-13 barcode needs an empty margin of 11 bar units on the left and 7 on the right, and something stands [\d.]+ bar units away on the right\./)]);
  });
  it("loại mã chưa có tiêu chí thì chỉ ghi là đã đọc", async () => {
    const bm = poster(await make("LO-2612-0007", { format: "DataMatrix" }));
    const j = await judgeCodes(bm, await findCodes(bm), [], { display: 900, unit: 1 }, "");
    expect(j.findings).toEqual([]);
    expect(j.notes.join("\n")).toContain("a Data Matrix is read, but its size and margins are not judged");
  });
});

describe("nội dung", () => {
  // Số tài khoản bịa. Trường 63 là CRC-16 của cả chuỗi đứng trước nó.
  const pay = (sum: string): string => `00020101021238540010A00000072701240006970436011000000000010208QRIBFTTA5303704540712900005802VN62160812Tien noi com6304${sum}`;
  it("VietQR: đọc ra ngân hàng, tài khoản, số tiền; sai mã kiểm là lỗi", () => {
    const wrong = contentOf(pay("0000"));
    const right = /should be ([\dA-F]{4})/.exec(wrong.fault ?? "")?.[1];
    expect(wrong.fault).toMatch(/whose checksum is wrong \(0000, should be [\dA-F]{4}\)/);
    const ok = contentOf(pay(right!));
    expect(ok.fault).toBeUndefined();
    expect(ok.says).toBe('VietQR payment, bank 970436, account 0000000001, amount 1290000 VND, note "Tien noi com"');
    expect(contentOf(pay(right!).slice(0, 60)).fault).toContain("cut short");
  });
  it("VietQR mà một trường khai dài hơn chuỗi: hỏng, dù mã kiểm đúng", () => {
    const body = "0002015999AB6304";
    expect(contentOf(body + crc16(body)).fault).toMatch(/cut short/);
  });
  it("nội dung sai thì thành lỗi cứng của mã; địa chỉ http thì chỉ ghi chú", async () => {
    expect(await judged(poster(await make("https://example.com/khuyen-mai")))).toEqual([expect.stringMatching(/^hard code: the QR code leads to example\.com/)]);
    expect(contentOf("http://cua-hang.vn/a")).toMatchObject({ notes: [expect.stringMatching(/http, not https/)] });
    expect(contentOf("https://cua-hang.vn/a").notes).toEqual([]);
  });
  it("mã kiểm khớp với ví dụ CRC-16/CCITT-FALSE đã công bố", () => {
    // "123456789" cho 29B1: con số kiểm tra chuẩn của thuật toán này, độc lập với mã nguồn ở đây.
    expect(crc16("123456789")).toBe("29B1");
  });
  it.each([
    ["https://example.com/khuyen-mai", /kept for examples/], ["http://192.168.1.20/menu", /inside your own network/], ["https://localhost:5173/", /inside your own network|kept for examples/],
    ["https://shop.test/a", /kept for examples/], ["   ", /is empty/], ["https://[insert link]", /placeholder/],
  ])("%s", (text, why) => {
    expect(contentOf(text).fault).toMatch(why);
  });
  it.each([REPO, "https://examples.vn/x", "https://my-example.com", "https://10.vn/a", "0912000000", "Bảo hành 24 tháng"])("%s là nội dung thật", (text) => {
    expect(contentOf(text).fault).toBeUndefined();
  });
  it("mật khẩu Wi-Fi không in ra", () => {
    expect(contentOf("WIFI:T:WPA;S:Cua hang;P:bimat123;;").says).not.toContain("bimat123");
  });
  it("khác với điều in cạnh mã thì là lỗi; khoảng trắng và dấu chấm không tính", async () => {
    const bm = poster(await make("0912 345 678"));
    const at = { name: "điện thoại", box: { x: 230, y: 190, w: 200, h: 200 } };
    expect(await judged(bm, { wanted: [{ ...at, says: "0912.345.678" }] })).toEqual([]);
    expect(await judged(bm, { wanted: [{ ...at, says: "0912.345.679" }] })).toEqual([expect.stringMatching(/^hard code: the QR code holds "0912 345 678", and not "0912\.345\.679" as the picture says/)]);
  });
});
