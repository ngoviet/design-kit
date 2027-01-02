import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCommandArgs } from "../args.js";
import { ENGINE_VERSION, findImpeccable, unpinnedEngine } from "../impeccable.js";
import type { Runtime } from "../runtime.js";

export const HOME_HELP = `usage: design-kit home
description: Where the kit is, which directions and blocks it holds, and which tools the gate will use. Same as running with no arguments
`;

/** Thư mục gốc của design-kit (chứa tokens/, design/, blocks/), từ dist/bin/ hoặc src/commands/. */
export function kitRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 4; i++) {
    if (existsSync(join(dir, "tokens", "core.css"))) return dir;
    dir = dirname(dir);
  }
  return dir;
}

/** Đường dẫn rút gọn bằng ~. Chỉ khi nằm trong thư mục nhà: C:/Users/Vok không phải nhà của C:/Users/Vokupt. */
export function tilde(p: string, home: string): string {
  const h = home.replace(/[\\/]+$/, "");
  if (!h || p.slice(0, h.length).toLowerCase() !== h.toLowerCase() || !/^([\\/]|$)/.test(p.slice(h.length))) return p;
  return `~${p.slice(h.length).replace(/\\/g, "/")}`;
}

/** Lệnh chép một hướng về dự án: đường dẫn có dấu cách hay ký tự shell thì bọc nháy. */
export function copyHint(root: string): string {
  const src = `${root.replace(/\\/g, "/")}/design/<dem|giay|dam|kinh|net|vui>/DESIGN.md`;
  return `cp ${/[\s()&;'`$]/.test(root) ? `"${src}"` : src} ./DESIGN.md`;
}

const list = (dir: string, ext: string): string[] =>
  existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort() : [];

export async function homeView(args: string[], rt: Runtime): Promise<Record<string, unknown>> {
  parseCommandArgs("home", args);
  const root = kitRoot();
  const directions = existsSync(join(root, "design")) ? readdirSync(join(root, "design")).sort() : [];
  const html = list(join(root, "blocks", "html"), ".html");
  const react = list(join(root, "blocks", "react", "src", "blocks"), ".tsx");
  // IMPECCABLE_BIN trỏ sai thì màn này vẫn phải hiện, kèm đúng câu báo lỗi.
  let imp: string | undefined;
  let impError: string | undefined;
  let stray: string | undefined;
  try {
    imp = findImpeccable(rt.env);
    stray = unpinnedEngine(imp, rt.env);
  } catch (e) {
    impError = (e as Error).message;
  }
  return {
    kit: root.replace(/\\/g, "/"),
    directions: directions.length ? directions.map((d) => `${d} (design/${d}/DESIGN.md)`).join(", ") : "0 directions found",
    blocks: `${html.length} html: ${html.join(", ") || "none"}; ${react.length} react: ${react.join(", ") || "none"}`,
    impeccable: impError ?? (imp ? `${tilde(imp, rt.home)}${stray ? ` (${stray}: run \`design-kit setup --download\` for the pinned ${ENGINE_VERSION})` : ""}` : "not found: run `design-kit setup`, or set IMPECCABLE_BIN"),
    browser: rt.env["DK_BROWSER"] ? `DK_BROWSER=${rt.env["DK_BROWSER"]}` : "Edge, else Chrome (playwright-core channel), else Playwright's Chromium",
    project: `${rt.cwd.replace(/\\/g, "/")}: DESIGN.md ${existsSync(join(rt.cwd, "DESIGN.md")) ? "yes" : "no"}, PRODUCT.md ${existsSync(join(rt.cwd, "PRODUCT.md")) ? "yes" : "no"}`,
    // Chủ yêu cầu 09/11/2026: mọi quy trình, phức tạp đến mấy, phải dễ như phần hướng dẫn trong game.
    workflow: [
      "Before markup, write a task map: the user's main tasks, their steps, and where a first-time user would hesitate",
      "Cover every hesitation point: > 3 steps → step-by-step flow naming the next step (trinh-tu); first use → \"Bắt đầu\" checklist (bat-dau); unclear control → just-in-time tip beside it (bat-dau); empty screen → teach the first action (trang-thai); reversible action → Undo (thong-bao)",
      "No up-front tour; smart defaults; errors say how to fix. Make each guided state reachable (?buoc=2, ?lan-dau=1 or <page>.steps.json) so the gate measures it",
    ],
    help: [
      "Write the task map first (skill design-kit, section 2b), then build from the closest block",
      "Run `design-kit check <file|dir|url>` before calling a page done",
      "Word, PowerPoint, Excel or PDF: `design-kit check-doc <file|dir>`, then `design-kit fix-doc <file> --ra <new file>` for a repaired copy",
      "An ad, post, cover, flyer or its design file (PNG, Photoshop, Illustrator, PDF from Canva): `design-kit check-art <file>`",
      "A video, an animated GIF or captions: `design-kit check-video <file>`",
      ...(existsSync(join(rt.cwd, "DESIGN.md")) ? [] : [`Copy a direction: ${copyHint(root)}`]),
    ],
  };
}
