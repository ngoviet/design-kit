// Các cặp hình của đợt 22/12/2026: `*-sai` từng bị chấm sai, `*-dung` gần giống nó và phải giữ kết quả cũ. Chạy thật một lượt trên cả
// thư mục (không so bộ icon), rồi mỗi ca đọc phần của mình.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { run } from "./gate.js";

const DIR = "test/fixtures/hinh/cap/";
let out = "";
beforeAll(async () => {
  out = (await run(["check-image", DIR, "--no-set", "--no-shots", "--full"])).out;
}, 240_000);

/** Các phát hiện của một hình: "gate check". */
const found = (file: string, from = out): string[] => from.split("\n").flatMap((l) => {
  const m = /^ {2}(hard|soft),"?(?:.*\/)?([^/,"]+)"?,([\w-]+),/.exec(l);
  return m && m[2] === file ? [`${m[1]} ${m[3]}`] : [];
});
const line = (file: string, what: string): string => out.split("\n").find((l) => l.includes(`/${file},`) && l.includes(what)) ?? "";
const kind = (file: string): string => /,"?(logo|icon|illustration)\b/.exec(out.split("\n").find((l) => l.includes(`/${file},`)) ?? "")?.[1] ?? "";
const score = (file: string): number => Number(/,(\d+),(?:good|fair|weak|poor),/.exec(line(file, ","))?.[1]);

describe("check-image: pictures", () => {
  it("lossy coding is not enlargement; the same art enlarged ×2 is", () => {
    expect(found("minh-hoa-webp-sai.webp")).not.toContain("soft sharpness");
    expect(found("minh-hoa-webp-dung.webp")).toContain("soft sharpness");
    expect(score("minh-hoa-webp-dung.webp")).toBeLessThan(score("minh-hoa-webp-sai.webp") - 20);
  });
  it("a dusk picture is neither a shape on its own background nor flat art", () => {
    expect(found("minh-hoa-chieu-toi-sai.jpg")).toEqual([]);
    expect(found("icon-chim-dung.svg")).toContain("hard contrast"); // icon chìm vào nền của nó vẫn cứng
  });
  it("an entrance animation is judged by its end state, CSS or SMIL; a really empty file stays hard", () => {
    for (const f of ["logo-hien-dan-sai.svg", "logo-smil-sai.svg"]) expect(found(f), f).toEqual([]);
    for (const f of ["logo-hien-dan-dung.svg", "logo-trong-dung.png"]) expect(found(f), f).toEqual(["hard empty"]);
  });
  it("a blank first frame and a sprite of symbols are not measured, not empty", () => {
    for (const [f, why] of [["logo-hien-dan-sai.webp", "first frame of this animated WEBP"], ["sprite-sai.svg", "a sprite of"]] as const) {
      expect(found(f), f).toEqual([]);
      expect(line(f, "not measured"), f).toMatch(/,not measured,/);
      expect(out).toMatch(new RegExp(`${f}: not measured, .*${why}`));
    }
  });
});

