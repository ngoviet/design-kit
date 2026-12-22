// Hành vi của khối form-dang-nhap: những thao tác cổng không bấm tới. Bố cục, màu, chữ do cổng đo.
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

const open = async (fn: (page: Page) => Promise<void>): Promise<void> => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.clock.install();
    await page.goto(`${server.origin}/blocks/html/form-dang-nhap.html`);
    await fn(page);
  } finally {
    await page.close();
  }
};
const fillAll = async (page: Page) => {
  await page.fill("#email", "ha.nguyen@vidu.vn");
  await page.fill("#current-password", "matkhau-dai-9");
};
const at = (page: Page) =>
  page.evaluate(() => ({
    loi: !document.getElementById("loi-chung")!.hidden,
    nut: document.querySelector(".submit")!.textContent!.trim(),
    focus: document.activeElement === document.querySelector(".submit"),
  }));

describe("form-dang-nhap: sending", () => {
  it("sending by keyboard keeps the focus on the button while busy, and a second Enter sends nothing", async () => {
    await open(async (page) => {
      await fillAll(page);
      await page.focus(".submit");
      await page.keyboard.press("Enter");
      expect(await at(page)).toEqual({ loi: false, nut: "Đang đăng nhập…", focus: true });
      await page.clock.runFor(500);
      await page.keyboard.press("Enter");
      await page.clock.runFor(500);
      // Lần Enter giữa chừng không khởi động lại: 900 ms tính từ lần đầu.
      expect(await at(page)).toEqual({ loi: true, nut: "Đăng nhập", focus: true });
    });
  });
  it("the message of the last refusal goes away when sending again, and comes back with the next refusal", async () => {
    await open(async (page) => {
      await fillAll(page);
      await page.click(".submit");
      await page.clock.runFor(1_000);
      expect((await at(page)).loi).toBe(true);
      await page.fill("#current-password", "matkhau-khac-8");
      await page.click(".submit");
      expect((await at(page)).loi).toBe(false);
      await page.clock.runFor(1_000);
      expect((await at(page)).loi).toBe(true);
    });
  });
  it("a corrected field loses its error on leaving it", async () => {
    await open(async (page) => {
      await page.click(".submit");
      expect(await page.isVisible("#email-loi")).toBe(true);
      await page.fill("#email", "ha.nguyen@vidu.vn");
      await page.focus("#current-password");
      expect(await page.isVisible("#email-loi")).toBe(false);
    });
  });
});

describe("form-dang-nhap: the show-password button", () => {
  it("keeps one name; only aria-pressed and the field change", async () => {
    await open(async (page) => {
      const state = () =>
        page.evaluate(() => {
          const b = document.querySelector(".toggle")!;
          return [b.textContent!.trim(), b.getAttribute("aria-pressed"), (document.getElementById("current-password") as HTMLInputElement).type];
        });
      expect(await state()).toEqual(["Hiện mật khẩu", "false", "password"]);
      await page.click(".toggle");
      expect(await state()).toEqual(["Hiện mật khẩu", "true", "text"]);
      await page.click(".toggle");
      expect(await state()).toEqual(["Hiện mật khẩu", "false", "password"]);
    });
  });
});
