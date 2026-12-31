import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ART_CHECKS } from "../src/art/checks.js";
import { PLACES } from "../src/art/places.js";
import { CHECKS } from "../src/checks.js";
import { main } from "../src/cli.js";
import { installCommand } from "../src/commands/update.js";
import { DOC_CHECKS } from "../src/doc/checks.js";
import { dkCache, downloadEngine, engineAsset } from "../src/impeccable.js";
import { COMMANDS } from "../src/registry.js";
import { SWEEP_SIZES } from "../src/sizes.js";
import { VERSION } from "../src/version.js";
import { VIDEO_CHECKS, VIDEO_PLACES } from "../src/video/checks.js";

const root = join(__dirname, "..");
const hook = join(root, "hooks", "nhac-giao-dien.mjs");
const tmp = mkdtempSync(join(tmpdir(), "dk-test-"));

function runHook(input: Record<string, unknown>): string {
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify(input), encoding: "utf8" });
  expect(r.status).toBe(0);
  return r.stdout;
}
const sid = () => `test-${Math.random().toString(36).slice(2)}`;

describe("plugin hook", () => {
  it("reminds once on a UI edit, stays quiet on other files and within 15 minutes", () => {
    const s = sid();
    expect(runHook({ hook_event_name: "PostToolUse", session_id: s, tool_input: { file_path: "src/app.ts" } })).toBe("");
    const out = runHook({ hook_event_name: "PostToolUse", session_id: s, tool_input: { file_path: "src/Trang.tsx" } });
    const ctx = JSON.parse(out).hookSpecificOutput.additionalContext as string;
    expect(ctx).toContain("Bản đồ tác vụ");
    expect(ctx).not.toContain("design-kit check Trang.tsx");
    expect(ctx).toContain("dist/*.html");
    expect(runHook({ hook_event_name: "PostToolUse", session_id: s, tool_input: { file_path: "src/Khac.tsx" } })).toBe("");
    expect(runHook({ hook_event_name: "PostToolUse", session_id: sid(), tool_input: { file_path: "node_modules/x/a.css" } })).toBe("");
  });

  it("suggests an .html path the gate can resolve from the session cwd", () => {
    const ctx = (file: string) =>
      JSON.parse(runHook({ hook_event_name: "PostToolUse", session_id: sid(), cwd: tmp, tool_input: { file_path: file } }))
        .hookSpecificOutput.additionalContext as string;
    expect(ctx(join(tmp, "src", "pages", "a.html"))).toContain("design-kit check src/pages/a.html --strict");
    const outside = join(tmpdir(), "khac", "b.html");
    expect(ctx(outside)).toContain(`design-kit check ${outside.replace(/\\/g, "/")} --strict`);
  });

  it("blocks Stop once when a UI edit has no design-kit check after it", () => {
    const line = (content: unknown[]) => JSON.stringify({ type: "assistant", message: { content } });
    const edit = (id: string, file: string) => line([{ type: "tool_use", id, name: "Edit", input: { file_path: file } }]);
    const bash = (cmd: string) => line([{ type: "tool_use", id: "b", name: "Bash", input: { command: cmd } }]);
    // Trang phải có thật: tệp đã xoá hay đổi tên thì hook bỏ qua.
    const page = join(tmp, "a.html");
    writeFileSync(page, "<p>trang</p>");
    const tr = join(tmp, "t1.jsonl");
    writeFileSync(tr, [bash("design-kit check a.html"), edit("e1", page)].join("\n"));
    const s = sid();
    const out = JSON.parse(runHook({ hook_event_name: "Stop", session_id: s, transcript_path: tr }));
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("a.html");
    // Cùng lần sửa: không chặn lần nữa; đang tiếp tục vì hook: không chặn
    expect(runHook({ hook_event_name: "Stop", session_id: s, transcript_path: tr })).toBe("");
    expect(runHook({ hook_event_name: "Stop", session_id: sid(), transcript_path: tr, stop_hook_active: true })).toBe("");
    // Đã chạy cổng sau lần sửa: không chặn
    const tr2 = join(tmp, "t2.jsonl");
    writeFileSync(tr2, [edit("e2", page), bash("node dist/bin/design-kit.js check a.html --strict")].join("\n"));
    expect(runHook({ hook_event_name: "Stop", session_id: sid(), transcript_path: tr2 })).toBe("");
    // Chỉ nhắc tới lệnh (grep, lời commit) không phải đã chạy cổng (19/11/2026).
    const tr3 = join(tmp, "t3.jsonl");
    writeFileSync(tr3, [edit("e3", page), bash('grep -n "design-kit check a.html" README.md'), bash("echo nho chay design-kit check a.html")].join("\n"));
    expect(JSON.parse(runHook({ hook_event_name: "Stop", session_id: sid(), transcript_path: tr3 })).decision).toBe("block");
    const tr4 = join(tmp, "t4.jsonl");
    writeFileSync(tr4, [edit("e4", page), bash(`cd x && npx design-kit check a.html; node "${root.replace(/\\/g, "/")}/dist/bin/design-kit.js" check a.html`)].join("\n"));
    expect(runHook({ hook_event_name: "Stop", session_id: sid(), transcript_path: tr4 })).toBe("");
  });

  it("counts every real way of running the gate, and no mention inside quotes or a heredoc", () => {
    // Bảng lệnh của reviewer độc lập (19/11/2026). Sửa .css (không phải .html) để chỉ còn phép dò "đã chạy cổng".
    const line = (content: unknown[]) => JSON.stringify({ type: "assistant", message: { content } });
    const edit = (id: string, file: string) => line([{ type: "tool_use", id, name: "Edit", input: { file_path: file } }]);
    const bash = (cmd: string) => line([{ type: "tool_use", id: "b", name: "Bash", input: { command: cmd } }]);
    const css = join(tmp, "kieu-hook.css");
    writeFileSync(css, "p{color:#111}");
    const stopAfter = (cmd: string) => {
      const tr = join(tmp, `${sid()}.jsonl`);
      writeFileSync(tr, [edit("e", css), bash(cmd)].join("\n"));
      const out = runHook({ hook_event_name: "Stop", session_id: sid(), transcript_path: tr });
      return out ? (JSON.parse(out) as { decision: string }).decision : "allow";
    };
    const runs = [
      "npm exec design-kit check a.html", "npm exec -- design-kit check a.html", "pnpm exec design-kit check a.html",
      "npx -y design-kit@latest check a.html", "FORCE_COLOR=0 design-kit check a.html", "timeout 600 design-kit check a.html",
      " design-kit check a.html", "if design-kit check a.html; then echo ok; fi", "for f in *.html; do design-kit check $f; done",
      "foreach ($f in $x) { design-kit check $f }", "cmd /c design-kit check a.html", "design-kit.cmd check a.html",
      "node --no-warnings dist/bin/design-kit.js check a.html", 'node "D:/my code/dist/bin/design-kit.js" check a.html',
      "& design-kit check a.html", "npx --yes design-kit check a.html", "node .\\dist\\bin\\design-kit.js check a.html",
    ];
    for (const c of runs) expect([c, stopAfter(c)]).toEqual([c, "allow"]);
    const mentions = [
      'git commit -m "fix: a.html; design-kit check a.html passes"', 'rg "check-image|design-kit check a.html" docs',
      'echo "(design-kit check a.html)"', "git commit -F - <<EOF\nsửa\ndesign-kit check a.html --strict: pass\nEOF",
      "echo nho chay design-kit check a.html",
    ];
    for (const c of mentions) expect([c, stopAfter(c)]).toEqual([c, "block"]);
  });

  describe("which page a gate run covers", () => {
    const line = (content: unknown[]) => JSON.stringify({ type: "assistant", message: { content } });
    const proj = mkdtempSync(join(tmpdir(), "dk-trang-"));
    const page = join(proj, "app", "index.html");
    const css = join(proj, "app", "a.css");
    beforeAll(() => {
      for (const f of [page, css, join(proj, "app", "other.html"), join(proj, "khac", "x.html"), join(proj, "khac", "index.html"), join(proj, "du an", "trang chu.html")]) {
        mkdirSync(dirname(f), { recursive: true });
        writeFileSync(f, "x");
      }
    });
    const stopAfter = (cmd: string, file = page) => {
      const tr = join(tmp, `${sid()}.jsonl`);
      writeFileSync(tr, [line([{ type: "tool_use", id: "e", name: "Edit", input: { file_path: file } }]), line([{ type: "tool_use", id: "b", name: "Bash", input: { command: cmd } }])].join("\n"));
      const out = runHook({ hook_event_name: "Stop", session_id: sid(), cwd: proj, transcript_path: tr });
      return out ? (JSON.parse(out) as { decision: string }).decision : "allow";
    };

    // Trước 25/11/2026 hook quét mọi từ của cả lệnh: đối số của cd, ls, giá trị cờ, URL của lệnh khác đều tính là trang đã kiểm.
    it.each([
      "cd app && design-kit check other.html --strict", "design-kit check khac/x.html --shots app", "ls app; design-kit check khac/x.html",
      "design-kit check khac/x.html && start app/index.html", "curl -s http://localhost:3000; design-kit check khac/x.html",
      "cd app; design-kit check --help", "design-kit check app/index.html --help", "cd khac && design-kit check index.html",
      "design-kit check khac/*.html", 'design-kit check "$PWD/khac/x.html"', "design-kit check $ROOT/khac/x.html", "design-kit check khac/x.html > app/index.html",
      "cd app; for f in other.html; do design-kit check $f; done",
    ])("blocks: %s", (c) => expect(stopAfter(c)).toBe("block"));

    it.each([
      "design-kit check app/*.html --strict", "design-kit check **/*.html", "design-kit check app/{index,other}.html", "cd app && design-kit check *.html", "(cd khac && ls); design-kit check app/*.html",
      "env FORCE_COLOR=0 design-kit check app/index.html", "env -u CI $BO A=1 design-kit check app/index.html", "if ! design-kit check app/index.html --strict; then echo hong; fi", "! design-kit check app/index.html",
      'design-kit check "$PWD/app/index.html" --strict', 'design-kit check "${PWD}/app"', 'design-kit check "$(pwd)/app/index.html"', 'design-kit check "$ROOT/app/index.html"',
      "design-kit check --shots out app/index.html", "design-kit check khac/x.html app", "design-kit check khac/x.html; design-kit check app/index.html",
      "cd app && design-kit check index.html", "(cd khac && ls); design-kit check app/index.html", "cd khac && design-kit check ../app/index.html",
      "design-kit check \\\n  app/index.html --strict", "design-kit check app/index.html --strict 2>&1 | tail -20", "design-kit check --strict > ra.txt app/index.html",
      'for f in app/index.html khac/x.html; do design-kit check "$f"; done', 'F=app/index.html; design-kit check "$F"', 'chay() { design-kit check "$@" --strict; }; chay app/index.html',
      'design-kit check "http://localhost:3000/a?x=1&y=2" --strict', "U=http://localhost:3000; design-kit check $U",
    ])("allows: %s", (c) => expect(stopAfter(c)).toBe("allow"));

    // Soát lại bản sửa 25/11/2026.
    it.each([
      ["design-kit check app/index.html # --help", "allow"], ["design-kit check khac/x.html # app/index.html", "block"],
      ['DIR=khac; design-kit check "$DIR/index.html"', "block"], ['DIR=app; design-kit check "$DIR/index.html"', "allow"], ["$d = 'khac'; design-kit check \"$d/index.html\"", "block"],
      ['cd "$ROOT/app" && design-kit check index.html', "allow"], ["cd app; (cd ../khac; ls); design-kit check index.html", "allow"], ['cd khac; cd "$ROOT/app" && design-kit check index.html', "allow"],
    ])("%s: %s", (c, want) => expect(stopAfter(c)).toBe(want));
    it("stays fast on heavy sessions: the hook is killed after 10 s and then blocks nothing", () => {
      for (const c of [`${"env a=b ".repeat(20000)}`, `${"x=1 ".repeat(3000)}\n${'design-kit check "$f"\n'.repeat(300)}`]) {
        const t0 = Date.now();
        expect(stopAfter(c)).toBe("block");
        expect(Date.now() - t0).toBeLessThan(5000);
      }
      const pages = Array.from({ length: 30 }, (_, i) => join(proj, "nhieu", `t${i}.html`));
      mkdirSync(join(proj, "nhieu"), { recursive: true });
      for (const p of pages) writeFileSync(p, "x");
      const cmd = `${Array.from({ length: 60 }, (_, i) => `echo a${i} b${i} c${i} d${i} e${i} f${i} g${i} h${i} i${i}`).join("\n")}\nfor f in dist/*.html; do design-kit check "$f"; done`;
      const tr = join(tmp, `${sid()}.jsonl`);
      writeFileSync(tr, [...pages.map((p, i) => line([{ type: "tool_use", id: `e${i}`, name: "Edit", input: { file_path: p } }])), ...Array.from({ length: 20 }, (_, i) => line([{ type: "tool_use", id: `b${i}`, name: "Bash", input: { command: cmd } }]))].join("\n"));
      const t0 = Date.now();
      expect(runHook({ hook_event_name: "Stop", session_id: sid(), cwd: proj, transcript_path: tr })).toContain("block");
      expect(Date.now() - t0).toBeLessThan(5000);
    });

    it("--help does not count as a run for a source file either, and env or ! in front of the gate does", () => {
      expect(stopAfter("design-kit check --help", css)).toBe("block");
      expect(stopAfter("env FORCE_COLOR=0 design-kit check khac/x.html", css)).toBe("allow");
      expect(stopAfter("design-kit check --help; design-kit check khac/x.html", css)).toBe("allow");
    });
    it("check-image covers what it was given, not what other commands name", () => {
      const icon = join(proj, "icons", "nha.svg");
      mkdirSync(dirname(icon), { recursive: true });
      writeFileSync(icon, "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'/>");
      for (const c of ["ls icons; design-kit check-image khac/a.svg", "design-kit check-image khac --shots icons", "design-kit check-image icons --help"]) expect([c, stopAfter(c, icon)]).toEqual([c, "block"]);
      for (const c of ["design-kit check-image icons/*.svg", "design-kit check-image --kind icon icons"]) expect([c, stopAfter(c, icon)]).toEqual([c, "allow"]);
    });
    it("the command the reminder suggests runs as written, also with spaces in the path", () => {
      const file = join(proj, "du an", "trang chu.html");
      const ctx = JSON.parse(runHook({ hook_event_name: "PostToolUse", session_id: sid(), cwd: proj, tool_input: { file_path: file } })).hookSpecificOutput.additionalContext as string;
      expect(ctx).toContain('`design-kit check "du an/trang chu.html" --strict`');
      expect(stopAfter('design-kit check "du an/trang chu.html" --strict', file)).toBe("allow");
      const img = JSON.parse(runHook({ hook_event_name: "PostToolUse", session_id: sid(), cwd: proj, tool_input: { file_path: join(proj, "du an", "logo.svg") } })).hookSpecificOutput.additionalContext as string;
      expect(img).toContain('design-kit check-image "du an/logo.svg" --strict');
    });
  });

  it("a project inside a folder named build or dist is still a UI project", () => {
    const proj = join(tmp, "build", "shop");
    const ctx = runHook({ hook_event_name: "PostToolUse", session_id: sid(), cwd: proj, tool_input: { file_path: join(proj, "index.html") } });
    expect(ctx).toContain("design-kit check index.html --strict");
    // Còn trong dự án thì dist/ vẫn bị bỏ qua.
    expect(runHook({ hook_event_name: "PostToolUse", session_id: sid(), cwd: proj, tool_input: { file_path: join(proj, "dist", "index.html") } })).toBe("");
    // cwd của phiên nằm ngay trong test/fixtures của repo: fixture vẫn bị bỏ qua (xét theo gốc repo git).
    const fx = join(root, "test", "fixtures");
    expect(runHook({ hook_event_name: "PostToolUse", session_id: sid(), cwd: fx, tool_input: { file_path: join(fx, "tot.html") } })).toBe("");
  });
});

