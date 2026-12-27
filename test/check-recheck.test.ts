// --recheck, tên trang lạ, và trang hỏng giữa lượt.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main } from "../src/cli.js";
import { shotSlug } from "../src/commands/check.js";
import { FAST, root, run } from "./gate.js";

describe("recheck and shots: odd page names (25/11/2026)", () => {
  const html = (body: string): string => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trang</title><style>body{margin:24px;font:16px/1.6 system-ui;color:#111;background:#fff}button{min-height:48px;font-size:16px}</style></head><body><main><h1>Trang thử</h1><p>Đoạn chữ đủ dài để đo.</p>${body}</main></body></html>`;
  const dir = (name: string): string => {
    const d = join(root, ".design-kit", "test", name);
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d, { recursive: true });
    return d;
  };
  const O = [...FAST, "--no-standalone", "--no-cache", "--full"];
  const idOf = (out: string, check: string): string => new RegExp(`,${check},.*,([0-9a-z]{6}),light/390`).exec(out)![1]!;
  it("--recheck works on a page whose file name has ' #'", async () => {
    writeFileSync(join(dir("ten-thang"), "bao cao #2.html"), html('<p style="font-size:13px">Chữ nhỏ mà dài hơn ba mươi ký tự để phép đo tính là chữ thân.</p>'));
    const args = ["check", ".design-kit/test/ten-thang/bao cao #2.html", ...O];
    const id = idOf((await run(args)).out, "body-size");
    const { out } = await run([...args, "--recheck", id]);
    expect(out).toContain(`${id},still there,`);
  }, 120_000);
  it("--recheck of a state that is no longer measured says so, not an empty LOAD_FAILED", async () => {
    const d = dir("ten-mat");
    writeFileSync(join(d, "a.html"), html('<button id="gui" onclick="loi.hidden=false">Gửi</button><p id="loi" hidden style="font-size:13px">Vui lòng nhập địa chỉ thư điện tử hợp lệ trước khi gửi biểu mẫu này.</p>'));
    writeFileSync(join(d, "a.steps.json"), '[{"name":"loi","do":[{"click":"#gui"}]}]');
    const args = ["check", ".design-kit/test/ten-mat/a.html", ...O];
    const id = idOf((await run(args)).out, "body-size");
    const { out, code } = await run([...args, "--recheck", id, "--no-steps"]);
    expect(out).not.toContain("LOAD_FAILED");
    expect(out).toContain("a.html #loi");
    expect(out).toContain("--recheck: not measured by this command");
    expect(code).toBe(2);
  }, 120_000);
  it("shot folders of names that differ only by accents, or only by Unicode form, stay apart; ASCII names are as before", () => {
    const s = (stem: string, q = "", state?: string): string => shotSlug(stem, q, state);
    expect(s("blocks\\html\\hero", "dk=dem", "mo")).toBe("blocks~html~hero-dk_dem--mo");
    // Bỏ phần đầu "..~", "_" thì nối băm: ../x/trang và x/trang từng cùng một thư mục ảnh (25/11/2026).
    expect(s("../x/a b(1)")).toMatch(/^x~a_b_1_~[0-9a-f]{8}$/);
    expect(new Set(["../x/a", "../../x/a", "x/a", "_x/a", ".x/a", "..\\..\\y\\..\\x\\a"].map((x) => s(x))).size).toBe(6);
    const four = ["bán", "bàn", "bán".normalize("NFD"), "bàn".normalize("NFD")].map((x) => s(x));
    expect(new Set(four).size).toBe(4);
    for (const x of [...four, s("trang: \"a\" <b>|c?*"), s("bài 你好 😀")]) expect(x).not.toMatch(/[<>:"/\\|?*\s]/);
    // Tên thư mục dài: Linux giới hạn 255 byte, một chữ Việt tới 3 byte.
    const dai = s("ế".repeat(120) + "1");
    expect(Buffer.byteLength(dai)).toBeLessThanOrEqual(240);
    expect(dai).not.toBe(s("ế".repeat(120) + "2"));
  });
  it("a page outside the working folder keeps its own screenshots", async () => {
    const d = dir("ten-ngoai");
    const shots = dir("ten-ngoai-anh");
    for (const f of [join(d, "x"), join(d, "trong", "x")]) {
      mkdirSync(f, { recursive: true });
      writeFileSync(join(f, "a.html"), html(""));
    }
    let out = "";
    await main({ argv: ["check", "../x/a.html", "x/a.html", "--no-impeccable", "--no-standalone", "--no-cache", "--viewports", "390", "--schemes", "light", "--shots", shots], stdout: { write: (c: string) => (out += c) }, runtime: { env: process.env, home: "", cwd: join(d, "trong") } });
    expect(out).toMatch(/pages\[2\]/);
    expect(readdirSync(shots)).toHaveLength(2);
  }, 120_000);
  it("--recheck with other --viewports says they are ignored, and which sizes it measured", async () => {
    writeFileSync(join(dir("ten-kho"), "a.html"), html('<p style="font-size:13px">Chữ nhỏ mà dài hơn ba mươi ký tự để phép đo tính là chữ thân.</p>'));
    const args = ["check", ".design-kit/test/ten-kho/a.html", ...O];
    const id = idOf((await run(args)).out, "body-size");
    const other = await run([...args.map((a) => (a === "390" ? "1280,700x500" : a)), "--recheck", id]);
    expect(other.out).toContain(`${id},still there,`);
    expect(other.out).toContain("--viewports (1280x800, 700x500) ignored: --recheck measures the sizes of these findings in the last run (390x844)");
    expect((await run(["check", ".design-kit/test/ten-kho/a.html", ...O.filter((a) => a !== "--viewports" && a !== "390"), "--profile", "devices", "--recheck", id])).out).toContain("--profile (320x568");
    // Cùng bộ khổ với lượt trước, hay không nêu khổ: không có gì để nói.
    expect((await run([...args, "--recheck", id])).out).not.toContain("ignored:");
    expect((await run(["check", ".design-kit/test/ten-kho/a.html", ...O.filter((a) => a !== "--viewports" && a !== "390"), "--recheck", id])).out).not.toContain("ignored:");
  }, 180_000);
  it("--recheck measures the color schemes of the finding even when --schemes names others, and says so", async () => {
    // Một lỗi chỉ ở bản sáng, một lỗi chỉ ở bản tối: đo lại cả hai mà chỉ chạy bản sáng thì lỗi bản tối "vắng" chứ chưa được sửa.
    const p = (c: string): string => `<p class="${c}">Chữ nhỏ mà dài hơn ba mươi ký tự để phép đo tính là chữ thân ${c}.</p>`;
    writeFileSync(join(dir("ten-mau"), "a.html"), html(`<style>.sang{font-size:13px}@media (prefers-color-scheme: dark){.sang{font-size:16px}.toi{font-size:13px}}</style>${p("sang")}${p("toi")}`));
    const args = ["check", ".design-kit/test/ten-mau/a.html", ...O.map((a) => (a === "light" ? "light,dark" : a))];
    const out = (await run(args)).out;
    const id = (scheme: string): string => new RegExp(`,body-size,.*,([0-9a-z]{6}),${scheme}/390`).exec(out)![1]!;
    const again = await run([...args.map((a) => (a === "light,dark" ? "light" : a)), "--recheck", `${id("light")},${id("dark")}`]);
    expect(again.out).toContain(`${id("light")},still there,`);
    expect(again.out).toContain(`${id("dark")},still there,`);
    expect(again.out).toContain("--schemes (light) ignored: --recheck measures the color schemes of these findings in the last run (light, dark)");
    expect((await run([...args, "--recheck", id("dark")])).out).not.toContain("ignored:");
  }, 180_000);
  it("two pages that differ only by accents keep their own screenshots", async () => {
    const d = dir("ten-dau");
    const shots = dir("ten-dau-anh");
    for (const n of ["bán", "bàn"]) writeFileSync(join(d, `${n}.html`), html(""));
    await run(["check", ".design-kit/test/ten-dau", "--no-impeccable", "--no-standalone", "--no-cache", "--viewports", "390", "--schemes", "light", "--shots", shots]);
    expect(readdirSync(shots)).toHaveLength(2);
    for (const s of readdirSync(shots)) expect(existsSync(join(shots, s, "light-390.png"))).toBe(true);
  }, 120_000);
});

describe("Impeccable scans a width at the same size in a full run and in --recheck (14/12/2026)", () => {
  // --recheck một phát hiện Impeccable ở 390 thu lượt còn mỗi khổ 390. Chiều cao engine từng tính theo khổ rộng nhất của lượt
  // (800), nên lượt đủ 390,1280 quét 390x844 còn --recheck quét 390x800: khung khác thì phần dưới nếp gấp khác, phát hiện có
  // thể khác. Engine giả (chính node, nạp tệp này qua NODE_OPTIONS) ghi khổ nó nhận và chỉ báo straggler khi nhận 390x844.
  it("--recheck of a finding at 390 scans 390x844, as the full run did, and finds it still there", async () => {
    const d = join(root, ".design-kit", "test", "imp-kho");
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d, { recursive: true });
    const log = join(d, "lan-goi.txt");
    writeFileSync(join(d, "gia.cjs"), `if (/detect$/.test(process.argv[1] ?? "")) {
  const vp = process.argv[process.argv.length - 2];
  require("node:fs").appendFileSync(${JSON.stringify(log)}, vp + "\\n");
  console.log(vp === "390x844" ? JSON.stringify([{ antipattern: "straggler", category: "quality", severity: "advisory", snippet: "chữ lẻ" }]) : "[]");
  process.exit(vp === "390x844" ? 2 : 0);
}`);
    writeFileSync(join(d, "a.html"), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trang thử</title></head><body><main><h1>Trang thử</h1><p>Một đoạn văn ngắn để engine giả có chỗ quét.</p></main></body></html>`);
    const gate = async (extra: string[]): Promise<string> => {
      let out = "";
      const prev = process.exitCode;
      try {
        // Mọi lượt --no-cache: khoá bộ đệm không gồm engine giả, kết quả của lần chạy test trước sẽ che lỗi.
        await main({ argv: ["check", ".design-kit/test/imp-kho/a.html", "--no-standalone", "--no-copy", "--no-shots", "--no-steps", "--no-cache", "--viewports", "390,1280", "--schemes", "light", "--full", ...extra], stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env, IMPECCABLE_BIN: process.execPath }, home: "", cwd: root } });
      } finally {
        process.exitCode = prev;
      }
      return out;
    };
    const sizes = (): string[] => readFileSync(log, "utf8").trim().split("\n");
    const old = process.env["NODE_OPTIONS"];
    process.env["NODE_OPTIONS"] = `--require "${join(d, "gia.cjs").replace(/\\/g, "/")}"`;
    try {
      const first = await gate([]);
      expect(sizes().sort()).toEqual(["1280x800", "390x844"]);
      const id = /^ {2}soft,impeccable,straggler,[^,]*,([0-9a-z]{6}),light\/390$/m.exec(first)?.[1];
      expect(id, first).toBeDefined();
      rmSync(log);
      const again = await gate(["--recheck", id!]);
      // Trước 14/12/2026: engine nhận 390x800, không thấy straggler, và --recheck báo "fixed".
      expect(sizes()).toEqual(["390x844"]);
      expect(again).toMatch(new RegExp(`^ {2}${id},still there,`, "m"));
    } finally {
      if (old === undefined) delete process.env["NODE_OPTIONS"];
      else process.env["NODE_OPTIONS"] = old;
    }
  }, 180_000);
});

describe("a page that fails halfway (25/11/2026)", () => {
  it("a reload that fails leaves motion not measured, not the whole run broken", async () => {
    let n = 0;
    const server = createServer((req, res) => {
      if (req.url !== "/" || ++n > 1) return void res.socket?.destroy();
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end('<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Một lần</title></head><body style="font:16px/1.6 system-ui"><main><h1>Trang một lần</h1><p>Máy chủ tắt sau lần nạp đầu.</p></main></body></html>');
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    try {
      const { out } = await run(["check", `http://127.0.0.1:${(server.address() as { port: number }).port}/`, ...FAST, "--touch", "0", "--full"]);
      expect(out).toMatch(/^status: /m);
      expect(out).toMatch(/motion, reveal: not measured, the page did not reload/);
      // Phép đo trước đó của trang vẫn còn.
      expect(out).toContain("text-min,hard,ok");
    } finally {
      server.close();
    }
  }, 120_000);
  it("the Impeccable process is finished before the command returns, also on an unexpected error", async () => {
    const d = join(root, ".design-kit", "test", "imp-cham");
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d, { recursive: true });
    // Trang ghi đè hàm mà phép đo dùng: lỗi bất ngờ, không phải PageLoadError.
    writeFileSync(join(d, "hong.html"), '<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Trang thử</title></head><body><p>Đoạn chữ đủ dài để đo.</p><script>window.getComputedStyle = () => { throw new Error("trang ghi đè") }</script></body></html>');
    const done = join(d, "xong.txt");
    // Engine giả: chính node, nạp sẵn tệp này qua NODE_OPTIONS; chỉ nhận lượt gọi "detect".
    writeFileSync(join(d, "gia.cjs"), `if (/detect$/.test(process.argv[1] ?? "")) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 9000); require("node:fs").writeFileSync(${JSON.stringify(done)}, "x"); console.log("[]"); process.exit(0); }`);
    const old = process.env["NODE_OPTIONS"];
    process.env["NODE_OPTIONS"] = `--require "${join(d, "gia.cjs").replace(/\\/g, "/")}"`;
    let out = "";
    const prev = process.exitCode;
    try {
      await main({ argv: ["check", ".design-kit/test/imp-cham/hong.html", "--no-standalone", "--no-cache", "--no-copy", "--no-shots", "--viewports", "390", "--schemes", "light"], stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env, IMPECCABLE_BIN: process.execPath }, home: "", cwd: root } });
    } finally {
      if (old === undefined) delete process.env["NODE_OPTIONS"];
      else process.env["NODE_OPTIONS"] = old;
      process.exitCode = prev;
    }
    expect(out).toMatch(/^error: /m);
    expect(out).toContain("trang ghi đè");
    expect(existsSync(done)).toBe(true);
  }, 120_000);
});
