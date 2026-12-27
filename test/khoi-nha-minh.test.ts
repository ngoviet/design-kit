// Khối nhà mình: chữ trên kính với nền trắng và đen, khoá cửa hai lần bấm, thiết bị chờ và lỗi, tắt hết rồi bật lại.
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";
import { probeSticky, stickyFinding } from "../src/sizes.js";

const HUONG = ["dem", "giay", "dam", "kinh", "net", "vui"];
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

const mo = async (q: string, fn: (page: Page) => Promise<void>, o: Parameters<Browser["newPage"]>[0] = {}, clock = false): Promise<void> => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, ...o });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    if (clock) await page.clock.install();
    await page.goto(`${server.origin}/blocks/html/nha-minh.html${q}`);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    if (clock) await page.clock.pauseAt(new Date(Date.now() + 3_600_000));
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await page.close();
  }
};

/** Tương phản thấp nhất giữa chữ và nền thật (điểm ảnh) trong một mặt kính: chụp lúc chữ trong suốt, so từng điểm trong hộp chữ. */
const thapNhat = async (page: Page, sel: string): Promise<{ chu: string; ti: number }> => {
  const chu = await page.evaluate((s) => {
    const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!, goc = document.querySelector(s)!.getBoundingClientRect();
    return [...document.querySelectorAll(`${s} :is(h1, h2, p, a, a span, [role=switch])`)].filter((e) => e.textContent!.trim() && (e as HTMLElement).offsetWidth).map((e) => {
      cv.fillStyle = getComputedStyle(e).color; cv.fillRect(0, 0, 1, 1);
      const d = document.createRange(); d.selectNodeContents(e); const r = d.getBoundingClientRect();
      return { t: e.textContent!.trim().slice(0, 30), c: [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3), x: r.x - goc.x, y: r.y - goc.y, w: r.width, h: r.height };
    });
  }, sel);
  const css = await page.addStyleTag({ content: "*, *::before { color: transparent !important; transition: none !important; } .gat { visibility: hidden !important; }" });   // đừng giấu nút mở bảng: neo ẩn thì bảng ẩn theo
  const anh = (await page.locator(sel).screenshot()).toString("base64");
  await css.evaluate((e) => (e as Element).remove());
  return page.evaluate(async ({ anh, chu }) => {
    const img = new Image(); img.src = `data:image/png;base64,${anh}`; await img.decode();
    const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
    const c = cv.getContext("2d")!; c.drawImage(img, 0, 0);
    const s = (v: number[]) => { const [r, g, b] = v.map((x) => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    let te = { chu: "", ti: 99 };
    for (const k of chu) {
      const d = c.getImageData(Math.max(0, k.x), Math.max(0, k.y), Math.max(1, k.w), Math.max(1, k.h)).data, m = s(k.c);
      for (let i = 0; i < d.length; i += 4) { const n = s([d[i]!, d[i + 1]!, d[i + 2]!]), ti = (Math.max(m, n) + 0.05) / (Math.min(m, n) + 0.05); if (ti < te.ti) te = { chu: k.t, ti }; }
    }
    return te;
  }, { anh, chu });
};

describe("nha-minh: glass", () => {
  it.each(["light", "dark"])("%s: text on all three glass surfaces holds 4.5:1 over pure white and pure black", async (theme) => {
    const te: unknown[] = [];
    let kinh = 0;
    await mo(`?dk=kinh&theme=${theme}`, async (page) => {
      await page.addStyleTag({ content: ".canh-nen, .nha-luoi { visibility: hidden !important; } body { background: var(--thu) !important; }" });
      await page.click("[popovertarget=bang-nhanh]");
      for (const nen of ["#fff", "#000"]) {
        await page.evaluate((n) => document.documentElement.style.setProperty("--thu", n), nen);
        for (const sel of [".nha-dau", "#bang-nhanh", ".phat"]) {
          kinh += Number(await page.locator(sel).evaluate((e) => getComputedStyle(e).backdropFilter !== "none"));
          const r = await thapNhat(page, sel);
          if (r.ti < 4.5 || r.ti > 25) te.push({ nen, sel, ...r });
        }
      }
    });
    expect(te).toEqual([]);
    expect(kinh).toBe(6);   // đo đúng lúc mặt đang là kính, không phải lúc đã lùi về mặt đặc
  });
  it("at most three glass surfaces at once, none inside another; none in the other directions", async () => {
    for (const dk of HUONG) await mo(`?dk=${dk}`, async (page) => {
      await page.click("[popovertarget=bang-nhanh]");
      const o = await page.evaluate(() => {
        const k = [...document.querySelectorAll("body *")].filter((e) => getComputedStyle(e).backdropFilter !== "none" && (e as HTMLElement).offsetWidth);
        return { so: k.length, long: k.some((a) => k.some((b) => a !== b && a.contains(b))) };
      });
      expect({ dk, ...o }).toEqual({ dk, so: dk === "kinh" ? 3 : 0, long: false });
      expect(await page.isVisible("#trong-suot")).toBe(dk === "kinh");
    });
  }, 240_000);
  it("the reduce-transparency switch makes every surface solid", async () => {
    await mo("?dk=kinh", async (page) => {
      await page.click("[popovertarget=bang-nhanh]");
      await page.click("#trong-suot");
      expect(await page.locator(".nha-dau").evaluate((e) => getComputedStyle(e).backdropFilter)).toBe("none");
      expect(await page.getAttribute("#trong-suot", "aria-checked")).toBe("true");
    });
  });
  it("the picture follows the chosen scheme, not only the machine", async () => {
    const troi = async (may: "light" | "dark", theme = "") => { let v = ""; await mo(`?dk=kinh${theme && `&theme=${theme}`}`, async (p) => { v = await p.locator(".canh-nen").evaluate((e) => getComputedStyle(e).getPropertyValue("--c-troi").trim()); }, { colorScheme: may }); return v; };
    const ngay = await troi("light"), dem = await troi("dark");
    expect(ngay).not.toBe(dem);
    expect([await troi("dark", "light"), await troi("light", "dark")]).toEqual([ngay, dem]);
  });
});

describe("nha-minh: unlocking takes two deliberate presses", () => {
  const tt = (page: Page) => page.getAttribute(".khoa", "data-khoa-tt");
  it("a double click only asks; the request cancels itself after 6 seconds", async () => {
    await mo("", async (page) => {
      const luc = await page.textContent("[data-khoa-chu]");
      await page.click("[data-khoa]");
      await page.clock.runFor(200);
      await page.click("[data-khoa]");
      expect(await tt(page)).toBe("cho-bam");
      await page.clock.runFor(5_700);
      expect(await tt(page)).toBe("cho-bam");
      await page.clock.runFor(200);
      expect(await tt(page)).toBe("khoa");
      expect(await page.textContent("[data-khoa-chu]")).toBe(luc);   // chưa mở thì giờ khoá không đổi
    }, {}, true);
  });
  it("a second press later opens it, waits for the lock to answer, then locks again by itself after 30 seconds", async () => {
    await mo("", async (page) => {
      await page.click("[data-khoa]");
      await page.clock.runFor(1_000);
      await page.click("[data-khoa]");
      expect(await tt(page)).toBe("dang-mo");
      expect(await page.textContent("#tom-tat")).toContain("cửa đã khoá");
      await page.clock.runFor(1_000);
      expect(await tt(page)).toBe("mo");
      expect(await page.textContent("#tom-tat")).toContain("cửa đang mở khoá");
      await page.clock.runFor(31_000);
      expect(await tt(page)).toBe("khoa");
    }, {}, true);
  });
  it("holding Enter does not open it, and cancelling gives focus back to the button", async () => {
    await mo("", async (page) => {
      await page.focus("[data-khoa]");
      await page.keyboard.down("Enter");
      for (let i = 0; i < 5; i++) { await page.clock.runFor(300); await page.keyboard.down("Enter"); }
      await page.keyboard.up("Enter");
      expect(await tt(page)).toBe("cho-bam");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      expect(await tt(page)).toBe("khoa");
      expect(await page.evaluate(() => document.activeElement?.hasAttribute("data-khoa"))).toBe(true);
    }, {}, true);
  });
});

describe("nha-minh: a lock that does not answer", () => {
  it("says the door's state is unknown and offers to lock, not to open", async () => {
    await mo("", async (page) => {
      await page.evaluate("guiLenh = () => Promise.reject(new Error('quá hạn'))");
      await page.click("[data-khoa]");
      await page.clock.runFor(1_000);
      await page.click("[data-khoa]");
      await page.waitForSelector(".khoa[data-khoa-tt=loi]");
      expect(await page.textContent("#tom-tat")).toContain("chưa rõ cửa đã khoá chưa");
      expect(await page.locator("[data-khoa]").evaluate((e) => [e.textContent, e.getAttribute("aria-disabled")])).toEqual(["Khoá cửa lại", "false"]);
      await page.evaluate("guiLenh = () => Promise.resolve()");
      await page.click("[data-khoa]");
      await page.waitForSelector(".khoa[data-khoa-tt=khoa]");
    }, {}, true);
  });
});

describe("nha-minh: devices say only what they confirmed", () => {
  const nut = (page: Page, id: string) => page.locator(`#${id} .tb-nut`).evaluate((e) => ({ bat: e.getAttribute("aria-checked"), cho: e.getAttribute("aria-busy"), chu: e.querySelector(".tb-tt")!.textContent }));
  it("while waiting, the switch keeps its old value", async () => {
    await mo("", async (page) => {
      await page.click("#den-cay .tb-nut");
      expect(await nut(page, "den-cay")).toEqual({ bat: "false", cho: "true", chu: "Đang bật, chờ thiết bị trả lời" });
      await page.clock.runFor(1_000);
      expect(await nut(page, "den-cay")).toEqual({ bat: "true", cho: "false", chu: "Bật, sáng 40%" });
      expect(await page.textContent("#tat-het")).toBe("Tắt cả 4 đèn");
    }, {}, true);
  });
  it("no answer: the old value stays, a retry button appears, and retrying keeps focus on that device", async () => {
    await mo("", async (page) => {
      await page.evaluate("guiLenh = () => Promise.reject(new Error('quá hạn'))");
      await page.click("#den-tran .tb-nut");
      await page.waitForSelector("#den-tran[data-tt=loi]");
      expect(await nut(page, "den-tran")).toMatchObject({ bat: "true", chu: "Không tắt được, thiết bị không trả lời" });
      expect(await page.locator("#can-xem a").allTextContents()).toContain("Đèn trần: không trả lời");
      await page.evaluate("guiLenh = () => Promise.resolve()");
      await page.focus("#den-tran [data-thu-lai]");
      await page.keyboard.press("Enter");
      await page.waitForSelector("#den-tran[data-tt=tat]");
      expect(await page.evaluate(() => document.activeElement?.closest(".tb")?.id)).toBe("den-tran");
      expect(await page.locator("#den-tran [data-thu-lai]").count()).toBe(0);
    });
  });
  it("three quick presses on the temperature send one command", async () => {
    await mo("", async (page) => {
      await page.evaluate("var gui = []; guiLenh = (...a) => { gui.push(a); return Promise.resolve(); }");
      for (let i = 0; i < 3; i++) await page.click("#dh-khach [data-nac='-1']");
      expect(await page.textContent("#dh-khach output")).toMatch(/^23\s°C$/);
      await page.clock.runFor(600);
      expect(await page.evaluate("gui")).toEqual([["dh-khach", "bat", 23]]);
    }, {}, true);
  });
  it("all lights off, then back on at the same brightness; an offline lamp is never sent a command", async () => {
    await mo("", async (page) => {
      await page.click("#den-ban .tb-nut", { force: true });
      expect(await nut(page, "den-ban")).toMatchObject({ bat: "false", chu: "Không trả lời từ tối qua. Xem lại phích cắm" });
      await page.click("#tat-het");
      await page.clock.runFor(1_000);
      expect(await page.textContent("#ca-nha-tt")).toBe("Đã tắt 3 đèn");
      expect(await page.textContent("#tat-het")).toBe("Bật lại như cũ");
      await page.click("#tat-het");
      await page.clock.runFor(1_000);
      expect([(await nut(page, "den-tran")).chu, (await nut(page, "den-bep")).chu, (await nut(page, "den-ngu")).chu, (await nut(page, "den-cay")).chu]).toEqual(["Bật, sáng 60%", "Bật, sáng 80%", "Bật, sáng 20%", "Tắt"]);
    }, {}, true);
  });
});

describe("nha-minh: small screens", () => {
  it("on a screen 495px high the two bars do not stay stuck together: they took 31% of it (27/12/2026)", async () => {
    await mo("", async (page) => {
      expect(stickyFinding(await page.evaluate(probeSticky), 500, 495)).toBeUndefined();
    }, { viewport: { width: 500, height: 495 } });
  });

  it("fits 240x320 without horizontal scroll in all six directions", async () => {
    const rong: string[] = [];
    for (const dk of HUONG) await mo(`?dk=${dk}`, async (page) => {
      const w = await page.evaluate(() => document.documentElement.scrollWidth);
      if (w > 241) rong.push(`${dk}: ${w}px`);
    }, { viewport: { width: 240, height: 320 } });
    expect(rong).toEqual([]);
  }, 120_000);
});
