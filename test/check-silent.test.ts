// Trang mắc trong một script chạy mãi, engine kẹt: lượt đo vẫn xong, và chỉ trang đó trượt (27/12/2026: CI bị cắt sau 40 phút mà không in gì).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "tsup";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { runImpeccable } from "../src/impeccable.js";
import { own, root, run } from "./gate.js";

// Hạn thật là một phút cho trang, một rồi hai phút cho engine. Trang lành bên cạnh một trang chạy hết công suất cũng phải kịp trả lời, cả khi chỉ có một nhân.
const SILENT = 12_000;
const mock = vi.hoisted(() => ({ engine: [4_000, 20_000], browsers: 0 }));
vi.mock("../src/silent.js", async (original) => {
  const real = await original<typeof import("../src/silent.js")>();
  return { ...real, untilSilent: (work: Parameters<typeof real.untilSilent>[0]) => real.untilSilent(work, SILENT) };
});
vi.mock("../src/impeccable.js", async (original) => {
  const real = await original<typeof import("../src/impeccable.js")>();
  return { ...real, runImpeccable: (...a: Parameters<typeof real.runImpeccable>) => real.runImpeccable(a[0], a[1], a[2], a[3], a[4], a[5] ?? mock.engine) };
});
vi.mock("../src/browser.js", async (original) => {
  const real = await original<typeof import("../src/browser.js")>();
  return {
    ...real,
    launchBrowser: (...a: Parameters<typeof real.launchBrowser>) => {
      mock.browsers++;
      return real.launchBrowser(...a);
    },
  };
});
/** Tệp chạy của trình duyệt mà cổng dùng: engine giả mở nó, như engine thật mở Chrome. */
let exe = "";
beforeAll(async () => {
  const { browser } = await launchBrowser(process.env, "chromium");
  const { commandLine } = await (await browser.newBrowserCDPSession()).send("SystemInfo.getInfo");
  await browser.close();
  exe = /^(?:"([^"]+)"|(\S+))/.exec(commandLine)!.slice(1).find(Boolean)!;
}, 60_000);
beforeEach(() => void Object.assign(mock, { engine: [4_000, 20_000], browsers: 0 }));

