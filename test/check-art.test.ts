// check-art chạy cả lệnh, có trình duyệt: ảnh phẳng kèm tệp khoanh vùng, PSD, PDF, AI, CDR. Mọi tệp mẫu đều dựng tại chỗ.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { main } from "../src/cli.js";
import { drawPdf } from "../src/doc/draw.js";
import { downloadPdfjs, findPdfjs } from "../src/doc/pdfjs.js";
import { block, type C, cdr, cells, fill, line, pdfOf, plain, pngOf, psd, QR_REPO, type Sheet } from "./art-mau.js";
import { own, root } from "./gate.js";

const cache = { DK_HOME: join(root, ".design-kit", "cache") };
const dir = own("art");
let browser: Browser;
beforeAll(async () => {
  mkdirSync(dir, { recursive: true });
  if (!findPdfjs(cache)) await downloadPdfjs(cache);
  browser = (await launchBrowser(process.env)).browser;
}, 120_000);
afterAll(() => browser?.close());

async function run(argv: string[], env: Record<string, string | undefined> = cache): Promise<{ out: string; code: number | undefined }> {
  let out = "";
  process.exitCode = undefined;
  await main({ argv: ["check-art", ...argv, ...(argv.includes("--shots") ? [] : ["--no-shots"])], stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env, ...env }, home: "", cwd: dir } });
  const code = process.exitCode as number | undefined;
  process.exitCode = undefined;
  return { out: out.replace(/\\"/g, '"'), code };
}
const findings = (out: string): string[] => out.split("\n").filter((l) => /^ {2}(hard|soft),(?!.*(ok|not measured|findings?)$)/.test(l)).map((l) => l.trim());
const kinds = (out: string): string[] => findings(out).map((l) => l.split(",").slice(0, 2).join(" "));
const put = (name: string, data: Buffer | string): string => {
  writeFileSync(join(dir, name), data);
  return name;
};

interface Line { s: string; x: number; y: number; px: number; ink: string; font?: string; bold?: boolean }
const html = (w: number, h: number, bg: string, lines: Line[], more = ""): string =>
  `<!doctype html><html lang="vi"><title>Tờ rơi</title><style>@page{margin:0;size:${w}px ${h}px}body{margin:0;width:${w}px;height:${h}px;overflow:hidden;position:relative;background:${bg};-webkit-print-color-adjust:exact}p{position:absolute;margin:0;white-space:pre;line-height:1.3}</style><body>${more}${lines.map((l) => `<p style="left:${l.x}px;top:${l.y}px;font:${l.bold ? 700 : 400} ${l.px}px/1.3 ${l.font ?? "Arial, 'Liberation Sans', sans-serif"};color:${l.ink}">${l.s}</p>`).join("")}</body></html>`;
/** Vẽ một tờ quảng cáo ra PNG, rồi khoanh đúng những dòng đó. */
async function ad(name: string, w: number, h: number, bg: string, lines: Line[], o: { regions?: object | false; more?: string } = {}): Promise<string> {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html(w, h, bg, lines, o.more));
  const boxes = await p.$$eval("p", (all) => all.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }));
  await p.screenshot({ path: join(dir, `${name}.png`) });
  await p.close();
  if (o.regions !== false) put(`${name}.regions.json`, JSON.stringify(o.regions ?? { text: lines.map((l, i) => ({ text: l.s, box: boxes[i], color: l.ink, ...(l.bold ? { bold: true } : {}) })) }));
  return `${name}.png`;
}
async function sheet(name: string, w: number, h: number, pages: Array<{ bg: string; lines: Line[]; more?: string }>): Promise<string> {
  const p = await browser.newPage();
  const one = pages.map((x) => html(w, h, x.bg, x.lines, x.more).replace(/^.*<body>|<\/body>.*$/gs, "")).map((b, i) => `<section style="position:relative;width:${w}px;height:${h}px;overflow:hidden;background:${pages[i]!.bg};break-after:page">${b}</section>`).join("");
  await p.setContent(html(w, h, "#fff", []).replace("overflow:hidden;", "").replace(`height:${h}px;`, "").replace("</body>", `${one}</body>`));
  writeFileSync(join(dir, name), await p.pdf({ width: `${w}px`, height: `${h}px`, printBackground: true, pageRanges: `1-${pages.length}` }));
  await p.close();
  return name;
}

const TITLE: Line = { s: "Nồi cơm điện 1,8 lít", x: 120, y: 200, px: 96, ink: "#ffffff", bold: true };
const PRICE: Line = { s: "Giảm 20% đến hết tháng", x: 120, y: 420, px: 60, ink: "#ffe08a" };

