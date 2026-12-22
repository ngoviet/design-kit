// Khối biểu đồ: màu loạt trong mọi hướng, đọc từng điểm bằng phím và chuột, chỗ thiếu số, bảng số, chữ không bị co.
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";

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

const mo = async (q: string, fn: (page: Page) => Promise<void>, o: Parameters<Browser["newPage"]>[0] = {}): Promise<void> => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, ...o });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    await page.clock.setFixedTime(new Date("2026-12-22T03:00:00Z"));   // 10:00 Thứ Ba ở Việt Nam
    await page.goto(`${server.origin}/blocks/html/bieu-do.html${q}`);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await page.close();
  }
};
const TANG = "#bd-tang .bd-doc";
const loi = (page: Page, s = TANG) => page.getAttribute(s, "aria-valuetext");

// Màu đọc lại từ canvas (đúng điểm ảnh trình duyệt vẽ), đổi sang OKLab × 100. Mù màu: Machado 2009, mức nặng nhất.
type V3 = [number, number, number];
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const nhan = (m: V3[], v: V3): V3 => m.map((r) => Math.min(1, Math.max(0, r[0] * v[0] + r[1] * v[1] + r[2] * v[2]))) as V3;
const lab = (v: V3): V3 => {
  const [l, m, s] = [
    Math.cbrt(0.4122214708 * v[0] + 0.5363325363 * v[1] + 0.0514459929 * v[2]),
    Math.cbrt(0.2119034982 * v[0] + 0.6806995451 * v[1] + 0.1073969566 * v[2]),
    Math.cbrt(0.0883024619 * v[0] + 0.2817188376 * v[1] + 0.6299787005 * v[2]),
  ];
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const xa = (a: V3, b: V3) => { const [p, q] = [lab(a), lab(b)]; return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const DO: V3[] = [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]];
const LUC: V3[] = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]];
const sang = (v: V3) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
const tuongPhan = (a: V3, b: V3) => { const [x, y] = [sang(a), sang(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };

describe("bieu-do: series colors, in every direction and scheme", () => {
  it("stay apart (also for red-green color blindness) and at 3:1 on the card", async () => {
    const te: string[] = [];
    for (const dk of HUONG) for (const theme of ["light", "dark"]) await mo(`?dk=${dk}&theme=${theme}`, async (page) => {
      const mau = await page.evaluate(() => {
        const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        const the = document.querySelector<HTMLElement>("#bd-tang")!, thu = the.appendChild(document.createElement("i"));
        return ["--s-1", "--s-2", "--s-3", "--s-4", "--s-5", "--surface"].map((v) => {
          thu.style.color = `var(${v})`;
          cv.fillStyle = getComputedStyle(thu).color;
          cv.fillRect(0, 0, 1, 1);
          return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3);
        });
      });
      const m = mau.map((c) => c.map(lin) as V3), nen = m.pop()!;
      m.forEach((c, i) => { if (tuongPhan(c, nen) < 3) te.push(`${dk} ${theme}: s${i + 1} ${tuongPhan(c, nen).toFixed(2)}:1`); });
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
        const d = xa(m[i]!, m[j]!), mu = Math.min(xa(nhan(DO, m[i]!), nhan(DO, m[j]!)), xa(nhan(LUC, m[i]!), nhan(LUC, m[j]!)));
        // Ba loạt đầu dùng chung một hình thường xuyên nên ngưỡng cao hơn; loạt 4, 5 dựa thêm vào kiểu nét và nhãn.
        if (d < (j < 3 ? 11 : 8) || mu < (j < 3 ? 4.5 : 3.5)) te.push(`${dk} ${theme}: s${i + 1} và s${j + 1} cách ${d.toFixed(1)}, mù màu ${mu.toFixed(1)}`);
      }
    });
    expect(te).toEqual([]);
  }, 240_000);
});

describe("bieu-do: reading one point at a time", () => {
  it("arrow keys speak the date and every series, stop at both ends, and Escape hides the card", async () => {
    await mo("", async (page) => {
      await page.focus(TANG);
      expect(await loi(page)).toBe("Thứ Ba, 22/12: Tầng 1 182 Mb/s, Tầng 2 112 Mb/s, Tầng 3 94 Mb/s");
      await page.keyboard.press("ArrowLeft");
      expect(await loi(page)).toBe("Thứ Hai, 21/12: Tầng 1 189 Mb/s, Tầng 2 104 Mb/s, Tầng 3 89 Mb/s");
      expect(await page.textContent("#bd-tang .bd-the strong")).toBe("Thứ Hai, 21/12");
      await page.keyboard.press("Home");
      expect(await loi(page)).toContain("Thứ Tư, 09/12");
      expect(await page.getAttribute(TANG, "aria-valuenow")).toBe("1");
      await page.keyboard.press("PageDown");
      expect(await loi(page)).toContain("Thứ Tư, 16/12");
      await page.keyboard.press("Escape");
      expect(await page.isVisible("#bd-tang .bd-the")).toBe(false);
    });
  });
  it("gives the arrow key back at the last point, and never takes up and down (a TV remote has to get out)", async () => {
    await mo("", async (page) => {
      await page.focus(TANG);
      await page.evaluate(() => { const w = window as unknown as { giu: string[] }; w.giu = []; addEventListener("keydown", (e) => { if (e.defaultPrevented) w.giu.push(e.key); }); });
      for (const k of ["ArrowRight", "ArrowUp", "ArrowDown", "ArrowLeft"]) await page.keyboard.press(k);
      expect(await page.evaluate(() => (window as unknown as { giu: string[] }).giu)).toEqual(["ArrowLeft"]);
    });
  });
  it("the pointer picks the nearest day, and the bar under it", async () => {
    await mo("", async (page) => {
      await page.locator("#bd-dien .bd-doc").scrollIntoViewIfNeeded();
      const h = (await page.locator("#bd-dien .bd-doc").boundingBox())!;
      await page.mouse.move(h.x + (h.width / 14) * 9.5, h.y + h.height / 2);
      expect(await page.textContent("#bd-dien .bd-the strong")).toBe("Thứ Sáu, 18/12");
      expect(await page.textContent("#bd-dien .bd-the b")).toBe("26,4 kWh");
      expect(await page.getAttribute("#bd-dien .cot.dang", "data-i")).toBe("9");
      await page.mouse.move(5, 5);
      expect(await page.isVisible("#bd-dien .bd-the")).toBe(false);
    });
  });
});

