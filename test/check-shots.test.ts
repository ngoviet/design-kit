// Ảnh chụp cho người xem không được làm hỏng lượt đo: trang quá lớn thì ảnh bị cắt, ảnh không ghi được thì chỉ mất ảnh đó.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SHOT_AREA, SHOT_SIDE, shotCut } from "../src/shot.js";
import { cell, own, rows, run } from "./gate.js";

const O = ["--no-impeccable", "--no-standalone", "--no-copy", "--no-density", "--no-hover", "--touch", "0", "--schemes", "light", "--full"];
const page = (body: string): string =>
  `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="text-scale" content="scale"><title>Trang thử</title><style>body{margin:0;padding:24px;font:1rem/1.6 system-ui;color:#111;background:#fff}</style></head><body><main><h1>Trang thử</h1>${body}</main></body></html>`;
/** Bề rộng và chiều cao ghi trong đầu tệp PNG. */
const sizeOf = (f: string): [number, number] => {
  const b = readFileSync(f);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

describe("a page too large for one picture", () => {
  // Trước 25/12/2026: Skia dừng cả trình duyệt, lệnh thoát 1 với code UNKNOWN và mất mọi kết quả.
  it("is measured like any other: hard overflow, and both pictures cut with a note", async () => {
    const d = own("anh-qua-lon");
    const { out, code } = await run(["check", "test/fixtures/rong-cao-sai.html", ...O, "--viewports", "1280", "--no-cache", "--strict", "--shots", d]);
    expect(out).not.toMatch(/^(error|code):/m);
    expect(out).toMatch(/^status: "?fail: 1 of 1 pages/m);
    expect(code).toBe(1);
    expect(rows(out, "overflow").join("\n"), out).toMatch(/hard,overflow,1280px,"page is \d{5}px wide, viewport 1280px"/);
    // Phép đo chạy sau lần chụp cũng còn đủ.
    expect(cell(out, "stress")).not.toContain("not measured");
    expect(out.match(/light-1280\.png shows only the top left 4096x16384 px of a \d{5}x\d{5} px page/g)).toHaveLength(1);
    const dir = join(d, readdirSync(d)[0]!);
    for (const f of ["light-1280.png", "marked-light-1280.png"]) expect([f, ...sizeOf(join(dir, f))]).toEqual([f, 4096, 16384]);
  }, 120_000);

  it("shotCut: whole when it fits, at most 16384 a side, narrower only where the page overflows", () => {
    for (const [p, vw] of [[{ w: 1280, h: 800 }, 1280], [{ w: 1280, h: SHOT_SIDE }, 1280], [{ w: 3840, h: 16000 }, 3840], [{ w: 7680, h: SHOT_SIDE }, 7680], [{ w: 1700, h: 9000 }, 390]] as const) expect(shotCut(p, vw), JSON.stringify(p)).toBeUndefined();
    expect(shotCut({ w: 390, h: 20000 }, 390)).toEqual({ w: 390, h: SHOT_SIDE });
    expect(shotCut({ w: 47749, h: 800 }, 1280)).toEqual({ w: SHOT_SIDE, h: 800 });
    expect(shotCut({ w: 47749, h: 24056 }, 1280)).toEqual({ w: 4096, h: SHOT_SIDE });
    expect(shotCut({ w: 47749, h: 24056 }, 7680)).toEqual({ w: 7680, h: SHOT_SIDE });
    const c = shotCut({ w: 60000, h: 7001 }, 320)!;
    expect(c.w * c.h).toBeLessThanOrEqual(SHOT_AREA);
  });
});

describe("a picture that cannot be saved", () => {
  it("costs that picture only: the page keeps its results, the other sizes their pictures, and nothing is cached", async () => {
    const d = own("anh-hong");
    writeFileSync(join(d, "a.html"), page('<p id="nho" style="font-size:10px">Chữ nhỏ quá mức cho phép</p>'));
    // Chỗ của ảnh 390 là một thư mục: ghi tệp hỏng.
    mkdirSync(join(d, "anh", "a", "light-390.png"), { recursive: true });
    const args = ["check", "a.html", ...O, "--viewports", "390,1280", "--shots", "anh"];
    for (let i = 0; i < 2; i++) {
      const { out } = await run(args, d);
      expect(out).not.toMatch(/^(error|code):/m);
      expect(rows(out, "text-min").join("\n"), out).toMatch(/p#nho.*light\/390/);
      expect(out).toMatch(/light-390\.png not taken \(/);
      expect(out).not.toMatch(/reused|from cache/);
      expect(existsSync(join(d, "anh", "a", "light-1280.png"))).toBe(true);
    }
  }, 120_000);
});