describe("ảnh phẳng", () => {
  it("chữ rõ trên nền đậm: đạt, kể cả --strict; cỡ ước được sát cỡ thật", async () => {
    const { out, code } = await run([await ad("dat", 1080, 1350, "#123a5c", [TITLE, PRICE]), "--strict"]);
    expect(findings(out)).toEqual([]);
    expect(out).toContain('status: "pass: 1 file, 0 hard failures, 0 soft"');
    expect(code).toBeUndefined();
    const shown = /text sizes as shown: about ([\d.]+) px, about ([\d.]+) px/.exec(out)!.slice(1).map(Number);
    expect(shown[0]! / 32).toBeGreaterThan(0.85);
    expect(shown[0]! / 32).toBeLessThan(1.15);
    expect(shown[1]! / 20).toBeGreaterThan(0.85);
    expect(shown[1]! / 20).toBeLessThan(1.15);
  });
  it("chữ chìm vào nền, chữ quá nhỏ, chữ sát mép: ba phát hiện, đúng mức", async () => {
    const { out, code } = await run([await ad("hong", 1080, 1350, "#f3b04a", [{ ...TITLE, ink: "#ffe600" }, { s: "Áp dụng tại cửa hàng", x: 8, y: 1000, px: 24, ink: "#1c2126" }]), "--strict"]);
    expect(kinds(out).sort()).toEqual(["hard contrast", "soft edge", "soft text-size"]);
    expect(out).toMatch(/hard,contrast,text 1,"1\.\d+:1, needs 3:1: #ffe600 on #f3b04a; the nearest colour that passes here is #[\da-f]{6}/);
    expect(code).toBe(1);
  });
  it("màu gợi ý thật sự đạt khi dùng nó vẽ lại", async () => {
    const bg = "linear-gradient(90deg,#f3b04a,#ff8fb0)";
    const first = await run([await ad("goi-y-1", 1080, 1350, bg, [{ ...PRICE, ink: "#ff3030" }])]);
    const ink = /passes here is (#[\da-f]{6})/.exec(first.out)![1]!;
    const second = await run([await ad("goi-y-2", 1080, 1350, bg, [{ ...PRICE, ink }])]);
    expect(kinds(second.out)).toEqual([]);
  });
  it("chưa có tệp khoanh vùng: không phải đạt, và chỉ cách làm tiếp", async () => {
    const { out, code } = await run([await ad("chua-khoanh", 1080, 1350, "#123a5c", [TITLE], { regions: false }), "--strict"]);
    expect(out).toContain("not fully measured");
    expect(out).toContain("write what you see into chua-khoanh.regions.json");
    expect(code).toBe(1);
  });
  it("ảnh không có chữ nào, nói rõ ra, thì đạt", async () => {
    const { out, code } = await run([await ad("khong-chu", 600, 600, "#123a5c", [], { regions: { text: [] } }), "--strict"]);
    expect(out).toContain("pass: 1 file");
    expect(code).toBeUndefined();
  });
  it("tệp khoanh vùng theo cỡ ảnh đã thu nhỏ; sai hình dạng thì từ chối", async () => {
    const name = await ad("thu-nho", 1080, 1350, "#123a5c", [TITLE], { regions: { size: [540, 675], text: [{ text: TITLE.s, box: [58, 100, 440, 64], color: "#fff", bold: true }] } });
    expect(findings((await run([name])).out)).toEqual([]);
    put("thu-nho.regions.json", JSON.stringify({ size: [540, 540], text: [] }));
    const bad = await run([name]);
    expect(bad.out).toContain("the regions file is for a 540 × 540 picture");
    expect(bad.code).toBe(2);
  });
  it("hai dòng khai thành một: không đoán cỡ, mà nói thiếu chỗ xuống hàng", async () => {
    const name = await ad("hai-dong", 1080, 1350, "#123a5c", [{ s: "Nồi cơm điện\nlòng dày ba lớp", x: 120, y: 200, px: 60, ink: "#ffffff" }]);
    expect(findings((await run([name])).out)).toEqual([]);
    const r = JSON.parse(readFileSync(join(dir, "hai-dong.regions.json"), "utf8"));
    r.text[0].text = "Nồi cơm điện";
    put("hai-dong.regions.json", JSON.stringify(r));
    expect((await run([name])).out).toContain('text-size,soft,"not measured: "Nồi cơm điện": the text does not fit its box');
  });
  it("ảnh trong suốt đo trên nền trắng", async () => {
    put("trong.png", pngOf(400, 200, (x, y) => (x > 60 && x < 340 && y > 80 && y < 120 && x % 14 < 6 ? [255, 240, 120, 255] : [0, 0, 0, 0]), true));
    put("trong.regions.json", JSON.stringify({ text: [{ text: "Sale", box: [58, 76, 286, 48], color: "#fff078" }] }));
    const { out } = await run(["trong.png"]);
    expect(out).toContain("see-through parts, measured on white");
    expect(out).toContain("#fff078 on #ffffff");
  });
  it("nơi đăng, khổ in, và lời gọi sai", async () => {
    const name = await ad("noi-dang", 1080, 1350, "#123a5c", [TITLE, PRICE]);
    expect(kinds((await run([name, "--for", "instagram"])).out)).toEqual([]);
    expect(kinds((await run([name, "--for", "reels"])).out)).toEqual(["hard place"]);
    // 1080 điểm trên 210 mm là 131 điểm mỗi inch.
    expect((await run([name, "--print", "210x262"])).out).toMatch(/hard,resolution,picture,.*131/);
    for (const [bad, say] of [[["--for", "tiktok"], "not a place this command knows"], [["--print", "a4"], "width x height in mm"], [["--print", "file"], "no printed size of its own"], [["--display", "0"], "--display"], [["--regions", "khong-co.json"], "No such file"]] as const) {
      const r = await run([name, ...bad]);
      expect(r.out).toContain(say);
      expect(r.code).toBe(2);
    }
  });
  it("ảnh phóng to từ ảnh nhỏ: mép nhoè là phát hiện mềm", async () => {
    const small = join(dir, await ad("nho", 270, 338, "#123a5c", [{ s: "Nồi cơm", x: 20, y: 60, px: 50, ink: "#fff", bold: true }]));
    const more = `<img src="data:image/png;base64,${readFileSync(small).toString("base64")}" style="position:absolute;inset:0;width:1080px;height:1352px">`;
    const { out } = await run([await ad("phong-to", 1080, 1352, "#fff", [], { more, regions: { text: [] } })]);
    expect(kinds(out)).toEqual(["soft sharpness"]);
  });
  it("tờ soát được lưu; thư mục mặc định tự nằm ngoài git", async () => {
    const name = await ad("to-soat", 1080, 1350, "#123a5c", [TITLE]);
    await run([name, "--shots", "anh"]);
    expect(readdirSync(join(dir, "anh"))).toEqual(["to-soat-png.png"]);
    let out = "";
    await main({ argv: ["check-art", name], stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env, ...cache }, home: "", cwd: dir } });
    expect(out).toContain(".design-kit/shots/art/to-soat-png.png");
    expect(readFileSync(join(dir, ".design-kit/shots/art/.gitignore"), "utf8")).toBe("*\n");
  });
});

