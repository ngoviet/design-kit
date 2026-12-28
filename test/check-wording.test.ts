// Lời của cổng phải đúng với điều nó làm (22/12/2026): luật axe tự hỏng, trang bỏ lại trong thư mục con, mã của tệp thiếu, miễn trừ chép từ cột
// page, trợ giúp, và những trang từng làm cổng treo hay trắng mà không nói vì sao.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHECKS, resultCell, settleGaps, statusGaps } from "../src/checks.js";
import { CHECK_HELP } from "../src/commands/check.js";
import { findingId, inGap } from "../src/report.js";
import { SWEEP_SIZES } from "../src/sizes.js";
import { applyWaivers } from "../src/waivers.js";
import { cell, own, rows, run } from "./gate.js";

const NARROW = ["--no-cache", "--no-shots", "--no-impeccable", "--no-standalone", "--no-copy", "--viewports", "390", "--schemes", "light", "--no-density", "--no-hover", "--touch", "0"];
const html = (body: string, head = ""): string =>
  `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="text-scale" content="scale"><title>Trang thử</title><style>:root{color-scheme:light}body{margin:0;padding:24px;font:1rem/1.6 system-ui;color:#111;background:#fff}</style>${head}</head><body><main><h1>Trang thử</h1>${body}</main></body></html>`;

