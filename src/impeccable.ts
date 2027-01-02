import { type ChildProcess, type ChildProcessByStdio, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Readable } from "node:stream";
import type { Browser } from "playwright-core";
import { fail } from "./errors.js";

/**
 * Engine ghim: phiên bản và sha256 chép từ các tệp <tên>.sha256 của bản phát hành engine-v<phiên bản> (02/01/2027: 0.1.59, ra 01/01/2027;
 * trước đó 0.1.55, 0.1.27). Từ 0.1.29 engine ghim chế độ sáng (trước đó theo máy), từ 0.1.35 thấy trong shadow DOM, 0.1.47 thêm luật
 * hover-layout-shift. Nâng phiên bản: sửa ENGINE_VERSION và bảng dưới theo bản mới.
 */
export const ENGINE_VERSION = "0.1.59";
const ENGINE_SHA256: Record<string, string> = {
  "impeccable-darwin-arm64": "78b304b722ac5269bb90bc8ff4925855a98b9e8c2b30059ee5735de8b274b94d",
  "impeccable-darwin-x64": "60a1828a2455da194e6714b0d9abb737a09efb8e540702aab6907c5dd7d49116",
  "impeccable-linux-x64": "56245f6cd11fa27d0199f4c42a76b398bcc2b8fffcc271c065eddcb29b834e74",
  "impeccable-linux-arm64": "4240d3f39da6a93ff5511e81026abab96742989b3ee150330c32966653cc643c",
  "impeccable-windows-x64.exe": "89c785fcfc08e048e54fb5a39cec7282e47b9ac3d677b1fa69549326df8eee72",
};
const RELEASES = "https://github.com/pbakaus/impeccable/releases/download";

const plat = (): string => (process.platform === "win32" ? "windows" : process.platform === "darwin" ? "darwin" : "linux");
const exeName = (): string => (process.platform === "win32" ? "impeccable.exe" : "impeccable");
/** Tên tệp trên trang release. Windows ARM chạy bản x64 (giả lập), như launcher của Impeccable. */
export function engineAsset(): string {
  const p = plat();
  const arch = p === "windows" ? "x64" : process.arch;
  return `impeccable-${p}-${arch}${p === "windows" ? ".exe" : ""}`;
}
/** Bộ nhớ đệm của design-kit: DK_HOME, mặc định ~/.design-kit (biến rỗng coi như không đặt, không thì thành đường dẫn theo cwd). */
export const dkCache = (env: Record<string, string | undefined>): string =>
  join(env["DK_HOME"] || join(homedir(), ".design-kit"), "impeccable", ENGINE_VERSION, exeName());

export interface ImpFinding {
  antipattern: string;
  name?: string;
  severity?: string;
  category?: string;
  snippet?: string;
  selector?: string;
  advisory?: boolean;
}

/**
 * Engine Impeccable, theo thứ tự: IMPECCABLE_BIN; bản đã ghim (bộ nhớ đệm của chính Impeccable ~/.impeccable/bin/<ver>,
 * rồi của design-kit, `design-kit setup` tải về và kiểm sha256); cuối cùng bản đi kèm skill impeccable. Trước 19/11/2026
 * bản của skill đứng trước, nên nâng ghim không có tác dụng trên máy đã cài skill (PC1 chạy engine của skill 4.8.1).
 * Không có ⇒ cổng bỏ qua Impeccable. IMPECCABLE_BIN trỏ tệp không có ⇒ báo lỗi như DK_BROWSER, không lặng lẽ dùng engine khác.
 */
export function findImpeccable(env: Record<string, string | undefined>): string | undefined {
  const fromEnv = env["IMPECCABLE_BIN"];
  if (fromEnv) {
    if (!existsSync(fromEnv)) fail(`IMPECCABLE_BIN does not exist: ${fromEnv}`, "VALIDATION_ERROR", ["Unset IMPECCABLE_BIN or point it at an engine binary"]);
    return fromEnv;
  }
  const candidates = [join(env["IMPECCABLE_HOME"] || join(homedir(), ".impeccable"), "bin", ENGINE_VERSION, exeName()), dkCache(env), skillEngine()];
  return candidates.find((p) => existsSync(p));
}