describe("check-image: icons", () => {
  it("the color of a clip path or a var() fallback is not the icon's color", () => {
    for (const f of ["nha-clip-sai.svg", "nha-bien-css-sai.svg"]) expect(found(f), f).toEqual([]);
    expect(found("nha-clip-dung.svg")).toEqual(["soft color"]);
  });
  it("a square currentColor drawing is an icon whatever its viewBox; logout is not a logo", () => {
    for (const f of ["nha-960-sai.svg", "nha-256-sai.svg", "logout-sai.svg"]) {
      expect(kind(f), f).toBe("icon");
      expect(found(f), f).toEqual([]);
    }
    expect(line("nha-256-sai.svg", ",small,")).toContain("at 32 px"); // cỡ gốc theo width của tệp
    for (const f of ["dau-960-dung.svg", "logo-dung.svg"]) expect(kind(f), f).toBe("logo");
  });
  it("a favicon and a PWA icon are right as bitmaps; a UI icon and a logo are not", () => {
    for (const f of ["favicon-32-sai.png", "pwa-192x192-sai.png"]) expect(found(f), f).toEqual([]);
    expect(kind("pwa-192x192-sai.png")).toBe("icon");
    for (const f of ["nut-nha-32-dung.png", "logo-ngang-dung.png"]) expect(found(f), f).toContain("soft vector");
    expect(line("nut-nha-32-dung.png", "vector")).toContain("an icon as a bitmap");
  });
  it("an app icon is measured at launcher size, a toolbar icon at its own", () => {
    expect(found("icon-512-net-sai.png")).toEqual([]);
    expect(line("icon-512-net-sai.png", ",small,")).toContain("at 48 px");
    expect(found("icon-24-net-dung.svg")).toContain("hard small-size");
  });
  it("a maskable icon with transparent corners gets the system's own fill there", () => {
    expect(found("icon-maskable-goc-tron-sai.svg")).toEqual(["soft frame"]);
    expect(found("icon-maskable-tran-dung.svg")).toEqual([]);
  });
  it("an .ico that holds a 16 px frame is not told to draw one", () => {
    expect(found("favicon-ba-khung-sai.ico")).not.toContain("soft small-size");
    expect(found("favicon-mot-khung-dung.ico")).toContain("soft small-size");
  });
  it("a small tile favicon is not failed for its smoothed edges, and a glyph under 3:1 on its own background is said", () => {
    for (const f of ["favicon-la-2.28-16.png", "favicon-tim-4.23-16.png", "favicon-cam-2.80-48.png"]) expect(found(f).filter((x) => x.startsWith("hard")), f).toEqual([]);
    expect(line("favicon-tim-4.23-16.png", ",contrast,")).toMatch(/median [34]\.\d+:1/);
    expect(found("favicon-cam-2.80.svg")).toEqual(["soft contrast"]);
  });
  it("a white frame left in the export is named; a colored tile is meant", () => {
    expect(found("nha-khung-trang-sai.svg")).toEqual(["soft frame"]);
    expect(found("nha-khung-mau-dung.svg")).toEqual([]);
  });
});

describe("check-image: logos", () => {
  it("a logo that switches by itself in dark mode, follows the text color, or has a twin needs no reversed version", () => {
    for (const f of ["logo-theo-may-sai.svg", "logo-currentcolor-sai.svg", "dau-light.svg", "dau-dark.svg"]) expect(found(f), f).toEqual([]);
    expect(line("dau-light.svg", ",contrast,")).toContain("dau-dark.svg");
    expect(found("logo-theo-may-dung.svg")).toEqual(["soft contrast"]);
  });
  it("one logo of the pair alone still gets the advice", async () => {
    expect((await run(["check-image", `${DIR}dau-dark.svg`, "--no-shots"])).out).toContain("ship a dark version for light backgrounds");
  }, 60_000);
  it("a size the bitmap is too small to show is not measured, and earns nothing", () => {
    expect(line("logo-net-manh-sai.png", ",small,")).toContain("not measured at 32 px");
    expect(score("logo-net-manh-sai.png")).toBeLessThanOrEqual(score("logo-net-manh-dung.svg"));
  });
  it("the format comes from the bytes, and a wrong extension is named", () => {
    expect(line("logo-jpeg-sai.png", "saved as JPEG")).not.toBe("");
    expect(line("logo-jpeg-sai.png", "its name ends in .png")).not.toBe("");
    expect(line("logo-png-sai.svg", "the file holds PNG but its name ends in .svg")).toMatch(/^ {2}hard,/);
    expect(line("logo-svg-sai.png", "the file holds SVG but its name ends in .png")).toMatch(/^ {2}hard,/);
  });
});

describe("check-image: sets", () => {
  it("one app icon at several sizes is not a family of icons", async () => {
    const { out: app } = await run(["check-image", "test/fixtures/hinh/cap-app", "--no-shots", "--full"]);
    expect(app).not.toMatch(/^sets\[/m);
    expect(app).not.toMatch(/^ {2}(hard|soft),.*,(set|vector|frame),/m);
  }, 90_000);
  it("a transparent icon at several sizes counts once; a number in the name that is not a size does not", async () => {
    const d = mkdtempSync(join(tmpdir(), "dk-bo-"));
    const svg = (s: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" fill="none" stroke="currentColor" stroke-width="2">${body}</svg>`;
    for (const s of [16, 24, 32]) writeFileSync(join(d, `bell-${s}.svg`), svg(s, `<rect x="3" y="3" width="${s - 6}" height="${s - 6}"/>`));
    for (const n of [16, 17]) writeFileSync(join(d, `number-${n}.svg`), svg(24, `<path d="M4 4h16v16H4zM${n - 7} 8v8"/>`));
    const r = (await run(["check-image", d, "--no-shots", "--full"])).out;
    expect(r).toMatch(/^ {2}"?[^",]*"?,3,\d+,/m); // chuông (bản 32 px), số 16, số 17
  }, 60_000);
});
