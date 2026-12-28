// Bộ đệm (N7): dùng lại kết quả của trang không đổi, và không bao giờ dùng lại khi một tệp nó nạp đã đổi.
import { mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { entryValid, readEntry, sha, writeEntry } from "../src/cache.js";
import { FAST, root, run } from "./gate.js";

describe("cache (N7)", () => {
  it("reuses the result of an unchanged page and measures again when a file it loads changes", async () => {
    const d = join(root, ".design-kit", "test", "dem-test");
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "a.html"), '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Đệm</title><link rel="stylesheet" href="kieu.css"></head><body><main><h1>Trang đệm</h1><p>Đoạn chữ thử bộ đệm của cổng.</p></main></body></html>');
    writeFileSync(join(d, "kieu.css"), `body{font:16px/1.6 system-ui;color:#111;background:#fff} /* ${Date.now()} */`);
    const args = ["check", ".design-kit/test/dem-test/a.html", ...FAST, "--full"];
    expect((await run(args)).out).not.toContain("cache:");
    const again = await run(args);
    expect(again.out).toContain("1 of 1 pages unchanged since their last check");
    expect(again.out).toContain("pass: 1 pages");
    // Một tệp trang nạp đổi (CSS, không phải HTML): đo lại.
    writeFileSync(join(d, "kieu.css"), "body{font:11px/1.6 system-ui;color:#111;background:#fff}");
    const changed = await run(args);
    expect(changed.out).not.toContain("cache:");
    expect(changed.out).toMatch(/hard,text-min,.*11\.0px/);
    // Cờ khác là khoá khác; --no-cache luôn đo.
    expect((await run([...args, "--no-cache"])).out).not.toContain("cache:");
  }, 120_000);

  // Ba ca reviewer độc lập dựng ra (19/11/2026), mỗi ca từng cho kết quả cũ từ bộ đệm.
  const page = (dir: string, body: string) => {
    const d = join(root, ".design-kit", "test", dir);
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "a.html"), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Đệm</title>${body}`);
    return { d, args: ["check", `.design-kit/test/${dir}/a.html`, ...FAST, "--no-standalone", "--full"] };
  };
  it("a file that was missing (404) and appears later is measured again", async () => {
    const { d, args } = page("dem-thieu", '<style>body{margin:0;font:16px/1.6 system-ui}</style></head><body><main><h1>Ảnh</h1><p>Ảnh chưa có.</p><img src="anh.svg" alt="Sơ đồ"></main></body></html>');
    expect((await run(args)).out).toContain("overflow,hard,ok");
    writeFileSync(join(d, "anh.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="20"><rect width="2000" height="20"/></svg>');
    const after = await run(args);
    // Có thể trúng một mục đệm đúng của lượt chạy trước với cùng tệp; điều cần là kết quả mới, không phải kết quả cũ.
    expect(after.out).toMatch(/hard,overflow,390px/);
  }, 120_000);
  it("a page with a hard load error is not cached: fixing the missing stylesheet is seen", async () => {
    const { d, args } = page("dem-loi", '<link rel="stylesheet" href="kieu.css"></head><body><main><h1>Kiểu</h1><p>Thiếu tệp kiểu.</p></main></body></html>');
    expect((await run(args)).out).toMatch(/hard,errors,.*kieu\.css/);
    writeFileSync(join(d, "kieu.css"), "body{margin:0;font:16px/1.6 system-ui;color:#111;background:#fff}");
    const after = await run(args);
    // Tương tự: trúng đệm của cùng nội dung là đúng; không được là lỗi 404 cũ.
    expect(after.out).toContain("errors,hard,ok");
  }, 120_000);
});

describe("cache: files only the phone and touch renders load (25/11/2026)", () => {
  const O = [...FAST, "--no-standalone", "--full"];
  const page = (dir: string, head: string): { d: string; args: string[] } => {
    const d = join(root, ".design-kit", "test", dir);
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d, { recursive: true });
    // Dấu thời gian: không trúng mục đệm của lượt chạy test trước.
    writeFileSync(join(d, "a.html"), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Đệm</title><!-- ${Date.now()} --><style>body{margin:24px;font:16px/1.6 system-ui;color:#111;background:#fff}.b{min-height:48px;min-width:48px;font-size:16px}</style>${head}</head><body><main><h1>Trang đệm</h1><p>Đoạn chữ thử bộ đệm của cổng.</p><button class="b">Gửi</button></main></body></html>`);
    return { d, args: ["check", `.design-kit/test/${dir}/a.html`, ...O] };
  };
  it("a manifest that changes, or is removed, is seen", async () => {
    const { d, args } = page(`dem-manifest-${process.pid}`, '<link rel="manifest" href="m.json">');
    writeFileSync(join(d, "m.json"), '{"orientation":"any"}');
    expect((await run(args)).out).toContain("orientation,soft,ok");
    expect((await run(args)).out).toContain("1 of 1 pages unchanged");
    writeFileSync(join(d, "m.json"), '{"orientation":"portrait"}');
    expect((await run(args)).out).toMatch(/soft,orientation,manifest/);
    rmSync(join(d, "m.json"));
    expect((await run(args)).out).toContain("orientation,soft,ok");
    // Manifest 404 cũng được đệm: tạo tệp sau đó thì đo lại.
    expect((await run(args)).out).toContain("1 of 1 pages unchanged");
    writeFileSync(join(d, "m.json"), '{"orientation":"landscape"}');
    expect((await run(args)).out).toMatch(/soft,orientation,manifest/);
    rmSync(d, { recursive: true, force: true });
  }, 240_000);
  it("a stylesheet loaded only on a touch screen is part of the result", async () => {
    // Thêm khổ máy tính bảng: chỉ lượt đo chạm mở trang ở đó, còn khổ điện thoại thì lượt viewport cũng ghi sổ.
    const { d, args: phone } = page(`dem-cham-${process.pid}`, "<script>if(matchMedia('(any-pointer: coarse)').matches){const l=document.createElement('link');l.rel='stylesheet';l.href='touch.css';document.head.append(l);}</script>");
    const args = phone.map((a) => (a === "390" ? "768" : a));
    expect(args).toContain("768");
    writeFileSync(join(d, "touch.css"), ".b{min-height:48px}");
    expect((await run(args)).out).toContain("touch,soft,ok");
    expect((await run(args)).out).toContain("1 of 1 pages unchanged");
    writeFileSync(join(d, "touch.css"), ".b{min-height:0;min-width:0;width:26px;height:26px;padding:0}");
    expect((await run(args)).out).toMatch(/soft,touch,.*26×26/);
    rmSync(d, { recursive: true, force: true });
  }, 240_000);
  it("an entry that is valid JSON of the wrong shape is no entry, not a crash", () => {
    const d = join(root, ".design-kit", "test", "dem-hinh");
    mkdirSync(d, { recursive: true });
    const ok = { deps: [{ path: "a", sha: "b" }], shots: [], report: { findings: [], notes: [], shots: 0, assumed: [] } };
    for (const bad of [{}, null, [], 3, { ...ok, deps: {} }, { ...ok, deps: [null] }, { ...ok, deps: [{ path: 1, sha: "x" }] }, { ...ok, shots: "a" }, { ...ok, shots: [1] }, { ...ok, shots: ["a.png"] }, { ...ok, report: null }, { ...ok, report: {} }, { ...ok, report: { ...ok.report, notes: "x" } }]) {
      writeFileSync(join(d, "k.json"), JSON.stringify(bad));
      expect(readEntry(d, "k"), JSON.stringify(bad)).toBeUndefined();
    }
    writeEntry(d, "k", ok.deps, ok.shots, ok.report);
    expect(readEntry(d, "k")).toEqual(ok);
  });
  it("an entry whose screenshots another run has written over is measured again (26/12/2026)", () => {
    const d = join(root, ".design-kit", "test", "dem-anh");
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d, { recursive: true });
    const [page, shot] = [join(d, "a.html"), join(d, "marked-light-390.png")];
    writeFileSync(page, "<p>x</p>");
    writeFileSync(shot, "1");
    writeEntry(d, "k", [{ path: page, sha: sha(readFileSync(page)) }], [shot], { findings: [], notes: [], assumed: [] });
    const again = (): boolean => entryValid(readEntry(d, "k")!);
    expect(again()).toBe(true);
    utimesSync(shot, new Date(), new Date(Date.now() + 5000));
    expect(again()).toBe(false);
  });
});
