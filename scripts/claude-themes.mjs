#!/usr/bin/env node
// Đọc màu của các khoá theme (text, subtle, success…) từ bản Claude Code đã cài rồi ghi data/claude-themes.json.
// `design-kit check-mod` dùng bảng này để đo tương phản của chữ mod tô bằng khoá theme, ở theme tối và sáng.
//
//   node scripts/claude-themes.mjs [đường-dẫn-claude]   (mặc định: `claude` tìm trên PATH)
//
// Tới khoảng 2.1.332 tệp chạy còn chứa mã JS nên đọc thẳng được; từ 2.1.339 tên khoá và màu nằm ở hai kho chuỗi rời nhau.
// Vì vậy cho chính Claude Code vẽ: mở nó trong một terminal ảo với một mod tạm in mỗi khoá theme một nhãn, rồi đọc mã màu
// 24 bit đứng trước nhãn. Chạy với thư mục cấu hình tạm, khoá API giả và địa chỉ API không có ai nghe: không cần đăng
// nhập, không gọi model, không đụng cấu hình của người dùng. Terminal ảo: conhost --headless (Windows), script(1) (Linux, macOS).
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { clearTimeout, setTimeout } from "node:timers";
import { fileURLToPath } from "node:url";

const KEYS = [
  "text", "inverseText", "inactive", "subtle", "suggestion", "remember", "success", "error", "warning", "merged", "claude",
  "permission", "planMode", "autoAccept", "promptBorder", "bashBorder", "ide",
  "diffAdded", "diffRemoved", "diffAddedDimmed", "diffRemovedDimmed", "diffAddedWord", "diffRemovedWord",
];
const COLS = 220;
const ROWS = 50;
const LIMIT_MS = 60_000;
const win = process.platform === "win32";
const wait = (ms, value) => new Promise((done) => setTimeout(done, ms, value));

function findClaude() {
  const arg = process.argv[2];
  if (arg) return realpathSync(arg);
  const found = execFileSync(win ? "where" : "which", ["claude"], { encoding: "utf8" }).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // Cài qua npm trên Windows: `where` trả cả tệp sh không đuôi, CreateProcess không chạy được tệp đó.
  const first = win ? found.find((f) => /\.(exe|cmd)$/i.test(f)) : found[0];
  if (!first) throw new Error("claude not found on PATH; pass its path");
  return realpathSync(first);
}

/** Mod tạm: mỗi khoá theme một chữ `<khoá>` tô bằng chính khoá đó, ở thanh phía trên ô nhập. */
function writeMod(dir) {
  mkdirSync(join(dir, ".claude-plugin"), { recursive: true });
  mkdirSync(join(dir, "hooks"));
  writeFileSync(join(dir, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "dk-themes", version: "0.0.1", description: "Prints every theme key in its own color" }));
  writeFileSync(join(dir, "hooks", "hooks.json"), JSON.stringify({ modules: ["./register.tsx"] }));
  writeFileSync(join(dir, "hooks", "register.tsx"), `const KEYS = ${JSON.stringify(KEYS)}
export const register = (on: any) => {
  on('ui.render', { component: 'AbovePrompt' }, ($: any, e: any) => {
    const { Box, Text } = $.ui.resolve(e)
    const row = (from: number) => <Box key={'r' + from}>{KEYS.slice(from, from + 8).map((k) => <Text key={k} color={k}>{'<' + k + '>'}</Text>)}</Box>
    return <Box flexDirection="column">{[0, 8, 16].map(row)}</Box>
  })
}
`);
}

