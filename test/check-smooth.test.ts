// Trang có scroll-behavior: smooth. Máy tắt hiệu ứng của Windows (và phiên điều khiển từ xa) cuộn tức thì nên không thấy lỗi: các ca này mở
// trình duyệt với --enable-smooth-scrolling, đúng như một máy để mặc định.
import type { Server } from "node:http";
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, expect, it } from "vitest";
import { launchBrowser, startServer, urlFor } from "../src/browser.js";
import { type ArrivalFinding, arrivalWatch } from "../src/arrival.js";
import { DENSITY_SIZES, densityPass } from "../src/density.js";
import { hoverOnlyPass } from "../src/hover.js";
import { withPage } from "../src/load.js";
import { safeInsetPass } from "../src/safearea.js";
import { runActions } from "../src/steps.js";
import { onscreenKeyboardPass } from "../src/vkeyboard.js";
import { root } from "./gate.js";

let browser: Browser;
let server: Server;
let origin = "";
const url = (page: string): string => urlFor(origin, root, join(root, "test", "fixtures", `${page}.html`));
const on = <T>(page: string, w: number, h: number, fn: (page: Page, x: Parameters<Parameters<typeof withPage<T>>[4]>[0]) => Promise<T>): Promise<T> =>
  withPage(browser, url(page), { viewport: { width: w, height: h }, colorScheme: "light" }, new Map(), (x) => fn(x.page, x));

beforeAll(async () => {
  browser = (await launchBrowser(process.env, "chromium", ["--enable-smooth-scrolling"])).browser;
  ({ server, origin } = await startServer(root));
});
afterAll(async () => {
  await browser.close();
  server.close();
});

it("this browser really scrolls smoothly, else the cases below prove nothing", async () => {
  const y = await on("ban-phim-ao-muot-dung", 390, 420, (page) => page.evaluate(() => {
    scrollTo({ top: 300, behavior: "smooth" });
    return scrollY;
  }));
  expect(y).toBeLessThan(300);
});

it("image-density loads the lazy images of a page with scroll-behavior: smooth", async () => {
  expect((await densityPass(browser, url("anh-luoi-muot-sai"), DENSITY_SIZES[0]!, new Map())).hits).toHaveLength(4);
}, 60_000);

it("virtual-keyboard measures the field after the scroll, not in the middle of it, and gives the page its scrolling back", async () => {
  for (const p of ["ban-phim-ao-muot-dung", "ban-phim-ao-khung-muot-dung"]) {
    const { findings, sheets } = await on(p, 390, 844, async (page, { net }) => ({
      findings: (await onscreenKeyboardPass(page, net)).findings,
      sheets: await page.evaluate(() => document.adoptedStyleSheets.length),
    }));
    expect(findings, p).toEqual([]);
    expect(sheets, p).toBe(0);
  }
  expect((await on("ban-phim-ao-sai", 390, 844, (page, { net }) => onscreenKeyboardPass(page, net))).findings).toHaveLength(3);
}, 120_000);

it("safe-inset sees the bar that sticks one screen down a smooth page", async () => {
  const safe = await on("tai-tho-muot-sai", 390, 844, (page, { ctx }) => safeInsetPass(ctx, page, 390, 844));
  expect(safe.map((f) => f.detail).join("\n")).toMatch(/from the top edge, under the status bar/);
}, 60_000);

it("hover-only tries a card that is far below the first screen of a smooth page", async () => {
  expect((await hoverOnlyPass(browser, url("hover-muot-sai"), new Map())).findings).toHaveLength(1);
}, 60_000);

it("view-title waits for the heading the page is scrolling to, and does not guess while the page never stops", async () => {
  const press = (id: string): Promise<{ y: number; list: ArrivalFinding[] | string }> => on("man-moi-muot", 390, 844, async (page, { net }) => {
    const actions = [{ click: `#${id}` }];
    const arrival = arrivalWatch(actions);
    expect(await runActions(page, actions, net, [arrival.watch])).toBeUndefined();
    const y = await page.evaluate(() => document.getElementById("t2")!.getBoundingClientRect().bottom);
    return { y, list: await arrival.findings(page).catch((e: Error) => e.message) };
  });
  const ok = await press("dung");
  expect(ok.y, "the heading must still be out of sight when the steps end").toBeLessThan(0);
  expect(ok.list).toEqual([]);
  expect((await press("sai")).list).toHaveLength(1);
  expect((await press("khung")).list, "a log that scrolls by itself is not the page").toHaveLength(1);
  expect((await press("troi")).list).toMatch(/still scrolling/);
  expect((await press("giat")).list, "asked at a fixed pace it looks still").toMatch(/still scrolling/);
}, 60_000);
