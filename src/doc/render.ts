import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { watchStops } from "../browser.js";
import { fail } from "../errors.js";
import { windowsTool } from "../runtime.js";
import type { OfficeFile, OfficeKind } from "./pkg.js";
import { places, snippet } from "./text.js";

/**
 * Tệp Office thành PDF để vẽ ra xem. LibreOffice là đường mặc định vì chạy được không cần người ngồi máy; Office thật chỉ khi người gọi bảo (`--office`):
 * Microsoft không hỗ trợ chạy Office tự động ở chỗ không người trông.
 */
export class RenderError extends Error {}

type Env = Record<string, string | undefined>;
const LIMIT_MS = 180_000;

/** LibreOffice: DK_SOFFICE, rồi PATH, rồi chỗ cài thường gặp. */
export function findSoffice(env: Env): string | undefined {
  const own = env["DK_SOFFICE"];
  if (own) {
    if (!existsSync(own)) fail(`DK_SOFFICE does not exist: ${own}`, "VALIDATION_ERROR", ["Unset DK_SOFFICE or point it at LibreOffice's soffice program"]);
    return own;
  }
  const win = process.platform === "win32";
  const names = win ? ["soffice.com", "soffice.exe"] : ["soffice", "libreoffice"];
  const dirs = (env["PATH"] ?? env["Path"] ?? "").split(delimiter).filter(Boolean);
  if (win) for (const base of [env["ProgramFiles"], env["ProgramFiles(x86)"], env["ProgramW6432"]]) if (base) dirs.push(join(base, "LibreOffice", "program"));
  if (process.platform === "darwin") dirs.push("/Applications/LibreOffice.app/Contents/MacOS");
  if (process.platform === "linux") {
    dirs.push("/usr/lib/libreoffice/program", "/snap/bin");
    // Bản tải từ libreoffice.org nằm ở /opt/libreoffice<số>.
    if (existsSync("/opt")) dirs.push(...readdirSync("/opt").filter((d) => d.startsWith("libreoffice")).map((d) => join("/opt", d, "program")));
  }
  for (const d of dirs) for (const n of names) if (existsSync(join(d, n))) return join(d, n);
  return undefined;
}

/** Tắt cả cây tiến trình mà mình đã mở: soffice.com chỉ là vỏ, việc nằm ở soffice.bin. */
function killTree(pid: number | undefined): void {
  if (!pid) return;
  if (process.platform === "win32") spawnSync(windowsTool("taskkill.exe"), ["/PID", String(pid), "/T", "/F"], { windowsHide: true });
  else {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      /* đã thoát */
    }
  }
}

function run(cmd: string, args: string[], env: Env, ms: number, started: (pid: number | undefined) => void): Promise<{ code: number | null; out: string; late: boolean }> {
  return new Promise((done, no) => {
    const child = spawn(cmd, args, { env: env as NodeJS.ProcessEnv, windowsHide: true, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"] });
    started(child.pid);
    let out = "";
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      killTree(child.pid);
    }, ms);
    const add = (b: Buffer): void => void (out = (out + b.toString("utf8")).slice(-4000));
    child.stdout.on("data", add);
    child.stderr.on("data", add);
    child.on("error", (e) => {
      clearTimeout(timer);
      no(e);
    });
    // "exit", không phải "close": con cháu của nó có thể còn giữ ống ra.
    child.on("exit", (code) => {
      clearTimeout(timer);
      done({ code, out, late });
    });
  });
}

/** Địa chỉ ngay trên máy này: ổ đĩa, hay đường dẫn tương đối. Còn lại (http, đường dẫn mạng của Windows, lược đồ lạ) là máy khác. */
const HERE = /^(?:(?:file:\/\/\/)?[a-z]:[\\/]|(?![a-z][a-z\d+.-]*:|[\\/]{2}))/i;
export function elsewhere(target: string): boolean {
  let plain = target;
  try {
    plain = decodeURIComponent(target);
  } catch {
    /* "100%.png": không phải mã phần trăm */
  }
  return [target, plain].some((t) => !HERE.test(t.trim()));
}

