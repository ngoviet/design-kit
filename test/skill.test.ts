// SKILL.md của plugin: thân dưới 5 nghìn token, mọi tệp và khối nó nhắc tới đều có thật, và không tệp tham khảo nào bị bỏ quên.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/registry.js";

const root = join(__dirname, "..");
const dir = join(root, "skills", "design-kit");
const text = readFileSync(join(dir, "SKILL.md"), "utf8");
const [, head = "", body = ""] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
const refs = readdirSync(join(dir, "reference")).filter((f) => f.endsWith(".md"));
const blocks = readdirSync(join(root, "blocks", "html")).filter((f) => f.endsWith(".html")).map((f) => f.slice(0, -5));

describe("skills/design-kit/SKILL.md", () => {
  it("has a front matter Claude Code can read: LF only, a description it does not cut", () => {
    expect(text).not.toContain("\r");
    expect(head).toMatch(/^name: design-kit$/m);
    const about = /^description: (.*)$/m.exec(head)?.[1] ?? "";
    expect(about.length).toBeGreaterThan(200);
    expect(about.length).toBeLessThanOrEqual(1536);
  });

  // 11.400 ký tự đo được 4,7 nghìn token, 11.825 ký tự 4,9 nghìn (Claude Code 2.1.354, 01/01/2027; cách đo: .claude/rules/plugin-hook.md).
  // Vượt thì chuyển phần tra cứu sang reference/, đừng nâng số này.
  it("stays under 5,000 tokens", () => {
    expect(body.length).toBeGreaterThan(5000);
    expect(body.length).toBeLessThanOrEqual(11_800);
  });

  it("names every reference file, and only files that exist", () => {
    for (const f of refs) expect(body, f).toContain(f);
    const named = new Set([...body.matchAll(/`(?:reference\/)?([a-z-]+\.md)`/g)].map((m) => m[1]!));
    for (const f of named) expect(refs, f).toContain(f);
    // Các tệp tham khảo dẫn sang nhau cũng vậy.
    for (const f of refs) for (const m of readFileSync(join(dir, "reference", f), "utf8").matchAll(/`(?:reference\/)?([a-z]+(?:-[a-z]+)*\.md)`/g)) expect(refs, `${f} → ${m[1]}`).toContain(m[1]);
  });

  it("names every block, here and in reference/blocks.md", () => {
    const table = readFileSync(join(dir, "reference", "blocks.md"), "utf8");
    for (const b of blocks) {
      expect(body, b).toContain(`\`${b}\``);
      expect(table, b).toContain(`| \`${b}\``);
    }
    for (const m of table.matchAll(/^\| `([a-z-]+)`/gm)) expect(blocks, m[1]).toContain(m[1]);
    for (const m of body.matchAll(/`([a-z-]+)`\*/g)) expect(table, `${m[1]} has a React version`).toContain(`| \`${m[1]}\` (+React)`);
  });

  it("keeps the section numbers other files point to, and names only commands that exist", () => {
    for (const s of ["## 1. ", "## 2. ", "## 2b. ", "## 2c. ", "## 3. "]) expect(body, s).toContain(`\n${s}`);
    const names = [...body.matchAll(/(?:`|^)design-kit ([a-z][a-z-]+)|`((?:check|fix)-[a-z]+)/gm)].map((m) => m[1] ?? m[2]!);
    expect(names.length).toBeGreaterThan(8);
    for (const c of names) expect(Object.keys(COMMANDS), c).toContain(c);
  });

  it("points only at kit files that exist", () => {
    for (const f of ["tokens/fonts.css", "tokens/core.css", "tokens/fonts-local.css", "tokens/fonts", "tokens/themes.css", "blocks/html/_base.css", "docs/tieu-chi.md"]) {
      expect(body, f).toContain(f);
      expect(existsSync(join(root, f)), f).toBe(true);
    }
  });
});
