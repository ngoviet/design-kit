// Hành vi của khối bang-du-lieu: những thao tác cổng không bấm tới. Bố cục, màu, chữ do cổng đo.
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

const open = async (fn: (page: Page) => Promise<void>, viewport = { width: 1280, height: 800 }): Promise<void> => {
  const page = await browser.newPage({ viewport });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    await page.goto(`${server.origin}/blocks/html/bang-du-lieu.html`);
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await page.close();
  }
};
const shown = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLTableRowElement>("tbody tr")].filter((r) => !r.hidden).map((r) => r.querySelector(".name")!.textContent));

describe("bang-du-lieu: search", () => {
  it.each([
    ["camera cong", ["Camera cổng"]],
    ["dinh tuyen", ["Bộ định tuyến chính"]],
    ["PHÒNG NGỦ", ["Điểm phát Wi‑Fi tầng 3"]],
    ["1.40", ["Camera cổng"]],
    ["zzz", []],
  ])("%s", async (q, want) => {
    await open(async (page) => {
      await page.fill("#tim", q);
      expect(await shown(page)).toEqual(want);
      expect(await page.isVisible("#dt-rong")).toBe(want.length === 0);
    });
  });
  it("wifi, wi-fi and what the page itself writes find the same rows; a unit is not a name", async () => {
    await open(async (page) => {
      const found: number[] = [];
      for (const q of ["wifi", "wi-fi", "Wi‑Fi", "mb/s", ""]) {
        await page.fill("#tim", q);
        found.push((await shown(page)).length);
      }
      expect(found).toEqual([5, 5, 5, 0, 10]);
      expect(await page.textContent("#dem")).toBe("10");
    });
  });
});

describe("bang-du-lieu: coming back", () => {
  it("the rows and the count follow the fields the browser fills in again", async () => {
    await open(async (page) => {
      await page.selectOption("#loc", "Chập chờn");
      await page.click(".sort[data-k='3']");
      await page.goto(`${server.origin}/blocks/html/chi-so.html`);
      await page.goBack();
      const loc = await page.inputValue("#loc");
      expect(await shown(page)).toHaveLength(loc ? 1 : 10);
      expect(await page.textContent("#dem")).toBe(loc ? "1" : "10");
    });
  });
});

describe("bang-du-lieu: shape", () => {
  it("the header row stays at the top while its rows scroll by, with its own line under it", async () => {
    await open(async (page) => {
      const top = () => page.evaluate(() => Math.round(document.querySelector("thead th")!.getBoundingClientRect().top));
      expect(await top()).toBeGreaterThan(100);
      await page.evaluate(() => document.querySelectorAll("tbody tr")[5]!.scrollIntoView({ block: "start" }));
      expect(await top()).toBe(0);
      expect(await page.evaluate(() => {
        const th = document.querySelector("thead th")!, s = getComputedStyle(th), r = th.getBoundingClientRect();
        return { line: parseFloat(s.borderBottomWidth) > 0, solid: !s.backgroundColor.includes("/"), hit: !!document.elementFromPoint(r.left + 20, 10)?.closest("thead") };
      })).toEqual({ line: true, solid: true, hit: true });
    }, { width: 1280, height: 420 });
  });
  it("compact rows are at least a third lower and keep every word", async () => {
    await open(async (page) => {
      const row = () => page.evaluate(() => { const r = document.querySelector<HTMLElement>("tbody tr")!; return { h: r.offsetHeight, t: r.textContent!.replace(/\s+/g, " ") }; });
      const a = await row();
      await page.check("#gon");
      const b = await row();
      expect(b.h).toBeLessThan(a.h * 0.67);
      expect(b.t).toBe(a.t);
    });
  });
  it("in a narrow frame every label sits above its field, and sorting goes through the select", async () => {
    await open(async (page) => {
      expect(await page.evaluate(() => ["tim", "loc", "xep"].map((id) => {
        const f = document.getElementById(id)!.getBoundingClientRect(), l = document.querySelector(`label[for=${id}]`)!.getBoundingClientRect();
        return l.bottom <= f.top && Math.abs(l.left - f.left) < 2;
      }))).toEqual([true, true, true]);
      await page.selectOption("#xep", "3:descending");
      expect((await shown(page))[0]).toBe("Bộ định tuyến chính");
      expect(await page.isVisible(".dt-gon")).toBe(false);
    }, { width: 640, height: 900 });
  });
});
