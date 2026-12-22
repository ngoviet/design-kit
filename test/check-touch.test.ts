// Đích chạm; hai chỗ sửa của motion và focus ngày 24/11/2026.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { watchNetwork } from "../src/settle.js";
import { zoomPass } from "../src/textresize.js";
import { probeTouch, touchFinding } from "../src/touch.js";
import { BASE, check, root, rows, run } from "./gate.js";

describe("touch", () => {
  it("words the size", () => {
    expect(touchFinding({ where: "button", w: 30, h: 30 }, 44)).toMatch(/^30×30 px on a touch screen, want 44×44/);
  });
  it("reports small buttons, low buttons, chips and a bare checkbox; --touch 24 and 0 change the bar", async () => {
    const out = await check("cham-sai", "--viewports", "390");
    expect(rows(out, "touch").map((l) => /#([\w-]+)/.exec(l)?.[1])).toEqual(["dong", "thap", "the-loc", "o-tich", "noi-ngang", "trong-khung"]);
    expect(rows(await check("cham-sai", "--viewports", "390", "--touch", "24"), "touch")).toHaveLength(0);
    expect(await check("cham-sai", "--viewports", "390", "--touch", "0")).toContain("touch,soft,skipped");
    expect(await check("cham-sai", "--viewports", "1280")).toContain("touch,soft,skipped");
  }, 120_000);
  it("measures a tablet width too", async () => {
    expect(rows(await check("cham-sai", "--viewports", "768x1024"), "touch").join("\n")).toContain("touch/768");
  }, 120_000);
  it("leaves 44px targets, ::after that widens the hit area, labels around or for a control, links in a sentence, disabled and hidden ones", async () => {
    expect(await check("cham-dung", "--viewports", "390")).toContain("touch,soft,ok");
  }, 120_000);
});

describe("touch: a label over a 1px checkbox (25/11/2026)", () => {
  it("probes the label's hit area, not the hidden box: the padded label passes, the bare one is reported", async () => {
    expect(rows(await check("nhan-o-giau", "--viewports", "390"), "touch").map((l) => /#([\w-]+)/.exec(l)?.[1])).toEqual(["khong-dem"]);
  }, 120_000);
});

describe("touch: under an open menu (22/12/2026)", () => {
  it("a point covered by an open popover says nothing about the widened hit area below it; a target with no widening is still reported", async () => {
    const { browser } = await launchBrowser(process.env);
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      const trang = (after: string) => `<!doctype html><html lang="vi"><style>body{margin:0;height:844px}#hoi{position:absolute;left:100px;top:380px;width:28px;height:28px;padding:0;border:1px solid}${after}#menu{position:fixed;inset:auto;margin:0;left:0;top:402px;width:300px;height:200px;border:0}</style><body><button id="hoi">?</button><div id="menu" popover>Mục</div></body></html>`;
      const small = async (after: string) => {
        await page.setContent(trang(after));
        await page.evaluate(() => document.getElementById("menu")!.showPopover());
        return (await page.evaluate(probeTouch, 44)).small.map((s) => s.where);
      };
      expect(await small("#hoi::after{content:'';position:absolute;inset:-10px}")).toEqual([]);
      expect(await small("")).toEqual(['button#hoi "?"']);
    } finally {
      await browser.close();
    }
  }, 60_000);
});

describe("motion and focus, corrected 24/11/2026", () => {
  it("a fade or color change that keeps running with reduced motion is allowed; one that moves things stays hard", async () => {
    expect(await check("mo-dan", "--viewports", "390")).toContain("motion,hard,ok");
    expect(rows(await check("bong-xoay", "--viewports", "390"), "motion")).toHaveLength(1);
  }, 120_000);
  it("motion that does not use transform (background-size) stays hard: only opacity and colors are let through", async () => {
    expect(rows(await check("nen-phong", "--viewports", "390"), "motion").join("\n")).toMatch(/hard,motion,.*phong/);
  }, 120_000);
  it("a ring thinner than 2px is told apart from no ring", async () => {
    const d = join(root, ".design-kit", "test", "vong");
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "a.html"), '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Vòng</title><style>body{font:1rem/1.6 system-ui;background:#fff;color:#111}button{min-height:44px;font:inherit}#mong:focus{outline:1px solid #000}#mat:focus{outline:none}</style></head><body><main><h1>Vòng focus</h1><button id="mong">Vòng mỏng</button><button id="mat">Mất vòng</button></main></body></html>');
    const { out } = await run(["check", ".design-kit/test/vong/a.html", ...BASE, "--viewports", "390"]);
    expect(rows(out, "focus").join("\n")).toMatch(/button#mong .*thinner than 2px/);
    expect(rows(out, "focus").join("\n")).toMatch(/button#mat .*no visible focus ring/);
  }, 120_000);
  it("after the 200% pass the page is back at its own text size", async () => {
    const { browser } = await launchBrowser(process.env);
    try {
      const page = await browser.newPage();
      const net = watchNetwork(page);
      await page.setContent('<!doctype html><html lang="vi"><head><meta name="text-scale" content="scale"></head><body><p id="p" style="font-size:1rem">Chữ theo người đọc</p></body></html>');
      expect(await zoomPass(page, net)).toEqual([]);
      expect(await page.evaluate(() => getComputedStyle(document.getElementById("p")!).fontSize)).toBe("16px");
    } finally {
      await browser.close();
    }
  }, 120_000);
  it("the browser's own focus ring counts as visible", async () => {
    expect(await check("cham-dung", "--viewports", "390")).toContain("focus,soft,ok");
  }, 120_000);
});
