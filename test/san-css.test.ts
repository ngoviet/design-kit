// Mức sàn của kit là Chromium 108 (TV Samsung và LG đời 2024). Cổng chạy trên trình duyệt mới nên không thấy lỗi chỉ có ở bản cũ; ở đây đọc cây CSS của từng khối
// và bắt những cách viết đã biết là hỏng ở đó (22/12/2026): hàm mới đặt trong biến CSS ngoài @supports (biến vẫn được nhận, rồi hỏng ở nơi dùng: nền
// thành trong suốt, mất cả transition), CSS lồng nhau (108 nuốt luôn khai báo đứng sau), popover đang đóng mà vẫn hiện. Màu oklch(), color-mix() trong
// biến có khối định nghĩa lại riêng, đo bằng hành vi ở check-tv-engine.test.ts.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";

const root = join(__dirname, "..");
let browser: Browser;
let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
  server = await startServer(root);
});
afterAll(async () => {
  await browser.close();
  server.server.close();
});

const scan = (): string[] => {
  const NEW = /(?<![\w-])(light-dark|contrast-color|linear|sibling-index|sibling-count|calc-size|random|if|sin|cos|tan|asin|acos|atan2?|pow|sqrt|hypot|log|exp|round|mod|rem|abs|sign)\(|\b(oklch|oklab|rgb|hsl|color|lch|lab)\(from /;
  const out = new Set<string>();
  const walk = (rules: CSSRuleList, guarded: boolean): void => {
    for (const r of Array.from(rules)) {
      if (r instanceof CSSStyleRule) {
        if (!guarded) for (const p of Array.from(r.style)) if (p.startsWith("--") && NEW.test(r.style.getPropertyValue(p))) out.add(`${r.selectorText} { ${p}: ${r.style.getPropertyValue(p).trim().slice(0, 40)} } ngoài @supports`);
        if (r.cssRules.length) out.add(`CSS lồng nhau trong ${r.selectorText}`);
      } else if ("cssRules" in r) walk((r as CSSGroupingRule).cssRules, guarded || r instanceof CSSSupportsRule);
    }
  };
  for (const s of Array.from(document.styleSheets)) walk(s.cssRules, false);
  for (const e of Array.from(document.querySelectorAll("[popover]"))) if (!e.matches(":popover-open") && e.getClientRects().length) out.add(`popover đang đóng mà vẫn hiện: ${e.id || e.className}`);
  return [...out];
};

describe("CSS that Chromium 108 can live with", () => {
  it("in every HTML block, tokens included", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const bad: string[] = [];
    for (const f of readdirSync(join(root, "blocks", "html")).filter((x) => x.endsWith(".html"))) {
      await page.goto(`${server.origin}/blocks/html/${f}`);
      for (const b of await page.evaluate(scan)) bad.push(`${f}: ${b}`);
    }
    await page.close();
    expect(bad).toEqual([]);
  });
  // Không thuộc mức sàn, nhưng cũng đọc từ cây CSS: 0.6.0 bật chuyển cảnh giữa hai trang trong _base.css, và trang chép khối dính lỗi script khi người
  // dùng bấm Quay lại (22/12/2026). Chuyển cảnh trong một trang (trinh-tu) thì được.
  it("no block turns on transitions between two pages", async () => {
    const page = await browser.newPage();
    const co = (): Promise<boolean> => page.evaluate(() => {
      const dao = (rules: CSSRuleList): boolean => Array.from(rules).some((r) => r.cssText.startsWith("@view-transition") || ("cssRules" in r && dao((r as CSSGroupingRule).cssRules)));
      return Array.from(document.styleSheets).some((s) => dao(s.cssRules));
    });
    const bad: string[] = [];
    for (const f of readdirSync(join(root, "blocks", "html")).filter((x) => x.endsWith(".html"))) {
      await page.goto(`${server.origin}/blocks/html/${f}`);
      if (await co()) bad.push(f);
    }
    expect(bad).toEqual([]);
    // Đối chứng: phép đọc này thấy được luật nằm trong @media.
    await page.setContent("<style>@media all { @view-transition { navigation: auto; } }</style>");
    expect(await co()).toBe(true);
    await page.close();
  });
  it("catches each of the three on a page that has them", async () => {
    const page = await browser.newPage();
    await page.setContent(`<style>:root { --nen: light-dark(#fff, #000); } @supports (color: light-dark(red, red)) { :root { --chu: light-dark(#000, #fff); } } .a { color: red; & b { color: blue; } } .m { display: grid; }</style><div class="a"><b>x</b></div><div class="m" popover id="menu">Hồ sơ</div>`);
    const got = (await page.evaluate(scan)).join("\n");
    await page.close();
    expect(got).toContain("--nen");
    expect(got).not.toContain("--chu");
    expect(got).toContain("CSS lồng nhau trong .a");
    expect(got).toContain("popover đang đóng mà vẫn hiện: menu");
  });
});