describe("plugin hook: logos, icons and illustrations", () => {
  const line = (content: unknown[]) => JSON.stringify({ type: "assistant", message: { content } });
  const edit = (id: string, file: string) => line([{ type: "tool_use", id, name: "Edit", input: { file_path: file } }]);
  const bash = (id: string, cmd: string) => line([{ type: "tool_use", id, name: "Bash", input: { command: cmd } }]);

  it("reminds to run check-image on a logo or icon, not on any picture, and keeps its own 15-minute rhythm", () => {
    const s = sid();
    const ctx = (file: string) => {
      const out = runHook({ hook_event_name: "PostToolUse", session_id: s, cwd: tmp, tool_input: { file_path: file } });
      return out ? (JSON.parse(out).hookSpecificOutput.additionalContext as string) : "";
    };
    expect(ctx(join(tmp, "anh", "chup-man-hinh.png"))).toBe("");
    expect(ctx(join(tmp, "brand", "logo.svg"))).toContain("design-kit check-image brand/logo.svg --strict");
    expect(ctx(join(tmp, "icons", "nha.svg"))).toBe(""); // trong 15 phút
    // Nhịp riêng: sửa trang ngay sau đó vẫn được nhắc chạy cổng trang.
    expect(ctx(join(tmp, "trang.html"))).toContain("design-kit check trang.html --strict");
  });

  it("Stop wants check-image on the file or its folder; a page gate or check-image does not stand in for the other", () => {
    const dir = join(tmp, "icons");
    mkdirSync(dir, { recursive: true });
    const icon = join(dir, "icon-nha.svg");
    writeFileSync(icon, "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'/>");
    const page = join(tmp, "b.tsx");
    writeFileSync(page, "export {}");
    const stop = (lines: string[]) => {
      const tr = join(tmp, `${sid()}.jsonl`);
      writeFileSync(tr, lines.join("\n"));
      const out = runHook({ hook_event_name: "Stop", session_id: sid(), cwd: tmp, transcript_path: tr });
      return out ? (JSON.parse(out) as { decision: string; reason: string }) : undefined;
    };
    const r = stop([edit("e1", icon), bash("b1", "design-kit check page.html --strict")]);
    expect(r?.decision).toBe("block");
    expect(r?.reason).toContain("design-kit check-image");
    expect(stop([edit("e1", icon), bash("b1", "design-kit check-image icons/icon-nha.svg --strict")])).toBeUndefined();
    expect(stop([edit("e1", icon), bash("b1", "node dist/bin/design-kit.js check-image icons --strict")])).toBeUndefined();
    // `check-image` không còn khớp nhầm cổng trang (`check\b` khớp cả "check-image").
    expect(stop([edit("e2", page), bash("b2", "design-kit check-image icons")])?.reason).toContain("b.tsx");
    // Tên gần giống ở thư mục khác không phủ tệp này (trước 19/11/2026 so chuỗi con: "footer-icon-nha.svg" chứa "icon-nha.svg").
    expect(stop([edit("e3", icon), bash("b3", "design-kit check-image old/footer-icon-nha.svg")])?.decision).toBe("block");
    expect(stop([edit("e3", icon), bash("b3", "design-kit check-image khac/icons")])?.decision).toBe("block");
    // Tên trơn (chạy sau khi cd vào thư mục) vẫn tính.
    expect(stop([edit("e4", icon), bash("b4", "cd icons && design-kit check-image icon-nha.svg")])).toBeUndefined();
    // Đường dẫn tương đối sau cd, và đường dẫn có dấu cách trong nháy.
    const sau = join(tmp, "nhom anh", "logos");
    mkdirSync(sau, { recursive: true });
    const logo = join(sau, "logo-moi.svg");
    writeFileSync(logo, "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'/>");
    expect(stop([edit("e5", logo), bash("b5", 'cd "nhom anh" && design-kit check-image logos/logo-moi.svg')])).toBeUndefined();
    expect(stop([edit("e6", logo), bash("b6", 'design-kit check-image "nhom anh/logos" --strict')])).toBeUndefined();
  });
});

