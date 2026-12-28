// Hồ sơ TV: đi bằng phím mũi tên qua các ô của một form thật, và dải mép 5% ở dải phim cuộn ngang, thanh dính, màn không cuộn.
import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
import { checkMany, BASE, cell, own, run } from "./gate.js";

describe("tv-nav", () => {
  it("leaves closed selects, prefilled, number and list box fields the way a remote does; a slider is a real trap", async () => {
    const good = ["tv-chon-dung", "tv-dien-san-dung", "tv-mot-hang-dung", "tv-danh-sach-dung"];
    const { of } = await checkMany([...good, "tv-thanh-truot-sai"], "--profile", "tv", "--no-hover", "--no-density");
    for (const p of good) expect(of(p, "tv-nav"), p).toEqual([]);
    expect(of("tv-thanh-truot-sai", "tv-nav").join("\n")).toMatch(/button "Lưu lịch"[^\n]*cannot be reached with the arrow keys/);
  }, 240_000);

  it("puts the tabs back after trying their arrow keys, so what lies below them is still judged (27/12/2026: block thuc-don was blamed)", async () => {
    const { of } = await checkMany(["tv-the-dung"], "--profile", "tv", "--no-hover", "--no-density");
    expect(of("tv-the-dung", "tv-nav")).toEqual([]);
  }, 240_000);

  it("closes a menu that an arrow key opened before it goes on, as a viewer would with Back", async () => {
    const { of } = await checkMany(["tv-menu-dung"], "--profile", "tv", "--no-hover", "--no-density");
    expect(of("tv-menu-dung", "tv-nav")).toEqual([]);
  }, 240_000);
});

describe("tv-nav on a page with many controls", () => {
  it("says how many it tried (26/12/2026: the 61st and later were dropped without a word)", async () => {
    const d = own("tv-nhieu-nut");
    const page = (n: number): string => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kênh</title><style>html{font-size:max(24px,1.25vw)}body{margin:0;padding:6vh 6vw;font:1rem/1.6 system-ui;background:#111;color:#fff}ul{display:grid;grid-template-columns:repeat(8,1fr);gap:.5rem;padding:0;list-style:none}button{font:inherit;width:100%}</style></head><body><main><h1>Kênh</h1><ul>${Array.from({ length: n }, (_, i) => `<li><button type="button">Kênh ${i + 1}</button></li>`).join("")}</ul></main></body></html>`;
    writeFileSync(join(d, "nhieu.html"), page(64));
    writeFileSync(join(d, "it.html"), page(8));
    const { out } = await run(["check", ".design-kit/test/tv-nhieu-nut", ...BASE, "--profile", "tv", "--no-hover", "--no-density", "--jobs", "2"]);
    expect(out).toMatch(/tv-nav: the first 60 of 64 controls were tried with the arrow keys \[on [^\]]*nhieu\.html\]|nhieu\.html: tv-nav: the first 60 of 64 controls/);
    expect(out).not.toMatch(/it\.html: tv-nav/);
  }, 240_000);
});

describe("tv-text", () => {
  it("reads the size the viewer sees when a whole stage is scaled to fit the screen", async () => {
    const { of } = await checkMany(["tv-san-khau-dung", "tv-sai"], "--profile", "tv", "--no-hover", "--no-density");
    expect(of("tv-san-khau-dung", "tv-text")).toEqual([]);
    expect(of("tv-sai", "tv-text")).toHaveLength(1);
  }, 240_000);
});

describe("tv-safe", () => {
  it("knows a card cut by its own scrolling rail from one stuck to the edge, sees bars that stick after scrolling and the last line of a page that cannot scroll", async () => {
    const pages = ["tv-dai-tran-mep-dung", "tv-dai-sat-mep-sai", "tv-dinh-dung", "tv-dinh-sai", "tv-bang-dung", "tv-bang-sai", "tv-chu-cat-dung"];
    const { of } = await checkMany(pages, "--profile", "tv", "--no-hover", "--no-density");
    // tv-chu-cat-dung (27/12/2026): dòng chữ dài hơn hộp cắt nó, chữ sr-only, tên cắt bằng dấu "…".
    for (const p of ["tv-dai-tran-mep-dung", "tv-dinh-dung", "tv-bang-dung", "tv-chu-cat-dung"]) expect(of(p, "tv-safe"), p).toEqual([]);
    expect(of("tv-dai-sat-mep-sai", "tv-safe").join("\n")).toMatch(/a "Mùa hoa cải"[^\n]*left 5% of the screen/);
    expect(of("tv-dai-sat-mep-sai", "tv-safe").join("\n")).not.toMatch(/right 5%/);
    expect(of("tv-dinh-sai", "tv-safe").join("\n")).toMatch(/a "Phim"[^\n]*top 5% of the screen/);
    expect(of("tv-bang-sai", "tv-safe").join("\n")).toMatch(/footer "Cập nhật lúc[^\n]*bottom 5% of the screen/);
  }, 240_000);
});

describe("the kit's blocks on a TV", () => {
  // Bốn khối còn lỗi khi chạy cả 25 trang ngày 27/12/2026: thanh bên và mục lục dính sát mép trên, biểu đồ chui dưới thanh bên, nút mở menu giữ phím Xuống.
  it("with data-dk-xa: every control is reached with the arrows, nothing sits in the 5% a TV may crop", async () => {
    const pages = ["bai-viet", "hero", "thanh-ben", "thuc-don"].map((b) => `blocks/html/${b}.html`);
    const { out } = await run(["check", ...pages, ...BASE, "--profile", "tv", "--query", "dk=dem&xa", "--no-steps", "--no-hover", "--no-density", "--jobs", "4"]);
    expect(out).toContain("pass: 4 pages");
    for (const id of ["tv-text", "tv-safe", "tv-nav", "tv-engine"]) expect([id, cell(out, id)]).toEqual([id, "ok"]);
  }, 240_000);
});
