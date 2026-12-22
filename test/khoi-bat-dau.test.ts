// Hành vi của khối bat-dau: những thao tác cổng không bấm tới. Bố cục, màu, chữ do cổng đo.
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

// Mỗi ca một ngữ cảnh riêng: khối nhớ trạng thái trong localStorage.
const open = async (fn: (page: Page) => Promise<void>): Promise<void> => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    await page.goto(`${server.origin}/blocks/html/bat-dau.html`);
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await ctx.close();
  }
};
const at = (page: Page) =>
  page.evaluate(() => ({
    xong: [...document.querySelectorAll<HTMLElement>("#viec li.done")].map((li) => li.dataset["k"]),
    dem: document.getElementById("dem-xong")!.textContent,
    bat: (document.getElementById("sw-mat") as HTMLInputElement).checked,
    meo: !document.getElementById("meo-canh-bao")!.hidden,
    danhSach: !document.getElementById("bat-dau")!.hidden,
    troGiup: !document.getElementById("mo-bat-dau")!.hidden,
    focus: document.activeElement!.id || (document.activeElement as HTMLElement).dataset["lam"] || document.activeElement!.tagName,
  }));

describe("bat-dau: the task that turns the alert on", () => {
  it("with tips on it leads to the switch and shows the tip, the switch stays as it was", async () => {
    await open(async (page) => {
      await page.click("[data-lam=canh-bao]");
      expect(await at(page)).toMatchObject({ bat: false, meo: true, focus: "sw-mat", dem: "1/4 đã xong" });
    });
  });
  it("with tips off it turns the switch on itself", async () => {
    await open(async (page) => {
      await page.click("[data-lam=canh-bao]");
      await page.click("[data-meo=tat]");
      await page.click("[data-lam=canh-bao]");
      expect(await at(page)).toMatchObject({ bat: true, meo: false, xong: ["them", "canh-bao"], dem: "2/4 đã xong", focus: "phong" });
    });
  });
  it("the tick and the switch say the same after a reload, on and off", async () => {
    await open(async (page) => {
      await page.check("#sw-mat");
      await page.reload();
      expect(await at(page)).toMatchObject({ bat: true, xong: ["them", "canh-bao"] });
      await page.uncheck("#sw-mat");
      await page.reload();
      expect(await at(page)).toMatchObject({ bat: false, xong: ["them"] });
    });
  });
});

describe("bat-dau: focus and the way back", () => {
  it("finishing a task by keyboard moves the focus to the next one, then to the heading", async () => {
    await open(async (page) => {
      await page.focus("[data-lam=phong]");
      await page.keyboard.press("Enter");
      expect((await at(page)).focus).toBe("canh-bao");
      await page.check("#sw-mat");
      await page.focus("[data-lam=moi]");
      await page.keyboard.press("Enter");
      expect(await at(page)).toMatchObject({ focus: "bd-h", dem: "Xong cả 4, bạn đã sẵn sàng" });
    });
  });
  it("hidden or turned off for good, Help brings the list back, also after a reload", async () => {
    for (const nut of ["#an-bat-dau", "#tat-bat-dau"]) {
      await open(async (page) => {
        await page.click(nut);
        expect(await at(page)).toMatchObject({ danhSach: false, troGiup: true, focus: "mo-bat-dau" });
        await page.reload();
        expect(await at(page)).toMatchObject({ danhSach: false, troGiup: true });
        await page.click("#mo-bat-dau");
        expect(await at(page)).toMatchObject({ danhSach: true, troGiup: false, focus: "bd-h" });
        // Mở lại là cần hướng dẫn: mẹo cũng chạy lại.
        await page.click("[data-lam=canh-bao]");
        expect((await at(page)).meo).toBe(true);
      });
    }
  });
});