describe("plugin hook: UI files changed outside Write/Edit", () => {
  const git = (cwd: string, ...args: string[]) => {
    const r = spawnSync("git", args, { cwd, encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
  };
  const iso = (ms: number) => new Date(ms).toISOString();
  const use = (id: string, name: string, input: Record<string, unknown>, at: number) =>
    JSON.stringify({ type: "assistant", timestamp: iso(at), message: { content: [{ type: "tool_use", id, name, input }] } });
  const result = (id: string, at: number) =>
    JSON.stringify({ type: "user", timestamp: iso(at), message: { content: [{ type: "tool_result", tool_use_id: id, content: "ok" }] } });

  it("a page edited through the shell needs a check of that page that finished after the edit", () => {
    const repo = mkdtempSync(join(tmpdir(), "dk-hook-"));
    git(repo, "init", "-q");
    git(repo, "config", "user.email", "t@example.invalid");
    git(repo, "config", "user.name", "t");
    mkdirSync(join(repo, "trang"));
    writeFileSync(join(repo, "trang", "a.html"), "<p>cũ</p>");
    writeFileSync(join(repo, "ghi-chu.md"), "x");
    git(repo, "add", ".");
    git(repo, "commit", "-q", "-m", "init");
    const start = Date.now() - 60_000;
    // Sửa qua shell: không có Write/Edit nào trong transcript. Tệp .md đổi cũng không tính.
    writeFileSync(join(repo, "trang", "a.html"), "<p>mới</p>");
    writeFileSync(join(repo, "ghi-chu.md"), "y");
    const edited = statSync(join(repo, "trang", "a.html")).mtimeMs;
    const head = [JSON.stringify({ type: "user", timestamp: iso(start), message: { content: "làm trang" } }), use("b1", "Bash", { command: "node sua.mjs" }, edited - 500), result("b1", edited - 400)];
    const tr = join(repo, "t.jsonl");
    const stop = (lines: string[], s = sid()) => {
      writeFileSync(tr, lines.join("\n"));
      const out = runHook({ hook_event_name: "Stop", session_id: s, transcript_path: tr, cwd: repo });
      return out ? (JSON.parse(out) as { decision: string; reason: string }) : undefined;
    };
    const blocked = stop(head);
    expect(blocked?.decision).toBe("block");
    expect(blocked?.reason).toContain("a.html");
    expect(blocked?.reason).not.toContain("ghi-chu");
    // Kiểm trang khác: chưa đủ. Kiểm đúng thư mục chứa trang, xong sau lần sửa: đủ.
    expect(stop([...head, use("c1", "Bash", { command: "design-kit check trang/b.html --strict" }, edited + 1000), result("c1", edited + 3000)])?.decision).toBe("block");
    expect(stop([...head, use("c2", "Bash", { command: "design-kit check trang --strict" }, edited + 1000), result("c2", edited + 3000)])).toBeUndefined();
    // Fixture test (trang hỏng có chủ ý, kiểm qua bộ test) đổi cũng không tính.
    mkdirSync(join(repo, "test", "fixtures"), { recursive: true });
    writeFileSync(join(repo, "test", "fixtures", "hong.html"), "<p>hỏng có chủ ý</p>");
    expect(stop([...head, use("c4", "Bash", { command: "design-kit check trang --strict" }, edited + 1000), result("c4", Date.now() + 5000)])).toBeUndefined();
    // Sửa và kiểm trong cùng một lệnh: lệnh xong sau lần sửa thì tính là đã kiểm.
    expect(stop([...head, use("c3", "PowerShell", { command: "node sua.mjs; design-kit check trang\\a.html" }, edited - 200), result("c3", edited + 2000)])).toBeUndefined();
    // Tệp đổi trước khi phiên bắt đầu (việc của phiên khác, đã nằm sẵn): không tính.
    const old = [JSON.stringify({ type: "user", timestamp: iso(edited + 10_000), message: { content: "việc khác" } })];
    expect(stop(old)).toBeUndefined();
  });
});

describe("plugin hook: what counts as a check, and blocking once (22/12/2026)", () => {
  const iso = (ms: number) => new Date(ms).toISOString();
  const T = Date.now() - 3_600_000;
  const user = (text: string, at: number) => JSON.stringify({ type: "user", timestamp: iso(at), message: { role: "user", content: text } });
  const use = (id: string, name: string, input: Record<string, unknown>, at: number, more: Record<string, unknown> = {}) =>
    JSON.stringify({ type: "assistant", timestamp: iso(at), ...more, message: { content: [{ type: "tool_use", id, name, input }] } });
  const result = (id: string, at: number, content = "ok", is_error = false) =>
    JSON.stringify({ type: "user", timestamp: iso(at), message: { content: [{ type: "tool_result", tool_use_id: id, content, ...(is_error ? { is_error } : {}) }] } });
  const put = (f: string, text = "<p>x</p>") => {
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, text);
    return f;
  };
  const repo = (...pages: string[]) => {
    const d = mkdtempSync(join(tmpdir(), "dk-hook-"));
    for (const p of [...pages, "README.md"]) put(join(d, p));
    for (const a of [["init", "-q"], ["config", "user.email", "t@example.invalid"], ["config", "user.name", "t"], ["add", "."], ["commit", "-q", "-m", "init"]]) {
      const r = spawnSync("git", a, { cwd: d, encoding: "utf8" });
      expect(r.status, r.stderr).toBe(0);
    }
    return d;
  };
  const stop = (cwd: string, lines: string[], session = sid(), more: Record<string, unknown> = {}) => {
    const tr = put(join(tmp, "phien", `${session}.jsonl`), lines.join("\n") + "\n");
    const out = runHook({ hook_event_name: "Stop", session_id: session, transcript_path: tr, cwd, ...more });
    return out ? (JSON.parse(out) as { reason: string }).reason : "";
  };

  it("H1: names a page once per edit, also after another page of the same turn was checked", () => {
    const d = repo("a.html", "b.html");
    const s = sid();
    const L = [user("sửa hai trang", T), use("e1", "Edit", { file_path: join(d, "a.html") }, T + 1000), use("e2", "Edit", { file_path: join(d, "b.html") }, T + 2000)];
    expect(stop(d, L, s)).toMatch(/đã sửa a\.html, b\.html nhưng/);
    L.push(use("c1", "Bash", { command: "design-kit check a.html --strict" }, T + 3000), result("c1", T + 4000, 'status: "pass: 1 pages"'), user("cảm ơn", T + 5000));
    expect(stop(d, L, s)).toBe("");
    // Sửa lại đúng trang đã được giải thích: lần sửa mới, nêu lại, và chỉ nêu trang đó.
    L.push(use("e3", "Edit", { file_path: join(d, "b.html") }, T + 6000));
    expect(stop(d, L, s)).toMatch(/đã sửa b\.html nhưng/);
    expect(stop(d, L, s)).toBe("");
  });

  it("a page already staged with git add still counts, a deleted one does not (26/12/2026)", () => {
    const d = repo("a.html", "bo.html");
    put(join(d, "a.html"), "<p>mới</p>");
    for (const a of [["add", "a.html"], ["rm", "-q", "bo.html"]]) expect(spawnSync("git", a, { cwd: d }).status).toBe(0);
    const reason = stop(d, [user("sửa trang bằng lệnh", T)]);
    expect(reason).toContain("a.html");
    expect(reason).not.toContain("bo.html");
  });
  it("H2, H6: a page only git sees is named once until a check covers it, and not as this session's edit", () => {
    const d = repo("a.html");
    const s = sid();
    const L = [user("phân tích dữ liệu", T)];
    const page = join(d, "bao-cao.html");
    const rewrite = (at: number) => {
      put(page, `<h1>${at}</h1>`);
      utimesSync(page, at / 1000, at / 1000);
    };
    rewrite(T + 10_000);
    const first = stop(d, L, s);
    expect(first).toContain("bao-cao.html đã đổi trong lúc phiên này chạy");
    expect(first).not.toContain("phiên này đã sửa");
    for (const at of [20_000, 30_000, 40_000]) {
      rewrite(T + at);
      expect([at, stop(d, L, s)]).toEqual([at, ""]);
    }
    // Kiểm rồi mà lại đổi: nêu lại một lần.
    L.push(use("c1", "Bash", { command: "design-kit check bao-cao.html" }, T + 41_000), result("c1", T + 45_000, "status: pass"));
    expect(stop(d, L, s)).toBe("");
    rewrite(T + 50_000);
    expect(stop(d, L, s)).toContain("bao-cao.html");
    rewrite(T + 60_000);
    expect(stop(d, L, s)).toBe("");
    // Rồi chính phiên này sửa nó: lần sửa mới.
    L.push(use("e1", "Edit", { file_path: page }, T + 61_000));
    expect(stop(d, L, s)).toContain("phiên này đã sửa bao-cao.html");
  });

  it("H3: a check a subagent ran counts, one that came before the edit does not", () => {
    const d = repo("web/index.html");
    const page = put(join(d, "web", "index.html"), "<p>subagent sửa</p>");
    const now = statSync(page).mtimeMs;
    const go = (agentLines: string[], file = "agent-a1.jsonl", mainLines: string[] = []) => {
      const s = sid();
      put(join(tmp, "phien", s, "subagents", file), agentLines.join("\n"));
      return stop(d, [user("làm trang", T), use("t1", "Agent", { prompt: "dựng trang" }, now - 9000), ...mainLines], s);
    };
    const edit = use("x1", "Edit", { file_path: page }, now - 5000, { isSidechain: true });
    const check = (at: number, cmd = "design-kit check web/index.html --strict", cwd = d) => [use("x2", "Bash", { command: cmd }, at, { isSidechain: true, cwd }), result("x2", at + 2000, "status: pass")];
    expect(go([edit, ...check(now + 1000)])).toBe("");
    // Workflow để transcript sâu thêm một thư mục; subagent đứng ở thư mục khác thì đường dẫn tính từ chỗ nó đứng.
    expect(go([edit, ...check(now + 1000, "design-kit check index.html", join(d, "web"))], "workflows/wf_1/agent-a1.jsonl")).toBe("");
    expect(go([...check(now - 8000), edit])).toContain("phiên này đã sửa web/index.html");
    expect(go([edit, ...check(now + 1000, "design-kit check ./index.html")])).toContain("web/index.html");
    // Phiên chính sửa sau lần kiểm của subagent (hai tệp transcript: xếp theo giờ, không theo dòng).
    utimesSync(page, (now + 9000) / 1000, (now + 9000) / 1000);
    expect(go(check(now + 1000), "agent-a1.jsonl", [use("e9", "Edit", { file_path: page }, now + 9000)])).toContain("web/index.html");
  });

  describe("H4: a check that never ran is not a check", () => {
    const d = mkdtempSync(join(tmpdir(), "dk-hook-"));
    const page = put(join(d, "a.html"));
    const after = (out: string, isError: boolean, cmd = "design-kit check a.html --strict", tool = "Bash") =>
      stop(d, [user("sửa trang", T), use("e1", "Edit", { file_path: page }, T + 1000), result("e1", T + 1500), use("c1", tool, { command: cmd }, T + 2000), result("c1", T + 4000, out, isError)]);
    /** Lời thật của CLI ở nhánh này, không phải câu tự nghĩ. */
    const cli = async (argv: string[], env: Record<string, string> = {}) => {
      let out = "";
      const prev = process.exitCode;
      await main({ argv, stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env, ...env }, home: "", cwd: d } });
      process.exitCode = prev;
      return out;
    };
    it.each([
      ["Exit code 127\n/usr/bin/bash: line 1: design-kit: command not found", true, "design-kit check a.html --strict", "Bash"],
      ["/usr/bin/bash: line 1: design-kit: command not found", false, "design-kit check a.html --strict 2>&1 | tail -20", "Bash"],
      ["Exit code 1\ndesign-kit: The term 'design-kit' is not recognized as a name of a cmdlet, function, script file, or executable program.", true, "design-kit check a.html", "PowerShell"],
      ["The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file).", true, "design-kit check a.html", "Bash"],
      ["Permission for this action was denied by the Claude Code auto mode classifier. Reason: [x].", true, "design-kit check a.html", "PowerShell"],
      ["PreToolUse:Bash hook error: [bash-backslash-guard] …", true, "design-kit check a.html > ra.txt", "Bash"],
      ["Exit code 143\nCommand timed out after 2m 0.0s", true, "design-kit check a.html --strict", "Bash"],
      ["Exit code 1\nnpm error code E404\nnpm error 404 Not Found - GET https://registry.npmjs.org/design-kit - Not found", true, "npx design-kit check a.html", "Bash"],
    ])("blocks after: %s", (out, isError, cmd, tool) => {
      const r = after(out, isError, cmd, tool);
      expect(r).toContain("a.html");
      expect(r).toContain("chưa chạy được");
    });
    it("does not bring up a failed check of another page, or one before the edit", () => {
      const dead = (id: string, cmd: string, at: number) => [use(id, "Bash", { command: cmd }, at), result(id, at + 100, "Exit code 127\n/usr/bin/bash: line 1: design-kit: command not found", true)];
      const L = [user("sửa trang", T), ...dead("c1", "design-kit check a.html", T + 500), use("e1", "Edit", { file_path: page }, T + 1000), ...dead("c2", "design-kit check khac/b.html", T + 2000)];
      expect(stop(d, L)).toContain("a.html");
      expect(stop(d, L)).not.toContain("chưa chạy được");
    });
    it("blocks after the gate's own errors: an unknown flag, no browser, a page that does not load", async () => {
      for (const [out, code] of [
        [await cli(["check", "a.html", "--stric"]), "VALIDATION_ERROR"],
        [await cli(["check", "a.html", "--no-cache"], { DK_BROWSER: join(d, "khong-co.exe") }), "BROWSER_MISSING"],
        [await cli(["check", "http://127.0.0.1:1/a.html", "--no-cache", "--no-shots", "--no-impeccable", "--viewports", "390"]), "LOAD_FAILED"],
      ] as const) {
        expect(out).toContain(`code: ${code}`);
        expect([code, after(`Exit code 2\n${out}`, true)]).toEqual([code, expect.stringContaining("a.html")]);
        // Qua ống thì mã thoát là của lệnh cuối: vẫn là chưa kiểm.
        expect([code, after(out, false, "design-kit check a.html | tail -20")]).toEqual([code, expect.stringContaining("a.html")]);
      }
    });
    it.each([
      ["hard failures under --strict", 'Exit code 1\nstatus: "fail: 1 of 1 pages have hard failures"', true, "design-kit check a.html --strict"],
      ["output written to a file", "Exit code 1", true, "design-kit check a.html --strict > ra.txt 2>&1"],
      ["output written to a file, then another tool's error", 'Exit code 1\nerror: "not found: x"\ncode: VALIDATION_ERROR', true, "design-kit check a.html > ra.txt; gh-axi x"],
      ["another command missing after the gate ran", 'Exit code 127\nstatus: "pass: 1 pages"\n/usr/bin/bash: line 2: tho: command not found', true, "design-kit check a.html; tho"],
      ["a filter that drops the status line", "  body-size,soft,1 soft", false, "design-kit check a.html | grep soft"],
      ["moved to the background", "Command running in background with ID: b1. Output is being written to: x", false, "design-kit check a.html"],
    ])("counts: %s", (_n, out, isError, cmd) => expect(after(out, isError, cmd)).toBe(""));
    it("reads the result of a command called from a script (its message is empty, the text is in hostContent)", () => {
      // Dạng thật (transcript 22/12/2026): xong thì message rỗng và chữ ở hostContent; mã thoát khác 0 thì không có hostContent, chữ ở message như lệnh thường.
      const host = (content: string) =>
        JSON.stringify({ type: "user", timestamp: iso(T + 4000), message: { content: [{ type: "tool_result", tool_use_id: "c1", content: "", is_error: false }] }, hostContent: [{ type: "tool_result", tool_use_id: "c1", content, is_error: false }] });
      const go = (line: string) => stop(d, [user("sửa", T), use("e1", "Edit", { file_path: page }, T + 1000), use("c1", "Bash", { command: "design-kit check a.html | tail -5" }, T + 2000), line]);
      expect(go(host("/usr/bin/bash: line 1: design-kit: command not found"))).toContain("a.html");
      expect(go(host("status: pass"))).toBe("");
    });
    it("an edit that failed changed nothing: the check before it still stands", () => {
      const L = [user("sửa", T), use("e1", "Edit", { file_path: page }, T + 1000), use("c1", "Bash", { command: "design-kit check a.html" }, T + 2000), result("c1", T + 3000, "status: pass"), use("e2", "Edit", { file_path: page }, T + 4000)];
      expect(stop(d, [...L, result("e2", T + 4500, "<tool_use_error>String to replace not found in file.</tool_use_error>", true)])).toBe("");
      expect(stop(d, [...L, result("e2", T + 4500)])).toContain("a.html");
    });
  });

  it("H5: every subagent gets its own reminder, then 15 minutes of quiet", () => {
    const s = sid();
    const remind = (file: string, agent?: string) => runHook({ hook_event_name: "PostToolUse", session_id: s, cwd: tmp, ...(agent ? { agent_id: agent } : {}), tool_input: { file_path: join(tmp, file) } });
    for (const who of ["agent-1", "agent-2", undefined]) {
      expect([who, remind("trang-1.html", who)]).toEqual([who, expect.stringContaining("design-kit check trang-1.html")]);
      expect([who, remind("trang-2.html", who)]).toEqual([who, ""]);
      expect([who, remind("logo.svg", who)]).toEqual([who, expect.stringContaining("check-image logo.svg")]);
      expect([who, remind("logo.svg", who)]).toEqual([who, ""]);
    }
  });

  it("H7: real ways of running the gate that used to be missed, and mentions that still do not count", () => {
    const d = mkdtempSync(join(tmpdir(), "dk-hook-"));
    const page = put(join(d, "web", "index.html"));
    const spaced = put(join(d, "du an", "trang (1).html"));
    put(join(d, "package.json"), JSON.stringify({ scripts: { gate: "design-kit check web --strict", "check:ui": "design-kit check --strict", test: "vitest run" } }));
    put(join(d, "scripts", "kiem.sh"), '#!/bin/bash\n# Don\'t stop on soft findings\nset -e\ndesign-kit check "$@" --strict\n');
    put(join(d, "scripts", "khac.sh"), "#!/bin/bash\necho xong\n");
    const go = (cmd: string, file = page) => (stop(d, [user("sửa", T), use("e", "Edit", { file_path: file }, T + 1000), use("c", "Bash", { command: cmd }, T + 2000), result("c", T + 3000)]) ? "block" : "allow");
    for (const c of [
      "# Check the page's layout\ndesign-kit check web/index.html --strict | grep -v 'soft'", "# Let's run the gate\ndesign-kit check web/index.html --strict; echo 'done'",
      'RA="$(design-kit check web/index.html --strict 2>&1)"; echo "$RA" | tail -20', 'echo "kết quả: $(design-kit check "web/index.html" | head -1)"',
      "find web -name '*.html' | xargs design-kit check --strict", "find web -name '*.html' -print0 | xargs -0 -n 1 design-kit check", "find web -name '*.html' -exec design-kit check {} +",
      "xvfb-run design-kit check web/index.html", "xvfb-run -a design-kit check web/index.html", "design-kit check .\\web\\ --strict",
      "npm run gate", "npm run gate -- --jobs 2", "npm run check:ui -- web/index.html", "pnpm check:ui web/index.html", "cd web && npm run gate", "bash scripts/kiem.sh web/index.html", "./scripts/kiem.sh web",
    ]) expect([c, go(c)]).toEqual([c, "allow"]);
    expect(go("design-kit check du\\ an/trang\\ \\(1\\).html --strict", spaced)).toBe("allow");
    for (const c of [
      "# design-kit check web/index.html\necho 'xong'", 'git commit -m "chưa chạy \\$(design-kit check web/index.html)"', "echo '$(design-kit check web/index.html)'",
      "npm run test", "npm run check:ui -- khac/index.html", "bash scripts/kiem.sh khac/x.html", "bash scripts/khac.sh web/index.html", 'echo "npm run gate"', "cat scripts/kiem.sh",
      'RA="$(design-kit check khac/x.html)"',
    ]) expect([c, go(c)]).toEqual([c, "block"]);
  });

  it("still blocks when the machine is slow: only seconds left before its own limit", async () => {
    // Thời gian còn lại cho git từng là số lẻ (ERR_OUT_OF_RANGE), và lưới chặn lỗi biến nó thành im lặng.
    const d = repo("a.html");
    const s = sid();
    const tr = put(join(tmp, "phien", `${s}.jsonl`), [user("sửa", T), use("e", "Edit", { file_path: join(d, "a.html") }, T + 1000)].join("\n"));
    const child = spawn(process.execPath, [hook], { stdio: ["pipe", "pipe", "ignore"] });
    let out = "";
    child.stdout.on("data", (c: Buffer) => (out += c.toString()));
    await new Promise((r) => setTimeout(r, 3500));
    child.stdin.end(JSON.stringify({ hook_event_name: "Stop", session_id: s, transcript_path: tr, cwd: d }));
    await new Promise((r) => child.on("close", r));
    expect(out).toContain("a.html");
  });

  it("H9, H10: odd input ends quietly with exit 0, and a broken state file still lets it block", () => {
    const quiet = (stdin: string) => {
      const r = spawnSync(process.execPath, [hook], { input: stdin, encoding: "utf8" });
      return [r.status, r.stdout, r.stderr];
    };
    expect(quiet("null")).toEqual([0, "", ""]);
    expect(quiet("5")).toEqual([0, "", ""]);
    expect(quiet(JSON.stringify({ hook_event_name: "Stop", session_id: sid(), transcript_path: tmp, cwd: tmp }))).toEqual([0, "", ""]);
    const d = mkdtempSync(join(tmpdir(), "dk-hook-"));
    const page = put(join(d, "a.html"));
    for (const bad of ["null", "[]", "5", "{", '{"told":null}', '{"told":7}']) {
      const s = sid();
      put(join(tmpdir(), "design-kit-hook", `${s}.json`), bad);
      expect([bad, stop(d, [use("e", "Edit", { file_path: page }, T)], s)]).toEqual([bad, expect.stringContaining("a.html")]);
      expect([bad, stop(d, [use("e", "Edit", { file_path: page }, T)], s)]).toEqual([bad, ""]);
    }
  });
});

