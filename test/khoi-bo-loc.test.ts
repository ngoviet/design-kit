// Hành vi của khối bo-loc: những thao tác cổng không bấm tới. Bố cục, màu, chữ do cổng đo.
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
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

const open = async (fn: (page: Page) => Promise<void>, query = ""): Promise<void> => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    await page.goto(`${server.origin}/blocks/html/bo-loc.html${query}`);
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await page.close();
  }
};
const at = (page: Page) =>
  page.evaluate(() => {
    const text = (s: string) => document.querySelector(s)!.textContent!.trim();
    return {
      kq: text(".filter-foot .result"),
      dang: document.querySelector<HTMLElement>(".pager")!.hidden ? "(ẩn)" : text("#dang-xem"),
      trang: [...document.querySelectorAll(".pager .so")].map((li) => li.textContent!.trim()).join(" "),
      muc: [...document.querySelectorAll<HTMLElement>("[data-f][aria-pressed=true]")].map((b) => b.dataset["f"]),
      tg: document.querySelector<HTMLInputElement>("[name=tg]:checked")!.value,
    };
  });
const START = { kq: "312 cảnh báo khớp bộ lọc", dang: "Hiển thị 21–40 trên 312", trang: "1 2 3 … 16", muc: ["nghiem-trong", "canh-bao"], tg: "7" };
const chip = (days: number) => `.chip:has([name=tg][value="${days}"])`;

describe("bo-loc: the count and the pager are one state", () => {
  it("the script draws exactly what the markup says", async () => {
    await open(async (page) => expect(await at(page)).toEqual(START));
  });
  it("a filter change moves both, and goes back to page 1", async () => {
    await open(async (page) => {
      await page.click("[data-f=canh-bao]");
      expect(await at(page)).toMatchObject({ kq: "41 cảnh báo khớp bộ lọc", dang: "Hiển thị 1–20 trên 41", trang: "1 2 3" });
      await page.click(chip(1));
      expect(await at(page)).toMatchObject({ kq: "6 cảnh báo khớp bộ lọc", dang: "Hiển thị 1–6 trên 6", trang: "1" });
    });
  });
  it("with every level off it says why and hides the pager", async () => {
    await open(async (page) => {
      await page.click("[data-f=nghiem-trong]");
      await page.click("[data-f=canh-bao]");
      expect(await at(page)).toMatchObject({ kq: "Chưa chọn mức độ nào: bật ít nhất một mức để xem cảnh báo.", dang: "(ẩn)" });
    });
  });
  it("Reset gives back both groups as they were at first", async () => {
    await open(async (page) => {
      await page.click(chip(1));
      await page.click("[data-f=thong-tin]");
      await page.click("#xoa-loc");
      expect(await at(page)).toEqual({ ...START, dang: "Hiển thị 1–20 trên 312", trang: "1 2 … 16" });
    });
  });
});

describe("bo-loc: time is one choice, reached and changed by keyboard", () => {
  it("one Tab stop, arrows change it", async () => {
    await open(async (page) => {
      await page.focus("[data-f=thong-tin]");
      await page.keyboard.press("Tab");
      await page.keyboard.press("ArrowRight");
      expect((await at(page)).tg).toBe("30");
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement!.id)).toBe("xoa-loc");
    });
  });
});

describe("bo-loc: the pager", () => {
  it("focus stays in the pager when the pressed link is redrawn or runs out", async () => {
    await open(async (page) => {
      const focus = () => page.evaluate(() => document.activeElement!.getAttribute("aria-label") ?? document.activeElement!.textContent!.trim());
      await page.focus(".pager [aria-label='Trang 16']");
      await page.keyboard.press("Enter");
      expect(await focus()).toBe("Trang 16");
      expect((await at(page)).dang).toBe("Hiển thị 301–312 trên 312");
      await page.focus(".pager li:first-child a");
      await page.keyboard.press("Enter");
      expect(await focus()).toBe("Trước");
      await page.click(".pager [aria-label='Trang 1']");
      await page.click(".pager li:last-child a");
      await page.focus(".pager li:first-child a");
      await page.keyboard.press("Enter");
      // Về trang 1 thì "Trước" hết đường: focus sang số trang đang xem.
      expect(await focus()).toBe("Trang 1");
    });
  });
  it("a bigger page keeps the first row in view", async () => {
    await open(async (page) => {
      await page.click(".pager [aria-label='Trang 3']");
      await page.click(".pager li:last-child a");
      expect((await at(page)).dang).toBe("Hiển thị 61–80 trên 312");
      await page.selectOption("#moi-trang", "50");
      expect((await at(page)).dang).toBe("Hiển thị 51–100 trên 312");
    });
  });
  it("leaving and pressing Back finds the same filter and page, without extra Back presses", async () => {
    await open(async (page) => {
      await page.click(chip(30));
      await page.click("[data-f=canh-bao]");
      await page.selectOption("#moi-trang", "50");
      await page.click(".pager [aria-label='Trang 2']");
      const before = await at(page);
      expect(before.dang).toBe("Hiển thị 51–100 trên 176");
      await page.goto(`${server.origin}/blocks/html/chi-so.html`);
      await page.goBack();
      expect(await at(page)).toEqual(before);
      expect(new URL(page.url()).searchParams.get("dk")).toBe("net");
    }, "?dk=net");
  });
});
