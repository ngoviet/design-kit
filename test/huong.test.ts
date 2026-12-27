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
  // Máy bật "tăng tương phản": chữ và màu trạng thái 7:1 trên mọi nền của hướng, viền và vòng focus 4,5:1.
  it.each(HUONG)("%s: prefers-contrast: more reaches 7:1 for text and 4.5:1 for lines", async (h) => {
    const mau = (await import("../scripts/mau-lib.mjs" as string)) as { modes(c: string, h: string): Record<string, Record<string, string>>; wcag(a: string, b: string): number };
    const tp = (await import("../scripts/tuong-phan-lib.mjs" as string)) as { tuongPhan(c: string, h: string): Record<string, Record<string, string>> };
    const full = readFileSync(join(root, "tokens", `${h}.css`), "utf8").replace(/\r\n/g, "\n");
    const more = tp.tuongPhan(full, h);
    const low: string[] = [];
    for (const m of ["light", "dark"]) {
      const t = { ...mau.modes(full, h)[m]!, ...more[m]! };
      for (const [fg, need, on] of [...["text", "text-2", "accent-text", "ok", "warn", "bad", "info"].map((k) => [k, 7, ["bg", "surface", "surface-2"]] as const), ...["border-strong", "focus"].map((k) => [k, 4.5, ["bg", "surface"]] as const)])
        for (const b of fg === "text" || fg === "text-2" ? [...on, "accent-soft"] : on) if (mau.wcag(t[fg]!, t[b]!) < need - 0.02) low.push(`${m} ${fg}/${b} ${mau.wcag(t[fg]!, t[b]!).toFixed(2)}`);
    }
    expect(low).toEqual([]);
  });
  // Hướng Kính từng kéo viền menu về mức nhạt khi trang có bộ màu riêng: luật mặt đặc của nó mạnh hơn khối tương phản cao.
  it("prefers-contrast: more draws floating layers with the strong border, in every direction and theme (27/12/2026)", async () => {
    const themes = (JSON.parse(readFileSync(join(root, "data", "themes.json"), "utf8")) as Array<{ id: string }>).map((t) => t.id);
    expect(themes.length).toBe(20);
    const { browser } = await launchBrowser(process.env);
    const s = await startServer(root);
    try {
      const page = await (await browser.newContext({ contrast: "more" })).newPage();
      await page.goto(`${s.origin}/blocks/html/chon-mau.html`);
      const weak = await page.evaluate(({ dirs, ids }) => {
        const el = document.documentElement, box = document.body.appendChild(document.createElement("div"));
        const paint = (v: string): string => { box.style.color = `var(${v})`; return getComputedStyle(box).color; };
        const out: string[] = [];
        for (const d of dirs) for (const id of ["", ...ids]) for (const m of ["light", "dark"]) for (const solid of ["", "tat"]) {
          el.dataset["dk"] = d;
          el.dataset["theme"] = m;
          if (id) el.dataset["chuDe"] = id; else delete el.dataset["chuDe"];
          if (solid) el.dataset["trongSuot"] = solid; else delete el.dataset["trongSuot"];
          if (paint("--pop-border") !== paint("--border-strong")) out.push(`${d} ${id} ${m} ${solid}`);
        }
        return out;
      }, { dirs: HUONG, ids: themes });
      expect(weak).toEqual([]);
    } finally {
      await browser.close();
      s.server.close();
    }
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
      // Hướng không khai bo góc, giãn dòng, font giao diện, lò xo thì về mặc định, không mang của trang bọc ngoài (22/12/2026).
      const goc = await page.evaluate(() => {
        const KHAI = ["--r-sm", "--r-md", "--r-lg", "--lh-body", "--font-ui", "--ease-spring", "--dur-spring"];
        const root = document.documentElement;
        const cu = root.dataset["dk"]!;
        const doc = (e: Element): string => KHAI.map((k) => getComputedStyle(e).getPropertyValue(k).trim()).join(" | ");
        const con = document.body.appendChild(document.createElement("div"));
        const sai: string[] = [];
        const HUONG = ["dem", "giay", "dam", "kinh", "net", "vui"];
        const rieng = Object.fromEntries(HUONG.map((h) => { root.dataset["dk"] = h; return [h, doc(root)]; }));
        for (const ngoai of HUONG) for (const trong of HUONG) {
          root.dataset["dk"] = ngoai;
          con.dataset["dk"] = trong;
          if (doc(con) !== rieng[trong]) sai.push(`${trong} trong ${ngoai}: ${doc(con)}`);
        }
        con.remove();
        root.dataset["dk"] = cu;
        return sai;
      });
      expect(goc).toEqual([]);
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
