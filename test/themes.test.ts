// Bộ màu cho người dùng chọn (tokens/themes.css, data/themes.json, scripts/themes-lib.mjs).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";

const root = join(__dirname, "..");
type Tokens = Record<string, string>;
interface Built { id: string; name: string; mode: string; tokens: Tokens; more: Tokens; relax: Record<string, number> }
interface Lib {
  ROLES: string[];
  POLE_SHIFT: number;
  asHex(v: string): string;
  toOklch(h: string): [number, number, number];
  dE(a: string, b: string): number;
  moreContrast(t: Tokens, mode: string): Tokens;
  buttonPole(accent: string, dark: boolean): { accent: string; on: string; flip: boolean };
  checkSet(b: Built[]): string[];
  NHOM: Record<string, string>;
  loadSeeds(f?: string): Array<{ id: string; name: string; nhom?: string; font?: string; source?: { palette: string; author: string } }>;
  buildAll(s: unknown): Built[];
  checkTheme(t: Tokens, mode: string, relax?: Record<string, number>, level?: "thuong" | "cao"): string[];
  themesCss(s: unknown): string;
  solve(c: string, bg: string[], dark: boolean, cr: number, lc: number): string;
  wcag(a: string, b: string): number;
  apca(a: string, b: string): number;
}
const lib = (await import("../scripts/themes-lib.mjs" as string)) as Lib;
const seeds = lib.loadSeeds();
const all = lib.buildAll(seeds);
/** Chín bộ có từ trước 22/12/2026: màu của chúng không được đổi. */
const NINE = ["neon", "flexoki", "gomlam", "rosepine", "sanchoi", "sonmai", "hoian", "kanagawa", "everforest"];
/** Bộ màu nhấn sáng: nút giữ màu nhấn, chữ đậm, viền --accent-border. */
const PALE = ["sen", "halong", "luachin"];
const run = (...a: string[]): { out: string; code: number } => {
  try {
    return { out: execFileSync(process.execPath, [join(root, "scripts", "sinh-themes.mjs"), ...a], { cwd: root, encoding: "utf8", stdio: "pipe" }), code: 0 };
  } catch (e) {
    const x = e as { stdout: string; stderr: string; status: number };
    return { out: x.stdout + x.stderr, code: x.status };
  }
};

