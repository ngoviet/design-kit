// Trình duyệt sập giữa lượt: mọi trang đang mở trong nó hỏng theo. Cổng phải mở cái mới, đo lại các trang đó, và chỉ báo lỗi cho trang làm nó sập.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Browser } from "playwright-core";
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
/** Bị tắt: các trang đóng trước, tiến trình thoát sau một lúc. */
const quit = (b: Browser): Promise<void> => b.close();

/** Đang tắt dở: các trang đã đóng, tiến trình còn nhận lệnh. Máy bận thì trình duyệt ở trạng thái này đủ lâu để cổng tưởng nó còn sống. */
const closing = async (b: Browser): Promise<void> => void (await Promise.all(b.contexts().map((c) => c.close())));

/** Năm trang, hai trang mỗi lúc; `/sap` làm mất trình duyệt đang mở nó trong `times` lần đầu. */
async function gate(times: number, end: (b: Browser) => Promise<void>): Promise<{ out: string }> {
  let left = times;
  const server = createServer((req, res) => {
    if (req.url === "/sap" && left-- > 0) return void end(opened.at(-1)!).finally(() => res.destroy());
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(PAGE);
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return await run(["check", ...["a", "sap", "b", "c", "d"].map((p) => `${at}/${p}`), "--no-impeccable", "--no-shots", "--no-standalone", "--no-cache", "--no-hover", "--no-density", "--touch", "0", "--viewports", "390", "--schemes", "light", "--full", "--jobs", "2"]);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

describe("a browser that dies during the run", () => {
  beforeEach(() => void opened.splice(0));
  it.each([["crashes", crash], ["is closed", quit]] as const)("%s: a new one opens, the pages it took down are measured again, no result is lost", async (_, end) => {
    const { out } = await gate(1, end);
    expect(out).toMatch(/^status: "?pass: 5 pages/m);
    expect(out).toMatch(/the browser closed or crashed while this page was open, so it was measured again alone \[on \d pages: [^\]]*\/sap/);
    expect(opened).toHaveLength(2);
  }, 120_000);
  it("a page cut off by a browser that still answers is measured again too", async () => {
    const { out } = await gate(1, closing);
    expect(out).toMatch(/^status: "?pass: 5 pages/m);
    expect(out).toMatch(/the page was cut off while it was open, so it was measured again alone \[on \d pages: [^\]]*\/sap/);
    expect(opened).toHaveLength(1);
  }, 120_000);
  it("fails only the page that takes it down every time", async () => {
    const { out } = await gate(Infinity, crash);
    expect(out).toMatch(/^status: "?fail: 1 of 5 pages/m);
    expect(out).toMatch(/hard,[^\n]*\/sap[^\n]*render/);  }, 120_000);
});
