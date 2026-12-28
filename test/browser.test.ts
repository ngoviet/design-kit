import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { build } from "tsup";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { browserPool, FALLBACK_LAUNCH, launchBrowser, startServer } from "../src/browser.js";

const root = join(__dirname, "..");
const TEXT = "Cổng đo giao diện cho agent: chữ Việt có dấu đầy đủ như ắ, ế, ữ, ỡ, ỹ phải xuống dòng đúng chỗ như trên máy người đọc.";

describe("browserPool", () => {
  // Trình duyệt giả: đủ các hàm mà cổng gọi, nhớ đã đóng chưa. `alive` tắt đi là sập.
  const fake = (name: string) => {
    const b = { name, closed: 0, alive: true, isConnected: () => b.alive, newContext: async () => (b.alive ? name : Promise.reject(new Error("browser has been closed"))), close: async () => void b.closed++ };
    return b;
  };
  const asBrowser = (b: ReturnType<typeof fake>): Browser => b as unknown as Browser;
  const contextOf = async (b: Browser): Promise<unknown> => b.newContext();

  it("gives four workers to each browser and starts one only when a worker of its own needs it", async () => {
    const main = fake("main");
    const started: Array<ReturnType<typeof fake>> = [];
    const pool = browserPool(asBrowser(main), 12, async () => {
      started.push(fake(`spare ${started.length + 1}`));
      return asBrowser(started.at(-1)!);
    });
    expect(await Promise.all([0, 1, 2, 3].map((i) => contextOf(pool.of(i))))).toEqual(["main", "main", "main", "main"]);
    expect(started).toHaveLength(0);
    expect(await Promise.all([4, 5, 6, 7].map((i) => contextOf(pool.of(i))))).toEqual(["spare 1", "spare 1", "spare 1", "spare 1"]);
    expect(started).toHaveLength(1);
    await pool.close();
    // Trình duyệt thứ ba chưa ai cần nên chưa từng mở.
    expect([main.closed, ...started.map((b) => b.closed)]).toEqual([1, 1]);
  });

  it("stays with one browser up to four workers", async () => {
    const pool = browserPool(asBrowser(fake("main")), 4, async () => Promise.reject(new Error("must not start")));
    expect(await Promise.all([0, 3].map((i) => contextOf(pool.of(i))))).toEqual(["main", "main"]);
  });

  it("opens one new browser when one has died, whoever of its workers notices, the first one included (26/12/2026)", async () => {
    const main = fake("main");
    const started: Array<ReturnType<typeof fake>> = [];
    const pool = browserPool(asBrowser(main), 8, async () => {
      started.push(fake(`new ${started.length + 1}`));
      return asBrowser(started.at(-1)!);
    });
    expect(await contextOf(pool.of(4))).toBe("new 1");
    const held = pool.of(4);
    await contextOf(held);
    expect(held.isConnected()).toBe(true);
    started[0]!.alive = false;
    // Tay cầm của trang đang đo lúc đó báo mất; tay cầm xin sau dùng trình duyệt mới.
    expect(held.isConnected()).toBe(false);
    expect(await Promise.all([4, 5, 6, 7].map((i) => contextOf(pool.of(i))))).toEqual(["new 2", "new 2", "new 2", "new 2"]);
    main.alive = false;
    expect(await Promise.all([0, 1].map((i) => contextOf(pool.of(i))))).toEqual(["new 3", "new 3"]);
    await pool.close();
    expect(started.map((b) => b.closed)).toEqual([0, 1, 1]);
  });

  it("closes only the browsers its own page has used: the pages of the others go on (27/12/2026)", async () => {
    const [main, spare] = [fake("main"), fake("spare")];
    const pool = browserPool(asBrowser(main), 8, async () => asBrowser(spare));
    await contextOf(pool.of(0));
    const held = pool.of(4);
    await contextOf(held);
    await held.close();
    expect([main.closed, spare.closed]).toEqual([0, 1]);
  });

  it("falls back to the first browser when another one does not start", async () => {
    const main = fake("main");
    const pool = browserPool(asBrowser(main), 8, async () => Promise.reject(new Error("out of memory")));
    expect(await contextOf(pool.of(5))).toBe("main");
    await pool.close();
    expect(main.closed).toBeGreaterThan(0);
  });
});

