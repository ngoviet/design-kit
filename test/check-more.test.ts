// Các phép đo thêm đợt hai (24/11/2026) đã được nối vào lệnh `check`: mỗi mô-đun có test riêng cho luật của nó (check-stress,
// check-keyboard, check-css, report); tệp này chỉ kiểm đường dây: gọi đúng lúc, đúng mã, đúng cứng hay mềm, và không làm hỏng phép đo khác.
import { describe, expect, it } from "vitest";
import { AROUND_CAP, probeBreakpoints, sweepAround } from "../src/breakpoints.js";
import { launchBrowser } from "../src/browser.js";
import { check, rows } from "./gate.js";

describe("wired into check, soft but for one sure thing", () => {
  it.each([
    ["stress", "keo-dai-sai", ["--viewports", "390,1280"]],
    ["contrast-px", "tuong-phan-anh-sai", ["--viewports", "1280"]],
    ["keyboard", "ban-phim-sai", ["--viewports", "1280"]],
    ["tab-trap", "ban-phim-bay-sai", ["--viewports", "1280"]],
    ["skip-link", "ban-phim-bo-qua-sai", ["--viewports", "1280"]],
    ["css", "doc-css-sai", ["--viewports", "390,1280"]],
  ] as Array<[string, string, string[]]>)("%s reports %s.html", async (id, page, extra) => {
    const out = await check(page, ...extra);
    expect(rows(out, id).length).toBeGreaterThan(0);
    // Chỉ nhãn của ô tệp, ô tích, ô tròn đã giấu là cứng (31/12/2026).
    expect(rows(out, id).every((l) => /^\s+soft,/.test(l) || (id === "keyboard" && /^\s+hard,.*is the label of a control/.test(l)))).toBe(true);
  }, 120_000);

  it.each([
    ["stress", "keo-dai-dung", ["--viewports", "390,1280"]],
    ["contrast-px", "tuong-phan-anh-dung", ["--viewports", "1280"]],
    ["keyboard", "ban-phim-dung", ["--viewports", "1280"]],
    ["tab-trap", "ban-phim-bay-dung", ["--viewports", "1280"]],
    // Sổ shadow root đóng (installVitals) có tới được phép đo Tab.
    ["tab-trap", "ban-phim-bay-dong", ["--viewports", "1280"]],
    ["skip-link", "ban-phim-bo-qua-dung", ["--viewports", "1280"]],
    ["css", "doc-css-dung", ["--viewports", "390,1280"]],
  ] as Array<[string, string, string[]]>)("%s leaves %s.html", async (id, page, extra) => {
    expect(await check(page, ...extra)).toContain(`${id},soft,ok`);
  }, 120_000);

  it("--fresh runs the same checks at the end of the wide and narrow loads", async () => {
    expect(rows(await check("keo-dai-sai", "--viewports", "390,1280", "--fresh"), "stress").length).toBeGreaterThan(0);
    expect(rows(await check("ban-phim-bo-qua-sai", "--viewports", "1280", "--fresh"), "skip-link").length).toBeGreaterThan(0);
  }, 120_000);

  it("--sweep adds the two widths beside the page's own breakpoints, and finds what breaks only there", async () => {
    const out = await check("diem-gay-sai", "--viewports", "390,1280", "--sweep");
    expect(out).toMatch(/swept \d+ more widths beside the page's own breakpoints/);
    expect(rows(out, "overflow").join("\n")).toMatch(/hard,overflow,\d+px/);
    const ok = await check("diem-gay-dung", "--viewports", "390,1280", "--sweep");
    expect(ok).toContain("overflow,hard,ok");
  }, 120_000);

  it("offline: a worker registered late is measured, one still installing is said to be not measured", async () => {
    const trang = (q: string): Promise<string> => check("may-nguoi-dung-ngoai-tuyen-muon", "--viewports", "390,1280", "--query", q);
    expect(rows(await trang("tre=700"), "offline").join("\n")).toMatch(/reloading with no network fails/);
    const cham = await trang("sw=may-nguoi-dung-sw-cham.js");
    expect(cham).toMatch(/offline: not measured \(its service worker is still installing after 3 s/);
    expect(rows(cham, "offline")).toEqual([]);
  }, 120_000);
});

describe("sweep: breakpoints", () => {
  it("never measures only one side of a breakpoint because the cap ran out", () => {
    // 1280 đã đo một bên, nên còn một chỗ lẻ ở cuối.
    const bps = [1280, ...Array.from({ length: 13 }, (_, i) => 400 + i * 50)];
    const got = sweepAround(bps, 320, 2560, [320, 390, 1280]);
    for (const b of bps.slice(1)) expect(got.includes(b - 1), String(b)).toBe(got.includes(b));
    expect(got).toEqual([...Array.from({ length: 11 }, (_, i) => 400 + i * 50).flatMap((b) => [b - 1, b]), 1279]);
    // Chỗ lẻ còn lại dành cho mốc chỉ cần một bề rộng.
    const le = sweepAround([...bps, 2561], 320, 2560, [320, 390, 1280]);
    expect(le).toHaveLength(AROUND_CAP);
    expect(le).toContain(2560);
  });
  it("an exact width in @media is a breakpoint on both its sides", async () => {
    const { browser } = await launchBrowser(process.env);
    try {
      const p = await browser.newPage();
      await p.setContent("<style>@media (width: 700px){p{color:#222}}@media (device-width: 333px){p{color:#222}}@media (min-device-width: 334px){p{color:#222}}</style><p>Chữ</p>");
      const got = await p.evaluate(probeBreakpoints);
      expect(got).toEqual([700, 701]);
      expect(sweepAround(got, 320, 1280, [])).toEqual([699, 700, 701]);
    } finally {
      await browser.close();
    }
  });
});
