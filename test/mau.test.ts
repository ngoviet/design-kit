// kiem-mau đọc tệp token như trình duyệt đọc: đủ ba khối (sáng, tối, tối theo máy), khối sau đè khối trước, bỏ chú thích,
// nhận mọi cách viết màu. Mỗi ca sửa một chỗ của tokens/dem.css; ca đối chứng là cùng chỗ sửa mà bản cũ đã bắt được.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { root, run } from "./gate.js";

const dem = readFileSync(join(root, "tokens", "dem.css"), "utf8");
const dir = mkdtempSync(join(tmpdir(), "dk-mau-"));
const media = dem.indexOf("@media (prefers-color-scheme: dark)");
const darkBlock = dem.indexOf('[data-dk="dem"][data-theme="dark"]');
/** Sửa lần khai báo đầu tiên của `token` tính từ vị trí `from`. */
const set = (css: string, token: string, value: string, from = 0): string => css.slice(0, from) + css.slice(from).replace(new RegExp(`--${token}:\\s*[^;]+;`), () => `--${token}: ${value};`);
const check = async (name: string, css: string) => {
  const f = join(dir, `${name}.css`);
  writeFileSync(f, css);
  return run(["kiem-mau", f, "--huong", "dem"]);
};

describe("kiem-mau reads a token file the way a browser does (22/12/2026)", () => {
  it("checks the block a visitor with a dark system gets, not only [data-theme=dark]", async () => {
    const low = "oklch(0.300 0.010 60.0)";
    const auto = await check("toi-theo-may", set(dem, "text", low, media));
    expect(auto.out).toMatch(/^status: "fail: 3 of 63 pairs/m);
    expect(auto.out).toMatch(/^ {2}dem,system-dark,text\/bg,/m);
    expect(auto.code).toBe(1);
    const chosen = await check("toi-tu-chon", set(dem, "text", low, darkBlock));
    expect(chosen.out).toMatch(/^status: "fail: 3 of 63 pairs/m);
    expect(chosen.out).toMatch(/^ {2}dem,dark,text\/bg,/m);
  });

  it("a block added at the end overrides the first one, for the tokens it names", async () => {
    const { out } = await check("ghi-de-cuoi", `${dem}\n[data-dk="dem"] { --accent: oklch(0.820 0.150 85.0); --on-accent: oklch(0.990 0.005 85.0); }\n`);
    expect(out).toMatch(/^ {2}dem,light,on-accent\/accent,"?1\.\d+/m);
    expect(out).not.toContain("missing token");
    // Khối sáng yếu hơn hai khối tối: không đè được chúng.
    expect(out).not.toMatch(/^ {2}dem,(system-)?dark,/m);
  });

  it("a comment that quotes the old value does not replace the new one", async () => {
    const { out } = await check("ghi-chu", dem.replace(/--text-2:\s*([^;]+);/, (_m, v: string) => `--text-2: oklch(0.780 0.020 60.0); /* was --text-2: ${v} */`));
    expect(out).toMatch(/^ {2}dem,light,text-2\/bg,"?1\.\d+/m);
  });

  it("reads hex and var(), and names what is missing or unreadable in English", async () => {
    expect((await check("hex", set(dem, "accent", "#0f5e57"))).out).toContain("pass: 63 pairs");
    expect((await check("hex-thap", set(dem, "text", "#c8c8c8"))).out).toMatch(/^ {2}dem,light,text\/bg,"?1\.\d+/m);
    expect((await check("var", set(dem, "focus", "var(--accent)"))).out).toContain("pass: 63 pairs");
    const bad = (await check("thieu", set(set(dem, "info", "color-mix(in oklch, red, blue)"), "focus", "").replace(/--focus:\s*;/, ""))).out;
    expect(bad).toMatch(/dem,light,focus\/bg,missing token --focus/);
    expect(bad).toMatch(/dem,light,info\/bg,.*cannot read --info/);
  });

  it("accepts a minified file whose selectors lost their quotes", async () => {
    const min = dem.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\[(data-[a-z]+)="([a-z]+)"\]/g, "[$1=$2]").replace(/\s*\n\s*/g, "").replace(/;\}/g, "}").replace(/: +/g, ":");
    expect((await check("min", min)).out).toContain("pass: 63 pairs");
  });

  it("covers every direction in tokens/, and the script agrees", async () => {
    const names = readdirSync(join(root, "tokens")).filter((f) => f.endsWith(".css") && readFileSync(join(root, "tokens", f), "utf8").includes(`[data-dk="${f.slice(0, -4)}"]`)).map((f) => f.slice(0, -4));
    const { out } = await run(["kiem-mau"]);
    expect(out).toContain(`pass: ${63 * names.length} pairs`);
    for (const n of names) expect(out).toContain(`tokens/${n}.css`);
    const r = spawnSync(process.execPath, [join(root, "scripts", "kiem-cap-mau.mjs")], { encoding: "utf8" });
    expect(r.stdout).toContain(`đạt" / ${63 * names.length}`.replace('" /', " /"));
    const lib = (await import(pathToFileURL(join(root, "scripts", "doi-mau-lib.mjs")).href)) as { HUONG: string[] };
    expect([...lib.HUONG].sort()).toEqual(names.sort());
  });
});