const skillScripts = (): string => join(homedir(), ".claude", "skills", "impeccable", "scripts");
/** Engine đi kèm skill impeccable. */
export const skillEngine = (): string => join(skillScripts(), "bin", `${plat()}-${plat() === "windows" ? "x64" : process.arch}`, exeName());

/**
 * Tên của engine đi kèm skill khi nó không phải bản ghim; không có gì phải nói thì undefined. Tới design-kit 0.12.0 cổng lặng lẽ dùng nó: nâng ghim mà quên
 * `setup --download` thì engine 0.1.16 chấm "ok" một trang mà bản ghim báo hai lỗi cứng (02/01/2027). So bằng nội dung, vì skill mới có thể mang đúng bản
 * ghim. IMPECCABLE_BIN là người dùng tự chọn: không nói. Số bản đọc ở scripts/VERSION: `--version` của engine cũ in số của skill.
 */
export function unpinnedEngine(bin: string | undefined, env: Record<string, string | undefined>, want = ENGINE_SHA256[engineAsset()]): string | undefined {
  if (!bin || bin === env["IMPECCABLE_BIN"] || bin !== skillEngine()) return undefined;
  const read = (path: string): Buffer | undefined => {
    try {
      return readFileSync(path);
    } catch {
      return undefined;
    }
  };
  const body = read(bin);
  if (body && createHash("sha256").update(body).digest("hex") === want) return undefined;
  const version = /^\d+(?:\.\d+)+/.exec(read(join(skillScripts(), "VERSION"))?.toString("utf8").trim() ?? "")?.[0];
  return `${version ? `engine ${version}` : "an engine of unknown version"} from the Impeccable skill`;
}

/** Tải engine ghim về bộ nhớ đệm của design-kit, kiểm sha256 trước khi đặt vào chỗ. */
export async function downloadEngine(env: Record<string, string | undefined>): Promise<{ path: string; bytes: number; url: string }> {
  const asset = engineAsset();
  const want = ENGINE_SHA256[asset];
  if (!want) throw new Error(`no pinned engine for ${asset}: set IMPECCABLE_BIN to an engine binary`);
  const url = `${RELEASES}/engine-v${ENGINE_VERSION}/${asset}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const sha256 = (b: Buffer): string => createHash("sha256").update(b).digest("hex");
  const got = sha256(buf);
  if (got !== want) throw new Error(`checksum mismatch for ${asset}: got ${got.slice(0, 12)}…, pinned ${want.slice(0, 12)}…; nothing was installed`);
  const path = dkCache(env);
  mkdirSync(dirname(path), { recursive: true });
  // Tên riêng mỗi tiến trình: hai setup chạy cùng lúc dùng chung một tệp .tmp thì setup sau mất tệp trước khi đổi tên.
  const tmp = `${path}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, buf);
    if (process.platform !== "win32") chmodSync(tmp, 0o755);
    renameSync(tmp, path);
  } catch (e) {
    rmSync(tmp, { force: true });
    // Windows không cho thay tệp exe đang chạy (EPERM). Tệp tại chỗ đã đúng bản ghim thì không cần thay.
    if (!existsSync(path) || sha256(readFileSync(path)) !== want) throw e;
  }
  return { path, bytes: buf.length, url };
}

/** Biến mà engine đọc để chọn trình duyệt (0.1.27), trước khi tự tìm Chrome, Chromium, Edge, Brave ở chỗ cài chuẩn. */
export const ENGINE_BROWSER_VARS = ["IMPECCABLE_BROWSER", "PUPPETEER_EXECUTABLE_PATH", "CHROME_PATH"] as const;

/**
 * Biến thêm cho engine. Engine tự mở trình duyệt riêng, nên máy chỉ có Chromium của Playwright (container CI) thì nó không thấy
 * gì: mỗi trang chỉ nhận ghi chú "No Chrome, Chromium, Edge, or Brave installation found", và tới 14/12/2026 luật Impeccable chưa
 * từng chạy trên CI. Người dùng chưa đặt biến nào thì đưa engine trình duyệt của cổng (`chromiumForTools`). Engine chạy bằng root
 * (container) tự thêm `--no-sandbox`.
 */
