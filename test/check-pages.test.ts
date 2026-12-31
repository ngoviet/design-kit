// Cổng trên trang thật, phần hai: hiệu ứng tự chạy, chữ hiện dần, phóng to khi chạm ô, thẻ viewport, vòng focus, form dài, miễn trừ.
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseSteps } from "../src/steps.js";
import { applyWaivers, pageOf, parseWaivers } from "../src/waivers.js";
import { FAST, root, run } from "./gate.js";

describe("pause and reveal: cases from the independent review", () => {
  const page = (name: string, html: string) => {
    const d = join(root, ".design-kit", "test", "pr");
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, `${name}.html`), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title>${html}`);
    return `.design-kit/test/pr/${name}.html`;
  };
  const O = ["--no-impeccable", "--no-shots", "--no-standalone", "--no-cache", "--viewports", "1280", "--schemes", "light", "--full"];
  const css = "<style>body{margin:0;font:16px/1.6 system-ui;color:#111;background:#fff} main{padding:16px}";
  it("pause: a button whose name only contains 'ẩn' inside a word does not count as a pause control; a delay is not motion", async () => {
    const a = page("chuan-bi", `${css} .bang span{display:inline-block;animation:chay 12s linear infinite} @keyframes chay{to{transform:translateX(-100%)}} @media (prefers-reduced-motion:reduce){.bang span{animation:none}}</style></head><body><main><h1>Tin</h1><button type="button">Chuẩn bị đơn hàng</button><div class="bang"><span>Giảm giá 30% cho mọi đơn hàng trong tuần này</span></div></main></body></html>`);
    expect((await run(["check", a, ...O])).out).toMatch(/soft,pause,span/);
    const b = page("tre", `${css} .hop{width:200px;height:100px;background:#eef;animation:lac .8s ease 5.5s both} @keyframes lac{from{opacity:.5}to{opacity:1}} @media (prefers-reduced-motion:reduce){.hop{animation:none}}</style></head><body><main><h1>Hộp</h1><div class="hop">Hộp hiện sau một lúc</div></main></body></html>`);
    expect((await run(["check", b, ...O])).out).toContain("pause,soft,ok");
  }, 120_000);
  it("reveal: a working reveal in an inner scroll box, a collapsed hidden panel and a delayed transition are fine", async () => {
    const script = '<script>const io=new IntersectionObserver((es)=>es.forEach((e)=>e.isIntersecting&&e.target.classList.add("in")));document.querySelectorAll(".reveal").forEach((el)=>io.observe(el));</script>';
    const sections = '<section><h2 class="reveal" id="p1">Phần một của câu chuyện</h2></section><section><h2 class="reveal" id="p2">Phần hai của câu chuyện</h2></section>';
    const box = page("khung-cuon", `${css} main{height:100vh;overflow:auto} section{min-height:90vh} .reveal{opacity:0;transition:opacity .3s} .reveal.in{opacity:1}</style></head><body><main><h1>Chuyện</h1>${sections}</main>${script}</body></html>`);
    expect((await run(["check", box, ...O])).out).toContain("reveal,soft,ok");
    const panel = page("thu-gon", `${css} .tam{max-height:0;overflow:hidden;opacity:0;visibility:hidden}</style></head><body><main><h1>Câu hỏi</h1><div class="tam" id="t1">Câu trả lời đang thu gọn</div></main></body></html>`);
    expect((await run(["check", panel, ...O])).out).toContain("reveal,soft,ok");
    const late = page("tre-hien", `${css} section{min-height:90vh} .reveal{opacity:0;transition:opacity .6s ease .5s} .reveal.in{opacity:1}</style></head><body><main><h1>Chuyện</h1>${sections}</main>${script}</body></html>`);
    expect((await run(["check", late, ...O])).out).toContain("reveal,soft,ok");
  }, 120_000);
});

describe("--query", () => {
  it("copied from the address bar with its question mark opens the same page as without it (26/12/2026)", async () => {
    const { out } = await run(["check", "test/fixtures/o-an.html", ...FAST, "--full", "--query", "?mo=1"]);
    expect(out).toContain("o-an.html?mo=1");
    expect(out).not.toContain("??");
  }, 60_000);
});

