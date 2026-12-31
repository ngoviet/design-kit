// Cổng chỉ được nói điều nó đã đo (22/12/2026). Mỗi ca dưới đây từng cho kết quả sai mà bảng vẫn ghi "ok" hay "fixed": phép đo hỏng,
// trang đến muộn, địa chỉ đổi sau thao tác, tệp chỉ một lượt nạp phụ dùng, trạng thái không ai đo trên màn chạm.
import { copyFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cell, checkMany, own, root, rows, run } from "./gate.js";

/** Khác BASE của gate.ts ở chỗ giữ bộ đệm: vài ca ở đây kiểm chính bộ đệm. */
const BASE = ["--no-impeccable", "--no-shots", "--no-standalone", "--no-copy", "--schemes", "light", "--full"];
const check = async (page: string, ...extra: string[]): Promise<string> => (await run(["check", `test/fixtures/${page}.html`, ...BASE, "--no-cache", ...extra])).out;
const page = (body: string, css = ""): string =>
  `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trang thử</title><style>body{margin:0;padding:24px;font:16px/1.6 system-ui;color:#111;background:#fff}button{font:inherit;min-height:44px;min-width:44px}${css}</style></head><body><main><h1>Trang thử</h1>${body}</main></body></html>`;

/** Máy chủ chỉ trả lời `loads` lần nạp trang đầu, sau đó ngắt kết nối như máy chủ dev bị tắt. */
async function dying(loads: number, html: string): Promise<{ server: Server; url: string }> {
  let n = 0;
  const server = createServer((req, res) => {
    if (req.url !== "/" || ++n > loads) return void res.socket?.destroy();
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  return { server, url: `http://127.0.0.1:${(server.address() as { port: number }).port}/` };
}

describe("reduced motion starts from the page's own address (issue 18)", () => {
  it("a state reached through history.pushState is measured, not skipped with an ok", async () => {
    const out = await check("spa-buoc", "--viewports", "390");
    expect(out).not.toMatch(/motion[^"]*: not measured/);
    expect(rows(out, "motion").join("\n")).toMatch(/#bai-1,motion,div quay,"?1 animation\(s\) still run/);
    expect(out).toMatch(/^status: "fail: 1 of 2 pages/m);
  }, 120_000);

  it("a script that breaks, or a page that stays blank, only for people who asked for less motion is reported", async () => {
    const d = own("giam-hong");
    writeFileSync(join(d, "loi.html"), page('<p>Đoạn chữ.</p><script>if(matchMedia("(prefers-reduced-motion: reduce)").matches)khongCo.chay()</script>'));
    writeFileSync(join(d, "trang.html"), page('<div id="g"></div><script>if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.getElementById("g").innerHTML="<p>Chào anh chị.</p>";else document.querySelector("main").remove()</script>'));
    const { out } = await run(["check", ".design-kit/test/giam-hong/loi.html", ".design-kit/test/giam-hong/trang.html", ...BASE, "--no-cache", "--viewports", "390", "--touch", "0", "--no-hover", "--no-density"]);
    expect(rows(out, "errors").join("\n")).toMatch(/loi\.html,errors,page,"?with prefers-reduced-motion: reduce: uncaught ReferenceError/);
    expect(rows(out, "render").join("\n")).toMatch(/trang\.html,render,page,"?with prefers-reduced-motion: reduce the page shows nothing/);
  }, 120_000);
});

describe("a check that did not run says so in the table, the status line and --recheck", () => {
  it("a dev server that stops halfway: every later check reads not measured, not ok", async () => {
    const { server, url } = await dying(1, page("<p>Máy chủ tắt sau lần nạp đầu.</p>"));
    try {
      const { out } = await run(["check", url, ...BASE, "--viewports", "390"]);
      for (const id of ["motion", "reveal", "viewport", "touch", "image-density", "hover-only"]) expect(cell(out, id), id).toBe("not measured");
      // Phép đo xong trước khi máy chủ tắt vẫn là "ok".
      expect(cell(out, "text-min")).toBe("ok");
      // Dòng đầu tiên người đọc thấy: chưa phải là đạt, và phép đo cứng nào chưa chạy.
      expect(out).toMatch(/^status: "not fully measured: 1 pages, 0 hard failures where measured \(not measured: viewport, motion\)"$/m);
    } finally {
      server.close();
    }
  }, 120_000);

  it("counts the pages when only some were not measured", async () => {
    const d = own("dem-chua-do");
    writeFileSync(join(d, "tot.html"), page("<p>Trang đo được đủ.</p>"));
    const { server, url } = await dying(1, page("<p>Máy chủ tắt sau lần nạp đầu.</p>"));
    try {
      const { out } = await run(["check", ".design-kit/test/dem-chua-do/tot.html", url, ...BASE, "--no-cache", "--viewports", "390", "--touch", "0", "--no-hover", "--no-density"]);
      expect(cell(out, "motion")).toBe("not measured on 1 of 2 pages, ok where measured");
      expect(out).toMatch(/^status: "not fully measured: 2 pages, 0 hard failures where measured \(not measured: viewport on 1, motion on 1\)"$/m);
      // Nhiều trang: ghi chú phải nói trang nào.
      expect(out).toContain(`${url}: motion, reveal: not measured`);
    } finally {
      server.close();
    }
  }, 120_000);

  it("a motion finding whose state can no longer be reached with reduced motion is not measured, not fixed", async () => {
    const d = own("do-lai-motion");
    const spin = ".quay{width:80px;height:80px;background:#264;animation:q 1s linear infinite}@keyframes q{to{transform:rotate(360deg)}}";
    const body = (gate: string): string => page(`<button id="mo" type="button">Mở</button><div id="x"></div><script>${gate}document.getElementById("mo").onclick=()=>{document.getElementById("x").innerHTML='<div class="quay" id="q"></div>'}</script>`, spin);
    writeFileSync(join(d, "a.html"), body(""));
    const args = ["check", "a.html", ...BASE, "--no-cache", "--viewports", "390", "--touch", "0", "--no-hover", "--no-density", "--steps", JSON.stringify([{ name: "mo", do: [{ click: "#mo" }] }])];
    const first = (await run(args, d)).out;
    const id = /,([0-9a-z]{6}),light\/390$/m.exec(rows(first, "motion").join("\n"))?.[1];
    expect(id, first).toBeDefined();
    // Nút biến mất với người giảm chuyển động: không tới được trạng thái, nên chưa ai biết hình còn quay không.
    writeFileSync(join(d, "a.html"), body('if(matchMedia("(prefers-reduced-motion: reduce)").matches)document.getElementById("mo").remove();else '));
    const again = (await run([...args, "--recheck", id!], d)).out;
    expect(again).toMatch(new RegExp(`^ {2}${id},not measured,`, "m"));
  }, 120_000);
});

describe("extra loads wait for late content and are part of the cache", () => {
  it("a page drawn 1.5 s after load gets the same hover-only, image-density and tv findings as one drawn at once", async () => {
    const list = (out: string): string[] => ["hover-only", "image-density", "tv-text", "tv-safe"].flatMap((id) => rows(out, id)).map((l) => l.replace(/\?tre=1500/, "").replace(/,[0-9a-z]{6},/, ","));
    const [now, late] = await Promise.all([check("den-muon", "--profile", "tv"), check("den-muon", "--profile", "tv", "--query", "tre=1500")]);
    expect(list(now).length).toBeGreaterThan(5);
    expect(list(late)).toEqual(list(now));
  }, 120_000);

  it("a file only the 2x load uses is part of the result: replacing it is seen", async () => {
    const d = own("anh-2x");
    copyFileSync(join(root, "test/fixtures/mat-do/anh-390.png"), join(d, "a1.png"));
    copyFileSync(join(root, "test/fixtures/mat-do/anh-390.png"), join(d, "a2.png"));
    writeFileSync(join(d, "a.html"), page('<img id="anh" src="a1.png" srcset="a1.png 1x, a2.png 2x" alt="Ảnh món hàng">', "img{display:block;width:300px;height:auto}"));
    const args = ["check", ".design-kit/test/anh-2x/a.html", ...BASE, "--viewports", "390", "--touch", "0", "--no-hover"];
    expect(rows((await run(args)).out, "image-density").join("\n")).toContain("img#anh");
    expect((await run(args)).out).toContain("1 of 1 pages unchanged");
    copyFileSync(join(root, "test/fixtures/mat-do/anh-1200.png"), join(d, "a2.png"));
    const after = (await run(args)).out;
    expect(after).not.toMatch(/^cache: /m);
    expect(rows(after, "image-density")).toEqual([]);
  }, 120_000);

  it("--profile devices does not reuse a run at the same sizes that never measured the fold", async () => {
    const d = own("gap-dem");
    copyFileSync(join(root, "test/fixtures/gap-sai.html"), join(d, "a.html"));
    const args = ["check", ".design-kit/test/gap-dem/a.html", ...BASE, "--touch", "0", "--no-hover", "--no-density"];
    const plain = (await run([...args, "--viewports", "320x568,390x844,480x320,768x1024,1280x720,1920x1080", "--sweep"])).out;
    expect(cell(plain, "fold")).toBe("skipped");
    expect(rows((await run([...args, "--profile", "devices"])).out, "fold").length).toBeGreaterThan(0);
  }, 180_000);
});

describe("touch and safe-inset reach the states a person taps to, and every --query", () => {
  it("a 28px close button in a sheet opened by a tap, and its actions under the home indicator", async () => {
    const out = await check("nut-nho-buoc", "--viewports", "390,1280", "--no-hover", "--no-density");
    expect(rows(out, "touch").join("\n")).toMatch(/#mo-gio,touch,"?button#dong/);
    expect(rows(out, "touch").every((l) => l.includes("#mo-gio"))).toBe(true);
    expect(rows(out, "safe-inset").join("\n")).toMatch(/#mo-gio,safe-inset,"?button#dat[^\n]*home indicator/);
  }, 120_000);

  it("the second --query is measured on a touch screen too", async () => {
    const out = await check("nut-nho-buoc", "--viewports", "390", "--no-steps", "--query", "a=1,mo=1", "--no-hover", "--no-density");
    expect(rows(out, "touch").join("\n")).toMatch(/\?mo=1,touch,"?button#dong/);
    expect(rows(out, "safe-inset").join("\n")).toMatch(/\?mo=1,safe-inset,"?button#dat/);
  }, 120_000);
});

describe("safe-inset held sideways", () => {
  it("a finding seen only with the phone on its side can be measured again by its id", async () => {
    const d = own("tai-tho-ngang");
    writeFileSync(join(d, "a.html"), page('<p id="doan">Phòng khám mở cửa cả tuần.</p>', "body{padding:calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom))}").replace("initial-scale=1", "initial-scale=1, viewport-fit=cover"));
    const args = ["check", "a.html", ...BASE, "--no-cache", "--viewports", "390,1280", "--touch", "0", "--no-hover", "--no-density"];
    const first = (await run(args, d)).out;
    const id = /p#doan[^\n]*,([0-9a-z]{6}),mobile\/844x390$/m.exec(rows(first, "safe-inset").join("\n"))?.[1];
    expect(id, first).toBeDefined();
    const re = (await run([...args, "--recheck", id!], d)).out;
    expect(re).toMatch(new RegExp(`^ {2}${id},still there,`, "m"));
    // Đo ở khổ dọc của chính điện thoại đó, không quét cả dải.
    expect(re).toMatch(/^renders: "?light × 390 px/m);
    expect(re).not.toContain("swept");
  }, 120_000);
});

describe("what was not measured is said wherever the gate gives up", () => {
  const QUIET = ["--touch", "0", "--no-hover", "--no-density"];

  it("a blank page: nothing else on it is ok, and the other page of the run still is", async () => {
    const d = own("trang-trong");
    writeFileSync(join(d, "trong.html"), '<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Trống</title></head><body><div id="app"></div></body></html>');
    writeFileSync(join(d, "tot.html"), page("<p>Trang đo được đủ.</p>"));
    const one = (await run(["check", ".design-kit/test/trang-trong/trong.html", ...BASE, "--no-cache", "--viewports", "390"])).out;
    expect(cell(one, "render")).toBe("1 hard");
    for (const id of ["axe", "text-min", "motion", "viewport", "touch", "hover-only", "image-density", "css"]) expect(cell(one, id), id).toBe("not measured");
    const two = (await run(["check", ".design-kit/test/trang-trong/trong.html", ".design-kit/test/trang-trong/tot.html", ...BASE, "--no-cache", "--viewports", "390", ...QUIET])).out;
    expect(cell(two, "axe")).toBe("ok");
    expect(two).toContain(".design-kit/test/trang-trong/trong.html: nothing else was measured: the page shows nothing");
  }, 120_000);

  it("a page where the sweep had to be skipped: its old swept overflow is neither fixed nor called fixed", async () => {
    const d = own("bo-quet");
    // Tràn chỉ ở 600–700 px. Bản "sửa" thêm script đọc bề rộng một lần lúc nạp: đổi khổ tại chỗ không tin được nên lượt quét bị bỏ, lỗi còn nguyên.
    const css = "@media (min-width:600px) and (max-width:700px){#bang{width:900px}}";
    const body = '<div id="bang">Bảng giá theo tháng</div>';
    writeFileSync(join(d, "a.html"), page(body, css));
    const args = ["check", "a.html", ...BASE, "--no-cache", "--viewports", "390,1280", "--sweep", ...QUIET];
    const first = (await run(args, d)).out;
    const id = /hard,overflow,600px,[^\n]*?,([0-9a-z]{6}),light\/600x960/.exec(first)?.[1];
    expect(id, first).toBeDefined();
    writeFileSync(join(d, "a.html"), page(`${body}<p id="n">Khổ hẹp</p><script>if(innerWidth>800)document.getElementById("n").style.padding="40px"</script>`, css));
    // Đo lại theo mã chỉ ở một khổ thì không phải so hai lần nạp, nên vẫn quét được và thấy lỗi còn đó.
    expect((await run([...args, "--recheck", id!], d)).out).toMatch(new RegExp(`^ {2}${id},still there,`, "m"));
    const again = (await run(args, d)).out;
    expect(again).toContain("--sweep skipped for this page");
    for (const id of ["overflow", "text-covered", "sticky", "measure"]) expect(cell(again, id), id).toBe("some sizes not measured on 1 of 1 page, ok where measured");
    expect(again).not.toMatch(/^fixed_since_last/m);
  }, 180_000);

  it("each missing file is named, and a page that cannot be resized in place says so instead of passing its swept widths", async () => {
    const { of } = await checkMany(["thieu-mot-tep", "thieu-hai-tep", "quet-kho-dung", "quet-kho-sai"], "--viewports", "390,1280", "--sweep", ...QUIET);
    expect(of("thieu-mot-tep", "errors")).toEqual([expect.stringContaining("khong-co-2.js")]);
    expect(of("thieu-hai-tep", "errors")).toHaveLength(2);
    // Ba cột tối thiểu 280 px tràn ở 768: chỉ khổ quét thấy. Trang kia đọc bề rộng một lần lúc nạp nên không quét được.
    expect(of("quet-kho-dung", "overflow").join("\n")).toMatch(/overflow,768px,/);
    const once = await check("quet-kho-sai", "--viewports", "390,1280", "--sweep", ...QUIET);
    expect(once).toContain("--sweep skipped for this page");
    expect(cell(once, "overflow")).toBe("some sizes not measured on 1 of 1 page, ok where measured");
  }, 180_000);

  it("a script that breaks, or a page that stays blank, only on a touch phone is reported", async () => {
    const d = own("cham-hong");
    writeFileSync(join(d, "loi.html"), page('<p>Đoạn chữ.</p><script>if(matchMedia("(any-pointer: coarse)").matches)khongCo.chay()</script>'));
    writeFileSync(join(d, "trang.html"), page('<div id="g"></div><script>if(!matchMedia("(any-pointer: coarse)").matches)document.getElementById("g").innerHTML="<p>Chào anh chị.</p>";else document.querySelector("main").remove()</script>'));
    const { out } = await run(["check", ".design-kit/test/cham-hong/loi.html", ".design-kit/test/cham-hong/trang.html", ...BASE, "--no-cache", "--viewports", "390", "--no-hover", "--no-density"]);
    expect(rows(out, "errors").join("\n")).toMatch(/loi\.html,errors,page,"?on a touch phone: uncaught ReferenceError/);
    expect(rows(out, "render").join("\n")).toMatch(/trang\.html,render,page,"?nothing visible on a touch phone \(390x844/);
    // Trang trắng trên điện thoại thì đích chạm ở đó chưa ai đo; các phép đo của lượt chính vẫn có kết quả.
    expect(cell(out, "touch")).toBe("not measured on 1 of 2 pages, ok where measured");
    expect(cell(out, "axe")).toBe("ok");
  }, 120_000);

  it("a state that has none of its sizes in this run is not a pass", async () => {
    const d = own("khong-ve");
    writeFileSync(join(d, "a.html"), page('<button id="mo" type="button">Mở</button>'));
    const { out } = await run(["check", "a.html", ...BASE, "--no-cache", "--viewports", "1280", ...QUIET, "--steps", '[{"name":"menu","viewports":[390],"do":[{"click":"#mo"}]}]'], d);
    expect(out).toMatch(/^status: "pass: 1 pages, 0 hard failures; 1 state not rendered at these sizes"$/m);
    expect(out).toMatch(/^ {2}"?a\.html #menu"?,not measured,0,0$/m);
    expect(out).toContain("a.html #menu: none of its viewports (390) is rendered in this run");
  }, 120_000);

  it("the phone pass uses an upright phone when the run also has one held sideways", async () => {
    const out = await check("tai-tho-sai", "--viewports", "390x844,480x320", ...QUIET);
    const at = rows(out, "safe-inset").map((l) => /mobile\/(\S+)$/.exec(l)?.[1]);
    expect(at.length).toBeGreaterThan(0);
    expect(at.every((x) => x === "390x844" || x === "844x390"), at.join(" ")).toBe(true);
  }, 120_000);
});
