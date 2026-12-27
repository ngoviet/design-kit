// Cỡ chữ theo người đọc, giãn chữ, đơn vị cỡ chữ, bàn phím ảo, NFC và ngôn ngữ từng phần.
import { describe, expect, it } from "vitest";
import { check, checkMany, rows } from "./gate.js";

describe("text-zoom, text-spacing, font-unit", () => {
  it("reports px text once per selector, text that spacing cuts, and a viewport-unit font-size", async () => {
    const out = await check("phong-chu-sai");
    const wide = rows(out, "text-zoom").filter((l) => !/light\/390$/.test(l));
    expect(wide).toHaveLength(2);
    expect(wide.join("\n")).toMatch(/p\.nhap,/);
    // Khổ điện thoại chỉ thêm phần mất chữ và tràn, không lặp lại hai dòng trên (22/12/2026).
    expect(rows(out, "text-zoom").filter((l) => /light\/390$/.test(l)).join("\n")).toMatch(/^\s+soft,text-zoom,page,page is 560px wide in a 390px screen[^\n]*$/);
    expect(wide[0]).toMatch(/p\.px,"text does not follow the reader's font size \(16px → 16px at 200%, 2 elements\)/);
    expect(rows(out, "text-spacing").join("\n")).toMatch(/div#hop-hai-dong .*at 390px/);
    expect(rows(out, "text-spacing").join("\n")).toMatch(/div#hop-hai-dong .*at 1280px/);
    expect(rows(out, "font-unit").join("\n")).toMatch(/h1,.*4vw/);
    // Luật nằm trong tệp @import cũng thấy.
    expect(rows(out, "font-unit").join("\n")).toMatch(/\.nhap,.*4\.2vw/);
    expect(out).toContain("pass: 1 pages");
  }, 120_000);
  it("leaves rem text, a clamp() with a rem part behind a variable, a smaller step on narrow layouts, transition: all, and data-zoom-ok", async () => {
    const out = await check("phong-chu-dung");
    for (const id of ["text-zoom", "text-spacing", "font-unit"]) expect(out).toContain(`${id},soft,ok`);
    // Đo xong phải trả trang về cỡ chữ cũ: motion nạp lại, còn --fresh đo focus trước đó không được báo lỗi.
    const fresh = await check("phong-chu-dung", "--viewports", "390,1280", "--fresh");
    for (const id of ["text-zoom", "text-spacing", "font-unit"]) expect(fresh).toContain(`${id},soft,ok`);
  }, 120_000);
  it("tries larger text at phone width too, where the tab bar and the compact header live", async () => {
    const { of } = await checkMany(["phong-chu-hep-sai", "phong-chu-hep-dung"], "--viewports", "390,1280", "--no-hover", "--no-density");
    const l = of("phong-chu-hep-sai", "text-zoom");
    expect(l.join("\n")).toMatch(/page is \d+px wide in a 390px screen with the reader's font size at 200%/);
    expect(l.join("\n")).toMatch(/text cut off with the reader's font size at 200%/);
    for (const x of l) expect(x).toMatch(/light\/390$/);
    expect(of("phong-chu-hep-dung", "text-zoom")).toEqual([]);
  }, 120_000);
  it("says px mixed with viewport units ignores the reader's size, and only pure viewport units defeat zooming", async () => {
    const { of } = await checkMany(["don-vi-px-dung", "don-vi-vw-sai"], "--viewports", "1280", "--no-hover", "--no-density");
    const px = of("don-vi-px-dung", "font-unit");
    expect(px).toHaveLength(3);
    for (const x of px) expect(x).toMatch(/viewport units and px ignores the reader's font size/);
    expect(of("don-vi-vw-sai", "font-unit").join("\n")).toMatch(/only in viewport units, so zooming cannot enlarge it/);
  }, 120_000);
});

describe("virtual-keyboard", () => {
  it("skips a field in a closed sheet, inert or slid off the screen", async () => {
    const { of, out } = await checkMany(["ban-phim-ao-tam-dong-dung", "ban-phim-ao-tam-dong-tab"], "--viewports", "390", "--no-hover", "--no-density");
    expect(of("ban-phim-ao-tam-dong-dung", "virtual-keyboard")).toEqual([]);
    expect(of("ban-phim-ao-tam-dong-tab", "virtual-keyboard")).toEqual([]);
    expect(out).toContain("virtual-keyboard,soft,ok");
  }, 120_000);


  it("reports a field a fixed bottom bar covers and a field a fixed box cannot scroll to; leaves a bar that lets go on short screens", async () => {
    const bad = await check("ban-phim-ao-sai", "--viewports", "390,1280x720");
    expect(rows(bad, "virtual-keyboard").join("\n")).toMatch(/input#sdt,"with the on-screen keyboard open \(420px left\) the focused field is covered by div\.thanh-duoi \(fixed\)/);
    expect(rows(bad, "virtual-keyboard").join("\n")).toMatch(/light\/390/);
    const box = await check("ban-phim-ao-hop", "--viewports", "390");
    expect(rows(box, "virtual-keyboard").join("\n")).toMatch(/input#mk,.*out of view .*cannot scroll it into view/);
    expect(await check("ban-phim-ao-hop", "--viewports", "390", "--query", "cuon=1")).toContain("virtual-keyboard,soft,ok");
    const good = await check("ban-phim-ao-dung", "--viewports", "390,1280x720");
    expect(rows(good, "virtual-keyboard")).toEqual([]);
    expect(good).toContain("virtual-keyboard,soft,ok");
    // Đo xong trang trở về khung đầy đủ: phần dính và tràn ngang không báo gì thêm.
    expect(rows(good, "sticky")).toEqual([]);
    // 320 không phải khổ được mở bàn phím: có 320 mà không có khổ điện thoại khác thì phép đo này chưa chạy (26/12/2026: bảng từng ghi ok).
    for (const sizes of ["1280x720", "320,1280"]) expect(await check("ban-phim-ao-sai", "--viewports", sizes), sizes).toContain("virtual-keyboard,soft,skipped");
    // Thanh cố định nằm trong shadow root của một web component.
    expect(rows(await check("ban-phim-ao-bong-sai", "--viewports", "390"), "virtual-keyboard").join("\n")).toMatch(/input#sdt,.*covered by div\.thanh \(fixed\)/);
  }, 240_000);

  it("measures only pages that ask the keyboard to resize them (by default Chrome, Firefox and Safari only cover the page)", async () => {
    const plain = await check("ban-phim-ao-mac-dinh", "--viewports", "390");
    expect(rows(plain, "virtual-keyboard")).toEqual([]);
    expect(plain).toMatch(/virtual-keyboard: the on-screen keyboard covers this page without resizing it/);
  }, 120_000);

  it("measures a phone held sideways too (150 px left)", async () => {
    const side = await check("ban-phim-ao-ngang", "--viewports", "390");
    const l = rows(side, "virtual-keyboard");
    expect(l.join("\n")).toMatch(/input#ten,"?with the on-screen keyboard open on a phone held sideways \(844x150 left\) the focused field is out of view/);
    expect(l.join("\n")).not.toMatch(/\(420px left\)/);
  }, 120_000);
});

describe("text-scale", () => {
  it("asks a rem page for <meta name=text-scale>, and a page with it to leave the root font size alone", async () => {
    const thieu = await check("ti-le-chu-thieu", "--viewports", "390");
    expect(rows(thieu, "text-scale").join("\n")).toMatch(/page,"sizes text in rem but has no <meta name=\\"text-scale\\" content=\\"scale\\">/);
    const goc = await check("ti-le-chu-goc", "--viewports", "390");
    expect(rows(goc, "text-scale").join("\n")).toMatch(/html,"has <meta name=\\"text-scale\\"> but sets the root font size/);
    expect(await check("ti-le-chu-dung", "--viewports", "390")).toContain("text-scale,soft,ok");
    // Chữ px: thẻ không giúp gì, text-zoom đã báo; không nhắc thêm.
    expect(rows(await check("phong-chu-sai", "--viewports", "390"), "text-scale")).toHaveLength(0);
  }, 180_000);
});

describe("nfc and lang-part", () => {
  it("reports letters typed as base + mark (text and alt), Han without lang, and English sentences split across spans", async () => {
    const out = await check("ngon-ngu-sai", "--viewports", "1280");
    expect(rows(out, "nfc").map((l) => l.split(",")[2])).toEqual(["p#roi", '"img[alt]"']);
    const l = rows(out, "lang-part").join("\n");
    expect(l).toMatch(/p#han,.*你好/);
    expect(l).toMatch(/p#anh,.*The children are playing/);
    expect(l).toMatch(/p#anh-2,.*She has been waiting/);
    expect(rows(out, "lang-part")).toHaveLength(3);
  }, 120_000);
  it("leaves precomposed Vietnamese, zh/ja/en spans, product names, addresses, code, data-lang-ok, unaccented Vietnamese and Ω", async () => {
    const out = await check("ngon-ngu-dung", "--viewports", "1280");
    expect(out).toContain("nfc,soft,ok");
    expect(out).toContain("lang-part,soft,ok");
  }, 120_000);
});
