// Engine Impeccable không quét được thì là chưa đo, không phải "ok".
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { chromiumForTools } from "../src/browser.js";
import { main } from "../src/cli.js";
import { ENGINE_BROWSER_VARS, engineBrowserEnv, runImpeccable } from "../src/impeccable.js";
import { root } from "./gate.js";

describe("Impeccable that cannot scan is not measured, not ok (14/12/2026)", () => {
  // Trên CI engine không thấy trình duyệt: mỗi trang chỉ có ghi chú lỗi mà bảng vẫn ghi `impeccable,hard,ok`, nên luật Impeccable
  // chưa từng chạy ở đó. Engine giả: chính node, nạp tệp này qua NODE_OPTIONS; trang khớp FAKE_IMP_FAIL (ở khổ FAKE_IMP_VP, mặc
  // định mọi khổ; so theo bề rộng) thì in lỗi y như engine thật rồi thoát 1; trang khớp FAKE_IMP_FIND ở bề rộng FAKE_IMP_FIND_VP
  // thì báo một straggler;
  // mỗi lượt gọi ghi trình duyệt nó nhận vào FAKE_IMP_LOG.
  const d = join(root, ".design-kit", "test", "imp-loi");
  const NO_CHROME = "Error: No Chrome, Chromium, Edge, or Brave installation found for URL scanning. Install Google Chrome, or point IMPECCABLE_BROWSER at a Chromium-based browser executable.";
  const fake = (): string => {
    mkdirSync(d, { recursive: true });
    const f = join(d, "gia.cjs");
    writeFileSync(f, `if (/detect$/.test(process.argv[1] ?? "")) {
  const [vp, url] = process.argv.slice(-2);
  const e = process.env;
  if (e.FAKE_IMP_LOG) require("node:fs").appendFileSync(e.FAKE_IMP_LOG, JSON.stringify({ vp, url, browser: e.IMPECCABLE_BROWSER ?? null }) + "\\n");
  const w = vp.split("x")[0];
  if (e.FAKE_IMP_FAIL && url.includes(e.FAKE_IMP_FAIL) && (!e.FAKE_IMP_VP || e.FAKE_IMP_VP === w)) { console.log("[]"); console.error(${JSON.stringify(NO_CHROME)}); process.exit(1); }
  if (e.FAKE_IMP_FIND && url.includes(e.FAKE_IMP_FIND) && e.FAKE_IMP_FIND_VP === w) { console.log(JSON.stringify([{ antipattern: "straggler", category: "quality", severity: "advisory", snippet: "chữ lẻ" }])); process.exit(2); }
  if (e.FAKE_IMP_SAY) { console.log(e.FAKE_IMP_SAY); process.exit(2); }
  console.log("[]");
  process.exit(0);
}`);
    return f;
  };
  // Trang riêng của khối này: tệp lượt chạy khoá theo danh sách trang, test khác chạy song song không ghi đè.
  const own = (): string => {
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "rieng.html"), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trang thử</title></head><body><main><h1>Trang thử</h1><p>Một đoạn văn ngắn để engine giả có chỗ quét.</p></main></body></html>`);
    return ".design-kit/test/imp-loi/rieng.html";
  };
  const withFake = async <T>(vars: Record<string, string>, fn: () => Promise<T>): Promise<T> => {
    const keys = ["NODE_OPTIONS", ...Object.keys(vars)];
    const old = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    process.env["NODE_OPTIONS"] = `--require "${fake().replace(/\\/g, "/")}"`;
    Object.assign(process.env, vars);
    try {
      return await fn();
    } finally {
      for (const k of keys) {
        if (old[k] === undefined) delete process.env[k];
        else process.env[k] = old[k];
      }
    }
  };
  const gate = async (pages: string[], extra: string[] = [], env: Record<string, string> = {}): Promise<string> => {
    let out = "";
    const prev = process.exitCode;
    try {
      await main({ argv: ["check", ...pages, "--no-standalone", "--no-copy", "--no-shots", "--no-steps", "--viewports", "390,1280", "--schemes", "light", "--full", ...extra], stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env, IMPECCABLE_BIN: process.execPath, ...env }, home: "", cwd: root } });
    } finally {
      process.exitCode = prev;
    }
    return out;
  };
  const row = (out: string): string | undefined => /^ {2}impeccable,hard,(.*)$/m.exec(out)?.[1];

  it("fails at every size: the table says not measured, a note says why, nothing is cached", async () => {
    const log = join(d, "lan-goi.jsonl");
    rmSync(log, { force: true });
    const out = await withFake({ FAKE_IMP_FAIL: "mo-dan", FAKE_IMP_LOG: log }, () => gate(["test/fixtures/mo-dan.html"], ["--no-cache"]));
    expect(row(out)).toBe("not measured");
    expect(out).toMatch(/via [^"\n]+, impeccable not measured"/);
    expect(out).toContain("impeccable: not measured on 1 of 1 page, the engine failed at every size (1280x800: Error: No Chrome");
    expect(out).toContain("set IMPECCABLE_BROWSER or DK_BROWSER to a Chromium executable, or run `npx playwright install chromium`");
    // Một ghi chú gộp, không lặp lỗi từng khổ.
    expect(out).not.toMatch(/"impeccable \d+x\d+: /);
    // Cả hai khổ của Impeccable (rộng nhất và 390) đều đã gọi.
    expect(readFileSync(log, "utf8").trim().split("\n").map((l) => (JSON.parse(l) as { vp: string }).vp).sort()).toEqual(["1280x800", "390x844"]);
    // Kết quả chưa đo không vào bộ đệm: lượt sau đo lại chứ không dùng lại.
    const again = await withFake({ FAKE_IMP_FAIL: "mo-dan" }, () => gate(["test/fixtures/mo-dan.html"]));
    expect(again).not.toMatch(/^cache: /m);
    expect(row(again)).toBe("not measured");
  }, 180_000);

  it("fails on one page of two: not measured on that page only; fails at one size: that size is named", async () => {
    const two = await withFake({ FAKE_IMP_FAIL: "mo-dan" }, () => gate(["test/fixtures/mo-dan.html", "test/fixtures/khong-vong.html"], ["--no-cache"]));
    expect(row(two)).toBe('"not measured on 1 of 2 pages, ok where measured"');
    expect(two).toContain("impeccable: not measured on 1 of 2 pages (test/fixtures/mo-dan.html), the engine failed at every size");
    expect(two).toMatch(/impeccable on"/);
    // Lỗi ở một khổ, nhiều trang: bảng nói ra (CI trượt vì "not measured"), ghi chú từng khổ kèm tên trang.
    const oneSize = await withFake({ FAKE_IMP_FAIL: "mo-dan", FAKE_IMP_VP: "390" }, () => gate(["test/fixtures/mo-dan.html", "test/fixtures/khong-vong.html"], ["--no-cache"]));
    expect(row(oneSize)).toBe('"some sizes not measured on 1 of 2 pages, ok where measured"');
    expect(oneSize).toContain("test/fixtures/mo-dan.html: impeccable 390x844: Error: No Chrome");
    expect(oneSize).not.toContain("impeccable: not measured on");
  }, 180_000);

  it("a finding at a size the engine failed at this time is neither fixed (since_last) nor fixed (--recheck)", async () => {
    const page = own();
    const first = await withFake({ FAKE_IMP_FIND: "rieng", FAKE_IMP_FIND_VP: "390" }, () => gate([page], ["--no-cache"]));
    const id = /^ {2}soft,impeccable,straggler,[^,]*,([0-9a-z]{6}),light\/390$/m.exec(first)?.[1];
    expect(id, first).toBeDefined();
    // --recheck không ghi đè lượt trước, nên chạy trước lượt so thứ hai. Engine lỗi ở 390: chưa đo lại, không phải đã sửa.
    // Mọi lượt đều --no-cache: khoá bộ đệm không gồm biến FAKE_IMP_*, nên kết quả đo được của lần chạy test trước sẽ che lỗi giả.
    const re = await withFake({ FAKE_IMP_FAIL: "rieng", FAKE_IMP_VP: "390" }, () => gate([page], ["--recheck", id!, "--no-cache"]));
    expect(re).toMatch(new RegExp(`^ {2}${id},not measured,`, "m"));
    // Đo lại được ở 390 mà hết phát hiện: lúc đó mới là đã sửa.
    const fixed = await withFake({}, () => gate([page], ["--recheck", id!, "--no-cache"]));
    expect(fixed).toMatch(new RegExp(`^ {2}${id},fixed,`, "m"));
    // Lượt đủ sau đó, engine lỗi riêng ở 390: phát hiện ở 390 không bị tính là đã sửa (trước 14/12/2026: "1 fixed").
    const second = await withFake({ FAKE_IMP_FAIL: "rieng", FAKE_IMP_VP: "390" }, () => gate([page], ["--no-cache"]));
    expect(second).toMatch(/^since_last: "0 fixed,/m);
    expect(second).not.toMatch(/^fixed_since_last/m);
  }, 240_000);

  it("the gate hands its own browser to the engine, unless the user chose one", async () => {
    const { chromium } = await import("playwright-core");
    // Trình duyệt có thật trên máy chạy test: Chromium đầy đủ của Playwright (CI), Edge hay Chrome (PC1).
    const exe = [chromium.executablePath(), "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].find((p) => existsSync(p));
    expect(exe).toBeDefined();
    const log = join(d, "day-noi.jsonl");
    const browsers = async (vars: Record<string, string>): Promise<Array<string | null>> => {
      rmSync(log, { force: true });
      await withFake({ FAKE_IMP_LOG: log, ...vars }, () => gate([own()], ["--no-cache", "--viewports", "390"], { DK_BROWSER: exe! }));
      return readFileSync(log, "utf8").trim().split("\n").map((l) => (JSON.parse(l) as { browser: string | null }).browser);
    };
    expect(await browsers({})).toEqual([exe]);
    // Người dùng đã chọn cho engine (CHROME_PATH): cổng không đè.
    expect(await browsers({ CHROME_PATH: process.execPath })).toEqual([null]);
  }, 180_000);

  it("runImpeccable hands the engine the browser it is given, on top of the inherited environment", async () => {
    const log = join(d, "moi-truong.jsonl");
    rmSync(log, { force: true });
    const res = await withFake({ FAKE_IMP_LOG: log }, () => runImpeccable(process.execPath, "http://127.0.0.1:9/a.html", "390x844", { IMPECCABLE_BROWSER: "/opt/chromium/chrome" }));
    expect(res).toEqual({ findings: [] });
    expect(JSON.parse(readFileSync(log, "utf8"))).toEqual({ vp: "390x844", url: "http://127.0.0.1:9/a.html", browser: "/opt/chromium/chrome" });
  });

  it("a headline in an open full-screen dialog does not collide with the card hidden below it (27/12/2026)", async () => {
    // Engine so hộp với hộp, không biết lớp trên cùng. Chỉ bỏ khi chữ ở trong hộp thoại còn thẻ ở ngoài: va nhau ngay trong hộp, hay trên trang không mở hộp, thì vẫn là lỗi chặn.
    mkdirSync(d, { recursive: true });
    const trang = (mo: string): string => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trang thử</title></head><body><main><h1>Trang thử</h1><section class="the noi">Thẻ của trang</section></main><dialog aria-label="Phủ kín" style="inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0"><h2>Chào buổi sáng, cả nhà</h2><section class="the trong">Thẻ của hộp thoại</section></dialog><script>${mo}</script></body></html>`;
    writeFileSync(join(d, "hop-mo.html"), trang('document.querySelector("dialog").showModal();'));
    writeFileSync(join(d, "hop-dong.html"), trang(""));
    const lines = async (page: string, selector: string | undefined, chu: string, the: string): Promise<number> => {
      const say = JSON.stringify([{ antipattern: "text-occlusion", category: "quality", severity: "warning", selector, snippet: `${selector} "${chu}" overhangs ${the} by 40px — the headline and the card collide` }]);
      const out = await withFake({ FAKE_IMP_SAY: say }, () => gate([`.design-kit/test/imp-loi/${page}.html`], ["--no-cache", "--viewports", "390"]));
      expect(row(out), out.slice(0, 300)).toBeDefined();   // cổng có chạy tới cuối
      return out.split("\n").filter((l) => /^ {2}hard,.*text-occlusion/.test(l)).length;
    };
    expect(await lines("hop-mo", "h2", "Chào buổi sáng, cả nhà", "section.the.noi")).toBe(0);
    expect(await lines("hop-mo", "h2", "Chào buổi sáng, cả nhà", "section.the.trong")).toBe(1);
    expect(await lines("hop-mo", "h1", "Trang thử", "section.the.noi")).toBe(1);
    expect(await lines("hop-dong", "h2", "Chào buổi sáng, cả nhà", "section.the.noi")).toBe(1);
    // Trang được mở lại sau engine: đồng hồ đã sang phút thì vẫn là chữ đó, còn tiêu đề của trang trùng chữ với hộp thoại thì không (28/12/2026).
    expect(await lines("hop-mo", "h2", "Chào buổi trưa, cả nhà", "section.the.noi")).toBe(0);
    expect(await lines("hop-mo", "h1", "Chào buổi sáng, cả nhà", "section.the.noi")).toBe(1);
    expect(await lines("hop-mo", undefined, "Chào buổi sáng, cả nhà", "section.the.noi")).toBe(1);
  }, 120_000);

  it("the engine gets the gate's browser only when nobody chose one for it", async () => {
    expect(engineBrowserEnv({}, "/c/chrome")).toEqual({ IMPECCABLE_BROWSER: "/c/chrome" });
    // Biến rỗng coi như không đặt (như DK_HOME).
    expect(engineBrowserEnv({ IMPECCABLE_BROWSER: "" }, "/c/chrome")).toEqual({ IMPECCABLE_BROWSER: "/c/chrome" });
    for (const k of ENGINE_BROWSER_VARS) expect(engineBrowserEnv({ [k]: "/mine" }, "/c/chrome"), k).toBeUndefined();
    expect(engineBrowserEnv({}, undefined)).toBeUndefined();
    // Cổng mở Edge hay Chrome theo kênh: engine tự tìm bản cài đó. DK_BROWSER: dùng luôn trình duyệt đó.
    expect(await chromiumForTools({}, "msedge")).toBeUndefined();
    expect(await chromiumForTools({}, "chrome")).toBeUndefined();
    expect(await chromiumForTools({ DK_BROWSER: process.execPath }, process.execPath)).toBe(process.execPath);
    // Chromium của Playwright (CI) hay WebKit: bản Chromium đầy đủ của Playwright, nếu đã tải.
    const { chromium } = await import("playwright-core");
    const full = existsSync(chromium.executablePath()) ? chromium.executablePath() : undefined;
    expect(await chromiumForTools({}, "chromium (playwright)")).toBe(full);
    expect(await chromiumForTools({}, "webkit (playwright)")).toBe(full);
    // --engine webkit bỏ qua DK_BROWSER, nên DK_BROWSER sai chưa ai báo: không đưa engine đường dẫn không có.
    expect(await chromiumForTools({ DK_BROWSER: join(d, "khong-co.exe") }, "webkit (playwright)")).toBe(full);
    // Trên image CI bản đầy đủ có sẵn: thiếu là đổi image mà quên engine.
    if (process.env["CI"]) expect(full).toBeDefined();
  });
});