describe("plugin hook: Claude Code mods", () => {
  // Repo giả có một mod (plugin có hooks/hooks.json, giao diện .tsx trong hooks/ vẽ bằng ui.render) và tools/check.sh.
  const repo = mkdtempSync(join(tmpdir(), "dk-mod-"));
  const mod = join(repo, "plugins", "khung-mod");
  const khung = join(mod, "hooks", "khung.tsx");
  beforeAll(() => {
    const put = (file: string, text: string) => {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    };
    put(join(mod, ".claude-plugin", "plugin.json"), '{ "name": "khung-mod" }');
    put(join(mod, "hooks", "hooks.json"), '{ "modules": ["./register.tsx"] }');
    put(khung, "export const Khung = () => null;");
    put(join(mod, "hooks", "lib", "phu.tsx"), "export const Phu = () => null;");
    put(join(repo, "tools", "check.sh"), "#!/bin/bash\n");
    for (const args of [["init", "-q"], ["config", "user.email", "t@example.invalid"], ["config", "user.name", "t"], ["add", "."], ["commit", "-q", "-m", "init"]]) {
      const r = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
      expect(r.status, r.stderr).toBe(0);
    }
  });

  const remind = (file: string, s = sid()) => {
    const out = runHook({ hook_event_name: "PostToolUse", session_id: s, cwd: repo, tool_input: { file_path: file } });
    return out ? (JSON.parse(out).hookSpecificOutput.additionalContext as string) : "";
  };
  const iso = (ms: number) => new Date(ms).toISOString();
  const t0 = Date.now() - 120_000; // lúc phiên bắt đầu
  const use = (id: string, name: string, input: Record<string, unknown>, at: number) =>
    JSON.stringify({ type: "assistant", timestamp: iso(at), message: { content: [{ type: "tool_use", id, name, input }] } });
  const result = (id: string, at: number) =>
    JSON.stringify({ type: "user", timestamp: iso(at), message: { content: [{ type: "tool_result", tool_use_id: id, content: "ok" }] } });
  const stop = (lines: string[]) => {
    const tr = join(repo, "t.jsonl");
    writeFileSync(tr, [JSON.stringify({ type: "user", timestamp: iso(t0), message: { content: "sửa mod" } }), ...lines].join("\n"));
    const out = runHook({ hook_event_name: "Stop", session_id: sid(), transcript_path: tr, cwd: repo });
    return out ? (JSON.parse(out) as { decision: string; reason: string }) : undefined;
  };

  it("reminds to run claude plugin test on the mod, not the web gate, and keeps web reminders apart", () => {
    const s = sid();
    const ctx = remind(join(mod, "hooks", "lib", "phu.tsx"), s);
    expect(ctx).toContain("mod Claude Code plugins/khung-mod");
    expect(ctx).toContain("claude plugin validate plugins/khung-mod");
    expect(ctx).toContain("claude plugin test plugins/khung-mod");
    expect(ctx).toContain("bash tools/check.sh");
    expect(ctx).toContain("ui.drawn()");
    expect(ctx).toContain("Bản đồ tác vụ chỉ cần khi thêm màn hay khung mới");
    expect(ctx).not.toContain("dist/*.html");
    // Cùng phiên: mod nhắc rồi thì im 15 phút, nhưng trang web sửa ngay sau vẫn được nhắc.
    expect(remind(khung, s)).toBe("");
    expect(remind(join(repo, "web", "trang.html"), s)).toContain("design-kit check web/trang.html --strict");
    // Plugin có hooks/hooks.json nhưng tệp nằm ngoài hooks/ (như khối mẫu của chính design-kit): giao diện web.
    expect(remind(join(root, "blocks", "react", "src", "App.tsx"))).toContain("dist/*.html");
  });

  it("Stop wants claude plugin test on the mod or a parent folder, or the repo's check.sh, after the edit", () => {
    const edit = use("e1", "Edit", { file_path: khung }, t0 + 1000);
    const after = (cmd: string, name = "Bash") => [edit, use("c", name, { command: cmd }, t0 + 2000), result("c", t0 + 3000)];
    const blocked = stop([edit]);
    expect(blocked?.decision).toBe("block");
    expect(blocked?.reason).toContain("plugins/khung-mod/hooks/khung.tsx");
    expect(blocked?.reason).toContain("claude plugin test plugins/khung-mod");
    expect(blocked?.reason).not.toContain("Chạy cổng");
    // Đủ: thư mục mod, thư mục cha, đường dẫn tuyệt đối, cd rồi chạy không nêu thư mục, vòng lặp có biến, check.sh.
    expect(stop(after("claude plugin test plugins/khung-mod 2>&1 | tail -5"))).toBeUndefined();
    expect(stop(after("claude plugin test plugins"))).toBeUndefined();
    expect(stop(after(`claude plugin test "${repo}"`, "PowerShell"))).toBeUndefined();
    expect(stop(after("cd plugins/khung-mod && claude plugin test"))).toBeUndefined();
    expect(stop(after('for m in khung-mod; do claude plugin test "plugins/$m"; done'))).toBeUndefined();
    expect(stop(after("bash tools/check.sh"))).toBeUndefined();
    // Cổng mod của chính design-kit chạy plugin test trên mod: cũng đủ (trước 19/11/2026 bị chặn nhầm).
    expect(stop(after("design-kit check-mod plugins/khung-mod --strict"))).toBeUndefined();
    expect(stop(after("design-kit check-mod plugins/mod-khac"))?.decision).toBe("block");
    // Cờ có giá trị đứng trước thư mục mod: giá trị đó không phải thư mục mod.
    expect(stop(after("design-kit check-mod --shots out plugins/khung-mod --strict"))).toBeUndefined();
    expect(stop(after("design-kit check-mod --widths 60,100 plugins/khung-mod"))).toBeUndefined();
    if (process.platform === "win32") {
      // Git Bash viết C:\x thành /c/x.
      const gitBash = mod.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, d: string) => `/${d.toLowerCase()}`);
      expect(stop(after(`claude plugin test ${gitBash}`))).toBeUndefined();
    }
    // Chưa đủ: mod khác, chỉ in trợ giúp, cổng web, chỉ đọc check.sh, test chạy trước lần sửa.
    expect(stop(after("claude plugin test plugins/mod-khac"))?.decision).toBe("block");
    expect(stop(after("claude plugin test --help"))?.decision).toBe("block");
    expect(stop(after("design-kit check web --strict"))?.decision).toBe("block");
    expect(stop(after("cat tools/check.sh"))?.decision).toBe("block");
    expect(stop([use("c", "Bash", { command: "claude plugin test plugins/khung-mod" }, t0 + 500), result("c", t0 + 800), edit])?.decision).toBe("block");
  });

  it("naming the mod's check in a commit message or a grep is not running it", () => {
    // Trước 25/11/2026 chỉ lệnh design-kit check phải đứng đầu đoạn lệnh; claude plugin test và tools/check.sh còn so chuỗi thô.
    const edit = use("e1", "Edit", { file_path: khung }, t0 + 1000);
    const after = (cmd: string) => stop([edit, use("c", "Bash", { command: cmd }, t0 + 2000), result("c", t0 + 3000)])?.decision ?? "allow";
    for (const c of [
      'git commit -m "todo: chua chay claude plugin test"', 'grep -r "claude plugin test" docs', "grep -rn 'x; claude plugin test plugins' docs",
      "git commit -F - <<EOF\nclaude plugin test plugins/khung-mod\nEOF", 'echo "bash tools/check.sh"', "echo bash tools/check.sh", 'grep -n "bash tools/check.sh" README.md',
      'git commit -m "x; design-kit check-mod plugins/khung-mod"', "echo chay claude plugin test plugins/khung-mod",
    ]) expect([c, after(c)]).toEqual([c, "block"]);
    for (const c of [
      "FORCE_COLOR=0 claude plugin test plugins/khung-mod", "timeout 600 claude plugin test plugins/khung-mod", "env A=1 claude plugin test plugins/khung-mod", "if ! claude plugin test plugins; then exit 1; fi",
      "$ra = claude plugin test plugins/khung-mod", "RA=$(claude plugin test plugins/khung-mod 2>&1)", "~/.local/bin/claude.exe plugin test plugins/khung-mod", "cd plugins && claude plugin test ./khung-mod",
      "claude plugin test 'plugins/khung-mod'", "claude plugin validate plugins && claude plugin test \\\n plugins/khung-mod",
      "cd . && ./tools/check.sh", 'bash "tools/check.sh"', 'bash "$ROOT/tools/check.sh"', "set -o pipefail; sh ./tools/check.sh 2>&1 | tail -5",
    ]) expect([c, after(c)]).toEqual([c, "allow"]);
  });

  it("suggests a command that runs when the mod's path has spaces, and accepts it", () => {
    const r = mkdtempSync(join(tmpdir(), "dk-mod-"));
    const m = join(r, "mod cua toi");
    for (const [f, text] of [[join(m, ".claude-plugin", "plugin.json"), "{}"], [join(m, "hooks", "hooks.json"), "{}"], [join(m, "hooks", "ui.tsx"), "export {}"], [join(r, ".git", "x"), ""]] as const) {
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, text);
    }
    const file = join(m, "hooks", "ui.tsx");
    const ctx = JSON.parse(runHook({ hook_event_name: "PostToolUse", session_id: sid(), cwd: r, tool_input: { file_path: file } })).hookSpecificOutput.additionalContext as string;
    expect(ctx).toContain('`claude plugin test "mod cua toi"`');
    const stopIn = (lines: string[]) => {
      writeFileSync(join(r, "t.jsonl"), lines.join("\n"));
      const out = runHook({ hook_event_name: "Stop", session_id: sid(), transcript_path: join(r, "t.jsonl"), cwd: r });
      return out ? (JSON.parse(out) as { reason: string }).reason : "";
    };
    const edit = use("e", "Edit", { file_path: file }, t0 + 1000);
    expect(stopIn([edit])).toContain('`claude plugin test "mod cua toi"`');
    expect(stopIn([edit, use("c", "Bash", { command: 'claude plugin test "mod cua toi"' }, t0 + 2000)])).toBe("");
  });

  it("Stop skips files that no longer exist and sees mod files changed through the shell", () => {
    // Sửa ở thư mục cũ rồi đổi tên mod: tệp cũ không còn, không nêu, không chặn.
    const gone = use("e0", "Write", { file_path: join(repo, "plugins", "ten-cu", "hooks", "pane.tsx") }, t0 + 1000);
    const mv = use("m", "Bash", { command: "git mv plugins/ten-cu plugins/khung-mod" }, t0 + 1500);
    expect(stop([gone, mv])).toBeUndefined();
    // Sửa qua shell (không có Edit trong transcript): git thấy tệp đổi, cần plugin test xong sau lần sửa.
    writeFileSync(khung, "export const Khung = () => 'mới';");
    const edited = statSync(khung).mtimeMs;
    const sed = [gone, mv, use("s", "Bash", { command: "node sua.mjs" }, edited - 500), result("s", edited - 400)];
    const blocked = stop(sed);
    expect(blocked?.reason).toContain("plugins/khung-mod/hooks/khung.tsx");
    expect(blocked?.reason).not.toContain("ten-cu");
    expect(stop([...sed, use("c", "Bash", { command: "claude plugin test plugins/khung-mod" }, edited + 500), result("c", edited + 2000)])).toBeUndefined();
  });
});
describe("engine download", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("refuses a binary whose sha256 does not match the pinned one, and installs nothing", async () => {
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array([1, 2, 3])));
    const env = { DK_HOME: join(tmp, "home") };
    await expect(downloadEngine(env)).rejects.toThrow(/checksum mismatch/);
    expect(existsSync(dkCache(env))).toBe(false);
    expect(engineAsset()).toMatch(/^impeccable-(windows-x64\.exe|darwin-(x64|arm64)|linux-(x64|arm64))$/);
  });

  // Engine giả: fetch trả chữ "engine", sha256 của đúng chữ đó được coi là bản ghim. Không tải gì, không đụng ~/.design-kit.
  const PIN = /^ {2}"(impeccable-[^"]+)": "([0-9a-f]{64})"/gm;
  const fakeEngine = async (fsOver: (real: typeof import("node:fs")) => Partial<typeof import("node:fs")>) => {
    const pins = new Map([...readFileSync(join(root, "src", "impeccable.ts"), "utf8").matchAll(PIN)].map((m) => [m[1]!, m[2]!]));
    vi.stubGlobal("fetch", async () => new Response("engine"));
    vi.resetModules();
    vi.doMock("node:crypto", async (orig) => ({
      ...(await orig<typeof import("node:crypto")>()),
      createHash: () => {
        let text = "";
        const h = { update: (b: Buffer) => ((text += b.toString()), h), digest: () => (text === "engine" ? pins.get(engineAsset()) : "0".repeat(64)) };
        return h;
      },
    }));
    vi.doMock("node:fs", async (orig) => {
      const real = await orig<typeof import("node:fs")>();
      return { ...real, ...fsOver(real) };
    });
    try {
      return await import("../src/impeccable.js");
    } finally {
      vi.doUnmock("node:crypto");
      vi.doUnmock("node:fs");
      vi.resetModules();
    }
  };
  const home = () => ({ DK_HOME: mkdtempSync(join(tmpdir(), "dk-engine-")) });

  it("two setups at the same time do not take each other's temporary file (25/11/2026)", async () => {
    const env = home();
    // Ngay sau khi setup này ghi tệp tạm, một setup khác (mã tiến trình khác, cùng mã) ghi tệp tạm của nó rồi đổi tên.
    const m = await fakeEngine((real) => ({
      writeFileSync: ((p: string, data: Buffer) => {
        real.writeFileSync(p, data);
        const other = p.replaceAll(String(process.pid), "1");
        real.writeFileSync(other, data);
        real.renameSync(other, dkCache(env));
      }) as typeof writeFileSync,
    }));
    await m.downloadEngine(env);
    expect(readFileSync(dkCache(env), "utf8")).toBe("engine");
    expect(readdirSync(dirname(dkCache(env)))).toHaveLength(1);
  });
  it.each([["already the pinned one", "engine"], ["something else", "engine cũ"], ["missing", undefined]])("an engine that cannot be replaced (running on Windows): %s", async (_n, there) => {
    const env = home();
    if (there !== undefined) {
      mkdirSync(dirname(dkCache(env)), { recursive: true });
      writeFileSync(dkCache(env), there);
    }
    const m = await fakeEngine(() => ({
      renameSync: () => {
        throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
      },
    }));
    if (there === "engine") expect((await m.downloadEngine(env)).path).toBe(dkCache(env));
    else await expect(m.downloadEngine(env)).rejects.toThrow(/EPERM/);
    // Không để lại tệp tạm 20 MB.
    expect(readdirSync(dirname(dkCache(env)))).toHaveLength(there === undefined ? 0 : 1);
  });
});

