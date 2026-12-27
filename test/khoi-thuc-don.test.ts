// Hành vi của khối thuc-don: bàn phím của menu lệnh, danh sách lệnh, thẻ, nút "?". Bố cục và màu do cổng đo.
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

const open = async (fn: (page: Page) => Promise<void>, size: [number, number] = [1280, 800]): Promise<void> => {
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    await page.goto(`${server.origin}/blocks/html/thuc-don.html`);
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await page.close();
  }
};
/** Chữ của phần tử đang focus, bỏ dòng phụ. */
const active = (page: Page): Promise<string> => page.evaluate(() => (document.activeElement?.id || document.activeElement?.textContent || "").trim());
const keys = async (page: Page, ...k: string[]): Promise<string> => {
  for (const x of k) await page.keyboard.press(x);
  return active(page);
};
const opened = (page: Page, id: string) => page.evaluate((i) => document.getElementById(i)!.matches(":popover-open"), id);
/** Mở menu của Camera cổng bằng một phím rồi chờ focus vào menu (sự kiện toggle tới sau một nhịp). */
const openMenu = async (page: Page, key = "Enter"): Promise<void> => {
  await page.focus("#cam");
  await page.keyboard.press(key);
  await page.waitForFunction(() => document.activeElement?.getAttribute("role")?.startsWith("menuitem"));
};

describe("thuc-don: the command menu (role=menu)", () => {
  it("Enter, Space and Arrow Down open on the first item, Arrow Up on the last", async () => {
    await open(async (page) => {
      for (const [key, item] of [["Enter", "Đổi tên"], ["Space", "Đổi tên"], ["ArrowDown", "Đổi tên"], ["ArrowUp", "Xoá khỏi danh sách"]] as const) {
        await openMenu(page, key);
        expect([key, await active(page), await page.getAttribute("#cam", "aria-expanded")]).toEqual([key, item, "true"]);
        await page.keyboard.press("Escape");
        await expect.poll(() => page.getAttribute("#cam", "aria-expanded")).toBe("false");
        expect(await active(page)).toBe("cam");
      }
    });
  });
  it("on a TV (data-dk-xa) the arrows walk past the button to the next row; only OK opens the menu", async () => {
    await open(async (page) => {
      await page.evaluate(() => document.documentElement.setAttribute("data-dk-xa", ""));
      await page.focus("#cam");
      for (const key of ["ArrowDown", "ArrowUp"]) {
        await page.keyboard.press(key);
        expect([key, await page.getAttribute("#cam", "aria-expanded")]).toEqual([key, "false"]);
      }
      await openMenu(page);
      expect(await active(page)).toBe("Đổi tên");
    });
  });
  it("arrows wrap, Home and End jump, a disabled item is reachable but does nothing", async () => {
    await open(async (page) => {
      await openMenu(page);
      expect(await keys(page, "ArrowUp")).toBe("Xoá khỏi danh sách");
      expect(await keys(page, "ArrowDown")).toBe("Đổi tên");
      expect(await keys(page, "End")).toBe("Xoá khỏi danh sách");
      expect(await keys(page, "Home", "ArrowDown", "ArrowDown")).toContain("Cập nhật phần mềm");
      await page.keyboard.press("Enter");
      expect(await opened(page, "cam-menu")).toBe(true);
      expect(await page.textContent("#ket-qua")).toBe("");
    });
  });
  it("typing jumps to the item, with or without accents", async () => {
    await open(async (page) => {
      await openMenu(page);
      expect(await keys(page, "x")).toBe("Xoá khỏi danh sách");
      await page.waitForTimeout(700);
      expect(await keys(page, "d")).toBe("Đổi tên");
      await page.waitForTimeout(700);
      expect(await keys(page, "k", "h", "o")).toBe("Khởi động lại");
    });
  });
  it("Space ticks and stays open, Enter chooses, closes and gives focus back; Tab leaves in page order", async () => {
    await open(async (page) => {
      await openMenu(page);
      const box = page.locator("#cam-menu [role=menuitemcheckbox]");
      await keys(page, "End", "ArrowUp", "Space");
      expect([await box.getAttribute("aria-checked"), await opened(page, "cam-menu")]).toEqual(["false", true]);
      expect(await page.textContent("#ket-qua")).toBe("Camera cổng: đã tắt báo khi mất kết nối.");
      expect(await keys(page, "Enter")).toBe("cam");
      expect([await box.getAttribute("aria-checked"), await opened(page, "cam-menu")]).toEqual(["true", false]);
      await openMenu(page);
      expect(await keys(page, "Tab")).toBe("tv");
      expect(await opened(page, "cam-menu")).toBe(false);
    });
  });
  it("opens downward with room, flips up at the bottom edge, and stays inside a 320 px screen", async () => {
    for (const size of [[1280, 800], [320, 640]] as Array<[number, number]>) {
      await open(async (page) => {
        const place = async (id: string, block: ScrollLogicalPosition) => {
          await page.evaluate(([i, b]) => document.getElementById(i!)!.scrollIntoView({ block: b as ScrollLogicalPosition }), [id, block]);
          await page.click(`#${id}`);
          await page.waitForSelector(`#${id}-menu:popover-open`);
          const m = (await page.locator(`#${id}-menu`).boundingBox())!, n = (await page.locator(`#${id}`).boundingBox())!;
          expect(m.x).toBeGreaterThanOrEqual(0);
          expect(m.x + m.width).toBeLessThanOrEqual(size[0]);
          expect(m.y).toBeGreaterThanOrEqual(0);
          expect(m.y + m.height).toBeLessThanOrEqual(size[1]);
          return m.y >= n.y + n.height - 1 ? "down" : m.y + m.height <= n.y + 1 ? "up" : "over";
        };
        expect([size, await place("cam", "center"), await place("nas", "end")]).toEqual([size, size[0] === 1280 ? "down" : expect.stringMatching(/down|up/), "up"]);
      }, size);
    }
  });
});

