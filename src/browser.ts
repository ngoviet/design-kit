import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import type { Browser, BrowserContextOptions } from "playwright-core";
import { fail } from "./errors.js";

/** Ưu tiên trình duyệt có sẵn trên máy (Playwright Python từng lệch phiên bản Chromium); Chromium của Playwright chỉ là đường lùi. */
const CHANNELS = ["msedge", "chrome"] as const;
/** Kênh không có trên máy, chỉ hỏi một lần: mỗi lần hỏi, Playwright để lại hai thư mục rỗng trong thư mục tạm, mà cổng mở nhiều trình duyệt. */
const absent = new Set<string>();

/**
 * Cách mở Chromium của Playwright (đường lùi). Mặc định `chromium.launch()` chạy headless shell, mà headless shell nắn chữ
 * hết cỡ (hinting full): mỗi bước chữ làm tròn theo điểm ảnh, nên chữ một dòng rộng lệch Edge trung vị 1,3%, p90 4,8%, và dòng
 * xuống chỗ khác. Đo 13/12/2026 trên image CI, 18 trang khối × 3 hướng × 4 khổ (216 lượt vẽ, 4.680 phần tử chữ) so với Edge 159
 * trên Windows: mặc định 30 phần tử đổi số dòng, 17 lượt vẽ đổi chiều cao trang; với cờ dưới đây 1 phần tử (đoạn có chữ
 * `monospace`: Consolas trên Windows, WenQuanYi trên Linux) và 0 lượt.
 * `channel: "chromium"` (headless mới) cho đúng số đó nhưng cần bản Chromium đầy đủ và chạy test chậm hơn khoảng 35%;
 * `slight` giống hệt `none`, `medium` gần như mặc định. Lý do: docs/quyet-dinh.md (13/12/2026).
 */
export const FALLBACK_LAUNCH = { args: ["--font-render-hinting=none"] };

/**
 * Cách mở trình duyệt có sẵn trên máy: ghép hình trang bằng CPU. Mỗi tab mới bắt trình duyệt dựng lại đường ghép hình trên card
 * đồ hoạ, mà cổng mở hàng nghìn tab ngắn. Đo 27/12/2026 (Edge 159, card Intel liền chip): mở một tab 171–189 ms còn 116 ms, cổng
 * 111 trang hướng Đêm 229 và 256 s còn 182, 185, 209 s, cùng phát hiện. Hình chỉ khác ở viền răng cưa. `--disable-gpu` thì chậm
 * hơn (265 s) và mất card cho WebGL. Lý do: docs/quyet-dinh.md (27/12/2026).
 */
export const INSTALLED_LAUNCH = { args: ["--disable-gpu-compositing"] };

export type Engine = "chromium" | "webkit";

/** Tín hiệu bảo dừng, và mã thoát theo lệ của shell (128 cộng số hiệu). Cổng tự nghe, không để Playwright nghe: xem `stop`. */
const STOPS = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 } as const;
const OWN_STOPS = { handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false };
/** Đợi ngần này cho các trình duyệt tự đóng, để chúng kịp xoá hồ sơ trong thư mục tạm. Quá hạn thì Playwright giết chúng lúc cổng thoát. */
const STOP_MS = 5_000;
/** Các lần mở trình duyệt chưa đóng, kể cả cái đang mở dở. */
const opened = new Set<Promise<{ browser: Browser; via: string }>>();
/** undefined: chưa nghe tín hiệu nào; true: đã được bảo dừng. */
let stopping: boolean | undefined;

/**
 * Ctrl+C, `kill`, đóng cửa sổ dòng lệnh. Playwright gặp SIGTERM, SIGHUP thì chỉ đóng trình duyệt chứ không thoát, mà cổng thấy trình duyệt tắt thì mở cái khác
 * đo lại: `kill` từng không dừng được cổng (28/12/2026).
 */
function stop(code: number): void {
  if (stopping) process.exit(code); // bảo lần nữa: thôi đợi
  stopping = true;
  const closed = [...opened].map((o) => o.then(({ browser }) => browser.close()).catch(() => undefined));
  void Promise.race([Promise.all(closed), new Promise((ok) => setTimeout(ok, STOP_MS))]).then(() => process.exit(code));
}

/** Nghe tín hiệu dừng, một lần cho cả tiến trình. Lệnh nào giữ thứ phải dọn thì gọi trước khi có thứ đó, rồi dọn ở sự kiện "exit" của tiến trình. */
export function watchStops(): void {
  if (stopping !== undefined) return;
  stopping = false;
  for (const [name, code] of Object.entries(STOPS)) process.on(name as NodeJS.Signals, () => stop(code));
}

