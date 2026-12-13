import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";

// Cỡ chữ gốc của tokens/core.css trên màn lớn (13/12/2026). Đường chính: trình duyệt chia được độ dài cho độ dài
// (khối @supports). Đường dự phòng (Safari, Firefox chưa có phép đó): bỏ khối @supports đi rồi đo lại, bậc thang phần
// trăm phải nhân đúng cỡ người đọc chọn.
const css = readFileSync(join(import.meta.dirname, "..", "tokens", "core.css"), "utf8");
const noTyped = css.replace(/@supports \(width: calc\(1px \* \(100vw \/ 1px\)\)\) \{[^}]*\}\s*\}/g, "");

let browser: Browser;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
});
afterAll(async () => {
  await browser?.close();
});

async function rootPx(sheet: string, w: number, h: number, reader: number, xa = false): Promise<number> {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Page.enable");
  await cdp.send("Page.setFontSizes", { fontSizes: { standard: reader, fixed: 13 } });
  await page.setContent(`<!doctype html><html${xa ? " data-dk-xa" : ""}><head><style>${sheet}</style></head><body>x</body></html>`);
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

// Nhìn xa (TV): chữ gốc tăng theo bề ngang từ 1280, 24px ở 1920; bậc thang dự phòng làm tròn lên, không bao giờ nhỏ hơn
// đường chính (chữ nhỏ nhất --fs-sm phải giữ được 20px × bề ngang / 1920 của LG webOS).
describe("tokens/core.css with data-dk-xa (TV)", () => {
  it("gives 16px up to 1280 and 24px at 1920, times the reader's size", async () => {
    for (const [w, h, px] of [[960, 540, 16], [1280, 720, 16], [1920, 1080, 24]] as const) {
      expect(await rootPx(css, w, h, 16, true), `${w}x${h}`).toBeCloseTo(px, 1);
      expect(await rootPx(css, w, h, 32, true), `${w}x${h} 200%`).toBeCloseTo(px * 2, 1);
      expect(await rootPx(noTyped, w, h, 16, true), `${w}x${h} fallback`).toBeCloseTo(px, 1);
    }
  });

  it("keeps --fs-sm at 20px per 1920 on both paths, the fallback a little above the fluid size", async () => {
    for (const w of [1300, 1500, 1700, 1800, 2000, 2400, 3000, 3840]) {
      const h = Math.round((w * 9) / 16);
      const fluid = await rootPx(css, w, h, 16, true);
      const step = await rootPx(noTyped, w, h, 16, true);
      const min = (20 * w) / 1920;
      expect(fluid * 0.875, `${w} fluid --fs-sm`).toBeGreaterThanOrEqual(min - 0.05);
      expect(step, `${w} step`).toBeGreaterThanOrEqual(fluid - 0.05);
      expect(step / fluid, `${w} step / fluid`).toBeLessThan(1.18);
    }
  });
});