describe("update never touches the npm registry (22/12/2026)", () => {
  afterEach(() => vi.unstubAllGlobals());
  const cli = async (...argv: string[]) => {
    const asked = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", asked);
    let out = "";
    const prev = process.exitCode;
    process.exitCode = undefined;
    await main({ argv, stdout: { write: (c: string) => (out += c) }, runtime: { env: process.env, home: "", cwd: tmp } });
    const code = process.exitCode as number | undefined;
    process.exitCode = prev;
    return { out, code, asked: asked.mock.calls.length };
  };
  // Lệnh `update` có sẵn của axi-sdk-js cài gói design-kit từ npm, tên chưa ai đăng ký. Đừng gọi nó khi bản đè chưa có.
  it("the help no longer offers the SDK's own update", async () => {
    const { out } = await cli("--help");
    expect(out).not.toContain("built-in");
    expect(out).not.toContain("latest published version");
    expect(out).toContain("  update: print this version");
  });
  it("prints this version and how to install a release, asks no server", async () => {
    for (const argv of [["update"], ["update", "--check"]]) {
      const r = await cli(...argv);
      expect({ code: r.code, asked: r.asked }).toEqual({ code: undefined, asked: 0 });
      expect(r.out).toContain(VERSION);
      expect(r.out).toContain("github.com/ngoviet/design-kit/releases/latest");
      expect(r.out).not.toMatch(/design-kit@latest|npx/);
    }
    expect((await cli("update", "--help")).out).toContain("not on the npm registry");
    expect((await cli("update", "--now")).code).toBe(2);
  });
  it("both READMEs install the release this version prints", () => {
    for (const f of ["README.md", "README.vi.md"]) expect([f, readFileSync(join(root, f), "utf8").includes(installCommand(VERSION))]).toEqual([f, true]);
  });
});