/** Màu đứng trước mỗi nhãn trong dòng byte của terminal. */
function readColors(stream) {
  const theme = {};
  let fg;
  // eslint-disable-next-line no-control-regex -- mã màu bắt đầu bằng ESC
  for (const [, sgr, key] of stream.matchAll(/\x1b\[([0-9;]*)m|<(\w+)>/g)) {
    if (key) {
      if (fg && KEYS.includes(key)) theme[key] = fg;
      continue;
    }
    const c = /(?:^|;)38;2;(\d+);(\d+);(\d+)/.exec(sgr);
    if (c) fg = `rgb(${c[1]},${c[2]},${c[3]})`;
    else if (/^0?$|(^|;)39(;|$)/.test(sgr)) fg = undefined;
  }
  return theme;
}

const quote = (s) => `'${s.replaceAll("'", "'\\''")}'`;
/** Lệnh mở `bin` trong một terminal ảo COLS × ROWS, đầu ra là dòng byte của terminal đó. */
function inTerminal(bin, args) {
  if (win) return ["conhost.exe", ["--headless", "--width", String(COLS), "--height", String(ROWS), "--", ...(/\.cmd$/i.test(bin) ? ["cmd.exe", "/d", "/c"] : []), bin, ...args]];
  const line = `stty cols ${COLS} rows ${ROWS}; exec ${[bin, ...args].map(quote).join(" ")}`;
  return process.platform === "darwin" ? ["script", ["-q", "/dev/null", "sh", "-c", line]] : ["script", ["-qec", line, "/dev/null"]];
}

/**
 * Ctrl+C hai lần như người dùng thoát, rồi mới dừng cứng. Chỉ dừng terminal ảo thì claude con chạy mồ côi: script(1) đặt nó ở
 * một phiên riêng, conhost thì cần dừng cả cây.
 */
async function quit(p) {
  const closed = p.exitCode !== null || p.signalCode !== null ? Promise.resolve(true) : new Promise((done) => p.once("close", () => done(true)));
  p.stdin.on("error", () => undefined);
  for (let i = 0; i < 20 && !(await Promise.race([closed, wait(150, false)])); i++) p.stdin.write("\x03");
  if (await Promise.race([closed, wait(0, false)])) return;
  if (win) spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { windowsHide: true });
  else p.kill("SIGKILL");
}

async function paint(bin, root, theme) {
  const cwd = join(root, "cwd");
  const cfg = join(root, `cfg-${theme}`);
  mkdirSync(cwd, { recursive: true });
  mkdirSync(cfg);
  const key = "design-kit-theme-reader-not-a-real-key";
  writeFileSync(join(cfg, "settings.json"), JSON.stringify({ theme }));
  // Bỏ màn chào, câu hỏi tin thư mục và câu hỏi dùng khoá API: không có ai ở đây để trả lời.
  writeFileSync(join(cfg, ".claude.json"), JSON.stringify({
    hasCompletedOnboarding: true, theme, customApiKeyResponses: { approved: [key.slice(-20)], rejected: [] },
    projects: { [cwd.replaceAll("\\", "/")]: { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true } },
  }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|ANTHROPIC|NO_COLOR)/i.test(k)));
  Object.assign(env, {
    CLAUDE_CONFIG_DIR: cfg, ANTHROPIC_API_KEY: key, ANTHROPIC_BASE_URL: "http://127.0.0.1:9", DISABLE_AUTOUPDATER: "1",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", COLORTERM: "truecolor", TERM: "xterm-256color", FORCE_COLOR: "3",
  });
  const p = spawn(...inTerminal(bin, ["--plugin-dir", join(root, "mod")]), { cwd, env, windowsHide: true });
  let out = "";
  let colors = {};
  try {
    await new Promise((done, fail) => {
      const timer = setTimeout(done, LIMIT_MS);
      const take = (d) => {
        out += d.toString("latin1");
        colors = readColors(out);
        if (KEYS.every((k) => colors[k])) {
          clearTimeout(timer);
          done();
        }
      };
      p.stdout.on("data", take);
      p.stderr.on("data", take);
      p.on("error", fail);
      p.on("close", () => { clearTimeout(timer); done(); });
    });
  } finally {
    await quit(p);
  }
  const missing = KEYS.filter((k) => !colors[k]);
  if (missing.length) {
    // eslint-disable-next-line no-control-regex -- bỏ mã điều khiển để đọc được chữ
    const seen = out.replace(/\x1b\[[0-9;?>]*[A-Za-z]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, " ").replace(/\s+/g, " ").trim().slice(-400);
    throw new Error(`${bin} did not paint ${missing.length} of ${KEYS.length} theme keys in the ${theme} theme (${missing.slice(0, 4).join(", ")}…); the terminal showed: ${seen || "nothing"}`);
  }
  return Object.fromEntries(KEYS.map((k) => [k, colors[k]]));
}

const bin = findClaude();
const version = execFileSync(win && /\.cmd$/i.test(bin) ? `"${bin}" --version` : bin, win && /\.cmd$/i.test(bin) ? [] : ["--version"], { encoding: "utf8", shell: win && /\.cmd$/i.test(bin) }).trim().split(/\s/)[0];
const root = realpathSync(mkdtempSync(join(tmpdir(), "dk-themes-")));
try {
  writeMod(join(root, "mod"));
  const dark = await paint(bin, root, "dark");
  const light = await paint(bin, root, "light");
  if (dark.text === light.text) throw new Error("the dark and the light theme came back alike: the theme setting was not read");
  const out = { source: `Claude Code ${version}: the default dark and light themes, as it paints them (scripts/claude-themes.mjs)`, dark, light };
  const file = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "claude-themes.json");
  writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
  console.log(`wrote ${file} from Claude Code ${version}`);
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