/**
 * Video HEVC (điện thoại quay) chỉ giải mã được trên card đồ hoạ, và Edge bỏ đường đó khi ghép hình bằng CPU: hỏi thì trả lời là được, giải thì báo lỗi (đo 31/12/2026,
 * Edge 159). `check-video` mở trình duyệt với danh sách cờ này.
 */
export const WITH_CARD = { args: [] as string[] };

/** Mở một trình duyệt. Mọi lệnh đều mở qua đây, để lúc được bảo dừng thì đóng đủ và không mở thêm cái nào. */
export async function launchBrowser(env: Record<string, string | undefined>, engine: Engine = "chromium", args: string[] = [], base: { args: string[] } = INSTALLED_LAUNCH): Promise<{ browser: Browser; via: string }> {
  if (stopping) return new Promise(() => undefined);
  watchStops();
  const o = start(env, engine, args, base);
  opened.add(o);
  const gone = (): void => void opened.delete(o);
  void o.then(({ browser }) => browser.on("disconnected", gone), gone);
  return o;
}

/**
 * `webkit` (tuỳ chọn, chủ duyệt 24/11/2026): bản WebKit của Playwright, gần Safari hơn Chromium nhưng trên Windows không phải
 * Safari iOS thật. Không tự tải: thiếu thì báo lệnh cài.
 */
/**
 * `args`: cờ dòng lệnh thêm cho Chromium (hồ sơ TV: không con trỏ, đi bằng phím mũi tên). WebKit bỏ qua.
 */
async function start(env: Record<string, string | undefined>, engine: Engine, args: string[], base: { args: string[] }): Promise<{ browser: Browser; via: string }> {
  // Playwright đợi `document.fonts.ready` trước mỗi ảnh chụp, không có hạn: cổng đã tự đợi font (src/settle.ts), và font treo thì ảnh cũng treo.
  process.env["PW_TEST_SCREENSHOT_NO_FONTS_READY"] ??= "1";
  const { chromium, webkit } = await import("playwright-core");
  if (engine === "webkit") {
    try {
      return { browser: await webkit.launch(OWN_STOPS), via: "webkit (playwright)" };
    } catch (e) {
      fail(`webkit did not start: ${(e as Error).message.split("\n")[0]}`, "BROWSER_MISSING", ["Run `npx playwright install webkit` once (about 100 MB), or drop --engine webkit"]);
    }
  }
  const exe = env["DK_BROWSER"];
  if (exe) {
    if (!existsSync(exe)) fail(`DK_BROWSER does not exist: ${exe}`, "BROWSER_MISSING", ["Unset DK_BROWSER or point it at chrome.exe / msedge.exe"]);
    return { browser: await chromium.launch({ ...OWN_STOPS, executablePath: exe, args: [...base.args, ...args] }), via: exe };
  }
  const errors: string[] = [];
  for (const channel of CHANNELS.filter((c) => !absent.has(c))) {
    try {
      return { browser: await chromium.launch({ ...OWN_STOPS, channel, args: [...base.args, ...args] }), via: channel };
    } catch (e) {
      const why = (e as Error).message.split("\n")[0]!;
      if (/ is not (?:found|supported)/.test(why)) absent.add(channel);
      errors.push(`${channel}: ${why}`);
    }
  }
  // Đường lùi cho máy không có Edge/Chrome (container Linux của CI, máy chủ): Chromium do Playwright tải,
  // đúng phiên bản playwright-core (image mcr.microsoft.com/playwright đã có sẵn).
  try {
    return { browser: await chromium.launch({ ...OWN_STOPS, ...FALLBACK_LAUNCH, args: [...FALLBACK_LAUNCH.args, ...args] }), via: "chromium (playwright)" };
  } catch (e) {
    errors.push(`chromium: ${(e as Error).message.split("\n")[0]}`);
  }
  fail(`no browser found (${errors.join("; ")})`, "BROWSER_MISSING", [
    "Install Microsoft Edge or Google Chrome, or run `npx playwright install chromium`, or set DK_BROWSER to a Chromium executable",
  ]);
}

interface Lazy {
  get: () => Promise<Browser>;
  close: () => Promise<void>;
}

