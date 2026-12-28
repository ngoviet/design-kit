// Hành vi của các khối khung (dau-trang, thanh-ben, hop-thoai, thong-bao, chi-so, bai-viet): thứ cổng không bấm tới.
// Số dòng nêu trong tên ca là của báo cáo lỗi ngày 22/12/2026.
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

const open = async (path: string, size: [number, number], fn: (page: Page) => Promise<void>): Promise<void> => {
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    await page.goto(`${server.origin}/blocks/html/${path}`);
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await page.close();
  }
};
const active = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const a = document.activeElement!;
    return a === document.body ? "body" : a.id ? `#${a.id}` : (a.getAttribute("aria-label") ?? a.textContent ?? "").replace(/\s+/g, " ").trim();
  });

describe("dau-trang", () => {
  const expanded = (page: Page) => page.getAttribute(".menu-btn", "aria-expanded");
  it("opening Menu by keyboard moves focus to the first link; Escape closes it from a link and from the button (row 10)", async () => {
    await open("dau-trang.html", [390, 844], async (page) => {
      await page.focus(".menu-btn");
      await page.keyboard.press("Enter");
      expect([await expanded(page), await active(page)]).toEqual(["true", "Tổng quan"]);
      await page.keyboard.press("Tab");
      expect(await active(page)).toBe("Thiết bị");
      await page.keyboard.press("Escape");
      expect([await expanded(page), await active(page)]).toEqual(["false", "Menu"]);
      await page.keyboard.press("Enter");
      await page.focus(".menu-btn");
      await page.keyboard.press("Escape");
      expect([await expanded(page), await active(page)]).toEqual(["false", "Menu"]);
    });
  });
  it("the account menu opens inside the screen, closes on Escape with focus back, and leaves the Menu button alone", async () => {
    await open("dau-trang.html", [320, 640], async (page) => {
      await page.focus("#tk-nut");
      await page.keyboard.press("Enter");
      await page.waitForSelector("#tk-menu:popover-open");
      const box = (await page.locator("#tk-menu").boundingBox())!;
      const nut = (await page.locator("#tk-nut").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      expect(box.y).toBeGreaterThanOrEqual(nut.y + nut.height - 1);
      await page.keyboard.press("Tab");
      expect(await active(page)).toBe("Hồ sơ của tôi");
      await page.keyboard.press("Escape");
      expect(await page.locator("#tk-menu:popover-open").count()).toBe(0);
      expect(await active(page)).toBe("#tk-nut");
      expect(await expanded(page)).toBe("false");
    });
  });
  it("the bar gets a shadow only while content is scrolled under it", async () => {
    await open("dau-trang.html", [1280, 800], async (page) => {
      const shade = () => page.evaluate(() => Number(getComputedStyle(document.querySelector(".appbar")!, "::after").opacity));
      expect(await shade()).toBe(0);
      await page.mouse.wheel(0, 200);
      await expect.poll(shade, { timeout: 5_000 }).toBe(1);
    });
  });
});

describe("thanh-ben: the drawer", () => {
  const isOpen = (page: Page) => page.evaluate(() => (document.getElementById("drawer") as HTMLDialogElement).open);
  it("closes when a page is picked, and focus goes to the new page's title (row 17)", async () => {
    await open("thanh-ben.html", [390, 844], async (page) => {
      await page.click(".open-side");
      expect(await isOpen(page)).toBe(true);
      await page.click("#drawer a[href='#thiet-bi']");
      expect(await isOpen(page)).toBe(false);
      expect(await active(page)).toBe("#tieu-de");
      expect(await page.textContent("#tieu-de")).toBe("Thiết bị");
      expect(await page.getAttribute("#side-nav a[href='#thiet-bi']", "aria-current")).toBe("page");
    });
  });
  it("a tap on an empty part of the drawer keeps it open, a tap outside closes it (row 17)", async () => {
    await open("thanh-ben.html", [390, 844], async (page) => {
      await page.click(".open-side");
      await page.waitForTimeout(300);
      await page.mouse.click(100, 800);
      await page.mouse.click(4, 400);
      expect(await isOpen(page)).toBe(true);
      await page.mouse.click(380, 400);
      expect(await isOpen(page)).toBe(false);
    });
  });
  it("closes when the screen becomes wide enough for the fixed sidebar (row 17); the logo stays small (logo-thanh-ben)", async () => {
    await open("thanh-ben.html", [820, 1180], async (page) => {
      await page.click(".open-side");
      expect((await page.locator("#drawer .brand svg").boundingBox())!.width).toBeLessThanOrEqual(32);
      await page.setViewportSize({ width: 1180, height: 820 });
      await expect.poll(() => isOpen(page)).toBe(false);
    });
  });
});

describe("thanh-ben: the chart", () => {
  const older = (page: Page): Promise<number> => page.evaluate(() => { const b = document.getElementById("bieu-do")!; return Math.round(b.scrollWidth - b.clientWidth - b.scrollLeft); });
  const frames = (page: Page): Promise<unknown> => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  it("stays at the newest hour when the window changes size, unless the reader went back to an older one (27/12/2026)", async () => {
    await open("thanh-ben.html", [1280, 800], async (page) => {
      await frames(page);   // lần bám đầu tiên nằm trong khung hình đầu, máy chậm thì chưa kịp vẽ
      await expect.poll(() => older(page)).toBe(0);
      await page.setViewportSize({ width: 390, height: 844 });
      await frames(page);
      await expect.poll(() => older(page)).toBe(0);
      await page.evaluate(() => document.getElementById("bieu-do")!.scrollTo({ left: 100, behavior: "instant" }));
      await frames(page);
      await page.setViewportSize({ width: 844, height: 390 });
      await frames(page);
      expect(await page.evaluate(() => Math.round(document.getElementById("bieu-do")!.scrollLeft))).toBe(100);
    });
  });
  // Dựng đúng thứ tự của một cú kéo cửa sổ trong một lượt lệnh: sự kiện cuộn còn treo thì khổ đã đổi. Không nhờ máy nhanh hay chậm.
  it("stays there while the window is still being dragged, narrower or wider (27/12/2026)", async () => {
    await open("thanh-ben.html", [1280, 800], async (page) => {
      const drag = (width: number, pad: number): Promise<void> => page.evaluate(([width, pad]) => {
        const b = document.getElementById("bieu-do")!;
        for (const left of [0, b.scrollWidth]) b.scrollTo({ left, behavior: "instant" });
        b.style.maxWidth = `${width}px`;
        b.style.paddingInlineStart = `${parseFloat(getComputedStyle(b).paddingInlineStart) + pad}px`;
      }, [width, pad] as const);
      await frames(page);
      // Bước hai như lúc kéo rộng qua mốc 60rem: lề trong đổi cùng bề rộng, nên bề dài cuộn cũng đổi.
      for (const [width, pad] of [[600, 0], [640, 100]] as const) {
        await drag(width, pad);
        await frames(page);
        expect(await page.evaluate(() => document.getElementById("bieu-do")!.clientWidth)).toBe(width);
        await expect.poll(() => older(page)).toBe(0);
      }
    });
  });
});

describe("hop-thoai: the answer", () => {
  const rows = (page: Page) => page.$$eval("#ds li strong", (l) => l.map((e) => e.textContent));
  it("deletes only on the delete button: Escape after an earlier deletion keeps the row (returnValue)", async () => {
    await open("hop-thoai.html", [1280, 800], async (page) => {
      await page.click("#mo-xoa");
      expect(await active(page)).toBe("Giữ lại");
      await page.click("#xac-nhan-xoa [value=xoa]");
      await expect.poll(() => rows(page)).toEqual(["Camera sân sau"]);
      expect(await active(page)).toBe("Xoá thiết bị Camera sân sau");
      await page.keyboard.press("Enter");
      expect(await page.textContent("#xoa-h")).toBe("Xoá “Camera sân sau”?");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(100);
      expect(await rows(page)).toEqual(["Camera sân sau"]);
      // Trình duyệt giữ returnValue cũ (Chromium 111): khối tự xoá sau mỗi lần đóng nên không phụ thuộc trình duyệt.
      expect(await page.evaluate(() => (document.getElementById("xac-nhan-xoa") as HTMLDialogElement).returnValue)).toBe("");
    });
  });
});

describe("thong-bao", () => {
  const titles = (page: Page) => page.$$eval(".toast strong", (l) => l.map((e) => e.textContent));
  it("closing or undoing by keyboard gives focus back to the button that had it (row 15)", async () => {
    await open("thong-bao.html", [1280, 800], async (page) => {
      for (const nut of [".x", ".btn-sm"]) {
        await page.focus("[data-kind=undo]");
        await page.keyboard.press("Enter");
        await page.focus(`.toast ${nut}`);
        await page.keyboard.press("Enter");
        expect([nut, await active(page)]).toEqual([nut, "Xoá Camera cổng"]);
      }
    });
  });
  it("Undo puts the device back and says so (row 16)", async () => {
    await open("thong-bao.html", [1280, 800], async (page) => {
      const list = () => page.$$eval("#ds strong", (l) => l.map((e) => e.textContent));
      const all = await list();
      await page.click("[data-kind=undo]");
      expect(await list()).toEqual(all.filter((x) => x !== "Camera cổng"));
      await page.click(".toast .btn-sm");
      expect(await list()).toEqual(all);
      expect(await titles(page)).toEqual(["Đã khôi phục Camera cổng"]);
    });
  });
  it("the same message replaces the old one instead of piling up (row 23)", async () => {
    await open("thong-bao.html", [390, 844], async (page) => {
      for (let i = 0; i < 7; i++) await page.click("[data-kind=bad]");
      await page.click("[data-kind=ok]");
      expect(await titles(page)).toEqual(["Không lưu được", "Đã lưu cài đặt"]);
    });
  });
  it("does not run out behind an open modal dialog", async () => {
    await open("thong-bao.html", [1280, 800], async (page) => {
      await page.clock.install();
      await page.click("[data-kind=undo]");
      await page.mouse.move(5, 5);
      await page.evaluate(() => {
        const d = document.body.appendChild(document.createElement("dialog"));
        d.id = "hop";
        d.showModal();
      });
      await page.clock.runFor(20_000);
      expect(await titles(page)).toEqual(["Đã xoá Camera cổng"]);
      // Chromium phát `close` theo khung hình, còn đồng hồ giả chạy hết 7 giây trong vài mili giây thật: đợi sự kiện tới đã.
      await page.evaluate(() => new Promise((k) => {
        const hop = document.getElementById("hop") as HTMLDialogElement;
        hop.addEventListener("close", k, { once: true });
        hop.close();
      }));
      await page.clock.runFor(1_000);
      expect(await titles(page)).toEqual(["Đã xoá Camera cổng"]);
      await page.clock.runFor(6_000);
      expect(await titles(page)).toEqual([]);
    });
  });
});

describe("chi-so: trimmed boxes", () => {
  it("numbers are cut to the height of the digits, a value in words is not", async () => {
    await open("chi-so.html", [1280, 800], async (page) => {
      const r = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".kpi .so, .kpi .chu")].map((e) => {
        const s = getComputedStyle(e);
        return { chu: e.classList.contains("chu"), le: e.getBoundingClientRect().height / parseFloat(s.fontSize), co: /\p{L}/u.test(e.firstChild!.textContent ?? "") };
      }));
      expect(r.map((x) => [x.chu, x.co])).toEqual([[false, false], [false, false], [false, false], [true, true]]);
      for (const x of r) expect(x.le).toBeGreaterThan(x.chu ? 1.2 : 0.6);
      for (const x of r.filter((y) => !y.chu)) expect(x.le).toBeLessThan(0.9);
    });
  });
});