it("asks for a browser that is not installed once, for one that did not start every time (28/12/2026)", async () => {
  // Mỗi lần hỏi kênh không có trên máy, Playwright để lại hai thư mục rỗng trong thư mục tạm, mà cổng mở nhiều trình duyệt.
  const { chromium } = await import("playwright-core");
  const asked: string[] = [];
  const launch = vi.spyOn(chromium, "launch").mockImplementation(async (o) => {
    asked.push(o?.channel ?? "playwright");
    if (o?.channel === "msedge") throw new Error("browserType.launch: Chromium distribution 'msedge' is not found at /opt/microsoft/msedge/msedge");
    if (o?.channel === "chrome") throw new Error("browserType.launch: Target page, context or browser has been closed");
    return { on: () => undefined, close: async () => undefined } as unknown as Browser;
  });
  try {
    vi.resetModules(); // bản mới của browser.ts: sổ kênh thiếu không lẫn sang test khác
    const { launchBrowser: open } = await import("../src/browser.js");
    for (let i = 0; i < 2; i++) await open({});
  } finally {
    launch.mockRestore();
  }
  expect(asked).toEqual(["msedge", "chrome", "playwright", "chrome", "playwright"]);
});

// Cổng thấy trình duyệt tắt thì mở cái khác rồi đo lại. Playwright gặp SIGTERM, SIGHUP chỉ đóng trình duyệt chứ không thoát, nên `kill` từng không dừng được cổng.
describe("a run that is told to stop", () => {
  const dir = join(root, ".design-kit", "test", "dung-cong");
  beforeAll(async () => {
    await build({ config: false, entry: { browser: join(root, "src", "browser.ts") }, outDir: dir, format: "esm", platform: "node", silent: true });
    writeFileSync(join(dir, "cong.js"), `import { readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { launchBrowser } from "./browser.js";
const [, , name, scene] = process.argv;
// Windows: tín hiệu gửi từ ngoài vào là giết luôn. Ctrl+C và đóng cửa sổ thì Node phát sự kiện như thế này.
const stop = () => (process.platform === "win32" ? process.emit(name, name) : process.kill(process.pid, name));
const first = launchBrowser(process.env);
if (scene === "opening") {
  // Playwright tạo hồ sơ rồi mới mở trình duyệt: hồ sơ vừa hiện ra là nó đang mở dở.
  const at = setInterval(() => readdirSync(tmpdir()).length && (clearInterval(at), setTimeout(stop, 30)), 5);
} else {
  const { browser } = await first;
  browser.on("disconnected", () => launchBrowser(process.env).then(() => console.log("opened another")));
  if (scene !== "open") browser.close = () => new Promise(() => undefined);
  stop();
  if (scene === "twice") setTimeout(stop, 500);
}
setInterval(() => undefined, 1_000);`);
  });
  // Trình duyệt bị giết thẳng thì Windows còn giữ tệp của nó hơn nửa phút.
  afterAll(() => vi.waitFor(() => rmSync(dir, { recursive: true, force: true }), { timeout: 80_000, interval: 500 }), 90_000);

  const run = async (name: string, scene: string): Promise<{ code: number | string; out: string; ms: number; left: string[] }> => {
    const temp = join(dir, `${name}-${scene}`); // thư mục tạm riêng: biết được hồ sơ trình duyệt nào còn lại
    mkdirSync(temp, { recursive: true });
    const t0 = Date.now();
    const child = spawn(process.execPath, [join(dir, "cong.js"), name, scene], { env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp } });
    let out = "";
    for (const s of [child.stdout, child.stderr]) s.setEncoding("utf8").on("data", (d: string) => (out += d));
    const late = setTimeout(() => child.kill("SIGKILL"), 40_000);
    const code = await new Promise<number | string>((ok) => child.on("exit", (c, sig) => ok(c ?? String(sig))));
    clearTimeout(late);
    // Thư mục rỗng là của kênh không có trên máy (CI không có Edge, Chrome): Playwright tạo hồ sơ rồi mới tìm trình duyệt.
    const left = readdirSync(temp).filter((d) => d.startsWith("playwright_chromiumdev_profile-") && readdirSync(join(temp, d)).length);
    return { code, out, ms: Date.now() - t0, left };
  };

  it.each([["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]] as const)("%s closes its browsers, opens no other and exits with %i", async (name, code) => {
    for (const scene of ["open", "opening"]) expect([scene, await run(name, scene)]).toEqual([scene, { code, out: "", ms: expect.any(Number), left: [] }]);
  }, 100_000);

  it("does not wait long for a browser that does not close, and not at all when asked twice", async () => {
    const once = await run("SIGINT", "stuck");
    const twice = await run("SIGINT", "twice");
    expect([once.code, twice.code]).toEqual([130, 130]);
    expect(once.ms - twice.ms).toBeGreaterThan(3_000);
  }, 100_000);
});