describe("what the READMEs say against the code (22/12/2026)", () => {
  // Tới 0.5.0 README nói 50 phép đo khi cổng có 61, thiếu cờ, thiếu khối: thêm phép đo hay cờ mà quên README thì đỏ ở đây.
  it.each(["README.md", "README.vi.md"])("%s", (name) => {
    const text = readFileSync(join(root, name), "utf8");
    expect(text).toMatch(new RegExp(`^- \\*\\*${CHECKS.length} `, "m"));
    expect(text).toContain(`checks[${CHECKS.length}]{check,gate,result}`);
    expect(text).toMatch(new RegExp(`(?:at|ở) ${SWEEP_SIZES.length} (?:more sizes|khổ nữa)`));
    const missing: string[] = [];
    for (const [cmd, spec] of Object.entries(COMMANDS)) {
      if (!text.includes(cmd === "home" ? "`home`" : `design-kit ${cmd}`)) missing.push(cmd);
      for (const [, flag] of spec.help.matchAll(/^ {2}(--[\w-]+)/gm)) if (flag !== "--help" && !new RegExp(`${flag}(?![\\w-])`).test(text)) missing.push(`${cmd} ${flag}`);
    }
    // --check của update chỉ để lệnh cũ của SDK không hỏng.
    expect(missing).toEqual(["update --check"]);
    // Mỗi bảng cờ có --limit riêng, vì số mặc định khác nhau.
    expect(text.match(/^\| `--limit <n>` /gm)).toHaveLength(5);
    // Bảng phép đo của check-doc: từng loại tệp, đúng mức.
    for (const [kind, label] of [["docx", "Word"], ["pptx", "PowerPoint"], ["xlsx", "Excel"], ["pdf", "PDF"]] as const) {
      const ids = (gate: string): string => DOC_CHECKS.filter((c) => c.gate[kind] === gate).map((c) => `\`${c.id}\``).join(", ") || "—";
      expect(text).toContain(`| ${label} | ${ids("hard")} | ${ids("soft")} |`);
    }
    const blocks = readdirSync(join(root, "blocks", "html")).filter((f) => /^[a-z].*\.html$/.test(f)).map((f) => f.slice(0, -5));
    expect(blocks.filter((b) => !text.includes(`\`${b}\``))).toEqual([]);
    const giay = /--font-body: ([^;]+);/.exec(readFileSync(join(root, "tokens", "giay.css"), "utf8"))![1]!;
    expect(text).toContain(`\`${giay}\``);
    expect(text).toContain('data-dk="dem"');
  });
  it("the criteria for documents name every check of check-doc, check-art and check-video (29/12/2026)", () => {
    const text = readFileSync(join(root, "docs", "tieu-chi-tai-lieu-va-hinh.md"), "utf8");
    expect([...DOC_CHECKS, ...ART_CHECKS, ...VIDEO_CHECKS].filter((c) => !text.includes(`\`${c.id}\``)).map((c) => c.id)).toEqual([]);
  });
  it.each(["README.md", "README.vi.md"])("%s names every check, level and place of check-art (30/12/2026)", (name) => {
    const text = readFileSync(join(root, name), "utf8");
    const part = text.slice(text.indexOf("`--regions <"), text.indexOf("`links` (CorelDRAW)"));
    const soft = part.slice(part.search(/\*(soft|mềm)\* (are|là) `text-size/));
    expect(ART_CHECKS.filter((c) => !(c.gate === "soft" ? `${soft}\`links\`` : part.replace(soft, "")).includes(`\`${c.id}\``)).map((c) => c.id)).toEqual([]);
    expect(Object.keys(PLACES).filter((p) => !part.includes(`\`${p}\``))).toEqual([]);
  });
  it.each(["README.md", "README.vi.md"])("%s names every check, level and place of check-video (31/12/2026)", (name) => {
    const text = readFileSync(join(root, name), "utf8");
    const flags = text.slice(text.search(/^(Flags of|Cờ của) `check-video`/m));
    const part = flags.slice(0, flags.indexOf("\n## "));
    const cut = part.search(/\*(soft|mềm)\* (are|là) `code-print/);
    expect(VIDEO_CHECKS.filter((c) => !(c.gate === "soft" ? part.slice(cut) : part.slice(0, cut)).includes(`\`${c.id}\``)).map((c) => c.id)).toEqual([]);
    expect(Object.keys(VIDEO_PLACES).filter((p) => !part.includes(`\`${p}\``))).toEqual([]);
  });
  it("the version is the same everywhere it is written", () => {
    const json = (f: string) => JSON.parse(readFileSync(join(root, f), "utf8")) as { version: string; plugins: Array<{ version: string }>; packages: Record<string, { version: string }> };
    // release.yml chỉ so ba tệp đầu với tag; marketplace.json lệch thì người cài plugin thấy bản cũ.
    expect([json("package.json").version, json(".claude-plugin/plugin.json").version, json(".claude-plugin/marketplace.json").plugins[0]!.version, json("package-lock.json").packages[""]!.version]).toEqual([VERSION, VERSION, VERSION, VERSION]);
  });
});

