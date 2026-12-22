// Hồ sơ TV: đi bằng phím mũi tên qua các ô của một form thật, và dải mép 5% ở dải phim cuộn ngang, thanh dính, màn không cuộn.
import { describe, expect, it } from "vitest";
import { checkMany } from "./gate.js";

describe("tv-nav", () => {
  it("leaves closed selects, prefilled, number and list box fields the way a remote does; a slider is a real trap", async () => {
    const good = ["tv-chon-dung", "tv-dien-san-dung", "tv-mot-hang-dung", "tv-danh-sach-dung"];
    const { of } = await checkMany([...good, "tv-thanh-truot-sai"], "--profile", "tv", "--no-hover", "--no-density");
    for (const p of good) expect(of(p, "tv-nav"), p).toEqual([]);
    expect(of("tv-thanh-truot-sai", "tv-nav").join("\n")).toMatch(/button "Lưu lịch"[^\n]*cannot be reached with the arrow keys/);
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
    const pages = ["tv-dai-tran-mep-dung", "tv-dai-sat-mep-sai", "tv-dinh-dung", "tv-dinh-sai", "tv-bang-dung", "tv-bang-sai"];
    const { of } = await checkMany(pages, "--profile", "tv", "--no-hover", "--no-density");
    for (const p of ["tv-dai-tran-mep-dung", "tv-dinh-dung", "tv-bang-dung"]) expect(of(p, "tv-safe"), p).toEqual([]);
    expect(of("tv-dai-sat-mep-sai", "tv-safe").join("\n")).toMatch(/a "Mùa hoa cải"[^\n]*left 5% of the screen/);
    expect(of("tv-dai-sat-mep-sai", "tv-safe").join("\n")).not.toMatch(/right 5%/);
    expect(of("tv-dinh-sai", "tv-safe").join("\n")).toMatch(/a "Phim"[^\n]*top 5% of the screen/);
    expect(of("tv-bang-sai", "tv-safe").join("\n")).toMatch(/footer "Cập nhật lúc[^\n]*bottom 5% of the screen/);
  }, 240_000);
});