describe("errors", () => {
  it("a missing script and a thrown error are listed in one order, whichever came first (31/12/2026)", async () => {
    // Lỗi script ném ra sau khi tệp thiếu đã trả lời, hoặc ném ngay trong lúc tệp đó còn đang tải.
    let late = false;
    const server = createServer((q, s) => {
      if (q.url === "/thieu.js") return void setTimeout(() => s.writeHead(404).end(), late ? 300 : 0);
      const fail = 'throw new Error("cấu hình hỏng")';
      s.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(`<!doctype html><html lang="vi"><head><meta name="viewport" content="width=device-width"><title>Hai lỗi</title><script>${late ? "" : `addEventListener("error", (e) => { if (e.target !== window) ${fail}; }, true)`}</script><script async src="/thieu.js"></script><script>${late ? fail : ""}</script></head><body><main><h1>Hai lỗi</h1></main></body></html>`);
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    try {
      const { port } = server.address() as { port: number };
      const rows = async (slow: boolean): Promise<string[]> => {
        late = slow;
        return (await run(["check", `http://127.0.0.1:${port}/`, ...FAST, "--no-cache", "--full"])).out.split("\n").filter((l) => l.includes("hard,errors,"));
      };
      const soon = await rows(false);
      expect(soon.map((l) => /failed to load|uncaught/.exec(l)?.[0])).toEqual(["failed to load", "uncaught"]);
      expect(await rows(true)).toEqual(soon);
    } finally {
      server.close();
    }
  }, 120_000);
});

describe("--jobs", () => {
  it("six pages at once, over two browsers, read the same as one after another (26/12/2026)", async () => {
    const pages = ["tot", "loi", "cat-chu", "trong", "co-gian", "buoc"].map((n) => `test/fixtures/${n}.html`);
    const O = ["--no-impeccable", "--no-shots", "--no-standalone", "--no-cache", "--no-density", "--no-hover", "--viewports", "390", "--schemes", "light", "--full"];
    // Máy bận thì HTML về từng đợt, và trang xô lúc tải: số đo theo thời gian (cls, lcp) không so được. Cột cuối của mỗi trang là số phát hiện mềm.
    const table = async (jobs: string): Promise<string[]> =>
      (await run(["check", ...pages, ...O, "--jobs", jobs])).out
        .split("\n")
        .filter((l) => /^(?:status| {2}(?:hard|soft|test\/fixtures))/.test(l) && !/,(?:cls|lcp),/.test(l))
        .map((l) => l.replace(/^( {2}test\/\S+(?: #\S+)?,(?:pass|fail),\d+),\d+$/, "$1"));
    const one = await table("1");
    expect(one.length).toBeGreaterThan(pages.length);
    expect(await table("6")).toEqual(one);
  }, 240_000);
  it("a step that timed out while pages were measured together is tried again alone; one that never works still fails (26/12/2026)", async () => {
    // Nút thứ hai chỉ hiện từ lượt bấm thứ `from`: lượt đầu luôn hết 5 giây, như máy đang bận.
    const state = async (from: number, jobs: string): Promise<string> => {
      let hits = 0;
      const server = createServer((req, res) => {
        if (req.url === "/bam") return void res.writeHead(200, { "content-type": "text/plain" }).end(++hits >= from ? "co" : "chua");
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end('<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Máy bận</title><style>body{margin:0;padding:24px;font:16px/1.6 system-ui;color:#111;background:#fff}button{font:inherit;min-height:44px;min-width:44px}</style></head><body><main><h1>Máy bận</h1><button type="button" id="mo">Mở danh sách</button><div id="cho"></div></main><script>document.getElementById("mo").onclick=async()=>{if(await (await fetch("/bam")).text()==="co")document.getElementById("cho").innerHTML="<button type=button id=chon onclick=this.textContent+=1>Chọn phòng khách</button>"}</script></body></html>');
      });
      await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
      try {
        const steps = JSON.stringify([{ name: "chon", do: [{ click: "#mo" }, { click: "#chon" }] }]);
        return (await run(["check", `http://127.0.0.1:${(server.address() as { port: number }).port}/`, ...FAST, "--no-cache", "--no-standalone", "--no-hover", "--no-density", "--touch", "0", "--full", "--steps", steps, "--jobs", jobs])).out;
      } finally {
        server.closeAllConnections();
        server.close();
      }
    };
    const again = "a step timed out while 2 pages were measured at once, so this state was measured again alone";
    const busy = await state(2, "2");
    expect(busy).toMatch(/^status: "?pass: 2 pages/m);
    expect(busy).toContain(again);
    const broken = await state(Infinity, "2");
    expect(broken).toMatch(/^status: "?fail: 1 of 2 pages/m);
    expect(broken).toContain(again);
    // Một trang mỗi lúc thì hết giờ là hết giờ.
    const alone = await state(2, "1");
    expect(alone).toMatch(/^status: "?fail: 1 of 2 pages/m);
    expect(alone).not.toContain("measured again alone");
  }, 180_000);
  it("the same step broken on several pages is tried again on one of them, not on all (26/12/2026)", async () => {
    let clicks = 0;
    const server = createServer((req, res) => {
      if (req.url === "/bam") clicks++;
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end('<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Hỏng</title><style>body{margin:0;padding:24px;font:16px/1.6 system-ui;color:#111;background:#fff}button{font:inherit;min-height:44px;min-width:44px}</style></head><body><main><h1>Hỏng</h1><button type="button" id="mo" onclick="fetch(\'/bam\')">Mở</button></main></body></html>');
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    try {
      const at = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
      const steps = JSON.stringify([{ name: "mo", do: [{ click: "#mo" }, { click: "#khong-co" }] }]);
      const { out } = await run(["check", `${at}/a`, `${at}/b`, `${at}/c`, ...FAST, "--no-cache", "--no-standalone", "--no-hover", "--no-density", "--touch", "0", "--full", "--steps", steps, "--jobs", "3"]);
      expect(out).toMatch(/^status: "?fail: 3 of 6 pages/m);
      expect(clicks).toBe(4);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }, 120_000);
  it("takes 1 to 16", async () => {
    for (const n of ["0", "17", "ba"]) expect((await run(["check", "test/fixtures/tot.html", "--jobs", n])).out, n).toContain("--jobs must be 1 to 16");
  });
});

describe("waivers (N8)", () => {
  const f = (gate: "hard" | "soft", check: string, where: string) => ({ gate, check, where });
  const reports = () => [
    { target: "a.html?dk=dem", findings: new Map([["1", f("soft", "standalone", "data: URL")], ["2", f("hard", "axe", "color-contrast")], ["3", f("soft", "guide", "button")]]) },
    { target: "a.html?dk=giay #loi", findings: new Map([["1", f("soft", "standalone", "data: URL")]]) },
  ];
  const w = (check: string, where: string, page = "a.html") => ({ page, check, where, reason: "khối liên kết token theo đường dẫn" });
  it("removes matching soft findings on every query and state of the page, refuses hard ones, reports unused", () => {
    const rs = reports();
    const res = applyWaivers(rs, [w("standalone", "data: URL"), w("axe", "color-contrast"), w("copy", "p", "b.html")]);
    expect(rs[0]!.findings.size).toBe(2);
    expect(rs[1]!.findings.size).toBe(0);
    expect(res.used).toEqual([expect.objectContaining({ check: "standalone", count: 2 })]);
    expect(res.refused.map((x) => x.check)).toEqual(["axe"]);
    // b.html không có trong lượt chạy: không nhắc gỡ. Mục của a.html không khớp gì thì nhắc.
    expect(res.unused).toEqual([]);
    expect(applyWaivers(reports(), [w("copy", "p")]).unused.map((x) => x.where)).toEqual(["p"]);
  });
  it("uses only the first 5 waivers of a page and rejects a reason that says nothing", () => {
    const many = Array.from({ length: 6 }, (_, i) => w("guide", `x${i}`));
    expect(applyWaivers(reports(), many).tooMany).toEqual(["a.html"]);
    expect(() => parseWaivers('[{"page":"a.html","check":"guide","where":"b","reason":"ok"}]', "w.json")).toThrow(/shorter than 12/);
    expect(() => parseWaivers('{"page":"a.html"}', "w.json")).toThrow(/JSON array/);
  });
  it("pageOf drops ?query and a real state name, not a ' #' inside the file name (25/11/2026)", () => {
    for (const [label, want] of [
      ["a.html?dk=dem #loi", "a.html"], ["a.html #buoc_2-x", "a.html"], ["bao cao #2.html", "bao cao #2.html"],
      ["bao cao #2.html?dk=dem #loi", "bao cao #2.html"], ["http://localhost:5173/#/trang", "http://localhost:5173/#/trang"], ["http://x/a #b/c.html", "http://x/a #b/c.html"],
    ]) expect(pageOf(label!), label).toBe(want);
    const rs = [{ target: "bao cao #2.html", findings: new Map([["1", f("soft", "guide", "button")]]) }];
    expect(applyWaivers(rs, [w("guide", "button", "bao cao #2.html")]).used).toHaveLength(1);
  });
  it("a waivers or steps file with a BOM (PowerShell 5.1, Notepad) is read (25/11/2026)", () => {
    expect(parseWaivers('\uFEFF[{"page":"a.html","check":"guide","where":"b","reason":"khối mẫu không có bước kế"}]', "w.json")).toHaveLength(1);
    expect(parseSteps('\uFEFF[{"name":"mo","do":[{"click":"#a"}]}]', "s.json")).toHaveLength(1);
  });
  it("check lists waived findings and drops them from the counts", async () => {
    const file = join(root, ".design-kit", "test", "mien-tru.json");
    mkdirSync(join(root, ".design-kit", "test"), { recursive: true });
    writeFileSync(file, JSON.stringify([{ page: "test/fixtures/tot.html", check: "standalone", where: "data: URL", reason: "trang mẫu liên kết token theo đường dẫn, chỉ chạy qua http" }]));
    const { out } = await run(["check", "test/fixtures/tot.html", ...FAST, "--waivers", ".design-kit/test/mien-tru.json", "--full"]);
    expect(out).toMatch(/waived\[1\]\{page,check,where,findings,reason\}:\n {2}test\/fixtures\/tot\.html,standalone,"data: URL",1,/);
    expect(out).toContain("standalone,soft,ok");
    const missing = await run(["check", "test/fixtures/tot.html", ...FAST, "--waivers", "khong-co.json"]);
    expect(missing.out).toContain("--waivers: not found");
  }, 120_000);
});

describe("check on real pages, part two", () => {
  it("pause (WCAG 2.2.2): a marquee that runs forever with no pause control is soft; a spinner or a pause button is fine", async () => {
    const a = await run(["check", "test/fixtures/chay-mai.html", ...FAST, "--full"]);
    expect(a.out).toMatch(/soft,pause,span,"?chay runs forever with no pause or stop control/);
    expect(a.out).not.toMatch(/pause,div\.xoay/);
    const b = await run(["check", "test/fixtures/chay-co-dung.html", ...FAST, "--full"]);
    expect(b.out).toContain("pause,soft,ok");
  }, 120_000);

  it("reveal: text that a scroll reveal never shows with reduced motion is soft; a hover tip and a working reveal are fine", async () => {
    const a = await run(["check", "test/fixtures/hien-dan.html", ...FAST, "--full"]);
    expect(a.out).toMatch(/soft,reveal,h2#phan-1,.*stays invisible/);
    expect(a.out).toMatch(/soft,reveal,h2#phan-2/);
    expect(a.out).not.toMatch(/reveal,span\.meo/);
    const b = await run(["check", "test/fixtures/hien-dan-dung.html", ...FAST, "--full"]);
    expect(b.out).toContain("reveal,soft,ok");
  }, 120_000);

  it("input-zoom: typing fields with small text at phone width are reported, other controls are not", async () => {
    const { out } = await run(["check", "test/fixtures/o-nho.html", ...FAST, "--full"]);
    // Ca rõ ràng ở mọi cách đặt ngưỡng: 13px và 14px bị phóng to, 16px thì không, ô tích không mở bàn phím.
    expect(out).toMatch(/soft,input-zoom,.*input#nho.*13px text: iOS zooms/);
    expect(out).toMatch(/soft,input-zoom,.*select#chon-nho.*14px text: iOS zooms/);
    expect(out).not.toMatch(/input-zoom,.*input#du/);
    expect(out).not.toMatch(/input-zoom,.*input#tich/);
    // 15px vẫn bị phóng trên mọi bản iOS đã phát hành; ô chỉ đọc vẫn nhận focus khi chạm; ô bị khoá thì không.
    expect(out).toMatch(/soft,input-zoom,.*textarea#vua.*15px text: iOS zooms/);
    expect(out).toMatch(/soft,input-zoom,.*input#chi-doc.*13px text: iOS zooms/);
    expect(out).not.toMatch(/input-zoom,.*input#khoa/);
    const wide = await run(["check", "test/fixtures/o-nho.html", "--no-impeccable", "--no-shots", "--viewports", "1280", "--schemes", "light"]);
    expect(wide.out).toContain("input-zoom,soft,skipped");
    // 320 cũng là khổ điện thoại: phép đo chạy ở đó, nên bảng không được ghi "skipped" khi đang có phát hiện.
    const narrow = await run(["check", "test/fixtures/o-nho.html", "--no-impeccable", "--no-shots", "--viewports", "320", "--schemes", "light"]);
    expect(narrow.out).toMatch(/soft,input-zoom,.*input#nho/);
    expect(narrow.out).not.toContain("input-zoom,soft,skipped");
  }, 120_000);

  it("a page without a viewport meta fails: a phone lays it out 980px wide and shrinks it", async () => {
    const { out, code } = await run(["check", "test/fixtures/khong-viewport.html", ...FAST, "--strict", "--full"]);
    expect(out).toContain("fail: 1 of 1");
    expect(out).toMatch(/hard,viewport,.*no <meta name=\\"?viewport\\"?>.*lays out 980px wide/);
    expect(out).toMatch(/16px body text shows at 6\.4px/);
    expect(code).toBe(1);
    // Không có khổ điện thoại nào trong --viewports: không đo, bảng ghi skipped.
    const wide = await run(["check", "test/fixtures/khong-viewport.html", "--no-impeccable", "--no-shots", "--viewports", "1280", "--schemes", "light"]);
    expect(wide.out).toContain("viewport,hard,skipped");
  }, 120_000);

  it("a focus ring drawn only with box-shadow is reported: forced-colors mode removes box-shadow", async () => {
    const { out } = await run(["check", "test/fixtures/vong-bong.html", ...FAST, "--full"]);
    expect(out).toMatch(/focus,.*button#chi-bong.*disappears in forced-colors mode/);
    // Công tắc tuỳ biến: ô thật trong suốt (viền mặc định 1px của nó không ai thấy), vệt bên cạnh chỉ có bóng.
    expect(out).toMatch(/focus,.*input#tu-dong.*disappears in forced-colors mode/);
    // Bóng cộng viền trong suốt (màu hệ thống tô lại viền), và viền thật: không báo.
    expect(out).not.toMatch(/bong-vien-trong.*forced-colors/);
    expect(out).not.toMatch(/input#vien.*forced-colors/);
    expect(out).not.toContain("no visible focus ring");
  }, 120_000);

  it("long-form counts fields a person can see: checkboxes in a closed <details> or a hidden step do not count", async () => {
    // Đóng: 3 ô nhập + 1 công tắc tuỳ biến (ô thật trong suốt vẫn tính). 14 ô tích trong <details> và 6 nhóm radio hidden không tính.
    const closed = await run(["check", "test/fixtures/o-an.html", ...FAST, "--full"]);
    expect(closed.out).toContain("long-form,soft,ok");
    expect(closed.out).not.toContain("fields on one screen");
    // Mở khối nâng cao (?mo=1): 3 + 1 + 14 = 18 ô đang hiện.
    const open = await run(["check", "test/fixtures/o-an.html", ...FAST, "--full", "--query", "mo=1"]);
    expect(open.out).toContain("18 fields on one screen");
  }, 120_000);

  it("passes a page built on the tokens", async () => {
    const { out, code } = await run(["check", "test/fixtures/tot.html", ...FAST, "--strict"]);
    expect(out).toContain("pass: 1 pages, 0 hard failures");
    expect(code).toBeUndefined();
  }, 120_000);
});
