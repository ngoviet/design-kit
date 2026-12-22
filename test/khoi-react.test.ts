// Khối React trên bản dựng (blocks/react/dist): vòng focus và ô lỗi. Bố cục, màu, chữ do cổng đo trên cùng bản dựng.
// Tới 22/12/2026 thành phần shadcn mang ring-ring/50: 2,19:1 trên nền sáng, 1,38:1 ở ô lỗi và nút đỏ, mà cổng vẫn "ok" vì có vòng là đủ.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";

const root = join(__dirname, "..");
const DIST = join(root, "blocks", "react", "dist");
let browser: Browser;
let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
  server = await startServer(DIST);
});
afterAll(async () => {
  await browser.close();
  server.server.close();
});

/** Vòng của phần tử đang focus: kiểu, bề dày (px), tương phản với nền ngay phía sau nó. */
const ring = (page: Page) =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement;
    const g = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d")!;
    const rgba = (c: string): number[] => {
      g.clearRect(0, 0, 1, 1);
      g.fillStyle = c;
      g.fillRect(0, 0, 1, 1);
      return Array.from(g.getImageData(0, 0, 1, 1).data);
    };
    const lum = (c: number[]): number => {
      const [r, gr, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * gr + 0.0722 * b;
    };
    let nen: number[] = [255, 255, 255, 255];
    for (let a = e.parentElement; a; a = a.parentElement) {
      const c = rgba(getComputedStyle(a).backgroundColor);
      if (c[3]! > 250) { nen = c; break; }
    }
    const cs = getComputedStyle(e);
    const [x, y] = [lum(rgba(cs.outlineColor)), lum(nen)];
    return { ten: `${e.tagName.toLowerCase()} ${e.getAttribute("aria-label") ?? (e.textContent || e.id)}`.trim().slice(0, 40), kieu: cs.outlineStyle, day: parseFloat(cs.outlineWidth), tuongPhan: (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
  });

// CI dựng blocks/react trước bước test; máy chưa dựng thì bỏ qua.
describe.skipIf(!existsSync(join(DIST, "form-dang-nhap.html")) && !process.env["CI"])("react blocks", { timeout: 120_000 }, () => {
  it("the focus ring is solid, 2px or more, and 3:1 on its background, in six directions, light and dark", async () => {
    const kem: string[] = [];
    let dem = 0;
    for (const dk of ["dem", "giay", "dam", "kinh", "net", "vui"])
      for (const colorScheme of ["light", "dark"] as const) {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme, reducedMotion: "reduce" });
        for (const trang of ["form-dang-nhap", "hop-thoai"]) {
          await page.goto(`${server.origin}/${trang}.html?dk=${dk}`);
          await page.locator("button").first().waitFor();
          // Gửi trống: ô email thành ô lỗi và nhận focus, đúng chỗ vòng cũ mờ nhất.
          if (trang === "form-dang-nhap") {
            await page.locator("button[type=submit]").click();
            await page.locator("[aria-invalid=true]").first().waitFor();
          }
          for (let i = 0; i < 7; i++) {
            if (i || trang === "hop-thoai") await page.keyboard.press("Tab");
            if (await page.evaluate(() => document.activeElement === document.body)) break;
            const v = await ring(page);
            dem++;
            if (v.kieu !== "solid" || v.day < 2 || v.tuongPhan < 3) kem.push(`${dk} ${colorScheme} ${v.ten}: ${v.kieu} ${v.day}px ${v.tuongPhan.toFixed(2)}:1`);
          }
        }
        await page.close();
      }
    expect(kem).toEqual([]);
    expect(dem).toBeGreaterThan(80);
  });

  it("form-dang-nhap: a corrected field loses its error on leaving it, not at the next submit", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(`${server.origin}/form-dang-nhap.html?dk=dem`);
    await page.locator("button[type=submit]").click();
    const email = page.locator("input[type=email]");
    await expect.poll(() => email.getAttribute("aria-invalid")).toBe("true");
    await email.fill("ha@example.com");
    await email.press("Tab");
    await expect.poll(() => email.getAttribute("aria-invalid")).toBe("false");
    await page.close();
  });
});
