// Trình duyệt sập giữa lượt: mọi trang đang mở trong nó hỏng theo. Cổng phải mở cái mới, đo lại các trang đó, và chỉ báo lỗi cho trang làm nó sập.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Browser, BrowserContext } from "playwright-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { run } from "./gate.js";

const opened: Browser[] = [];
vi.mock("../src/browser.js", async (original) => {
  const real = await original<typeof import("../src/browser.js")>();
  return {
    ...real,
    launchBrowser: async (...a: Parameters<typeof real.launchBrowser>) => {
      const r = await real.launchBrowser(...a);
      opened.push(r.browser);
      return r;
    },
  };
});

const PAGE = '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nhà mình</title><style>body{margin:0;padding:24px;font:16px/1.6 system-ui;color:#111;background:#fff}</style></head><body><main><h1>Nhà mình</h1><p>Mọi thứ đang chạy.</p></main></body></html>';

/** Sập thật: tiến trình chính dừng ngay. */
const crash = async (b: Browser): Promise<void> => void (await (await b.newBrowserCDPSession()).send("Browser.crash").catch(() => undefined));
/** Đóng từ bên ngoài. `c.close` thì cổng đã thay, để biết trang nào do nó tự đóng. */
const shut = (c: BrowserContext): Promise<void> => (Object.getPrototypeOf(c) as BrowserContext).close.call(c);
/** Đang tắt dở: các trang đã đóng, tiến trình còn nhận lệnh. Máy bận thì trình duyệt ở trạng thái này đủ lâu để cổng tưởng nó còn sống. */
const closing = async (b: Browser): Promise<void> => void (await Promise.all(b.contexts().map(shut)));
/** Bị tắt: các trang đóng trước, tiến trình thoát sau một giây. Trong lúc đó nó vẫn mở được trang mới, rồi đóng luôn trang ấy. */
const quit = async (b: Browser): Promise<void> => {
  for (let i = 0; i < 20; i++) {
    await closing(b);
    await new Promise((ok) => setTimeout(ok, 50));
  }
  await b.close();
};

/** Chỉ mất trang mở sau cùng. */
const lastPage = (b: Browser): Promise<void> => shut(b.contexts().at(-1)!);

const FIVE = ["a", "sap", "b", "c", "d"];
const FLAGS = ["--no-impeccable", "--no-shots", "--no-standalone", "--no-cache", "--no-hover", "--no-density", "--touch", "0", "--viewports", "390", "--schemes", "light", "--full", "--jobs", "2"];

