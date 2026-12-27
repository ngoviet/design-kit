import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, Page } from "playwright-core";
import { launchBrowser, startServer } from "../src/browser.js";
import { loadCopyRules, probeCopy } from "../src/copy.js";
import { probeCss } from "../src/csscheck.js";
import { coveredHits } from "../src/lost.js";
import { probePage, probePause, settleAnimations } from "../src/probe.js";
import { check, root, rows as gateRows } from "./gate.js";

// Các cặp trang của đợt 4 (22/12/2026): `-dung` từng bị báo nhầm hoặc là trang đối chứng, `-sai` phải bị báo. Gọi thẳng các hàm đo trong một trình
// duyệt: chạy cả cổng cho gần năm mươi trang thì mất nhiều phút.
let browser: Browser;
let server: Awaited<ReturnType<typeof startServer>>;
let page: Page;
beforeAll(async () => {
  browser = (await launchBrowser(process.env)).browser;
  server = await startServer(root);
  page = await browser.newPage();
}, 120_000);
afterAll(async () => {
  await browser.close();
  server.server.close();
});

/** Phát hiện của mọi phép đo trên một fixture, mỗi dòng "chỗ | lời", theo tên phép đo của cổng. */
async function look(name: string, width = 1280): Promise<Record<string, string[]>> {
  await page.setViewportSize({ width, height: width < 500 ? 844 : 800 });
  await page.goto(`${server.origin}/test/fixtures/${name}.html`, { waitUntil: "load" });
  await page.evaluate(settleAnimations, 1500);
  const p = await page.evaluate(probePage);
  const line = (list: Array<{ where: string; value?: string; detail?: string }>): string[] => list.map((h) => `${h.where} | ${h.value ?? h.detail}`);
  return {
    guide: line([...p.vagueNext, ...p.emptyDeadEnd]), "body-size": line(p.bodySmall), "body-lh": line(p.bodyTight), "text-min": line(p.textMin), "text-clip": line(p.textClip),
    font: line(p.fontFallback), "inner-scroll": line(p.innerScroll), "word-break": line(p.wordBreak),
    copy: line((await page.evaluate(probeCopy, loadCopyRules())).copy), pause: line(await page.evaluate(probePause)), css: line(await page.evaluate(probeCss, [])), "text-covered": line(await coveredHits(page)),
  };
}
const rows = async (name: string, check: string, width?: number): Promise<string[]> => (await look(name, width))[check]!;
/** Mã phần tử của từng dòng. */
const ids = async (name: string, check: string, width?: number): Promise<string[]> => (await rows(name, check, width)).map((l) => /#([\w-]+)/.exec(l)?.[1] ?? l);

describe("pairs measured at 1280", () => {
  it("copy: numbers of a dashboard are not boasting; a strip that boasts still is", async () => {
    expect(await ids("dai-so-bang-dung", "copy")).toEqual([]);
    expect(await ids("dai-so-bang-sai", "copy")).toEqual(["chi-so"]);
  });
  it("copy: a bracket is a placeholder only when it names a field or gives an instruction", async () => {
    expect(await ids("ngoac-vuong-dung", "copy")).toEqual([]);
    expect((await ids("ngoac-vuong-sai", "copy")).sort()).toEqual(["chen", "gio", "lien-he", "mo-ta", "san-pham", "ten", "tieng-anh"]);
  });
  it("copy: field labels, a kanban column, chat messages and a '# Đơn' column title are the page's own words", async () => {
    for (const p of ["nhan-truong-dung", "tro-chuyen-dung", "dau-thang-cot-dung"]) expect([p, await ids(p, "copy")]).toEqual([p, []]);
    expect((await ids("nhan-truong-sai", "copy")).sort()).toEqual(["ban-quyen", "gia", "ten", "viec"]);
    expect(await ids("tro-chuyen-sai", "copy")).toEqual(["tra-loi-1", "tra-loi-2"]);
    expect(await ids("dau-thang-cot-sai", "copy")).toEqual(["muc"]);
  });
  it("copy: text that explains the build to the reader; privacy promises, buttons and marked text stay", async () => {
    expect(await ids("ke-cach-lam-dung", "copy")).toEqual([]);
    expect((await ids("ke-cach-lam-sai", "copy")).sort()).toEqual(["bang", "chay", "gia", "kho", "mau"]);
  });
  it("guide: paging under a table is not a step, a wizard is", async () => {
    expect(await ids("phan-trang-bang-dung", "guide")).toEqual([]);
    expect(await ids("phan-trang-bang-sai", "guide")).toEqual(["tiep"]);
  });
  it("guide: good news and feature bullets are not empty states; common empty messages are", async () => {
    for (const p of ["khong-co-dung", "gio-trong-dung"]) expect([p, await ids(p, "guide")]).toEqual([p, []]);
    expect(await ids("khong-co-sai", "guide")).toEqual(["xe", "hoa-don", "tim"]);
    expect(await ids("gio-trong-sai", "guide")).toEqual(["gio", "don", "bao"]);
  });
  it("guide: the sentence has to end where an empty message ends", async () => {
    const hits = async (list: string[]): Promise<string[]> => {
      await page.setContent(`<!doctype html><html lang="vi"><title>t</title><main>${list.map((t, i) => `<section><h2>Mục</h2><div><p id="t${i}">${t}</p></div></section>`).join("")}<p>${"Chữ khác. ".repeat(60)}</p></main></html>`);
      return (await page.evaluate(probePage)).emptyDeadEnd.map((h) => list[Number(/#t(\d+)/.exec(h.where)![1])]!);
    };
    expect(await hits(["Không có phí ẩn nào", "Không có sự cố nào trong 30 ngày", "Không có con đường nào dễ dàng", "Có dữ liệu mới", "No data leaves your device", "No results? No payment.", "Không thấy đau sau khi nhổ răng", "Chưa có tài khoản?", "Không có thang máy"])).toEqual([]);
    const empty = ["Không có đơn hàng nào", "Chưa có hoá đơn nào", "Không có dữ liệu", "Không có kết quả phù hợp", "Không tìm thấy kết quả", "Danh sách trống", "Giỏ hàng của bạn đang trống", "Hiện chưa có sản phẩm nào", "Chưa có bình luận", "No results found", "No data available", "No orders yet", "Your cart is empty", "Nothing here yet"];
    expect(await hits(empty)).toEqual(empty);
  });
  it("body-size: the main text color may sit on a wrapper; helper text in another color stays out", async () => {
    for (const p of ["chu-nho-khung-toi-sai", "chu-nho-than-toi-sai"]) expect([p, await ids(p, "body-size")]).toEqual([p, ["than", "than-hai"]]);
    expect(await ids("chu-phu-khung-toi-dung", "body-size")).toEqual([]);
  });
  it("pause: the control must belong to the moving strip; running text is not cut-off text", async () => {
    for (const [p, n] of [["chu-chay-khong-nut-sai", 1], ["chu-chay-nut-an-sai", 1], ["chu-chay-nut-dung-dung", 0]] as const) {
      const r = await look(p);
      expect([p, r["pause"]!.length, r["text-clip"]]).toEqual([p, n, []]);
    }
    expect((await rows("khung-xuong-sai", "pause")).join()).toMatch(/div#xuong.*aria-busy/);
  });
  it("css img-size: an image that fills a cell of fixed height moves nothing", async () => {
    expect(await ids("anh-lap-o-dung", "css")).toEqual([]);
    expect(await ids("anh-lap-o-sai", "css")).toEqual(["anh-luoi", "anh-doi"]);
  });
  it("text-covered: a see-through stretched link covers nothing, a painted one does", async () => {
    expect(await ids("lien-ket-phu-the-dung", "text-covered")).toEqual([]);
    expect(await ids("lien-ket-phu-the-sai", "text-covered")).toEqual(["ten", "ta"]);
    // Vật che nằm trong shadow root của một web component, vỏ của nó không vẽ gì (26/12/2026).
    expect(await ids("che-chu-bong-sai", "text-covered")).toEqual(["ten", "dong"]);
  });
  it("text-covered: lines scrolled out of their own box are under nothing; lines that spill, or show under the next card, are", async () => {
    expect(await ids("cuon-rieng-dung", "text-covered")).toEqual([]);
    expect(await ids("cuon-rieng-sai", "text-covered")).toEqual(["tran", "bi-de"]);
  });
  it("font: fonts that ship with a system are not web fonts", async () => {
    expect(await rows("phong-he-thong-dung", "font")).toEqual([]);
    expect(await rows("phong-he-thong-sai", "font")).toEqual([expect.stringContaining("Inter")]);
  });
  it("text-clip: paint containment cuts like overflow: clip, overflow-clip-margin gives room", async () => {
    const lazy = await rows("cat-vung-ve-sai", "text-clip");
    expect(lazy.map((l) => /#([\w-]+)/.exec(l)?.[1])).toEqual(["mat-dau", "mat-chu"]);
    expect(lazy.join("\n")).toMatch(/by content-visibility: auto[^]*by contain: content/);
    expect(await ids("cat-vung-ve-tran-sai", "text-clip")).toEqual(["mat-dau", "mat-chu"]);
    expect(await ids("cat-chua-le-dung", "text-clip")).toEqual([]);
    expect(await ids("cat-chua-le-sai", "text-clip")).toEqual(["du-dau"]);
  });
  it("body-lh: two lines trimmed by text-box are still two lines", async () => {
    expect(await ids("cat-le-chu-hai-dong-sai", "body-lh")).toEqual(["hai-dong"]);
    expect(await ids("cat-le-chu-hai-dong-thuong-sai", "body-lh")).toEqual(["hai-dong"]);
  });
});

describe("pairs measured at 390", () => {
  it("text-min: a superscript, subscript or footnote number in readable text is not small text; a label hiding in <sup> is", async () => {
    expect(await rows("so-mu-dung", "text-min")).toEqual([]);
    expect(await rows("chi-so-tren-dung", "text-min")).toEqual([]);
    expect(await rows("chi-so-tren-sai", "text-min")).toEqual([expect.stringMatching(/^span\.nho "mét vuông" \| 10\.5px/)]);
    expect((await ids("so-mu-sai", "text-min")).sort()).toEqual(["dai", "mot-minh", "nen", "nhan", "pinyin", "qua-nho", "trong-chu-nho"]);
  });
  it("text-min: HTML labels inside a diagram that shrinks with the screen", async () => {
    const small = await rows("so-do-nhan-html-sai", "text-min", 390);
    expect(small).toHaveLength(4);
    expect(small.join("\n")).toMatch(/div#nhan .*5\.\dpx rendered/);
    expect(await rows("so-do-nhan-html-dung", "text-min", 390)).toEqual([]);
  });
  it("css vh-full: :scope is the root of its @scope", async () => {
    expect((await rows("scope-cao-man-sai", "css", 390)).join()).toContain("vh-full");
    expect(await rows("scope-cao-man-dung", "css", 390)).toEqual([]);
  });
  it("inner-scroll: a code block and a snap rail scroll on purpose, a table still hides columns", async () => {
    expect(await rows("khoi-ma-cuon-dung", "inner-scroll", 390)).toEqual([]);
    expect(await rows("khoi-ma-cuon-sai", "inner-scroll", 390)).toHaveLength(1);
  });
  it("word-break: ordinary words and grouped numbers split by a narrow box, not codes, links or soft hyphens", async () => {
    expect(await rows("ngat-chu-dung", "word-break", 390)).toEqual([]);
    const bad = await rows("ngat-chu-sai", "word-break", 390);
    expect(bad).toHaveLength(3);
    expect(bad.join("\n")).toMatch(/td#ten .*Trương[^]*td#gia .*1\.250\.000[^]*button#nut .*Download/);
  });
  it("word-break is a soft finding of the gate", async () => {
    expect(gateRows(await check("ngat-chu-sai", "--viewports", "390", "--focus", "0", "--no-density", "--no-hover"), "word-break")).toHaveLength(3);
  }, 240_000);
});
