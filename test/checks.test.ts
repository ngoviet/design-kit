// Lời nói về phép đo chưa cho kết quả (src/checks.ts): hàm thuần, không mở trình duyệt.
import { describe, expect, it } from "vitest";
import { CHECKS, mergeNotes, ONLY, resultCell, settleGaps, statusGaps } from "../src/checks.js";
import { inGap, lostPages, recheckPlan, type Run } from "../src/report.js";

describe("settleGaps", () => {
  it("a check that failed every time it ran is not measured on the page; one that worked once only misses some sizes", () => {
    expect(settleGaps([{ check: "stress", render: "light/1280" }, { check: "stress", render: "light/390" }], new Set())).toEqual([{ check: "stress" }]);
    expect(settleGaps([{ check: "stress", render: "light/1280" }], new Set(["stress"]))).toEqual([{ check: "stress", render: "light/1280" }]);
    // Cùng một chỗ hỏng hai lần chỉ là một chỗ hổng; phép đo khác không lẫn vào.
    expect(settleGaps([{ check: "css", render: "a" }, { check: "css", render: "a" }, { check: "touch", render: "a" }], new Set(["css"]))).toEqual([{ check: "touch" }, { check: "css", render: "a" }]);
    expect(settleGaps([], new Set(["css"]))).toEqual([]);
  });
});

describe("the table cell and the status line", () => {
  const g = (due: number, whole = 0, part = 0): { due: number; whole: number; part: number } => ({ due, whole, part });
  it("says ok only when every page was measured", () => {
    expect(resultCell(0, 0, g(3))).toBe("ok");
    expect(resultCell(1, 2, g(3))).toBe("1 hard, 2 soft");
    expect(resultCell(0, 0, g(1, 1))).toBe("not measured");
    expect(resultCell(0, 0, g(3, 1))).toBe("not measured on 1 of 3 pages, ok where measured");
    expect(resultCell(0, 2, g(3, 1, 1))).toBe("2 soft, not measured on 1 of 3 pages, some sizes not measured on 1 of 3 pages");
    expect(resultCell(0, 0, g(1, 0, 1))).toBe("some sizes not measured on 1 of 1 page, ok where measured");
    // Phát hiện có trước khi hỏng vẫn phải thấy.
    expect(resultCell(1, 0, g(1, 1))).toBe("1 hard, not measured");
    // Mọi trang đều trắng: không trang nào để đo.
    expect(resultCell(0, 0, { ...g(0), blank: true })).toBe("not measured");
  });
  it("names the hard checks that gave no result, with the number of pages when only some", () => {
    const row = (check: string, gate: "hard" | "soft", gaps: ReturnType<typeof g>): { check: string; gate: "hard" | "soft"; gaps: ReturnType<typeof g> } => ({ check, gate, gaps });
    expect(statusGaps([row("motion", "hard", g(2, 2)), row("viewport", "hard", g(3, 1)), row("touch", "soft", g(2, 2)), row("overflow", "hard", g(2, 0, 2))])).toBe(" (not measured: motion, viewport on 1)");
    expect(statusGaps([row("motion", "hard", g(2))])).toBe("");
  });
  it("ONLY names checks that exist", () => {
    const ids = CHECKS.map(([id]) => id as string);
    expect(Object.keys(ONLY).filter((id) => !ids.includes(id))).toEqual([]);
  });
});

describe("mergeNotes", () => {
  it("says which page a note is about, and nothing when it is about all of them", () => {
    const pages = [{ page: "a.html", notes: ["chung", "riêng a"] }, { page: "b.html", notes: ["chung", "hai trang", "hai trang"] }, { page: "c.html", notes: ["chung", "hai trang"] }];
    expect(mergeNotes(pages)).toEqual(["chung", "a.html: riêng a", "hai trang [on 2 pages: b.html, c.html]"]);
  });
  it("names three pages at most", () => {
    const pages = ["a", "b", "c", "d"].map((page) => ({ page, notes: ["x"] }));
    expect(mergeNotes([...pages, { page: "e", notes: [] }])).toEqual(["x [on 4 pages: a, b, c, …]"]);
  });
});

describe("gaps in the comparison with another run", () => {
  const f = (check: string, renders: string[], page = "a.html"): { id: string; gate: "hard" | "soft"; page: string; check: string; where: string; detail: string; renders: string[] } => ({ id: check, gate: "hard", page, check, where: "w", detail: "d", renders });
  it("a skipped sweep covers the swept sizes, not the measured widths", () => {
    const gaps = [{ page: "a.html", check: "overflow", render: "sweep" }];
    expect(inGap(gaps, f("overflow", ["light/600x960"]))).toBe(true);
    expect(inGap(gaps, f("overflow", ["light/390"]))).toBe(false);
    expect(inGap(gaps, f("sticky", ["light/600x960"]))).toBe(false);
  });
  it("a page is lost when the main pass had nothing to measure, not when only an extra load was blank", () => {
    expect([...lostPages([f("render", ["light/390"]), f("steps", ["dark/1280"], "b.html #x"), f("render", ["load"], "c.html")])]).toEqual(["a.html", "b.html #x", "c.html"]);
    expect([...lostPages([f("render", ["reduced/1280"]), f("render", ["mobile/390"], "b.html"), { ...f("render", ["light/390"], "c.html"), gate: "soft" }])]).toEqual([]);
  });
  it("a phone held sideways is measured again at its upright size, a reduced-motion finding at its width", () => {
    const run: Run = { v: 1, at: "2026-12-22T00:00:00Z", sizes: ["390x844", "1280x800"], schemes: ["light", "dark"], pages: ["a.html"], opts: "", skipped: [], findings: [f("safe-inset", ["mobile/844x390"]), f("errors", ["reduced/1280"])] };
    expect(recheckPlan(run, ["safe-inset"]).items).toEqual([{ page: "a.html", widths: [390], schemes: ["light"] }]);
    expect(recheckPlan(run, ["errors"]).items).toEqual([{ page: "a.html", widths: [1280], schemes: ["light"] }]);
  });
});