const FOREVER = "for (;;) {}";
const STUCK = `setTimeout(() => { ${FOREVER} }, 300)`;
const SAID = `the page gave no answer for ${SILENT / 1000} s, so it was not checked: look for a script that never ends`;
const page = (script = ""): string => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nhà mình</title><style>body{margin:0;padding:24px;font:16px/1.6 system-ui;color:#111;background:#fff}button{font:inherit;min-height:44px;padding:8px 16px}</style></head><body><main><h1>Nhà mình</h1><p>Phòng khách đang bật hai đèn, máy lạnh để 26 độ.</p><button id="b" type="button">Tính tiền điện</button></main><script>${script}</script></body></html>`;
const FLAGS = ["--no-shots", "--no-standalone", "--no-copy", "--no-cache", "--no-hover", "--no-density", "--touch", "0", "--schemes", "light", "--full"];
const ONE = [...FLAGS, "--viewports", "390"];

/** `script(address, n)`: script của trang ở lần mở thứ `n`; không trả lời gì (`null`) thì máy chủ cắt ngang. */
async function gate(names: string[], script: (address: string, n: number) => string | null, flags: string[]): Promise<{ out: string; code: number | undefined }> {
  const opened = new Map<string, number>();
  const server = createServer((req, res) => {
    const address = req.url!.slice(1);
    const n = (opened.get(address) ?? 0) + 1;
    opened.set(address, n);
    const s = script(address, n);
    if (s === null) res.destroy();
    else res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page(s));
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return await run(["check", ...names.map((p) => `${at}/${p}`), ...flags]);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

/** Còn chạy không. Container của CI không ai dọn tiến trình đã chết: xác của nó (trạng thái Z) không tính. */
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    return !/^\d+ \(.*\) Z/.test(readFileSync(`/proc/${pid}/stat`, "utf8"));
  } catch {
    return true;
  }
};
/** Tên hồ sơ trình duyệt của một engine, như engine thật đặt: mã tiến trình của nó, rồi lúc tạo tính bằng nano giây. */
const profile = (pid: number | string, ms: number): string => `impeccable_dev_chrome_profile-${pid}-${ms}000000-0`;
/** Hồ sơ mà các engine này đã để lại. */
const profiles = (pids: number[]): string[] =>
  readdirSync(tmpdir()).filter((d) => pids.some((p) => d.startsWith(`impeccable_dev_chrome_profile-${p}-`)) && Number(d.split("-")[2]) / 1e6 <= Date.now());
const gone = (pids: number[]): Promise<void> => vi.waitFor(() => expect([...pids.filter(alive), ...profiles(pids)]).toEqual([]), { timeout: 60_000, interval: 200 });

/** Engine giả làm gì. Mọi lần gọi: `exits` thoát mà bỏ quên trình duyệt, `hangs` kẹt. Chỉ kẹt ở: `once` lần gọi đầu, `ket` trang /ket, `ket-once` lần đầu của trang /ket. */
type Mode = "exits" | "hangs" | "once" | "ket" | "ket-once";
const STICKS: Record<Mode, string> = { exits: "false", hangs: "true", once: "first()", ket: "ket", "ket-once": "ket && first()" };

/**
 * Engine giả là chính node, nạp tệp này qua NODE_OPTIONS. Lúc nó kẹt hay bỏ quên thì có một trình duyệt thật giữ ống ra của nó, như engine thật. Mỗi lần gọi ghi
 * một dòng: mã tiến trình của nó, và của trình duyệt đó. `detached`: trên Windows con của node tắt theo node, còn trình duyệt của engine thật thì không.
 */
async function withFake<T>(mode: Mode, fn: (pids: () => number[][], log: string) => Promise<T>): Promise<T> {
  const d = own(`engine-ket-${mode}`);
  const log = join(d, "pid.txt");
  const f = join(d, "gia.cjs");
  writeFileSync(log, "");
  writeFileSync(f, `if (/detect$/.test(process.argv[1] ?? "")) {
  const fs = require("node:fs");
  const log = ${JSON.stringify(log)};
  const ket = process.argv.at(-1).endsWith("/ket");
  const first = () => {
    try {
      fs.mkdirSync(log + ".lan-dau"); // hai khổ chạy cùng lúc: chỉ một cái tạo được
      return true;
    } catch {
      return false;
    }
  };
  const sticks = ${STICKS[mode]};
  const pids = [process.pid];
  if (sticks || ${mode === "exits"}) {
    const dir = require("node:path").join(require("node:os").tmpdir(), "impeccable_dev_chrome_profile-" + process.pid + "-" + Date.now() + "000000-0");
    fs.mkdirSync(dir);
    const flags = ["--headless", "--no-sandbox", "--no-first-run", "--remote-debugging-port=0", "--user-data-dir=" + dir, "about:blank"];
    pids.push(require("node:child_process").spawn(${JSON.stringify(exe)}, flags, { detached: process.platform === "win32", stdio: ["ignore", "inherit", "inherit"] }).pid);
  }
  fs.appendFileSync(log, pids.join(" ") + "\\n");
  if (sticks) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
  fs.writeSync(1, "[]");
  process.exit(0);
}`);
  const pids = (): number[][] => readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => l.split(" ").map(Number));
  const env = { NODE_OPTIONS: `--require "${f.replace(/\\/g, "/")}"`, IMPECCABLE_BIN: process.execPath };
  const prev = Object.keys(env).map((k) => [k, process.env[k]] as const);
  Object.assign(process.env, env);
  try {
    return await fn(pids, log);
  } finally {
    for (const [k, v] of prev) if (v === undefined) delete process.env[k];
    else process.env[k] = v;
    for (const pid of pids().flat()) if (alive(pid)) process.kill(pid, "SIGKILL");
  }
}