describe("themes", () => {
  it("has twenty themes, each light and dark, and every pair passes WCAG 2 and APCA", () => {
    expect(seeds.map((s) => s.id)).toEqual([...NINE, "rochu", "catppuccin", "muctau", "sen", "saigon", "halong", "dracula", "timhue", "luachin", "dongho", "tet"]);
    expect(all).toHaveLength(40);
    for (const b of all) expect({ id: b.id, mode: b.mode, bad: lib.checkTheme(b.tokens, b.mode, b.relax) }).toEqual({ id: b.id, mode: b.mode, bad: [] });
  });
  it("puts every theme in one of the five groups of the picker", () => {
    const by = Object.fromEntries(Object.keys(lib.NHOM).map((n) => [n, seeds.filter((s) => s.nhom === n).map((s) => s.id).sort()]));
    expect(by).toEqual({
      ro: ["muctau", "rochu"],
      viet: ["dongho", "gomlam", "halong", "hoian", "luachin", "saigon", "sen", "sonmai", "timhue"],
      mo: ["catppuccin", "dracula", "everforest", "flexoki", "kanagawa", "rosepine"],
      choi: ["neon", "sanchoi"],
      mua: ["tet"],
    });
  });
  it("sets the heading font only where the theme asks for a serif or a display face", () => {
    for (const s of seeds) for (const b of all.filter((x) => x.id === s.id)) {
      expect({ id: s.id, font: b.tokens["font-display"]?.split(",")[0] }).toEqual({ id: s.id, font: { chan: '"Literata"', dam: '"Bricolage Grotesque"' }[s.font ?? ""] });
    }
  });
  it("tokens/themes.css is exactly what the generator writes", () => {
    expect(readFileSync(join(root, "tokens", "themes.css"), "utf8").replace(/\r\n/g, "\n")).toBe(lib.themesCss(seeds));
    expect(run("--kiem").code).toBe(0);
  });
  it("gives the same colors as the Python solver it was ported from", () => {
    const t = (id: string, mode: string) => all.find((b) => b.id === id && b.mode === mode)!.tokens;
    expect(t("flexoki", "light")).toMatchObject({ "accent-text": "#076c65", accent: "#208078", "on-accent": "#f6fefd", "accent-soft": "#d2e2dd", "text-2": "#6c6b66", warn: "#866609" });
    expect(t("rosepine", "dark")["accent-text"]).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("keeps the fixed dark Neon verbatim", () => {
    expect(all.find((b) => b.id === "neon" && b.mode === "dark")!.tokens).toMatchObject({ bg: "oklch(0.181 0.036 266)", accent: "oklch(0.797 0.133 212)", text: "oklch(0.944 0.015 257)" });
  });
  it("the solver moves away from every background until both measures pass", () => {
    const c = lib.solve("#9aa0a6", ["#ffffff", "#eef0f2"], false, 4.6, 60);
    for (const b of ["#ffffff", "#eef0f2"]) {
      expect(lib.wcag(c, b)).toBeGreaterThanOrEqual(4.6);
      expect(Math.abs(lib.apca(c, b))).toBeGreaterThanOrEqual(60);
    }
  });
  it("the check catches a faded text, a karaoke word that does not stand out, and a relaxed pair that is not listed", () => {
    const t = { ...all[0]!.tokens };
    expect(lib.checkTheme({ ...t, text: "#9aa7b0" }, "light").join(" ")).toMatch(/text\/bg/);
    expect(lib.checkTheme({ ...t, "accent-text": t["text"]! }, "light").join(" ")).toMatch(/karaoke: chữ đã đọc/);
    expect(lib.checkTheme({ ...t, "accent-soft": t["surface-2"]! }, "light").join(" ")).toMatch(/karaoke: nền chữ/);
    const neon = all.find((b) => b.id === "neon" && b.mode === "dark")!;
    expect(lib.checkTheme(neon.tokens, "dark").join(" ")).toMatch(/info\/info-soft/);
  });
  it("every third-party palette keeps its copyright notice", () => {
    const notice = readFileSync(join(root, "tokens", "NOTICE-themes.txt"), "utf8");
    for (const s of seeds.filter((x) => x.source)) expect(notice).toContain(s.source!.palette);
    const n = seeds.filter((x) => x.source).length;
    expect(n).toBe(6);
    expect(notice.match(/Copyright \(c\) \d{4} /g)).toHaveLength(n);
    expect(notice.match(/Permission is hereby granted/g)).toHaveLength(n);
    // Bộ tự phối thì kể tên ở đầu tệp, để người đọc biết không thiếu thông báo nào.
    const own = notice.slice(0, notice.indexOf("====")).replace(/\s+/g, " ");
    for (const s of seeds.filter((x) => !x.source)) expect(own).toContain(s.name);
  });
  it("the picker block offers exactly these themes", () => {
    const html = readFileSync(join(root, "blocks", "html", "chon-mau.html"), "utf8");
    expect([...html.matchAll(/data-mau="([a-z]+)"/g)].map((m) => m[1])).toEqual(seeds.map((s) => s.id));
    for (const s of seeds) expect(html).toContain(`<b>${s.name}</b>`);
    // Script áp màu đứng trước mọi stylesheet, không thì trang chớp sai màu.
    expect(html.indexOf("localStorage.getItem")).toBeGreaterThan(0);
    expect(html.indexOf("localStorage.getItem")).toBeLessThan(html.indexOf("<link rel=\"stylesheet\""));
  });
  it("solves a project's own seeds, and says what is wrong with bad ones", () => {
    const d = join(root, ".design-kit", "test", "mau");
    mkdirSync(d, { recursive: true });
    const one = { ...(JSON.parse(readFileSync(join(root, "data", "themes.json"), "utf8")) as unknown[])[1] as object, id: "cua-toi" };
    writeFileSync(join(d, "mau.json"), JSON.stringify([one]));
    const ok = run(join(d, "mau.json"), "--ra", join(d, "ra.css"));
    expect(ok.code).toBe(0);
    expect(readFileSync(join(d, "ra.css"), "utf8")).toContain('[data-dk][data-chu-de="cua-toi"]');
    expect(run(join(d, "mau.json")).code).toBe(2);
    writeFileSync(join(d, "sai.json"), JSON.stringify([{ id: "x", name: "X", light: { bg: "#fff" }, dark: {} }]));
    const bad = run(join(d, "sai.json"), "--ra", join(d, "x.css"));
    expect(bad.code).toBe(2);
    expect(bad.out).toContain("thiếu hoặc sai hex");
    expect(run("--la").code).toBe(2);
    // Nhóm: dự án được bỏ trống, ghi sai thì là lỗi; bộ của kit thì phải có.
    const { nhom: _bo, ...khongNhom } = one as unknown as { nhom: string };
    writeFileSync(join(d, "nhom.json"), JSON.stringify([khongNhom]));
    expect(run(join(d, "nhom.json"), "--kiem").code).toBe(0);
    for (const nhom of ["la", "toString", 5, null]) {
      writeFileSync(join(d, "nhom.json"), JSON.stringify([{ ...one, nhom }]));
      const r = run(join(d, "nhom.json"), "--kiem");
      expect({ nhom, code: r.code }).toEqual({ nhom, code: 2 });
      expect(r.out).toContain("nhom cần một trong ro, viet, mo, choi, mua");
    }
    // Một khoá sai hex, kể cả khoá tuỳ chọn, là lỗi chứ không phải "#NaNNaNNaN" lặng lẽ.
    const seed = one as unknown as { light: Record<string, string> };
    for (const k of ["bg", "border2", "edge", "tren"]) {
      writeFileSync(join(d, "mot.json"), JSON.stringify([{ ...one, light: { ...seed.light, [k]: "#abc" } }]));
      const r = run(join(d, "mot.json"), "--ra", join(d, "x.css"));
      expect({ k, code: r.code }).toEqual({ k, code: 2 });
      expect(r.out).toContain(k);
    }
    // --kiem với tệp đích không có hoặc lệch thì trượt.
    expect(run(join(d, "mau.json"), "--kiem", "--ra", join(d, "khong-co.css")).code).toBe(1);
    expect(run(join(d, "mau.json"), "--kiem", "--ra", join(d, "ra.css")).code).toBe(0);
    writeFileSync(join(d, "lech.css"), "/* khác */");
    expect(run(join(d, "mau.json"), "--kiem", "--ra", join(d, "lech.css")).code).toBe(1);
  });
  it("says what is wrong with a radius, a fixed token or a name of the wrong kind, instead of writing undefined or crashing", () => {
    const d = join(root, ".design-kit", "test", "mau");
    mkdirSync(d, { recursive: true });
    const list = JSON.parse(readFileSync(join(root, "data", "themes.json"), "utf8")) as Array<{ dark: { fixed: Tokens }; source?: object }>;
    const neon = list[0]!;
    const flexoki = list[1]!;
    const cases: Array<[string, unknown]> = [
      ["radius", { ...flexoki, radius: ["4px", "8px"] }],
      ["radius", { ...flexoki, radius: [4, 8, 16] }],
      ["radius", { ...flexoki, radius: "4px" }],
      ["radius", { ...flexoki, radius: ["4px", "8px", "16px; } body { display: none"] }],
      ["fixed.text", { ...neon, dark: { fixed: { ...neon.dark.fixed, text: 12345 } } }],
      ["fixed", { ...neon, dark: { fixed: "#fff" } }],
      ["name", { ...flexoki, name: "Giấy */ body { display: none } /*" }],
      ["source.palette", { ...flexoki, source: { ...flexoki.source, palette: "x */ body{}" } }],
    ];
    for (const [what, seed] of cases) {
      writeFileSync(join(d, "kieu.json"), JSON.stringify([seed]));
      const r = run(join(d, "kieu.json"), "--kiem");
      expect({ what, code: r.code }).toEqual({ what, code: 2 });
      expect(r.out).toContain("VALIDATION_ERROR");
      expect(r.out).toContain(what);
    }
    // Ba bo góc đủ thì vẫn nhận, và ghi đủ ba.
    writeFileSync(join(d, "kieu.json"), JSON.stringify([{ ...flexoki, radius: ["4px", "8px", "0"] }]));
    expect(run(join(d, "kieu.json"), "--ra", join(d, "kieu.css")).code).toBe(0);
    expect(readFileSync(join(d, "kieu.css"), "utf8")).toContain("--r-sm: 4px; --r-md: 8px; --r-lg: 0;");
  });
  it("--chi writes only the themes asked for, and never over the kit's own file", () => {
    const d = join(root, ".design-kit", "test", "mau");
    mkdirSync(d, { recursive: true });
    const ra = join(d, "chi.css");
    const ok = run("--chi", "sen,rochu, neon,sen", "--ra", ra);
    expect(ok.code).toBe(0);
    expect(ok.out).toContain("3 themes");
    const css = readFileSync(ra, "utf8");
    expect([...css.matchAll(/^\[data-dk\]\[data-chu-de="([a-z]+)"\] \{/gm)].map((m) => m[1])).toEqual(["neon", "rochu", "sen"]);
    expect([...css.matchAll(/^\[data-mau="([a-z]+)"\]/gm)].map((m) => m[1])).toEqual(["neon", "rochu", "sen"]);
    expect(css).not.toContain("gomlam");
    expect(css).toBe(lib.themesCss(seeds.filter((s) => ["neon", "rochu", "sen"].includes(s.id))));
    expect(run("--chi", "neon,rochu,sen", "--ra", ra, "--kiem").code).toBe(0);
    expect(run("--chi", "neon", "--ra", ra, "--kiem").code).toBe(1);
    // id lạ: nói rõ id nào, và có những id nào.
    const odd = run("--chi", "sen,hoa-sen", "--ra", ra);
    expect(odd.code).toBe(2);
    expect(odd.out).toContain("không có bộ hoa-sen");
    expect(odd.out).toContain(seeds.map((s) => s.id).join(", "));
    // Thiếu --ra thì đích là tokens/themes.css của kit: không ghi đè hai mươi bộ bằng một bộ.
    expect(run("--chi", "sen").code).toBe(2);
    for (const a of [["--chi"], ["--chi", ","], ["--chi", "--kiem"]]) expect({ a, code: run(...a, "--ra", ra).code }).toEqual({ a, code: 2 });
    // Dùng được với hạt giống của dự án.
    const list = JSON.parse(readFileSync(join(root, "data", "themes.json"), "utf8")) as Array<{ id: string }>;
    writeFileSync(join(d, "hai.json"), JSON.stringify([{ ...list[1], id: "mot" }, { ...list[2], id: "hai" }]));
    expect(run(join(d, "hai.json"), "--chi", "hai", "--ra", ra).code).toBe(0);
    expect(readFileSync(ra, "utf8")).toContain('[data-chu-de="hai"]');
    expect(readFileSync(ra, "utf8")).not.toContain('[data-chu-de="mot"]');
    expect(run(join(d, "hai.json"), "--chi", "sen", "--ra", ra).out).toContain("Các bộ có: mot, hai");
  });
  it("a broken color never counts as passing", () => {
    expect(lib.checkTheme({ ...all[0]!.tokens, "border-strong": "#NaNNaNNaN" }, "light").join(" ")).toMatch(/border-strong/);
  });
});

// Một bộ thử: hạt giống Giấy và mực, đổi màu nhấn.
const withAccent = (id: string, accent: string): unknown => {
  const f = (JSON.parse(readFileSync(join(root, "data", "themes.json"), "utf8")) as Array<{ id: string; light: object; dark: object }>).find((x) => x.id === "flexoki")!;
  return { ...f, id, name: id, light: { ...f.light, accent }, dark: { ...f.dark, accent } };
};
const two = (accent: string): [Built, Built] => lib.buildAll([withAccent("thu", accent)]) as [Built, Built];
const c = (t: Tokens, a: string, b: string): number => lib.wcag(lib.asHex(t[a]!), lib.asHex(t[b]!));
const MORE = /@media \(prefers-contrast: more\) \{\n[\s\S]*?\n\}\n/g;
const STATUS = ["ok", "warn", "bad", "info"];

describe("text on the main button", () => {
  it.each([["yellow", "#facc15"], ["gold", "#eab308"], ["lime", "#a3e635"], ["darker lime", "#84cc16"], ["mint", "#5eead4"], ["emerald", "#34d399"]])("a light accent (%s %s) keeps its color and takes dark text", (_n, accent) => {
    const [l, d] = two(accent);
    expect(l.tokens["accent"]).toBe(accent);
    expect(lib.toOklch(l.tokens["on-accent"]!)[0]).toBeLessThan(0.25);
    expect(c(l.tokens, "on-accent", "accent")).toBeGreaterThanOrEqual(4.6);
    expect(Math.abs(lib.apca(l.tokens["on-accent"]!, accent))).toBeGreaterThanOrEqual(60);
    // Vì sao cần viền: chính màu nhấn không tách khỏi nền sáng.
    expect(c(l.tokens, "accent", "surface")).toBeLessThan(3);
    for (const b of ["bg", "surface", "surface-2"]) expect(c(l.tokens, "accent-border", b)).toBeGreaterThanOrEqual(3);
    // Viền cùng sắc với màu nhấn, không phải một màu khác.
    expect(Math.abs(lib.toOklch(l.tokens["accent-border"]!)[2] - lib.toOklch(accent)[2])).toBeLessThan(12);
    expect(d.tokens["accent-border"]).toBe(d.tokens["accent"]);
    for (const b of [l, d]) {
      expect(lib.checkTheme(b.tokens, b.mode)).toEqual([]);
      expect(lib.checkTheme(b.more, b.mode, {}, "cao")).toEqual([]);
    }
    expect(lib.checkSet([l, d])).toEqual([]);
  });
  it.each([["orange", "#f97316"], ["light orange", "#fb923c"], ["teal", "#14b8a6"], ["pink", "#f472b6"], ["blue", "#2563eb"]])("%s (%s) stays on white text: dark text on it misses Lc 60, or white fits without much of a move", (_n, accent) => {
    const [l, d] = two(accent);
    expect(lib.toOklch(l.tokens["on-accent"]!)[0]).toBeGreaterThan(0.95);
    expect(c(l.tokens, "on-accent", "accent")).toBeGreaterThanOrEqual(4.6);
    expect("accent-border" in l.tokens || "accent-border" in d.tokens).toBe(false);
    expect(lib.checkTheme(l.tokens, "light")).toEqual([]);
  });
  it("decides by measuring: the yellow the old rule turned brown is kept, and the dark mode always has dark text", () => {
    expect(lib.buttonPole("#facc15", false)).toMatchObject({ accent: "#facc15", flip: true });
    expect(lib.buttonPole("#FACC15", false).accent).toBe("#facc15");
    expect(lib.POLE_SHIFT).toBe(0.15);
    for (const a of ["#facc15", "#1d4fa3", "#b91c1c"]) {
      const p = lib.buttonPole(a, true);
      expect({ a, flip: p.flip, dark: lib.toOklch(p.on)[0] < 0.25 }).toEqual({ a, flip: false, dark: true });
    }
  });
  it("accent-border stands in for accent in the 3:1 gate, and only when it is there", () => {
    const [l] = two("#facc15");
    const { "accent-border": line, ...bare } = l.tokens;
    expect(line).toMatch(/^#/);
    expect(lib.checkTheme(bare as Tokens, "light").join(" ")).toMatch(/(^| )accent\/bg 1\.\d+:1/);
    const weak = lib.checkTheme({ ...l.tokens, "accent-border": "#d6b40f" }, "light").join(" ");
    expect(weak).toMatch(/accent-border\/bg/);
    expect(weak).not.toMatch(/(^| )accent\/bg/);
  });
  it("writes accent-border for both modes of a theme that needs it, and only for those", () => {
    const plain = lib.themesCss([withAccent("vang", "#facc15")]).replace(MORE, "");
    expect([...plain.matchAll(/--(?:toi-)?accent-border: (#[0-9a-f]{6});/g)].map((m) => m[1])).toEqual([two("#facc15")[0].tokens["accent-border"], "#facc15"]);
    expect(all.filter((b) => b.tokens["accent-border"]).map((b) => `${b.id} ${b.mode}`)).toEqual(PALE.flatMap((id) => [`${id} light`, `${id} dark`]));
    const css = readFileSync(join(root, "tokens", "themes.css"), "utf8").replace(MORE, "");
    expect(css.match(/--accent-border: #/g)).toHaveLength(PALE.length);
    expect(css.match(/--toi-accent-border: #/g)).toHaveLength(PALE.length);
  });
  it.each(PALE)("%s keeps the light accent it was picked for on its buttons", (id) => {
    const seed = (JSON.parse(readFileSync(join(root, "data", "themes.json"), "utf8")) as Array<{ id: string; light: Tokens }>).find((s) => s.id === id)!;
    const l = all.find((b) => b.id === id && b.mode === "light")!.tokens;
    expect(l["accent"]).toBe(seed.light["accent"]);
    expect(lib.toOklch(l["on-accent"]!)[0]).toBeLessThan(0.25);
  });
});

describe("prefers-contrast: more", () => {
  it("leaves every color of the first nine themes as it was, normal and high contrast", () => {
    // Cố ý đổi hạt giống của chín bộ thì mới cập nhật mã ở đây. Bán kính chuyển px sang rem ngày 13/12/2026 (cùng số đo ở cỡ chữ
    // gốc 16px) được quy về px trước khi băm.
    // 22/12/2026: bỏ --font-display khỏi phép băm. Bộ có font "viet" không còn đặt token đó (tiêu đề giữ mặt chữ của hướng), nên mã
    // cũ 42b61063… không thể giữ; mã dưới đây tính bằng CHÍNH bộ giải trước ngày ấy, trên cùng chín hạt giống, sau khi bỏ
    // --font-display, rồi so với bộ giải mới: trùng. Mã của phần văn bản CSS (b398a739…) bỏ hẳn, vì cách ghi tệp đã đổi; thay vào
    // đó là phép thử "gives every theme exactly its own tokens" ở dưới: đọc giá trị trình duyệt tính ra.
    const px = (v: string): string => v.replace(/(\d*\.?\d+)rem\b/g, (_m, n: string) => `${parseFloat(n) * 16}px`);
    const hash = (key: "tokens" | "more"): string => {
      const part = all.filter((b) => NINE.includes(b.id)).map((b) => [b.id, b.mode, Object.fromEntries(Object.entries(b[key]).filter(([k]) => k !== "font-display").map(([k, v]) => [k, px(String(v))]))]);
      return createHash("sha256").update(JSON.stringify(part)).digest("hex");
    };
    expect(hash("tokens")).toBe("98e96cafff7dd40ca1f9731fae150fde7a47d2c648e142a921fc6a527b8aada1");
    expect(hash("more")).toBe("d3144214893fb5f0b98cb3d4aeb8b01e3c157250bb42a142d4387f621349c181");
  });
  it.each(all.map((b) => [b.id, b.mode, b] as const))("%s %s reaches the higher bars and passes its own gate", (_i, mode, b) => {
    const t = b.more;
    expect(lib.checkTheme(t, mode, b.relax, "cao")).toEqual([]);
    const best = mode === "dark" ? "#ffffff" : "#000000";
    for (const bg of ["bg", "bg-edge", "surface", "surface-2", "accent-soft", ...STATUS.map((s) => `${s}-soft`)]) {
      expect({ bg, ok: c(t, "text", bg) >= Math.min(12, lib.wcag(best, lib.asHex(t[bg]!))) - 0.01 }).toEqual({ bg, ok: true });
    }
    for (const bg of ["bg", "bg-edge", "surface", "surface-2"]) for (const f of ["text-2", "accent-text"]) expect({ f, bg, ok: c(t, f, bg) >= 7 }).toEqual({ f, bg, ok: true });
    for (const s of STATUS) for (const bg of ["bg", "surface", "surface-2", `${s}-soft`]) expect({ s, bg, ok: c(t, s, bg) >= 7 }).toEqual({ s, bg, ok: true });
    for (const f of ["border-strong", "focus", t["accent-border"] ? "accent-border" : "accent"]) for (const bg of ["bg", "surface", "surface-2"]) expect({ f, bg, ok: c(t, f, bg) >= 4.5 }).toEqual({ f, bg, ok: true });
    expect(c(t, "on-accent", "accent")).toBeGreaterThanOrEqual(7);
    // Chữ đã đọc vẫn tách khỏi chữ chưa đọc; trên nền nhấn nhạt không dưới AA.
    expect(lib.dE(lib.asHex(t["accent-text"]!), lib.asHex(t["text"]!))).toBeGreaterThanOrEqual(0.12);
    expect(c(t, "accent-text", "accent-soft")).toBeGreaterThanOrEqual(4.5);
    // Màu nhấn sáng đứng yên, viền của nó mới đi.
    if (PALE.includes(b.id)) expect(t["accent"]).toBe(b.tokens["accent"]);
    // Nền, và mọi thứ không phải chữ hay nét, giữ nguyên.
    for (const k of Object.keys(b.tokens)) if (/^(bg|surface|border$|shadow|nen|font|on-accent|r-)|soft$/.test(k)) expect(t[k]).toBe(b.tokens[k]);
    // Đi xa nền hơn chứ không lùi.
    for (const k of ["text", "text-2", "accent-text", ...STATUS, "border-strong", "focus"]) expect(c(t, k, "bg")).toBeGreaterThanOrEqual(c(b.tokens, k, "bg") - 0.01);
    // Bản thường không qua nổi cổng này: cổng có việc để làm. Riêng Rõ chữ (cả hai bản) và Mực tàu tối vốn đã ở mức cao.
    expect(lib.checkTheme(b.tokens, mode, b.relax, "cao").length > 0).toBe(!["rochu light", "rochu dark", "muctau dark"].includes(`${b.id} ${mode}`));
  });
  it("goes as far as 7:1 on the soft accent unless that would hide the karaoke word", () => {
    const at = Object.fromEntries(all.map((b) => [`${b.id} ${b.mode}`, c(b.more, "accent-text", "accent-soft")]));
    const low = Object.entries(at).filter(([, v]) => v < 7).map(([k]) => k);
    expect(low).toEqual(["hoian dark", "kanagawa dark", "everforest dark", "sen dark", "halong dark", "dracula dark", "luachin dark"]);
    for (const k of low) expect({ k, ok: at[k]! >= 5.5 }).toEqual({ k, ok: true });
  });
  it("uses pure white only where 12:1 takes all of it, or cannot be had", () => {
    const worst = (b: Built): number => Math.min(...["bg", "bg-edge", "surface", "surface-2", "accent-soft", ...STATUS.map((s) => `${s}-soft`)].map((k) => lib.wcag("#ffffff", lib.asHex(b.tokens[k]!))));
    // Bộ vốn đã chọn chữ trắng tinh (Rõ chữ, Mực tàu) thì không tính.
    const white = all.filter((b) => b.more["text"] === "#ffffff" && b.tokens["text"] !== "#ffffff");
    expect(white.map((b) => `${b.id} ${b.mode}`)).toEqual(all.filter((b) => b.mode === "dark" && b.tokens["text"] !== "#ffffff" && worst(b) < 12.3).map((b) => `${b.id} ${b.mode}`));
    expect(white.length).toBeGreaterThan(8);
    // Đen tuyền chỉ ở bộ vốn đã chọn đen tuyền.
    expect(all.filter((b) => b.more["text"] === "#000000").map((b) => `${b.id} ${b.mode}`)).toEqual(["rochu light"]);
    const e = all.find((b) => b.id === "everforest" && b.mode === "dark")!;
    expect(c(e.more, "text", "accent-soft")).toBeLessThan(12);
    expect(lib.checkTheme({ ...e.more, text: "#f4f4f4" }, "dark", {}, "cao").join(" ")).toMatch(/text\/accent-soft/);
  });
  it("its gate catches each thing that slips back to the normal level", () => {
    const b = all.find((x) => x.id === "gomlam" && x.mode === "light")!;
    const bad = (k: string, v: string): string => lib.checkTheme({ ...b.more, [k]: v }, "light", {}, "cao").join(" ");
    expect(bad("text", "#45536f")).toMatch(/text\/bg 7\.\d+:1.*cần 12:1/);
    expect(bad("text-2", b.tokens["text-2"]!)).toMatch(/text-2\/bg/);
    expect(bad("accent-text", "#3060b4")).toMatch(/accent-text\/surface-2/);
    expect(bad("ok", b.tokens["ok"]!)).toMatch(/ok\/bg/);
    expect(bad("border-strong", "#808a9a")).toMatch(/border-strong\/bg/);
    expect(bad("focus", "#7c8cae")).toMatch(/focus\/bg/);
    expect(bad("accent", "#2d5fb3")).toMatch(/on-accent\/accent/);
    // Nới |Lc| trong data/themes.json chỉ dành cho mức thường.
    const neon = all.find((x) => x.id === "neon" && x.mode === "dark")!;
    expect(lib.checkTheme(neon.tokens, "dark", neon.relax)).toEqual([]);
    expect(lib.checkTheme(neon.more, "dark", { "dark text/bg": 999 }, "cao")).toEqual([]);
  });
  it("raises a weak focus ring, and an accent text that only the plain backgrounds hold back", () => {
    const e = all.find((b) => b.id === "everforest" && b.mode === "dark")!;
    const ring = lib.moreContrast({ ...e.tokens, focus: "#8a9a94" }, "dark");
    for (const b of ["bg", "surface", "surface-2"]) expect(c(ring, "focus", b)).toBeGreaterThanOrEqual(4.5);
    expect(c({ ...e.tokens, focus: "#8a9a94" }, "focus", "surface-2")).toBeLessThan(4.5);
    const t = { ...e.tokens, "accent-soft": "#20262a" };
    expect(c(t, "accent-text", "accent-soft")).toBeGreaterThan(7);
    expect(c(t, "accent-text", "surface-2")).toBeLessThan(7);
    expect(c(lib.moreContrast(t, "dark"), "accent-text", "surface-2")).toBeGreaterThanOrEqual(7);
  });
  it("an accent that is far from its text but close to the background still moves to 4.5:1 as a shape", () => {
    const e = all.find((b) => b.id === "everforest" && b.mode === "dark")!;
    const t = { ...e.tokens, "surface-2": "#4c5a5f", "on-accent": "#000000" };
    expect(c(t, "accent", "surface-2")).toBeLessThan(4);
    expect(c(t, "on-accent", "accent")).toBeGreaterThan(7);
    expect(c(lib.moreContrast(t, "dark"), "accent", "surface-2")).toBeGreaterThanOrEqual(4.5);
  });
  it("a light accent moves its border, not its color", () => {
    const [l, d] = two("#facc15");
    expect(l.more["accent"]).toBe("#facc15");
    for (const b of ["bg", "surface", "surface-2"]) expect(c(l.more, "accent-border", b)).toBeGreaterThanOrEqual(4.5);
    expect(c(l.more, "accent-border", "bg")).toBeGreaterThan(c(l.tokens, "accent-border", "bg"));
    expect(d.more["accent-border"]).toBe(d.more["accent"]);
    expect(lib.checkTheme({ ...l.more, "accent-border": l.tokens["accent-border"]! }, "light", {}, "cao").join(" ")).toMatch(/accent-border\/bg/);
  });
  it("themes.css writes only the tokens that differ, and stays small", () => {
    const css = lib.themesCss(seeds);
    // Một khối cho cả tệp, mỗi bộ một luật (bản tối nằm cùng luật, tên --toi-*), nên không giá trị nào bị ghi hai lần.
    const blocks = [...css.matchAll(MORE)].map((m) => m[0]);
    expect(blocks).toHaveLength(1);
    const rules = new Map([...blocks[0]!.matchAll(/^ {2}(\[data-dk\][^{]+) \{ ([^}]*) \}$/gm)].map((m) => [m[1]!, [...m[2]!.matchAll(/--([\w-]+: [^;]+);/g)].map((x) => x[1]!).sort()]));
    for (const s of seeds) {
      const of = (mode: string): Built => all.find((b) => b.id === s.id && b.mode === mode)!;
      const diff = (b: Built, pre: string): string[] => Object.keys(b.tokens).filter((k) => b.more[k] !== b.tokens[k]).map((k) => `${pre}${k}: ${b.more[k]}`);
      const want = [...diff(of("light"), ""), ...diff(of("dark"), "toi-")].sort();
      expect({ id: s.id, rule: rules.get(`[data-dk][data-chu-de="${s.id}"]`) }).toEqual({ id: s.id, rule: want.length ? want : undefined });
      // Rõ chữ đã ở mức cao sẵn nên không có gì để ghi.
      expect(want.length > 0).toBe(s.id !== "rochu");
      // Cùng màu mà ghi cách khác (oklch, hex) không phải là khác.
      for (const m of ["light", "dark"]) for (const k of Object.keys(of(m).tokens)) if (of(m).more[k] !== of(m).tokens[k]) expect(lib.asHex(of(m).more[k]!)).not.toBe(lib.asHex(of(m).tokens[k]!));
    }
    // 20 bộ hết 46 KB (39.993 byte cho 9 bộ ở cách ghi cũ; 20 bộ ghi kiểu cũ là 80.514).
    expect(Buffer.byteLength(css)).toBeLessThan(48_000);
  });
  it("the generator prints both levels for every mode", () => {
    const { out } = run("--kiem");
    expect(out).toContain("20 themes × light/dark × normal/more contrast, 3440 pairs");
    expect(out).toContain("modes[80]{id,mode,contrast,karaoke,accent_border,bad}:");
    for (const b of all) for (const l of ["normal", "more"]) expect(out).toMatch(new RegExp(`\\n  ${b.id},${b.mode},${l},0\\.\\d\\d,${PALE.includes(b.id) ? "#[0-9a-f]{6}" : "-"},0\\n`));
    expect(out).toContain("set[0]:");
  });
});

describe("every theme has every role, and no two are the same", () => {
  const neonDark = all.find((b) => b.id === "neon" && b.mode === "dark")!;
  it.each(lib.ROLES)("a missing %s is an error, not a crash", (k) => {
    const rest = { ...neonDark.tokens };
    delete rest[k];
    expect(lib.checkTheme(rest, "dark").join(" ")).toMatch(new RegExp(`thiếu token: ${k}( |$)`));
    expect(lib.checkTheme(rest, "dark", {}, "cao").join(" ")).toContain(`thiếu token: ${k}`);
  });
  it("lists the roles the blocks need", () => {
    expect(lib.ROLES).toEqual(expect.arrayContaining(["bg", "text", "border", "accent-soft", "on-accent", "info-soft", "focus", "shadow-2", "nen-trang"]));
    // Phông tiêu đề không còn là vai trò bắt buộc: thiếu thì tiêu đề giữ mặt chữ của hướng.
    expect(lib.ROLES).not.toContain("font-display");
    expect(lib.ROLES).toHaveLength(24);
    for (const b of all) expect(lib.ROLES.filter((k) => !b.tokens[k] || !b.more[k])).toEqual([]);
  });
  it("catches a color no pair looks at", () => {
    for (const v of ["#NaNNaNNaN", "red", "oklch(50% 0.1 20)"]) expect(lib.checkTheme({ ...neonDark.tokens, border: v }, "dark", neonDark.relax).join(" ")).toBe("sai màu: border");
  });
  it("a token that one mode has and the other lacks is an error: it would inherit the other mode's value", () => {
    const [l, d] = two("#facc15");
    const without = (b: Built): Built => ({ ...b, tokens: Object.fromEntries(Object.entries(b.tokens).filter(([k]) => k !== "accent-border")) });
    expect(lib.checkSet([l, without(d)])).toEqual(["thu dark: thiếu token mà bản light có: accent-border"]);
    expect(lib.checkSet([without(l), d])).toEqual(["thu light: thiếu token mà bản dark có: accent-border"]);
    expect(lib.checkSet([l])).toEqual(["thu: thiếu bản dark"]);
    expect(lib.checkSet([d])).toEqual(["thu: thiếu bản light"]);
    expect(lib.checkSet(all)).toEqual([]);
  });
  it("two themes with every token the same are an error, however the colors are written; one different color is enough to pass", () => {
    const [l, d] = two("#24837b");
    const copy = (over: Tokens = {}): Built[] => [{ ...l, id: "ban-sao", tokens: { ...l.tokens, ...over } }, { ...d, id: "ban-sao" }];
    expect(lib.checkSet([l, d, ...copy()])).toEqual(["ban-sao: mọi token trùng hệt bộ thu"]);
    expect(lib.checkSet([l, d, ...copy({ info: "#205ea7" })])).toEqual([]);
    const n = all.filter((b) => b.id === "neon");
    const hexed = n.map((b) => ({ ...b, id: "neon2", tokens: Object.fromEntries(Object.entries(b.tokens).map(([k, v]) => [k, lib.asHex(v)])) }));
    expect(lib.checkSet([...n, ...hexed])).toEqual(["neon2: mọi token trùng hệt bộ neon"]);
    // Chỉ trùng một bản thì vẫn là hai bộ.
    expect(lib.checkSet([l, d, { ...l, id: "khac" }, { ...d, id: "khac", tokens: { ...d.tokens, bg: "#111111" } }])).toEqual([]);
  });
  it("the generator refuses them too", () => {
    const dir = join(root, ".design-kit", "test", "mau");
    mkdirSync(dir, { recursive: true });
    const write = (name: string, v: unknown): string => {
      writeFileSync(join(dir, name), JSON.stringify(v));
      return join(dir, name);
    };
    const dup = run(write("trung.json", [withAccent("mot", "#24837b"), withAccent("hai", "#24837b")]), "--kiem");
    expect(dup.code).toBe(1);
    expect(dup.out).toContain("hai: mọi token trùng hệt bộ mot");
    const same = run(write("trung-id.json", [withAccent("mot", "#24837b"), withAccent("mot", "#2563eb")]), "--kiem");
    expect(same.code).toBe(2);
    expect(same.out).toContain("id dùng hai lần: mot");
    const list = JSON.parse(readFileSync(join(root, "data", "themes.json"), "utf8")) as Array<{ dark: { fixed: Tokens } }>;
    const fixed = { ...list[0]!.dark.fixed };
    delete fixed["focus"];
    const lack = run(write("thieu.json", [{ ...list[0], dark: { fixed } }]), "--kiem");
    expect(lack.code).toBe(1);
    expect(lack.out).toContain("thiếu token: focus");
    // Bản thường đạt mà bản tương phản cao không thể đạt (nền màu trạng thái quá sáng): cũng là trượt, và nói rõ ở mức nào.
    const pale = { ...list[0]!.dark.fixed, ok: "#ffffff", "ok-soft": "#666666" };
    const high = run(write("chi-cao.json", [{ ...list[0], dark: { fixed: pale } }]), "--kiem");
    expect(high.code).toBe(1);
    expect(high.out).toContain('status: "fail: 1 of 4 modes');
    expect(high.out).toMatch(/neon,dark,normal,[\d.]+,-,0\n/);
    expect(high.out).toMatch(/neon,dark,more,[\d.]+,-,"ok\/ok-soft 5\.\d+:1/);
    const yellow = run(write("vang.json", [withAccent("vang", "#facc15")]), "--kiem");
    expect(yellow.code).toBe(0);
    expect(yellow.out).toMatch(/vang,light,normal,0\.\d\d,#[0-9a-f]{6},0/);
  });
});

describe("themes in a browser", () => {
  it("gives every theme exactly its own tokens, in every mix of contrast, system scheme and forced scheme", async () => {
    const { browser } = await launchBrowser(process.env);
    const s = await startServer(root);
    const flat = (v: string | undefined): string => (v ?? "").replace(/\s+/g, " ").trim();
    try {
      const page = await browser.newPage();
      await page.goto(`${s.origin}/blocks/html/chon-mau.html`);
      const keys = [...new Set(all.flatMap((b) => Object.keys(b.tokens)))].filter((k) => !/^(font|r)-/.test(k));
      const SW = { "m-nen": "bg", "m-mat": "surface", "m-vien": "border-strong", "m-chu": "text", "m-nhan": "accent", "m-ok": "ok", "m-info": "info" };
      for (const contrast of ["no-preference", "more"] as const) for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ contrast, colorScheme });
        const got = await page.evaluate(([ids, ks, ms]) => {
          const d = document.documentElement;
          const out: Record<string, string[]> = {};
          const box = document.body.appendChild(document.createElement("i"));
          for (const id of ids) for (const force of ["", "light", "dark"]) {
            d.dataset["chuDe"] = box.dataset["mau"] = id;
            if (force) d.dataset["theme"] = force;
            else delete d.dataset["theme"];
            const cs = getComputedStyle(d);
            const m = getComputedStyle(box);
            out[`${id} ${force}`] = [...ks.map((k) => cs.getPropertyValue(`--${k}`)), ...ms.map((k) => m.getPropertyValue(`--${k}`)), cs.colorScheme];
          }
          return out;
        }, [seeds.map((x) => x.id), keys, Object.keys(SW)] as [string[], string[], string[]]);
        for (const x of seeds) for (const force of ["", "light", "dark"]) {
          const b = all.find((y) => y.id === x.id && y.mode === (force || colorScheme))!;
          const t = contrast === "more" ? b.more : b.tokens;
          // var(--surface-2) trong nền trang của Neon tối được trình duyệt thay bằng màu thật.
          const want = [...keys.map((k) => flat(t[k]?.replace(/var\(--([\w-]+)\)/g, (_m, n: string) => t[n]!))), ...Object.values(SW).map((k) => b.tokens[k]!), force === "light" ? "light only" : b.mode];
          expect({ at: `${x.id} ${contrast} ${colorScheme} ${force}`, got: got[`${x.id} ${force}`]!.map(flat) }).toEqual({ at: `${x.id} ${contrast} ${colorScheme} ${force}`, got: want });
        }
      }
    } finally {
      await browser.close();
      s.server.close();
    }
  }, 60_000);
  it("a theme that is gone leaves the direction's colors, and a nested region does not inherit the page's accent border", async () => {
    const { browser } = await launchBrowser(process.env);
    const s = await startServer(root);
    try {
      const page = await browser.newPage({ colorScheme: "dark" });
      await page.goto(`${s.origin}/blocks/html/chon-mau.html`);
      const got = await page.evaluate(() => {
        const d = document.documentElement;
        const v = (e: Element, k: string): string => getComputedStyle(e).getPropertyValue(k).trim();
        const plain = v(d, "--bg");
        d.dataset["chuDe"] = "bo-da-bo";
        const gone = v(d, "--bg");
        d.dataset["chuDe"] = "sen";
        const box = document.body.appendChild(document.createElement("section"));
        box.dataset["dk"] = "dam";
        const bare = v(box, "--accent-border");
        box.dataset["chuDe"] = "neon";
        return { same: plain === gone && plain !== "", page: v(d, "--accent-border"), bare, neon: v(box, "--accent-border") };
      });
      expect(got).toEqual({ same: true, page: all.find((b) => b.id === "sen" && b.mode === "dark")!.tokens["accent"], bare: "", neon: "" });
    } finally {
      await browser.close();
      s.server.close();
    }
  }, 60_000);
  it("picks the right block for contrast × system scheme × forced scheme, and a light accent gets its border", async () => {
    const { browser } = await launchBrowser(process.env);
    const s = await startServer(root);
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 700 } });
      await page.goto(`${s.origin}/blocks/html/chon-mau.html`);
      const K = ["text", "text-2", "border-strong", "ok", "accent"];
      const of = (mode: string): Built => all.find((b) => b.id === "gomlam" && b.mode === mode)!;
      for (const contrast of ["no-preference", "more"] as const) {
        for (const colorScheme of ["light", "dark"] as const) {
          for (const force of ["", "light", "dark"]) {
            await page.emulateMedia({ contrast, colorScheme });
            const got = await page.evaluate(([f, keys]) => {
              const d = document.documentElement;
              d.dataset["chuDe"] = "gomlam";
              if (f) d.dataset["theme"] = f;
              else delete d.dataset["theme"];
              const cs = getComputedStyle(d);
              return keys.map((k) => cs.getPropertyValue(`--${k}`).trim());
            }, [force, K] as [string, string[]]);
            const b = of(force || colorScheme);
            const want = contrast === "more" ? b.more : b.tokens;
            expect({ contrast, colorScheme, force, got }).toEqual({ contrast, colorScheme, force, got: K.map((k) => want[k]) });
          }
        }
      }
      // Viền nút: trong suốt ở bộ thường, đậm ở bộ vàng; bản tối của bộ vàng không thừa hưởng viền của bản sáng.
      const [l, d] = two("#facc15");
      await page.emulateMedia({ contrast: "no-preference", colorScheme: "light" });
      await page.addStyleTag({ content: lib.themesCss([withAccent("vang", "#facc15")]) });
      const border = (bo: string, che: string): Promise<string> =>
        page.evaluate(([b, t]) => {
          document.documentElement.dataset["chuDe"] = b;
          document.documentElement.dataset["theme"] = t;
          const btn = document.querySelector<HTMLElement>(".btn-primary:not(.skip-link)")!;
          btn.style.transition = "none";
          return getComputedStyle(btn).borderTopColor;
        }, [bo, che] as [string, string]);
      const rgb = (h: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(", ")})`;
      expect(await border("gomlam", "light")).toBe("rgba(0, 0, 0, 0)");
      expect(await border("vang", "light")).toBe(rgb(l.tokens["accent-border"]!));
      expect(await border("vang", "dark")).toBe(rgb(d.tokens["accent"]!));
    } finally {
      await browser.close();
      s.server.close();
    }
  }, 60_000);
});

describe("the picker block, in a browser", () => {
  const open = async (storage: string | null, fn: (page: Page, errs: string[]) => Promise<void>): Promise<void> => {
    const { browser } = await launchBrowser(process.env);
    const s = await startServer(root);
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 568 } });
      const errs: string[] = [];
      page.on("pageerror", (e) => errs.push(e.message));
      if (storage !== null) await page.addInitScript((v) => { if (!sessionStorage.getItem("da")) { localStorage.setItem("giao-dien", v); sessionStorage.setItem("da", "1"); } }, storage);
      await page.goto(`${s.origin}/blocks/html/chon-mau.html`);
      await fn(page, errs);
    } finally {
      await browser.close();
      s.server.close();
    }
  };
  const state = (page: Page) => page.evaluate(() => ({ bo: document.documentElement.dataset.chuDe ?? "", che: document.documentElement.dataset.theme ?? "", chon: document.querySelector<HTMLInputElement>("input[name=bo]:checked")?.value ?? null, luu: localStorage.getItem("giao-dien") }));

  it("Undo goes back to the theme at the start of the visit, not to one passed through", async () => {
    await open('{"bo":"gomlam","che":"dark"}', async (page, errs) => {
      expect(await state(page)).toMatchObject({ bo: "gomlam", che: "dark", chon: "gomlam" });
      await page.click(".the[data-mau=flexoki]");
      await page.click(".the[data-mau=sonmai]");
      await page.click(".che label:has(input[value=light])");
      expect(await state(page)).toMatchObject({ bo: "sonmai", che: "light" });
      await page.click("#hoan-tac");
      expect(await state(page)).toMatchObject({ bo: "gomlam", che: "dark", chon: "gomlam", luu: '{"bo":"gomlam","che":"dark"}' });
      expect(await page.isHidden("#hoan-tac")).toBe(true);
      expect(errs).toEqual([]);
    });
  }, 60_000);
  it("applies the saved theme before first paint and survives a reload", async () => {
    await open(null, async (page) => {
      await page.click(".the[data-mau=everforest]");
      await page.reload({ waitUntil: "commit" });
      expect(await page.evaluate(() => document.documentElement.dataset.chuDe)).toBe("everforest");
    });
  }, 60_000);
  it("ignores odd saved values: null, broken JSON, wrong types, a theme that no longer exists", async () => {
    for (const v of ["null", "{hong", "5", "[]", '{"bo":7,"che":[]}', '{"bo":"BO HOA","che":"tim"}', '{"bo":"bo-da-xoa","che":"dark"}']) {
      await open(v, async (page, errs) => {
        const s = await state(page);
        expect({ v, bo: s.bo, chon: s.chon }).toEqual({ v, bo: "", chon: "" });
        await page.click(".the[data-mau=neon]");
        await page.click("#hoan-tac");
        expect({ v, bo: (await state(page)).bo, errs }).toEqual({ v, bo: "", errs: [] });
      });
    }
  }, 120_000);
  it("the Undo bar does not cover the card that has focus on a small phone", async () => {
    await open(null, async (page) => {
      await page.click(".the[data-mau=neon]");
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press("ArrowDown");
        const covered = await page.evaluate(() => {
          const card = document.activeElement!.closest(".the")!.getBoundingClientRect();
          const bar = document.querySelector(".vua-doi")!.getBoundingClientRect();
          return Math.max(0, Math.min(card.bottom, bar.bottom) - Math.max(card.top, bar.top));
        });
        expect({ i, covered: Math.round(covered) }).toEqual({ i, covered: 0 });
      }
    });
  }, 60_000);
});
