#!/usr/bin/env node
// Hook của plugin design-kit (không phụ thuộc gói nào, Node ≥ 18).
//
// PostToolUse (Write|Edit|MultiEdit): AI vừa ghi một tệp giao diện ⇒ nhắc bản đồ tác vụ + dẫn đường như game
//   + chạy cổng. Mỗi phiên nhắc lần đầu, sau đó tối đa 15 phút một lần (không thành tiếng ồn).
// Stop: phiên đã sửa giao diện mà sau lần sửa chưa chạy `design-kit check` trên trang đó ⇒ chặn một lần, nêu tệp.
//   Hai cách thấy lần sửa: lệnh Write/Edit trong transcript, và tệp giao diện git thấy đã đổi, sửa sau khi phiên bắt
//   đầu (sửa qua Bash, PowerShell, công cụ MCP: trước 15/11/2026 hook bỏ sót hết). Mỗi lần sửa của một tệp chỉ bị chặn một
//   lần: AI có thể trả lời lý do không kiểm (không chạm giao diện, tệp do phiên khác sửa) rồi dừng. Tệp không còn
//   tồn tại (đã xoá, đã đổi tên) thì bỏ qua. Lần kiểm của subagent cũng tính; lệnh kiểm chưa chạy được thì không.
// Hình (`.svg`, `.png`, `.jpg`, `.webp`, `.avif`, `.ico` có tên tệp hay thư mục chứa nó là logo, icon, favicon, brand,
//   ký hiệu, minh hoạ…): hai sự kiện trên nhắc và đòi `design-kit check-image` trên tệp hay thư mục chứa nó.
// Mod Claude Code (`.tsx`/`.jsx` trong `hooks/` của một plugin có `hooks/hooks.json`) vẽ bằng `ui.render` trong
//   terminal hay app desktop, không có trang HTML để `design-kit check`: hai sự kiện trên nhắc và đòi
//   `claude plugin test` (hoặc `tools/check.sh` của repo chứa mod) thay cho cổng.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const UI = /\.(html?|tsx|jsx|vue|svelte|astro|css|scss)$/i;
// Không phải giao diện người dùng: thư viện, bản build, ảnh chụp của cổng, fixture test (trang hỏng có chủ ý, kiểm
// qua bộ test), thư mục nháp của phiên Claude Code (scratchpad).
const SKIP = /(^|[\\/])(node_modules|dist|build|\.design-kit|coverage|fixtures|__fixtures__|scratchpad)[\\/]|\.(test|spec|stories)\.[jt]sx?$/i;
const MOD_UI = /\.[jt]sx$/i;
const EVERY_MS = 15 * 60 * 1000;
// hooks.json cho hook 10 s; quá thì Claude Code dừng nó và hiện lỗi. Tự dừng trước mốc đó, im lặng.
const LIMIT_MS = 8000;
// Hình (logo, icon, ký hiệu, minh hoạ): kiểm bằng `design-kit check-image`. Chỉ xét tên tệp và thư mục chứa nó, không
// xét cả đường dẫn: repo tên "brand-site" thì mọi ảnh trong đó sẽ thành logo.
const IMG = /\.(svg|png|jpe?g|webp|avif|ico)$/i;
const IMG_HINT = /logo|icon|favicon|brand|glyph|symbol|bieu-tuong|ky-hieu|apple-touch|maskable|illus|minh-hoa/i;

// Lưới cuối: đường dẫn transcript là thư mục, tệp quá lớn, đĩa đầy… thì im lặng, không hiện lỗi ở mỗi lần dừng (22/12/2026).
process.on("uncaughtException", () => process.exit(0));

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}") ?? {};
} catch {
  process.exit(0); // không đọc được thì im lặng: hook không được làm hỏng phiên
}
const session = String(input.session_id ?? "khong-ro").replace(/[^\w-]/g, "");
const stateDir = join(tmpdir(), "design-kit-hook");
const stateFile = join(stateDir, `${session}.json`);
const load = () => { try { return JSON.parse(readFileSync(stateFile, "utf8")) ?? {}; } catch { return {}; } };
const save = (s) => { try { mkdirSync(stateDir, { recursive: true }); writeFileSync(stateFile, JSON.stringify(s)); return true; } catch { return false; } };
/**
 * Tệp nằm trong phần bỏ qua (node_modules, dist, fixtures…). Tệp trong thư mục của phiên: xét đường dẫn tương đối,
 * để dự án nằm trong thư mục tên `build` hay `dist` (D:\build\shop\index.html) không bị bỏ qua cả dự án như trước
 * 19/11/2026. Tệp ngoài thư mục đó (scratchpad của phiên): xét cả đường dẫn.
 */
const skipped = (f) => {
  const cwd = typeof input.cwd === "string" && input.cwd ? input.cwd : process.cwd();
  const abs = resolve(cwd, f);
  // Gốc so: repo git gần nhất chứa tệp (cwd của phiên có thể nằm sâu trong test/fixtures), không có thì cwd.
  let base = cwd;
  for (let d = dirname(abs); ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) { base = d; break; }
    if (dirname(d) === d) break;
  }
  const rel = relative(base, abs);
  return SKIP.test(rel && !rel.startsWith("..") && !isAbsolute(rel) ? rel : abs);
};
const isUi = (f) => typeof f === "string" && UI.test(f) && !skipped(f);
const isImg = (f) => typeof f === "string" && IMG.test(f) && !skipped(f) && (IMG_HINT.test(basename(f)) || IMG_HINT.test(basename(dirname(f))));

/** Đường dẫn để hiện cho AI: tương đối với cwd nếu nằm trong (cwd chính nó là "."), không thì tuyệt đối; gạch xuôi. */
function show(p, cwd) {
  if (!cwd) return p.replace(/\\/g, "/");
  const abs = resolve(cwd, p);
  const rel = relative(cwd, abs);
  if (rel === "") return ".";
  return (!rel.startsWith("..") && !isAbsolute(rel) ? rel : abs).replace(/\\/g, "/");
}

