// Sáu hướng (tokens/<hướng>.css): cùng bộ vai trò, bản tối chỉ có một nội dung, vùng con mang trọn hình khối của hướng nó.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";

const root = join(__dirname, "..");
const HUONG = readdirSync(join(root, "design")).sort();
const css = (h: string): string => readFileSync(join(root, "tokens", `${h}.css`), "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
/** Khai báo của khối có bộ chọn đúng bằng `sel` (khối đầu tiên). */
const body = (s: string, sel: string): string[] => {
  const i = s.indexOf(`${sel} {`);
  expect({ sel, found: i >= 0 }).toEqual({ sel, found: true });
  return s.slice(s.indexOf("{", i) + 1, s.indexOf("}", i)).split(";").map((d) => d.replace(/\s+/g, " ").trim()).filter(Boolean);
};
const names = (d: string[]): string[] => d.map((x) => x.split(":")[0]!).sort();
const COLORS = ["--bg", "--surface", "--surface-2", "--border", "--border-strong", "--text", "--text-2", "--accent", "--accent-text", "--on-accent", "--accent-soft", "--ok", "--ok-soft", "--warn", "--warn-soft", "--bad", "--bad-soft", "--info", "--info-soft", "--focus", "--shadow-1", "--shadow-2"];

describe("directions", () => {
  it("are the six the docs name", () => {
    expect(HUONG).toEqual(["dam", "dem", "giay", "kinh", "net", "vui"]);
  });
  // Hai khối tối (theo máy, và ép bằng data-theme) phải là một: sửa một khối quên khối kia thì người dùng máy tối thấy màu khác người bấm Tối.
  it.each(HUONG)("%s: the dark mode is the same by system setting and by choice, and both modes set every color", (h) => {
    const s = css(h);
    const bySystem = body(s, `[data-dk="${h}"]:not([data-theme="light"])`);
    expect(body(s, `[data-dk="${h}"][data-theme="dark"]`)).toEqual(bySystem);
    expect(names(bySystem)).toEqual(expect.arrayContaining(COLORS));
    expect(names(body(s, `[data-dk="${h}"]`))).toEqual(expect.arrayContaining([...COLORS, "--font-body", "--font-display", "--font-mono", "--weight-display"]));
  });
  it("a part of the page can wear another direction: shape, type and glass come with it", async () => {
    const { browser } = await launchBrowser(process.env);
    const s = await startServer(root);
    try {
      const page = await browser.newPage({ viewport: { width: 900, height: 700 }, colorScheme: "light" });
      await page.goto(`${s.origin}/test/fixtures/huong.html?dk=vui`);
      const look = (): Promise<Record<string, string>> => page.evaluate(() => {
        const g = (q: string, p: string): string => getComputedStyle(document.querySelector(q)!).getPropertyValue(p);
        return { nut: g("#chinh", "border-top-left-radius"), vien: g("#the", "border-top-width"), kinh: g("#lop", "backdrop-filter"), chu: g("#the h2", "font-family").split(",")[0]! };
      });
      expect(await look()).toEqual({ nut: "18px", vien: "2px", kinh: "none", chu: '"Baloo 2"' });
      await page.evaluate(() => { for (const q of ["#the", "#lop"]) document.querySelector<HTMLElement>(q)!.dataset["dk"] = "kinh"; });
      const inner = await look();
      expect(inner).toMatchObject({ nut: "999px", vien: "1px", chu: '"Hanken Grotesk"' });
      expect(inner["kinh"]).toContain("brightness(1.5)");
      // Người dùng bật Giảm trong suốt, hoặc máy xin tương phản cao: mặt đặc.
      const solid = (): Promise<string> => page.evaluate(() => { const c = getComputedStyle(document.querySelector("#thanh")!); return `${c.backdropFilter} ${/\/|rgba\([^)]*, 0?\.\d/.test(c.backgroundColor) ? "trong" : "đặc"}`; });
      await page.evaluate(() => { document.documentElement.dataset["dk"] = "kinh"; });
      expect(await solid()).toContain("trong");
      await page.evaluate(() => { document.documentElement.dataset["trongSuot"] = "tat"; });
      expect(await solid()).toBe("none đặc");
      await page.evaluate(() => { delete document.documentElement.dataset["trongSuot"]; });
      await page.emulateMedia({ contrast: "more" });
      expect(await solid()).toBe("none đặc");
    } finally {
      await browser.close();
      s.server.close();
    }
  }, 60_000);
});
