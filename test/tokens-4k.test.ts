import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";

// Cỡ chữ gốc của tokens/core.css trên màn lớn (13/12/2026). Đường chính: trình duyệt chia được độ dài cho độ dài
// (khối @supports). Đường dự phòng (Safari, Firefox chưa có phép đó): bỏ khối @supports đi rồi đo lại, bậc thang phần
// trăm phải nhân đúng cỡ người đọc chọn.
const css = readFileSync(join(import.meta.dirname, "..", "tokens", "core.css"), "utf8");
const noTyped = css.replace(/@supports \(width: calc\(1px \* \(100vw \/ 1px\)\)\) \{[^}]*\}\s*\}/, "");

let browser: Browser;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
});
afterAll(async () => {
  await browser?.close();
});

async function rootPx(sheet: string, w: number, h: number, reader: number): Promise<number> {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Page.enable");
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: reader, fixed: 13 } });
  await page.setContent(`<!doctype html><html><head><style>${sheet}</style></head><body>x</body></html>`);
  const px = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  await ctx.close();
  return px;
}

describe("tokens/core.css on big screens", () => {
  it("strips the @supports block for the fallback run", () => {
    expect(noTyped).not.toContain("@supports");
    expect(noTyped.length).toBeLessThan(css.length);
  });

  it("scales the root with the screen and multiplies the reader's size on both paths", async () => {
    // [w, h, cỡ gốc ở 16px đường chính, cỡ gốc ở 16px đường dự phòng]
    const cases: Array<[number, number, number, number]> = [
      [1920, 1080, 16, 16],
      [2560, 1440, 16, 16],
      [5120, 1440, 16, 16],
      [3840, 2160, 22, 22],
      [2160, 3840, 22, 22],
      [7680, 4320, 40, 40],
    ];
    for (const [w, h, main, fallback] of cases) {
      expect(await rootPx(css, w, h, 16), `${w}x${h} main`).toBeCloseTo(main, 1);
      expect(await rootPx(css, w, h, 32), `${w}x${h} main 200%`).toBeCloseTo(main * 2, 1);
      expect(await rootPx(noTyped, w, h, 16), `${w}x${h} fallback`).toBeCloseTo(fallback, 1);
      expect(await rootPx(noTyped, w, h, 32), `${w}x${h} fallback 200%`).toBeCloseTo(fallback * 2, 1);
    }
  });

  it("keeps the fallback within one step of the fluid size between the steps", async () => {
    for (const [w, h] of [[3072, 1728], [3440, 1935], [4096, 2304], [5120, 2880], [6016, 3384]] as const) {
      const fluid = await rootPx(css, w, h, 16);
      const step = await rootPx(noTyped, w, h, 16);
      expect(step, `${w}x${h}`).toBeLessThanOrEqual(fluid + 0.01);
      expect(fluid - step, `${w}x${h}`).toBeLessThan(3.1);
    }
  });
});