/** Đường dẫn trong câu lệnh gợi ý: có dấu cách hay ký tự của shell thì bọc nháy, không thì chép ra chạy là hỏng (25/11/2026). */
const arg = (p, cwd) => {
  const s = show(p, cwd);
  return /[\s()&;'$`,!]/.test(s) ? `"${s}"` : s;
};

/** Thư mục cha gần nhất có `tools/check.sh` (kiểm cả repo), dừng ở gốc repo git. */
function repoCheck(dir) {
  for (let d = dir; ; d = dirname(d)) {
    const sh = join(d, "tools", "check.sh");
    if (existsSync(sh)) return sh;
    if (existsSync(join(d, ".git")) || dirname(d) === d) return undefined;
  }
}

/**
 * Mod Claude Code mà tệp này là mã giao diện, hoặc undefined. Đi ngược thư mục cha tới plugin gần nhất (thư mục có
 * `.claude-plugin/plugin.json` và `hooks/hooks.json`); tệp `.tsx`/`.jsx` nằm trong `hooks/` của nó là giao diện vẽ
 * bằng `ui.render`, kiểm bằng `claude plugin test`. Tệp ngoài `hooks/` (trang web plugin mang theo, khối mẫu của chính
 * design-kit) vẫn là giao diện web. `check`: `tools/check.sh` của repo chứa mod, nếu có.
 */
function modOf(file, cwd) {
  if (typeof file !== "string" || !MOD_UI.test(file)) return undefined;
  const abs = resolve(cwd || ".", file);
  for (let d = dirname(abs); dirname(d) !== d; d = dirname(d)) {
    if (!existsSync(join(d, ".claude-plugin", "plugin.json")) || !existsSync(join(d, "hooks", "hooks.json"))) continue;
    const rel = relative(join(d, "hooks"), abs);
    return rel && !rel.startsWith("..") && !isAbsolute(rel) ? { root: d, check: repoCheck(d) } : undefined;
  }
  return undefined;
}

if (input.hook_event_name === "PostToolUse") {
  const file = input.tool_input?.file_path;
  // Nhịp 15 phút tính riêng từng subagent: chúng không thấy lời nhắc của nhau hay của phiên chính (22/12/2026).
  const who = typeof input.agent_id === "string" && input.agent_id ? `:${input.agent_id}` : "";
  const cwd = typeof input.cwd === "string" ? input.cwd : "";
  if (isImg(file)) {
    // Hình nhắc theo nhịp riêng: sửa logo không nuốt lời nhắc cho trang web sửa ngay sau đó.
    const s = load();
    const now = Date.now();
    const key = `lastRemindImg${who}`;
    if (s[key] && now - s[key] < EVERY_MS) process.exit(0);
    save({ ...s, [key]: now });
    const msg = [
      `design-kit: vừa sửa hình ${basename(file)} (logo, icon, ký hiệu hay minh hoạ). Trước khi báo xong:`,
      `1. Chạy \`design-kit check-image ${arg(file, cwd)} --strict\` (bộ icon: chạy trên cả thư mục để so với nhau).`,
      "2. Mở tờ soát trong .design-kit/shots/images và tự xem: nhận ra được ở 16 px không, bản một màu và bản đảo trên nền tối, icon có lệch khỏi bộ không.",
      "3. Logo, icon giao diện nên là SVG: chữ chuyển thành nét, có viewBox, không script; icon một màu dùng currentColor.",
    ].join("\n");
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: msg } }));
    process.exit(0);
  }
  if (!isUi(file)) process.exit(0);
  const mod = modOf(file, cwd);
  // Mod và trang web nhắc riêng nhịp: sửa mod không nuốt lời nhắc cho trang web sửa ngay sau đó.
  const key = `${mod ? "lastRemindMod" : "lastRemind"}${who}`;
  const s = load();
  const now = Date.now();
  if (s[key] && now - s[key] < EVERY_MS) process.exit(0);
  save({ ...s, [key]: now });
  let msg;
  if (mod) {
    const dir = arg(mod.root, cwd);
    const repo = mod.check ? ` (hoặc \`bash ${arg(mod.check, cwd)}\` kiểm cả repo)` : "";
    msg = [
      `design-kit: vừa sửa ${basename(file)}, giao diện của mod Claude Code ${dir} (vẽ bằng ui.render trong terminal và app desktop, không có trang HTML nên không chạy \`design-kit check\`). Trước khi báo xong:`,
      `1. Chạy \`claude plugin validate ${dir}\` và \`claude plugin test ${dir}\`${repo}.`,
      "2. Xem cây vẽ trong test: `$.ui.mount(...)` rồi `ui.drawn()`; khẳng định chữ, thứ tự, trạng thái trống và lỗi, chữ dài ở khung hẹp. Thêm test khi thêm khung hay trạng thái mới.",
      "3. Bản đồ tác vụ chỉ cần khi thêm màn hay khung mới có thao tác (nút, lệnh, ô nhập): việc chính, chỗ người dùng lần đầu dễ lúng túng, mẫu dẫn đường cho từng chỗ. Không dùng tour mở đầu.",
    ].join("\n");
  } else {
    const gate = /\.html?$/i.test(file)
      ? `2. Chạy \`design-kit check ${arg(file, cwd)} --strict\``
      : "2. Chạy `design-kit check <trang .html, URL dev server hoặc dist/*.html hiển thị tệp này> --strict` (không kiểm thẳng tệp nguồn)";
    msg = [
      `design-kit: vừa sửa tệp giao diện ${basename(file)}. Trước khi báo xong:`,
      "1. Bản đồ tác vụ: việc chính của người dùng, chỗ người dùng lần đầu dễ lúng túng, và mẫu dẫn đường cho từng chỗ (làm từng bước có tên bước kế, danh sách \"Bắt đầu\", mẹo đúng lúc cạnh điều khiển, màn trống chỉ việc làm tiếp, Hoàn tác). Không dùng tour mở đầu.",
      `${gate}; trạng thái sau thao tác (lỗi form, bước 2, menu mở) ghi vào <trang>.steps.json.`,
      "3. Mở ảnh chụp trong .design-kit/shots và tự duyệt trước khi đưa chủ xem. Chi tiết: skill design-kit.",
    ].join("\n");
  }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: msg } }));
  process.exit(0);
}

/** Đường dẫn để so: tuyệt đối, gạch xuôi, chữ thường (Windows không phân biệt hoa thường). */
const norm = (p) => p.replace(/\\/g, "/").toLowerCase();