describe("Photoshop", () => {
  const NAVY: C = [16, 32, 64];
  const t = { text: "Nồi cơm điện", box: { x: 80, y: 120, w: 280, h: 48 }, colors: [[255, 255, 255] as C], size: 48 };
  it("đo từng lớp chữ trên ảnh ghép, không cần khoanh", async () => {
    put("lop.psd", psd({ w: 600, h: 600, bg: NAVY, texts: [t] }));
    put("lop-hong.psd", psd({ w: 600, h: 600, bg: NAVY, texts: [t, { ...t, text: "Giảm 20%", box: { ...t.box, y: 300 }, colors: [[30, 50, 90]] }, { ...t, text: "Lorem ipsum", box: { ...t.box, y: 420 } }] }));
    expect((await run(["lop.psd", "--strict"])).out).toContain("pass: 1 file");
    const { out, code } = await run(["lop-hong.psd", "--strict"]);
    expect(kinds(out).sort()).toEqual(["hard contrast", "hard placeholder"]);
    expect(out).toContain("#1e325a on #102040");
    expect(code).toBe(1);
  });
  it("CMYK, tệp không kèm ảnh ghép, tệp hỏng: không bao giờ là đạt", async () => {
    for (const [name, o, say] of [["cmyk.psd", { mode: 4 }, "the file is CMYK"], ["khong-anh.psd", { merged: false }, "Maximize PSD"]] as const) {
      put(name, psd({ w: 200, h: 200, bg: NAVY, texts: [{ ...t, box: { x: 20, y: 20, w: 140, h: 24 } }], ...o }));
      const { out, code } = await run([name, "--strict"]);
      expect(out).toContain("not fully measured");
      expect(out).toContain(say);
      expect(code).toBe(1);
    }
    put("cut.psd", psd({ w: 200, h: 200, bg: NAVY }).subarray(0, 60));
    expect(kinds((await run(["cut.psd"])).out)).toEqual(["hard file"]);
  });
  it("--print file lấy khổ từ độ phân giải ghi trong tệp", async () => {
    put("in.psd", psd({ w: 600, h: 600, dpi: 100, bg: NAVY, texts: [t] }));
    expect((await run(["in.psd", "--print", "file"])).out).toMatch(/hard,resolution,picture,.*100/);
  });
  it("chữ vẽ chết vào lớp ảnh: khoanh thêm thì đo thêm", async () => {
    put("ve-chet.psd", psd({ w: 600, h: 600, bg: (x, y) => (x > 80 && x < 360 && y > 300 && y < 340 && x % 14 < 6 ? [30, 50, 90] : NAVY), texts: [t] }));
    const before = await run(["ve-chet.psd"]);
    expect(findings(before.out)).toEqual([]);
    expect(before.out).toContain("words painted into other layers are not seen");
    put("ve-chet.regions.json", JSON.stringify({ text: [{ text: "Freeship", box: [78, 296, 286, 48], color: "#1e325a" }] }));
    expect(kinds((await run(["ve-chet.psd"])).out)).toEqual(["hard contrast"]);
  });
  it("dùng chung tệp khoanh vùng với ảnh đã xuất: lớp chữ sống không bị đo hai lần, khung của cỡ khác thì từ chối", async () => {
    put("chung.psd", psd({ w: 600, h: 600, bg: NAVY, texts: [t] }));
    put("chung.regions.json", JSON.stringify({ size: [300, 300], text: [{ text: t.text, box: [39, 59, 142, 26], color: "#fff" }] }));
    expect((await run(["chung.psd"])).out).toContain("pass: 1 file");
    expect((await run(["chung.psd"])).out).not.toContain("text sizes as shown");
    put("chung.regions.json", JSON.stringify({ text: [{ text: t.text, box: [700, 59, 142, 26], color: "#fff" }] }));
    const bad = await run(["chung.psd"]);
    expect(bad.out).toContain("reaches outside the 600 × 600 file");
    expect(bad.code).toBe(2);
  });
});