describe("bai-viet", () => {
  const current = (page: Page) => page.$$eval(".toc a[aria-current]", (l) => l.map((a) => (a as HTMLAnchorElement).hash));
  it("the contents list marks the section being read, the last one at the end of the page", async () => {
    await open("bai-viet.html", [1280, 800], async (page) => {
      expect(await current(page)).toEqual([]);
      for (const id of ["vi-sao", "do"]) {
        await page.evaluate((i) => document.getElementById(i)!.scrollIntoView(), id);
        await expect.poll(() => current(page), { timeout: 5_000 }).toEqual([`#${id}`]);
      }
      // Bấm mục gần cuối: trang hết chỗ cuộn mà mục vừa bấm vẫn là mục được đánh dấu, tới khi người đọc tự cuộn.
      await page.click(".toc a[href='#sua']");
      await expect.poll(() => current(page), { timeout: 5_000 }).toEqual(["#sua"]);
      await page.waitForTimeout(300);
      expect(await current(page)).toEqual(["#sua"]);
      await page.mouse.move(400, 400);
      await page.mouse.wheel(0, 3_000);
      await expect.poll(() => current(page), { timeout: 5_000 }).toEqual(["#goi"]);
    });
  });
  it("on a phone the table scrolls with the arrow keys and the focus ring is on the outer box", async () => {
    await open("bai-viet.html", [320, 640], async (page) => {
      await page.focus(".cuon-ngang");
      await page.keyboard.press("ArrowRight");
      await expect.poll(() => page.evaluate(() => document.querySelector(".cuon-ngang")!.scrollLeft), { timeout: 5_000 }).toBeGreaterThan(0);
      expect(await page.evaluate(() => getComputedStyle(document.querySelector(".tbl")!).outlineStyle)).toBe("solid");
    });
  });
});

// test/khoi.test.ts chỉ chạy ba hướng đầu và chưa có thuc-don; ở đây chín khối khung, cả sáu hướng.
describe("the frame blocks fit 240x320 without horizontal scroll", () => {
  it("in all six directions", async () => {
    const page = await browser.newPage({ viewport: { width: 240, height: 320 } });
    const wide: string[] = [];
    try {
      for (const k of ["dau-trang", "thanh-ben", "hop-thoai", "thong-bao", "hero", "chi-so", "trang-thai", "bai-viet", "thuc-don"]) {
        await page.goto(`${server.origin}/blocks/html/${k}.html`);
        for (const dk of ["dem", "giay", "dam", "kinh", "net", "vui"]) {
          const o = await page.evaluate(async (d) => {
            document.documentElement.dataset["dk"] = d;
            void document.body.offsetWidth;
            await document.fonts.ready;
            return { s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth };
          }, dk);
          if (o.s > o.c + 1) wide.push(`${k} ${dk}: ${o.s}px`);
        }
      }
    } finally {
      await page.close();
    }
    expect(wide).toEqual([]);
  }, 180_000);
});
