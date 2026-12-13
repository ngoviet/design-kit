// Font dự phòng chỉnh cỡ (data/font-du-phong.json → khối @font-face trong tokens/fonts.css và tokens/fonts-local.css).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";

const root = join(__dirname, "..");
interface Mat { ho: string; w: number; st: string; may: string; co: number; sizeAdjust: string; ascentOverride: string; descentOverride: string; lineGapOverride: string }
interface Data { may: Record<string, string[]>; mat: Mat[] }
const lib = (await import("../scripts/font-du-phong-lib.mjs" as string)) as { khoiCss(d: Data): string; layKhoi(css: string): string; tenDuPhong(ho: string): string };
const data = JSON.parse(readFileSync(join(root, "data", "font-du-phong.json"), "utf8")) as Data;
const read = (f: string): string => readFileSync(join(root, f), "utf8").replace(/\r\n/g, "\n");
const HO = [...new Set(data.mat.map((m) => m.ho))];

describe("calibrated fallback fonts", () => {
  it("fonts.css and fonts-local.css carry exactly the block the generator writes", () => {
    const khoi = lib.khoiCss(data);
    expect(lib.layKhoi(read("tokens/fonts.css"))).toBe(khoi);
    expect(lib.layKhoi(read("tokens/fonts-local.css"))).toBe(khoi);
    expect(execFileSync(process.execPath, [join(root, "scripts", "sinh-font-du-phong.mjs"), "--kiem"], { cwd: root, encoding: "utf8" })).toContain("khớp");
  });

  it("has one fallback face for every face of the web font, so the same weight is picked", () => {
    const web = new Map<string, Set<string>>();
    for (const m of read("tokens/fonts-local.css").matchAll(/font-family: '([^']+)';\s*font-style: (\w+);\s*font-weight: (\d+);/g)) {
      if (!web.has(m[1]!)) web.set(m[1]!, new Set());
      web.get(m[1]!)!.add(`${m[2]} ${m[3]}`);
    }
    expect([...web.keys()].sort()).toEqual([...HO].sort());
    for (const ho of HO) expect({ ho, faces: data.mat.filter((m) => m.ho === ho).map((m) => `${m.st} ${m.w}`).sort() }).toEqual({ ho, faces: [...web.get(ho)!].sort() });
  });

  it("puts each fallback family right after its web font in every token font stack", () => {
    const stacks = ["tokens/dem.css", "tokens/giay.css", "tokens/dam.css", "tokens/themes.css"].flatMap((f) =>
      [...read(f).matchAll(/--font-[a-z]+:\s*([^;]+);/g)].map((m) => ({ f, list: m[1]!.split(",").map((s) => s.trim().replace(/"/g, "")) })),
    );
    expect(stacks.length).toBeGreaterThan(10);
    for (const { f, list } of stacks) {
      for (const ho of HO) {
        const i = list.indexOf(ho);
        if (i >= 0) expect({ f, after: list[i + 1] }).toEqual({ f, after: lib.tenDuPhong(ho) });
      }
    }
  });

  describe("in a real browser", () => {
    let browser: Browser;
    let srv: Awaited<ReturnType<typeof startServer>>;
    beforeAll(async () => {
      const l = await launchBrowser(process.env);
      browser = l.browser;
      if (l.via === "chromium (playwright)") {
        // CI: headless shell của Playwright làm tròn bề rộng chữ theo lưới điểm (hinting full), lệch font web tới 4,3% dù mặt
        // dự phòng đúng; Chrome thật, Chromium headless mới hay cờ dưới đây cho 0,6% (đo trên image CI, 13/12/2026).
        await browser.close();
        const { chromium } = await import("playwright-core");
        browser = await chromium.launch({ args: ["--font-render-hinting=none"] });
      }
      srv = await startServer(root);
    });
    afterAll(async () => {
      await browser?.close();
      srv?.server.close();
    });

    // Windows: Arial, Times New Roman, Consolas. Linux (CI, image Playwright): Liberation Sans, Liberation Serif; không có Consolas
    // nên mặt mono không nạp và chuỗi rơi về monospace (vốn đã rộng 0,6em như JetBrains Mono).
    it("loads the local fonts by name and matches the web font's width on Vietnamese text within 1%", async () => {
      const text = read("README.vi.md")
        .replace(/```[\s\S]*?```/g, "")
        .replace(/[`#|*_>[\]()-]/g, " ")
        .replace(/https?:\S+/g, "")
        .replace(/\s+/g, " ")
        .slice(0, 6000)
        .normalize("NFC");
      const page = await browser.newPage();
      await page.goto(`${srv.origin}/test/fixtures/du-phong.html`);
      const rows = await page.evaluate(
        async ({ mat, text }) => {
          const span = document.createElement("span");
          span.style.cssText = "position:absolute;white-space:nowrap;font-synthesis:none";
          document.body.append(span);
          const out: Array<{ face: string; loaded: boolean; ratio: number }> = [];
          for (const m of mat) {
            const font = (fam: string) => `${m.st} ${m.w} ${m.co}px "${fam}"`;
            await document.fonts.load(font(m.ho), text);
            // Mặt mà mọi local() đều thiếu (Consolas trên Linux) làm fonts.load từ chối với NetworkError: ghi là chưa nạp.
            const loaded = await document.fonts.load(font(`${m.ho} Fallback`), text).then((f) => f.length > 0, () => false);
            const width = (fam: string) => {
              span.style.font = `${font(fam)}, monospace`;
              span.textContent = text;
              return span.getBoundingClientRect().width;
            };
            out.push({ face: `${m.ho} ${m.st} ${m.w}`, loaded, ratio: +(width(`${m.ho} Fallback`) / width(m.ho)).toFixed(4) });
          }
          return out;
        },
        { mat: data.mat, text },
      );
      await page.close();
      for (const r of rows) {
        const mono = r.face.startsWith("JetBrains Mono");
        if (mono && process.platform !== "win32") continue;
        expect({ face: r.face, loaded: r.loaded }).toEqual({ face: r.face, loaded: true });
        expect(Math.abs(r.ratio - 1), `${r.face}: fallback/web width ${r.ratio}`).toBeLessThan(0.01);
      }
    });
  });
});