/** Hai trang mỗi lúc. `sick(n)`: lần nạp thứ `n` của `/sap` có bị `end` cắt không. */
async function gate(sick: (n: number) => boolean, end: (b: Browser) => Promise<void>, pages = FIVE): Promise<{ out: string }> {
  let loads = 0;
  const server = createServer((req, res) => {
    // Máy bận thì lần nạp sau tới khi trình duyệt đã chết. Lời từ chối đó không phải lỗi, mà không ai bắt thì cả lượt thử đỏ (31/12/2026).
    if (req.url === "/sap" && sick(++loads)) return void end(opened.at(-1)!).catch(() => undefined).finally(() => res.destroy());
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(PAGE);
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return await run(["check", ...pages.map((p) => `${at}/${p}`), ...FLAGS]);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
const once = (n: number): boolean => n === 1;
/** Bao nhiêu trang đã được đo lại. */
const again = (out: string): number => Array.from(out.matchAll(/so it was measured again alone(?: \[on (\d+) pages)?/g)).reduce((n, m) => n + Number(m[1] ?? 1), 0);

describe("a browser that dies during the run", () => {
  beforeEach(() => void opened.splice(0));
  it.each([["crashes", crash], ["is closed", quit]] as const)("%s: a new one opens, the pages it took down are measured again, no result is lost", async (_, end) => {
    const { out } = await gate(once, end);
    expect(out).toMatch(/^status: "?pass: 5 pages/m);
    expect(out).toMatch(/\/sap[^\n]*(?:the browser closed or crashed while this page was open|the page was cut off while it was open), so it was measured again alone|on \d pages: [^\]]*\/sap/);
    expect(again(out)).toBeLessThanOrEqual(2); // hai trang đang mở: trang kế tiếp đợi trình duyệt mới
    expect(opened.length).toBeLessThanOrEqual(2 + again(out)); // cái đầu, cái thay nó, và mỗi lần đo lại một cái
  }, 120_000);
  // Trang cuối của lượt mở trong trình duyệt đang tắt: đo lại ngay thì vẫn gặp đúng trình duyệt đó (27/12/2026: lượt một hay hai trang trượt cả tám lần).
  it.each([[["sap"]], [["a", "sap"]], [["sap", "a"]]])("is closed under the last pages of a run: %j", async (pages) => {
    const { out } = await gate(once, quit, pages);
    expect(out).toMatch(new RegExp(`^status: "?pass: ${pages.length} pages`, "m"));
    expect(again(out)).toBeGreaterThanOrEqual(1);
  }, 120_000);
  it("a browser that still answers but cuts off every page: the second try gets a new one", async () => {
    const { out } = await gate(() => opened.length === 1, closing, ["a", "sap"]);
    expect(out).toMatch(/^status: "?pass: 2 pages/m);
    expect(out).toMatch(/the page was cut off while it was open, so it was measured again alone/);
  }, 120_000);
  // Lượt phụ ghi "chưa đo" rồi đi tiếp: trang từng đạt mà thiếu số đo của lượt đó. Lần nạp thứ ba là lượt giảm chuyển động.
  it.each([2, 3])("a page cut off in a later pass is measured again, not passed with a gap: load %i", async (n) => {
    const { out } = await gate((load) => load === n, lastPage, ["sap"]);
    expect(out).toMatch(/^status: "?pass: 1 pages, 0 hard failures"?$/m);
    expect(again(out)).toBe(1);
    expect(out).not.toMatch(/: not measured/);
  }, 120_000);
  it("fails only the page that takes it down every time", async () => {
    const { out } = await gate(() => true, crash);
    expect(out).toMatch(/^status: "?fail: 1 of 5 pages/m);
    expect(out).toMatch(/hard,[^\n]*\/sap[^\n]*render/);
  }, 120_000);
});

describe("an error nobody expected", () => {
  /** `breaks`: ở lần nạp thứ `n`, trang này làm hỏng chính phép đo. */
  const gateOn = async (pages: string[], breaks: (page: string, n: number) => boolean): Promise<{ out: string; loads: Map<string, number> }> => {
    const loads = new Map<string, number>();
    const server = createServer((req, res) => {
      const p = req.url!.slice(1);
      loads.set(p, (loads.get(p) ?? 0) + 1);
      const script = breaks(p, loads.get(p)!) ? '<script>getComputedStyle = () => { throw new Error("hỏng rồi"); };</script></head>' : "</head>";
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(PAGE.replace("</head>", script));
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    try {
      const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      return { out: (await run(["check", ...pages.map((p) => `${at}/${p}`), ...FLAGS])).out, loads };
    } finally {
      server.closeAllConnections();
      server.close();
    }
  };
  it("costs the page a second try, not the verdict", async () => {
    const { out } = await gateOn(["a", "b"], (p, n) => p === "a" && n === 1);
    expect(out).toMatch(/^status: "?pass: 2 pages/m);
    expect(out).toMatch(/\/a: the gate failed on this page, so it was measured again alone/);
  }, 120_000);
  it("is tried again on one page only when several fail in the same words", async () => {
    const { out, loads } = await gateOn(["a", "b", "c", "lanh"], (p) => p !== "lanh");
    expect(out).toMatch(/^status: "?fail: 3 of 4 pages/m);
    expect(out).toMatch(/hard,[^\n]*\/c"?,render,page,"not checked, the gate failed on this page: [^\n]*hỏng rồi/);
    const [x, y, z] = ["a", "b", "c"].map((p) => loads.get(p)!).sort((m, n) => m - n);
    expect([y, z]).toEqual([x, 2 * x!]);
  }, 120_000);
});
