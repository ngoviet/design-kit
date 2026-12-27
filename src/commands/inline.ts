import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { type FlagSpec, parseCommandArgs } from "../args.js";
import { serveRoot } from "../browser.js";
import { fail } from "../errors.js";
import type { Runtime } from "../runtime.js";
import { pageWeight, weightDetail } from "../standalone.js";

export const INLINE_HELP = `usage: design-kit inline <page.html> [--ra <out.html>] [--dry-run]
description: Make a page that opens on its own. The Claude app's browser pane opens file:///page.html as a data: URL, so a <link rel="stylesheet"> with a relative path never loads and the page shows bare Times text. This puts each such stylesheet into the page as a <style> in the same place (cascade order unchanged), inlines its relative @imports (one with a condition becomes an @media, @supports or @layer block) and rebases its url()s. A sheet loaded without blocking (media="print" or rel="preload" with an onload) is inlined as the sheet it becomes. A stylesheet that only declares fonts stays linked as an extra: with a server it loads, opened as a file the font stack's fallback shows. Fonts are never embedded (the pane does not open a file over 512 KiB)
flags[2]:
  --ra <out.html>: write here instead of overwriting the page
  --dry-run: report what would change, write nothing
notes[3]:
  The page must be UTF-8: any other encoding is refused, the file is not touched
  Running it again on the result changes nothing (no relative stylesheet left)
  Only stylesheets are inlined: a script loaded by path still does not run in the pane
examples[3]:
  design-kit inline .folio/bao-cao.html
  design-kit inline report.html --ra build/report.html
  design-kit inline report.html --dry-run
`;

const FLAGS: Record<string, FlagSpec> = {
  ra: { type: "string", hint: "--ra <out.html>" },
  "dry-run": { type: "boolean", hint: "--dry-run" },
};