describe("an axe rule that crashes", () => {
  it("is not measured, by name, while the other rules still count", async () => {
    const d = own("axe-hong");
    // Đặt bẫy lên window.axe: khi cổng nạp axe thật, một luật bị thay bằng bản ném lỗi, đúng dạng axe ghi khi luật của nó hỏng.
    const trap = '<script>let a;Object.defineProperty(window,"axe",{configurable:true,set(v){a=v},get(){const c=a&&a.run&&a.configure;if(c&&!a.bay){a.bay=1;a.configure({checks:[{id:"doc-has-title",evaluate:()=>{throw new Error("hỏng thử")}}]})}return a}})</script>';
    writeFileSync(join(d, "a.html"), html('<p>Trục xe đạp loại 9 mm.</p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=" width="80" height="80">', trap));
    writeFileSync(join(d, "b.html"), html('<p id="axe">Phần tử có id trùng tên biến axe.</p>'));
    const { out } = await run(["check", "a.html", "b.html", ...NARROW, "--full"], d);
    expect(cell(out, "axe"), out).toBe("1 hard, some rules not measured on 1 of 2 pages");
    expect(out).toMatch(/^status: "fail: 1 of 2 pages have hard failures \(not measured: some axe rules on 1\)"$/m);
    expect(out).toMatch(/a\.html: axe rule document-title: not measured, it crashed on this page \(hỏng thử/);
    expect(rows(out, "axe").join("\n")).toContain("image-alt");
  }, 120_000);

  it("only hides findings of that rule from the comparison with the last run", () => {
    const gaps = settleGaps([{ check: "axe", render: "light/390", where: "document-title" }, { check: "axe", render: "light/390", where: "document-title" }], new Set());
    expect(gaps).toEqual([{ check: "axe", render: "light/390", where: "document-title" }]);
    const on = gaps.map((g) => ({ page: "a.html", ...g }));
    const f = (where: string) => ({ page: "a.html", check: "axe", where, renders: ["light/390"] });
    expect([inGap(on, f("document-title")), inGap(on, f("image-alt"))]).toEqual([true, false]);
    const count = { due: 2, whole: 0, part: 0, rules: 1 };
    expect(resultCell(0, 0, count)).toBe("some rules not measured on 1 of 2 pages, ok where measured");
    expect(statusGaps([{ check: "axe", gate: "hard", gaps: count }])).toBe(" (not measured: some axe rules on 1)");
  });
});

describe("the help", () => {
  it("names every attribute that marks an exception (27/12/2026)", () => {
    const src = join(__dirname, "..", "src");
    const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
    const known = new Set(files.flatMap((f) => [...readFileSync(join(src, f), "utf8").matchAll(/data-[a-z-]+-ok/g)].map((m) => m[0])));
    expect(known.size).toBeGreaterThan(15);
    expect([...known].filter((a) => !CHECK_HELP.includes(a)).sort()).toEqual([]);
  });
});

describe("a folder", () => {
  it("says which pages in its sub-folders it left out, and --fields picks the columns", async () => {
    const d = own("thu-muc-con");
    for (const n of ["site/gioi-thieu", "site/node_modules/goi", "site/.an", "rong/con"]) mkdirSync(join(d, n), { recursive: true });
    writeFileSync(join(d, "site/index.html"), html('<p style="font-size:10px" id="nho">Chữ nhỏ mà dài hơn ba mươi ký tự để tính.</p>'));
    for (const n of ["site/gioi-thieu/index.html", "site/node_modules/goi/index.html", "site/.an/index.html", "rong/con/a.html"]) writeFileSync(join(d, n), html("<p>Trang con.</p>"));
    const { out } = await run(["check", "site", ...NARROW, "--fields", "check,id"], d);
    expect(out).toContain("not checked: 1 more page in sub-folders (site/gioi-thieu/index.html)");
    expect(out).toMatch(/^findings\[\d+\]\{check,id\}:\n {2}text-min,[0-9a-z]{6}$/m);
    const none = await run(["check", "rong", ...NARROW], d);
    expect(none.out).toContain("Pages in its sub-folders: rong/con/a.html");
    expect((await run(["check", "site", "--fields", "mau"], d)).code).toBe(2);
  }, 120_000);
});

describe("ids and waivers", () => {
  it("two missing files whose names differ only in digits are two findings; a measured number is still not part of the id", () => {
    const id = (detail: string, check = "errors"): string => findingId({ page: "a.html", check, where: "page", detail });
    expect(id("script failed to load: /js/phan-1.js (HTTP 404)")).not.toBe(id("script failed to load: /js/phan-2.js (HTTP 404)"));
    expect(id("uncaught TypeError: 12 is not a function")).toBe(id("uncaught TypeError: 7 is not a function"));
    expect(id("body text 13.0px", "body-size")).toBe(id("body text 14.0px", "body-size"));
  });

  it("a page copied from the page column covers that row only; one that matches nothing is named", () => {
    const f = () => new Map([["1", { gate: "soft" as const, check: "guide", where: "button" }]]);
    const reports = () => [{ target: "a.html?dk=dem", findings: f() }, { target: "a.html?dk=dem #loi", findings: f() }, { target: "a.html?dk=giay", findings: f() }];
    const w = (page: string, where = "button") => ({ page, check: "guide", where, reason: "nút của khối mẫu, có chủ ý" });
    const left = (page: string): string[] => {
      const rs = reports();
      applyWaivers(rs, [w(page)]);
      return rs.filter((r) => r.findings.size).map((r) => r.target);
    };
    expect(left("a.html")).toEqual([]);
    expect(left("a.html?dk=dem")).toEqual(["a.html?dk=dem #loi", "a.html?dk=giay"]);
    expect(left("a.html?dk=dem #loi")).toEqual(["a.html?dk=dem", "a.html?dk=giay"]);
    expect(applyWaivers(reports(), [w("a.html?dk=dem", "khac")]).unused).toHaveLength(1);
    expect(applyWaivers(reports(), [w("b.html?dk=dem", "khac")]).unused).toEqual([]);
    // Viết kèm query không lách được trần năm mục một trang.
    expect(applyWaivers(reports(), Array.from({ length: 6 }, (_, i) => w(i % 2 ? "a.html" : "a.html?dk=dem", `x${i}`))).tooMany).toEqual(["a.html"]);
    const nfd = [{ target: "bán.html".normalize("NFD"), findings: f() }];
    expect(applyWaivers(nfd, [w("bán.html")]).used).toHaveLength(1);
  });
});

describe("check --help", () => {
  it("counts its own lists and keeps one flag per line", () => {
    for (const [, name, n, body] of CHECK_HELP.matchAll(/^(flags|gates|notes|examples)\[(\d+)\]:\n((?: {2}.*\n)+)/gm)) expect(body!.split("\n").filter(Boolean), name).toHaveLength(Number(n));
    for (const l of CHECK_HELP.split("\n").filter((x) => /^ {2}--/.test(x))) expect(l.match(/(?:^| {2})--[a-z-]+ ?(?:<[^>]*>)?:/g) ?? [l], l).toHaveLength(1);
    expect(CHECK_HELP).toMatch(/^ {2}--engine /m);
    expect(CHECK_HELP).toMatch(/^ {2}--fields /m);
    expect(CHECK_HELP).toContain(`at ${SWEEP_SIZES.length} more sizes`);
    expect(CHECK_HELP).not.toContain("every size gets every check");
    // Skill chỉ người đọc sang đây để biết từng dòng của bảng `checks` nghĩa là gì, nên không mã nào được thiếu.
    expect(CHECKS.map(([id]) => id).filter((id) => !new RegExp(`(?<![\\w-])${id}(?![\\w-])`).test(CHECK_HELP))).toEqual([]);
  });
});

describe("what a run left out is not called fixed or ready", () => {
  it("overflow seen only at a pixel density: a later run with --no-density does not call it fixed; a very tall page's screenshot says it is cut", async () => {
    const d = own("tran-mat-do");
    writeFileSync(join(d, "a.html"), html('<div id="b">Bảng giá theo tháng</div><div style="height:20000px"></div>', "<style>@media (min-resolution:1.2dppx) and (min-width:1000px){#b{width:3000px}}</style>"));
    const args = ["check", "a.html", ...NARROW.filter((a) => a !== "--no-density" && a !== "--no-shots"), "--full"];
    const first = (await run(args, d)).out;
    expect(rows(first, "overflow").join("\n"), first).toMatch(/light\/1536x864@1\.25x$/);
    expect(first).toMatch(/light-390\.png shows only the top left 390x16384 px of a 390x2\d{4} px page/);
    const later = (await run([...args, "--no-density", "--no-shots"], d)).out;
    expect(rows(later, "overflow")).toEqual([]);
    // Khác cờ thì không so với lượt trước; có so thì cũng không được gọi là đã sửa.
    expect(later).not.toMatch(/[1-9]\d* fixed/);
  }, 180_000);

  it("setup --no-browser does not say the gate is ready", async () => {
    const old = process.env["IMPECCABLE_BIN"];
    process.env["IMPECCABLE_BIN"] = process.execPath;
    try {
      const { out } = await run(["setup", "--no-browser"]);
      expect(out).toMatch(/^status: "?engine ready; no browser was looked for/m);
      expect(out).not.toContain("every check");
    } finally {
      if (old === undefined) delete process.env["IMPECCABLE_BIN"];
      else process.env["IMPECCABLE_BIN"] = old;
    }
  });
});

describe("pages that used to hang the gate or stay blank without a word", () => {
  it("a font asked for after load that never answers, and an event stream: measured, once the wait is over", async () => {
    // Font xin trước `load` thì chính `load` không tới và goto tự bỏ cuộc sau 45 giây; xin sau đó thì từng treo ở document.fonts.ready.
    const page = html('<p id="chu">Nhiệt độ phòng khách đang là 27 độ.</p><script>new EventSource("/luong");addEventListener("load",()=>setTimeout(()=>{document.getElementById("chu").className="treo"},50))</script>', '<style>@font-face{font-family:Treo;src:url(/treo.woff2)}.treo{font-family:Treo,system-ui}</style>');
    const server = createServer((req, res) => {
      if (req.url === "/treo.woff2") return;
      if (req.url === "/luong") return void res.writeHead(200, { "content-type": "text/event-stream" }).write("data: 1\n\n");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page);
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    try {
      const { out } = await run(["check", `http://127.0.0.1:${(server.address() as { port: number }).port}/`, ...NARROW, "--full"]);
      expect(out).toMatch(/^status: "?pass: 1 pages/m);
      expect(out).toContain("network still busy 10 s after load");
      expect(out).not.toContain("not measured");
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }, 150_000);

  it("a Vite source page says its script is source code", async () => {
    const d = own("trang-nguon");
    writeFileSync(join(d, "main.tsx"), "export const App = (): JSX.Element => <p>Xin chào</p>;");
    writeFileSync(join(d, "index.html"), '<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Nguồn</title></head><body><div id="root"></div><script type="module" src="main.tsx"></script></body></html>');
    const { out } = await run(["check", "index.html", ...NARROW, "--full"], d);
    expect(rows(out, "errors").join("\n")).toMatch(/script is source code a browser cannot run: \S*main\.tsx\. Check the built page/);
  }, 120_000);
});
