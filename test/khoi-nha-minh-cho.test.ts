// Khối nhà mình, màn chờ cho máy treo tường: tự hiện sau vài phút, đồng hồ đổi chỗ, lần chạm đầu chỉ đánh thức.
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";

let browser: Browser;
let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
  server = await startServer(join(__dirname, ".."));
});
afterAll(async () => {
  await browser.close();
  server.server.close();
});

const PHUT = 60_000;
/** 21:40 tối, đồng hồ giả đứng lại nửa phút sau: trang mở mất bao lâu cũng không đổi kết quả. `gui` ghi mọi lệnh gửi tới thiết bị. */
const T0 = new Date("2026-12-27T21:40:10+07:00");
const mo = async (q: string, fn: (page: Page, gui: () => Promise<string[]>) => Promise<void>, o: Parameters<Browser["newPage"]>[0] = {}): Promise<void> => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 600 }, ...o });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    await page.clock.install({ time: T0 });
    await page.goto(`${server.origin}/blocks/html/nha-minh.html${q}`);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.clock.pauseAt(new Date(T0.getTime() + 30_000));
    await page.evaluate("window.daGui = []; guiLenh = (tb, dich) => { daGui.push(tb + ' ' + dich); return new Promise((ok) => setTimeout(ok, 900)); }");
    await fn(page, () => page.evaluate("daGui"));
    expect(errs).toEqual([]);
  } finally {
    await page.close();
  }
};
const toi = (page: Page): Promise<boolean> => page.evaluate(() => (document.querySelector("#man-cho") as HTMLDialogElement).open);
const giua = async (page: Page, sel: string): Promise<[number, number]> => {
  const b = (await page.locator(sel).boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2];
};

describe("nha-minh: when the screen goes dark", () => {
  it("never without ?cho; with it after the minutes written there, counted from the last touch", async () => {
    await mo("", async (page) => {
      await page.clock.runFor(180 * PHUT);
      expect(await toi(page)).toBe(false);
    });
    await mo("?cho=5", async (page) => {
      await page.clock.runFor(4 * PHUT);
      expect(await toi(page)).toBe(false);
      await page.touchscreen.tap(...(await giua(page, "h1")));
      await page.clock.runFor(4.5 * PHUT);
      expect(await toi(page)).toBe(false);
      await page.clock.runFor(PHUT);
      expect(await toi(page)).toBe(true);
    }, { hasTouch: true });
  }, 60_000);
  it.each([["?cho=2", 2], ["?cho", 5], ["?cho=chin", 5]])("%s means %i minutes", async (q, phut) => {
    await mo(q, async (page) => {
      await page.clock.runFor((phut - 1) * PHUT);
      expect(await toi(page)).toBe(false);
      await page.clock.runFor(PHUT);
      expect(await toi(page)).toBe(true);
    });
  });
  it("goes dark again after it was woken", async () => {
    await mo("?cho=5", async (page) => {
      for (let i = 0; i < 2; i++) {
        await page.clock.runFor(5 * PHUT);
        expect(await toi(page)).toBe(true);
        await page.keyboard.press("ArrowDown");
        await page.clock.runFor(500);
        expect(await toi(page)).toBe(false);
      }
    });
  });
  // `close` tới ở khung hình sau. Cả lúc chờ không có khung hình nào (trang khuất, hay đồng hồ giả) thì nó tới khi màn chờ đã hiện lại, và từng bị coi là
  // nút Quay lại của máy (28/12/2026).
  it("stays dark when the close event of the last wake-up comes late", async () => {
    await mo("?cho=5", async (page) => {
      await page.clock.runFor(5 * PHUT);
      await page.evaluate("dongManCho(); moManCho(); new Promise((ok) => manCho.addEventListener('close', () => ok(true), { once: true }))");
      expect(await toi(page)).toBe(true);
    });
  });
});

