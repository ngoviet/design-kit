import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright-core";
import { launchBrowser, startServer } from "../src/browser.js";
import { probePage, settleAnimations } from "../src/probe.js";
import { BASE, cell, pageRows, root, run } from "./gate.js";

// Chữ hiện dần khi cuộn phải được đo như lúc người dùng cuộn tới, không phải lúc trang vừa mở (22/12/2026).
const FAST = [...BASE, "--no-density", "--no-hover", "--jobs", "3"];
const fx = (names: string[]): string[] => names.map((n) => `test/fixtures/${n}.html`);

describe("text revealed by scrolling is measured the way a reader sees it", () => {
  const DUNG = ["hien-phong-to-dung", "hien-nua-chung-dung", "hien-dan-mau-dung", "hien-lai-dung", "cuon-dich-hinh-dung"];
  const SAI = ["hien-theo-cuon-sai", "hien-san-sai", "hien-phong-to-sai", "hien-nua-chung-sai", "hien-dan-mau-sai", "hien-lai-sai", "hien-nen-an-sai"];
  let out = "";
  beforeAll(async () => {
    out = (await run(["check", ...fx([...DUNG, ...SAI, "cuon-dich-hinh-sai", "tien-doc-dung", "hover-dung"]), ...FAST, "--viewports", "1280"])).out;
  }, 240_000);
  const hard = (page: string): string[] => ["text-min", "axe"].flatMap((c) => pageRows(out, page, c));

  it("a correct page has no text-min or contrast finding, however its reveal works", () => {
    for (const p of DUNG) expect([p, hard(p)]).toEqual([p, []]);
  });
  it("small and pale text behind a reveal fails like the same text without one", () => {
    const small = (p: string): string => pageRows(out, p, "text-min").join("\n");
    const pale = (p: string): string => pageRows(out, p, "axe").join("\n");
    for (const p of ["hien-san-sai", "hien-theo-cuon-sai", "hien-phong-to-sai", "hien-lai-sai"]) expect([p, small(p)]).toEqual([p, expect.stringContaining("font-size 10.0px")]);
    for (const p of ["hien-san-sai", "hien-theo-cuon-sai", "hien-phong-to-sai", "hien-lai-sai", "hien-nua-chung-sai", "hien-nen-an-sai"]) expect([p, pale(p)]).toEqual([p, expect.stringMatching(/color-contrast.* 2\.05 /)]);
    expect(pale("hien-dan-mau-sai")).toMatch(/color-contrast.* 2\.52 /);
    for (const p of SAI) expect([p, pageRows(out, p, "axe").length]).toEqual([p, 1]);
  });
  it("motion: a card that slides and turns with the scroll ignores reduced motion; a reading bar and a card that stops do not", () => {
    expect(pageRows(out, "cuon-dich-hinh-sai", "motion").join()).toContain("div#the truot");
    for (const p of ["cuon-dich-hinh-dung", "tien-doc-dung", "hien-theo-cuon-sai"]) expect([p, pageRows(out, p, "motion")]).toEqual([p, []]);
  });
  it("reveal: buttons that wait for hover or focus are not a broken reveal", () => {
    expect(pageRows(out, "hover-dung", "reveal")).toEqual([]);
  });

  it("a page written with current CSS is clean at the default sizes and schemes, and is still resized in place", async () => {
    const r = await run(["check", "test/fixtures/hien-dai-dung.html", "test/fixtures/hien-dan-mau-dung.html", "test/fixtures/hien-lai-dung.html", "--no-impeccable", "--no-shots", "--no-standalone", "--no-cache", "--full", "--no-density", "--no-hover"]);
    expect(r.out).toMatch(/^status: "pass: 3 pages, 0 hard failures"/m);
    expect(r.out).not.toContain("resize in place not used");
    expect(cell(r.out, "axe")).toBe("ok");
  }, 240_000);
});

describe("text under a see-through ancestor", () => {
  let browser: Browser;
  let server: Awaited<ReturnType<typeof startServer>>;
  beforeAll(async () => {
    browser = (await launchBrowser(process.env)).browser;
    server = await startServer(root);
  }, 120_000);
  afterAll(async () => {
    await browser.close();
    server.server.close();
  });
  it("is sized without its entrance scale; small text there and in a closed <details> is still reported", async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await p.goto(`${server.origin}/test/fixtures/an-cho-re.html`);
    await p.evaluate(settleAnimations, 600);
    const got = (await p.evaluate(probePage)).textMin.map((h) => `${/#([\w-]+)/.exec(h.where)?.[1]} ${h.value}`);
    await p.close();
    expect(got).toEqual(["be 11.0px", "trong-dong 11.0px"]);
  }, 60_000);
});