describe("bieu-do: missing days, table, range", () => {
  it("a day without data breaks the line and says so, never 0", async () => {
    await mo("", async (page) => {
      expect((await page.getAttribute("#bd-tre .bd-ve .duong", "d"))!.match(/M/g)).toHaveLength(2);
      await page.focus("#bd-tre .bd-doc");
      for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowLeft");
      expect(await loi(page, "#bd-tre .bd-doc")).toBe("Thứ Ba, 15/12: không có số đo");
      expect(await page.textContent("#bd-tre .bd-the")).toContain("Mất điện");
      await page.click("#bd-tre .bd-doi");
      expect(await page.locator("#bd-tre td.thieu").allTextContents()).toEqual(["không có số đo", "không có số đo"]);
    });
  });
  it("the table holds the same numbers, newest first, and follows the range", async () => {
    await mo("", async (page) => {
      await page.click("#bd-tang .bd-doi");
      expect(await page.isVisible("#bd-tang .bd-ve")).toBe(false);
      expect(await page.locator("#bd-tang tbody tr").count()).toBe(14);
      expect(await page.locator("#bd-tang tbody tr").first().locator("th, td").allTextContents()).toEqual(["Thứ Ba, 22/12", "182", "112", "94"]);
      await page.check("[name=khoang][value='30']", { force: true });
      expect(await page.locator("#bd-tang tbody tr").count()).toBe(30);
      await page.click("#bd-tang .bd-doi");
      expect(await page.isVisible("#bd-tang .bd-ve")).toBe(true);
    });
  });
  it("old numbers: the chart stays while new ones load, then the notice changes and focus is not lost", async () => {
    await mo("", async (page) => {
      expect(await page.textContent("#bd-tu .bd-cu")).toContain("06:48, 3 giờ trước");
      await page.focus("[data-lay-lai]");
      await page.keyboard.press("Enter");
      expect(await page.locator("#bd-tu .duong").count()).toBeGreaterThan(0);
      await page.waitForSelector("#bd-tu .badge-ok");
      expect(await page.evaluate(() => document.activeElement?.className)).toContain("bd-doi");
    });
  });
});

describe("bieu-do: text and lines at every size", () => {
  it.each([[320, 700], [1280, 900], [3840, 2160]])("%ix%i: SVG text is drawn at its real size, inside the chart, end labels apart", async (width, height) => {
    for (const dk of HUONG) await mo(`?dk=${dk}`, async (page) => {
      const o = await page.evaluate(() => {
        const te: string[] = [];
        for (const svg of document.querySelectorAll(".bd-ve > svg")) {
          const b = svg.closest(".bd")!.getBoundingClientRect(), hop: DOMRect[] = [];
          for (const t of svg.querySelectorAll("text")) {
            const r = t.getBoundingClientRect(), m = t.getScreenCTM()!;
            if (parseFloat(getComputedStyle(t).fontSize) < 12 || Math.abs(m.a - 1) > 0.001) te.push(`nhỏ: ${t.textContent}`);
            if (r.left < b.left || r.right > b.right) te.push(`ra ngoài: ${t.textContent}`);
            if (hop.some((h) => r.left < h.right - 1 && h.left < r.right - 1 && r.top < h.bottom - 2 && h.top < r.bottom - 2)) te.push(`chồng: ${t.textContent}`);
            hop.push(r);
          }
        }
        return te;
      });
      expect({ dk, o }).toEqual({ dk, o: [] });
    }, { viewport: { width, height } });
  }, 120_000);
  it("forced colors: every line is visible and told apart by its dash", async () => {
    await mo("", async (page) => {
      const o = await page.evaluate(() => {
        const nen = getComputedStyle(document.querySelector("#bd-tang")!).backgroundColor;
        return [...document.querySelectorAll("#bd-tang .bd-ve .duong")].map((d) => ({ thay: getComputedStyle(d).stroke !== nen, net: getComputedStyle(d).strokeDasharray }));
      });
      expect(o.every((d) => d.thay)).toBe(true);
      expect(new Set(o.map((d) => d.net)).size).toBe(3);
    }, { forcedColors: "active" });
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