describe("launchBrowser", () => {
  it("opens Playwright's Chromium without font hinting, since the headless shell rounds every glyph advance", () => {
    expect(FALLBACK_LAUNCH.args).toContain("--font-render-hinting=none");
  });

  // PC1: Edge. CI: Chromium của Playwright (đường lùi). Hai nơi phải đặt chữ như nhau thì phép đo theo bề rộng chữ (tràn,
  // chữ bị cắt, độ dài dòng, chữ bị che, stress…) mới cho cùng kết quả.
  describe("in the browser the gate uses here", () => {
    let browser: Browser;
    let via = "";
    let srv: Awaited<ReturnType<typeof startServer>>;
    beforeAll(async () => {
      ({ browser, via } = await launchBrowser(process.env));
      srv = await startServer(root);
    });
    afterAll(async () => {
      await browser?.close();
      srv?.server.close();
    });

    // Máy không có card đồ hoạ (CI) thì vốn đã vậy; trên máy người dùng thì nhờ INSTALLED_LAUNCH.
    it("puts the page together on the CPU: every new tab would pay for a path through the graphics card (27/12/2026)", async () => {
      const cdp = await browser.newBrowserCDPSession();
      const { gpu } = await cdp.send("SystemInfo.getInfo");
      await cdp.detach();
      expect(gpu.featureStatus).toMatchObject({ gpu_compositing: expect.stringMatching(/^disabled/) });
    });

    it("lays text out at the font's own advance widths, like Chrome and Edge on a reader's screen", async () => {
      const page = await browser.newPage();
      await page.goto(`${srv.origin}/test/fixtures/be-rong-chu.html`);
      const rows = await page.evaluate(async (text) => {
        const span = document.createElement("span");
        span.style.cssText = "position:absolute;white-space:nowrap;font-synthesis:none";
        span.textContent = text;
        document.body.append(span);
        const out: Array<{ font: string; ratio: number }> = [];
        // Font không có trục opsz: phóng cỡ không đổi hình chữ, nên bề rộng ở 10 lần cỡ chia 10 là bề rộng thật.
        for (const [fam, size] of [["Be Vietnam Pro", 16], ["Be Vietnam Pro", 14], ["JetBrains Mono", 14]] as const) {
          await document.fonts.load(`400 ${size}px "${fam}"`, text);
          const width = (px: number): number => {
            span.style.font = `400 ${px}px "${fam}", monospace`;
            return span.getBoundingClientRect().width;
          };
          out.push({ font: `${fam} ${size}px`, ratio: width(size) / (width(size * 10) / 10) });
        }
        return out;
      }, TEXT);
      await page.close();
      // Đo 13/12/2026: Edge và Chromium CI có cờ lệch dưới 0,002%; headless shell mặc định 0,60%, 0,91%, 4,76% (8,4px thành 8px).
      expect(rows.filter((r) => Math.abs(r.ratio - 1) >= 0.001).map((r) => `${r.font} via ${via}: ${r.ratio.toFixed(4)}`)).toEqual([]);
    });
  });
});
