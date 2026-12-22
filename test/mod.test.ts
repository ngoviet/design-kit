// Phần check-mod chạy không cần Claude Code: đọc kết quả test, lớp chặn, màu, dựng terminal, trang desktop, luật engine.
import { describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { parseTestOutput, renderHooks } from "../src/mod/collect.js";
import { contrast, nearestThemeKey, resolveColor } from "../src/mod/colors.js";
import { desktopHtml, scrubSvg, svgMotionIssue } from "../src/mod/desktop.js";
import { engineRules } from "../src/mod/rules.js";
import { ENGINE_KEY, genericSource, rewriteTestImports, shimSource } from "../src/mod/shim.js";
import { ansiLineToHtml, droppedSvgs, loadInk, rawColors, renderTerm, termContrast, textCuts } from "../src/mod/terminal.js";
import { hashTree, isBlank, textOf, widthRanges, type DrawNode } from "../src/mod/tree.js";
const T = (props: Record<string, unknown>, ...children: Array<DrawNode | string>): DrawNode => ({ type: "Text", props, children });
const B = (props: Record<string, unknown>, ...children: Array<DrawNode | string>): DrawNode => ({ type: "Box", props, children });

describe("tree", () => {
  it("joins swept widths into ranges in sweep order", () => {
    expect(widthRanges([40, 52, 64, 100], [40, 52, 64, 78, 100, 120])).toBe("40–64,100");
    expect(widthRanges([120], [40, 120])).toBe("120");
    expect(widthRanges([90], [40, 120])).toBe("90");
  });
  it("hashes two mounts of the same drawing alike, whatever press handle the engine gave", () => {
    const a: DrawNode = { type: "Button", props: { key: "x", label: "×" }, press: { handle: 1 } };
    const b: DrawNode = { type: "Button", props: { key: "x", label: "×" }, press: { handle: 2 } };
    expect(hashTree(a)).toBe(hashTree(b));
  });
  it("tells a drawing with nothing of the mod: the generic engine stand-in or empty boxes", () => {
    expect(isBlank(B({}, B({ key: ENGINE_KEY })))).toBe(true);
    expect(isBlank(B({}, B({})))).toBe(true);
    expect(isBlank(B({}, T({}, "1")))).toBe(false);
  });
  it("reads a Button's label as its text", () => {
    expect(textOf({ type: "Button", props: { label: "Open" } })).toBe("Open");
  });
});

describe("shim", () => {
  it("rewrites value imports of claude-code/testing and keeps type imports", () => {
    const src = "import { expect, test } from 'claude-code/testing'\nimport type { Engine } from 'claude-code/testing'\n";
    const r = rewriteTestImports(src, "./__dk_shim");
    expect(r.changed).toBe(1);
    expect(r.source).toContain("import { expect, test } from './__dk_shim'");
    expect(r.source).toContain("import type { Engine } from 'claude-code/testing'");
  });
  it("bakes the run's language, widths and surfaces into the shim", () => {
    const s = shimSource({ run: "vi", language: "vi", soft: true, widths: [40, 120], surfaces: ["terminal", "desktop"] });
    expect(s).toContain('"language":"vi"');
    expect(s).toContain('"widths":[40,120]');
    expect(s).toContain("new Proxy({}"); // `$` bị đóng băng: không bọc thẳng
  });
  it("gives the generic test a stand-in for the engine's own drawing", () => {
    const s = genericSource("demo", [{ component: "AbovePrompt" }, { component: "Unknown" }], "./__dk_shim");
    expect(s).toContain(ENGINE_KEY);
    expect(s).toContain('"component":"AbovePrompt"');
    expect(s).not.toContain("Unknown");
  });
});

describe("renderHooks: what the mod draws, from claude plugin validate", () => {
  const names = (matcher: string) => renderHooks(`  ❯ ./register.tsx hooks: session.start{}, ui.render${matcher} (default matcher key: plugin)`).map((c) => c.component + (c.requestId ? `#${c.requestId}` : ""));
  it("reads a name, a list, a regular expression and an empty matcher (22/12/2026)", () => {
    expect(names("{component=AbovePrompt}")).toEqual(["AbovePrompt"]);
    expect(names("{component=Pane, requestId=notes}")).toEqual(["Pane#notes"]);
    expect(names("{component=AbovePrompt|Pane}")).toEqual(["AbovePrompt", "Pane"]);
    expect(names('{component=/"^(AbovePrompt|Pane)$"/}')).toEqual(["AbovePrompt", "Pane"]);
    expect(names('{component=/"^Tool\\w{3}$"/i}')).toEqual(["ToolUse"]);
    for (const m of ["{}", '{component=/".*"/}', "{requestId=x}"]) expect(names(m).map((n) => n.split("#")[0]), m).toEqual(["AbovePrompt", "Pane", "ToolUse"]);
    expect(renderHooks("  ❯ ./register.tsx hooks: session.start{}")).toEqual([]);
  });
});

describe("parseTestOutput", () => {
  it("reads drawings, passes and failures, and leaves the generic test out of the count", () => {
    const out = [
      'DKTREE {"run":"default","test":"a","scene":1,"component":"AbovePrompt","surface":"terminal","columns":40,"tree":{"type":"Box"}}',
      "(pass) a [12.00ms]",
      "(fail) b [3ms]",
      "  error: expected 1 to be 2",
      "(fail) design-kit generic: AbovePrompt [1ms]",
      "DKTREE {broken",
    ].join("\r\n");
    const r = parseTestOutput(out);
    expect(r.drawings).toHaveLength(1);
    expect(r.pass).toBe(1);
    expect(r.fail).toBe(1);
    expect(r.failures[0]).toEqual({ test: "b", error: "error: expected 1 to be 2" });
    expect(r.cutLines).toBe(1);
  });
});

describe("colors", () => {
  it("resolves theme keys per scheme, raw hex, ANSI names", () => {
    expect(resolveColor("success", "dark")).toMatchObject({ kind: "theme", css: "rgb(78,186,101)" });
    expect(resolveColor("success", "light")).toMatchObject({ kind: "theme", css: "rgb(25,122,59)" });
    expect(resolveColor("#4caf6e", "light")).toMatchObject({ kind: "raw" });
    expect(resolveColor("red", "dark")).toMatchObject({ kind: "named", css: "#c50f1f" });
    expect(resolveColor("transparent", "dark").kind).toBe("none");
    expect(resolveColor("nope", "dark").kind).toBe("unknown");
  });
  it("measures WCAG and APCA", () => {
    const c = contrast("#4caf6e", "#ffffff");
    expect(c.ratio).toBeCloseTo(2.74, 2);
    expect(c.lc).toBeGreaterThan(50);
  });
  it("the theme table comes from the Claude Code version CI installs (22/12/2026)", async () => {
    const { readFileSync } = await import("node:fs");
    const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    const pinned = /CLAUDE_CODE_VERSION: ([\d.]+)/.exec(read(".github/workflows/ci.yml"))![1];
    expect((JSON.parse(read("data/claude-themes.json")) as { source: string }).source).toContain(`Claude Code ${pinned}:`);
  });
  it("suggests the nearest theme key for a fixed color", () => {
    expect(nearestThemeKey("#4caf6e")).toBe("success");
    expect(nearestThemeKey("#e2a94e")).toBe("warning");
  });
});

describe("terminal (Ink)", () => {
  it("finds a line wider than the columns", async () => {
    const k = await loadInk();
    // Hai hộp không co, mỗi hộp 15 ô, trong 20 cột: Ink vẽ tràn (một hộp đơn thì chữ chỉ xuống dòng).
    const fixed = () => B({ flexShrink: 0 }, T({}, "abcdefghijklmno"));
    const r = renderTerm(B({ flexDirection: "row", columnGap: 1 }, fixed(), fixed()), 20, "dark", k);
    expect(r.widest).toBe(31);
  });
  it("finds a Text cut by truncate, and not one that only wraps", async () => {
    const k = await loadInk();
    const cut = T({ wrap: "truncate-end" }, "a long note that gets cut");
    const r = renderTerm(B({}, cut), 12, "dark", k);
    expect(textCuts(B({}, cut), r)[0]).toMatchObject({ text: "a long note that gets cut" });
    const wrapped = T({}, "a long note that wraps");
    expect(textCuts(B({}, wrapped), renderTerm(B({}, wrapped), 12, "dark", k))).toHaveLength(0);
  });
  it("does not call text that only wraps cut: inside a border, beside another column, a long word broken (25/11/2026)", async () => {
    const k = await loadInk();
    const cuts = (tree: DrawNode, columns = 40) => textCuts(tree, renderTerm(tree, columns, "dark", k)).map((c) => c.text);
    const col = (s: string) => B({ width: 14 }, T({}, s));
    const other = "one two three four five six";
    expect(cuts(B({ borderStyle: "single", width: 24 }, T({}, "The quick brown fox jumps over the lazy dog")))).toEqual([]);
    expect(cuts(B({ borderStyle: "round", width: 14, flexDirection: "column" }, T({}, "first part here\n\nsecond part")))).toEqual([]);
    expect(cuts(B({ flexDirection: "row", gap: 2 }, col("alpha beta gamma delta epsilon"), col(other)))).toEqual([]);
    expect(cuts(B({ flexDirection: "row", gap: 2 }, col("漢字 một hai ba 漢字漢字 bốn năm"), col(other)))).toEqual([]);
    expect(cuts(B({ width: 12 }, T({}, "D:/code/design-kit/src/commands")))).toEqual([]);
    expect(cuts(B({ borderStyle: "single", width: 12 }, { type: "Button", props: { label: "Open the whole report" } }))).toEqual([]);
  });
  it("still finds text really cut in those same places", async () => {
    const k = await loadInk();
    const cuts = (tree: DrawNode, columns = 40) => textCuts(tree, renderTerm(tree, columns, "dark", k)).map((c) => c.text);
    const long = "The quick brown fox jumps over the lazy dog";
    const trunc = { wrap: "truncate-end" };
    expect(cuts(B({ borderStyle: "single", width: 24 }, T(trunc, long)))).toEqual([long]);
    expect(cuts(B({ flexDirection: "row", gap: 2 }, B({ width: 14 }, T(trunc, long)), B({ width: 14 }, T({}, "one two three four five six"))))).toEqual([long]);
    // Cắt bằng overflow: chữ có xuống dòng nhưng hàng cuối không hiện.
    expect(cuts(B({ borderStyle: "single", width: 24, height: 3, overflow: "hidden" }, T({}, long)))).toEqual([long]);
    // Dòng dưới tình cờ bắt đầu bằng đúng phần thiếu thì chữ bị truncate vẫn là cắt.
    const cell = (s: string) => B({ width: 4 }, T({ wrap: "truncate-end" }, s));
    expect(cuts(B({ flexDirection: "column" }, cell("abc…def"), cell("def")))).toEqual(["abc…def"]);
  });
  it("overflowX scroll: the terminal cuts each line at the Box's edge instead of wrapping it (25/11/2026)", async () => {
    const k = await loadInk();
    const long = "Mon 12 | Tue 14 | Wed 18 | Thu 20 | Fri 22 | Sat 24";
    const at = (tree: DrawNode, columns: number) => {
      const r = renderTerm(tree, columns, "dark", k);
      return { rows: r.rows, plain: r.plain.map((l) => l.trimEnd()), cuts: textCuts(tree, r).map((c) => c.text) };
    };
    const chart = B({ overflowX: "scroll", flexDirection: "column" }, T({}, long), T({}, "second row"));
    expect(at(chart, 20)).toEqual({ rows: 2, plain: ["Mon 12 | Tue 14 | W…", "second row"], cuts: [long] });
    expect(at(chart, 80)).toMatchObject({ rows: 2, cuts: [] });
    // Nhiều dòng trong một Text: mỗi dòng tự cắt.
    expect(at(B({ overflowX: "scroll" }, T({}, long + "\nshort")), 20).plain).toEqual(["Mon 12 | Tue 14 | W…", "short"]);
    expect(at(B({ overflowX: "scroll" }, T({}, "a", T({ bold: true }, "b\n\nc" + long))), 20).plain).toEqual(["ab", "", "cMon 12 | Tue 14 | …"]);
    // Text đã tự cắt, và Box bên trong có width riêng, giữ như mod viết.
    expect(at(B({ overflowX: "scroll" }, T({ wrap: "truncate-start" }, long)), 20).plain[0]).toMatch(/^….*Sat 24$/);
    expect(at(B({ overflowX: "scroll" }, B({ width: 12 }, T({}, "aaaa bbbb cccc dddd"))), 40).plain).toEqual(["aaaa bbbb", "cccc dddd"]);
    // Không cuộn thì vẫn xuống dòng.
    expect(at(B({ flexDirection: "column" }, T({}, long)), 20)).toMatchObject({ rows: 3, cuts: [] });
  });
  it("fails a fixed hex on a light terminal, passes a theme key; a lone symbol or a bar needs 3:1", () => {
    const tree = B({}, T({ color: "#4caf6e" }, "$0.50"), T({ color: "success" }, "ok"), T({ color: "#8b8cf8" }, "⚡"), T({ color: "#888780" }, "████░░"));
    const hits = termContrast(tree, "light", "#ffffff");
    const by = (t: string) => hits.find((h) => h.text === t)!;
    expect(by("$0.50").ratio).toBeLessThan(by("$0.50").need);
    expect(by("ok").ratio).toBeGreaterThanOrEqual(4.5);
    expect(by("⚡").need).toBe(3);
    expect(by("████░░").need).toBe(3);
  });
  it("draws dimColor in the theme's dim color", () => {
    const [h] = termContrast(B({}, T({ dimColor: true }, "Turn")), "dark", "#1e1e1e");
    expect(h!.fgCss).toBe("rgb(168,168,168)");
  });
  it("lists fixed colors with the nearest theme key", () => {
    expect(rawColors(B({ borderColor: "#e0846b" }, T({ color: "success" }, "x")))).toMatchObject([{ prop: "borderColor", value: "#e0846b" }]);
  });
  it("finds an Svg the terminal drew as an empty box", () => {
    const desk = B({}, { type: "Svg", props: { source: "<svg/>", alt: "cache" } }, T({}, "1"));
    const term = B({}, B({ flexDirection: "column" }), T({}, "1"));
    expect(droppedSvgs(desk, term).map((n) => n.props?.["alt"])).toEqual(["cache"]);
  });
  it("turns ANSI truecolor and named codes into styled spans", () => {
    const html = ansiLineToHtml("\x1b[1m\x1b[38;2;76;175;110m$0.50\x1b[39m\x1b[22m \x1b[31mEND\x1b[39m");
    expect(html).toContain("color:rgb(76,175,110)");
    expect(html).toContain("font-weight:700");
    expect(html).toContain("color:#c50f1f");
  });
});

describe("desktop page", () => {
  const svg = (w: number, h: number) => ({ type: "Svg", props: { source: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text>Cost</text></svg>`, alt: "x", width: w, height: h } });
  it("draws an icon as an image and a larger Svg inline in its own shadow root", () => {
    const html = desktopHtml(B({}, svg(22, 22), svg(320, 60)), { columns: 80, scheme: "dark", lang: "en", title: "t" });
    expect(html).toContain('<img class="svg" alt="x" src="data:image/svg+xml');
    expect(html).toContain('<template shadowrootmode="open">');
    expect(html).toContain("width:640px");
  });
  it("overflowX scroll: the Box scrolls sideways, what it holds does not spill out of the slot (25/11/2026)", async () => {
    const tree = B({ overflowX: "scroll", flexDirection: "column" }, T({}, "Mon 12 | Tue 14 | Wed 18 | ".repeat(8)), B({ width: 130, flexShrink: 0 }, T({}, "row")));
    const { browser } = await launchBrowser(process.env);
    try {
      const page = await browser.newPage();
      await page.setContent(desktopHtml(tree, { columns: 40, scheme: "light", lang: "en", title: "t" }));
      const m = await page.evaluate(() => {
        const slot = document.querySelector(".slot")!;
        const box = slot.firstElementChild as HTMLElement;
        return { spill: slot.scrollWidth - slot.clientWidth, scrolls: box.scrollWidth - box.clientWidth, focus: box.tabIndex, h: document.querySelector(".t")!.getBoundingClientRect().height };
      });
      expect(m).toMatchObject({ spill: 0, focus: 0 });
      expect(m.scrolls).toBeGreaterThan(700);
      expect(m.h).toBeLessThan(30);
    } finally {
      await browser.close();
    }
  }, 60_000);
  it("marks text whose colors are only the app's or a theme key's as guessed, not text the mod colored", () => {
    const html = (t: DrawNode) => desktopHtml(t, { columns: 80, scheme: "light", lang: "en", title: "t" });
    expect(html(T({ color: "warning" }, "52%"))).toContain("data-dk-guess");
    expect(html(T({}, "plain"))).toContain("data-dk-guess");
    expect(html(T({ color: "#4caf6e" }, "$0.50"))).not.toContain("data-dk-guess");
    // Màu mod tự đặt ở Text cha được thừa hưởng; nền mod tự tô thì mod chịu trách nhiệm cả chữ theme trên đó.
    expect(html(T({ color: "#4caf6e" }, T({ bold: true }, "$0.50")))).not.toContain("data-dk-guess");
    expect(html(B({ backgroundColor: "#202020" }, T({ color: "warning" }, "52%")))).not.toContain("data-dk-guess");
    expect(html(B({ backgroundColor: "warning" }, T({ color: "text" }, "52%")))).toContain("data-dk-guess");
  });
  it("scrubs scripts and handlers as the engine does", () => {
    expect(scrubSvg('<svg onload="x()"><script>alert(1)</script><rect/></svg>')).toBe("<svg><rect/></svg>");
  });
  it("knows animation that reduced motion cannot stop", () => {
    expect(svgMotionIssue("<svg><animate attributeName='x'/></svg>")).toMatch(/SMIL/);
    expect(svgMotionIssue("<svg><style>@keyframes p{}</style></svg>")).toMatch(/no prefers-reduced-motion/);
    expect(svgMotionIssue("<svg><style>@keyframes p{} @media (prefers-reduced-motion: reduce){*{animation:none}}</style></svg>")).toBeUndefined();
  });
});

describe("engine rules", () => {
  it("refuses an Svg source over 131072 characters and an Svg without alt", () => {
    const long = { type: "Svg", props: { source: `<svg>${"x".repeat(131_073)}</svg>`, alt: "big" } };
    const noAlt = { type: "Svg", props: { source: "<svg/>", alt: " " } };
    const hits = engineRules(B({}, long, noAlt), "Pane");
    expect(hits.map((h) => h.detail)).toEqual([expect.stringMatching(/131,072/), expect.stringMatching(/no alt/)]);
  });
  it("checks terminal Image pixel sizes", () => {
    const img = { type: "Image", props: { source: { rgba: "", width: 4000, height: 10 } } };
    expect(engineRules(B({}, img), "ToolUse")[0]).toMatchObject({ check: "raster-size" });
  });
});

describe("robustness (rà soát 19/11/2026)", () => {
  it("a color that only looks like one is unknown, not a crash in the contrast check", () => {
    for (const v of ["#12345", "rgb(nope)", "hsl(1,2)"]) expect(resolveColor(v, "dark").kind).toBe("unknown");
    expect(resolveColor("#123456", "dark").kind).toBe("raw");
    expect(resolveColor("rgb(10, 20, 30)", "dark").kind).toBe("raw");
  });

  it("a color named like an Object.prototype member is unknown (25/11/2026)", () => {
    for (const v of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      expect(resolveColor(v, "dark")).toEqual({ kind: "unknown", value: v });
      expect(() => termContrast(B({}, T({ color: v }, "hello")), "dark", "#1e1e1e")).not.toThrow();
    }
  });

  it("clearShots removes only the files check-mod writes, never the folder or other files", async () => {
    const { mkdtempSync, writeFileSync, readdirSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { clearShots } = await import("../src/commands/check-mod.js");
    const d = mkdtempSync(join(tmpdir(), "dk-shots-"));
    for (const f of ["terminal-a-1-80.png", "desktop-a-1-80-dark.png", "desktop-a-1-80-dark.html", "README.md", "logo.png"]) writeFileSync(join(d, f), "x");
    clearShots(d);
    expect(readdirSync(d).sort()).toEqual(["README.md", "logo.png"]);
    clearShots(join(d, "khong-co"));
  });

  it.runIf(process.platform === "win32")("runAsync waits for the shell retry of a .cmd shim instead of returning empty output", async () => {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { runAsync } = await import("../src/mod/collect.js");
    const d = mkdtempSync(join(tmpdir(), "dk-cmd-"));
    writeFileSync(join(d, "gia.cmd"), "@echo off\r\necho (pass) xin chao\r\n");
    // "gia.cmd" ghi thẳng: spawn ném EINVAL ngay lúc gọi thay vì phát "error" (25/11/2026).
    for (const bin of ["gia", "gia.cmd"]) {
      const r = await runAsync(join(d, bin), [], 20_000);
      expect(r.out).toContain("(pass) xin chao");
      expect(r.code).toBe(0);
    }
  });
});

// Cây chép từ `ui.drawn()` của Claude Code 2.1.354: check-mod từng đọc tên thuộc tính không có thật (url, source, prefix, width).
describe("props under the names the engine uses (22/12/2026)", () => {
  const long = "Claude is waiting for your answer about the migration plan, the budget for this week and the three open questions from the last review of the design kit";
  const plain = async (tree: DrawNode, columns = 40) => {
    const r = renderTerm(tree, columns, "dark", await loadInk());
    return { rows: r.rows, widest: r.widest, plain: r.plain.map((l) => l.trimEnd()), cuts: textCuts(tree, r).map((c) => c.text) };
  };
  const page = (tree: DrawNode) => desktopHtml(tree, { columns: 40, scheme: "light", lang: "en", title: "t" });
  const link = (props: Record<string, unknown>, ...children: string[]): DrawNode => ({ type: "Link", props, children });

  it("Link: its children, else label, else href, on both surfaces", async () => {
    const href = "https://claude.ai/settings/usage";
    for (const [n, text] of [[link({ href, label: "usage" }), "usage"], [link({ href }), href], [link({ href, label: "usage" }, "see usage"), "see usage"]] as const) {
      expect((await plain(B({}, n))).plain).toEqual([text]);
      expect(page(B({}, n))).toContain(`<a href="${href}">${text}</a>`);
    }
    // Nhãn dài không co được: tràn thật, trước kia không thấy vì nhãn không được vẽ.
    const wide = B({ columnGap: 1 }, B({ flexShrink: 0 }, T({}, "$0.50 today")), B({ flexShrink: 0 }, link({ href, label: "open the usage page in settings" })));
    expect((await plain(wide)).widest).toBeGreaterThan(40);
  });

  it("Markdown: its text takes rows", async () => {
    const md = B({ flexDirection: "column" }, T({}, "Notes"), { type: "Markdown", props: { text: "## Hôm nay\n\n- Sửa cổng\n- Viết báo cáo" } });
    expect((await plain(md)).rows).toBe(5);
    expect(page(md)).toContain("Viết báo cáo");
  });

  it("Input and Select: the label is drawn before the field and names it", async () => {
    const field: DrawNode = { type: "Input", props: { key: "q", label: "Find: ", placeholder: "type a word" } };
    const pick: DrawNode = { type: "Select", props: { key: "s", label: "Model: ", options: [{ value: "a", label: "Opus" }] } };
    expect((await plain(B({ flexDirection: "column" }, field, pick))).plain).toEqual(["Find: type a word", "Model: Opus"]);
    const html = page(B({}, field, pick));
    expect(html).toContain('aria-label="Find:"');
    expect(html).toContain('aria-label="Model:"');
    expect(html).toContain("Find: <input");
  });

  it("Image and Raster keep columns × rows; the terminal shows the alt of an Image there", async () => {
    const img = (props: Record<string, unknown>): DrawNode => ({ type: "Image", props: { source: { rgba: "/////w==", width: 1, height: 1 }, columns: 30, rows: 6, ...props } });
    const r = await plain(B({ flexDirection: "column" }, img({ alt: "cost per day, rising" }), T({}, "below")));
    expect(r.plain[0]).toBe("cost per day, rising");
    expect(r.rows).toBe(7);
    expect((await plain(B({ flexDirection: "column" }, { type: "Raster", props: { key: "r", columns: 20, rows: 3, cells: "" } }, T({}, "below")))).rows).toBe(4);
    expect(page(img({ alt: "cost per day, rising" }))).toMatch(/role="img" aria-label="cost per day, rising" style="width:240px;height:120px"/);
    // alt là một dấu cách (types cho phép): hình trang trí, không để axe đòi tên.
    expect(page(img({ alt: " " }))).not.toContain('role="img"');
  });

  it("maxLines and wrap clip: no more rows than the engine draws, and the cut is reported", async () => {
    for (const props of [{ wrap: "clip" }, { maxLines: 1 }]) expect(await plain(B({ flexDirection: "column" }, T(props, long)))).toMatchObject({ rows: 1, cuts: [long] });
    expect(await plain(B({ flexDirection: "column" }, T({ maxLines: 2 }, long)))).toMatchObject({ rows: 2, cuts: [long] });
    // Vừa đủ hàng thì để nguyên; hộp hẹp có width riêng thì tính theo hộp đó.
    expect(await plain(B({ flexDirection: "column" }, T({ maxLines: 2 }, "one two three four five six seven eight nine ten")))).toMatchObject({ rows: 2, cuts: [] });
    expect((await plain(B({ width: 10, flexDirection: "column" }, T({ maxLines: 2 }, "one two three four five six seven eight")), 80)).rows).toBe(2);
    // Nằm trong hàng ngang vẫn co theo hàng, không đẩy nội dung ra ngoài.
    expect((await plain(B({}, T({ maxLines: 2 }, long), T({}, "end")))).widest).toBeLessThanOrEqual(40);
    expect(page(T({ maxLines: 1 }, long))).toContain('class="t cut"');
    expect(page(T({ maxLines: 3 }, long))).toContain("-webkit-line-clamp:3");
  });

  it("a band that only wraps next(e) in a Box shows nothing of its own", () => {
    const engine = { type: "engine", ref: 1 } as DrawNode;
    expect(isBlank(B({}, B({ flexDirection: "column" }, engine), B({ key: ENGINE_KEY })))).toBe(true);
    expect(isBlank(B({}, B({}, engine, T({ color: "success" }, "● ready"))))).toBe(false);
    // Chỗ đứng thay phần engine cũng trả lời next(e) của chính mod, không chỉ của engine.
    expect(genericSource("demo", [{ component: "AbovePrompt" }], "./__dk_shim")).toMatch(/component: t\.component, plugin: t\.plugin/);
  });

  it("never suggests subtle for text: the gate itself fails subtle text", () => {
    for (const grey of ["#505050", "#4d4d4d", "#5a5a5a", "#999999"]) expect(nearestThemeKey(grey)).toBe("inactive");
    expect(nearestThemeKey("#f2f2f2")).toBe("text");
  });
});
