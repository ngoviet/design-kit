// Phép đo `glass` (src/glass.ts) và lời hứa của hướng Kính: chữ trên lớp nổi đủ tương phản dù phía sau trắng tinh hay đen tuyền, ở mọi bộ màu.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";
import { filterGray, glassPass } from "../src/glass.js";

const root = join(__dirname, "..");
let browser: Browser;
let server: Awaited<ReturnType<typeof startServer>>;
let page: Page;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
  server = await startServer(root);
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
});
afterAll(async () => {
  await browser.close();
  server.server.close();
});

describe("glass", () => {
  it("works out a filter chain on a flat backdrop, and gives up on one it does not know", () => {
    expect(filterGray("blur(20px) saturate(1.6)", 1)).toBe(1);
    expect(filterGray("blur(20px) brightness(0.5)", 1)).toBe(0.5);
    expect(filterGray("contrast(0.35) brightness(1.5)", 0)).toBeCloseTo(0.4875, 4);
    expect(filterGray("contrast(35%) brightness(150%)", 1)).toBe(1);
    expect(filterGray("url(#a)", 1)).toBeUndefined();
  });
  it("reports white-at-8% glass and glass inside glass, and stays silent on a clamped bar", async () => {
    await page.goto(`${server.origin}/test/fixtures/kinh-sai.html`);
    const bad = await glassPass(page);
    expect(bad.map((f) => f.detail).join("\n")).toMatch(/drops to 1\.\d+:1 when what lies behind is white/);
    expect(bad.map((f) => f.detail).join("\n")).toContain("glass inside glass");
    await page.goto(`${server.origin}/test/fixtures/kinh-dung.html`);
    expect(await glassPass(page)).toEqual([]);
  });
  it("an open popover written inside a glass bar is not nested glass: the top layer takes it out of the bar", async () => {
    const trang = (popover: string) => `<!doctype html><html lang="vi"><style>body{margin:0;background:#12324a}.k{backdrop-filter:contrast(.35) brightness(1.5) blur(8px);background:rgb(255 255 255/.8);color:#000}#menu{position:fixed;inset:auto;top:80px;left:0;margin:0;border:0;padding:12px}</style><body><header class="k">Phòng khách<div class="k" id="menu" ${popover}>Đăng xuất</div></header></body></html>`;
    const nested = async () => (await glassPass(page)).filter((f) => f.detail.includes("glass inside glass")).map((f) => f.where);
    await page.setContent(trang("popover"));
    await page.evaluate(() => document.getElementById("menu")!.showPopover());
    expect(await nested()).toEqual([]);
    await page.setContent(trang(""));
    expect((await nested()).join()).toContain("div#menu");
  });
  it("text handed to a slot of a glass web component is text on that glass (26/12/2026)", async () => {
    // Mỗi trang một tên thẻ: `setContent` giữ sổ web component của trang trước.
    const trang = (ten: string, kinh: string) => `<!doctype html><html lang="vi"><body style="margin:0;background:#12324a"><${ten}><b>Phòng khách</b> đang bật</${ten}><script>customElements.define("${ten}", class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: "open" }).innerHTML = "<style>.k{display:block;padding:12px;color:#fff;${kinh}}</style><div class=k><slot></slot></div>"; } });</script></body></html>`;
    await page.setContent(trang("kinh-trong", "backdrop-filter:blur(8px);background:rgb(255 255 255/.08)"));
    expect((await glassPass(page)).map((f) => f.where)).toEqual([expect.stringMatching(/^div\.k "(Phòng khách|đang bật)"$/)]);
    await page.setContent(trang("kinh-toi", "backdrop-filter:brightness(.5) blur(8px);background:rgb(0 0 0/.6)"));
    expect(await glassPass(page)).toEqual([]);
  });
  // Chữ chính, chữ phụ, chữ màu nhấn trên .bar và .pop: màu của chính hướng rồi từng bộ màu, sáng và tối.
  it("the Kính direction holds 4.5:1 on its bar and pop with its own colors and with every theme", async () => {
    const themes = ["", ...(JSON.parse(readFileSync(join(root, "data", "themes.json"), "utf8")) as Array<{ id: string }>).map((t) => t.id)];
    await page.goto(`${server.origin}/test/fixtures/huong.html?dk=kinh`);
    const low: string[] = [];
    for (const id of themes)
      for (const che of ["light", "dark"]) {
        await page.evaluate(([t, c]) => {
          const d = document.documentElement;
          if (t) d.dataset["chuDe"] = t;
          else delete d.dataset["chuDe"];
          d.dataset["theme"] = c;
        }, [id, che] as [string, string]);
        for (const f of await glassPass(page)) low.push(`${id || "(màu của hướng)"} ${che}: ${f.where} ${f.detail.slice(0, 70)}`);
      }
    expect(low).toEqual([]);
    // Đối chứng: bỏ bước kẹp độ sáng thì chính trang này trượt, nên phép đo có nhìn vào chữ thật.
    await page.addStyleTag({ content: '[data-dk="kinh"][data-dk][data-dk] { --bar-blur: blur(20px) saturate(1.6); --bar-bg: color-mix(in oklab, var(--surface) 40%, transparent); }' });
    expect((await glassPass(page)).map((f) => f.where).join(" ")).toContain("header#thanh");
  });
});