describe("a page stuck in a script that never ends", () => {
  it("fails that page and measures the others, with the browser they share left open", async () => {
    mock.engine = [100_000];
    await withFake("ket", async (pids) => {
      const { out } = await gate(["a", "ket", "b"], (p) => (p === "ket" ? STUCK : ""), ONE);
      expect(out).toMatch(/^status: "?fail: 1 of 3 pages/m);
      expect(out).toMatch(new RegExp(`hard,[^\\n]*/ket"?,render,page,"${SAID}"`));
      expect(out).toMatch(/the page gave no answer while 3 pages were measured at once, so it was measured again alone/);
      expect(mock.browsers).toBe(2); // một cho cả lượt, một cho lần đo lại
      expect(pids()).toHaveLength(4); // hai trang lành một lần, /ket hai lần
      await gone(pids().flat());
    });
  }, 180_000);

  it("measures it again alone when it was stuck only once, and the engine too", async () => {
    mock.engine = [100_000];
    await withFake("ket-once", async () => {
      const { out } = await gate(["a", "ket", "b"], (p, n) => (p === "ket" && n === 1 ? STUCK : ""), ONE);
      expect(out).toMatch(/^status: "?pass: 3 pages/m);
      expect(out).toMatch(/the page gave no answer while 3 pages were measured at once, so it was measured again alone/);
      expect(out).toMatch(/^ {2}impeccable,hard,ok$/m);
      expect(out).not.toMatch(/impeccable: not measured/); // lượt bỏ dở cũng làm engine của nó lỗi
    });
  }, 180_000);

  it("fails only the state whose click never returns", async () => {
    const { out, code } = await gate(["ket"], () => `document.getElementById("b").onclick = () => { ${FOREVER} }`, [...ONE, "--no-impeccable", "--steps", '[{"name":"tinh","do":[{"click":"#b"}]}]', "--strict"]);
    expect(out).toMatch(/^status: "?fail: 1 of 2 pages/m);
    expect(out).toMatch(new RegExp(`hard,[^\\n]*#tinh[^\\n]*,render,page,"${SAID}"`));
    expect(code).toBe(1);
  }, 180_000);

  it("gives every file its second try, but not another address of one that stays silent", async () => {
    const script = (p: string, n: number): string => (p.startsWith("ket") ? STUCK : n === 1 ? STUCK.replace("300", "700") : ""); // im sau cùng, nên cũng tới lượt đo lại sau cùng
    const { out } = await gate(["ket?a", "ket?b", "mot-lan"], script, [...ONE, "--no-impeccable"]);
    expect(out).toMatch(/^status: "?fail: 2 of 3 pages/m);
    expect(out).toMatch(/so it was measured again alone \[on 2 pages: [^\]]*\/ket\?[^\]]*\/mot-lan\]/);
    expect(out).toMatch(/\/ket\?[ab]: the page gave no answer while 3 pages were measured at once; another address of the same file gave none on its own either, so this one was not tried again: check it with --jobs 1/);
  }, 180_000);

  it("notices it in the browser that plays a TV too", async () => {
    const tv = `if (matchMedia("(hover: none) and (min-width: 1000px)").matches) ${STUCK}`;
    const { out } = await gate(["phim"], () => tv, [...FLAGS, "--no-impeccable", "--profile", "tv"]);
    expect(out).toMatch(new RegExp(`hard,[^\\n]*render,page,"${SAID}"`));
  }, 60_000); // trang ở trình duyệt đó không được canh thì phải đợi thêm một phút mới bỏ được nó
});

describe("an Impeccable engine that gets stuck", () => {
  const ask = (limits: number[], stop?: AbortSignal): ReturnType<typeof runImpeccable> => runImpeccable(process.execPath, "http://127.0.0.1/", "1280x800", undefined, stop, limits);

  it("takes the answer of an engine that ended although its browser still holds the pipe, and closes that browser", async () => {
    await withFake("exits", async (pids) => {
      const t0 = Date.now();
      expect(await ask([30_000])).toEqual({ findings: [] });
      expect(Date.now() - t0).toBeLessThan(15_000);
      await gone(pids().flat());
    });
  }, 120_000);

  it("stops an engine that never ends, together with the browser it opened, and asks once more", async () => {
    await withFake("hangs", async (pids) => {
      expect(await ask([3_000, 4_000])).toEqual({ error: "no answer in 4 s", late: true });
      expect(pids()).toHaveLength(2);
      await gone(pids().flat());
    });
  }, 120_000);

  it("stops at once when its page is given up", async () => {
    await withFake("hangs", async (pids) => {
      const ctl = new AbortController();
      const r = ask([50_000, 50_000], ctl.signal);
      await vi.waitFor(() => expect(pids()).toHaveLength(1), { timeout: 20_000, interval: 50 });
      // Mã tiến trình được dùng lại: hồ sơ tạo sau lúc tắt là của engine khác, có khi của một cổng khác đang chạy.
      const other = join(tmpdir(), profile(pids()[0]![0]!, Date.now() + 3_600_000));
      mkdirSync(other);
      writeFileSync(join(other, "DevToolsActivePort"), "1\n/devtools/browser/khong-co-ai");
      try {
        ctl.abort();
        expect(await r).toEqual({ error: "stopped" });
        expect(await ask([50_000], ctl.signal)).toEqual({ error: "stopped" });
        expect(pids()).toHaveLength(1);
        await gone(pids().flat());
        await new Promise((ok) => setTimeout(ok, 3_000));
        expect(existsSync(other)).toBe(true);
      } finally {
        rmSync(other, { recursive: true, force: true });
      }
    });
  }, 120_000);

  it("leaves neither engine nor browser behind when the gate itself is stopped", async () => {
    const d = own("engine-ket-thoat");
    await build({ config: false, entry: { impeccable: join(root, "src", "impeccable.ts") }, outDir: d, format: "esm", platform: "node", silent: true });
    await withFake("hangs", async (pids, log) => {
      // Playwright bắt Ctrl+C rồi gọi process.exit(130).
      writeFileSync(join(d, "cong.js"), `import { readFileSync } from "node:fs";
import { runImpeccable } from "./impeccable.js";
void runImpeccable(process.execPath, "http://127.0.0.1/", "1280x800");
setInterval(() => readFileSync(${JSON.stringify(log)}, "utf8") && process.exit(130), 50);`);
      const code = await new Promise((ok) => spawn(process.execPath, [join(d, "cong.js")], { stdio: "ignore" }).on("exit", ok));
      expect(code).toBe(130);
      expect(pids()).toEqual([[expect.any(Number), expect.any(Number)]]);
      await gone(pids().flat());
    });
  }, 120_000);

  it("is waited for longer than a page may be silent, whether the page loaded or not", async () => {
    mock.engine = [SILENT + 5_000];
    await withFake("hangs", async () => {
      const { out } = await gate(["a", "hong"], (p) => (p === "hong" ? null : ""), ONE);
      expect(out).toMatch(/^status: "?fail: 1 of 2 pages/m);
      expect(out).toMatch(/hard,[^\n]*\/hong"?,render,page,"page did not load/);
      expect(out).not.toContain("gave no answer");
      expect(out).toMatch(/impeccable: not measured on 1 of 1 page [^\n]*no answer in 17 s/);
    });
  }, 180_000);

  /** Một trang lành ở hai khổ mà engine quét. */
  const local = async (): Promise<string> => {
    const d = own("engine-ket-trang");
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "trang.html"), page());
    try {
      return (await run(["check", ".design-kit/test/engine-ket-trang/trang.html", ...FLAGS, "--viewports", "390,1280"], root)).out;
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  };
  const row = (out: string): string | undefined => /^ {2}impeccable,hard,(.*)$/m.exec(out)?.[1];

  it("the gate asks a second time, and the page counts as measured", async () => {
    await withFake("once", async (pids) => {
      const out = await local();
      expect(row(out)).toBe("ok");
      expect(out).not.toContain("no answer in");
      expect(pids()).toHaveLength(3);
    });
  }, 90_000);

  it("says so when it never answers", async () => {
    mock.engine = [2_000, 3_000];
    await withFake("hangs", async (pids) => {
      const out = await local();
      expect(row(out)).toMatch(/not measured/);
      expect(out).toMatch(/no answer in 3 s/);
      expect(pids()).toHaveLength(4); // hai khổ, mỗi khổ hai lần
    });
  }, 90_000);
});
