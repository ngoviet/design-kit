// `tv-engine`: trang mất màu trên TV đời 2024 (Chromium 108, chưa có oklch(), color-mix()). Phép đo giả lập bằng cách đổi tên hàm trong stylesheet của
// trình duyệt hiện tại; đã đối chiếu với Chromium 108 và 94 thật (26/12/2026, docs/quyet-dinh.md). Khối của kit cũng phải qua phép đo này.
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";
import { asOldEngine, flattenCss, oldEnginePass } from "../src/oldengine.js";
import { TV_ARGS } from "../src/tv.js";
import { cell, checkMany, own, root } from "./gate.js";

describe("tv-engine", () => {
  it("reports a page whose colors live in oklch() variables; fallbacks in @supports, @import, shadow roots and insertRule count", async () => {
    const { out, of } = await checkMany(["tv-may-cu-sai", "tv-may-cu-dung", "tv-may-cu-nhap-sai"], "--profile", "tv", "--no-hover", "--no-density");
    const [bad, ...more] = of("tv-may-cu-sai", "tv-engine");
    expect(more).toEqual([]);
    expect(bad).toMatch(/tv-engine,(html|body),/);
    expect(bad).toMatch(/fill\(s\) turn transparent \([^)]*button/);
    expect(bad).toMatch(/shape\(s\) turn black or vanish \(rect\)/);
    expect(of("tv-may-cu-dung", "tv-engine")).toEqual([]);
    // Màu hỏng nằm trong tệp mà <style> nhập vào: đổi mỗi chữ của <style> thì trang này từng "đạt".
    expect(of("tv-may-cu-nhap-sai", "tv-engine").join("\n")).toMatch(/fill\(s\) turn transparent \([^)]*lich/);
    expect(cell(out, "tv-engine")).toBe("2 soft");
  }, 240_000);

  it("reads @import as a browser does: from the top only, inside its layer, supports() and media, never from a comment", async () => {
    const files: Record<string, string> = {
      "https://a.test/css/b.css": '@import "sau/c.css";.b{background:url(nen.png)}',
      "https://a.test/css/sau/c.css": ".c{background:url('#g')}",
      "https://f.test/css2?family=Be+Vietnam+Pro:wght@400;700&display=swap": "@font-face{src:url(https://f.test/a.woff2)}",
    };
    const asked: string[] = [];
    const flat = async (css: string): Promise<string> => (await flattenCss(css, "https://a.test/css/trang.css", async (u) => (asked.push(u), files[u]))).replace(/\s*\n\s*/g, "");
    const b = ".c{background:url('#g')}.b{background:url(https://a.test/css/nen.png)}";
    expect(await flat('@charset "utf-8";@layer goc, mau;@import "b.css";.a{color:red}')).toBe(`@layer goc, mau;${b}.a{color:red}`);
    expect(await flat("@import url('b.css') layer(khung.mau) supports(display: grid) screen and (min-width: 40em);")).toBe(`@media screen and (min-width: 40em) {@supports (display: grid) {@layer khung.mau {${b}}}}`);
    expect(await flat('@import url("https://f.test/css2?family=Be+Vietnam+Pro:wght@400;700&display=swap");.a{color:red}')).toBe("@font-face{src:url(https://f.test/a.woff2)}.a{color:red}");
    asked.length = 0;
    expect(await flat('/* @import "x.css"; */.a::before{content:"/*"}@import "b.css";')).toBe('.a::before{content:"/*"}@import "b.css";');
    expect(asked).toEqual([]);
    // Tệp không có trên máy chủ: trình duyệt bỏ qua, phần còn lại vẫn đọc.
    expect(await flat('@import "mat.css";.a{color:red}')).toBe(".a{color:red}");
  });

  it("renames the functions the way an engine without them reads the sheet, and nothing else", () => {
    expect(asOldEngine("a{color:oklch(0.5 0.1 20);background:color-mix(in oklab,red,blue)}")).toBe("a{color:dk-cu-oklch(0.5 0.1 20);background:dk-cu-color-mix(in oklab,red,blue)}");
    expect(asOldEngine("@supports not (color: oklch(0 0 0)){a{color:rgb(from red r g b / 50%)}}")).toBe("@supports not (color: dk-cu-oklch(0 0 0)){a{color:dk-cu-rgb(from red r g b / 50%)}}");
    expect(asOldEngine("a{background:linear-gradient(to right in oklab,#fde047,#fb923c),image-set(url(a.png) 1x)}")).toBe("a{background:dk-cu-linear-gradient(to right in oklab,#fde047,#fb923c),dk-cu-image-set(url(a.png) 1x)}");
    const same = "@media (color){.color{--my-color:rgb(1 2 3);color:var(--color)}} .a:not(.lab){color:#fff;background:-webkit-image-set(url(in.png) 1x),repeating-linear-gradient(to right,#fff,#000)}";
    expect(asOldEngine(same)).toBe(same);
  });
});

