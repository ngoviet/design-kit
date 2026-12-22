import { beforeAll, describe, expect, it } from "vitest";
import { BASE, pageRows, run } from "./gate.js";

// Vòng focus là thứ vừa hiện ra và nhìn thấy được, trên phần tử mà phím Tab dừng (22/12/2026).
describe("focus: what counts as a ring, and as a stop", () => {
  let out = "";
  beforeAll(async () => {
    const pages = ["focus-vien-trong-sai", "focus-khong-bong-sai", "focus-bong-tinh-sai", "focus-bong-dung", "focus-tep-dung", "focus-tep-sai", "menu-che-trang-dung", "focus-kieu-sai"];
    out = (await run(["check", ...pages.map((p) => `test/fixtures/${p}.html`), ...BASE, "--no-density", "--no-hover", "--viewports", "1280"])).out;
  }, 240_000);
  const focus = (page: string, state?: string): string => pageRows(out, page, "focus", state).join("\n");

  it("a transparent outline (Tailwind 3 focus:outline-none) and a shadow that was always there are not rings", () => {
    for (const p of ["focus-vien-trong-sai", "focus-khong-bong-sai", "focus-bong-tinh-sai"]) {
      expect([p, focus(p)]).toEqual([p, expect.stringMatching(/button#in .*no visible focus ring[^]*button#huy .*no visible focus ring/)]);
      expect([p, focus(p)]).toEqual([p, expect.not.stringContaining("forced-colors")]);
    }
    expect(focus("focus-kieu-sai")).toMatch(/button#bong-trong .*no visible focus ring/);
  });
  it("a shadow that appears on focus, with a transparent outline for forced colors, is right", () => {
    expect(focus("focus-bong-dung")).toBe("");
  });
  it("a hidden file input whose label lights up is fine; one with no label is still lost focus", () => {
    expect(focus("focus-tep-dung")).toBe("");
    expect(focus("focus-tep-sai")).toContain("nobody can see");
  });
  it("a menu box focused by script (tabindex -1) is not a Tab stop", () => {
    expect(focus("menu-che-trang-dung", "mo")).toBe("");
  });
});
