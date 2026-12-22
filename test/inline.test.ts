// Hồi quy của lệnh inline (soát 25/11/2026): mỗi ca dựng một thư mục tạm, chạy lệnh thật, đọc lại trang đã ghi.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { main } from "../src/cli.js";

const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

function site(files: Record<string, string>): string {
  const d = mkdtempSync(join(tmpdir(), "dk-inline-"));
  made.push(d);
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(d, name)), { recursive: true });
    writeFileSync(join(d, name), body);
  }
  return d;
}
async function inline(cwd: string, ...args: string[]): Promise<{ out: string; code: number | undefined }> {
  let out = "";
  const prev = process.exitCode;
  process.exitCode = undefined;
  await main({ argv: ["inline", ...args], stdout: { write: (c: string) => (out += c) }, runtime: { env: process.env, home: "", cwd } });
  const code = process.exitCode as number | undefined;
  process.exitCode = prev;
  return { out, code };
}
const page = (head: string): string => "<!doctype html><html lang=\"vi\"><head><title>t</title>" + head + "</head><body><p>Đoạn</p></body></html>";
const read = (d: string, f: string): string => readFileSync(join(d, f), "utf8");
/** Các luật trong khối <style> thứ n, bỏ chú thích. */
const styleBody = (html: string, n = 0): string => [...html.matchAll(/<style\b(?:"[^"]*"|[^>"])*>([\s\S]*?)<\/style>/g)][n]![1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim();

describe("inline: tags", () => {
  it("reads a quoted > inside an attribute as part of the tag, and keeps the media condition", async () => {
    const d = site({ "page.html": page('<link rel="stylesheet" href="a.css" media="(width >= 600px)"><link rel="stylesheet" href="b.css" media="(width &gt;= 700px)">'), "a.css": "p{color:red}", "b.css": "p{color:blue}" });
    await inline(d, "page.html", "--ra", "out.html");
    const html = read(d, "out.html");
    expect(html).toContain('<style data-dk-inline="a.css" media="(width >= 600px)">\np{color:red}\n</style><style');
    expect(html).toContain('media="(width &gt;= 700px)">\np{color:blue}');
  });
  it("the same for the page's own <style media>", async () => {
    const d = site({ "page.html": page('<style media="(width >= 600px)">@import "a.css";</style>'), "a.css": "p{color:red}" });
    await inline(d, "page.html");
    expect(read(d, "page.html")).toContain('<style media="(width >= 600px)">\n/* ---- @import a.css ---- */\np{color:red}');
  });
  it("leaves a <link> inside a script string alone", async () => {
    const js = "<script>var s = '<link rel=\"stylesheet\" href=\"a.css\">';</script>";
    const d = site({ "page.html": page('<link rel="stylesheet" href="a.css">' + js), "a.css": "p{color:red}" });
    await inline(d, "page.html", "--ra", "out.html");
    expect(read(d, "out.html")).toContain(js);
    expect(read(d, "out.html").split("p{color:red}")).toHaveLength(2);
  });
  it("leaves an alternate stylesheet as a link (it is off until the reader picks it), rebased for --ra", async () => {
    const link = '<link rel="alternate stylesheet" title="Tối" href="dark.css">';
    const d = site({ "page.html": page('<link rel="stylesheet" href="a.css">' + link), "a.css": "p{color:red}", "dark.css": "body{background:#000}" });
    await inline(d, "page.html", "--ra", "out.html");
    expect(read(d, "out.html")).toContain(link);
    expect(read(d, "out.html")).not.toContain("#000");
    await inline(d, "page.html", "--ra", "sub/out.html");
    expect(read(d, "sub/out.html")).toContain('href="../dark.css"');
  });
  it("a href that is not valid percent-encoding is read as it is", async () => {
    const d = site({ "page.html": page('<link rel="stylesheet" href="100%.css"><link rel="stylesheet" href="a%20b.css">'), "100%.css": "p{color:red}", "a b.css": "p{color:blue}" });
    const { out, code } = await inline(d, "page.html");
    expect(code).toBeUndefined();
    expect(out).toContain("inlined 2 stylesheets");
    expect(read(d, "page.html")).toContain("p{color:red}");
  });
});

describe("inline: @import", () => {
  it("leaves a commented-out @import inside its comment", async () => {
    const d = site({
      "page.html": page('<link rel="stylesheet" href="main.css"><style>/* @import "old.css"; */ i{color:red}</style>'),
      "main.css": '/* @import "old.css"; */\np{color:red}\n/* @import "gone.css"; */\nb{content:"/*"}h1{background:url(x.png)}/* hết */',
      "old.css": "p{background:yellow}",
      "sub/co-san.txt": "",
    });
    const { out } = await inline(d, "page.html", "--ra", "sub/out.html");
    const html = read(d, "sub/out.html");
    expect(html).not.toContain("yellow");
    expect(html).toContain('/* @import "old.css"; */\np{color:red}\n/* @import "gone.css"; */');
    // Dấu "/*" trong chuỗi không mở chú thích: url() phía sau vẫn được viết lại.
    expect(html).toContain('url("../x.png")');
    expect(out).not.toContain("left as is");
    expect(out).toContain("inlined 1 stylesheet");
  });
  it("a comment between @import and its semicolon is not a condition", async () => {
    const d = site({ "page.html": page('<link rel="stylesheet" href="main.css">'), "main.css": '@import "a.css" /* nền; màu */;\nb{color:blue}', "a.css": "p{color:red}" });
    const { out } = await inline(d, "page.html");
    expect(styleBody(read(d, "page.html"))).toBe("p{color:red}\n\nb{color:blue}");
    expect(out).not.toContain("left as is");
  });
  it("moves an absolute @import of a nested file before every rule, and keeps it in its own <style>", async () => {
    const d = site({
      "page.html": page('<link rel="stylesheet" href="main.css"><link rel="stylesheet" href="two.css">'),
      "main.css": '@import "a.css"; @import "b.css";',
      "a.css": "p{color:red}",
      "b.css": '@import url("https://fonts.googleapis.com/css2?family=Lora:wght@400;700");\nh1{font-family:Lora,serif}',
      "two.css": "i{color:blue}",
    });
    await inline(d, "page.html");
    const html = read(d, "page.html");
    expect(styleBody(html)).toMatch(/^@import url\("https:\/\/fonts\.googleapis\.com\/css2\?family=Lora:wght@400;700"\);\s+p\{color:red\}\s+h1\{/);
    expect(styleBody(html, 1)).toBe("i{color:blue}");
    expect(html.match(/@import url/g)).toHaveLength(1);
  });
  it("counts only the imports it merged; nothing merged means nothing written", async () => {
    // Tệp có điều kiện mà bên trong gọi @import tuyệt đối thì không gộp được: @import không đứng được trong @media.
    for (const css of ['@import "missing.css";', '@import "x.css" screen;']) {
      const d = site({ "page.html": page("<style>p{color:red}</style><style>" + css + "\np{color:red}</style>"), "x.css": '@import url("https://fonts.googleapis.com/css2?family=Lora");\nh1{color:blue}' });
      const before = read(d, "page.html");
      const { out } = await inline(d, "page.html");
      expect(out).toContain("nothing to inline");
      expect(out).toContain("left as is");
      expect(out).toContain("nothing written: no change");
      expect(read(d, "page.html")).toBe(before);
    }
  });
  it("merges a page's own @import once and says so", async () => {
    const d = site({ "page.html": page('<style>@import "x.css"; @import "missing.css";</style>'), "x.css": "h1{color:blue}" });
    const { out } = await inline(d, "page.html");
    expect(out).toContain("inlined 1 stylesheet");
    expect(read(d, "page.html")).toContain("h1{color:blue}");
    expect((await inline(d, "page.html")).out).toContain("nothing to inline");
  });
});

describe("inline: --ra", () => {
  it("creates the folder", async () => {
    const d = site({ "page.html": page('<link rel="stylesheet" href="a.css">'), "a.css": "p{color:red}" });
    const { out, code } = await inline(d, "page.html", "--ra", "build/moi/report.html");
    expect(out).not.toContain("UNKNOWN");
    expect(code).toBeUndefined();
    expect(read(d, "build/moi/report.html")).toContain("p{color:red}");
    // Chạy thử không tạo gì.
    await inline(d, "page.html", "--ra", "thu/report.html", "--dry-run");
    expect(existsSync(join(d, "thu"))).toBe(false);
  });
  it("rebases url() once in fresh blocks and again when an inlined page moves to another folder", async () => {
    const d = site({ "page.html": page('<link rel="stylesheet" href="css/a.css"><style>i{background:url(css/i.png)}</style>'), "css/a.css": "body{background:url(img/bg.png)}", "css/img/bg.png": "", "sub/co-san.txt": "" });
    await inline(d, "page.html", "--ra", "sub/fresh.html");
    expect(read(d, "sub/fresh.html")).toContain('url("../css/img/bg.png")');
    await inline(d, "page.html", "--ra", "one.html");
    expect(read(d, "one.html")).toContain('url("css/img/bg.png")');
    await inline(d, "one.html", "--ra", "sub/two.html");
    expect(read(d, "sub/two.html")).toContain('url("../css/img/bg.png")');
    expect(read(d, "sub/two.html")).toContain('url("../css/i.png")');
    expect(read(d, "sub/two.html")).toContain('data-dk-inline="css/a.css"');
  });
});

describe("inline: conditions, late sheets, image-set, encoding (22/12/2026)", () => {
  it("puts a conditional @import in its place as @media, @supports or @layer", async () => {
    const d = site({
      "page.html": page('<link rel="stylesheet" href="css/main.css">'),
      "css/main.css": '/* thứ tự lớp */\n@layer nen, khoi;\n@import "nen.css";\n@import "hep.css" screen and (max-width: 600px);\n@import url("in.css") print;\n@import "nut.css" layer(khoi);\n@import "a.css" layer;\n@import "b.css" layer(nen) supports(display: grid) screen;\n@import "c.css" supports((width: 1dvh) or (not (width: 1cqi)));\np{color:red}',
      "css/nen.css": ".goi{display:grid}",
      "css/hep.css": '@import "sau.css" (orientation: portrait);\n.goi{display:block;background:url(i.png)}',
      "css/sau.css": "i{color:red}",
      "css/in.css": "nav{display:none}",
      "css/nut.css": "a{color:#fff}",
      "css/a.css": "b{color:red}",
      "css/b.css": "u{color:red}",
      "css/c.css": "s{color:red}",
    });
    const { out } = await inline(d, "page.html");
    expect(out).not.toContain("left as is");
    expect(styleBody(read(d, "page.html")).replace(/\s+/g, " ")).toBe(
      "@layer nen, khoi; .goi{display:grid} @media screen and (max-width: 600px) { @media (orientation: portrait) { i{color:red} } .goi{display:block;background:url(\"css/i.png\")} } " +
        "@media print { nav{display:none} } @layer khoi { a{color:#fff} } @layer { b{color:red} } @layer nen { @supports (display: grid) { @media screen { u{color:red} } } } " +
        "@supports (width: 1dvh) or (not (width: 1cqi)) { s{color:red} } p{color:red}",
    );
  });
  it("leaves a conditional file that needs an absolute @import as it is, and says so once", async () => {
    const d = site({ "page.html": page('<link rel="stylesheet" href="css/main.css">'), "css/main.css": '@import "x.css" screen;\np{color:red}', "css/x.css": '@import "y.css";\n@import url("https://fonts.googleapis.com/css2?family=Lora");\nh1{color:blue}', "css/y.css": '@import "mat.css";' });
    const { out } = await inline(d, "page.html");
    expect(styleBody(read(d, "page.html"))).toBe('@import "css/x.css" screen;\np{color:red}');
    expect(out).toContain("has a condition (screen)");
    expect(out).toContain("warnings[1]");
  });
  it("an @import after other rules stays dead, as in the browser", async () => {
    const d = site({ "page.html": page('<link rel="stylesheet" href="a.css">'), "a.css": '@import "b.css";\n.nut{color:blue}\n@import "muon.css";\n@import url("https://fonts.googleapis.com/css2?family=Lora");', "b.css": "p{color:red}", "muon.css": ".nut{color:red}" });
    const { out } = await inline(d, "page.html");
    expect(styleBody(read(d, "page.html"))).toMatch(/^p\{color:red\}\s+\.nut\{color:blue\}\s+@import "muon\.css";\s+@import url/);
    expect(out).toContain("@import muon.css left as is: it comes after other rules");
  });
  it("a sheet that loads without blocking gets the media it ends up with; <noscript> stays", async () => {
    const no = '<noscript><link rel="stylesheet" href="css/a.css"></noscript>';
    const d = site({
      "page.html": page(`<link rel="stylesheet" href="css/a.css" media="print" onload="this.media='all'">${no}<link rel="stylesheet" href="css/in.css" media="print"><link rel="stylesheet" href="css/b.css" media="print" onload="this.onload=null;this.media='(width > 30rem)'"><link rel="stylesheet" href="css/c.css" media="print" onload="this.removeAttribute('media')">`),
      "pre.html": page(`<link rel="preload" as="style" href="css/a.css" onload="this.onload=null;this.rel='stylesheet'">${no}<link rel="preload" as="style" href="css/b.css">`),
      "css/a.css": "p{color:red}", "css/b.css": "p{color:blue}", "css/c.css": "p{margin:0}", "css/in.css": "nav{display:none}",
    });
    const { out } = await inline(d, "page.html", "--ra", "ra/out.html");
    const html = read(d, "ra/out.html");
    expect(out).toContain("inlined 4 stylesheets");
    expect(html).toContain('<style data-dk-inline="css/a.css">\np{color:red}');
    expect(html).toContain('<style data-dk-inline="css/in.css" media="print">');
    expect(html).toContain('<style data-dk-inline="css/b.css" media="(width > 30rem)">');
    expect(html).toContain('<style data-dk-inline="css/c.css">');
    expect(html).toContain('<noscript><link rel="stylesheet" href="../css/a.css"></noscript>');
    expect((await inline(d, "pre.html")).out).toContain("inlined 1 stylesheet");
    expect(read(d, "pre.html")).toContain('<style data-dk-inline="css/a.css">\np{color:red}\n</style>' + no + '<link rel="preload" as="style" href="css/b.css">');
  });
  it("rebases plain strings in image-set, and nothing else in it", async () => {
    const d = site({
      "page.html": page('<link rel="stylesheet" href="css/a.css">'),
      "css/a.css": 'p{background:image-set("i/a.png" 1x, \'i/b.avif\' type("image/avif") 2x, url("i/c.png") 3x, "https://x.invalid/d.png" 4x)}i{background:-webkit-image-set("i/a.png" 1x)}b{content:"image-set"}',
    });
    await inline(d, "page.html");
    expect(styleBody(read(d, "page.html"))).toBe('p{background:image-set(url("css/i/a.png") 1x, url("css/i/b.avif") type("image/avif") 2x, url("css/i/c.png") 3x, "https://x.invalid/d.png" 4x)}i{background:-webkit-image-set(url("css/i/a.png") 1x)}b{content:"image-set"}');
  });
  it("refuses a page that is not UTF-8 and leaves the file alone; keeps a byte-order mark", async () => {
    const d = site({ "bom.html": "\u{FEFF}" + page('<link rel="stylesheet" href="a.css">'), "a.css": "p{color:red}" });
    const cp1258 = Buffer.from(page('<link rel="stylesheet" href="a.css">').replace("Đoạn", "\u{D0}o\u{E1}n"), "latin1");
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(page('<link rel="stylesheet" href="a.css">'), "utf16le")]);
    for (const [name, bytes] of [["cp1258.html", cp1258], ["utf16.html", utf16]] as const) {
      writeFileSync(join(d, name), bytes);
      const r = await inline(d, name);
      expect([name, r.code]).toEqual([name, 2]);
      expect(r.out).toContain("is not UTF-8");
      expect(readFileSync(join(d, name)).equals(bytes)).toBe(true);
    }
    await inline(d, "bom.html");
    expect([...readFileSync(join(d, "bom.html")).subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(read(d, "bom.html")).toContain("p{color:red}");
  });
  it("a path with $& in it is written as it is", async () => {
    const d = site({ "page.html": page('<link rel="alternate stylesheet" title="Tối" href="t$&.css"><link rel="stylesheet" href="css/a.css">'), "t$&.css": "p{}", "css/a.css": '@import "$&-mat.css";\np{color:red}' });
    await inline(d, "page.html", "--ra", "sub/out.html");
    expect(read(d, "sub/out.html")).toContain('href="../t$&.css"');
    expect(read(d, "sub/out.html")).toContain('@import "../css/$&-mat.css";');
  });
  it("the page looks the same before and after, in a browser", async () => {
    const d = site({});
    cpSync(join(__dirname, "fixtures", "gop"), d, { recursive: true });
    const { browser } = await launchBrowser(process.env);
    try {
      const p = await browser.newPage({ viewport: { width: 390, height: 700 } });
      const look = async (f: string) => {
        await p.goto(pathToFileURL(join(d, f)).href, { waitUntil: "load" });
        return p.evaluate(() => [...document.querySelectorAll("html, body, body *")].map((e) => {
          const s = getComputedStyle(e);
          return [e.tagName, s.fontFamily, s.fontSize, s.color, s.gridTemplateColumns, s.width, s.height].join(" ");
        }));
      };
      for (const name of ["dieu-kien-sai", "dieu-kien-dung", "nap-muon-sai", "nap-muon-dung"]) {
        await inline(d, `${name}.html`, "--ra", `${name}-gop.html`);
        expect([name, await look(`${name}-gop.html`)]).toEqual([name, await look(`${name}.html`)]);
      }
    } finally {
      await browser.close();
    }
  });
});
