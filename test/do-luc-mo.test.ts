import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, Page } from "playwright-core";
import { launchBrowser, startServer } from "../src/browser.js";
import { contrastMorePass } from "../src/emulate.js";
import { measurePixelText } from "../src/pixelcontrast.js";
import { installVitals } from "../src/probe.js";
import { shootPage } from "../src/shot.js";
import { BASE, own, pageRows, root, run } from "./gate.js";

// LCP và CLS là số của lúc mở trang. Ảnh cả trang mà cổng chụp làm Chromium vẽ lần đầu đoạn chữ nằm dưới màn, và mục LCP mới đó từng thành số của
// trang: màn Cài đặt của một app thật hiện xong sau 0,13 giây mà bị báo 10,5 giây (27/12/2026).
const axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
let browser: Browser;
let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  browser = (await launchBrowser(process.env)).browser;
  server = await startServer(root);
}, 120_000);
afterAll(async () => {
  await browser.close();
  server.server.close();
});

interface Vitals { lcp: number; cls: number; until?: number }
const vitals = (page: Page): Promise<Vitals> => page.evaluate(() => ({ ...(window as unknown as { __dk: Vitals }).__dk }));

/** Mở một trang như cổng mở, đợi nó vẽ xong, làm một việc của cổng rồi trả số trước và sau. */
async function around(name: string, act: (page: Page) => Promise<unknown>): Promise<{ before: Vitals; after: Vitals }> {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.addInitScript(installVitals);
    await page.goto(`${server.origin}/test/fixtures/${name}.html`, { waitUntil: "load" });
    // Trình duyệt vừa mở, máy bận: trang tải xong rồi mà hơn 400 ms sau mới vẽ lần đầu (28/12/2026: 20 trên 72 lần).
    await page.waitForFunction(() => (window as unknown as { __dk: Vitals }).__dk.lcp > 0);
    await page.waitForTimeout(400);
    const before = await vitals(page);
    await act(page);
    await page.waitForTimeout(400);
    return { before, after: await vitals(page) };
  } finally {
    await page.close();
  }
}

describe("lcp, cls: only what the page itself does counts", () => {
  it("a picture of the whole page is not the page's largest paint", async () => {
    const dir = own("do-luc-mo");
    const { before, after } = await around("lcp-duoi-man-dung", (page) => shootPage(page, join(dir, "trang.png"), "trang.png"));
    expect(before.lcp).toBeGreaterThan(0);
    expect(after.lcp).toBe(before.lcp);
  }, 60_000);

  it("passes that scroll frame by frame or switch a mode close the count first, only when they act", async () => {
    const contrast = (page: Page): Promise<unknown> => contrastMorePass(page, axeSource);
    const closed: Record<string, boolean> = {};
    for (const [key, name, act] of [
      ["text over a picture", "tuong-phan-anh-sai", measurePixelText],
      ["no text over a picture", "lcp-duoi-man-dung", measurePixelText],
      ["declares prefers-contrast", "may-nguoi-dung-tuong-phan-dung", contrast],
      ["does not declare it", "lcp-duoi-man-dung", contrast],
    ] as const) closed[key] = (await around(name, (page) => act(page))).after.until !== undefined;
    expect(closed).toEqual({ "text over a picture": true, "no text over a picture": false, "declares prefers-contrast": true, "does not declare it": false });
  }, 60_000);

  it("the gate: text under the first screen is not a late LCP, a price that comes after 2.5 s is", async () => {
    const dir = own("do-luc-mo-cong");
    const pages = ["lcp-duoi-man-dung", "lcp-duoi-man-sai"];
    const { out } = await run(["check", ...pages.map((p) => `test/fixtures/${p}.html`), ...BASE.filter((f) => f !== "--no-shots"), "--shots", dir, "--viewports", "1280", "--jobs", "2"]);
    expect(pageRows(out, pages[0]!, "lcp")).toEqual([]);
    expect(pageRows(out, pages[1]!, "lcp")).toEqual([expect.stringMatching(/LCP [2-9]\d{3} ms > 2500/)]);
  }, 120_000);
});
