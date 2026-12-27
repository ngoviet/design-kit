// Trang trắng, trang đến muộn, và trang mở như một tệp (pane của app Claude): thứ làm mọi phép đo khác "đạt" vì không có gì để đo.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isFontSheet, tagAttrs } from "../src/commands/inline.js";
import { pageWeight, paneUrl, weightDetail } from "../src/standalone.js";
import { FAST, root, run } from "./gate.js";

describe("inline", () => {
  const tmp = join(root, ".design-kit", "test");
  mkdirSync(tmp, { recursive: true });

  it("tells a font stylesheet from one with rules", () => {
    expect(isFontSheet(readFileSync(join(root, "tokens", "fonts-local.css"), "utf8"))).toBe(true);
    // Google Fonts: URL có dấu ; bên trong
    expect(isFontSheet(readFileSync(join(root, "tokens", "fonts.css"), "utf8"))).toBe(true);
    expect(isFontSheet(readFileSync(join(root, "tokens", "core.css"), "utf8"))).toBe(false);
    expect(isFontSheet('@import url("base.css"); @font-face { font-family: X; src: url(x.woff2) }')).toBe(false);
    expect(isFontSheet("/* rỗng */")).toBe(false);
  });

  it("reads tag attributes with or without quotes", () => {
    const a = tagAttrs(`<link rel=stylesheet href="../a b.css" media='print' disabled>`);
    expect(a.get("rel")).toBe("stylesheet");
    expect(a.get("href")).toBe("../a b.css");
    expect(a.get("media")).toBe("print");
    expect(a.has("disabled")).toBe(true);
  });

  it("puts relative stylesheets into the page in place, keeps font links, and a second run changes nothing", async () => {
    const first = await run(["inline", "test/fixtures/tot.html", "--ra", ".design-kit/test/tot-gop.html"]);
    expect(first.out).toContain('status: "inlined 2 stylesheets, kept 1 font link"');
    const html = readFileSync(join(tmp, "tot-gop.html"), "utf8");
    expect(html).toContain('<style data-dk-inline="../../tokens/core.css">');
    expect(html).toContain('<style data-dk-inline="../../tokens/dem.css">');
    expect(html).not.toContain('href="../../tokens/core.css"');
    expect(html).toContain('<link rel="stylesheet" href="../../tokens/fonts-local.css">');
    // Thứ tự cascade giữ nguyên: token đứng trước <style> của trang
    expect(html.indexOf('data-dk-inline="../../tokens/dem.css"')).toBeLessThan(html.indexOf("body { margin: 0"));
    const again = await run(["inline", ".design-kit/test/tot-gop.html"]);
    expect(again.out).toContain("nothing to inline");
    expect(again.out).toContain("nothing written: no change");
  });

  it("rewrites url() in a nested @import once, relative to the page", async () => {
    const d = join(tmp, "long-nhau");
    mkdirSync(join(d, "css", "sub"), { recursive: true });
    writeFileSync(join(d, "page.html"), '<!doctype html><html lang="vi"><head><link rel="stylesheet" href="css/main.css"></head><body><p>x</p></body></html>');
    writeFileSync(join(d, "css", "main.css"), '@import "sub/a.css";\nbody { background: url(nen.png); }');
    writeFileSync(join(d, "css", "sub", "a.css"), "p { background: url(img.png); }");
    await run(["inline", ".design-kit/test/long-nhau/page.html"]);
    const html = readFileSync(join(d, "page.html"), "utf8");
    expect(html).toContain('url("css/sub/img.png")');
    expect(html).toContain('url("css/nen.png")');
    expect(html).not.toContain("css/css/");
  });

  it("written to another folder, icon and manifest links follow the page (26/12/2026)", async () => {
    const d = join(tmp, "ra-cho-khac");
    mkdirSync(join(d, "css"), { recursive: true });
    writeFileSync(join(d, "page.html"), '<!doctype html><html lang="vi"><head><link rel="icon" href="hinh/icon.svg"><link rel="manifest" href="/app.webmanifest"><link rel="modulepreload" href="js/a.js?v=2"><link rel="preconnect" href="https://f.test"><link rel="stylesheet" href="css/a.css"></head><body><p>x</p></body></html>');
    writeFileSync(join(d, "css", "a.css"), "p { color: red }");
    await run(["inline", ".design-kit/test/ra-cho-khac/page.html", "--ra", ".design-kit/test/ra-cho-khac/gop/page.html"]);
    const html = readFileSync(join(d, "gop", "page.html"), "utf8");
    expect(html).toContain('<link rel="icon" href="../hinh/icon.svg">');
    expect(html).toContain('<link rel="modulepreload" href="../js/a.js?v=2">');
    expect(html).toContain('<link rel="preconnect" href="https://f.test">');
    expect(html).not.toContain('href="/app.webmanifest"');
    expect(html).toContain("p { color: red }");
  });

  it("refuses a file that is not a page", async () => {
    const { out, code } = await run(["inline", "tokens/core.css", "--dry-run"]);
    expect(out).toContain("not an .html file");
    expect(code).toBe(2);
  });

  it("encodes the page the way the app's browser pane does and counts base64 fonts", () => {
    expect(paneUrl("<p>Việt</p>")).toBe("data:text/html;charset=utf-8,%3Cp%3EVi%E1%BB%87t%3C%2Fp%3E");
    const w = pageWeight(`<style>@font-face{src:url(data:font/woff2;base64,${"A".repeat(2048)})}</style>`);
    expect(w.fontBytes).toBeGreaterThan(2048);
  });

  it("weighs a page against the pane's 512 KiB limit (measured: 524,288 bytes open, 524,289 do not)", () => {
    expect(weightDetail(400 * 1024, 0)).toBeUndefined();
    expect(weightDetail(450 * 1024, 0)).toMatch(/^450 KB: close to the 512 KiB limit/);
    expect(weightDetail(512 * 1024, 0)).toMatch(/close to/);
    expect(weightDetail(512 * 1024 + 1, 300 * 1024)).toMatch(/^512 KB, 300 KB of it base64 fonts: over 512 KiB .* does not open the file at all/);
  });
});

