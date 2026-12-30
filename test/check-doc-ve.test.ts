// Phần phải vẽ của check-doc: PDF, tương phản, đường LibreOffice. pdf.js bản ghim được tải một lần vào .design-kit/cache, như lệnh `setup --docs` làm.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { main } from "../src/cli.js";
import { drawnFaults, shortfall, swappedFonts } from "../src/commands/check-doc.js";
import { downloadPdfjs, findPdfjs, PDFJS_VERSION, untar } from "../src/doc/pdfjs.js";
import { OfficeFile } from "../src/doc/pkg.js";
import { Renderer } from "../src/doc/render.js";
import { block, line, pdfOf } from "./art-mau.js";
import { docx, LONG, picture, png, pptx, SHEET, SLIDES, type V, wp, xlsx } from "./doc-mau.js";
import { own, root } from "./gate.js";

const cache = { DK_HOME: join(root, ".design-kit", "cache") };
const dir = own("doc-ve");
let browser: Browser;
beforeAll(async () => {
  mkdirSync(dir, { recursive: true });
  if (!findPdfjs(cache)) await downloadPdfjs(cache);
  browser = (await launchBrowser(process.env)).browser;
}, 120_000);
afterAll(() => browser?.close());

/** Không chụp tờ soát, cho nhanh, trừ khi bài thử hỏi tới nó. */
async function run(argv: string[], env: Record<string, string | undefined> = {}, shots = argv.includes("--shots")): Promise<{ out: string; code: number | undefined }> {
  let out = "";
  process.exitCode = undefined;
  await main({ argv: ["check-doc", ...argv, ...(shots ? [] : ["--no-shots"])], stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env, ...cache, DK_SOFFICE: undefined, PATH: "", Path: "", ProgramFiles: "", "ProgramFiles(x86)": "", ProgramW6432: "", ...env }, home: "", cwd: dir } });
  const code = process.exitCode as number | undefined;
  process.exitCode = undefined;
  return { out: out.replace(/\\"/g, '"'), code };
}
const findings = (out: string): string[] => out.split("\n").filter((l) => /^ {2}(hard|soft),[^,]+,[^,]+,(fix-doc|agent|source),/.test(l)).map((l) => l.trim());

/** PDF do trình duyệt xuất: có thẻ, có tiêu đề, ngôn ngữ, phông nhúng. */
const PIC = `data:image/png;base64,${png(40, 40).toString("base64")}`;
async function page(name: string, body: string, o: { lang?: string; title?: string; tagged?: boolean; css?: string; edit?: (pdf: string) => string } = {}): Promise<string> {
  const p = await browser.newPage();
  await p.setContent(`<!doctype html><html lang="${o.lang ?? "vi"}"><title>${o.title ?? "Phiếu bảo hành nồi cơm điện"}</title><style>body{font:12pt Arial,sans-serif;color:#1c2126}${o.css ?? ""}</style><body>${body}</body></html>`);
  const pdf = await p.pdf({ format: "A4", tagged: o.tagged ?? true, printBackground: true, margin: { top: "20mm", left: "20mm", right: "20mm", bottom: "20mm" } });
  writeFileSync(join(dir, name), o.edit ? Buffer.from(o.edit(pdf.toString("latin1")), "latin1") : pdf);
  await p.close();
  return name;
}
/** PDF viết tay, cho thứ trình duyệt không xuất ra: phông không nhúng, lớp chữ ẩn. */
function raw(name: string, stream: string, o: { catalog?: string; info?: string; resources?: string; more?: string[] } = {}): string {
  const objects = [`<< /Type /Catalog /Pages 2 0 R ${o.catalog ?? ""} >>`, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> ${o.resources ?? ""} >> >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>", `<< ${o.info ?? ""} >>`, ...(o.more ?? [])];
  let out = "%PDF-1.7\n";
  const at = objects.map((b, i) => {
    const pos = out.length;
    out += `${i + 1} 0 obj\n${b}\nendobj\n`;
    return pos;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  writeFileSync(join(dir, name), Buffer.from(out, "latin1"));
  return name;
}
const GOOD = `<h1>Phiếu bảo hành</h1><p>Bảo hành 24 tháng kể từ ngày bàn giao.</p><img alt="Nồi cơm điện màu đen" width="120" height="120" src="${PIC}">`;

describe("PDF", () => {
  it("tệp xuất đúng cách không có phát hiện nào, --strict thoát 0", async () => {
    const { out, code } = await run([await page("sach.pdf", GOOD), "--strict"]);
    expect(findings(out)).toEqual([]);
    expect(out).toContain('status: "pass: 1 file, 0 hard failures, 0 soft"');
    expect(code).toBeUndefined();
  });

  it("không thẻ, không ngôn ngữ, không tiêu đề", async () => {
    expect(findings((await run([await page("khong-the.pdf", GOOD, { tagged: false })])).out)).toContainEqual(expect.stringMatching(/^hard,tags,document,source/));
    // Trang không ghi lang thì Edge tự khai tiếng của máy: phải xoá khoá đó khỏi tệp, giữ nguyên số byte.
    expect(findings((await run([await page("khong-tieng.pdf", GOOD, { edit: (s) => s.replaceAll("/Lang (vi)", "/Xang (vi)") })])).out)).toEqual([expect.stringMatching(/^hard,language,document,source,.*no language is declared/)]);
    expect(findings((await run([await page("ten-tep.pdf", GOOD, { title: "phieu-bao-hanh.docx" })])).out)).toEqual([expect.stringMatching(/^hard,doc-title,properties,source,.*does not name the topic/)]);
  });

  it("chữ Việt khai là tiếng Anh; bài tiếng Anh khai tiếng Anh thì đúng", async () => {
    expect(findings((await run([await page("sai-tieng.pdf", GOOD, { lang: "en-US" })])).out)).toEqual([expect.stringMatching(/^hard,language,document,source,.*Vietnamese but the file declares en-US/)]);
    expect(findings((await run([await page("tieng-anh.pdf", "<h1>Warranty card</h1><p>Covered for 24 months from the delivery date, by Công ty Ví Dụ in Hà Nội.</p>", { lang: "en-US" })])).out)).toEqual([]);
  });

  it("hình trong PDF không có chữ thay thế, chữ giữ chỗ còn sót", async () => {
    expect(findings((await run([await page("hinh.pdf", GOOD.replace(/ alt="[^"]*"/, ' alt="image1.png"'))])).out)).toEqual([expect.stringMatching(/^hard,alt,page 1,source,.*file name/)]);
    expect(findings((await run([await page("cho.pdf", `${GOOD}<p>TODO: ghi số điện thoại</p>`)])).out)).toEqual([expect.stringMatching(/^hard,placeholder,page 1,source,.*TODO/)]);
  });

  it("trang chỉ là một tấm ảnh; bản quét có lớp chữ ẩn thì đạt phép đo đó", async () => {
    const { out } = await run([await page("quet.pdf", `<img alt="Bản quét" style="width:170mm;height:240mm" src="${PIC}">`)]);
    expect(findings(out)).toEqual([expect.stringMatching(/^hard,text-layer,page 1,source,"1 page is only a picture \(1\)/)]);
    const image = ["<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n\xc8\nendstream"];
    const ocr = await run([raw("ocr.pdf", "q 595 0 0 842 0 0 cm /Im1 Do Q BT 3 Tr /F1 12 Tf 72 700 Td (Phieu bao hanh) Tj ET", { resources: "/XObject << /Im1 7 0 R >>", more: image })]);
    expect(findings(ocr.out).filter((l) => /text-layer|contrast/.test(l))).toEqual([]);
  });

  it("phông không nhúng", async () => {
    const { out } = await run([raw("phong.pdf", "BT /F1 12 Tf 72 700 Td (Warranty card) Tj ET")]);
    expect(findings(out)).toContainEqual(expect.stringMatching(/^hard,fonts-embedded,page 1,source,"1 font not embedded \(Helvetica\)/));
    expect(findings(out)).toHaveLength(4); // kèm thẻ, tiêu đề, ngôn ngữ
  });

  /** Khai đủ thẻ, tiếng, tiêu đề; `off` bỏ một thứ. */
  const facts = (off = ""): { catalog: string; info: string } => ({
    catalog: [["thẻ", "/MarkInfo << /Marked true >> /StructTreeRoot << /Type /StructTreeRoot >>"], ["tiếng", "/Lang (vi)"], ["hiện", "/ViewerPreferences << /DisplayDocTitle true >>"]].filter(([k]) => k !== off).map(([, v]) => v).join(" "),
    info: "/Title (Phieu bao hanh)",
  });
  const TAGGED = "/P << /MCID 0 >> BDC BT /F1 12 Tf 72 700 Td (Phieu bao hanh) Tj ET EMC";
  const others = (out: string): string[] => findings(out).filter((l) => !l.startsWith("hard,fonts-embedded"));

  it("chữ nằm ngoài thẻ; tiêu đề có mà trình đọc vẫn hiện tên tệp", async () => {
    expect(others((await run([raw("du.pdf", TAGGED, facts())])).out)).toEqual([]);
    expect(others((await run([raw("ngoai-the.pdf", `${TAGGED} BT /F1 12 Tf 72 600 Td (Ghi chu) Tj ET`, facts())])).out)).toEqual([expect.stringMatching(/^hard,tags,page 1,source,.*text outside the tags on 1 page/)]);
    expect(others((await run([raw("an-tieu-de.pdf", TAGGED, facts("hiện"))])).out)).toEqual([expect.stringMatching(/^hard,doc-title,properties,source,.*DisplayDocTitle is off/)]);
  });

  it("ảnh có trên trang mà không gắn thẻ hình", async () => {
    const image = ["<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n\xc8\nendstream"];
    const { out } = await run([raw("anh-khong-the.pdf", `${TAGGED} q 300 0 0 300 72 300 cm /Im1 Do Q`, { ...facts(), resources: "/XObject << /Im1 7 0 R >>", more: image })]);
    expect(others(out)).toEqual([expect.stringMatching(/^hard,alt,page 1,source,.*not tagged as figures/)]);
  });

  it("chữ đã hoá nét vẽ, phông mã cũ, phông thiếu bảng Unicode", async () => {
    expect(others((await run([raw("net-ve.pdf", "0 0 0 rg 100 600 200 80 re f", facts())])).out)).toEqual([expect.stringMatching(/^soft,text-layer,page 1,source,.*drawings but no text/)]);
    const file = raw("ma-cu.pdf", TAGGED, facts());
    const swap = (name: string, from: string, to: string): string => {
      writeFileSync(join(dir, name), readFileSync(join(dir, file), "latin1").replace(from, to), "latin1");
      return name;
    };
    expect(others((await run([swap("vni.pdf", "/BaseFont /Helvetica", "/BaseFont /VNI-Times")])).out)).toEqual([expect.stringMatching(/^hard,text-layer,page 1,source,.*VNI-Times, a pre-Unicode Vietnamese font/)]);
    const cmap = "/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfrange <41> <7A> <E041> endbfrange endcmap end";
    const rac = raw("rac.pdf", TAGGED, { ...facts(), more: [`<< /Length ${cmap.length} >>\nstream\n${cmap}\nendstream`] });
    writeFileSync(join(dir, rac), readFileSync(join(dir, rac), "latin1").replace("/Subtype /Type1 ", "/Subtype /Type1 /ToUnicode 7 0 R "), "latin1");
    expect(others((await run([rac])).out)).toEqual([expect.stringMatching(/^hard,text-layer,page 1,source,.*unreadable characters on 1 page/)]);
    // Cùng những ký tự đó trong phông ký hiệu là chấm đầu dòng, ô đánh dấu: Word và LibreOffice đều ghi như vậy.
    writeFileSync(join(dir, "ky-hieu.pdf"), readFileSync(join(dir, rac), "latin1").replace("/BaseFont /Helvetica", "/BaseFont /SymbolMT "), "latin1");
    expect(others((await run(["ky-hieu.pdf"])).out).filter((l) => l.includes("text-layer"))).toEqual([]);
  });

  it("--pages: đo bấy nhiêu trang và nói ra; tờ soát là ảnh mở được", async () => {
    const long = await page("dai.pdf", `${GOOD}<p style="page-break-before:always;color:#aaa">Chữ mờ ở trang hai</p>`);
    const { out } = await run([long, "--pages", "1", "--shots", "to-soat"]);
    expect(findings(out)).toEqual([]);
    expect(out).toContain("drew the first 1 of 2 pages");
    const sheets = readdirSync(join(dir, "to-soat")).filter((f) => f.startsWith("dai"));
    expect(sheets).toHaveLength(1);
    expect(readFileSync(join(dir, "to-soat", sheets[0]!)).subarray(1, 4).toString()).toBe("PNG");
    expect(findings((await run([long])).out)).toEqual([expect.stringMatching(/^hard,contrast,page 2/)]);
    // Dừng ở trần mặc định là chưa đo hết, khác với người dùng tự giới hạn.
    expect([shortfall(201, 200, false), shortfall(201, 200, true), shortfall(200, 200, false)]).toEqual([{ gap: "only the first 200 of 201 pages were drawn (--pages)" }, { note: "drew the first 200 of 201 pages (--pages)" }, {}]);
  });

  it("tờ soát ở chỗ mặc định tự nằm ngoài git, vì nó hiện nội dung của tệp; thư mục người dùng chọn thì để yên", async () => {
    const pdf = await page("rieng.pdf", GOOD);
    await run([pdf], {}, true);
    const at = join(dir, ".design-kit", "shots", "docs");
    expect(readdirSync(at).sort()).toEqual([".gitignore", "rieng-pdf-1.png"]);
    expect(readFileSync(join(at, ".gitignore"), "utf8")).toBe("*\n");
    await run([pdf, "--shots", "to-rieng"]);
    expect(readdirSync(join(dir, "to-rieng"))).toEqual(["rieng-pdf-1.png"]);
  });

  it("PDF nặng hơn trần một gói lệnh của trình duyệt (100 MB sau khi mã hoá) vẫn mở như PDF nhỏ", async () => {
    // Nối thêm 80 MB ghi chú rồi chép lại phần đuôi: bảng tra vẫn nằm chỗ cũ, nên tệp vẫn đúng chuẩn.
    const small = readFileSync(join(dir, await page("nhe.pdf", GOOD)));
    writeFileSync(join(dir, "nang.pdf"), Buffer.concat([small, Buffer.from("\n%"), Buffer.alloc(80 * 1024 * 1024, "x"), Buffer.from("\n"), small.subarray(small.lastIndexOf("startxref"))]));
    const { out, code } = await run(["nang.pdf", "--strict", "--no-shots"]);
    rmSync(join(dir, "nang.pdf"));
    expect(out).toMatch(/^status: "pass: 1 file, 0 hard failures, 0 soft"/m);
    expect(code ?? 0).toBe(0);
  });

  it("một trang hỏng: nói trang nào, và tệp khác trong cùng lượt vẫn có kết quả", async () => {
    const d = join(dir, "mot-trang-hong");
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "a.pdf"), readFileSync(join(dir, raw("du-trang.pdf", TAGGED, { ...facts(), more: ["<< /Type /Pages /Kids [3 0 R 9 0 R] /Count 2 >>"] })), "latin1").replace("/Pages 2 0 R", "/Pages 7 0 R"), "latin1");
    writeFileSync(join(d, "b.pdf"), readFileSync(join(dir, raw("khong-tieng-2.pdf", TAGGED, facts("tiếng")))));
    const { out, code } = await run(["mot-trang-hong", "--strict"]);
    expect(out).toMatch(/contrast,hard,"not measured in 1 file: page 2 cannot be read \(/);
    expect(out).toMatch(/hard,mot-trang-hong\/b\.pdf,language,document,source,/);
    expect(code).toBe(1);
  });

  it("tờ soát không lưu được thì số đo vẫn giữ, và nói là chưa ai xem trang", async () => {
    writeFileSync(join(dir, "la-tep.txt"), "x");
    const { out } = await run([await page("khong-luu.pdf", GOOD), "--shots", "la-tep.txt"]);
    expect(out).toContain('status: "pass: 1 file, 0 hard failures, 0 soft"');
    expect(out).toMatch(/the page sheet was not saved \(E[A-Z]+: /);
  });

  it("tệp hỏng, tệp có mật khẩu giả danh: không báo đạt", async () => {
    writeFileSync(join(dir, "hong.pdf"), "%PDF-1.7\nrác");
    const { out, code } = await run(["hong.pdf", "--strict"]);
    expect(out).toContain("not fully measured");
    expect(code).toBe(1);
  });
});

describe("tương phản", () => {
  const low = async (name: string, body: string, css = ""): Promise<string[]> => findings((await run([await page(name, GOOD + body, { css })])).out);

  it("chữ nhỏ nét mảnh sát ngưỡng: 4,54 đạt, 4,48 trượt", async () => {
    expect(await low("dat.pdf", '<p style="font-size:7pt;color:#767676">Ghi chú nhỏ ở cuối phiếu</p>')).toEqual([]);
    expect(await low("truot.pdf", '<p style="font-size:7pt;color:#7a7a7a">Ghi chú nhỏ ở cuối phiếu</p>')).toEqual([expect.stringMatching(/^hard,contrast,page 1,source,.*4\.\d\d:1, needs 4\.5:1: #7a7a7a on #ffffff, 7 pt, "Ghi chú nhỏ ở cuối phiếu"/)]);
  });

  it("chữ lớn chỉ cần 3:1", async () => {
    expect(await low("lon.pdf", '<p style="font-size:20pt;color:#8c8c8c">Bảo hành</p>')).toEqual([]);
    expect(await low("lon-mo.pdf", '<p style="font-size:20pt;color:#a0a0a0">Bảo hành</p>')).toEqual([expect.stringMatching(/needs 3:1/)]);
  });

  it("nền là thứ vẽ ngay dưới chữ: ô màu, ảnh nửa sáng nửa tối", async () => {
    expect(await low("o.pdf", '<p style="background:#1f3a5f;color:#fff;padding:8px">Bảo hành 24 tháng</p>')).toEqual([]);
    expect(await low("o-sang.pdf", '<p style="background:#ffe600;color:#fff;padding:8px">Bảo hành 24 tháng</p>')).toEqual([expect.stringMatching(/#ffffff on #ffe600/)]);
    expect(await low("anh.pdf", '<p style="background:linear-gradient(90deg,#111 50%,#eee 50%);color:#fff;padding:8px;font-size:16pt;width:300px;white-space:nowrap">Bảo hành hai mươi tư tháng</p>')).toEqual([expect.stringMatching(/^hard,contrast/)]);
  });

  it("chữ gạch bỏ: vạch gạch là nét vẽ, không phải nền", async () => {
    const struck = (css: string, text = "Giá niêm yết 3.500.000 đ mỗi cái"): string => `<p style="${css}"><s>${text}</s></p>`;
    const long = "Giá niêm yết 3.500.000 đ mỗi cái, áp dụng cho khách mua lẻ tới hết tháng mười hai";
    expect(await low("gach.pdf", ["font-size:7pt", "font-size:11pt", "font-size:12pt", "font-size:11pt;font-weight:bold", "font-size:30pt", "text-decoration-color:#d22"].map((c) => struck(c)).join("") + struck("font-size:11pt", long) + `<p>${long.slice(0, 40)}<s>${long.slice(40)}</s></p>` + '<p style="text-decoration:line-through double">Điều khoản đã bỏ khỏi hợp đồng này</p>')).toEqual([]);
    expect(await low("gach-mo.pdf", struck("color:#a0a0a0"))).toEqual([expect.stringMatching(/#a0a0a0 on #ffffff/)]);
    // Dải dày cùng màu chữ thì che mất chữ thật.
    expect(await low("dai-day.pdf", '<p style="background:linear-gradient(#fff 45%,#1c2126 45%,#1c2126 63%,#fff 63%)">Giá niêm yết 3.500.000 đ mỗi cái</p>')).toEqual([expect.stringMatching(/^hard,contrast/)]);
  });

  it("trang có UserUnit: cả dòng được đo, không chỉ nửa đầu", async () => {
    const at = (ink: string) => pdfOf([{ w: 300, h: 420, userUnit: 2, draw: block(150, 180, 150, 60, ink) + line("Noi com dien giam gia thang nay", 20, 200, 16, "0 0 0") }]);
    const seen = async (name: string, ink: string): Promise<string[]> => {
      writeFileSync(join(dir, name), at(ink));
      return findings((await run([name])).out).filter((l) => l.includes("contrast"));
    };
    expect(await seen("uu-dam.pdf", "0.25 0.25 0.25")).toEqual([expect.stringMatching(/^hard,contrast/)]);
    expect(await seen("uu-nhat.pdf", "0.9 0.9 0.9")).toEqual([]);
  });

  it("chữ trùng màu nền: nói là không thấy được", async () => {
    expect(await low("an.pdf", '<p style="color:#fff">Dòng này không ai thấy</p>')).toEqual([expect.stringMatching(/"Dòng này không ai thấy" cannot be seen/)]);
  });

  it("chữ chìm nghiêng cỡ lớn là cố ý nhạt", async () => {
    expect(await low("chim.pdf", '<p style="position:absolute;top:400px;left:100px;font-size:80pt;color:#eee;transform:rotate(-35deg)">BẢN NHÁP</p>')).toEqual([]);
  });
});

describe("Word, PowerPoint, Excel qua LibreOffice", () => {
  /** LibreOffice giả: nhận đúng đối số của bản thật, trả về một PDF có sẵn. */
  const fake = (name: string, code: string): string => {
    const f = join(dir, name);
    writeFileSync(f, `const fs = require("node:fs"), path = require("node:path");\nconst a = process.argv.slice(2);\nconst out = path.join(a[a.indexOf("--outdir") + 1], "in.pdf");\n${code}`);
    return f;
  };

  it("vẽ rồi đo tương phản; slide ẩn không làm lệch số slide", async () => {
    const pdf = await page("hai-trang.pdf", '<h1>Một</h1><p style="page-break-before:always;color:#999">Chữ mờ ở trang hai</p>');
    writeFileSync(join(dir, "an.pptx"), pptx([SLIDES[0]!, SLIDES[1]!, SLIDES[1]!], { attrs: ["", ' show="0"', ""] }));
    const soffice = fake("soffice.cjs", `if (!a.includes("--headless") || !a[0].startsWith("-env:UserInstallation=file:")) process.exit(9);\nfs.copyFileSync(${JSON.stringify(join(dir, pdf))}, out);`);
    const { out } = await run(["an.pptx"], { DK_SOFFICE: soffice });
    expect(out).toContain("LibreOffice, pdf.js");
    expect(findings(out)).toEqual([expect.stringMatching(/^hard,contrast,slide 3,agent,.*#999999 on #ffffff/)]);
  });

  it("tệp nhập một tài liệu khác thì không mở bằng phần mềm nào", async () => {
    const pdf = await page("mot.pdf", GOOD);
    const mark = join(dir, "da-chay.txt");
    const soffice = fake("ghi-lai.cjs", `fs.writeFileSync(${JSON.stringify(mark)}, "");\nfs.copyFileSync(${JSON.stringify(join(dir, pdf))}, out);`);
    // Mẩu HTML nhúng trỏ tới ảnh ở máy khác: LibreOffice 26.2 đã lấy ảnh đó (đo 30/12/2026).
    const type = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const rels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${type}/styles" Target="styles.xml"/><Relationship Id="rId7" Type="${type}/aFChunk" Target="chunk.html"/></Relationships>`;
    writeFileSync(join(dir, "nhung.docx"), docx([wp("Báo giá", { style: "Title" }), '<w:altChunk r:id="rId7"/>', wp(LONG)], { parts: { "word/_rels/document.xml.rels": rels, "word/chunk.html": '<img src="http://a.example/x.png">' } }));
    const { out, code } = await run(["nhung.docx", "--strict"], { DK_SOFFICE: soffice });
    expect(out).toMatch(/contrast,hard,"not measured: not drawn: it imports another document \(chunk\.html\)/);
    expect([code, existsSync(mark)]).toEqual([1, false]);
    writeFileSync(join(dir, "thuong.docx"), docx());
    expect((await run(["thuong.docx"], { DK_SOFFICE: soffice })).out).toMatch(/contrast,hard,ok/);
    expect(existsSync(mark)).toBe(true);
  });

  it("ô nằm ngoài vùng in: người mở bảng tính vẫn thấy, nên vẽ thêm một bản không vùng in để đo màu", async () => {
    const names = `<definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">'Doanh thu'!$A$1:$C$4</definedName><definedName name="ThueSuat">0.08</definedName></definedNames>`;
    const after = '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup paperSize="9" scale="50"/>';
    const note: V[][] = [...SHEET.slice(0, 4), [], [undefined, undefined, undefined, undefined, "Giá chưa gồm thuế"]];
    const [inside, all] = [await page("vung-in.pdf", GOOD + '<p style="color:#a8a8a8">Chữ mờ trong vùng</p>'), await page("ca-trang.pdf", GOOD + '<p style="color:#a8a8a8">Chữ mờ trong vùng</p><p style="color:#e3e9f0">Giá chưa gồm thuế</p>')];
    const saved = join(dir, "lan-hai.xlsx");
    const soffice = fake("vung-in.cjs", `const n = ${JSON.stringify(join(dir, "dem.txt"))};\nconst first = !fs.existsSync(n);\nfs.appendFileSync(n, "x");\nif (!first) fs.copyFileSync(a.at(-1), ${JSON.stringify(saved)});\nfs.copyFileSync(first ? ${JSON.stringify(join(dir, inside))} : ${JSON.stringify(join(dir, all))}, out);`);
    rmSync(join(dir, "dem.txt"), { force: true });
    writeFileSync(join(dir, "vung-in.xlsx"), xlsx([{ rows: note, after }], { names }));
    const { out, code } = await run(["vung-in.xlsx", "--strict"], { DK_SOFFICE: soffice });
    expect(findings(out).filter((l) => l.includes(",contrast,"))).toEqual([expect.stringMatching(/^hard,contrast,printed page 1,agent,.*"Chữ mờ trong vùng"/), expect.stringMatching(/^hard,contrast,page 1 without the print area,agent,.*#e3e9f0 on #ffffff.*"Giá chưa gồm thuế"/)].sort((x, y) => (String(x) < String(y) ? -1 : 0)));
    expect(out).toContain("Doanh thu: 1 cell outside the print area (E6): contrast measured, not on the page sheet");
    expect(code).toBe(1);
    const second = new OfficeFile(readFileSync(saved));
    expect(second.xml("xl/workbook.xml")!.all("s:definedName").map((x) => x.attr("name"))).toEqual(["ThueSuat"]);
    expect(second.xml("xl/worksheets/sheet1.xml")!.at("s:pageSetup")).toBeUndefined();
    // Mọi ô nằm trong vùng in thì không vẽ thêm lần nào.
    rmSync(join(dir, "dem.txt"), { force: true });
    writeFileSync(join(dir, "du-vung.xlsx"), xlsx([{ rows: SHEET.slice(0, 4), after }], { names }));
    await run(["du-vung.xlsx"], { DK_SOFFICE: soffice });
    expect(readFileSync(join(dir, "dem.txt"), "utf8")).toBe("x");
  });

  it("công thức không kèm kết quả: đọc lỗi trên trang in; vẽ hết mà không lỗi thì coi là đã đo", async () => {
    // Tệp do script ghi: có công thức, không có số. Hàm lạ nên phần đọc cấu trúc cũng không tự tính được.
    const rows = SHEET.map((r, i) => (i === 3 ? [r[0], r[1], { f: "AVERAGE(C2:C3)", s: 2 }] : r));
    writeFileSync(join(dir, "khong-so.xlsx"), xlsx([{ rows }]));
    const drawn = async (name: string, text: string, ...more: string[]) => {
      const pdf = await page(`${name}.pdf`, `<h1>Doanh thu</h1><p>${text}</p>`);
      const soffice = fake(`${name}.cjs`, `fs.copyFileSync(${JSON.stringify(join(dir, pdf))}, out);`);
      return run(["khong-so.xlsx", "--strict", ...more], { DK_SOFFICE: soffice });
    };
    const clean = await drawn("so-du", "1.115.000");
    expect(findings(clean.out)).toEqual([]);
    expect([clean.out.includes("status: \"pass: 1 file"), clean.code]).toEqual([true, undefined]);
    const bad = await drawn("so-loi", "#DIV/0! và #DIV/0!");
    expect(findings(bad.out)).toEqual([expect.stringMatching(/^hard,formula-error,printed page 1,agent,"2 cells show an error once calculated: #DIV\/0! on printed page 1"$/)]);
    expect(bad.code).toBe(1);
    // LibreOffice không biết hàm mới của Excel cũng hiện #NAME?: chưa phải lỗi của tệp, nhưng cũng chưa phải là đạt.
    const name = await drawn("ham-la", "#NAME?");
    expect(findings(name.out)).toEqual([]);
    expect(name.out).toMatch(/formula-error,hard,"not measured: LibreOffice shows #NAME\? in 1 cell: a function it does not know, or a misspelt name"/);
    expect(name.code).toBe(1);
    // Chỉ xem một phần số trang thì phần còn lại vẫn là chưa đo.
    const pdf = await page("hai.pdf", '<h1>Doanh thu</h1><p style="page-break-before:always">#REF!</p>');
    const part = await run(["khong-so.xlsx", "--strict", "--pages", "1"], { DK_SOFFICE: fake("hai.cjs", `fs.copyFileSync(${JSON.stringify(join(dir, pdf))}, out);`) });
    expect(part.out).toMatch(/formula-error,hard,"not measured: 1 formula carries no stored result/);
    expect(part.code).toBe(1);
  });

  it("vẽ bằng Office thật thì #NAME? là lỗi thật", () => {
    const at = (...texts: string[]) => ({ pages: texts.map((text, i) => ({ n: i + 1, text })) }) as unknown as Parameters<typeof drawnFaults>[0];
    const names = (n: number): string => `printed page ${n}`;
    expect(drawnFaults(at("1.000", "#NAME? #REF!"), names, true)).toEqual({ finding: { gate: "hard", check: "formula-error", where: "printed page 2", fix: "agent", detail: "2 cells show an error once calculated: #NAME? on printed page 2, #REF! on printed page 2" } });
    expect(drawnFaults(at("#NAME? #REF!"), names, false)).toMatchObject({ finding: { detail: "1 cell shows an error once calculated: #REF! on printed page 1" }, gap: expect.stringContaining("#NAME? in 1 cell") });
    expect(drawnFaults(at("mã #A12, #1"), names, true)).toEqual({});
    // Cột hẹp: lỗi cũng hiện thành "###" như số dài, nên chưa biết sau đó là gì.
    expect(drawnFaults(at("1.000", "Tổng ### 12"), names, false)).toEqual({ gap: expect.stringMatching(/^a column is too narrow for its value, shown as ### on printed page 2/) });
    expect(drawnFaults(at("### Mục 1", "C#"), names, false)).toEqual({ gap: expect.stringContaining("printed page 1") });
  });

  it("phông của tệp không có trên máy: nói đã vẽ bằng phông khác", () => {
    const drawn = (...names: string[]) => ({ pages: [{ fonts: names.map((name) => ({ name, embedded: true })) }] }) as unknown as Parameters<typeof swappedFonts>[1];
    expect(swappedFonts(["Arial", "Be Vietnam Pro"], drawn("ArialMT", "LiberationSans"))).toEqual(["Be Vietnam Pro"]);
    expect(swappedFonts(["Times New Roman", "Segoe UI"], drawn("TimesNewRomanPS-BoldMT", "SegoeUI-Semibold"))).toEqual([]);
  });

  it("LibreOffice hỏng: ghi chưa đo kèm lý do, --strict không cho đạt", async () => {
    writeFileSync(join(dir, "a.docx"), docx());
    const { out, code } = await run(["a.docx", "--strict"], { DK_SOFFICE: fake("hong.cjs", 'console.log("Error: source file could not be loaded");') });
    expect(out).toMatch(/status: "not fully measured: 0 hard failures in what was read, but 1 file has hard checks left unmeasured \(LibreOffice made no PDF \(Error: source file could not be loaded\)\)"/);
    expect(out).toMatch(/contrast,hard,"not measured: LibreOffice made no PDF/);
    expect(code).toBe(1);
  });

  it("tệp trỏ tới máy khác: không mở bằng Office thật; LibreOffice chạy với hồ sơ đã khoá", async () => {
    // Word thật lấy ảnh này ngay lúc mở (đo 29/12/2026 bằng một máy chủ ở localhost): người gửi tệp biết ai đang mở nó, từ đâu.
    const link = (type: string, target: string): string => `<Relationship Id="rId${type.length}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}" TargetMode="External"/>`;
    writeFileSync(join(dir, "xa.docx"), docx([wp(LONG), picture("Ảnh ở máy khác").replace('r:embed="rId9"', 'r:link="rId5"'), wp(LONG)], { parts: {
      "word/_rels/document.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${link("image", "http://theo-doi.example/a.png")}${link("hyperlink", "https://vi-du.example/")}</Relationships>`,
    } }));
    const real = await run(["xa.docx", "--office", "--strict"]);
    expect(real.out).toContain('contrast,hard,"not measured: not opened in Office, which would contact http://theo-doi.example/a.png while opening it: leave out --office"');
    expect(real.out).toContain("1 picture is linked, not stored in the file (http://theo-doi.example/a.png): a reader who cannot reach it sees an empty box");
    expect(real.code).toBe(1);
    const seen = join(dir, "ho-so.xcu");
    const pdf = await page("xa.pdf", GOOD);
    const libre = await run(["xa.docx", "--strict"], { DK_SOFFICE: fake("khoa.cjs", `fs.copyFileSync(path.join(require("node:url").fileURLToPath(a[0].split("=")[1]), "user", "registrymodifications.xcu"), ${JSON.stringify(seen)});\nfs.copyFileSync(${JSON.stringify(join(dir, pdf))}, out);`) });
    expect([libre.code, libre.out.includes("status: \"pass: 1 file")]).toEqual([undefined, true]);
    const set = Object.fromEntries([...readFileSync(seen, "utf8").matchAll(/oor:name="(\w+)" oor:op="fuse"><value>([^<]*)</g)].map((m) => [m[1], m[2]]));
    // Cổng 9 của chính máy này: không có ai nghe, nên yêu cầu nào lọt qua các khoá cũng không ra khỏi máy.
    const dead = Object.fromEntries(["HTTP", "HTTPS", "FTP"].flatMap((p) => [[`ooInet${p}ProxyName`, "127.0.0.1"], [`ooInet${p}ProxyPort`, "9"]]));
    expect(set).toEqual({ BlockUntrustedRefererLinks: "true", MacroSecurityLevel: "3", DisableMacrosExecution: "true", ooInetProxyType: "2", ooInetNoProxy: "", ...dead });
  });

  it("máy thiếu công cụ: nói thiếu gì và làm sao có", async () => {
    const { out, code } = await run(["a.docx", "--strict"], { DK_HOME: join(dir, "trong") });
    expect(out).toContain("pdf.js is not downloaded, and LibreOffice was not found");
    expect(out).toContain("setup --docs");
    expect(out).toContain("DK_SOFFICE");
    expect(code).toBe(1);
  });

  it("không để lại thư mục tạm, không khoá tệp của người dùng", async () => {
    const seen = join(dir, "noi-lam.txt");
    await run(["a.docx"], { DK_SOFFICE: fake("ghi.cjs", `fs.writeFileSync(${JSON.stringify(seen)}, a.at(-1));`) });
    const work = readFileSync(seen, "utf8");
    expect(work).not.toContain(dir);
    expect(existsSync(work)).toBe(false);
  });

  it("bị dừng giữa chừng (Ctrl+C): tắt bộ vẽ, xoá bản sao của tài liệu, cả tệp tạm của LibreOffice", async () => {
    const seen = join(dir, "dang-ve.json");
    rmSync(seen, { force: true });
    const before = process.listeners("exit");
    const slow = fake("cham.cjs", `fs.writeFileSync(path.join(process.env.TEMP, "lu1.tmp"), "nội dung");\nfs.writeFileSync(${JSON.stringify(`${seen}~`)}, JSON.stringify([a.at(-1), path.join(process.env.TMPDIR, "lu1.tmp"), process.pid]));\nfs.renameSync(${JSON.stringify(`${seen}~`)}, ${JSON.stringify(seen)});\nsetTimeout(() => {}, 60000);`);
    const r = new Renderer(process.env, slow, false);
    const work = r.pdf(docx(), new OfficeFile(docx())).catch((e: Error) => e.message);
    await expect.poll(() => existsSync(seen), { timeout: 20_000 }).toBe(true);
    const [input, temp, pid] = JSON.parse(readFileSync(seen, "utf8")) as [string, string, number];
    expect([existsSync(input), existsSync(temp)]).toEqual([true, true]);
    // Đúng việc mà node gọi lúc tiến trình thoát.
    for (const quit of process.listeners("exit").filter((l) => !before.includes(l))) (quit as (code: number) => void)(130);
    expect([existsSync(input), existsSync(temp), existsSync(dirname(temp))]).toEqual([false, false, false]);
    await expect.poll(() => { try { return process.kill(pid, 0); } catch { return "đã tắt"; } }, { timeout: 5_000 }).toBe("đã tắt");
    expect(await work).toContain("LibreOffice made no PDF");
    r.close();
    expect(process.listeners("exit")).toEqual(before);
  });
});

describe("setup --docs", () => {
  const setup = async (env: Record<string, string | undefined>, ...argv: string[]): Promise<{ out: string; code: number | undefined }> => {
    let out = "";
    process.exitCode = undefined;
    // Engine có sẵn (chính node), để setup không tải 20 MB trong bài thử.
    await main({ argv: ["setup", "--no-browser", ...argv], stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env, ...cache, IMPECCABLE_BIN: process.execPath, DK_SOFFICE: undefined, DK_PDFJS: undefined, PATH: "", Path: "", ProgramFiles: "", "ProgramFiles(x86)": "", ProgramW6432: "", ...env }, home: "", cwd: dir } });
    const code = process.exitCode as number | undefined;
    process.exitCode = undefined;
    return { out, code };
  };

  it("đủ hai thứ thì nói tìm thấy ở đâu; thiếu LibreOffice thì nói mất phép đo nào và làm sao có", async () => {
    const { out, code } = await setup({ DK_SOFFICE: process.execPath }, "--docs");
    expect(out).toMatch(/^pdfjs: "?found: .*pdfjs[\\/]+6\.\d+\.\d+"?$/m);
    expect(out).toMatch(/^libreoffice: "?found: /m);
    expect(out).toContain("design-kit check-doc <file|dir> --strict");
    expect(code).toBeUndefined();
    const bare = await setup({}, "--docs");
    if (process.platform === "win32") {
      expect(bare.out).toContain("not found: PDF files can be checked in full, Word, PowerPoint and Excel files without contrast");
      expect(bare.out).toContain("Install LibreOffice");
    }
  });

  it("không có --docs thì không nhắc tới, không tải", async () => {
    const { out } = await setup({ DK_HOME: join(dir, "trong-2") });
    expect(out).not.toMatch(/pdf\.?js|LibreOffice/i);
    expect(existsSync(join(dir, "trong-2"))).toBe(false);
  });

  it("DK_SOFFICE hay DK_PDFJS trỏ sai thì dừng", async () => {
    for (const env of [{ DK_SOFFICE: join(dir, "khong-co") }, { DK_PDFJS: dir }]) {
      const { out, code } = await setup(env, "--docs");
      expect(out).toMatch(/DK_SOFFICE does not exist|DK_PDFJS has no build/);
      expect(code).toBe(2);
    }
  });
});

describe("pdf.js ghim", () => {
  it("bản tải về đủ phần cần, đúng phiên bản", () => {
    const at = findPdfjs(cache)!;
    expect(JSON.parse(readFileSync(join(at, "package.json"), "utf8"))).toMatchObject({ version: PDFJS_VERSION });
    for (const f of ["LICENSE", "build/pdf.min.mjs", "build/pdf.worker.min.mjs", "cmaps/Adobe-Japan1-UCS2.bcmap", "wasm/openjpeg.wasm"]) expect(existsSync(join(at, f)), f).toBe(true);
  });

  it("DK_PDFJS trỏ sai thì báo, không lặng lẽ dùng bản khác", async () => {
    const { out, code } = await run(["sach.pdf"], { DK_PDFJS: dir });
    expect(out).toContain("DK_PDFJS has no build/pdf.min.mjs");
    expect(code).toBe(2);
  });

  it("mở gói .tgz: chỉ lấy tệp được nhận, bỏ đường dẫn leo ra ngoài", async () => {
    const { gzipSync } = await import("node:zlib");
    const entry = (name: string, data: string): Buffer => {
      const h = Buffer.alloc(512);
      h.write(name, 0);
      h.write(data.length.toString(8).padStart(11, "0"), 124);
      h.write("0", 156);
      return Buffer.concat([h, Buffer.from(data), Buffer.alloc((512 - (data.length % 512)) % 512)]);
    };
    const tgz = gzipSync(Buffer.concat([entry("package/build/a.mjs", "một"), entry("package/../../b.mjs", "x"), entry("package/README.md", "y"), Buffer.alloc(1024)]));
    expect(untar(tgz, /\.mjs$/).map((f) => f.name)).toEqual(["build/a.mjs"]);
  });
});