export function engineBrowserEnv(env: Record<string, string | undefined>, chromium: string | undefined): Record<string, string> | undefined {
  return chromium && !ENGINE_BROWSER_VARS.some((k) => env[k]) ? { IMPECCABLE_BROWSER: chromium } : undefined;
}

/**
 * `text-occlusion` so hộp với hộp mà không biết lớp trên cùng: đồng hồ của một hộp thoại phủ kín màn bị báo là đè lên thẻ nằm khuất dưới nó, và
 * đó là lỗi chặn (27/12/2026). Đúng khi chữ nằm trong hộp thoại modal đang mở còn vật nó đụng thì không. Tìm chữ theo `selector` của engine, đừng theo
 * nội dung: trang được mở lại sau engine, đồng hồ sang phút là chữ đã khác (28/12/2026). Không đọc ra hai bên: giữ phát hiện.
 */
export async function acrossModal(browser: Browser, url: string, viewport: string, { selector, snippet }: ImpFinding): Promise<boolean> {
  const other = /" (?:overhangs|covered by) (\S+)/.exec(snippet ?? "")?.[1];
  if (!selector || !other) return false;
  const [width, height] = viewport.split("x").map(Number) as [number, number];
  const ctx = await browser.newContext({ viewport: { width, height } });
  try {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 15_000 });
    return await page.evaluate(([text, other]) => {
      const top = Array.from(document.querySelectorAll(":modal")).at(-1);
      const label = (e: Element): string => [e.tagName.toLowerCase(), ...e.classList].join(".");
      return !!top && top.contains(document.querySelector(text!)) && ![top, ...top.querySelectorAll("*")].some((e) => label(e) === other);
    }, [selector, other]);
  } catch {
    return false;
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

/**
 * Hạn của lần chạy đầu và hai lần chạy lại. Cứ khoảng 65 lần thì một lần engine kẹt ngay sau khi nối với trình duyệt nó vừa mở, chưa tới lúc mở trang, có khi hơn
 * ba phút mới xong (27/12/2026: 13 trên 840 lượt): tắt đi chạy lại nhanh hơn. Bình thường nó xong trong bốn giây, nhưng mười hai cái trên bốn nhân thì có cái cần
 * 54 giây, nên lần sau đợi lâu hơn lần trước.
 */
export const ENGINE_MS: readonly number[] = [30_000, 60_000, 120_000];
/** Engine đã thoát: đợi ngần này cho phần chữ còn trong ống. */
const DRAIN_MS = 2_000;

/**
 * Dọn những gì engine bị tắt bỏ lại: hồ sơ trình duyệt (20 MB mỗi lần), và trên Windows cả chính trình duyệt đó. Engine chết rồi thì chỉ còn hồ sơ dẫn tới nó, vì địa
 * chỉ gỡ lỗi nằm trong đó. `taskkill /T` thì sót những cái vừa mở: 17 trên 240 lần tắt lúc máy bận (27/12/2026).
 *
 * Chạy trong một tiến trình node riêng (`sweepUp`): chỉ dùng tham số và biến có sẵn của node.
 */
async function sweep(fs: typeof import("node:fs/promises"), tmp: string, at: number, engines: number[]): Promise<void> {
  const sleep = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
  /** Hỏi lại nửa giây một lần, nhiều nhất năm phút: máy quá tải thì có trình duyệt hai phút rưỡi sau khi mở mới ghi địa chỉ. */
  const until = async (done: () => Promise<boolean> | boolean): Promise<boolean> => {
    for (const end = Date.now() + 300_000; Date.now() < end; await sleep(500)) if (await done()) return true;
    return false;
  };
  /** Nhờ trình duyệt ở địa chỉ này tự đóng. Trả về mã tiến trình của nó. */
  const close = (url: string): Promise<number | undefined> =>
    new Promise((ok) => {
      const ws = new WebSocket(url);
      setTimeout(ok, 60_000);
      ws.addEventListener("error", () => ok(undefined)); // không còn ai ở đó
      ws.addEventListener("open", () => ws.send('{"id":1,"method":"SystemInfo.getProcessInfo"}'));
      ws.addEventListener("message", (m) => {
        const { result } = JSON.parse(String(m.data)) as { result?: { processInfo?: Array<{ type: string; id: number }> } };
        if (!result?.processInfo) return;
        ws.send('{"id":2,"method":"Browser.close"}');
        ok(result.processInfo.find((p) => p.type === "browser")?.id);
      });
    });
  const signal = (pid: number, name: "SIGKILL" | 0): boolean => {
    try {
      return process.kill(pid, name);
    } catch {
      return false; // tắt rồi
    }
  };
  const clean = async (dir: string): Promise<void> => {
    let url: string | undefined;
    // Trình duyệt vừa mở thì chưa ghi địa chỉ. Xoá hồ sơ lúc này là mất luôn đường tìm ra nó.
    await until(async () => {
      const [, port, path] = /^(\d+)\s+(\/\S+)/.exec(await fs.readFile(`${dir}/DevToolsActivePort`, "utf8").catch(() => "")) ?? [];
      if (path) url = `ws://127.0.0.1:${port}${path}`;
      return !!path || process.platform !== "win32";
    });
    // Đợi nó tắt hẳn rồi mới xoá, không thì nó ghi thêm tệp. Đừng giết thẳng: Windows giữ tệp của nó thêm từ sáu giây tới hơn nửa phút.
    const browser = url && (await close(url));
    if (browser && !(await until(() => !signal(browser, 0)))) signal(browser, "SIGKILL");
    // Đừng dùng `maxRetries` của `rm`: nó thử lại ở từng tầng thư mục, gặp tệp đang bị giữ thì mất nhiều phút.
    await until(() => fs.rm(dir, { recursive: true, force: true }).then(() => true, () => false));
  };
  // Nhìn hai lần: engine chết đúng lúc đang tạo hồ sơ thì thư mục hiện ra sau.
  for (const wait of [0, 10_000]) {
    await sleep(wait);
    // impeccable_dev_chrome_profile-<mã tiến trình của engine>-<lúc tạo, nano giây>-0. Tạo sau lúc tắt là của một engine khác, mang lại đúng mã đó.
    const left = (await fs.readdir(tmp)).filter((d) => {
      const [name, pid, ns] = d.split("-");
      return name === "impeccable_dev_chrome_profile" && engines.includes(Number(pid)) && Number(ns) / 1e6 <= at;
    });
    await Promise.all(left.map((d) => clean(`${tmp}/${d}`)));
  }
}

/**
 * Giao việc dọn cho một tiến trình node khác: cổng khỏi đợi, mà cổng thoát rồi thì nó vẫn làm nốt. Phải `detached`, không thì trên Windows nó tắt theo cổng; và
 * đứng ở thư mục khác, không thì nó giữ thư mục người dùng đang làm việc.
 */
function sweepUp(engines: number[]): void {
  const args = [tmpdir(), Date.now() + 100, engines].map((a) => JSON.stringify(a)).join(", ");
  const code = `import("node:fs/promises").then((fs) => (${sweep.toString()})(fs, ${args})).finally(() => process.exit())`;
  // NODE_OPTIONS là của cổng: `--inspect-brk` thì tiến trình này đứng đợi mãi.
  spawn(process.execPath, ["-e", code], { cwd: tmpdir(), detached: true, windowsHide: true, stdio: "ignore", env: { ...process.env, NODE_OPTIONS: "" } })
    .on("error", () => undefined)
    .unref();
}

/** Giết engine, và ngoài Windows thì cả nhóm tiến trình của nó, gồm trình duyệt. Trả về mã tiến trình để dọn tiếp. */
function kill(child: ChildProcess): number[] {
  if (child.pid === undefined) return [];
  try {
    if (process.platform === "win32") child.kill();
    else process.kill(-child.pid, "SIGKILL"); // engine được mở với `detached`
  } catch {
    /* cả nhóm đã tắt */
  }
  return [child.pid];
}

/** Tắt engine cùng trình duyệt nó mở. Chỉ giết engine thì trình duyệt ở lại, và vẫn giữ ống ra của nó. */
function stopEngine(child: ChildProcess): void {
  child.stdout?.destroy();
  child.stderr?.destroy();
  child.unref();
  sweepUp(kill(child));
}

/** Engine đang chạy. Nhóm riêng thì Ctrl+C ở terminal không tới nó: cổng thoát thì tắt giúp. */
const running = new Set<ChildProcess>();
const stopAll = (): void => sweepUp([...running].flatMap(kill));

export interface EngineResult {
  findings?: ImpFinding[];
  error?: string;
  /** Quá hạn nên bị tắt. */
  late?: boolean;
}

/**
 * `detect --json --viewport WxH <url>`. Engine exit 2 = có phát hiện (không phải lỗi); exit 1 = không quét được. Mã lạ (hỏng giữa
 * chừng, bị giết) kèm `[]` không phải trang sạch.
 * Trả undefined khi engine lỗi (ghi lý do vào `error`). `extraEnv`: biến thêm vào môi trường của tiến trình này. `stop`: thôi, tắt engine ngay.
 */
export async function runImpeccable(bin: string, url: string, viewport: string, extraEnv?: Record<string, string>, stop?: AbortSignal, limits = ENGINE_MS): Promise<EngineResult> {
  let r: EngineResult = {};
  for (const ms of limits) {
    r = await runOnce(bin, url, viewport, extraEnv, stop, ms);
    if (!r.late) break;
  }
  return r;
}

/**
 * Luôn có hồi kết. Trình duyệt của engine thừa hưởng ống ra của nó, nên `close` chỉ tới khi cả hai đã tắt: hạn chờ của `spawn` giết mỗi engine, và cổng từng đợi
 * `close` mãi (27/12/2026).
 */
function runOnce(bin: string, url: string, viewport: string, extraEnv: Record<string, string> | undefined, stop: AbortSignal | undefined, ms: number): Promise<EngineResult> {
  return new Promise((resolve) => {
    if (stop?.aborted) return resolve({ error: "stopped" });
    let child: ChildProcessByStdio<null, Readable, Readable>;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const halt = (): void => {
      stopEngine(child);
      done({ error: "stopped" });
    };
    const done = (r: EngineResult): void => {
      clearTimeout(timer);
      stop?.removeEventListener("abort", halt);
      running.delete(child);
      if (!running.size) process.off("exit", stopAll);
      resolve(r);
    };
    try {
      child = spawn(bin, ["detect", "--json", "--viewport", viewport, url], { windowsHide: true, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"], ...(extraEnv ? { env: { ...process.env, ...extraEnv } } : {}) });
    } catch (e) {
      // IMPECCABLE_BIN trỏ vào .cmd, .bat: Node ném EINVAL ngay chứ không phát `error`, và cả lượt đo từng dừng theo.
      return resolve({ error: `${(e as Error).message}: ${bin}` });
    }
    if (!running.size) process.on("exit", stopAll);
    running.add(child);
    stop?.addEventListener("abort", halt);
    timer = setTimeout(() => {
      stopEngine(child);
      done({ error: `no answer in ${ms / 1000} s`, late: true });
    }, ms);
    let out = "";
    let err = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (err += d));
    child.on("error", (e) => done({ error: e.message }));
    const report = (code: number | null): void => {
      try {
        const parsed = JSON.parse(out) as ImpFinding[];
        if (code !== 0 && code !== 2 && parsed.length === 0) return done({ error: (err.trim().split("\n").pop() || (code === 1 ? "scan failed" : `exit ${code} with no findings`)).slice(0, 200) });
        done({ findings: parsed });
      } catch {
        done({ error: `exit ${code}: ${(err.trim().split("\n").pop() || "no JSON").slice(0, 200)}` });
      }
    };
    child.on("close", report);
    child.on("exit", (code) => {
      if (!running.has(child)) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        stopEngine(child);
        report(code);
      }, DRAIN_MS);
    });
  });
}
