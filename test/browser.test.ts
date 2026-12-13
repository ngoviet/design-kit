import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FALLBACK_LAUNCH, launchBrowser, startServer } from "../src/browser.js";

const root = join(__dirname, "..");
const TEXT = "Cổng đo giao diện cho agent: chữ Việt có dấu đầy đủ như ắ, ế, ữ, ỡ, ỹ phải xuống dòng đúng chỗ như trên máy người đọc.";

describe("launchBrowser", () => {
  it("opens Playwright's Chromium without font hinting, since the headless shell rounds every glyph advance", () => {
    expect(FALLBACK_LAUNCH.args).toContain("--font-render-hinting=none");
  });

  // PC1: Edge. CI: Chromium của Playwright (đường lùi). Hai nơi phải đặt chữ như nhau thì phép đo theo bề rộng chữ (tràn,
  // chữ bị cắt, độ dài dòng, chữ bị che, stress…) mới cho cùng kết quả.
  describe("in the browser the gate uses here", () => {
    let browser: Browser;
    let via = "";
    let srv: Awaited<ReturnType<typeof startServer>>;
    beforeAll(async () => {
      ({ browser, via } = await launchBrowser(process.env));
      srv = await startServer(root);
    });
    afterAll(async () => {
      await browser?.close();
      srv?.server.close();
    });

    it("lays text out at the font's own advance widths, like Chrome and Edge on a reader's screen", async () => {
      const page = await browser.newPage();
      await page.goto(`${srv.origin}/test/fixtures/be-rong-chu.html`);
      const rows = await page.evaluate(async (text) => {
        const span = document.createElement("span");
        span.style.cssText = "position:absolute;white-space:nowrap;font-synthesis:none";
        span.textContent = text;
        document.body.append(span);
        const out: Array<{ font: string; ratio: number }> = [];
        // Font không có trục opsz: phóng cỡ không đổi hình chữ, nên bề rộng ở 10 lần cỡ chia 10 là bề rộng thật.
        for (const [fam, size] of [["Be Vietnam Pro", 16], ["Be Vietnam Pro", 14], ["JetBrains Mono", 14]] as const) {
          await document.fonts.load(`400 ${size}px "${fam}"`, text);
          const width = (px: number): number => {
            span.style.font = `400 ${px}px "${fam}", monospace`;
            return span.getBoundingClientRect().width;
          };
          out.push({ font: `${fam} ${size}px`, ratio: width(size) / (width(size * 10) / 10) });
        }
        return out;
      }, TEXT);
      await page.close();
      // Đo 13/12/2026: Edge và Chromium CI có cờ lệch dưới 0,002%; headless shell mặc định 0,60%, 0,91%, 4,76% (8,4px thành 8px).
      expect(rows.filter((r) => Math.abs(r.ratio - 1) >= 0.001).map((r) => `${r.font} via ${via}: ${r.ratio.toFixed(4)}`)).toEqual([]);
    });
  });
});