describe("PDF và Illustrator", () => {
  it("chữ sống trong PDF được đo tự động, từng trang", async () => {
    await sheet("canva.pdf", 1080, 1350, [{ bg: "#123a5c", lines: [TITLE, PRICE] }, { bg: "#f3b04a", lines: [{ ...PRICE, ink: "#ffe600" }] }]);
    const { out, code } = await run(["canva.pdf", "--strict"]);
    expect(kinds(out)).toEqual(["hard contrast"]);
    expect(out).toMatch(/hard,contrast,page 2 text 1,.*#ffe600 on #f3b04a/);
    expect(code).toBe(1);
    expect((await run(["canva.pdf", "--pages", "1"])).out).toContain("drew the first 1 of 2 pages");
  });
  it("nhiều trang hơn mức mặc định mà không ai bảo dừng ở đó: phần còn lại là chưa đo", async () => {
    await sheet("dai.pdf", 200, 200, Array.from({ length: 21 }, () => ({ bg: "#123a5c", lines: [{ s: "Nồi cơm", x: 20, y: 60, px: 30, ink: "#ffffff" }] })));
    const { out, code } = await run(["dai.pdf", "--strict"]);
    expect(out).toContain("only the first 20 of 21 pages were drawn");
    expect(code).toBe(1);
  });
  it("tệp .ai mở bằng phần PDF; không có luật của tài liệu văn phòng", async () => {
    const pdf = await sheet("nguon.pdf", 1080, 1350, [{ bg: "#123a5c", lines: [TITLE] }]);
    put("to-roi.ai", readFileSync(join(dir, pdf)));
    const { out } = await run(["to-roi.ai", "--strict"]);
    expect(out).toContain("pass: 1 file");
    expect(out).not.toMatch(/tagged|language|doc-title/);
  });
  it("Illustrator lưu không kèm PDF, và tệp PostScript cũ: nói cách lưu lại", async () => {
    put("trong.ai", readFileSync(join(dir, await sheet("bao.pdf", 600, 800, [{ bg: "#fff", lines: [{ s: "This is an Adobe Illustrator File that was\nsaved without PDF Content.", x: 40, y: 60, px: 20, ink: "#000" }] }]))));
    const { out, code } = await run(["trong.ai", "--strict"]);
    expect(out).toContain("not fully measured");
    expect(out).toContain("Create PDF Compatible File");
    expect(code).toBe(1);
    put("cu.ai", "%!PS-Adobe-3.0\n%%Creator: Adobe Illustrator");
    expect((await run(["cu.ai"])).out).toContain("without a PDF part");
  });
  it("chữ đã chuyển thành hình: phải khoanh mới đo được", async () => {
    const pic = await ad("hinh", 600, 600, "#f3b04a", [{ s: "Giảm giá", x: 80, y: 200, px: 90, ink: "#ffe600", bold: true }], { regions: false });
    await sheet("chu-thanh-hinh.pdf", 600, 600, [{ bg: "#fff", lines: [], more: `<img src="data:image/png;base64,${readFileSync(join(dir, pic)).toString("base64")}" style="position:absolute;inset:0">` }]);
    expect((await run(["chu-thanh-hinh.pdf"])).out).toContain("the artwork has no live text");
    // Trang 600 px là 450 pt: khung ghi theo điểm ảnh đã nhìn thấy, lệnh tự quy đổi.
    put("chu-thanh-hinh.regions.json", JSON.stringify({ size: [600, 600], text: [{ text: "Giảm giá", box: [70, 196, 420, 126], color: "#ffe600", bold: true }] }));
    expect(kinds((await run(["chu-thanh-hinh.pdf"])).out)).toEqual(["hard contrast"]);
  });
  it("thiếu pdf.js: không đo, chỉ cách cài", async () => {
    const { out, code } = await run([await sheet("thieu.pdf", 600, 600, [{ bg: "#fff", lines: [] }]), "--strict"], { DK_HOME: join(dir, "trong-khong") });
    expect(out).toContain("design-kit setup --docs");
    expect(code).toBe(1);
  });
  it("trang khổ khác trong cùng một PDF cũng phải hợp nơi đăng", async () => {
    // Chỉ nối hai trang khác khổ bằng CSS @page có tên.
    const p = await browser.newPage();
    await p.setContent('<style>@page a{size:1080px 1350px;margin:0}@page b{size:1080px 1920px;margin:0}body{margin:0}section{height:600px;font:60px Arial;color:#123;padding:200px}</style><section style="page:a">Nồi cơm điện</section><section style="page:b">Nồi cơm điện</section>');
    writeFileSync(join(dir, "hai-kho.pdf"), await p.pdf({ preferCSSPageSize: true }));
    await p.close();
    expect(findings((await run(["hai-kho.pdf", "--for", "instagram"])).out).map((l) => l.split(",").slice(0, 3).join())).toEqual(["hard,place,page 2"]);
  });
});

describe("CorelDRAW và tệp lạ", () => {
  it("đọc phông, ảnh liên kết, chữ giữ chỗ; hình thì nói là chưa đo", async () => {
    put("to-roi.cdr", cdr({ fonts: ["Arial", "VNI-Times"], links: ["D:\\anh\\noi.tif"], texts: ["Lorem ipsum dolor sit amet"] }));
    const { out, code } = await run(["to-roi.cdr", "--strict", "--shots", "xem-truoc"]);
    expect(kinds(out).sort()).toEqual(["hard placeholder", "soft fonts", "soft links"]);
    expect(out).toContain("noi.tif");
    expect(out).toContain("CorelDRAW artwork is not drawn here");
    expect(existsSync(join(dir, "xem-truoc/to-roi-cdr-preview.png"))).toBe(true);
    expect(code).toBe(1);
    put("sach.cdr", cdr());
    expect((await run(["sach.cdr", "--strict"])).code).toBe(1);
  });
  it("tên tệp nói dối, định dạng không đọc, thư mục lẫn lộn", async () => {
    put("gia.cdr", "#include <stdio.h>");
    expect((await run(["gia.cdr"])).out).toContain("whatever its name says");
    for (const [f, say] of [["a.indd", "Export, Adobe PDF"], ["a.eps", "save a PDF"], ["a.svg", "check-image"], ["a.docx", "check-doc"]] as const) {
      put(f, "x");
      const r = await run([f]);
      expect(r.out).toContain(say);
      expect(r.code).toBe(2);
    }
    const sub = join(dir, "lan");
    rmSync(sub, { recursive: true, force: true });
    mkdirSync(sub);
    put("lan/hong.png", "x");
    put("lan/tot.png", pngOf(300, 300, () => [40, 60, 90]));
    put("lan/tot.regions.json", '{"text":[]}');
    put("lan/nguon.indd", "x");
    const { out, code } = await run(["lan", "--strict"]);
    expect(out).toContain("1 of 2 files has hard failures");
    expect(out).toMatch(/lan\/tot\.png,picture,300 × 300 px,0,0/);
    expect(out).toContain("InDesign: File, Export, Adobe PDF");
    expect(code).toBe(1);
    // Bỏ tệp hỏng đi: còn một tệp không đọc được thì vẫn chưa phải là đạt cả thư mục.
    rmSync(join(sub, "hong.png"));
    const left = await run(["lan", "--strict"]);
    expect(left.out).toContain("1 file was not read (nguon.indd)");
    expect(left.code).toBe(1);
  });
});

describe("drawPdf", () => {
  it("chữ vắt qua hai nền: màu nền in ra là màu của chỗ kém, không trái với tỉ lệ", async () => {
    const name = await sheet("hai-nen.pdf", 600, 300, [{ bg: "linear-gradient(90deg,#000 0 62%,#b8b8b8 62%)", lines: [{ s: "MMMMMMMMMMMM", x: 40, y: 100, px: 48, ink: "#ffffff", bold: true }] }]);
    const doc = await drawPdf(browser, findPdfjs(cache)!, readFileSync(join(dir, name)), { pages: 1, large: { size: 18, relative: false } });
    const l = doc.pages[0]!.art!.lines[0]!;
    expect(l.bg).toBe("#b8b8b8");
    expect(l.ratio).toBeLessThan(2.5);
    // Phần kém nằm quá 1600 điểm khi vẽ to để đo lại: vẫn phải là phát hiện.
    expect(doc.pages[0]!.low.map((x) => x.bg)).toEqual(["#b8b8b8"]);
  });
  const lineOf = async (name: string, body: string) => {
    const p = await browser.newPage();
    await p.setContent(`<style>@page{margin:0}body{margin:0;height:200px;background:#102040;color:#fff;font:40px Arial,'Liberation Sans';-webkit-print-color-adjust:exact}p{margin:0;padding:60px 40px;white-space:pre}</style><p>${body}</p>`);
    writeFileSync(join(dir, name), await p.pdf({ width: "900px", height: "200px", printBackground: true }));
    await p.close();
    const doc = await drawPdf(browser, findPdfjs(cache)!, readFileSync(join(dir, name)), { pages: 1, large: { size: 18, relative: false } });
    return { lines: doc.pages[0]!.art!.lines, low: doc.pages[0]!.low };
  };
  it("một dòng hai màu chữ mà pdf.js gộp làm một: màu chìm vẫn bị thấy, cho cả check-doc", async () => {
    for (const body of ['Giảm 20%<span style="color:#1e325a"> đến hết tháng</span>', 'Áp dụng khi mua từ <span style="color:#1e325a">3</span> món', 'Giảm<span style="margin-left:30px;color:#1e325a">20%</span>']) {
      const { lines, low } = await lineOf("hai-mau.pdf", body);
      expect([body, lines.length, Math.min(...lines.map((l) => l.ratio)) < 1.5, low.map((l) => l.fg)]).toEqual([body, 1, true, ["#1e325a"]]);
    }
    // Màu thứ hai chỉ là bản nhạt của màu đầu, đúng hướng mà khử răng cưa làm nhạt chữ đi: vẫn phải thấy.
    const { lines, low } = await lineOf("ban-nhat.pdf", 'Giảm 20%<span style="color:#4a5a80"> đến hết tháng</span>');
    expect([lines.length, low.map((l) => l.fg)]).toEqual([1, ["#4a5a80"]]);
  });
  it("chữ nhỏ, nét mảnh, một màu: khử răng cưa không bị coi là màu thứ hai", async () => {
    const { low } = await lineOf("manh.pdf", [5, 6, 7, 8, 9, 11].map((s) => `<span style="font:300 ${s}pt 'Segoe UI Light',Arial;color:#8fd0ff">Áp dụng cho nồi 1,8 lít, i.l-1 ${s} </span>`).join("\n"));
    expect(low).toEqual([]);
  });
});

describe("những chỗ từng lọt", () => {
  const NIGHT = block(0, 0, 595, 842, "0.07 0.23 0.36");
  const SAND = "0.95 0.69 0.29";
  const pdf = (name: string, ...pages: Array<Partial<Sheet> & { draw: string }>): string => put(name, pdfOf(pages.map((p) => ({ w: 595, h: 842, ...p }))));

  it("chữ nằm nghiêng cũng được đo màu, kể cả chữ to; cùng góc đó mà rõ thì đạt", async () => {
    const at = (ink: string, bg: string) => ({ draw: block(0, 0, 595, 842, bg) + line("GIAM 50% NOI COM", 90, 240, 48, ink, { turn: 20 }) });
    const bad = await run([pdf("nghieng-xau.pdf", at("1 0.9 0", SAND))]);
    expect(kinds(bad.out)).toEqual(["hard contrast"]);
    expect(bad.out).toMatch(/1\.\d+:1, needs 3:1: #ffe[56]00 on #f[23]b04a/);
    expect(findings((await run([pdf("nghieng-tot.pdf", at("1 1 1", "0.07 0.23 0.36")), "--strict"])).out)).toEqual([]);
    // Hộp bao của dòng nghiêng trùm cả khối vàng ở góc, mà chữ không nằm trên đó.
    const good = at("1 1 1", "0.07 0.23 0.36").draw;
    expect(findings((await run([pdf("nghieng-canh.pdf", { draw: block(0, 0, 595, 842, "0.07 0.23 0.36") + block(90, 330, 130, 90, SAND) + good.slice(good.indexOf("q ")) }), "--strict"])).out)).toEqual([]);
  });
  it("chữ nhỏ dốc 45 độ trên một dải hẹp gần màu chữ: dải chưa tới một phần mười hộp bao", async () => {
    const r = Math.SQRT1_2.toFixed(5);
    const band = (ink: string) => ({ draw: `${NIGHT}q ${r} ${r} -${r} ${r} 60 200 cm ${block(-6, -5, 470, 20, ink)}Q\n${line("Mua noi com dien nhan them qua tang tu cua hang trong thang nay", 60, 200, 14, "1 1 1", { turn: 45 })}` });
    const bad = await run([pdf("doc-xau.pdf", band("0.94 0.94 0.88")), "--print", "file"]);
    expect(kinds(bad.out)).toEqual(["hard contrast"]);
    expect(findings((await run([pdf("doc-tot.pdf", band("0.45 0.08 0.1")), "--print", "file", "--strict"])).out)).toEqual([]);
  });
  it("chữ số cuối dòng đứng trên một miếng gần màu chữ", async () => {
    const on = (patch: string) => ({ draw: NIGHT + block(485, 480, 60, 60, patch) + line("Mua noi com dien giam ngay 9", 40, 500, 36, "1 1 1") });
    const { out } = await run([pdf("mieng-sang.pdf", on("0.94 0.94 0.88"))]);
    expect(kinds(out)).toEqual(["hard contrast"]);
    expect(out).toMatch(/1\.\d+:1, needs 4\.5:1: #ffffff on #(ef|f0)(ef|f0)e[01]/);
    // Màu đậm đọc được trên miếng sáng thì chìm trên phần nền xanh còn lại của câu.
    expect(out).toContain("no single text colour passes");
    expect(findings((await run([pdf("mieng-dam.pdf", on("0.45 0.08 0.1")), "--strict"])).out)).toEqual([]);
  });
  it("vật che lên chữ, và chữ cuối dòng trùng màu nền; vật chỉ đứng cạnh thì không sao", async () => {
    const words = line("Noi com dien giam 50%", 60, 500, 40, "1 1 1");
    const covered = await run([pdf("che.pdf", { draw: NIGHT + words + block(200, 480, 300, 70, SAND) })]);
    expect(kinds(covered.out)).toEqual(["hard contrast"]);
    expect(covered.out).toMatch(/letters are missing in "Noi com dien giam 50%" \(about \d+ of 17\)/);
    // Chỗ sai là vật đè lên, nên không được khuyên đổi màu chữ hay đặt tấm nền sau chữ.
    expect(covered.out).not.toMatch(/nearest colour|plain panel/);
    const tail = await run([pdf("duoi.pdf", { draw: NIGHT + line("Mua noi com dien giam ngay 9", 40, 500, 36, "1 1 1") + block(491, 480, 60, 60, "1 1 1") + line("9", 491, 500, 36, "1 1 1") })]);
    expect(kinds(tail.out)).toEqual(["hard contrast"]);
    expect(tail.out).toMatch(/letters are missing in "Mua noi com dien giam ngay 99" \(about \d of 23\)/);
    expect(findings((await run([pdf("canh.pdf", { draw: NIGHT + words + block(60, 380, 300, 70, SAND) }), "--strict"])).out)).toEqual([]);
  });
  it("chữ chỉ có viền giữ lại thì chữ vẫn thấy được", async () => {
    const { out } = await run([pdf("vien.pdf", { draw: line("NOI COM", 40, 500, 110, "1 1 1", { mode: 2, more: "0.7 0 0.1 RG 1.5 w" }) })]);
    expect(out).not.toContain("letters are missing");
    expect(out).not.toContain("cannot be seen");
  });
  it("lớp chữ ẩn của bản quét không thay được cho chữ người ta nhìn thấy", async () => {
    const scan = { draw: `q 595 0 0 842 0 0 cm /Im Do Q\n${line("Noi com dien", 60, 500, 40, "0 0 0", { mode: 3 })}`, picture: 40 };
    const { out, code } = await run([pdf("quet.pdf", scan), "--strict"]);
    expect(out).toContain("the artwork carries an invisible text layer");
    expect(code).toBe(1);
    // Trang có lớp ẩn mà một dòng khác bị che thì dòng đó vẫn là lỗi.
    const more = await run([pdf("quet-che.pdf", { ...scan, draw: scan.draw + line("Giam gia lon", 60, 200, 40, "0 0 0") + block(50, 180, 300, 70, SAND) })]);
    expect(more.out).toContain('"Giam gia lon" cannot be seen');
  });
  it("trang không có chữ sống: chưa đo cho tới khi có người nói đã xem trang đó", async () => {
    const f = pdf("hai-trang.pdf", { draw: NIGHT + line("Noi com dien", 60, 500, 60, "1 1 1") }, { draw: block(100, 300, 300, 300, SAND) });
    const first = await run([f, "--strict"]);
    expect([first.code, first.out.includes("page 2 has no live text")]).toEqual([1, true]);
    put("hai-trang.regions.json", JSON.stringify({ text: [], pages: [2] }));
    const seen = await run([f, "--strict"]);
    expect([seen.code, findings(seen.out)]).toEqual([undefined, []]);
    put("hai-trang.regions.json", JSON.stringify({ text: [], pages: [1] }));
    const half = await run([f, "--strict"]);
    expect([half.code, half.out.includes("page 2 has no live text")]).toEqual([1, true]);
    put("hai-trang.regions.json", JSON.stringify({ text: [{ text: "Quà tặng", box: [100, 300, 200, 60], color: "#000000", page: 3 }] }));
    const beyond = await run([f]);
    expect([beyond.code, /page 3/.test(beyond.out)]).toEqual([2, true]);
  });
  it("UserUnit: cỡ chữ và khổ giấy tính theo tỉ lệ ghi trong tệp", async () => {
    const small = (userUnit?: number) => ({ w: 300, h: 420, draw: line("Noi com dien", 40, 200, 5, "0 0 0"), ...(userUnit ? { userUnit } : {}) });
    expect(kinds((await run([pdf("uu1.pdf", small()), "--print", "file"])).out)).toContain("soft text-size");
    expect(kinds((await run([pdf("uu2.pdf", small(2)), "--print", "file"])).out)).not.toContain("soft text-size");
  });
  it("mỗi trang một khổ: in theo khổ của tệp thì mỗi trang tính bằng khổ của nó", async () => {
    const { out } = await run([pdf("hai-kho.pdf", { draw: line("Noi com dien", 60, 500, 9, "0 0 0") }, { w: 298, h: 421, draw: line("Mien phi giao", 40, 200, 6, "0 0 0") }), "--print", "file"]);
    expect(findings(out).filter((l) => l.includes("text-size"))).toHaveLength(1);
    expect(out).toMatch(/soft,text-size,"?page 2/);
    // Khổ in khai tay: trang nửa khổ phải phóng gấp đôi, nên ảnh trên đó còn một nửa độ phân giải.
    const big = await run([pdf("anh-hai-kho.pdf", { draw: line("Noi com dien", 60, 500, 40, "0 0 0") }, { w: 297.5, h: 421, picture: 200, draw: "q 297.5 0 0 421 0 0 cm /Im Do Q\n" }), "--print", "210x297"]);
    expect(big.out).toMatch(/hard,resolution,page 2,"17 ppi/);
  });
  it("chữ khoanh trùng chỗ chữ sống nhưng là lời khác: vẫn phải đo", async () => {
    const f = pdf("loi-khac.pdf", { draw: block(0, 0, 595, 842, "1 1 1") + line("Noi com dien", 60, 500, 40, "0 0 0") });
    put("loi-khac.regions.json", JSON.stringify({ text: [{ text: "Quà tặng chảo", box: [60, 300, 260, 60], color: "#ff0000" }] }));
    expect((await run([f, "--strict"])).code).toBe(1);
  });
  it("ảnh động và tệp cụt", async () => {
    const f = await ad("cut", 600, 600, "#123a5c", [{ ...TITLE, x: 40, px: 40 }]);
    const whole = readFileSync(join(dir, f));
    put("cut.png", whole.subarray(0, Math.floor(whole.length * 0.6)));
    const cut = await run([f, "--strict"]);
    expect(cut.code).toBe(1);
    expect(kinds(cut.out)).toContain("hard file");
    const moving = Buffer.concat([whole.subarray(0, 33), Buffer.from([0, 0, 0, 8]), Buffer.from("acTL"), Buffer.from([0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0]), whole.subarray(33)]);
    put("cut.png", moving);
    const { out, code } = await run([f, "--strict"]);
    expect([out.includes("the picture moves (5 frames)"), code]).toEqual([true, 1]);
    put("cut.png", whole);
    expect((await run([f, "--strict"])).code).toBeUndefined();
  });
  /** Sửa tệp khoanh vùng vừa sinh ra. */
  const redo = (f: string, change: (text: Array<{ text: string; box: number[]; px?: number }>) => void): string => {
    const at = join(dir, f.replace(".png", ".regions.json"));
    const r = JSON.parse(readFileSync(at, "utf8")) as { text: Array<{ text: string; box: number[]; px?: number }> };
    change(r.text);
    writeFileSync(at, JSON.stringify(r));
    return f;
  };
  const gap = (out: string): string => /^ {2}contrast,hard,"(.*)"$/m.exec(out)?.[1] ?? "";
  it("ảnh phẳng: chữ khai không khớp với chữ trong khung thì màu cũng là chưa đo", async () => {
    const two = await ad("hai-dong", 1080, 900, "#123a5c", [{ ...TITLE, s: "Nồi cơm điện\nlòng dày ba lớp" }]);
    expect((await run([two, "--strict"])).code).toBeUndefined();
    redo(two, (t) => (t[0]!.text = t[0]!.text.replace("\n", " ")));
    const { out, code } = await run([two, "--strict"]);
    expect([gap(out).includes("the words do not fit the letters found in its box"), code]).toEqual([true, 1]);
  });
  it("ảnh phẳng: khung đè lên khung khác, khe ở giữa câu, đuôi câu mất", async () => {
    const f = await ad("khung", 1080, 900, "#123a5c", [TITLE, PRICE]);
    redo(f, (t) => (t[1]!.box = [t[1]!.box[0]!, t[0]!.box[1]! + 20, t[1]!.box[2]!, t[1]!.box[1]! + t[1]!.box[3]! - t[0]!.box[1]! - 20]));
    expect(gap((await run([f])).out)).toContain("lies over the box of");
    const hide = (name: string, x: number, w: number) => ad(name, 1080, 900, "#123a5c", [TITLE], { more: `<div style="position:absolute;z-index:2;left:${x}px;top:190px;width:${w}px;height:150px;background:#123a5c"></div>` });
    for (const px of [undefined, 96]) {
      const know = (t: Array<{ px?: number }>) => { if (px) t[0]!.px = px; };
      expect([px, gap((await run([redo(await hide("khe", 310, 200), know)])).out)]).toEqual([px, expect.stringContaining("there is a gap in the middle of the words")]);
      expect([px, gap((await run([redo(await hide("duoi", 740, 330), know)])).out)]).toEqual([px, expect.stringMatching(/the box goes \d+ px past the last letter found/)]);
      expect([px, gap((await run([redo(await hide("nguyen", 1060, 10), know)])).out)]).toEqual([px, ""]);
    }
  });
  it("ảnh không có cạnh sắc nào: độ nét là chưa đo, không phải đạt", async () => {
    const f = await ad("tron", 800, 800, "linear-gradient(#e8d8c8,#c8d8e8)", [], { regions: { text: [] } });
    expect((await run([f])).out).toMatch(/sharpness,soft,"not measured: too few strong edges/);
  });
  it("một tệp khoanh vùng hỏng trong thư mục không làm dừng cả lượt", async () => {
    mkdirSync(join(dir, "lan"), { recursive: true });
    await ad("lan/tot", 600, 600, "#123a5c", [{ ...TITLE, x: 40, px: 40 }]);
    await ad("lan/hong", 600, 600, "#123a5c", [{ ...TITLE, x: 40, px: 40 }], { regions: { size: [600, 900], text: [{ text: "Nồi", box: [1, 1, 50, 50], color: "#fff" }] } });
    const { out, code } = await run(["lan", "--strict"]);
    expect(out).toContain("files[2]");
    expect(code).toBe(1);
    expect((await run(["lan/hong.png"])).code).toBe(2);
    // Khổ in lấy từ tệp: PDF có, ảnh thì không, và ảnh không được kéo cả lượt dừng theo.
    rmSync(join(dir, "lan", "hong.png"));
    pdf("lan/to.pdf", { draw: line("Noi com dien", 60, 500, 6, "0 0 0") });
    const mixed = await run(["lan", "--print", "file"]);
    expect(mixed.out).toContain("a picture has no printed size of its own");
    expect(findings(mixed.out).filter((l) => l.includes("text-size"))).toEqual([expect.stringContaining("to.pdf")]);
  });
  it("khuyên cỡ theo điểm ảnh của tệp: ảnh rất rộng làm đúng số đó thì hết phát hiện", async () => {
    // Trên 12 triệu điểm ảnh: hình được thu nhỏ để đo màu, còn số khuyên và độ nét vẫn phải là của tệp.
    // Vạch sắc nằm ngay mép trên của vùng giữa 1.024 điểm: đọc nhầm sang hình đã thu nhỏ là trượt khỏi nó.
    const wide = (name: string, px: number) => ad(name, 4800, 2700, "#123a5c", [{ ...TITLE, x: 200, y: 200, px }], { more: '<div style="position:absolute;left:2000px;top:842px;width:800px;height:24px;background:repeating-linear-gradient(90deg,#fff 0 10px,#123a5c 10px 20px)"></div>' });
    const small = await run([await wide("rong", 80)]);
    expect(small.out).toContain("  sharpness,soft,ok");
    const px = Number(/Use (\d+) px or more in a file 4800 px wide/.exec(small.out)![1]);
    expect(px).toBe(160);
    expect(kinds((await run([await wide("rong2", px * 1.1)])).out)).not.toContain("soft text-size");
  });
});

describe("mã QR và biểu đồ trong cả lệnh", () => {
  const REPO = "https://github.com/ngoviet/design-kit";
  const N = QR_REPO.length;
  const paint = (name: string, w: number, h: number, bg: C, draw: (bm: ReturnType<typeof plain>) => void, regions?: object): string => {
    const bm = plain(w, h, bg);
    draw(bm);
    put(`${name}.png`, pngOf(w, h, (x, y) => [bm.data[(y * w + x) * 4]!, bm.data[(y * w + x) * 4 + 1]!, bm.data[(y * w + x) * 4 + 2]!]));
    if (regions) put(`${name}.regions.json`, JSON.stringify(regions));
    return `${name}.png`;
  };
  const qr = (bm: ReturnType<typeof plain>, x: number, y: number, cell: number, quiet = 4): void => {
    fill(bm, x - quiet * cell, y - quiet * cell, (N + 2 * quiet) * cell, (N + 2 * quiet) * cell, [255, 255, 255]);
    cells(bm, QR_REPO, x, y, cell, [0, 0, 0]);
  };
  it("mã đọc được thì in nội dung ra; mã sát nền đậm là lỗi cứng, không cần ai khoanh", async () => {
    const good = await run([paint("ma-dat", 1080, 1080, [20, 60, 110], (b) => qr(b, 400, 400, 9), { text: [] }), "--strict"]);
    expect(findings(good.out)).toEqual([]);
    expect(good.out).toContain(`code Q1: QR code, "${REPO}"`);
    expect(good.code).toBeUndefined();
    const bad = await run([paint("ma-sat", 1080, 1080, [20, 60, 110], (b) => qr(b, 400, 400, 9, 1), { text: [] })]);
    expect(kinds(bad.out)).toEqual(["hard code"]);
    expect(findings(bad.out)[0]).toMatch(/code Q1,.*Keep 3[67] px clear/);
  });
  it("khai có mã mà không đọc ra: lỗi. Không thấy mã nào mà chưa ai nói gì: nhắc khoanh; đã nói là không có thì thôi", async () => {
    const blank = (name: string, regions: object) => run([paint(name, 800, 800, [240, 240, 240], () => {}, regions)]);
    expect(findings((await blank("ma-mat", { text: [], codes: [{ name: "mã đặt hàng", box: [200, 200, 300, 300] }] })).out)[0]).toMatch(/^hard,code,code Q1,.*nothing readable where "mã đặt hàng" should be/);
    expect((await blank("ma-khong-noi", { text: [] })).out).toContain("no QR code or barcode was found");
    expect((await blank("ma-khong-co", { text: [], codes: [] })).out).not.toContain("no QR code or barcode was found");
  });
  it("ảnh rất lớn: mã nhỏ được đọc ở cỡ thật, và số trong lời khuyên tính theo ảnh gốc", async () => {
    // 6.400 × 4.800 điểm thu về 12 triệu điểm thì ô 3 điểm chỉ còn 1,9.
    const big = (name: string, quiet: number, x: number, y: number) => run([paint(name, 6400, 4800, [20, 60, 110], (b) => qr(b, x, y, 3, quiet), { text: [] }), "--display", "6400"]);
    const good = await big("ma-to", 4, 5100, 3900);
    expect(good.out).toContain(`QR code, "${REPO}"`);
    expect(findings(good.out)).toEqual([]);
    const bad = await big("ma-to-sat", 1, 2400, 1700);
    expect(kinds(bad.out)).toEqual(["hard code"]);
    expect(findings(bad.out)[0]).toMatch(/Keep 1[23] px clear/);
  }, 120_000);
  it("trong PDF: cỡ ô tính theo giấy", async () => {
    const page = (cell: number): Sheet => ({ w: 595, h: 842, draw: block(0, 0, 595, 842, "1 1 1") + QR_REPO.flatMap((r, y) => [...r].map((c, x) => (c === "#" ? block(100 + x * cell, 700 - y * cell, cell, cell, "0 0 0") : ""))).join("") + line("Bao hanh 24 thang", 100, 300, 24, "0 0 0") });
    put("ma.pdf", pdfOf([page(3), page(0.7)]));
    const { out } = await run(["ma.pdf", "--print", "file"]);
    expect(findings(out)).toEqual([expect.stringMatching(/^soft,code-print/)]);
    // 0,7 pt là 0,247 mm.
    expect(findings(out)[0]).toMatch(/page 2 code Q1.*each cell prints 0\.25 mm wide/);
    expect(out).toContain("page 1: code Q1: QR code");
  });
  it("biểu đồ cột cắt trục bị thấy trên ảnh; vẽ lại từ 0 thì đạt; không khai biểu đồ thì không nói gì tới biểu đồ", async () => {
    const values = [100, 104, 110];
    const chart = (name: string, zero: number) => {
      const high = (v: number): number => Math.round(((v - zero) / (110 - zero)) * 500);
      const boxes = values.map((v, i) => [200 + i * 200, 800 - high(v), 120, high(v)]);
      return run([paint(name, 1000, 1000, [255, 255, 255], (b) => boxes.forEach(([x, y, w, h]) => fill(b, x!, y!, w!, h!, [20, 90, 170])), { text: [], codes: [], charts: [{ name: "doanh thu", kind: "column", box: [150, 250, 700, 600], values: values.map((value, i) => ({ label: `T${i + 1}`, value, color: "#145aaa", box: boxes[i] })) }] })]);
    };
    const cut = await chart("cot-cat", 95);
    expect(kinds(cut.out)).toEqual(["hard chart"]);
    expect(findings(cut.out)[0]).toMatch(/start at about 9[45](\.\d)?, not at 0: "T3" is drawn 3 times as long as "T1", and the numbers say 1\.1 times/);
    const full = await chart("cot-du", 0);
    expect(findings(full.out)).toEqual([]);
    expect(full.out).toMatch(/chart,hard,ok/);
    expect((await run([await ad("khong-bieu-do", 1080, 1350, "#123a5c", [TITLE])])).out).not.toMatch(/^ {2}chart,/m);
  });
  it.each([
    [{ text: [], codes: [{ box: [0, 0, 10] }] }, /codes\[0\]/], [{ text: [], codes: [{ box: [0, 0, 10, 10], content: "x" }] }, /does not know "content"/],
    [{ text: [], charts: [{ kind: "radar", box: [0, 0, 9, 9], values: [] }] }, /charts\[0\]\.kind is one of/], [{ text: [], charts: [{ kind: "pie", box: [0, 0, 9, 9], values: [{ label: "A", value: "12", color: "#fff" }] }] }, /value is the number/],
    [{ text: [], charts: [{ kind: "bar", box: [0, 0, 9, 9], values: [{ label: "A", value: 12, color: "#fff" }] }] }, /box is the box around that bar/],
  ])("tệp khoanh vùng viết sai thì nói sai ở đâu: %j", async (regions, why) => {
    const { out, code } = await run([paint("khoanh-sai", 40, 40, [255, 255, 255], () => {}, regions)]);
    expect(out).toMatch(why);
    expect(code).toBe(2);
  });
});
