// Trang tự chuyển đi hay tự nạp lại (22/12/2026): chỉ mất đúng trang đó, và trang đích không bị đo lặng lẽ dưới tên trang gốc.
// Kèm gốc phục vụ tệp (bản dựng Vite, trang ngoài repo) và địa chỉ có neo.
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { launchBrowser, lazyBrowser, serveRoot, startServer } from "../src/browser.js";
import { sameAddress, signInInstead, watchDocs } from "../src/load.js";
import { cell, own, root, rows, run } from "./gate.js";

const NARROW = ["--no-cache", "--no-shots", "--no-impeccable", "--no-standalone", "--no-copy", "--full", "--viewports", "390", "--schemes", "light"];
const QUIET = [...NARROW, "--no-density", "--no-hover", "--touch", "0"];
const html = (body: string, head = ""): string =>
  `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="text-scale" content="scale"><title>Trang thử</title>${head}<style>body{margin:0;padding:24px;font:1rem/1.6 system-ui;color:#111;background:#fff}</style></head><body><main><h1>Trang thử</h1>${body}</main></body></html>`;
const line = (out: string, page: string): string | undefined => out.split("\n").find((l) => l.startsWith(`  ${page},`))?.trim();

describe("a page that navigates or reloads itself", () => {
  it("a reload right after load and a redirect in <head>: measured as what they become, the healthy page keeps its row", async () => {
    const f = (n: string): string => `test/fixtures/${n}.html`;
    const { out, code } = await run(["check", f("tu-nap-lai-sai"), f("tu-chuyen-trang"), f("tot"), ...NARROW, "--jobs", "3"]);
    expect(code, out).toBeUndefined();
    expect(out).not.toMatch(/^(error|code):/m);
    expect(line(out, f("tu-nap-lai-sai"))).toBe(`${f("tu-nap-lai-sai")},pass,0,0`);
    // Trang đích sạch, trang gốc có chữ 10px: đo trang nào thì nói trang đó, ngay ở cột kết quả và ở dòng đầu (31/12/2026).
    expect(line(out, f("tu-chuyen-trang"))).toBe(`${f("tu-chuyen-trang")},pass (on /test/fixtures/tu-nap-lai-dung.html),0,0`);
    expect(out).toMatch(/^status: "?pass: 3 pages, 0 hard failures; 1 measured at another address, see pages"?$/m);
    expect(out).toContain(`${f("tu-chuyen-trang")}: the page went to /test/fixtures/tu-nap-lai-dung.html by itself: that page was measured under this name`);
    expect(out).not.toContain(`${f("tu-nap-lai-sai")}: the page went to`);
    const alone = (await run(["check", f("tot"), ...NARROW])).out;
    expect(line(out, f("tot"))).toBe(line(alone, f("tot")));
    // Mọi lần nạp phụ cũng qua được cú nạp lại.
    for (const id of ["motion", "viewport", "touch", "image-density", "hover-only"]) expect(cell(out, id), id).toBe("ok");
  }, 180_000);

  it("a page that leaves while it is still downloading is named where it lands; one that only asks for a file stays itself", async () => {
    // Trang chưa tải xong đã chuyển đi: tin nó bị huỷ tới sau tin hỏi trang mới. Cổng từng đo trang đích dưới tên trang này, tuỳ máy nhanh hay chậm (CI, 01/01/2027).
    const web = createServer((req, res) => {
      const path = req.url ?? "";
      if (path.startsWith("/tep")) return void setTimeout(() => res.writeHead(204).end(), 600);
      if (path.startsWith("/cham")) return void setTimeout(() => res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html("<p>Trang đích.</p>")), 600);
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      if (path.startsWith("/a.html")) {
        res.write(`<!doctype html><script>location.replace("b.html")</script>${" ".repeat(2048)}`);
        return void setTimeout(() => res.end("<p>Đang đưa bạn đi.</p>"), 1500);
      }
      // Hỏi một tệp, máy chủ trả 204 nên trang ở nguyên; đổi địa chỉ trong lúc đợi cũng không phải là tài liệu mới. Từng bị coi là mới khi 204 tới chậm
      // (máy bận, 02/01/2027), và ở trang đi thật (d.html) thì cú chuyển sau đó không ai đếm: trang đích mang tên địa chỉ tạm.
      const go = (to: string): string => `<script>addEventListener("load",()=>{location.href="${to}";setTimeout(()=>history.replaceState(null,"","/tam.html"),100)})</script>`;
      res.end(html(`<p>Trang chủ của xưởng.</p>${path.startsWith("/c.html") ? go("/tep") : path.startsWith("/d.html") ? go("/cham.html") : ""}`));
    });
    await new Promise<void>((ok) => web.listen(0, "127.0.0.1", ok));
    try {
      const origin = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
      const { out } = await run(["check", `${origin}/a.html`, `${origin}/c.html`, `${origin}/d.html`, ...QUIET]);
      expect(out).toMatch(/a\.html"?,pass \(on \/b\.html\),0,/);
      expect(out).toMatch(/c\.html"?,pass,0,/);
      expect(out).toMatch(/d\.html"?,pass \(on \/cham\.html\),0,/);
      expect(out).not.toMatch(/tam\.html/);
    } finally {
      web.close();
    }
  }, 120_000);

  it("a change of #anchor while a reload is still waiting for its answer is not that reload", async () => {
    // Cùng một địa chỉ, nên chỉ nhìn địa chỉ thì không phân biệt được: phải đợi máy chủ trả lời.
    let answer: (() => void) | undefined;
    let asks = 0;
    const web = createServer((req, res) => {
      // Trình duyệt còn tự hỏi biểu tượng của trang, lúc trước lúc sau.
      if (!req.url?.startsWith("/e.html")) return void res.writeHead(404).end();
      const send = (script: string) => (): void => void res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html(`<p>Bảng giờ làm.</p>${script}`));
      if (++asks === 1) send('<script>addEventListener("load",()=>setTimeout(()=>{location.reload();setTimeout(()=>{location.hash="gio"},100)},50))</script>')();
      else answer = send("");
    });
    await new Promise<void>((ok) => web.listen(0, "127.0.0.1", ok));
    const { browser } = await launchBrowser(process.env);
    try {
      const page = await browser.newPage();
      const docs = watchDocs(page);
      const url = `http://127.0.0.1:${(web.address() as AddressInfo).port}/e.html`;
      await page.goto(url);
      await expect.poll(() => page.url(), { timeout: 10_000 }).toBe(`${url}#gio`);
      await expect.poll(() => answer, { timeout: 10_000 }).toBeDefined();
      expect(docs.count()).toBe(1);
      answer!();
      await expect.poll(() => docs.count(), { timeout: 10_000 }).toBe(2);
    } finally {
      web.closeAllConnections();
      web.close();
      await browser.close();
    }
  }, 60_000);

  it("a page that moves while it is being measured is measured where it lands, on a slow machine as on a fast one", async () => {
    const d = own("chuyen-muon");
    writeFileSync(join(d, "a.html"), html('<p style="font-size:10px">Phiên đã hết hạn, đang đưa bạn về trang đăng nhập.</p><script>setTimeout(()=>location.replace("b.html"),700)</script>'));
    writeFileSync(join(d, "b.html"), html("<p>Nhập số điện thoại đã đăng ký để nhận mã.</p>"));
    const { out } = await run(["check", "a.html", ...QUIET], d);
    expect(line(out, "a.html"), out).toBe("a.html,pass (on /.design-kit/test/chuyen-muon/b.html),0,0");
    expect(out).toContain("the page went to /.design-kit/test/chuyen-muon/b.html by itself");
    expect(out).not.toContain("not measured");
  }, 120_000);

  it("a page that has not moved yet when a fast gate is done with it is measured again, where it lands", async () => {
    // Máy nhanh dựng bằng máy chủ: lần mở đầu trang đứng yên (cổng đo xong trước khi nó kịp chuyển), từ lần mở sau nó chuyển đi sớm.
    let mo = 0;
    const web = createServer((req, res) => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      if (!/a\.html/.test(req.url ?? "")) return void res.end(html("<p>Nhập số điện thoại đã đăng ký để nhận mã.</p>"));
      res.end(html(`<p style="font-size:10px">Phiên đã hết hạn, đang đưa bạn về trang đăng nhập.</p>${++mo > 1 ? '<script>setTimeout(()=>location.replace("b.html"),400)</script>' : ""}`));
    });
    await new Promise<void>((ok) => web.listen(0, "127.0.0.1", ok));
    try {
      const url = `http://127.0.0.1:${(web.address() as AddressInfo).port}/a.html`;
      const { out } = await run(["check", url, ...QUIET]);
      expect(rows(out, "text-min"), out).toEqual([]);
      expect(out).toMatch(/^status: "pass: 1 page/m);
      expect(out).toMatch(/the page went to \/b\.html by itself: that page was measured/);
      expect(out).not.toContain("not measured");
    } finally {
      web.close();
    }
  }, 120_000);

  it("a page that never stops reloading fails alone, and is neither cached nor called fixed", async () => {
    const d = own("nap-lai-mai");
    writeFileSync(join(d, "a.html"), html('<p style="font-size:13px">Bảng số tự làm mới, chữ nhỏ mà dài hơn ba mươi ký tự.</p>'));
    writeFileSync(join(d, "tot.html"), html('<p style="font-size:13px">Trang lành, chữ nhỏ mà dài hơn ba mươi ký tự.</p>'));
    const args = ["check", "a.html", "tot.html", ...QUIET.filter((x) => x !== "--no-cache")];
    const before = (await run(args, d)).out;
    expect(rows(before, "body-size")).toHaveLength(2);
    writeFileSync(join(d, "a.html"), html('<p>Bảng số tự làm mới.</p><script>addEventListener("load",()=>setTimeout(()=>location.reload(),400))</script>'));
    const out = (await run(args, d)).out;
    expect(out).toMatch(/^status: "fail: 1 of 2 pages have hard failures/m);
    expect(rows(out, "render").join("\n")).toMatch(/hard,a\.html,render,page,"?the page reloaded by itself while it was being measured, so it was not checked: .*,load$/);
    expect(line(out, "a.html")).toBe("a.html,fail,1,0");
    expect(line(out, "tot.html")).toBe(line(before, "tot.html"));
    expect(out).toMatch(/^since_last: "?0 fixed, 1 new, \d+ same/m);
    // Lượt sau: trang lành lấy từ đệm, trang này đo lại.
    expect((await run(args, d)).out).toContain("1 of 2 pages unchanged");
    expect((await run([...args.filter((x) => x !== "tot.html"), "--strict"], d)).code).toBe(1);
  }, 240_000);

  it("a state whose steps open another page is measured there; replaceState is not a move", async () => {
    const d = own("buoc-sang-trang");
    writeFileSync(join(d, "b.html"), html('<p id="nho" style="font-size:10px">Đơn hàng số 12 đang chờ giao trong hôm nay.</p>'));
    writeFileSync(join(d, "a.steps.json"), '[{"name":"don","do":[{"click":"#di"}]}]');
    // Liên kết tính theo địa chỉ đã đổi, nên viết từ gốc.
    writeFileSync(join(d, "a.html"), html('<p><a id="di" href="/.design-kit/test/buoc-sang-trang/b.html">Xem đơn hàng</a></p><script>history.replaceState(null,"","/app/trang-chu")</script>'));
    const { out } = await run(["check", "a.html", ...QUIET], d);
    expect(line(out, "a.html"), out).toMatch(/^a\.html,pass,0,/);
    expect(rows(out, "text-min").join("\n")).toMatch(/a\.html #don,text-min,"?p#nho/);
    expect(out).not.toContain("the page went to");
  }, 120_000);

  it("a timer that asks a slow server for the next view, or for another page, is waited for (27/12/2026)", async () => {
    // Hẹn giờ đã chạy mà máy chủ chưa trả lời: hỏi trang ngay lúc đó thì màn vẫn là màn cũ, và cổng im lặng, có hay không tuỳ máy nhanh hay chậm.
    const web = createServer((req, res) => {
      const slow = /\/(?:kq|b\.html)/.test(req.url ?? "");
      setTimeout(() => {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        if (/\/kq/.test(req.url ?? "")) return void res.end("Đã nhận đơn, xưởng gọi lại trong ngày.");
        if (slow) return void res.end(html("<p>Trang chủ của xưởng.</p>"));
        res.end(html(`<p id="cau" role="status">Kiểm tra lại đơn rồi gửi.</p><button id="gui" type="button">Gửi đơn</button> <button id="di" type="button">Về trang chủ</button><script>
          const cau = document.getElementById("cau");
          document.getElementById("gui").onclick = () => { cau.textContent = "Đang gửi đơn."; setTimeout(async () => { cau.textContent = await (await fetch("/kq")).text(); }, 1500); };
          document.getElementById("di").onclick = () => { setTimeout(() => { location.href = "/b.html"; }, 1500); };
        </script>`));
      }, slow ? 900 : 0);
    });
    await new Promise<void>((ok) => web.listen(0, "127.0.0.1", ok));
    try {
      const url = `http://127.0.0.1:${(web.address() as AddressInfo).port}/a.html`;
      const steps = [{ name: "gui", do: [{ click: "#gui" }] }, { name: "gui-xong", do: [{ click: "#gui" }, { wait: 2900 }] }, { name: "di", do: [{ click: "#di" }] }];
      const { out } = await run(["check", url, ...QUIET, "--steps", JSON.stringify(steps)]);
      const wait = Number(/a\.html #gui: a timer changed the page soon after these steps.*?wait\W+(\d+)/.exec(out)?.[1]);
      // Từ 1500 trở lên là tới: hết `wait` cổng còn đợi mạng im.
      expect(wait, out).toBeGreaterThanOrEqual(1600);
      expect(out).toMatch(/a\.html #di: a timer opened \/b\.html soon after these steps, and that page was not measured/);
      expect(out).not.toMatch(/#gui-xong: a timer/);
    } finally {
      web.close();
    }
  }, 120_000);

  it("a gate error on one page costs that page only", async () => {
    const d = own("hong-mot-trang");
    // Trang ghi đè hàm mà phép đo dùng: lỗi bất ngờ ở đúng một trang.
    writeFileSync(join(d, "a.html"), html('<p>Đoạn chữ.</p><script>window.getComputedStyle = () => { throw new Error("hỏng") }</script>'));
    writeFileSync(join(d, "b.html"), html("<p>Đoạn chữ.</p>"));
    const { out } = await run(["check", "a.html", "b.html", ...QUIET], d);
    expect(rows(out, "render").join("\n")).toMatch(/hard,a\.html,render,page,"?not checked, the gate failed on this page: /);
    expect(line(out, "b.html")).toMatch(/^b\.html,pass,0,/);
  }, 120_000);
});

describe("a page that only shows its sign-in page (31/12/2026)", () => {
  const form = '<form id="f"><p><label for="m">Mật khẩu</label> <input id="m" type="password" style="font:inherit;min-height:44px"></p><button style="font:inherit;min-height:44px">Vào</button></form>';
  it("is not measured, --strict exits 1; with steps that sign in, or under its own address, it is a pass", async () => {
    const d = own("cua-dang-nhap");
    const guard = (to: string): string => html(`<p>Doanh thu tháng này.</p><script>if(!sessionStorage.vao)location.replace("${to}")</script>`);
    writeFileSync(join(d, "bao-cao.html"), guard("dang-nhap.html"));
    writeFileSync(join(d, "kho.html"), guard("dang-nhap.html"));
    writeFileSync(join(d, "chao.html"), html('<script>location.replace("trang-chu.html")</script>'));
    writeFileSync(join(d, "trang-chu.html"), html("<p>Trang chủ của xưởng.</p>"));
    writeFileSync(join(d, "dang-nhap.html"), html(`${form}<script>document.getElementById("f").onsubmit=(e)=>{e.preventDefault();sessionStorage.vao=1;location.href="kho.html"}</script>`));
    writeFileSync(join(d, "kho.steps.json"), '[{"name":"da-vao","do":[{"fill":["#m","x"]},{"click":"button"},{"expect":["p","Doanh thu"]}]}]');
    const to = "(on /.design-kit/test/cua-dang-nhap/dang-nhap.html)";
    const shut = await run(["check", "bao-cao.html", "chao.html", ...QUIET, "--strict"], d);
    expect(line(shut.out, "bao-cao.html"), shut.out).toMatch(`bao-cao.html,not measured ${to},0,`);
    expect(line(shut.out, "chao.html")).toMatch("chao.html,pass (on /.design-kit/test/cua-dang-nhap/trang-chu.html),0,");
    expect(shut.out).toMatch(/^status: "?not fully measured: 2 pages, 0 hard failures where measured; 1 not measured, only the sign-in page in front of it; 1 measured at another address, see pages"?$/m);
    expect(shut.out).toContain("bao-cao.html sends people who are not signed in to /.design-kit/test/cua-dang-nhap/dang-nhap.html");
    expect(shut.code).toBe(1);
    const open = await run(["check", "kho.html", "dang-nhap.html", ...QUIET, "--strict"], d);
    expect(line(open.out, "kho.html"), open.out).toMatch(`kho.html,pass ${to},0,`);
    expect(line(open.out, "kho.html #da-vao")).toMatch(/#da-vao"?,pass,0,/);
    expect(line(open.out, "dang-nhap.html")).toMatch("dang-nhap.html,pass,0,");
    expect(open.code).toBeUndefined();
  }, 240_000);

  it("an app that swaps the address with history.replaceState, by path or by #", async () => {
    const d = own("cua-spa");
    const spa = (to: string): string => html(`<div id="g"></div><script>history.replaceState(null,"","${to}");document.getElementById("g").innerHTML=${JSON.stringify(form)}</script>`);
    writeFileSync(join(d, "a.html"), spa("/login?next=/a"));
    writeFileSync(join(d, "b.html"), spa("#/dang-nhap"));
    writeFileSync(join(d, "c.html"), spa("/app/c"));
    const { out } = await run(["check", "a.html", "b.html", "c.html", ...QUIET], d);
    expect(line(out, "a.html"), out).toMatch(/^a\.html,"?not measured \(on \/login/);
    expect(line(out, "b.html")).toMatch(/^b\.html,"?not measured \(on .*b\.html#\/dang-nhap\)/);
    // Đổi địa chỉ mà không phải trang đăng nhập theo tên: có ô mật khẩu và đường dẫn khác hẳn thì cũng là cửa.
    expect(line(out, "c.html")).toMatch(/^c\.html,"?not measured \(on \/app\/c\)/);
    // Bộ đệm giữ cả điều này: lượt sau không được thành "đạt".
    const cached = ["check", "a.html", ...QUIET.filter((x) => x !== "--no-cache"), "--strict"];
    await run(cached, d);
    const again = await run(cached, d);
    expect(again.out).toContain("results reused");
    expect(line(again.out, "a.html")).toContain("not measured (on /login");
    expect(again.code).toBe(1);
  }, 120_000);

  it("knows a sign-in page from a language prefix, a widget on the home page, and a page asked for by name", () => {
    const o = "http://x.vn";
    for (const [a, b, pass] of [["/kho", "/login", false], ["/kho", "/vi/dang-nhap?next=/kho", false], ["/", "/auth/authorize", false], ["/kho", "/users/sign_in", false], ["/auth/kho", "/auth/login", false], ["/cua-dang-nhap/kho.html", "/cua-dang-nhap/dang-nhap.html", false], ["/kho", "/xac-thuc", true], ["/#/kho", "/#/login", false], ["/kho", "http://accounts.y.com/o", false]] as const) {
      expect(signInInstead(o + a, b.startsWith("http") ? b : o + b, pass), `${a} → ${b}`).toBe(true);
    }
    for (const [a, b, pass] of [["/", "/vi/", true], ["/gia", "/vi/gia", true], ["/login", "/vi/login", true], ["/dang-nhap.html", "/xac-thuc", true], ["/kho", "/kho/", true], ["/kho", "/kho/moi", false], ["/bai", "/blog/author/ha", false], ["/bai", "/blogin", false], ["/auth/kho", "/auth/kho-moi", false], ["/login", "/login/buoc-2", true], ["/#gia", "/#lien-he", true], ["/kho", "http://y.com/kho-hang", false]] as const) {
      expect(signInInstead(o + a, b.startsWith("http") ? b : o + b, pass), `${a} → ${b}`).toBe(false);
    }
  });
});

describe("sameAddress", () => {
  it("ignores what servers rewrite, not another page", () => {
    for (const [a, b] of [["http://x.vn/", "https://www.x.vn/index.html"], ["http://x.vn/gia", "http://x.vn/gia/"], ["http://x.vn/gia.html?a=1#b", "http://x.vn/gia"], ["http://x.vn/b%C3%A1n.html", "http://x.vn/bán.html"]]) expect(sameAddress(a!, b!), a).toBe(true);
    for (const [a, b] of [["http://x.vn/", "http://x.vn/dang-nhap"], ["http://x.vn/a", "http://y.vn/a"], ["http://x.vn/a/index.html", "http://x.vn/b/"]]) expect(sameAddress(a!, b!), a).toBe(false);
  });
});

describe("the folder a local page is served from", () => {
  it("keeps the repo root for this project's own pages", () => {
    for (const f of readdirSync(join(root, "blocks/html")).filter((x) => x.endsWith(".html"))) expect(serveRoot(join(root, "blocks/html", f)), f).toBe(root);
    expect(serveRoot(join(root, "blocks/react/index.html"))).toBe(join(root, "blocks/react"));
  });

  it("a build with /assets/ paths, from its own folder and from a page below it, is not blank", async () => {
    const { out } = await run(["check", "test/fixtures/ban-dung-goc/index.html", "test/fixtures/ban-dung-goc/gioi-thieu/index.html", "test/fixtures/ban-dung-tuong-doi/index.html", ...QUIET]);
    expect(out).toMatch(/^status: "?pass: 3 pages/m);
    expect(rows(out, "errors")).toEqual([]);
  }, 120_000);

  it("outside any repo, ../ links resolve", async () => {
    const d = mkdtempSync(join(tmpdir(), "dk-ngoai-"));
    try {
      cpSync(join(root, "test/fixtures/ngoai-repo"), d, { recursive: true });
      expect(serveRoot(join(d, "bao-cao", "cung-thu-muc.html"))).toBe(join(d, "bao-cao"));
      const { out } = await run(["check", "bao-cao/thang-12.html", ...QUIET], d);
      expect(rows(out, "errors"), out).toEqual([]);
      expect(rows(out, "body-lh")).toEqual([]);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 120_000);
});

describe("--query on an address with a fragment", () => {
  it("goes before the #", async () => {
    const s: { server: Server; origin: string } = await startServer(join(root, "test/fixtures"));
    try {
      const { out } = await run(["check", `${s.origin}/dia-chi-thang.html#gia`, "--query", "co=nho", ...QUIET]);
      expect(rows(out, "text-min").join("\n"), out).toContain("p#chu");
    } finally {
      s.server.close();
    }
  }, 120_000);
});

describe("lazyBrowser", () => {
  it("starts once, on the first context, and not at all when nobody asks", async () => {
    let n = 0;
    const fake = { newContext: async () => "ctx", close: async () => void n++, isConnected: () => true };
    const idle = lazyBrowser(async () => (n += 10, fake) as never);
    await idle.close();
    expect(n).toBe(0);
    const used = lazyBrowser(async () => (n += 10, fake) as never);
    expect(await Promise.all([used.browser.newContext(), used.browser.newContext()])).toEqual(["ctx", "ctx"]);
    await used.close();
    expect(n).toBe(11);
  });
});