/**
 * Trình duyệt mở khi có người xin; `first`: cái đã mở sẵn. Nó sập giữa lượt thì lần xin sau mở cái mới: đưa cái đã chết ra nữa là mọi trang
 * còn lại trong hàng hỏng theo.
 */
function onDemand(start: () => Promise<Browser>, first?: Browser): Lazy {
  let started = first && Promise.resolve(first);
  return {
    get: async () => {
      const now = (started ??= start());
      const b = await now.catch((e: unknown) => {
        // Mở hỏng (máy đang hết bộ nhớ): lần xin sau thử lại, đừng giữ mãi lỗi này.
        if (started === now) started = undefined;
        throw e;
      });
      if (b.isConnected()) return b;
      // Bốn luồng cùng thấy cái chết: chỉ luồng đầu mở lại, ba luồng kia dùng chung.
      if (started === now) started = start();
      return (started ??= start());
    },
    // Mở hỏng thì lỗi đã nằm ở phép đo xin nó: không còn gì để đóng.
    close: async () => void (await started?.then((b) => b.close(), () => undefined)),
  };
}

/** Browser chỉ có ba hàm mà cổng dùng. `isConnected`: mọi trình duyệt mà tay cầm này đã mở trang trong đó đều còn sống; `close` tắt đúng những cái đó. */
function handle(get: Lazy["get"]): Browser {
  const used = new Set<Browser>();
  return {
    newContext: async (o?: BrowserContextOptions) => {
      const b = await get();
      used.add(b);
      return b.newContext(o);
    },
    isConnected: () => [...used].every((b) => b.isConnected()),
    close: async () => void (await Promise.all([...used].map((b) => b.close()))),
  } as Pick<Browser, "newContext" | "isConnected" | "close"> as Browser;
}

/**
 * Trình duyệt chỉ mở khi có người xin ngữ cảnh đầu tiên: trình duyệt TV từng mở (khoảng nửa giây, sáu tới mười tiến trình) cả khi mọi trang
 * lấy từ bộ đệm.
 */
export function lazyBrowser(start: () => Promise<Browser>): { browser: Browser; close: () => Promise<void> } {
  const b = onDemand(start);
  return { browser: handle(b.get), close: b.close };
}

/**
 * Số trang đo cùng lúc trong một trình duyệt. Tiến trình chính của Edge chỉ dùng được một nhân: 6 trang đã gần kín, 12 trang thì kín (108%) mà
 * máy 24 nhân vẫn rảnh. Đo ngày 26/12/2026, xem docs/quyet-dinh.md.
 */
export const PAGES_PER_BROWSER = 4;

/**
 * Trình duyệt cho từng luồng việc: bốn luồng đầu dùng `main`, mỗi bốn luồng sau thêm một trình duyệt, chỉ mở khi luồng đó có việc phải đo.
 * Trình duyệt thêm không mở được (máy hết bộ nhớ) thì dùng cái đầu: chậm hơn, chứ không phải lỗi của trang. Mỗi lần gọi `of` là một tay cầm
 * mới: đo xong một trang mà nó báo mất kết nối thì trình duyệt đã sập trong lúc đo trang đó.
 */
export function browserPool(main: Browser, workers: number, start: () => Promise<Browser>): { of: (worker: number) => Browser; close: () => Promise<void> } {
  const first = onDemand(start, main);
  const all = [first, ...Array.from({ length: Math.ceil(workers / PAGES_PER_BROWSER) - 1 }, () => onDemand(() => start().catch(() => first.get())))];
  return {
    of: (worker) => handle((all[Math.floor(worker / PAGES_PER_BROWSER)] ?? first).get),
    close: async () => void (await Promise.all(all.map((b) => b.close()))),
  };
}

/**
 * Chromium cho công cụ tự mở trình duyệt riêng (engine Impeccable): DK_BROWSER; khi cổng mở Edge hay Chrome theo kênh thì
 * undefined (công cụ tự tìm bản cài đó); còn lại (Chromium của Playwright, WebKit) là bản Chromium đầy đủ của Playwright nếu đã
 * tải. Bản đầy đủ chứ không phải headless shell mà `chromium.launch()` mở: shell nắn chữ theo điểm ảnh (hinting full) mà
 * công cụ ngoài không cho thêm `--font-render-hinting=none`, còn bản đầy đủ chạy `--headless=new` thì không (đo trên image CI
 * 14/12/2026: bề rộng chữ khớp Edge tới 0,02 px, shell lệch tới vài phần trăm).
 */