describe("blank, late and standalone pages", () => {
  it("a blank page fails instead of passing with nothing to measure", async () => {
    const { out, code } = await run(["check", "test/fixtures/trong.html", ...FAST, "--strict", "--full"]);
    expect(out).toContain("fail: 1 of 1");
    expect(out).toMatch(/hard,render,page,"?nothing visible/);
    expect(out).toContain("the-mang");
    expect(out).toMatch(/hard,errors,page,"?uncaught Error: cấu hình hỏng/);
    expect(out).toMatch(/hard,errors,page,"?script failed to load: .*khong-co-tep-nay\.js \(HTTP 404\)/);
    expect(code).toBe(1);
  }, 120_000);

  it("text inside a parent with opacity 0 does not count as visible", async () => {
    const { out, code } = await run(["check", "test/fixtures/an-cha.html", ...FAST, "--strict", "--full"]);
    expect(out).toContain("fail: 1 of 1");
    expect(out).toMatch(/hard,render,page,"?nothing visible/);
    expect(code).toBe(1);
  }, 120_000);

  it("a defined component drawing through a closed shadow root is not a blank page", async () => {
    const { out } = await run(["check", "test/fixtures/bong-dong.html", ...FAST, "--full"]);
    expect(out).not.toContain("nothing visible");
    expect(out).not.toMatch(/(hard|soft),render,/);
  }, 120_000);

  it("a defined light-DOM shell that rendered nothing is still a blank page", async () => {
    const { out, code } = await run(["check", "test/fixtures/vo-rong.html", ...FAST, "--strict", "--full"]);
    expect(out).toContain("fail: 1 of 1");
    expect(out).toMatch(/hard,render,page,"?nothing visible/);
    expect(code).toBe(1);
  }, 120_000);

  it("an unregistered tag with light-DOM children is a note, not a render finding", async () => {
    const { out } = await run(["check", "test/fixtures/goc-app.html", ...FAST, "--full"]);
    expect(out).not.toMatch(/(hard|soft),render,/);
    expect(out).toMatch(/not registered as custom elements .*: app-root/);
  }, 120_000);

  it("waits for content that arrives after the network is idle, then measures it", async () => {
    const { out } = await run(["check", "test/fixtures/cham.html", ...FAST, "--full"]);
    expect(out).toMatch(/text-min,.*p#nho.*10\.0px/);
    expect(out).not.toContain("nothing visible");
    expect(out).toMatch(/content appeared \d+ ms after the network went idle/);
    // Bản data: URL cũng đợi nội dung đến muộn: không báo nhầm "shows nothing" (19/11/2026).
    expect(out).not.toMatch(/standalone,.*shows nothing/);
  }, 120_000);

  it("standalone: a page that links its CSS by path loses it when opened as a file", async () => {
    const { out, code } = await run(["check", "test/fixtures/tot.html", ...FAST, "--strict", "--full"]);
    expect(out).toContain("standalone,soft,1 soft");
    expect(out).toContain('soft,standalone,"data: URL"');
    expect(out).toContain("loses 2 stylesheets (../../tokens/core.css, ../../tokens/dem.css); tokens --accent");
    expect(out).toContain("design-kit inline <page>");
    // Mềm: không chặn "xong"
    expect(code).toBeUndefined();
  }, 120_000);

  it("standalone: the same page after inline keeps its tokens", async () => {
    await run(["inline", "test/fixtures/tot.html", "--ra", ".design-kit/test/tot-gop.html"]);
    const { out } = await run(["check", ".design-kit/test/tot-gop.html", ...FAST, "--full"]);
    expect(out).not.toContain('standalone,"data: URL"');
    if (process.platform === "win32") expect(out).toContain("standalone,soft,ok");
  }, 120_000);

  // Georgia và Times New Roman là font của Windows: trên Linux (CI) không tái hiện được.
  it.skipIf(process.platform !== "win32")("standalone: a fallback font without Vietnamese letters is named", async () => {
    const { out } = await run(["check", "test/fixtures/du-phong.html", ...FAST, "--full"]);
    expect(out).toMatch(/soft,standalone,"p#than .*come from Times New Roman while the letters around them use Georgia/);
  }, 120_000);

  it("standalone: a page too heavy for the app's browser pane, and --no-standalone skips it", async () => {
    // .design-kit/test/ cũng sâu hai cấp như test/fixtures/: ../../tokens vẫn trỏ đúng.
    const tot = readFileSync(join(root, "test", "fixtures", "tot.html"), "utf8");
    writeFileSync(join(root, ".design-kit", "test", "nang.html"), tot.replace("</body>", `<!-- ${"x".repeat(600 * 1024)} -->\n</body>`));
    const heavy = await run(["check", ".design-kit/test/nang.html", ...FAST, "--full"]);
    expect(heavy.out).toMatch(/soft,standalone,file,"60\d KB: over 512 KiB \(524,288 bytes\) the Claude app's browser pane does not open the file at all/);
    const skip = await run(["check", ".design-kit/test/nang.html", ...FAST, "--no-standalone"]);
    expect(skip.out).toContain("standalone,soft,skipped");
  }, 120_000);
});