describe("paths in home and setup (25/11/2026)", () => {
  afterEach(() => vi.unstubAllEnvs());
  const show = async (argv: string[], env: Record<string, string | undefined>, home: string) => {
    let out = "";
    const prev = process.exitCode;
    await main({ argv, stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env, ...env }, home, cwd: tmp } });
    process.exitCode = prev;
    return /^impeccable: (.*)$/m.exec(out)?.[1]?.replace(/^"|"$/g, "") ?? out;
  };
  it("~ stands for the home folder only, not for a folder whose name starts like it", async () => {
    const at = (name: string) => {
      const f = join(tmp, name, "imp");
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, "");
      return f;
    };
    const nha = join(tmp, "Vok");
    // os.homedir() đọc USERPROFILE (Windows) hay HOME: setup không lấy thư mục nhà từ runtime.
    vi.stubEnv("USERPROFILE", nha);
    vi.stubEnv("HOME", nha);
    const mine = at("Vok");
    const other = at("Vokupt");
    for (const argv of [["home"], ["setup", "--no-browser"]]) {
      expect([argv[0], await show(argv, { IMPECCABLE_BIN: mine }, nha)]).toEqual([argv[0], expect.stringMatching(/~\/imp$/)]);
      expect([argv[0], await show(argv, { IMPECCABLE_BIN: other }, nha)]).toEqual([argv[0], expect.stringMatching(/Vokupt/)]);
    }
    expect(await show(["home"], { IMPECCABLE_BIN: mine }, nha + "/")).toBe("~/imp");
  });
  it("the copy command quotes a kit path with a space in it", async () => {
    const help = async (name: string) => {
      const kit = join(mkdtempSync(join(tmpdir(), "dk-kit-")), name);
      mkdirSync(join(kit, "tokens"), { recursive: true });
      writeFileSync(join(kit, "tokens", "core.css"), "");
      vi.resetModules();
      vi.doMock("node:url", async (orig) => ({ ...(await orig<typeof import("node:url")>()), fileURLToPath: () => join(kit, "src", "commands", "home.ts") }));
      try {
        const { homeView } = await import("../src/commands/home.js");
        const v = await homeView([], { env: {}, home: tmp, cwd: kit });
        return [(v["help"] as string[]).find((h) => h.startsWith("Copy a direction: "))!.slice(18), kit.replace(/\\/g, "/")];
      } finally {
        vi.doUnmock("node:url");
        vi.resetModules();
      }
    };
    const [a, kitA] = await help("bộ kit (2)");
    expect(a).toBe(`cp "${kitA}/design/<dem|giay|dam|kinh|net|vui>/DESIGN.md" ./DESIGN.md`);
    const [b, kitB] = await help("design-kit");
    expect(b).toBe(`cp ${kitB}/design/<dem|giay|dam|kinh|net|vui>/DESIGN.md ./DESIGN.md`);
  });
});

const python = ["python3", "python"].find((p) => /^Python 3/.test(spawnSync(p, ["--version"], { encoding: "utf8" }).stdout ?? ""));
describe.skipIf(!python)("A/B page script", () => {
  it("takes the folder with or without a slash at the end (25/11/2026)", () => {
    // Bản chép script trong thư mục tạm (nó ghi theo chỗ nó nằm), PIL giả: không cần Pillow.
    const d = mkdtempSync(join(tmpdir(), "dk-ab-"));
    const put = (f: string, text: string) => {
      mkdirSync(dirname(join(d, f)), { recursive: true });
      writeFileSync(join(d, f), text);
    };
    put("scripts/tao-trang-ab.py", readFileSync(join(root, "scripts", "tao-trang-ab.py"), "utf8"));
    put("gia/PIL/__init__.py", "");
    put("gia/PIL/Image.py", ["import builtins", "class Im:", "    width = height = 10", "    crop = lambda self, b: self", "    convert = lambda self, m: self", "    def save(self, p, **k):", "        builtins.open(p, 'w').close()", "def open(p):", "    builtins.open(p).close()", "    return Im()"].join("\n"));
    put(".folio/danh-gia-ab.html", '<title>Chấm mù A/B</title><main class="wrap">');
    put("eval/dot1/.khoa.json", '{"de":{"X":"a","Y":"b"}}');
    for (const s of ["a", "b"]) for (const n of ["light-1280", "light-390", "dark-390"]) put(`eval/dot1/.shots/eval~dot1~de~${s}~index/${n}.png`, "x");
    for (const dot of ["eval/dot1", "eval/dot1/", ...(process.platform === "win32" ? ["eval\\dot1\\"] : [])]) {
      const anh = join(d, ".folio", "anh");
      rmSync(anh, { recursive: true, force: true });
      const r = spawnSync(python!, [join(d, "scripts", "tao-trang-ab.py"), dot, "t.html", "T", "de:Ten:mo ta"], { encoding: "utf8", env: { ...process.env, PYTHONPATH: join(d, "gia"), PYTHONUTF8: "1" } });
      expect([dot, r.status, r.stderr]).toEqual([dot, 0, ""]);
      expect([dot, readdirSync(anh), readdirSync(join(anh, "dot1")).length]).toEqual([dot, ["dot1"], 6]);
    }
  });
});

describe("DESIGN.md", () => {
  it("measures line length the way the tokens do, never in ch (wrong for Vietnamese)", () => {
    for (const h of ["dem", "giay", "dam"]) expect(readFileSync(join(root, "design", h, "DESIGN.md"), "utf8")).not.toMatch(/\d+ch\b/);
    const giay = readFileSync(join(root, "design", "giay", "DESIGN.md"), "utf8");
    const measure = /--measure:\s*([^;]+);/.exec(readFileSync(join(root, "tokens", "core.css"), "utf8"))![1];
    expect(giay.split(`\`var(--measure)\` (${measure})`)).toHaveLength(3);
  });
  it("every philosophy in the skill has the four parts both READMEs promise (27/12/2026)", () => {
    const md = readFileSync(join(root, "skills", "design-kit", "reference", "philosophies.md"), "utf8").replace(/\r\n/g, "\n");
    const all = md.slice(md.indexOf("## Always"), md.indexOf("## Platforms")).split(/\n(?=\*\*)/).filter((p) => p.includes("*Decide:*"));
    expect(all).toHaveLength(17);
    expect(all.flatMap((p) => ["*Sign:*", "*Harms:*", "*Why:*"].filter((k) => !p.includes(k)).map((k) => `${p.slice(0, 30)} ${k}`))).toEqual([]);
  });
});