export async function chromiumForTools(env: Record<string, string | undefined>, via: string): Promise<string | undefined> {
  // `--engine webkit` bỏ qua DK_BROWSER, nên DK_BROWSER sai chưa ai báo: không đưa engine đường dẫn không có.
  if (env["DK_BROWSER"] && existsSync(env["DK_BROWSER"])) return env["DK_BROWSER"];
  if ((CHANNELS as readonly string[]).includes(via)) return undefined;
  const { chromium } = await import("playwright-core");
  const exe = chromium.executablePath();
  return existsSync(exe) ? exe : undefined;
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2",
  ".woff": "font/woff", ".ico": "image/x-icon", ".htm": "text/html; charset=utf-8", ".gif": "image/gif", ".ttf": "font/ttf",
  ".otf": "font/otf", ".wasm": "application/wasm", ".mp4": "video/mp4", ".webm": "video/webm", ".txt": "text/plain; charset=utf-8",
};

const isFile = (p: string): boolean => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

/** Địa chỉ mà HTML của trang trỏ tới bằng `src`, `href` của script, link, ảnh, media; bỏ `?` và `#`. */
function refsOf(file: string): string[] {
  let html = "";
  try {
    html = readFileSync(file, "utf8").replace(/<!--[\s\S]*?-->/g, "");
  } catch {
    /* tệp không đọc được: máy chủ sẽ trả 404 */
  }
  return [...html.matchAll(/<(?:script|link|img|source|video|audio)\b[^>]*?\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)].flatMap((m) => {
    const u = (m[1] ?? m[2] ?? m[3] ?? "").trim().replace(/[?#].*$/, "");
    try {
      return u ? [decodeURI(u)] : [];
    } catch {
      return [u];
    }
  });
}

/**
 * Gốc phục vụ tệp cục bộ, để địa chỉ trong trang tới đúng tệp như khi nó chạy thật:
 * - thư mục cha gần nhất có .git / package.json, nên `../../tokens/x.css` tải được;
 * - bản dựng dùng đường dẫn từ gốc (`/assets/x.js`, mặc định của Vite) mà gốc repo không có tệp đó: thư mục gần trang nhất có nó. Tới
 *   22/12/2026 `check dist/index.html` ra trang trắng ở mọi bản dựng như vậy;
 * - ngoài mọi repo: lên vừa đủ để thấy những tệp có thật mà trang trỏ tới bằng `../`.
 */
export function serveRoot(file: string): string {
  const here = dirname(resolve(file));
  const refs = refsOf(resolve(file));
  let dir = here;
  while (!existsSync(join(dir, ".git")) && !existsSync(join(dir, "package.json"))) {
    const up = dirname(dir);
    if (up === dir) {
      let root = here;
      for (const r of refs) {
        const full = resolve(here, r);
        if (!/^\.\.?\//.test(r) || !isFile(full)) continue;
        while (relative(root, full).startsWith("..") && dirname(root) !== root) root = dirname(root);
      }
      return root;
    }
    dir = up;
  }
  const abs = refs.filter((r) => /^\/[^/]/.test(r));
  if (abs.length && !abs.some((r) => isFile(join(dir, r)))) {
    for (let d = here; d !== dir; d = dirname(d)) if (abs.some((r) => isFile(join(d, r)))) return d;
  }
  return dir;
}

/** Máy chủ tĩnh tối giản trên 127.0.0.1 (cổng ngẫu nhiên): URL http thật cho cả trình duyệt lẫn Impeccable. */
export async function startServer(root: string): Promise<{ server: Server; origin: string }> {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
      let full = resolve(root, `.${path}`);
      // Gốc là gốc ổ đĩa ("D:\", "/") đã có dấu phân cách ở cuối: cộng thêm một dấu nữa thì mọi tệp bị chặn 403.
      if (full !== root && !full.startsWith(root.endsWith(sep) ? root : root + sep)) {
        res.writeHead(403).end();
        return;
      }
      if ((await stat(full)).isDirectory()) full = join(full, "index.html");
      const body = await readFile(full);
      res.writeHead(200, { "content-type": TYPES[extname(full).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
      res.end(body);
    } catch {
      res.writeHead(404).end("not found");
    }
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  return { server, origin: `http://127.0.0.1:${port}` };
}

export function urlFor(origin: string, root: string, file: string): string {
  return `${origin}/${relative(root, resolve(file)).split(sep).map(encodeURIComponent).join("/")}`;
}