/** Có scheme (http:, data:, file:…), bắt đầu bằng // hoặc #: không phải đường dẫn tới tệp cạnh trang. */
const NOT_PATH = /^([a-z][a-z0-9+.-]*:|\/\/|#)/i;
/** `@import url(...)` hoặc `@import "..."`, kèm điều kiện (media, layer, supports) tới dấu `;`. URL Google Fonts có `;` bên trong. */
const IMPORT = /@import\s+(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)|"([^"]*)"|'([^']*)')([^;]*);/gi;
const URL_FN = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s"']*))\s*\)/gi;
/** `image-set(…)` cả lời gọi, có ngoặc lồng một tầng (url(), type()); và chuỗi đứng đầu một lựa chọn trong đó. */
const IMAGE_SET = /image-set\((?:[^()"']|"[^"]*"|'[^']*'|\([^()]*\))*\)/gi;
const IMAGE_SET_STRING = /([(,]\s*)(?:"([^"]*)"|'([^']*)')/g;
const COMMENT = /\/\*[\s\S]*?\*\//g;
/** Chú thích, hoặc thứ có thể chứa "/*" mà không phải chú thích (chuỗi, url() không nháy). */
const COMMENT_OR_STRING = /(\/\*[\s\S]*?\*\/)|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|url\(\s*[^"'\s)][^)]*\)/gi;
/** Thuộc tính của thẻ mở: dấu ">" trong nháy (media="(width >= 600px)") không đóng thẻ (25/11/2026). */
const ATTRS = "(?:\"[^\"]*\"|'[^']*'|[^>\"'])*";
const LINK_TAG = new RegExp("<link\\b" + ATTRS + ">", "gi");
/**
 * Một lượt theo thứ tự trong trang: chú thích, script và <noscript> để nguyên, rồi <style>, rồi <link>. Một lượt nên khối <style> vừa
 * sinh từ <link> không bị viết lại url() lần hai, còn khối của lần gộp trước thì được viết lại khi đổi thư mục.
 */
const PARTS = new RegExp("<!--[\\s\\S]*?-->|<noscript\\b" + ATTRS + ">[\\s\\S]*?</noscript>|<script\\b" + ATTRS + ">[\\s\\S]*?</script>|(<style\\b" + ATTRS + ">)([\\s\\S]*?)(</style>)|<link\\b" + ATTRS + ">", "gi");

const kb = (n: number): number => Math.round(n / 1024);
const slash = (p: string): string => p.split(sep).join("/");
/** Giá trị lấy từ nguồn HTML nên đã mã hoá sẵn (`&gt;`): chỉ còn dấu nháy phải đổi, mã hoá lại `&` thì hỏng điều kiện media. */
const escAttr = (s: string): string => s.replace(/"/g, "&quot;");

/** Thuộc tính của một thẻ mở (`<link rel=stylesheet href="a.css">`), tên viết thường. */
export function tagAttrs(tag: string): Map<string, string> {
  const out = new Map<string, string>();
  const inner = tag.replace(/^<\w+/, "").replace(/\/?>$/, "");
  for (const m of inner.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    out.set(m[1]!.toLowerCase(), m[2] ?? m[3] ?? m[4] ?? "");
  }
  return out;
}

/** Stylesheet chỉ khai báo font: toàn @font-face, hoặc @import tới dịch vụ font (fonts.css của kit gọi Google Fonts). */
export function isFontSheet(css: string): boolean {
  const body = css.replace(COMMENT, "");
  let fonts = 0;
  let rest = body.replace(/@font-face\s*\{[^}]*\}/gi, () => {
    fonts++;
    return "";
  });
  rest = rest.replace(/@charset[^;]*;/gi, "");
  for (const m of rest.matchAll(IMPORT)) {
    if (!/font/i.test(m[0])) return false;
    fonts++;
  }
  return fonts > 0 && rest.replace(IMPORT, "").trim() === "";
}

/** Đường dẫn tệp mà `ref` (tương đối với `fromDir`, hoặc từ gốc "/") trỏ tới; bỏ ?query và #hash. */
function refFile(ref: string, fromDir: string, root: string): string {
  let clean = ref.replace(/[?#].*$/, "");
  try {
    clean = decodeURIComponent(clean);
  } catch {
    /* "100%.css": không phải mã phần trăm hợp lệ, đọc nguyên văn */
  }
  return clean.startsWith("/") ? join(root, clean) : resolve(fromDir, clean);
}

/** Viết lại `ref` (đang tương đối với `fromDir`) cho tệp nằm ở `toDir`. Khác ổ đĩa thì dùng file:// tuyệt đối. */
function rebase(ref: string, fromDir: string, toDir: string, root: string): string {
  if (NOT_PATH.test(ref) || fromDir === toDir) return ref;
  const suffix = /[?#].*$/.exec(ref)?.[0] ?? "";
  const target = refFile(ref, fromDir, root);
  const rel = relative(toDir, target);
  return `${isAbsolute(rel) ? pathToFileURL(target).href : slash(rel) || "."}${suffix}`;
}

interface CssCtx {
  outDir: string;
  root: string;
  warnings: string[];
  /** Số @import đã gộp thật (không tính cái để nguyên). */
  merged: number;
}

/** Thay mỗi chú thích bằng một dấu giữ chỗ (ký tự U+E000), nội dung cất vào `notes`. */
function hideComments(css: string, notes: string[]): string {
  return css.replace(COMMENT_OR_STRING, (whole, note: string | undefined) => (note === undefined ? whole : `dk-note-${notes.push(note) - 1}`));
}

/**
 * Điều kiện của `@import url(x) layer(a) supports(…) screen` viết thành khối lồng quanh nội dung của x. undefined: không đọc được
 * điều kiện, thì để nguyên @import còn hơn đoán.
 */
function wrapCondition(css: string, cond: string): string | undefined {
  const layer = /^layer(?![\w-])(?:\(([^()]*)\))?\s*/i.exec(cond);
  let rest = layer ? cond.slice(layer[0].length) : cond;
  const sup = /^supports\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)\s*/i.exec(rest);
  if (sup) rest = rest.slice(sup[0].length);
  if (/^supports\(|[{}]/i.test(rest)) return undefined;
  let out = css;
  if (rest.trim()) out = `@media ${rest.trim()} {\n${out}\n}`;
  // `supports(display: grid)` là một khai báo trần; @supports đòi ngoặc quanh nó.
  if (sup) out = `@supports ${/^\s*(?:\(|not\b)/i.test(sup[1]!) ? sup[1]! : `(${sup[1]!})`} {\n${out}\n}`;
  if (layer) out = `@layer ${layer[1] ? `${layer[1].trim()} ` : ""}{\n${out}\n}`;
  return out;
}

/**
 * Nội dung CSS của `file` (đường dẫn `fromDir`), sẵn để đặt vào trang ở `ctx.outDir`: @import tương đối được gộp
 * vào chỗ (đệ quy; có điều kiện thì bọc trong khối của điều kiện), url() được viết lại theo vị trí trang, @import còn lại (tuyệt đối) dồn lên đầu vì @import
 * đứng sau luật khác bị bỏ qua. `outer`: chỗ dồn của tệp ngoài cùng; dồn trong từng tệp thì dòng @import font của tệp nhập
 * thứ hai nằm sau luật của tệp thứ nhất và trình duyệt bỏ nó (25/11/2026).
 */
function inlineCss(css: string, fromDir: string, ctx: CssCtx, chain: string[], outer?: string[]): string {
  const hoisted = outer ?? [];
  // @import nằm trong chú thích không phải @import: gộp nó vào thì nhãn của tệp gộp đóng sớm chú thích (25/11/2026).
  const notes: string[] = [];
  const showComments = (s: string): string => s.replace(/dk-note-(\d+)/g, (_, i: string) => notes[Number(i)]!);
  // Nội dung gộp từ @import đã được viết lại url() theo vị trí trang; chèn thẳng vào rồi mới viết lại url() của tệp
  // này thì nó bị viết lại lần hai theo thư mục tệp ngoài ("css/css/sub/img.png", 19/11/2026). Giữ chỗ trước, chèn sau.
  const imported: string[] = [];
  let body = hideComments(css, notes).replace(/@charset[^;]*;/gi, "");
  const NOTE = /dk-note-\d+/g;
  // @import chỉ có hiệu lực ở đầu tệp, sau @import khác hay câu `@layer a, b;`. Đứng sau luật khác thì trình duyệt bỏ qua: gộp vào hay dồn
  // lên đầu là làm sống lại luật mà trang chưa từng có (22/12/2026).
  let end = 0;
  let late = false;
  body = body.replace(IMPORT, (stmt: string, d: string | undefined, s: string | undefined, u: string | undefined, d2: string | undefined, s2: string | undefined, rawCond: string, at: number, whole: string) => {
    const ref = (d ?? s ?? u ?? d2 ?? s2 ?? "").trim();
    const cond = rawCond.replace(NOTE, "").trim();
    late ||= whole.slice(end, at).replace(NOTE, "").replace(/@layer[^{};]*;/gi, "").trim() !== "";
    end = at + stmt.length;
    if (late) {
      ctx.warnings.push(`@import ${ref} left as is: it comes after other rules, so browsers ignore it`);
      return stmt;
    }
    if (NOT_PATH.test(ref)) {
      hoisted.push(showComments(stmt));
      return "";
    }
    const file = refFile(ref, fromDir, ctx.root);
    const why = !existsSync(file) ? "file not found" : chain.includes(file) ? "imports itself" : "";
    if (cond && !why) {
      // Tệp có điều kiện mà bên trong còn @import phải dồn lên đầu thì không bọc được: @import không đứng trong khối. Trả lại như cũ.
      const before = { merged: ctx.merged, warnings: ctx.warnings.length };
      const own: string[] = [];
      const inner = wrapCondition(inlineCss(readFileSync(file, "utf8"), dirname(file), ctx, [...chain, file], own), cond);
      if (inner !== undefined && !own.length) {
        ctx.merged++;
        imported.push(`/* ---- @import ${ref} ${cond} ---- */\n${inner}\n`);
        return `dk-import-${imported.length - 1}`;
      }
      ctx.merged = before.merged;
      ctx.warnings.length = before.warnings;
    }
    if (cond || why) {
      ctx.warnings.push(`@import ${ref} left as is: ${why || `has a condition (${cond})`}`);
      hoisted.push(showComments(stmt).replace(ref, () => rebase(ref, fromDir, ctx.outDir, ctx.root)));
      return "";
    }
    ctx.merged++;
    imported.push(`/* ---- @import ${ref} ---- */\n${inlineCss(readFileSync(file, "utf8"), dirname(file), ctx, [...chain, file], hoisted)}\n`);
    return `dk-import-${imported.length - 1}`;
  });
  // Chuỗi trần trong image-set() cũng là đường dẫn: đổi thành url() để lượt dưới viết lại theo chỗ mới (22/12/2026).
  const isPath = (ref: string): boolean => ref.trim() !== "" && !NOT_PATH.test(ref.trim()) && fromDir !== ctx.outDir;
  body = showComments(body).replace(IMAGE_SET, (set) =>
    set.replace(IMAGE_SET_STRING, (all, lead: string, d: string | undefined, s: string | undefined, at: number) => (isPath(d ?? s ?? "") && (lead[0] === "," || at === set.indexOf("(")) ? `${lead}url("${d ?? s ?? ""}")` : all)),
  );
  body = body.replace(URL_FN, (whole, d: string | undefined, s: string | undefined, u: string | undefined) => {
    const ref = (d ?? s ?? u ?? "").trim();
    if (!ref || NOT_PATH.test(ref)) return whole;
    return `url("${rebase(ref, fromDir, ctx.outDir, ctx.root)}")`;
  });
  // Ký tự vùng dùng riêng U+E000 (không phải ký tự điều khiển: eslint no-control-regex) làm dấu giữ chỗ.
  body = body.replace(/dk-import-(\d+)/g, (_, i: string) => imported[Number(i)]!);
  return outer ? body.trim() : [...hoisted, body.trim()].join("\n");
}

export async function inlineCommand(args: string[], rt: Runtime): Promise<Record<string, unknown>> {
  const p = parseCommandArgs("inline", args, FLAGS, { min: 1, max: 1, usage: "<page.html>" });
  const arg = p.positionals[0]!;
  const page = resolve(rt.cwd, arg);
  if (!existsSync(page) || statSync(page).isDirectory()) fail(`not found: ${arg}`, "VALIDATION_ERROR", ["Pass one .html file"]);
  if (!/\.html?$/i.test(page)) fail(`not an .html file: ${arg}`, "VALIDATION_ERROR", ["Pass the page, not a stylesheet"]);
  const ra = p.str("ra");
  const out = ra ? resolve(rt.cwd, ra) : page;
  if (ra && existsSync(out) && statSync(out).isDirectory()) fail(`--ra is a folder: ${ra}`, "VALIDATION_ERROR", ["Give a file name, e.g. --ra build/page.html"]);
  const dry = p.bool("dry-run");
  const pageDir = dirname(page);
  const outDir = dirname(out);
  const root = serveRoot(page);
  const show = (f: string): string => slash(relative(rt.cwd, f)) || f;

  let html: string;
  try {
    // Đọc nhầm bảng mã thì mọi chữ có dấu thành U+FFFD, và lệnh này ghi đè chính trang đó.
    html = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(page));
  } catch {
    fail(`${arg} is not UTF-8: inlining would destroy its accented letters`, "VALIDATION_ERROR", ["Save the page as UTF-8, then run inline again"]);
  }
  const ctx: CssCtx = { outDir, root, warnings: [], merged: 0 };
  const inlined: Array<{ href: string; kb: number }> = [];
  const kept: Array<{ href: string; why: string }> = [];
  const missing: string[] = [];

  const moveLink = (tag: string, href: string): string => {
    const moved = rebase(href, pageDir, outDir, root);
    return moved === href ? tag : tag.replace(href, () => escAttr(moved));
  };
  const inlineLink = (tag: string): string => {
    const a = tagAttrs(tag);
    const href = a.get("href");
    const rel = (a.get("rel") ?? "").toLowerCase().split(/\s+/);
    // Nạp không chặn hiển thị: `media="print" onload="this.media='all'"`, hay `rel="preload" as="style" onload="this.rel='stylesheet'"`.
    // Gộp vào thì không còn onload, nên phải lấy ngay trạng thái mà onload đặt (22/12/2026: từng gộp thành <style media="print">, trang mất hết CSS).
    const onload = a.get("onload") ?? "";
    const preloaded = rel.includes("preload") && a.get("as")?.toLowerCase() === "style" && /\brel\s*=\s*['"]?stylesheet/i.test(onload);
    if (!href || NOT_PATH.test(href)) return tag;
    // Icon, manifest, modulepreload: không gộp, nhưng ghi ra thư mục khác thì đường dẫn phải theo (26/12/2026: từng gãy mà không báo).
    if ((!rel.includes("stylesheet") && !preloaded) || a.has("disabled")) return moveLink(tag, href);
    // Bộ kiểu thay thế chỉ bật khi người đọc chọn: gộp vào thì nó luôn bật (25/11/2026).
    if (rel.includes("alternate")) return moveLink(tag, href);
    const file = refFile(href, pageDir, root);
    if (!existsSync(file) || statSync(file).isDirectory()) {
      missing.push(href);
      return tag;
    }
    const css = readFileSync(file, "utf8");
    if (isFontSheet(css)) {
      kept.push({ href, why: "font stylesheet: loads with a server, the font stack's fallback shows when opened as a file" });
      return moveLink(tag, href);
    }
    const body = inlineCss(css, dirname(file), ctx, [file]).replace(/<\/style/gi, "<\\/style");
    inlined.push({ href, kb: Math.max(1, kb(Buffer.byteLength(body))) });
    const media = /removeAttribute\(\s*['"]media/i.test(onload) ? undefined : (/\bmedia\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(onload)?.slice(1).find((m) => m !== undefined) ?? a.get("media"));
    return `<style data-dk-inline="${escAttr(href)}"${media && media !== "all" ? ` media="${escAttr(media)}"` : ""}>\n${body}\n</style>`;
  };
  // <style> của chính trang: gộp @import tương đối; đổi thư mục (--ra) thì viết lại url() theo chỗ mới, kể cả khối của lần
  // gộp trước (data-dk-inline). Cùng thư mục thì khối đã gộp để nguyên: chạy lại không đổi gì.
  const inlineStyle = (whole: string, open: string, css: string, close: string): string => {
    if (outDir === pageDir && tagAttrs(open).has("data-dk-inline")) return whole;
    const relImport = [...hideComments(css, []).matchAll(IMPORT)].some((m) => !NOT_PATH.test((m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5] ?? "").trim()));
    if (!relImport && outDir === pageDir) return whole;
    const before = ctx.merged;
    const body = inlineCss(css, pageDir, ctx, [page]);
    if (ctx.merged > before) inlined.push({ href: "<style> @import", kb: Math.max(1, kb(Buffer.byteLength(body))) });
    else if (outDir === pageDir) return whole;
    return `${open}\n${body.replace(/<\/style/gi, "<\\/style")}\n${close}`;
  };
  const next = html.replace(PARTS, (whole: string, open: string | undefined, css: string | undefined, close: string | undefined) => {
    if (open !== undefined) return inlineStyle(whole, open, css ?? "", close ?? "");
    // <noscript> chỉ dùng khi không có script: gộp vào đó là chép CSS hai lần. Chỉ viết lại đường dẫn theo chỗ mới.
    if (/^<noscript/i.test(whole)) {
      return whole.replace(LINK_TAG, (tag) => {
        const a = tagAttrs(tag);
        const href = a.get("href");
        return href && /\bstylesheet\b/i.test(a.get("rel") ?? "") ? moveLink(tag, href) : tag;
      });
    }
    return /^<link/i.test(whole) ? inlineLink(whole) : whole;
  });
  if (outDir !== pageDir && /\s(src|href)\s*=\s*["']?(?![a-z][a-z0-9+.-]*:|\/\/|#)[^"'\s>]/i.test(next.replace(LINK_TAG, ""))) {
    ctx.warnings.push("the page has other relative paths (img, script, a): they were not rebased for the new folder");
  }

  const before = Buffer.byteLength(html);
  const { bytes, fontBytes } = pageWeight(next);
  const changed = next !== html || out !== page;
  if (changed && !dry) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(out, next, "utf8");
  }
  const weight = weightDetail(bytes, fontBytes);
  if (weight) ctx.warnings.push(weight);

  const result: Record<string, unknown> = {
    status: inlined.length
      ? `${dry ? "would inline" : "inlined"} ${inlined.length} stylesheet${inlined.length > 1 ? "s" : ""}${kept.length ? `, kept ${kept.length} font link${kept.length > 1 ? "s" : ""}` : ""}`
      : `nothing to inline: no <link rel="stylesheet"> with a relative path${kept.length ? ` other than ${kept.length} font link${kept.length > 1 ? "s" : ""}` : ""}`,
    page: show(page),
    written: dry ? "dry run: nothing written" : changed ? `${show(out)} (${kb(before)} → ${kb(bytes)} KB)` : "nothing written: no change",
  };
  if (inlined.length) result["inlined"] = inlined;
  if (kept.length) result["kept"] = kept;
  if (missing.length) result["missing"] = missing.map((m) => `${m}: file not found, link left as is`);
  if (ctx.warnings.length) result["warnings"] = ctx.warnings;
  const help: string[] = [];
  if (dry && inlined.length) help.push(`Run without --dry-run to write ${show(out)}`);
  if (!dry && changed) help.push(`Run \`design-kit check ${show(out)}\`: the standalone row should read ok`);
  if (missing.length) help.push("Fix the missing paths (or remove the links), then run inline again");
  if (inlined.length && out === page && !dry) help.push("The page now holds a copy of the CSS: when the token files will still change, keep the linked page as the source and write the copy with --ra");
  result["help"] = help;
  return result;
}