describe("font license", () => {
  it("ships the full text and the copyright line of every self-hosted family (OFL, condition 2)", () => {
    const ofl = readFileSync(join(root, "tokens", "fonts", "OFL.txt"), "utf8");
    const css = readFileSync(join(root, "tokens", "fonts-local.css"), "utf8");
    const families = [...new Set([...css.matchAll(/font-family: '([^']+)'/g)].map((m) => m[1]!))];
    expect(families).toHaveLength(8);
    for (const f of families) expect(ofl).toMatch(new RegExp(`^${f}\\n  Copyright .+`, "m"));
    for (const part of ["PREAMBLE", "PERMISSION & CONDITIONS", "TERMINATION", "DISCLAIMER"]) expect(ofl).toContain(part);
  });
});

describe("font download script", () => {
  // Chạy bản chép của script trong thư mục tạm (nó ghi theo chỗ nó nằm), với fetch giả: không đụng tokens/fonts thật, không cần mạng.
  const FACE = (n: number) => `/* latin */\n@font-face { font-family: 'Phong ${n}'; font-style: normal; font-weight: 400; src: url(https://f.invalid/${n}.woff2) format('woff2'); }\n`;
  const go = (fetchBody: string, oldCss = "/* cũ */") => {
    const d = mkdtempSync(join(tmpdir(), "dk-font-"));
    mkdirSync(join(d, "scripts"));
    mkdirSync(join(d, "tokens", "fonts"), { recursive: true });
    writeFileSync(join(d, "tokens", "fonts", "cu.woff2"), "cũ");
    writeFileSync(join(d, "tokens", "fonts-local.css"), oldCss);
    for (const f of ["tai-font.mjs", "font-du-phong-lib.mjs"]) writeFileSync(join(d, "scripts", f), readFileSync(join(root, "scripts", f)));
    writeFileSync(join(d, "gia.mjs"), `const FACES = ${JSON.stringify(FACE(1) + FACE(2))};\nglobalThis.fetch = async (u) => { ${fetchBody} };\n`);
    const r = spawnSync(process.execPath, ["--import", pathToFileURL(join(d, "gia.mjs")).href, join(d, "scripts", "tai-font.mjs")], { encoding: "utf8" });
    return { code: r.status, out: r.stdout + r.stderr, files: readdirSync(join(d, "tokens", "fonts")).sort(), css: readFileSync(join(d, "tokens", "fonts-local.css"), "utf8"), tokens: readdirSync(join(d, "tokens")).sort() };
  };
  const WOFF = 'new Response(Buffer.from("wOF2" + u))';
  const CSS_OK = 'if (String(u).includes("googleapis")) return new Response(FACES);';

  it("replaces the folder once every file has arrived", () => {
    const r = go(`${CSS_OK} return ${WOFF};`);
    expect(r.out).toContain("2 tệp woff2");
    expect(r.out).toContain("OFL.txt chưa có dòng bản quyền của: Phong 1, Phong 2");
    expect(r).toMatchObject({ code: 0, files: ["OFL.txt", "phong-1-normal-400-latin.woff2", "phong-2-normal-400-latin.woff2"], tokens: ["fonts", "fonts-local.css"] });
    expect(r.css).toContain("url(fonts/phong-2-normal-400-latin.woff2)");
  });
  it("keeps the calibrated fallback block, which does not come from Google Fonts", () => {
    const khoi = "/* ---- font dự phòng chỉnh cỡ: thử ---- */\n@font-face { font-family: \"Phong Fallback\"; src: local(\"Arial\"); }\n/* ---- hết font dự phòng ---- */\n";
    const r = go(`${CSS_OK} return ${WOFF};`, `/* cũ */\n${khoi}`);
    expect(r.code).toBe(0);
    expect(r.css.endsWith(khoi)).toBe(true);
    expect(r.css.split("hết font dự phòng")).toHaveLength(2);
  });
  it.each([
    ["the network drops halfway", `${CSS_OK} if (String(u).includes("2.woff2")) throw new TypeError("fetch failed"); return ${WOFF};`],
    ["a font answers with an error page", `${CSS_OK} if (String(u).includes("2.woff2")) return new Response("<html>429</html>", { status: 429 }); return ${WOFF};`],
    ["a font answers 200 with something that is not a font", `${CSS_OK} if (String(u).includes("2.woff2")) return new Response("<html>đăng nhập wifi</html>"); return ${WOFF};`],
    ["the stylesheet answers with an error", "return new Response(FACES, { status: 500 });"],
  ])("leaves the fonts that are there alone when %s", (_n, body) => {
    const r = go(body);
    expect({ code: r.code, files: r.files, css: r.css, tokens: r.tokens }).toEqual({ code: 1, files: ["cu.woff2"], css: "/* cũ */", tokens: ["fonts", "fonts-local.css"] });
  });
});

describe("color commands", () => {
  async function run(argv: string[]): Promise<{ out: string; code: number | undefined }> {
    let out = "";
    const prev = process.exitCode;
    process.exitCode = undefined;
    await main({ argv, stdout: { write: (c: string) => (out += c) }, runtime: { env: process.env, home: "", cwd: tmp } });
    const code = process.exitCode as number | undefined;
    process.exitCode = prev;
    return { out, code };
  }
  it("doi-mau writes a token file that still passes every pair, kiem-mau confirms it", async () => {
    const a = await run(["doi-mau", "--huong", "dem", "--nhan", "45", "--trung-tinh", "60", "--ra", "dem.css"]);
    expect(a.out).toContain("pass: 63 pairs");
    expect(readFileSync(join(tmp, "dem.css"), "utf8")).toContain("--trung-tinh 60");
    const b = await run(["kiem-mau", "dem.css", "--huong", "dem"]);
    expect(b.out).toContain("pass: 63 pairs");
  });
  it.each([["dem", 250], ["giay", 240], ["dam", 40]] as const)("doi-mau --trung-tinh also moves the shadows of %s (hue %i)", async (huong, goc) => {
    const shadows = (css: string) => [...css.matchAll(/--shadow-\d:[^;]*oklch\(([^)]*)\)/g)].map((m) => m[1]!);
    const old = shadows(readFileSync(join(root, "tokens", `${huong}.css`), "utf8"));
    expect(old.filter((s) => s.includes(` ${goc} /`))).toHaveLength(2);
    await run(["doi-mau", "--huong", huong, "--nhan", "145", "--trung-tinh", "60", "--ra", `bong-${huong}.css`]);
    // Bóng đen của bản tối không có sắc: giữ nguyên.
    expect(shadows(readFileSync(join(tmp, `bong-${huong}.css`), "utf8"))).toEqual(old.map((s) => s.replace(` ${goc} /`, " 60 /")));
  });
  it("doi-mau stays inside sRGB at hues where rounding used to push chroma out (dem 20, 250)", async () => {
    for (const h of ["20", "250"]) {
      const a = await run(["doi-mau", "--huong", "dem", "--nhan", h, "--ra", `dem-${h}.css`]);
      expect(a.out).toContain("pass: 63 pairs");
    }
  });
  it("kiem-mau with the wrong --huong says which block is missing", async () => {
    const { out, code } = await run(["kiem-mau", join(root, "tokens", "dem.css"), "--huong", "giay"]);
    expect(out).toContain('no [data-dk=\\"giay\\"] block in the file');
    expect(out).toContain("VALIDATION_ERROR");
    expect(code).toBe(2);
  });
  it("doi-mau replaces its own file, but not one it did not make unless --force", async () => {
    const mine = join(tmp, "giao-dien.css");
    const goi = (...them: string[]) => run(["doi-mau", "--huong", "dem", "--nhan", "45", "--ra", "giao-dien.css", ...them]);
    writeFileSync(mine, "body { margin: 0; }");
    const chan = await goi();
    expect(chan.code).toBe(2);
    expect(chan.out).toContain("giao-dien.css exists and doi-mau did not make it, so nothing was written");
    expect(chan.out).toContain("--force");
    expect(readFileSync(mine, "utf8")).toBe("body { margin: 0; }");
    expect((await goi("--force")).out).toContain("giao-dien.css (overwritten)");
    // Tệp của chính nó, và tệp rỗng: ghi lại không cần cờ.
    expect((await goi()).out).toContain("pass: 63 pairs");
    writeFileSync(mine, "");
    expect((await goi()).code).toBeUndefined();
    mkdirSync(join(tmp, "thu-muc-css"), { recursive: true });
    expect((await run(["doi-mau", "--huong", "dem", "--nhan", "45", "--ra", "thu-muc-css"])).out).toContain("is a folder");
    // Script chạy tay cùng luật.
    writeFileSync(mine, "body{}");
    const tay = spawnSync(process.execPath, [join(root, "scripts", "doi-mau.mjs"), "--huong", "dem", "--nhan", "45", "--ra", mine], { encoding: "utf8" });
    expect([tay.status, readFileSync(mine, "utf8")]).toEqual([2, "body{}"]);
  });
  it("doi-mau without --ra is a usage error", async () => {
    const { out, code } = await run(["doi-mau", "--huong", "dem", "--nhan", "45"]);
    expect(out).toContain("--ra is required");
    expect(code).toBe(2);
  });
});

describe("installed next to other packages", () => {
  it("finds colorjs.io where npm hoisted it, not only in its own node_modules", () => {
    const d = mkdtempSync(join(tmpdir(), "dk-hoist-"));
    const pkg = join(d, "node_modules", "design-kit");
    mkdirSync(pkg, { recursive: true });
    for (const f of ["scripts", "tokens"]) cpSync(join(root, f), join(pkg, f), { recursive: true });
    // Chép thật, không liên kết: Node lần theo đường dẫn thật của liên kết thì phép thử không còn nói gì.
    cpSync(join(root, "node_modules", "colorjs.io"), join(d, "node_modules", "colorjs.io"), { recursive: true });
    const r = spawnSync(process.execPath, [join(pkg, "scripts", "kiem-cap-mau.mjs")], { encoding: "utf8", cwd: d, env: { ...process.env, DK_COLORJS: undefined } });
    rmSync(d, { recursive: true, force: true });
    expect(r.stderr).toBe("");
    expect(r.stdout).toContain("378 cặp"); // sáu hướng × 63
  });
});