describe("nha-minh: the first touch only wakes it", () => {
  it("a tap over a button does not press it, the next tap does", async () => {
    await mo("?cho=ngay", async (page, gui) => {
      await page.clock.runFor(2_000);
      const cho = await giua(page, "#tat-het");
      await page.touchscreen.tap(...cho);
      // Màn đen mờ đi ngay, nhưng vẫn nằm trên cùng hứng lần chạm đó.
      expect(await page.evaluate(() => document.querySelector("#man-cho")!.classList.contains("day"))).toBe(true);
      expect(await toi(page)).toBe(true);
      await page.clock.runFor(450);
      expect([await toi(page), await gui()]).toEqual([false, []]);
      await page.touchscreen.tap(...cho);
      expect(await gui()).toHaveLength(3);
    }, { hasTouch: true });
  });
  it("a double tap is one wake, and someone tapping on and on gets through", async () => {
    await mo("?cho=ngay", async (page, gui) => {
      await page.clock.runFor(2_000);
      const cho = await giua(page, "#tat-het");
      await page.touchscreen.tap(...cho);
      await page.clock.runFor(200);
      await page.touchscreen.tap(...cho);
      expect(await gui()).toEqual([]);
      await page.clock.runFor(200);
      expect(await toi(page)).toBe(false);
      await page.touchscreen.tap(...cho);
      expect(await gui()).toHaveLength(3);
    }, { hasTouch: true });
  });
  it("a finger that stays down keeps the dark layer under it until it lifts", async () => {
    await mo("?cho=ngay", async (page, gui) => {
      await page.clock.runFor(2_000);
      await page.mouse.move(...(await giua(page, "#tat-het")));
      await page.mouse.down();
      await page.clock.runFor(1_500);
      expect(await toi(page)).toBe(true);
      await page.mouse.up();
      await page.clock.runFor(450);
      expect([await toi(page), await gui()]).toEqual([false, []]);
    });
  });
  it("moving the mouse wakes it, but not in the moment after it went dark and not for a nudge", async () => {
    await mo("?cho=ngay", async (page) => {
      // Màn đã tối gần nửa phút khi đồng hồ giả đứng lại: đánh thức rồi mở lại bằng nút để về giây đầu.
      await page.keyboard.press("Escape");
      await page.clock.runFor(500);
      expect(await toi(page)).toBe(false);
      await page.click("[popovertarget=bang-nhanh]");
      await page.click("#bat-cho");
      expect(await toi(page)).toBe(true);
      await page.mouse.move(300, 300, { steps: 4 });
      await page.clock.runFor(1_600);
      expect(await toi(page)).toBe(true);
      await page.mouse.move(304, 303);
      await page.clock.runFor(500);
      expect(await toi(page)).toBe(true);
      await page.mouse.move(360, 340, { steps: 3 });
      await page.clock.runFor(450);
      expect(await toi(page)).toBe(false);
    });
  });
  it.each(["Enter", "Space", "ArrowDown", "Escape", "a"])("%s, held down, only wakes it: nothing pressed, nothing scrolled, focus back where it was", async (phim) => {
    await mo("?cho=5", async (page, gui) => {
      await page.focus("#tat-het");
      await page.clock.runFor(5 * PHUT);
      expect(await page.evaluate(() => document.querySelector("#man-cho")!.contains(document.activeElement))).toBe(true);
      for (let i = 0; i < 6; i++) { await page.keyboard.down(phim); await page.clock.runFor(i ? 40 : 600); }
      expect(await toi(page)).toBe(true);
      await page.keyboard.up(phim);
      await page.clock.runFor(450);
      await page.waitForTimeout(150);   // cuộn bằng phím chạy ở khung hình sau
      expect([await toi(page), await gui(), await page.evaluate(() => [document.activeElement!.id, scrollY])]).toEqual([false, [], ["tat-het", 0]]);
    });
  });
  it("Tab stays inside it and shows where it is, browser shortcuts pass, Enter there wakes it", async () => {
    await mo("?cho=ngay", async (page, gui) => {
      const o = () => page.evaluate(() => { const a = document.activeElement!; return [a.className, getComputedStyle(a).outlineStyle, !!a.closest("#man-cho")]; });
      expect(await o()).toEqual(["man-cho-vung", "none", true]);
      for (const k of ["Tab", "Shift", "Control+b"]) await page.keyboard.press(k);
      await page.clock.runFor(2_000);
      expect([await toi(page), ...(await o())]).toEqual([true, "man-cho-mo", "solid", true]);
      // Thêm một Tab: focus ra khỏi hộp (thanh địa chỉ, hay không ở đâu). Bấm phím vẫn phải thức được.
      await page.keyboard.press("Tab");
      expect((await o())[2]).toBe(false);
      await page.keyboard.press("Enter");
      await page.clock.runFor(450);
      expect([await toi(page), await gui()]).toEqual([false, []]);
    });
  });
  it("the page is still where it was scrolled to", async () => {
    await mo("?cho=5", async (page) => {
      await page.evaluate(() => scrollTo(0, 260));
      await page.waitForTimeout(100);
      await page.clock.runFor(5 * PHUT);
      expect(await toi(page)).toBe(true);
      await page.waitForTimeout(100);
      await page.keyboard.press("Enter");
      await page.clock.runFor(450);
      expect([await toi(page), await page.evaluate(() => scrollY)]).toEqual([false, 260]);
    }, { viewport: { width: 390, height: 844 } });
  });
  it("the key that chose 'Bật màn hình chờ' does not wake it at once; focus returns to the button that opened the panel", async () => {
    await mo("", async (page) => {
      await page.focus("[popovertarget=bang-nhanh]");
      await page.keyboard.press("Enter");
      await page.focus("#bat-cho");
      await page.keyboard.down("Enter");
      for (let i = 0; i < 3; i++) await page.keyboard.down("Enter");
      await page.keyboard.up("Enter");
      await page.clock.runFor(3_000);
      expect(await toi(page)).toBe(true);
      await page.keyboard.press("Enter");
      await page.clock.runFor(450);
      expect(await page.evaluate(() => [(document.querySelector("#man-cho") as HTMLDialogElement).open, document.activeElement!.textContent])).toEqual([false, "Các phòng"]);
    });
  });
  it("closed by the device's own Back button, it still comes back after the minutes", async () => {
    await mo("?cho=5", async (page) => {
      const cho = (): Promise<boolean> => page.evaluate(() => document.documentElement.classList.contains("dang-cho"));
      await page.clock.runFor(5 * PHUT);
      expect([await toi(page), await cho()]).toEqual([true, true]);
      await page.evaluate(() => (document.querySelector("#man-cho") as HTMLDialogElement).close());
      await expect.poll(cho).toBe(false);   // hộp thoại báo đóng ở khung hình sau
      await page.clock.runFor(4 * PHUT);
      expect(await toi(page)).toBe(false);
      await page.clock.runFor(PHUT);
      expect(await toi(page)).toBe(true);
    });
  });
});