/** Trường của Word mang địa chỉ máy khác. Đường dẫn mạng trong trường viết gạch chéo gấp đôi, còn "C:\\Anh" thì không đứng đầu đối số. */
const FIELD = /\b(?:(?:INCLUDEPICTURE|INCLUDETEXT|LINK|IMPORT|DATABASE|RD)\b[^]*?(?:^|[\s"“])(?:[a-z][a-z\d+.-]+:|\\{2,}|\/\/)|DDE(?:AUTO)?\s)/i;
const CALL = /\b(?:WEBSERVICE|IMAGE|RTD)\s*\(/i;
/** Những thứ khiến Office thật gọi tới máy khác ngay lúc mở: liên kết ngoài, trường lấy ảnh hay chữ ở xa, hàm và kết nối dữ liệu của Excel. */
export function reaches(f: OfficeFile): string[] {
  const out = f.outside.filter((r) => elsewhere(r.target)).map((r) => snippet(r.target, 60));
  for (const n of f.names) {
    if (/^word\/[^/]+\.xml$/i.test(n)) {
      const root = f.xml(n)!;
      const field = FIELD.exec([root.all("w:instrText").map((x) => x.text).join(""), ...root.all("w:fldSimple").map((x) => x.attr("w:instr") ?? "")].join("\n"));
      if (field) out.push(`the field ${snippet(field[0], 60)}`);
    } else if (/^xl\/(workbook|worksheets\/[^/]+)\.xml$/i.test(n)) {
      const call = f.xml(n)!.all("s:f", "s:definedName").find((x) => CALL.test(x.text));
      if (call) out.push(`the formula =${snippet(call.text, 60)}`);
    } else if (/^xl\/connections\.xml$/i.test(n)) out.push("its data connection");
  }
  return [...new Set(out)];
}

/**
 * Hồ sơ LibreOffice khoá sẵn: không lấy gì từ địa chỉ ghi trong tệp, không chạy macro. Bản 26.2 chạy ngầm vốn đã không lấy ảnh liên kết (đo 29/12/2026),
 * bản khác thì chưa thử, mà tệp cần soát hay là tệp nhận từ người lạ. Các khoá đó không chặn ảnh nằm trong mẩu HTML nhúng (đo 30/12/2026: người gửi tệp thấy được
 * lượt mở), nên mọi yêu cầu mạng còn bị dẫn vào cổng 9 của chính máy này, nơi không có ai nghe.
 */
const DEAD = ["HTTP", "HTTPS", "FTP"].flatMap((p) => [[`ooInet${p}ProxyName`, "127.0.0.1"], [`ooInet${p}ProxyPort`, "9"]]);
const lock = (path: string, items: string[][]): string => items.map(([k, v]) => `<item oor:path="/org.openoffice.${path}"><prop oor:name="${k}" oor:op="fuse"><value>${v}</value></prop></item>`).join("\n");
const LOCKED = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
${lock("Office.Common/Security/Scripting", [["BlockUntrustedRefererLinks", "true"], ["MacroSecurityLevel", "3"], ["DisableMacrosExecution", "true"]])}
${lock("Inet/Settings", [["ooInetProxyType", "2"], ["ooInetNoProxy", ""], ...DEAD])}
</oor:items>
`;

/** Một chỗ làm việc riêng cho mỗi lượt lệnh: hồ sơ LibreOffice riêng thì không đụng cửa sổ người dùng đang mở. */
export class Renderer {
  private readonly dir = mkdtempSync(join(tmpdir(), "design-kit-doc-"));
  private n = 0;
  /** Chương trình đang vẽ dở. */
  private busy: number | undefined;
  /** Ctrl+C thoát thẳng, không qua `finally`: bản sao của hợp đồng, công nợ từng nằm lại trong thư mục tạm (đo 30/12/2026). */
  private readonly quit = (): void => {
    this.halt();
    this.wipe(this.dir);
  };
  constructor(
    private readonly env: Env,
    private readonly soffice: string | undefined,
    readonly office: boolean,
  ) {
    watchStops();
    process.on("exit", this.quit);
  }

  get via(): string {
    return this.office ? "Microsoft Office" : "LibreOffice";
  }

  /** PDF của một tệp Office. Làm trên bản sao: tệp của người dùng không bị khoá, không bị ghi. */
  async pdf(bytes: Buffer, f: OfficeFile): Promise<Buffer> {
    // Word lấy ảnh liên kết ngay lúc mở (đo 29/12/2026), và bản sao ở đây không còn dấu "tải từ mạng" để Office mở nó ở chế độ được bảo vệ.
    const far = this.office ? reaches(f) : [];
    // Mẩu nhúng là một tệp trong tệp, viết bằng thứ tiếng mà kit không đọc: không biết nó trỏ đi đâu thì không mở bằng phần mềm nào.
    if (f.chunks.length) throw new RenderError(`not drawn: it imports another document (${places(f.chunks.map((c) => snippet(c, 40)), 2)}), and what that one links to would be fetched. Save the file in Word, then check again`);
    if (far.length) throw new RenderError(`not opened in Office, which would contact ${places(far, 2)} while opening it: leave out --office`);
    const kind = f.kind;
    const work = join(this.dir, String(++this.n));
    mkdirSync(work);
    const input = join(work, `in.${kind}`);
    const output = join(work, "in.pdf");
    writeFileSync(input, bytes);
    try {
      const said = this.office ? await this.withOffice(input, output, kind) : await this.withLibre(input, work);
      if (!existsSync(output)) throw new RenderError(`${this.via} made no PDF${said ? ` (${said})` : ""}`);
      return readFileSync(output);
    } finally {
      this.busy = undefined;
      this.wipe(work);
    }
  }

  /** Chưa xoá được (chương trình vừa đóng còn giữ tệp) thì lần dọn cuối xoá nốt. */
  private wipe(path: string): void {
    try {
      rmSync(path, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    } catch {
      /* dọn không được thì không che lỗi thật của lượt vẽ */
    }
  }

  /** Dừng việc đang vẽ dở. Với Office thật thì chỉ tắt đúng tiến trình mà kịch bản đã ghi lại là do nó mở. */
  private halt(): void {
    if (this.busy === undefined) return;
    killTree(this.busy);
    this.busy = undefined;
    if (this.office && existsSync(this.pids)) for (const p of readFileSync(this.pids, "utf8").match(/\d+/g) ?? []) killTree(Number(p));
  }

  private get pids(): string {
    return join(this.dir, `pid-${this.n}.txt`);
  }

  private async withLibre(input: string, work: string): Promise<string> {
    const profile = join(this.dir, "profile");
    if (!existsSync(profile)) {
      mkdirSync(join(profile, "user"), { recursive: true });
      writeFileSync(join(profile, "user", "registrymodifications.xcu"), LOCKED);
    }
    // Slide ẩn vẫn được mở ra lúc trình bày, nên cũng phải đo; mặc định LibreOffice bỏ nó khỏi PDF.
    const to = extname(input) === ".pptx" ? 'pdf:impress_pdf_Export:{"ExportHiddenSlides":{"type":"boolean","value":"true"}}' : "pdf";
    const args = [`-env:UserInstallation=${pathToFileURL(profile).href}`, "--headless", "--norestore", "--nologo", "--nodefault", "--nolockcheck", "--convert-to", to, "--outdir", work, input];
    // Tệp tạm của LibreOffice cũng chứa nội dung tài liệu: để chung một chỗ thì bị dừng giữa chừng vẫn dọn hết.
    // Bộ đổi viết bằng JavaScript nhận cùng đối số (LibreOffice dạng WebAssembly, bộ vẽ giả trong test) thì chạy bằng node.
    const js = /\.[cm]?js$/i.test(this.soffice!);
    let r;
    try {
      r = await run(js ? process.execPath : this.soffice!, js ? [this.soffice!, ...args] : args, { ...this.env, TEMP: this.dir, TMP: this.dir, TMPDIR: this.dir }, LIMIT_MS, (pid) => (this.busy = pid));
    } catch (e) {
      throw new RenderError(`LibreOffice does not start: ${(e as Error).message}`);
    }
    if (r.late) throw new RenderError(`LibreOffice took over ${LIMIT_MS / 1000} s`);
    return r.out.trim().split(/\r?\n/).filter((l) => /error/i.test(l)).at(-1)?.slice(0, 160) ?? "";
  }

  private async withOffice(input: string, output: string, kind: OfficeKind): Promise<string> {
    if (process.platform !== "win32") throw new RenderError("--office needs Windows with Microsoft Office installed");
    const script = join(this.dir, "office.ps1");
    if (!existsSync(script)) writeFileSync(script, OFFICE_PS1);
    const r = await run(windowsTool("WindowsPowerShell\\v1.0\\powershell.exe"), ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script, kind, input, output, this.pids], this.env, LIMIT_MS, (pid) => (this.busy = pid));
    if (r.late) {
      this.halt();
      throw new RenderError(`Office took over ${LIMIT_MS / 1000} s, perhaps showing a dialog`);
    }
    if (r.code !== 0) throw new RenderError(r.out.trim().split(/\r?\n/).at(-1)?.slice(0, 200) || "Office failed");
    return "";
  }

  close(): void {
    process.off("exit", this.quit);
    this.quit();
  }
}

/** Mở bằng Office thật, chỉ đọc, tắt macro, xuất PDF rồi đóng. Có cửa sổ Office của người dùng đang mở thì không đụng vào. */
const OFFICE_PS1 = `param([string]$Kind, [string]$In, [string]$Out, [string]$Pids)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$name = @{ docx = 'WINWORD'; pptx = 'POWERPNT'; xlsx = 'EXCEL' }[$Kind]
if (Get-Process $name -ErrorAction SilentlyContinue) { "$name is already open: close it, then run again"; exit 3 }
$app = $null
try {
  $app = New-Object -ComObject (@{ docx = 'Word.Application'; pptx = 'PowerPoint.Application'; xlsx = 'Excel.Application' }[$Kind])
  Get-Process $name -ErrorAction SilentlyContinue | ForEach-Object Id | Set-Content -Path $Pids
  $app.AutomationSecurity = 3
  if ($Kind -eq 'docx') {
    $app.DisplayAlerts = 0
    $d = $app.Documents.Open($In, $false, $true, $false)
    $d.ExportAsFixedFormat($Out, 17)
    $d.Close(0)
  } elseif ($Kind -eq 'pptx') {
    $d = $app.Presentations.Open($In, -1, 0, 0)
    $d.SaveAs($Out, 32)
    $d.Close()
  } else {
    $app.DisplayAlerts = $false
    $d = $app.Workbooks.Open($In, 0, $true)
    $d.ExportAsFixedFormat(0, $Out)
    $d.Close($false)
  }
} catch { ($_.Exception.Message -replace '\\s+', ' '); exit 4 }
finally {
  if ($app) { try { $app.Quit() } catch {}; [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) }
  [GC]::Collect(); [GC]::WaitForPendingFinalizers()
  Start-Sleep -Milliseconds 1500
  if (Test-Path $Pids) { Get-Content $Pids | ForEach-Object { Stop-Process -Id ([int]$_) -Force -ErrorAction SilentlyContinue } }
}
`;
