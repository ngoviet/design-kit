// Mép kính của điện thoại (safe-inset) và nếp máy gập (fold): thứ gì nằm đó mãi thì báo, thứ người dùng cuộn hay kéo đi được thì không.
import { readdirSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer, urlFor } from "../src/browser.js";
import { foldPass, type FoldResult } from "../src/fold.js";
import { checkMany, root } from "./gate.js";

describe("safe-inset", () => {
  it("sees the tab bar of a shell that cannot scroll and a toolbar stuck inside a scrolling main; an inset of 0 hides nothing", async () => {
    const good = ["tai-tho-vo-app-dung", "tai-tho-cuon-trong-dung"];
    const { of } = await checkMany(["tai-tho-vo-app-sai", "tai-tho-cuon-trong-sai", "tai-tho-chu-chay-dung", ...good], "--viewports", "390", "--no-hover", "--no-density");
    for (const p of good) expect(of(p, "safe-inset"), p).toEqual([]);
    const strip = of("tai-tho-chu-chay-dung", "safe-inset").join("\n");
    expect(strip).not.toContain("(0px)");
    expect(strip).not.toContain("Giao trong ngày");
    const shell = of("tai-tho-vo-app-sai", "safe-inset").join("\n");
    expect(shell.match(/from the bottom edge, under the home indicator/g)).toHaveLength(3);
    expect(of("tai-tho-cuon-trong-sai", "safe-inset").join("\n")).toMatch(/button [^\n]*from the top edge, under the status bar/);
  }, 240_000);
});

describe("fold", () => {
  let browser: Browser;
  let server: Server;
  let origin = "";
  const fold = (page: string): Promise<FoldResult> => foldPass(browser, urlFor(origin, root, join(root, "test", "fixtures", `${page}.html`)), new Map());
  beforeAll(async () => {
    browser = (await launchBrowser(process.env)).browser;
    ({ server, origin } = await startServer(root));
  });
  afterAll(async () => {
    await browser.close();
    server.close();
  });

  it("leaves a chip row that can be dragged off the crease and a bar that has not stuck yet; keeps the ones that stay on it", async () => {
    expect((await fold("gap-dai-cuon-dung")).findings).toEqual([]);
    expect((await fold("gap-dinh-dung")).findings).toEqual([]);
    // Cả máy gập gần vuông (Fold7) lẫn máy gập bề ngang, thấp (iPhone Duo).
    const still = (await fold("gap-dai-dung-yen-sai")).findings.map((f) => f.at);
    expect(still).toContain("fold/750x832");
    expect(still).toContain("fold/951x585");
    expect((await fold("gap-dinh-sai")).findings.map((f) => `${f.where} ${f.at}`)).toEqual(['a "Thiết bị" fold/832x750']);
  }, 60_000);

  // Khổ 951x585 từng ra 20 chỗ ở trinh-tu, bieu-do, gio-hang: đủ rộng cho bố cục nhiều cột, mà cả khối bị dồn vào nửa đầu màn.
  it("no control of a kit block sits on the crease, the wide foldable included (27/12/2026)", async () => {
    const pages = readdirSync(join(root, "blocks", "html")).filter((f) => f.endsWith(".html")).flatMap((f) => ["dem", "net"].map((dk) => `${f}?dk=${dk}`));
    expect(pages.length).toBeGreaterThan(40);
    const bad: string[] = [];
    await Promise.all([0, 1, 2, 3].map(async (n) => {
      for (const p of pages.filter((_, i) => i % 4 === n)) {
        const r = await foldPass(browser, `${origin}/blocks/html/${p}`, new Map());
        expect(r.emulated, p).toBe(true);
        bad.push(...r.findings.map((f) => `${p}: ${f.where} ${f.at}`));
      }
    }));
    expect(bad).toEqual([]);
  }, 240_000);
});
