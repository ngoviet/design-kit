import { beforeAll, describe, expect, it } from "vitest";
import { BASE, pageRows, run } from "./gate.js";

// Các cặp trang của đợt 4 (22/12/2026): `-dung` từng bị báo nhầm hoặc là trang đối chứng, `-sai` phải bị báo.
const fx = (names: string[]): string[] => names.map((n) => `test/fixtures/${n}.html`);
const FLAGS = [...BASE.filter((f) => f !== "--no-copy"), "--no-density", "--no-hover", "--focus", "0", "--jobs", "3"];

describe("pairs measured at 1280", () => {
  let out = "";
  beforeAll(async () => {
    const pages = ["dai-so-bang-dung", "dai-so-bang-sai", "ngoac-vuong-dung", "ngoac-vuong-sai", "nhan-truong-dung", "nhan-truong-sai", "phan-trang-bang-dung", "phan-trang-bang-sai",
      "khong-co-dung", "khong-co-sai", "gio-trong-dung", "gio-trong-sai", "tro-chuyen-dung", "tro-chuyen-sai", "dau-thang-cot-dung", "dau-thang-cot-sai",
      "chu-nho-khung-toi-sai", "chu-nho-than-toi-sai", "chu-phu-khung-toi-dung", "chu-chay-khong-nut-sai", "chu-chay-nut-an-sai", "chu-chay-nut-dung-dung", "khung-xuong-sai",
      "anh-lap-o-dung", "anh-lap-o-sai", "lien-ket-phu-the-dung", "lien-ket-phu-the-sai", "phong-he-thong-dung", "phong-he-thong-sai",
      "cat-vung-ve-sai", "cat-vung-ve-tran-sai", "cat-chua-le-dung", "cat-chua-le-sai", "cat-le-chu-hai-dong-sai", "cat-le-chu-hai-dong-thuong-sai", "ke-cach-lam-dung", "ke-cach-lam-sai"];
    out = (await run(["check", ...fx(pages), ...FLAGS, "--viewports", "1280"])).out;
  }, 400_000);
  /** Mã phần tử của từng dòng, theo thứ tự in. */
  const ids = (page: string, check: string): string[] => pageRows(out, page, check).map((l) => /#([\w-]+)/.exec(l)?.[1] ?? l);

  it("copy: numbers of a dashboard are not boasting; a strip that boasts still is", () => {
    expect(ids("dai-so-bang-dung", "copy")).toEqual([]);
    expect(ids("dai-so-bang-sai", "copy")).toEqual(["chi-so"]);
  });
  it("copy: a bracket is a placeholder only when it names a field or gives an instruction", () => {
    expect(ids("ngoac-vuong-dung", "copy")).toEqual([]);
    expect(ids("ngoac-vuong-sai", "copy").sort()).toEqual(["chen", "gio", "lien-he", "mo-ta", "san-pham", "ten", "tieng-anh"]);
  });
  it("copy: field labels, a kanban column, chat messages and a '# Đơn' column title are the page's own words", () => {
    for (const p of ["nhan-truong-dung", "tro-chuyen-dung", "dau-thang-cot-dung"]) expect([p, ids(p, "copy")]).toEqual([p, []]);
    expect(ids("nhan-truong-sai", "copy").sort()).toEqual(["ban-quyen", "gia", "ten", "viec"]);
    expect(ids("tro-chuyen-sai", "copy")).toEqual(["tra-loi-1", "tra-loi-2"]);
    expect(ids("dau-thang-cot-sai", "copy")).toEqual(["muc"]);
  });
  it("copy: text that explains the build to the reader; privacy promises, buttons and marked text stay", () => {
    expect(ids("ke-cach-lam-dung", "copy")).toEqual([]);
    expect(ids("ke-cach-lam-sai", "copy").sort()).toEqual(["bang", "chay", "gia", "kho", "mau"]);
  });
  it("guide: paging under a table is not a step, a wizard is", () => {
    expect(ids("phan-trang-bang-dung", "guide")).toEqual([]);
    expect(ids("phan-trang-bang-sai", "guide")).toEqual(["tiep"]);
  });
  it("guide: good news and feature bullets are not empty states; common empty messages are", () => {
    for (const p of ["khong-co-dung", "gio-trong-dung"]) expect([p, ids(p, "guide")]).toEqual([p, []]);
    expect(ids("khong-co-sai", "guide")).toEqual(["xe", "hoa-don", "tim"]);
    expect(ids("gio-trong-sai", "guide")).toEqual(["gio", "don", "bao"]);
  });
  it("body-size: the main text color may sit on a wrapper; helper text in another color stays out", () => {
    for (const p of ["chu-nho-khung-toi-sai", "chu-nho-than-toi-sai"]) expect([p, ids(p, "body-size")]).toEqual([p, ["than", "than-hai"]]);
    expect(ids("chu-phu-khung-toi-dung", "body-size")).toEqual([]);
  });
  it("pause: the control must belong to the moving strip; running text is not cut-off text", () => {
    expect(pageRows(out, "chu-chay-khong-nut-sai", "pause")).toHaveLength(1);
    expect(pageRows(out, "chu-chay-nut-an-sai", "pause")).toHaveLength(1);
    expect(pageRows(out, "chu-chay-nut-dung-dung", "pause")).toEqual([]);
    for (const p of ["chu-chay-khong-nut-sai", "chu-chay-nut-an-sai", "chu-chay-nut-dung-dung"]) expect([p, pageRows(out, p, "text-clip")]).toEqual([p, []]);
    expect(pageRows(out, "khung-xuong-sai", "pause").join()).toMatch(/div#xuong.*aria-busy/);
  });
  it("css img-size: an image that fills a cell of fixed height moves nothing", () => {
    expect(ids("anh-lap-o-dung", "css")).toEqual([]);
    expect(ids("anh-lap-o-sai", "css")).toEqual(["anh-luoi", "anh-doi"]);
  });
  it("text-covered: a see-through stretched link covers nothing, a painted one does", () => {
    expect(ids("lien-ket-phu-the-dung", "text-covered")).toEqual([]);
    expect(ids("lien-ket-phu-the-sai", "text-covered")).toEqual(["ten", "ta"]);
  });
  it("font: fonts that ship with a system are not web fonts", () => {
    expect(pageRows(out, "phong-he-thong-dung", "font")).toEqual([]);
    expect(pageRows(out, "phong-he-thong-sai", "font")).toEqual([expect.stringContaining("Inter")]);
  });
  it("text-clip: paint containment cuts like overflow: clip, overflow-clip-margin gives room", () => {
    expect(ids("cat-vung-ve-sai", "text-clip")).toEqual(["mat-dau", "mat-chu"]);
    expect(pageRows(out, "cat-vung-ve-sai", "text-clip").join("\n")).toMatch(/by content-visibility: auto[^]*by contain: content/);
    expect(ids("cat-vung-ve-tran-sai", "text-clip")).toEqual(["mat-dau", "mat-chu"]);
    expect(ids("cat-chua-le-dung", "text-clip")).toEqual([]);
    expect(ids("cat-chua-le-sai", "text-clip")).toEqual(["du-dau"]);
  });
  it("body-lh: two lines trimmed by text-box are still two lines", () => {
    expect(ids("cat-le-chu-hai-dong-sai", "body-lh")).toEqual(["hai-dong"]);
    expect(ids("cat-le-chu-hai-dong-thuong-sai", "body-lh")).toEqual(["hai-dong"]);
  });
});

describe("pairs measured at 390", () => {
  let out = "";
  beforeAll(async () => {
    out = (await run(["check", ...fx(["so-do-nhan-html-dung", "so-do-nhan-html-sai", "scope-cao-man-dung", "scope-cao-man-sai", "khoi-ma-cuon-dung", "khoi-ma-cuon-sai", "ngat-chu-dung", "ngat-chu-sai"]), ...FLAGS, "--viewports", "390"])).out;
  }, 240_000);
  it("text-min: HTML labels inside a diagram that shrinks with the screen", () => {
    expect(pageRows(out, "so-do-nhan-html-sai", "text-min")).toHaveLength(4);
    expect(pageRows(out, "so-do-nhan-html-sai", "text-min").join()).toMatch(/div#nhan .*5\.\dpx rendered/);
    expect(pageRows(out, "so-do-nhan-html-dung", "text-min")).toEqual([]);
  });
  it("css vh-full: :scope is the root of its @scope", () => {
    expect(pageRows(out, "scope-cao-man-sai", "css").join()).toContain("vh-full");
    expect(pageRows(out, "scope-cao-man-dung", "css")).toEqual([]);
  });
  it("inner-scroll: a code block and a snap rail scroll on purpose, a table still hides columns", () => {
    expect(pageRows(out, "khoi-ma-cuon-dung", "inner-scroll")).toEqual([]);
    expect(pageRows(out, "khoi-ma-cuon-sai", "inner-scroll")).toHaveLength(1);
  });
  it("word-break: ordinary words and grouped numbers split by a narrow box, not codes, links or soft hyphens", () => {
    expect(pageRows(out, "ngat-chu-dung", "word-break")).toEqual([]);
    const bad = pageRows(out, "ngat-chu-sai", "word-break").join("\n");
    expect(bad).toMatch(/td#ten .*Trương/);
    expect(bad).toMatch(/td#gia .*1\.250\.000/);
    expect(bad).toMatch(/button#nut .*Download/);
    expect(pageRows(out, "ngat-chu-sai", "word-break")).toHaveLength(3);
  });
});