describe("thuc-don: the list of commands, the help button and the tabs", () => {
  it("the list is plain Tab order and closes when a command is chosen", async () => {
    await open(async (page) => {
      await page.focus("#chia-se");
      await page.keyboard.press("Enter");
      expect(await opened(page, "chia-se-ds")).toBe(true);
      expect(await page.locator("#chia-se-ds [role]").count()).toBe(0);
      expect(await keys(page, "Tab")).toContain("Chép liên kết xem");
      expect(await keys(page, "Tab")).toContain("Tải ảnh PNG");
      await page.keyboard.press("Enter");
      expect([await opened(page, "chia-se-ds"), await active(page), await page.textContent("#ket-qua")]).toEqual([false, "chia-se", "Đang tải so-do-mang.png"]);
      // Tab qua hết danh sách thì nó đóng, không che nút kế tiếp đang được focus.
      await page.keyboard.press("Enter");
      expect(await opened(page, "chia-se-ds")).toBe(true);
      expect(await keys(page, "Tab", "Tab", "Tab", "Tab")).toBe("hoi-nguong");
      expect(await opened(page, "chia-se-ds")).toBe(false);
    });
  });
  it("the help opens by keyboard and by tap, not by hovering, and Escape closes it", async () => {
    await open(async (page) => {
      await page.hover("#hoi-nguong");
      await page.waitForTimeout(400);
      expect(await opened(page, "goi-y-nguong")).toBe(false);
      await page.focus("#hoi-nguong");
      await page.keyboard.press("Enter");
      expect(await opened(page, "goi-y-nguong")).toBe(true);
      await page.keyboard.press("Escape");
      expect([await opened(page, "goi-y-nguong"), await active(page)]).toEqual([false, "hoi-nguong"]);
      await page.click("#hoi-nguong");
      expect(await opened(page, "goi-y-nguong")).toBe(true);
    });
  });
  it("tabs are one Tab stop; arrows, Home and End move and show the panel", async () => {
    await open(async (page) => {
      const shown = () => page.$$eval("[role=tabpanel]", (l) => l.filter((p) => !(p as HTMLElement).hidden).map((p) => p.id));
      await page.focus("#t-ket-noi");
      expect([await keys(page, "ArrowRight"), await shown()]).toEqual(["t-luu-luong", ["p-luu-luong"]]);
      expect([await keys(page, "End"), await shown()]).toEqual(["t-canh-bao", ["p-canh-bao"]]);
      expect(await keys(page, "ArrowRight")).toBe("t-ket-noi");
      expect(await keys(page, "ArrowLeft")).toBe("t-canh-bao");
      expect(await keys(page, "Tab")).toBe("p-canh-bao");
      expect(await keys(page, "Shift+Tab")).toBe("t-canh-bao");
    });
  });
});
