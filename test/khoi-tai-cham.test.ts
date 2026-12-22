// Khối mở qua mạng chậm: HTML về làm hai đợt, script ở cuối trang chạy sau khi phần trên đã vẽ. Cổng đo trên máy chủ cục bộ nhận trọn tệp một lần nên
// không thấy bố cục nhảy ở lúc này (22/12/2026: bai-hoc 0,156, bai-viet 0,158, bieu-do 0,26; CI chậm hơn nên lúc báo lúc không).
import { readFileSync, readdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";

const root = join(__dirname, "..");
const KHOI = readdirSync(join(root, "blocks", "html")).filter((f) => f.endsWith(".html"));
const LOAI: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2" };
let browser: Browser;
let web: Server;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
  web = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    try {
      const body = readFileSync(join(root, path));
      res.writeHead(200, { "content-type": LOAI[extname(path)] ?? "application/octet-stream" });
      if (!path.endsWith(".html")) return void res.end(body);
      const giua = Math.floor(body.length * 0.6);
      res.write(body.subarray(0, giua));
      setTimeout(() => res.end(body.subarray(giua)), 300);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((ok) => web.listen(0, "127.0.0.1", ok));
});
afterAll(async () => {
  await browser.close();
  web.close();
});

describe("a block whose HTML arrives in two parts", { timeout: 120_000 }, () => {
  it.each(KHOI)("%s does not jump when the rest comes", async (f) => {
    const nhay: string[] = [];
    for (const [width, height] of [[1280, 800], [390, 844]] as const) {
      const page = await browser.newPage({ viewport: { width, height }, colorScheme: "light" });
      await page.addInitScript(() => {
        const w = window as unknown as { __nhay: number; __cho: string };
        w.__nhay = 0;
        new PerformanceObserver((l) => {
          for (const e of l.getEntries() as Array<PerformanceEntry & { value: number; sources: Array<{ node: Node | null }> }>) {
            w.__nhay += e.value;
            const n = e.sources[0]?.node;
            if (e.value > 0.02) w.__cho = n instanceof Element ? `${n.tagName.toLowerCase()}.${n.className}` : (n?.textContent ?? "");
          }
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto(`http://127.0.0.1:${(web.address() as AddressInfo).port}/blocks/html/${f}?dk=dam`);
      await page.evaluate(() => document.fonts.ready.then(() => new Promise((k) => requestAnimationFrame(() => requestAnimationFrame(k)))));
      const [cls, cho] = await page.evaluate(() => { const w = window as unknown as { __nhay: number; __cho?: string }; return [w.__nhay, w.__cho ?? ""] as const; });
      if (cls > 0.1) nhay.push(`${width}: ${cls.toFixed(3)} ${cho}`);
      await page.close();
    }
    expect(nhay).toEqual([]);
  });
});