describe("the kit's own blocks on a 2024 TV", () => {
  let browser: Browser;
  let server: Awaited<ReturnType<typeof startServer>>;
  beforeAll(async () => {
    ({ browser } = await launchBrowser(process.env, "chromium", TV_ARGS));
    server = await startServer(root);
  });
  afterAll(async () => {
    await browser.close();
    server.server.close();
  });
  it("keep their colors: every HTML block, every direction, light and dark, a theme written in oklch()", async () => {
    const blocks = readdirSync(join(root, "blocks", "html")).filter((f) => f.endsWith(".html"));
    const pages = [
      ...blocks.map((f) => `${f}?dk=kinh&theme=light`),
      ...["dem", "giay", "dam", "kinh", "net", "vui"].flatMap((dk) => ["light", "dark"].map((t) => `nha-minh.html?dk=${dk}&theme=${t}`)),
      "chon-mau.html?dk=dem&chu-de=neon&theme=dark", "bieu-do.html?dk=net&theme=dark", "gio-hang.html?dk=dam&theme=dark",
    ];
    const bad: string[] = [];
    let next = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (next < pages.length) {
        const p = pages[next++]!;
        for (const f of await oldEnginePass(browser, `${server.origin}/blocks/html/${p}`, { w: 1280, h: 720 }, new Map())) bad.push(`${p}: ${f.where} ${f.detail}`);
      }
    }));
    expect(bad).toEqual([]);
  }, 240_000);

  it("a gradient, an SVG attribute and a style inside a shadow root can be lost too; a color that an animation leaves behind is not (27/12/2026)", async () => {
    const d = own("tv-mau");
    const O = "oklch(0.45 0.2 264)";
    const page = (name: string, css: string, inner: string): void => writeFileSync(join(d, `${name}.html`), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Màu</title><style>body{margin:0;font:20px/1.5 system-ui;color:#111;background:#fff}.khong-co{color:${O}}${css}</style></head><body><main><h1>Tiệm bánh</h1>${inner}</main></body></html>`);
    const hero = '<section class="hero"><p>Bánh ra lò lúc năm giờ</p></section>';
    page("chuyen-mau", `.hero{color:#fff;padding:40px;background:linear-gradient(90deg,${O},oklch(0.4 0.2 300))}`, hero);
    page("svg", "", `<svg width="200" height="80" viewBox="0 0 200 80"><rect width="200" height="80" fill="${O}"/></svg>`);
    page("trong-bong", "", `<div id="vo"></div><script>vo.attachShadow({mode:"open"}).innerHTML='<p style="background:${O};color:#fff">Mở cửa</p>'</script>`);
    page("hien-dan", `.hero{opacity:0;color:#fff;background:${O};animation:hien .3s forwards}@keyframes hien{to{opacity:1}}`, hero);
    // Chuyển màu phớt để trang trí, chuyển màu có màu phẳng đứng dưới, và nút nhận màu từ một hiệu ứng viết bằng mã màu cũ: TV vẫn đọc được.
    page("phot", ".hero{background:linear-gradient(oklch(0.99 0.005 264),oklch(0.97 0.01 264))}", hero);
    page("co-lui", `.hero{color:#fff;background-color:#1d4ed8;background-image:linear-gradient(90deg,${O},oklch(0.4 0.2 300))}`, hero);
    page("hieu-ung", ".hero{animation:to .3s forwards}@keyframes to{to{background:#1d4ed8;color:#fff}}", hero);
    const seen = async (name: string): Promise<string> => (await oldEnginePass(browser, `${server.origin}/.design-kit/test/tv-mau/${name}.html`, { w: 1280, h: 720 }, new Map())).map((f) => f.detail).join();
    for (const [name, want] of [["chuyen-mau", /fill\(s\) turn transparent \(section\.hero\)/], ["svg", /shape\(s\) turn black or vanish \(rect\)/], ["trong-bong", /fill\(s\) turn transparent \(p\)/], ["hien-dan", /fill\(s\) turn transparent \(section\.hero\)/]] as const) expect([name, await seen(name)]).toEqual([name, expect.stringMatching(want)]);
    for (const name of ["phot", "co-lui", "hieu-ung"]) expect([name, await seen(name)]).toEqual([name, ""]);
  }, 120_000);

  it("so can a gradient mixed in oklab, a focus ring, a field's border, a layer in ::before, nested rules and image-set(); a page that asks CSS.supports gets its own fallback (27/12/2026)", async () => {
    const d = own("tv-mat");
    const O = "oklch(0.95 0.05 90)";
    const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    const page = (name: string, css: string, inner: string): void => writeFileSync(join(d, `${name}.html`), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phim</title><style>body{margin:0;font:20px/1.5 system-ui;color:#f8fafc;background:#0b1120}.b{display:inline-block;padding:16px;color:#111}${css}</style></head><body><main><h1>Phim tối nay</h1>${inner}</main></body></html>`);
    const nut = '<a class="b" href="#xem">Xem ngay</a>';
    const the = '<section class="the"><p>Tập mới lúc tám giờ</p></section>';
    const o = '<label for="q">Tên phim</label><input id="q">';
    // Mỗi trang mất một thứ; trang cùng tên có "-dung" viết sẵn đường lùi.
    page("tron", ".b{background:linear-gradient(to right in oklab,#fde047,#fb923c)}", nut);
    page("tron-dung", ".b{background:linear-gradient(to right,#fde047,#fb923c);background:linear-gradient(to right in oklab,#fde047,#fb923c)}", nut);
    page("vong", `.b{background:#fde047;outline:none}.b:focus-visible{outline:6px solid ${O}}`, nut);
    page("vong-dung", `.b{background:#fde047;outline:none}.b:focus-visible{outline:6px solid #fff;outline-color:${O}}`, nut);
    page("vien", "input{color:inherit;background:none;border:0}#q{border:3px solid color-mix(in oklab,#fff 70%,transparent)}", o);
    page("vien-dung", "input{color:inherit;background:none;border:0}#q{border:3px solid #aaa;border-color:color-mix(in oklab,#fff 70%,transparent)}", o);
    // Ô tự nhận focus lúc mở trang: viền đậm của lúc có focus không phải là thứ máy cũ làm mất.
    page("tu-focus-dung", `#q{color:inherit;background:none;border:2px solid #161c2b}#q:focus{border-color:#fde047}.khong-co{color:${O}}`, o.replace("<input", "<input autofocus"));
    page("lop", `.the{position:relative}.the p{position:relative;color:#111}.the::before{content:"";position:absolute;inset:0;background:${O}}`, the);
    page("lop-dung", `.the{position:relative}.the p{position:relative;color:#111}.the::before{content:"";position:absolute;inset:0;background:#fef3c7;background:${O}}`, the);
    page("long", ".the{p{color:#111;background:#fef9c3}}", the);
    page("long-dung", ".the{padding:0;p{letter-spacing:0}}.the p{color:#111;background:#fef9c3}", the);
    page("anh", `.the{height:200px;background:image-set(url("${PNG}") 1x) 0 0/cover}`, the);
    page("anh-dung", `.the{height:200px;background:url("${PNG}") 0 0/cover;background-image:image-set(url("${PNG}") 1x)}`, the);
    page("hoi-may-dung", `.b{background:${O}}.cu .b{background:#fde047}`, `${nut}<script>if (!CSS.supports("color", "oklch(0 0 0)")) document.documentElement.classList.add("cu")</script>`);
    const seen = async (name: string): Promise<string> => (await oldEnginePass(browser, `${server.origin}/.design-kit/test/tv-mat/${name}.html`, { w: 1280, h: 720 }, new Map())).map((f) => f.detail.split("nested rules): ")[1]).join();
    for (const [name, want] of [
      ["tron", /^1 fill\(s\) turn transparent \(a\.b\)/], ["vong", /^1 control\(s\) lose their focus ring[^(]*\(a\.b\)/], ["vien", /^1 control border\(s\) vanish \(input#q\)/],
      ["lop", /fill\(s\) turn transparent \(section\.the::before\)/], ["long", /fill\(s\) turn transparent \(p\).*write nested rules flat/], ["anh", /fill\(s\) turn transparent \(section\.the\).*put a plain url\(\) line before image-set\(\)/],
    ] as const) {
      expect([name, await seen(name)]).toEqual([name, expect.stringMatching(want)]);
      expect([name, await seen(`${name}-dung`)]).toEqual([name, ""]);
    }
    for (const name of ["hoi-may-dung", "tu-focus-dung"]) expect([name, await seen(name)]).toEqual([name, ""]);
  }, 120_000);

  /** Mở khối như trình duyệt chưa có các hàm màu mới đọc nó, ngay từ lần vẽ đầu. */
  const asOld = async <T>(path: string, fn: (page: Page) => Promise<T>): Promise<T> => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });
    try {
      await page.route(/\.(?:css|html)(?:\?|$)/, async (r) => {
        const response = await r.fetch();
        await r.fulfill({ response, body: asOldEngine(await response.text()) });
      });
      await page.goto(`${server.origin}/blocks/html/${path}`);
      return await fn(page);
    } finally {
      await page.close();
    }
  };
  // `tv-engine` chỉ thấy màu mất hẳn. Màu lùi mà trùng nhau, hay sai vai trò, thì phải đo riêng.
  it("stay readable there too: the first three lines of a chart differ in color, white porcelain stays white in the dark (27/12/2026)", async () => {
    const lib = (await import("../scripts/themes-lib.mjs" as string)) as { dE(a: string, b: string): number; wcag(a: string, b: string): number };
    const close: string[] = [];
    for (const dk of ["dem", "giay", "dam", "kinh", "net", "vui"]) for (const theme of ["light", "dark"]) {
      const lines = await asOld(`bieu-do.html?dk=${dk}&theme=${theme}`, (page) => page.evaluate(() => {
        const rgb = (c: string): number[] => c.match(/[\d.]+/g)!.slice(0, 3).map(Number);
        const line = document.querySelector(".bd .duong.s1")!;
        const under = rgb(getComputedStyle(line.closest(".surface")!).backgroundColor);
        return ["s1", "s2", "s3"].map((s) => {
          const cs = getComputedStyle(document.querySelector(`.bd .duong.${s}`)!), a = Number(cs.strokeOpacity);
          return `#${rgb(cs.stroke).map((v, i) => Math.round(v * a + under[i]! * (1 - a)).toString(16).padStart(2, "0")).join("")}`;
        });
      }));
      for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) if (lib.dE(lines[a]!, lines[b]!) < 0.1) close.push(`${dk} ${theme}: ${lines[a]} ${lines[b]}`);
    }
    expect(close).toEqual([]);
    const men = await asOld("gio-hang.html?dk=dem&theme=dark", (page) => page.evaluate(() => getComputedStyle(document.querySelector(".anh .men")!).fill.match(/\d+/g)!.slice(0, 3).map(Number)));
    expect(Math.min(...men)).toBeGreaterThan(180);
  }, 120_000);
});
