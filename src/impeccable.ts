import { type ChildProcessByStdio, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { Readable } from "node:stream";
import type { Browser } from "playwright-core";
import { fail } from "./errors.js";

/**
 * Engine ghim: phiên bản và sha256 chép từ các tệp <tên>.sha256 của bản phát hành engine-v<phiên bản> (22/12/2026: 0.1.55, ra 21/12/2026;
 * trước đó 0.1.27). Từ 0.1.29 engine ghim chế độ sáng (trước đó theo máy), từ 0.1.35 thấy trong shadow DOM, 0.1.47 thêm luật
 * hover-layout-shift. Nâng phiên bản: sửa ENGINE_VERSION và bảng dưới theo bản mới.
 */
export const ENGINE_VERSION = "0.1.55";
const ENGINE_SHA256: Record<string, string> = {
  "impeccable-darwin-arm64": "2c3042a8ec4323a961a10d389292af8ef33b1daf6fea481385dc557965944d1e",
  "impeccable-darwin-x64": "ab1ac8b8ab936e70e437d9a2481fdce9aac84859c6172e141fa64fd9072a61af",
  "impeccable-linux-x64": "54f0abcb38e1c05e61af8374ecec9bb9e44138f7f7defa1b63d9ebec0669c295",
  "impeccable-linux-arm64": "0f10c0d601c03a673aef0659578a238e6464abbcb89ae6893d8212e4b5e961b7",
  "impeccable-windows-x64.exe": "bc89110b0b6667b989c73ceb54d4239521c771fc9e3e8dcc9d8e1a41f8bb5fa7",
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
  const arch = plat() === "windows" ? "x64" : process.arch;
  const candidates = [
    join(env["IMPECCABLE_HOME"] || join(homedir(), ".impeccable"), "bin", ENGINE_VERSION, exeName()),
    dkCache(env),
    join(homedir(), ".claude", "skills", "impeccable", "scripts", "bin", `${plat()}-${arch}`, exeName()),
  ];
  return candidates.find((p) => existsSync(p));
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
 * đó là lỗi chặn (27/12/2026). Đúng khi chữ nằm trong hộp thoại modal đang mở còn vật nó đụng thì không. Không đọc ra hai bên: giữ phát hiện.
 */
export async function acrossModal(browser: Browser, url: string, viewport: string, snippet: string): Promise<boolean> {
  const m = /"([^"]+)" (?:overhangs|covered by) (\S+)/.exec(snippet);
  if (!m) return false;
  const [width, height] = viewport.split("x").map(Number) as [number, number];
  const ctx = await browser.newContext({ viewport: { width, height } });
  try {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: "load", timeout: 15_000 });
    return await page.evaluate(([text, other]) => {
      const top = Array.from(document.querySelectorAll(":modal")).at(-1);
      if (!top) return false;
      const flat = (e: Element): string => (e.textContent || "").replace(/\s+/g, " ").trim();
      const label = (e: Element): string => [e.tagName.toLowerCase(), ...e.classList].join(".");
      const within = [top, ...top.querySelectorAll("*")];
      return flat(top).includes(text!.replace(/…$/, "")) && !within.some((e) => label(e) === other);
    }, [m[1]!, m[2]!]);
  } catch {
    return false;
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

/**
 * `detect --json --viewport WxH <url>`. Engine exit 2 = có phát hiện (không phải lỗi); exit 1 = không quét được. Mã lạ (hỏng giữa
 * chừng, bị giết) kèm `[]` không phải trang sạch.
 * Trả undefined khi engine lỗi (ghi lý do vào `error`). `extraEnv`: biến thêm vào môi trường của tiến trình này.
 */
export function runImpeccable(bin: string, url: string, viewport: string, extraEnv?: Record<string, string>): Promise<{ findings?: ImpFinding[]; error?: string }> {
  return new Promise((done) => {
    let child: ChildProcessByStdio<null, Readable, Readable>;
    try {
      child = spawn(bin, ["detect", "--json", "--viewport", viewport, url], { windowsHide: true, timeout: 240_000, stdio: ["ignore", "pipe", "pipe"], ...(extraEnv ? { env: { ...process.env, ...extraEnv } } : {}) });
    } catch (e) {
      // IMPECCABLE_BIN trỏ vào .cmd, .bat: Node ném EINVAL ngay chứ không phát `error`, và cả lượt đo từng dừng theo.
      return done({ error: `${(e as Error).message}: ${bin}` });
    }
    let out = "";
    let err = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (err += d));
    child.on("error", (e) => done({ error: e.message }));
    child.on("close", (code) => {
      try {
        const parsed = JSON.parse(out) as ImpFinding[];
        if (code !== 0 && code !== 2 && parsed.length === 0) return done({ error: (err.trim().split("\n").pop() || (code === 1 ? "scan failed" : `exit ${code} with no findings`)).slice(0, 200) });
        done({ findings: parsed });
      } catch {
        done({ error: `exit ${code}: ${(err.trim().split("\n").pop() || "no JSON").slice(0, 200)}` });
      }
    });
  });
}