// `check` đứng riêng: `\b` sau "check" cũng khớp "check-image" và "check-mod" (dấu gạch không phải chữ), nên một lần
// chấm hình từng được tính như đã chạy cổng trang.
// Lệnh phải ĐƯỢC CHẠY: đứng đầu một đoạn lệnh (đầu dòng, sau ; & | ( hay `time`), có thể qua npx hay node <đường dẫn>.
// Trước 19/11/2026 chỉ cần chuỗi xuất hiện, nên `grep "design-kit check" README.md` hay một lời commit nhắc lệnh cũng
// được tính là đã chạy cổng.
// Đầu đoạn lệnh có thể kèm: !, gán biến PowerShell ($ra =), env và biến môi trường (FORCE_COLOR=0), timeout/nice, cmd /c;
// trước design-kit còn có npx/npm exec/pnpm exec/yarn/bunx (kèm cờ, `--`, `@phiên-bản`), node (kèm cờ), đường dẫn tới
// design-kit(.js/.cmd), kể cả trong nháy có dấu cách.
// `xargs`, `find -exec` và `xvfb-run` (CI không màn hình) cũng chạy lệnh đứng sau chúng (22/12/2026).
const FEED = String.raw`(?:xargs|xvfb-run)\s+(?:-\S+\s+(?:(?:\d+|\{\}|Q+)\s+)?)*`;
const START = String.raw`(?:^|[;&|({\n]|\b(?:do|then|else|time|if|elif|while|until)\b|\s-exec(?:dir)?\b)\s*(?:!\s+)?(?:\$\w+\s*=\s*)?(?:env\s+(?:[^\s;&|]+\s+){0,8}?)?(?:\w+=\S*\s+)*(?:(?:timeout|nice)\s+\S+\s+|${FEED})?(?:cmd(?:\.exe)?\s+\/c\s+)?`;
const RUN_AT = `${START}${String.raw`(?:(?:npx|bunx|yarn|pnpm\s+exec|npm\s+exec)\s+(?:-\S+\s+)*(?:--\s+)?)?(?:node(?:\.exe)?\s+(?:-\S+\s+)*)?(?:"[^"]*[\\/]|'[^']*[\\/]|[^\s"';&|]*[\\/])?design-kit(?:@[^\s"']+)?(?:\.js|\.mjs|\.cmd)?["']?\s+`}`;
const GATE = new RegExp(`${RUN_AT}check(?![\\w-])`, "g");
const IMG_GATE = new RegExp(`${RUN_AT}check-image\\b`, "g");
// Cổng mod của chính design-kit cũng chạy `claude plugin test` trên mod (kèm phép đo), nên tính như lệnh đó.
const MOD_GATE = new RegExp(`${RUN_AT}check-mod\\b`, "g");
// Hai lệnh này cũng phải đứng đầu đoạn lệnh: trước 25/11/2026 so chuỗi thô, nên lời commit hay grep nhắc tới lệnh là xoá nợ kiểm.
const PLUGIN_TEST = new RegExp(`${START}${String.raw`(?:[^\s"';&|]*[\\/])?claude(?:\.exe|\.cmd)?\s+plugin\s+test\b`}`, "g");
const REPO_CHECK = new RegExp(`${START}${String.raw`(?:(?:ba)?sh\s+|\.\/)(?:"[^"]*|'[^']*|[^\s"';&|]*)tools[\\/]check\.sh\b`}`, "g");
/** Dòng lệnh nối bằng `\` (hay dấu huyền của PowerShell) cuối dòng thành một dòng; `$(pwd)` viết thành `${PWD}`. Giữ nguyên độ dài. */
const joinLines = (cmd) => cmd.replace(/(?<=\s)[\\`]\r?\n/g, (m) => " ".repeat(m.length)).replace(/\$\(pwd\)/gi, () => "${PWD}");
/** Chuỗi trong nháy là đường dẫn tới design-kit hay tools/check.sh: tên lệnh, không phải chữ. */
const TOOL_PATH = /design-kit(?:\.js|\.mjs|\.cmd)?["']$|^["'][^\s;&|()]*tools[\\/]check\.sh["']$/;
/**
 * Phần lệnh thật sự chạy: che thân heredoc, chú thích và chuỗi trong nháy (trừ TOOL_PATH), để lời commit hay
 * `echo "…; design-kit check a.html"` không được tính là đã chạy cổng (reviewer 19/11/2026). Che mà giữ độ dài: vị trí tìm
 * thấy ở đây dùng được trên lệnh gốc, nơi đối số trong nháy còn nguyên.
 * Đi một lượt từ trái sang: dấu ' trong chú thích ("page's") không mở chuỗi, và `$(…)` trong nháy kép là lệnh thật. Trước
 * 22/12/2026 hai regex thay nhau che, nên hai kiểu viết đó nuốt mất lần chạy cổng.
 */
function mask(text) {
  const s = text.replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2\b/g, (m) => "<<".padEnd(m.length, "H"));
  const out = [];
  const open = []; // mỗi nháy kép đang mở: { from, at, depth }
  const mark = /\$\(|["'#()]/g;
  let code = true; // đang ở phần lệnh, không phải trong nháy kép
  let depth = 0; // ngoặc đang mở của phần lệnh hiện tại
  let i = 0;
  const put = (to, hide) => { out.push(hide ? "Q".repeat(to - i) : s.slice(i, to)); i = to; };
  while (i < s.length) {
    mark.lastIndex = i;
    const m = mark.exec(s);
    const p = m ? m.index : s.length;
    put(p, !code);
    if (!m) break;
    const c = m[0];
    if (!code) {
      if (c === '"') {
        const q = open.pop();
        put(p + 1, true);
        if (TOOL_PATH.test(s.slice(q.from, i))) out.splice(q.at, Infinity, s.slice(q.from, i));
        [code, depth] = [true, q.depth];
      } else if (c === "$(" && s[p - 1] !== "\\") {
        put(p + 2);
        [code, depth] = [true, 0];
      } else put(p + c.length, true);
    } else if (c === '"') {
      open.push({ from: p, at: out.length, depth });
      put(p + 1, true);
      code = false;
    } else if (c === "'") {
      const e = s.indexOf("'", p + 1) + 1;
      put(e || p + 1, e > 0 && !TOOL_PATH.test(s.slice(p, e)));
    } else if (c === "#" && (p === 0 || /[\s;]/.test(s[p - 1]))) {
      const e = s.indexOf("\n", p);
      put(p + 1);
      put(e < 0 ? s.length : e, true);
    } else {
      put(p + c.length);
      if (c === ")" && depth === 0 && open.length) code = false; // hết `$(…)`, về lại nháy kép chứa nó
      else if (c !== "#") depth += c === ")" ? -1 : 1;
    }
  }
  // Nháy không đóng: để nguyên phần từ đó, không đoán.
  if (open.length) out.splice(open[0].at, Infinity, s.slice(open[0].from));
  return out.join("");
}
/**
 * Tách từ của một đoạn lệnh; đường dẫn trong nháy (có dấu cách) là một từ, `du\ an/a.html` của Bash cũng vậy. Gạch ngược rồi tới
 * cờ (`.\web\ --strict`) là đường dẫn Windows, không phải dấu cách được thoát.
 */
const words = (s) => [...s.matchAll(/"([^"]*)"|'([^']*)'|((?:\\(?:[()]| (?!-))|[^\s;&|()])+)/g)].map((m) => m[1] ?? m[2] ?? (m[3] ?? "").replace(/\\([ ()])/g, "$1"));
// Cờ có giá trị của check, check-image, check-mod: giá trị đứng sau nó không phải trang.
const VALUE_FLAG = /^--(query|steps|viewports|profile|engine|touch|schemes|shots|focus|jobs|waivers|recheck|limit|fields|kind|display|bg|min-score|widths|surfaces|languages|pane-id|term-bg)$/;
/**
 * Mọi lượt chạy thật của một lệnh trong chuỗi lệnh: {args, before, text, fed, toFile}. `args`: đối số không phải cờ, không phải giá trị cờ hay đích
 * chuyển hướng, chỉ tới dấu ngắt lệnh kế hay chú thích `#`. `before`: phần đứng trước, để đọc cd. `fed`: danh sách trang tới từ xargs hay find. `toFile`: đầu ra
 * ghi vào tệp, nên kết quả của lệnh không nói gì về nó. Lượt chỉ in trợ giúp (--help) không tính.
 */
const runCache = new Map(); // re → Map(lệnh → lượt): mỗi trang đã sửa hỏi lại cùng các lệnh
function runsOf(re, cmd) {
  if (!runCache.has(re)) runCache.set(re, new Map());
  const known = runCache.get(re);
  if (!known.has(cmd)) known.set(cmd, findRuns(re, cmd));
  return known.get(cmd);
}
function findRuns(re, cmd) {
  if (!/design-kit|claude|check\.sh/.test(cmd)) return [];
  const text = joinLines(cmd);
  const masked = mask(text);
  return [...masked.matchAll(re)].flatMap((m) => {
    const from = m.index + m[0].length;
    const len = masked.slice(from).search(/[;|\r\n]|(?<!\\)\)|(?<![<>])&(?!>)|(?<=\s)#/);
    const toks = words(text.slice(from, len < 0 ? undefined : from + len));
    if (toks.some((t) => t === "-h" || t === "--help")) return [];
    const args = toks.filter((t, i) => t && !t.startsWith("-") && !/^\d*[<>]/.test(t) && !/^\d*[<>]+$/.test(toks[i - 1] ?? "") && !VALUE_FLAG.test(toks[i - 1] ?? ""));
    const fed = /\bxargs\s|-exec(?:dir)?\s/.test(m[0]);
    const toFile = /(?:^|\D)1?>(?!&)/.test(masked.slice(from, len < 0 ? undefined : from + len));
    return [{ args, before: text.slice(0, from), text, fed, toFile }];
  });
}
/** Lệnh có thể là một lần kiểm: cổng design-kit, chấm hình, cổng mod, `claude plugin test`, hoặc `tools/check.sh` của repo chứa mod. */
const checkRuns = (cmd) => [GATE, IMG_GATE, MOD_GATE, PLUGIN_TEST, REPO_CHECK].flatMap((re) => runsOf(re, cmd));
const isCheck = (cmd) => checkRuns(cmd).length > 0;

/**
 * Lệnh gọi cổng qua script của dự án (`npm run gate`, `bash scripts/kiem.sh web/index.html`) viết thành lệnh thật nằm trong
 * package.json hay tệp .sh, kèm đối số của người gọi. Rỗng khi không có script nào nhắc tới cổng. Trước 22/12/2026 hook chặn oan.
 */
const SCRIPT = new RegExp(`${START}${String.raw`(?:(?:npm|pnpm|yarn|bun)\s+(?:run(?:-script)?\s+)?([\w:.-]+)|(?:(?:ba|z)?sh\s+)?([^\s;&|()"'$]+\.sh))(?=[\s;&|)]|$)([^;&|)\n]*)`}`, "g");
const smalls = new Map(); // tệp → nội dung (rỗng: không có, hay quá lớn để là script gọi cổng)
function readSmall(f) {
  if (!smalls.has(f)) {
    let body = "";
    try { if (statSync(f).size < 65536) body = readFileSync(f, "utf8"); } catch { /* không có tệp */ }
    smalls.set(f, body);
  }
  return smalls.get(f);
}
const packages = new Map(); // thư mục → { dir, scripts }: package.json gần nhất, chỉ các script nhắc tới cổng
function gateScripts(from) {
  if (!packages.has(from)) {
    let dir = from;
    while (!exists(join(dir, "package.json")) && dirname(dir) !== dir) dir = dirname(dir);
    let all = {};
    try { all = JSON.parse(readSmall(join(dir, "package.json")))?.scripts ?? {}; } catch { /* không có package.json, hay JSON hỏng */ }
    packages.set(from, { dir, scripts: new Map(Object.entries(all).filter(([, v]) => typeof v === "string" && /design-kit|claude|check\.sh/.test(v))) });
  }
  return packages.get(from);
}
function viaScript(cmd, cwd) {
  const sh = cmd.includes(".sh");
  if (!sh && !/\b(?:npm|pnpm|yarn|bun)\s/.test(cmd)) return "";
  // Phiên dài gọi npm hàng nghìn lần: dự án không có script gọi cổng thì khỏi tách lệnh.
  if (!sh && !/\b(?:cd|pushd|Set-Location|Push-Location)\b/i.test(cmd) && !gateScripts(cwd).scripts.size) return "";
  const text = joinLines(cmd);
  return [...mask(text).matchAll(SCRIPT)].flatMap((m) => {
    const end = m.index + m[0].length;
    const base = cdDirs(text.slice(0, end), cwd).at(-1) ?? cwd;
    const rest = text.slice(end - m[3].length, end).replace(/^\s*--(?=\s)/, "");
    if (m[2]) {
      const body = readSmall(resolve(base, unshell(m[2])));
      return /design-kit|claude/.test(body) ? [`cd "${base}"; chay() {\n${body}\n}; chay ${rest}`] : [];
    }
    const { dir, scripts } = gateScripts(base);
    return scripts.has(m[1]) ? [`cd "${dir}"; ${scripts.get(m[1])} ${rest}`] : [];
  }).join("\n");
}

/** Shell không tìm thấy công cụ (Bash, PowerShell, cmd, npm, node). */
const NO_TOOL = /(?:design-kit|claude)(?:\.\w+)?["']?\s*:\s*(?:command )?not found|'(?:design-kit|claude)[^'\n]*' is not recognized|npm (?:error|ERR!) 404[^\n]*design-kit|Cannot find module '[^'\n]*design-kit[^'\n]*'/i;
/**
 * Lệnh kiểm này chưa đo gì: harness, hook hay người dùng không cho chạy, thiếu công cụ, hết giờ, hoặc cổng dừng ở lỗi của chính nó
 * (sai cờ, không có trình duyệt, trang không mở được). Cổng chạy xong mà báo lỗi cứng thì vẫn là đã kiểm. Trước 22/12/2026 cài plugin mà
 * thiếu CLI là đủ để hook im. Không chắc thì tính là đã kiểm: chặn oan làm người ta tắt hook.
 */
function neverRan(cmd, name, text, isError) {
  if (/^status: /m.test(text)) return false;
  // Lệnh đã chạy mà hỏng thì Claude Code luôn mở đầu bằng "Exit code N"; mọi câu khác (bị từ chối, hook chặn, ngắt giữa chừng) là chưa chạy.
  if (isError && /^(?:Bash|PowerShell)$/.test(name) && !/^\s*Exit code \d/.test(text)) return true;
  if (NO_TOOL.test(text)) return true;
  if (checkRuns(cmd).some((r) => r.toFile)) return false;
  return (isError && /timed out after/i.test(text)) || /^error: .*\r?\ncode: (?!GATE_FAILED)[A-Z_]+\s*$/m.test(text);
}

/** Mẫu tên tệp (*, **, ?, {a,b}, [..]) của shell → regex trên đường dẫn đã chuẩn hoá. */
const globRe = (p) => {
  const esc = (s) => s.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  return new RegExp(`^${p.replace(/\*\*\/|\*+|\?|\{[^{}]+\}|\[[^\]]+\]|[^\w/]/g, (c) => {
    if (c === "**/") return "(?:.*/)?";
    if (c[0] === "*") return c.length > 1 ? ".*" : "[^/]*";
    if (c === "?" || (c[0] === "[" && c.length > 1)) return "[^/]";
    if (c[0] === "{" && c.length > 1) return `(?:${c.slice(1, -1).split(",").map(esc).join("|")})`;
    return esc(c);
  })}$`);
};
const seen = new Map(); // existsSync nhớ kết quả: hook có 10 s, phiên nặng hỏi hàng trăm nghìn lần (25/11/2026)
const exists = (p) => {
  if (!seen.has(p)) seen.set(p, existsSync(p));
  return seen.get(p);
};
/** Biến gán chuỗi thường ngay trong phần lệnh đứng trước: `DIR=khac`, `$d = "khac"`; lần gán cuối thắng. */
const ASSIGN = /(?:^|[\s;&|({])\$?(\w+)\s*=\s*("[^"$`]*"|'[^']*'|[^\s;&|$`"'()]+)(?=[\s;&|)]|$)/g;
const VAR = /\$\{[^}]*\}|\$\([^)]*\)|\$[\w.:]+|\$[@*]|%\w+%/g;

/**
 * Lượt chạy nêu tệp này: một đối số trỏ đúng tệp hay thư mục chứa nó (tuyệt đối, hoặc tương đối với cwd hay thư mục `cd` đứng
 * trước), hoặc một mẫu *.html khớp nó. Trước 19/11/2026 hàm so chuỗi con, nên kiểm `old/footer-logo.svg` được tính là đã kiểm
 * `brand/logo.svg`; trước 25/11/2026 hàm quét mọi từ của cả lệnh, nên `cd app` hay `--shots app` được tính là đã kiểm cả app/.
 */
function names(run, file, cwd) {
  const f = norm(file);
  const d = norm(dirname(file));
  const base = norm(basename(file));
  // Thư mục gần lệnh nhất trước. Nhóm (cd …; …) đã đóng không đổi thư mục của lệnh đứng sau nó.
  // Tính một lần mỗi lượt chạy: cùng lượt được hỏi cho mọi trang đã sửa, mọi đối số.
  if (run.ctx?.cwd !== cwd) {
    const before = run.before.replace(/\(\s*(?:cd|pushd|Set-Location|Push-Location)\s[^()]*\)/gi, " ");
    const vars = new Map([...before.matchAll(ASSIGN)].map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]));
    const around = (s) => [...new Set(words(s.replace(CD, " ")).filter((w) => !onlyVar(w)).map((w) => w.replace(/^\$?\w+=["']?/, "")))];
    run.ctx = {
      cwd,
      bases: [...new Set([cwd, ...cdDirs(before, cwd)].reverse())],
      lost: CD_VAR.test(before), // cd vào thư mục nằm trong biến: không biết đang ở đâu
      vars,
      args: [...new Set(run.args)],
      before: run.args.some(onlyVar) ? around(before) : [],
      text: run.args.some((t) => /^\$[\d@*]/.test(t)) ? around(run.text) : [],
    };
  }
  const { bases, lost, vars } = run.ctx;
  const at = (b, p) => norm(resolve(b, p)).replace(/\/+$/, "");
  const hit = (word) => {
    const t = unshell(word).replace(/^\$(?:\{PWD\}|PWD\b)(?=[\\/]|$)/i, ".").replace(/\$(?:\{(\w+)\}|(\w+))/g, (m, a, b) => vars.get(a ?? b) ?? m)
      .replace(/\\/g, "/"); // đường dẫn kiểu Windows của lệnh PowerShell: Linux không coi "\" là dấu phân cách
    if (!t) return false;
    // Biến không ánh xạ được: phần còn lại phải khớp đuôi đường dẫn (`$ROOT/app/index.html`).
    if (t.search(VAR) >= 0) {
      const re = globRe(`**/${norm(t.replace(VAR, "**")).replace(/^(\*\*\/?)+/, "").replace(/\/+$/, "")}`);
      return re.test(f) || re.test(d);
    }
    // Chỗ gần nhất có tệp hay thư mục ấy là chỗ lệnh đọc: `cd khac && … check index.html` không phủ `app/index.html`.
    const b = bases.find((x) => exists(resolve(x, t)));
    if (b !== undefined && !lost) return at(b, t) === f || at(b, t) === d;
    if (lost && (at(cwd, t) === f || at(cwd, t) === d || f.endsWith(`/${norm(t).replace(/^\.\//, "")}`))) return true;
    const g = /[*?]|\{[^{}]+\}|\[[^\]]+\]/.exec(t);
    if (g) {
      const stem = t.slice(0, g.index).replace(/[^\\/]*$/, "");
      const gb = bases.find((x) => exists(resolve(x, stem || ".")));
      if (gb === undefined) return false;
      const re = globRe(`${at(gb, stem || ".")}/${norm(t.slice(stem.length)).replace(/\/+$/, "")}`);
      return re.test(f) || re.test(d);
    }
    return !/[\\/]/.test(t) && norm(t) === base;
  };
  return run.ctx.args.some((t) => hit(t) || (onlyVar(t) && (/^\$[\d@*]/.test(t) ? run.ctx.text : run.ctx.before).some(hit)));
}
/** Từ chỉ gồm biến: giá trị của `"$f"` (vòng lặp, phép gán) nằm ở phần lệnh đứng trước, của `"$@"` (hàm bọc) ở chỗ gọi hàm. */
const onlyVar = (t) => t !== "" && t.replace(VAR, "") === "";
/** Lượt chạy mở một URL (kể cả qua biến gán ngay trước đó). */
const opensUrl = (run) => run.args.some((t) => /^https?:\/\//.test(t) || (onlyVar(t) && /https?:\/\//.test(run.before)));

const CD_AT = String.raw`(?:^|[;&|(\n]\s*)(?:cd|pushd|Set-Location|Push-Location)\s+(?:-\w+\s+)*`;
const CD = new RegExp(`${CD_AT}("[^"]*"|'[^']*'|[^\\s;&|)]+)`, "gi");
const CD_VAR = new RegExp(`${CD_AT}[^;&|\\n]*[$%~]`, "i");
/** Các thư mục mà lệnh `cd` (hay Set-Location…) trong lệnh chuyển tới, nối tiếp nhau từ cwd. */
function cdDirs(cmd, cwd) {
  const out = [];
  let base = cwd;
  for (const cd of cmd.matchAll(CD)) {
    base = resolve(base, unshell(cd[1]));
    out.push(base);
  }
  return out;
}

/** Bỏ dấu nháy; trên Windows đổi đường dẫn Git Bash `/d/code/…` thành `d:/code/…`. */
function unshell(t) {
  const p = t.replace(/^["']|["']$/g, "");
  return process.platform === "win32" ? p.replace(/^\/([a-z])(?=\/|$)/i, "$1:") : p;
}

/**
 * Lệnh có kiểm mod này không: chạy `tools/check.sh` của repo chứa mod, hoặc `claude plugin test` trên thư mục mod hay
 * một thư mục cha của nó (lệnh chạy mọi *.test.ts(x) bên dưới thư mục nêu). Không nêu thư mục là thư mục hiện tại:
 * cwd của phiên, hoặc thư mục `cd` cuối cùng đứng trước trong cùng lệnh. Thư mục chứa biến shell (`"plugins/$mod"`
 * trong vòng lặp) không ánh xạ được, tính là phủ.
 */
function coversMod(cmd, mod, cwd) {
  if (mod.check && runsOf(REPO_CHECK, cmd).length) return true;
  const root = norm(mod.root);
  for (const { args, before } of [...runsOf(PLUGIN_TEST, cmd), ...runsOf(MOD_GATE, cmd)]) {
    const base = cdDirs(before, cwd).at(-1) ?? cwd;
    if (args.some((a) => /[$%]/.test(a))) return true;
    for (const a of args.length ? args : ["."]) {
      const dir = norm(resolve(base, unshell(a)));
      if (root === dir || root.startsWith(dir.endsWith("/") ? dir : `${dir}/`)) return true;
    }
  }
  return false;
}

/**
 * Lệnh kiểm có phủ tệp này không. Giao diện mod: xem `coversMod`. Còn lại lệnh phải là cổng `design-kit check`.
 * Trang .html: lệnh phải nêu tên tệp, đúng thư mục chứa nó (`check` chỉ lấy các .html nằm ngay trong thư mục được
 * nêu), hoặc một URL (máy chủ dev: không ánh xạ được, tính là phủ). Tệp nguồn (.tsx, .css…) được kiểm qua trang build
 * hay URL, nên lần chạy cổng nào cũng tính.
 */
function covers(cmd, file, cwd, mod, img) {
  if (mod) return coversMod(cmd, mod, cwd);
  // Hình: `check-image` nêu đúng tệp hay thư mục chứa nó (lệnh chỉ đọc ảnh nằm ngay trong thư mục được nêu).
  if (img) return runsOf(IMG_GATE, cmd).some((r) => r.fed || names(r, file, cwd));
  const runs = runsOf(GATE, cmd);
  if (!/\.html?$/i.test(file)) return runs.length > 0;
  // xargs, find -exec: danh sách trang chỉ có lúc chạy, không ánh xạ được, tính là phủ.
  return runs.some((r) => opensUrl(r) || r.fed || names(r, file, cwd));
}

/**
 * Tệp git thấy đã đổi hoặc mới (chưa theo dõi, không bị .gitignore), kể cả đã `git add` mà chưa commit; đường dẫn tuyệt đối. Không phải repo git ⇒
 * rỗng. `ls-files --modified` chỉ so cây làm việc với index: `git add` xong là tệp biến khỏi danh sách.
 */
function gitChanged(cwd) {
  const list = (...args) => {
    const r = spawnSync("git", [...args, "-z"], { cwd, encoding: "utf8", timeout: Math.min(5000, Math.max(1, Math.trunc(LIMIT_MS - performance.now()))), windowsHide: true });
    return r.status === 0 && typeof r.stdout === "string" ? r.stdout.split("\0").filter(Boolean) : [];
  };
  return [...new Set([...list("ls-files", "--modified", "--others", "--exclude-standard"), ...list("diff", "--name-only", "--cached", "--relative", "--diff-filter=d")])].map((f) => resolve(cwd, f));
}

/** Lần gọi `a` đứng sau `b`: theo giờ (transcript của subagent là tệp riêng), cùng giờ hay thiếu giờ thì theo thứ tự dòng. */
const after = (a, b) => (Number.isFinite(a.at) && Number.isFinite(b.at) && a.at !== b.at ? a.at > b.at : a.i > b.i);

if (input.hook_event_name === "Stop") {
  if (input.stop_hook_active || !input.transcript_path || !existsSync(input.transcript_path)) process.exit(0);
  const cwd = typeof input.cwd === "string" && input.cwd ? input.cwd : process.cwd();
  // Đọc transcript: lần sửa qua Write/Edit, lần chạy cổng (lúc gọi, lúc xong, có chạy được không), và mốc bắt đầu phiên.
  let start = Infinity;
  let order = 0;
  const edits = []; // { i, at, id, k: tệp (norm), file }
  const checks = []; // { i, at, id, cmd, name, cwd }
  const doneAt = new Map(); // tool_use_id → lúc có kết quả
  const failed = new Set(); // tool_use_id của lần sửa hỏng, lệnh kiểm chưa chạy được
  const TOOL_LINE = Buffer.from('"tool_');
  /**
   * Đọc một transcript theo byte, từng dòng một: tệp trên 512 MB vượt độ dài chuỗi tối đa của V8 (22/12/2026). Dòng không có lệnh
   * gọi hay kết quả chỉ dùng để biết lúc phiên bắt đầu, nên thấy mốc rồi thì khỏi phân tích.
   */
  const read = (path) => {
    const main = path === input.transcript_path;
    let buf;
    try { buf = readFileSync(path); } catch { return; }
    for (let a = 0, b; a < buf.length; a = b + 1) {
      b = buf.indexOf(10, a);
      if (b < 0) b = buf.length;
      const i = ++order;
      if (i % 1024 === 0 && performance.now() > LIMIT_MS) process.exit(0);
      const bytes = buf.subarray(a, b);
      if ((!main || start < Infinity) && !bytes.includes(TOOL_LINE)) continue;
      let o;
      try { o = JSON.parse(bytes.toString("utf8")); } catch { continue; }
      const at = Date.parse(o?.timestamp ?? "");
      if (main && Number.isFinite(at)) start = Math.min(start, at);
      for (const c of Array.isArray(o?.message?.content) ? o.message.content : []) {
        if (c?.type === "tool_result") {
          if (Number.isFinite(at)) doneAt.set(c.tool_use_id, at);
          // Lệnh gọi từ trong một script của Claude Code (REPL) để nội dung ở hostContent, phần message rỗng.
          const host = c.content ? undefined : (Array.isArray(o.hostContent) ? o.hostContent : []).find((h) => h?.tool_use_id === c.tool_use_id);
          const bad = Boolean(c.is_error || host?.is_error);
          const x = checks.find((k) => k.id === c.tool_use_id);
          const said = x ? (host ?? c).content : "";
          const text = typeof said === "string" ? said : (Array.isArray(said) ? said : []).map((p) => p?.text ?? "").join("\n");
          if (x ? neverRan(x.cmd, x.name, text, bad) : bad) failed.add(c.tool_use_id);
        }
        if (c?.type !== "tool_use") continue;
        if (["Write", "Edit", "MultiEdit"].includes(c.name) && (isUi(c.input?.file_path) || isImg(c.input?.file_path))) {
          const file = resolve(cwd, c.input.file_path);
          edits.push({ i, at, id: c.id, k: norm(file), file });
        }
        const cmd = c.input?.command;
        if (typeof cmd !== "string") continue;
        // Thư mục lúc gọi lệnh: subagent hay worktree có thể đứng ở chỗ khác phiên chính.
        const from = typeof o.cwd === "string" && o.cwd ? resolve(cwd, unshell(o.cwd)) : cwd;
        for (const one of [cmd, viaScript(cmd, from)]) if (one && isCheck(one)) checks.push({ i, at, id: c.id, cmd: one, name: c.name, cwd: from });
      }
    }
  };
  let changed;
  /** Tệp còn nợ một lần kiểm (norm → { file, key, mod, img, git, since }), và tệp đã được kiểm. */
  const owe = () => {
    const pending = new Map();
    const covered = new Set();
    const live = checks.filter((x) => !failed.has(x.id));
    const last = new Map(); // tệp → lần sửa sau cùng
    for (const e of edits) if (!failed.has(e.id) && (!last.has(e.k) || after(e, last.get(e.k)))) last.set(e.k, e);
    // (A) Sửa qua Write/Edit: cần một lần kiểm phủ tệp, gọi sau lần sửa. Tệp không còn (đã xoá, đã đổi tên) thì không còn
    // gì để kiểm; chỗ mới của nó do (B) xét nếu git thấy đổi.
    for (const [k, e] of last) {
      if (!existsSync(e.file)) continue;
      const img = isImg(e.file);
      const mod = img ? undefined : modOf(e.file, cwd);
      if (live.some((x) => after(x, e) && covers(x.cmd, e.file, x.cwd, mod, img))) covered.add(k);
      else pending.set(k, { file: e.file, key: e.id, mod, img, since: Math.min(statSync(e.file).mtimeMs, Number.isFinite(e.at) ? e.at : Infinity) });
    }
    // (B) Tệp giao diện git thấy đã đổi, sửa sau khi phiên bắt đầu: cần một lần kiểm phủ tệp, xong sau lần sửa.
    // Lấy lúc lệnh kiểm có kết quả, nên "sửa rồi kiểm" trong cùng một lệnh vẫn tính.
    if (Number.isFinite(start)) {
      for (const file of (changed ??= gitChanged(cwd))) {
        const img = isImg(file);
        if (!isUi(file) && !img) continue;
        let m;
        try { m = statSync(file).mtimeMs; } catch { continue; }
        if (m <= start) continue;
        const k = norm(file);
        const mod = img ? undefined : modOf(file, cwd);
        const e = last.get(k);
        if (live.some((x) => (doneAt.get(x.id) ?? x.at) > m && covers(x.cmd, file, x.cwd, mod, img))) {
          pending.delete(k);
          covered.add(k);
        } else pending.set(k, { file, key: e?.id ?? "git", mod, img, git: !e, since: Math.min(m, e?.at || Infinity) });
      }
    }
    return { pending, covered };
  };
  read(input.transcript_path);
  let { pending, covered } = owe();
  if (pending.size) {
    // Trang do subagent dựng và kiểm: transcript của nó là tệp riêng (<phiên>/subagents/agent-*.jsonl, có khi sâu thêm một thư mục). Chỉ
    // đọc khi có tệp còn nợ, và chỉ tệp được ghi sau lần sửa: một phiên thật có tới 3 GB transcript subagent.
    const since = Math.min(...[...pending.values()].map((p) => p.since));
    const dir = join(dirname(input.transcript_path), basename(input.transcript_path, ".jsonl"), "subagents");
    let agents = [];
    try { agents = readdirSync(dir, { recursive: true }).map(String).filter((f) => /(?:^|[\\/])agent-[^\\/]*\.jsonl$/.test(f)).map((f) => join(dir, f)); } catch { /* không có subagent */ }
    agents = agents.filter((f) => statSync(f).mtimeMs >= since);
    if (agents.length) {
      agents.forEach(read);
      ({ pending, covered } = owe());
    }
  }
  // Mỗi tệp bị nêu một lần cho mỗi lần sửa: nhớ theo tệp, không theo cả tập (kiểm một trong hai trang từng làm trang kia bị chặn lại).
  // Tệp chỉ git thấy đổi (script, phiên khác) thì một lần cho tới khi được kiểm, dù nó bị ghi lại mỗi lượt (22/12/2026).
  const s = load();
  const told = s.told && typeof s.told === "object" ? { ...s.told } : {};
  for (const k of covered) if (!pending.has(k)) delete told[k];
  for (const [k, p] of pending) {
    if (told[k] === p.key) pending.delete(k);
    else told[k] = p.key;
  }
  const kept = JSON.stringify(told) === JSON.stringify(s.told ?? {}) || save({ ...s, told });
  // Không nhớ được là đã nêu thì thà im: không thì lần dừng nào cũng bị chặn.
  if (!pending.size || !kept) process.exit(0);
  const list = (names) => names.slice(0, 5).join(", ") + (names.length > 5 ? ` và ${names.length - 5} tệp khác` : "");
  const web = [...pending.values()].filter((p) => !p.mod && !p.img);
  const mods = [...pending.values()].filter((p) => p.mod);
  const imgs = [...pending.values()].filter((p) => p.img);
  const parts = [];
  /** "phiên này đã sửa a.html; b.html đã đổi trong lúc phiên này chạy": tệp chỉ git thấy đổi có thể do phiên khác hay chủ sửa. */
  const who = (ps, what = "") => {
    const names = (git) => ps.filter((p) => Boolean(p.git) === git).map((p) => show(p.file, cwd));
    const [own, seen] = [names(false), names(true)];
    return [own.length ? `${parts.length ? "Phiên cũng" : "phiên này"} đã sửa ${what}${list(own)}` : "", seen.length ? `${what}${list(seen)} đã đổi trong lúc phiên này chạy` : ""].filter(Boolean).join("; ");
  };
  if (imgs.length) {
    parts.push(
      `${who(imgs, "hình ")} nhưng chưa có lần \`design-kit check-image\` nào trên đó sau lần sửa. ` +
        "Chạy `design-kit check-image <tệp hoặc thư mục chứa nó> --strict` và tự xem tờ soát trong .design-kit/shots/images.",
    );
  }
  if (web.length) {
    parts.push(
      `${who(web)} nhưng chưa có lần \`design-kit check\` nào chạy trên đó sau lần sửa. ` +
        "Chạy cổng (kèm --strict) trên đúng trang, thư mục chứa nó, hoặc URL hiển thị nó, và tự xem ảnh chụp; nêu bản đồ tác vụ nếu là màn mới.",
    );
  }
  if (mods.length) {
    const roots = [...new Set(mods.map((p) => arg(p.mod.root, cwd)))];
    const repo = [...new Set(mods.map((p) => p.mod.check).filter(Boolean))].map((f) => `\`bash ${arg(f, cwd)}\``);
    parts.push(
      `${who(mods, "giao diện mod Claude Code ")} nhưng chưa có lần \`claude plugin test\` nào trên mod đó sau lần sửa. ` +
        `Chạy ${roots.map((r) => `\`claude plugin test ${r}\``).join(", ")}${repo.length ? ` (hoặc ${repo.join(", ")})` : ""} và xem cây vẽ bằng \`ui.drawn()\` trong test; mod không có trang HTML nên không cần \`design-kit check\`.`,
    );
  }
  const tried = [...pending.values()].some((p) => checks.some((x) => failed.has(x.id) && !(x.at < p.since) && covers(x.cmd, p.file, x.cwd, p.mod, p.img)));
  if (tried) parts.push("Có lệnh kiểm đã gọi mà chưa chạy được (thiếu lệnh, sai cờ, bị từ chối, hết giờ, trang không mở được): xem kết quả của nó, sửa rồi chạy lại.");
  const reason =
    `design-kit: ${parts.join(" ")} ` +
    "Nếu thay đổi không chạm giao diện người dùng, hoặc tệp do phiên khác hay chủ sửa, thì nói ngắn lý do rồi dừng.";
  process.stdout.write(JSON.stringify({ decision: "block", reason }));
  process.exit(0);
}
process.exit(0);