describe("nha-minh: what the dark screen shows", () => {
  const cum = (page: Page) => page.evaluate(() => {
    const r = document.querySelector(".man-cho-cum")!.getBoundingClientRect();
    return { x: r.x, y: r.y, r: innerWidth - r.right, b: innerHeight - r.bottom, w: innerWidth, h: innerHeight, gio: document.querySelector("#man-cho time")!.textContent! };
  });
  it.each([["wall 1024x600", "?cho=ngay", 1024, 600, 20], ["wall 960x480", "?cho=ngay", 960, 480, 20], ["phone", "?cho=ngay", 320, 568, 20], ["phone on its side", "?cho=ngay", 844, 390, 20], ["TV", "?cho=ngay&xa", 1920, 1080, 54]])(
    "%s: the clock keeps time, jumps every minute, stays inside, and uses the whole screen", async (_, q, width, height, le) => {
      await mo(q, async (page) => {
        const qua: Awaited<ReturnType<typeof cum>>[] = [await cum(page)];
        for (let i = 0; i < 40; i++) { await page.clock.runFor(PHUT); qua.push(await cum(page)); }
        expect([qua[0]!.gio, qua[1]!.gio, qua[20]!.gio, qua[40]!.gio]).toEqual(["21:40", "21:41", "22:00", "22:20"]);
        expect(qua.filter((c) => Math.min(c.x, c.y, c.r, c.b) < le).map((c) => c.gio)).toEqual([]);
        // Nét số dày chừng 15 đến 20 px: nhảy ít hơn thế thì điểm ảnh cũ vẫn sáng.
        expect(Math.min(...qua.slice(1).map((c, i) => Math.hypot(c.x - qua[i]!.x, c.y - qua[i]!.y)))).toBeGreaterThan(40);
        const o = new Set(qua.map((c) => `${Math.min(2, Math.floor((3 * c.x) / (c.x + c.r + 1)))}${Math.min(2, Math.floor((3 * c.y) / (c.y + c.b + 1)))}`));
        expect(o.size).toBe(9);
      }, { viewport: { width, height } });
    }, 60_000);

  const tt = (page: Page) => page.locator(".man-cho-tt").evaluate((e) => [e.textContent!.trim(), e.classList.contains("gap"), getComputedStyle(e.querySelector("svg")!).display !== "none"]);
  const bat = async (page: Page): Promise<void> => { await page.click("[popovertarget=bang-nhanh]"); await page.click("#bat-cho"); };
  it("an unlocked door stands out, and still locks itself while the screen is dark", async () => {
    await mo("", async (page) => {
      await page.click("[data-khoa]");
      await page.clock.runFor(1_000);
      await page.click("[data-khoa]");
      await page.clock.runFor(1_000);
      await bat(page);
      expect(await tt(page)).toEqual(["3 đèn bật, cửa đang mở khoá", true, true]);
      await page.clock.runFor(32_000);
      expect(await tt(page)).toEqual(["3 đèn bật, cửa đã khoá", false, false]);
    });
  });
  it("a lock that stops answering while the screen is dark is said there too", async () => {
    await mo("", async (page) => {
      await page.click("[data-khoa]");
      await page.clock.runFor(1_000);
      await page.click("[data-khoa]");
      await page.clock.runFor(1_000);
      await bat(page);
      await page.evaluate("guiLenh = () => Promise.reject(new Error('quá hạn'))");
      await page.clock.runFor(31_000);
      expect(await tt(page)).toEqual(["3 đèn bật, chưa rõ cửa đã khoá chưa", true, true]);
    });
  });
  it("nothing keeps moving behind it all night, and it goes on after waking", async () => {
    await mo("", async (page) => {
      await page.evaluate("guiLenh = () => new Promise(() => {})");
      await page.click("#den-cay .tb-nut");
      const chay = (): Promise<number> => page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation && a.playState === "running" && !(a.effect as KeyframeEffect).target!.closest("#man-cho")).length);
      expect(await chay()).toBe(1);
      await bat(page);
      expect(await chay()).toBe(0);
      await page.keyboard.press("Enter");
      await page.clock.runFor(450);
      expect(await chay()).toBe(1);
    });
  });
  it.each([["as is", {}, 4.5], ["more contrast asked", { contrast: "more" }, 7], ["forced colors", { forcedColors: "active", colorScheme: "light" }, 4.5]] as const)("black behind text that can be read: %s", async (_, media, can) => {
    await mo("?cho=ngay&theme=light", async (page) => {
      await page.emulateMedia(media);
      const r = await page.evaluate(() => {
        const s = (c: string) => { const [r, g, b] = c.match(/[\d.]+/g)!.slice(0, 3).map((v) => { const x = Number(v) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
        const mau = (sel: string) => (s(getComputedStyle(document.querySelector(sel)!).color) + 0.05) / 0.05;
        const ti = [".man-cho-gio", ".man-cho-ngay", ".man-cho-tt"].map(mau);
        document.querySelector(".man-cho-tt")!.classList.add("gap");
        return { nen: getComputedStyle(document.querySelector("#man-cho")!).backgroundColor, thap: Math.min(...ti), gap: mau(".man-cho-tt") };
      });
      expect(r.nen).toBe("rgb(0, 0, 0)");
      expect(r.thap).toBeGreaterThanOrEqual(can);
      expect(r.gap).toBeGreaterThan(r.thap);
    });
  });
});
