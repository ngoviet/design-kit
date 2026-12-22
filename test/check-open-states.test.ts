// Trạng thái sau thao tác đo đúng lúc (22/12/2026): hộp thoại, menu, bảng gợi ý phải được hỏi TRƯỚC 15 lần Tab của chính cổng. Gọi qua lệnh
// check vì lỗi nằm ở thứ tự gọi: các test gọi thẳng dialogFocusPass đều xanh trong khi lệnh báo oan `<dialog>` đúng và sót hộp quên nhận focus.
import { describe, expect, it } from "vitest";
import { cell, rows, run } from "./gate.js";

const WIDE = ["--no-cache", "--no-shots", "--no-impeccable", "--no-standalone", "--no-copy", "--full", "--no-density", "--no-hover", "--touch", "0", "--viewports", "1280"];
const pair = async (name: string, ...extra: string[]): Promise<string> =>
  (await run(["check", `test/fixtures/${name}-sai.html`, `test/fixtures/${name}-dung.html`, ...WIDE, "--schemes", "light", ...extra])).out;
const of = (out: string, id: string, page: string): string[] => rows(out, id).filter((l) => l.includes(`/${page}`));

describe("dialog-focus through the command", () => {
  for (const [how, extra] of [["in place", []], ["--fresh", ["--fresh"]], ["two schemes", ["--schemes", "light,dark"]]] as const) {
    it(`${how}: the dialog that never takes focus and the one that drops it, not the native <dialog>`, async () => {
      const out = await pair("hop-focus", ...extra);
      const bad = of(out, "dialog-focus", "hop-focus-sai.html");
      expect(bad, out).toHaveLength(2);
      expect(bad[0]).toMatch(/#quen,dialog-focus,.*focus stays on button#mo-xoa .*behind the open dialog/);
      expect(bad[1]).toMatch(/#roi,dialog-focus,.*closing the dialog drops focus to the top of the page, not back to button#mo-dia-chi/);
      expect(of(out, "dialog-focus", "hop-focus-dung.html")).toEqual([]);
      expect(cell(out, "dialog-focus")).toBe("2 soft");
    }, 180_000);
  }
});

describe("an open menu", () => {
  it("that hides the page behind it (Radix, shadcn) is not a hard axe failure; a page left hidden after it closes is", async () => {
    const out = await pair("menu-che-trang");
    expect(of(out, "axe", "menu-che-trang-sai.html").join("\n")).toMatch(/hard,.*#dong,axe,aria-hidden-focus/);
    expect(of(out, "axe", "menu-che-trang-dung.html"), out).toEqual([]);
    expect(of(out, "axe-bp", "menu-che-trang-dung.html")).toEqual([]);
  }, 120_000);

  it("is measured in forced colors before Tab closes it, and its own delegated click listener is not a finding", async () => {
    const out = await pair("menu-dang-chon");
    expect(of(out, "forced-colors", "menu-dang-chon-sai.html").join("\n"), out).toMatch(/#mo,forced-colors,.*the chosen item looks the same as/);
    expect(of(out, "forced-colors", "menu-dang-chon-dung.html")).toEqual([]);
    expect(rows(out, "keyboard")).toEqual([]);
  }, 120_000);
});

describe("focus covered by a suggestion list", () => {
  it("is reported when the list stays open, not when it closes a moment after the field is left", async () => {
    const out = await pair("focus-goi-y");
    expect(of(out, "focus", "focus-goi-y-sai.html").join("\n")).toMatch(/button#tim .*focused element is covered by other content/);
    expect(of(out, "focus", "focus-goi-y-dung.html"), out).toEqual([]);
  }, 120_000);
});

describe("aria-state on an element with two states", () => {
  it("wants the one the click is about, not both", async () => {
    const out = await pair("aria-hai-trang-thai");
    expect(of(out, "aria-state", "aria-hai-trang-thai-sai.html"), out).toHaveLength(2);
    expect(of(out, "aria-state", "aria-hai-trang-thai-dung.html")).toEqual([]);
  }, 120_000);
});
