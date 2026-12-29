import { createHash } from "node:crypto";
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { fail } from "../errors.js";

/**
 * pdf.js ghim: đọc và vẽ PDF trong trình duyệt mà cổng vẫn dùng. Không nằm trong gói (38 MB sau khi mở), `design-kit setup --docs` tải về và kiểm mã băm như
 * engine Impeccable. Nâng phiên bản: đổi hai dòng dưới theo `npm view pdfjs-dist@<bản> dist.integrity`.
 */
export const PDFJS_VERSION = "6.5.438";
const PDFJS_SHA512 = "vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==";
const TARBALL = `https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-${PDFJS_VERSION}.tgz`;
/** Chỉ giữ phần chạy được: bản đã nén gọn, bảng mã chữ Á Đông, phông chuẩn, bộ giải ảnh. */
const KEEP = /^package\/(LICENSE|package\.json|build\/pdf(?:\.worker)?\.min\.mjs|(?:cmaps|standard_fonts|wasm|iccs)\/[^/]+)$/;

type Env = Record<string, string | undefined>;
const home = (env: Env): string => join(env["DK_HOME"] || join(homedir(), ".design-kit"), "pdfjs", PDFJS_VERSION);
const entry = (dir: string): string => join(dir, "build", "pdf.min.mjs");

/** Thư mục pdf.js: DK_PDFJS, rồi bản đã tải. Không có thì các phép đo cần vẽ ghi "not measured". */
export function findPdfjs(env: Env): string | undefined {
  const own = env["DK_PDFJS"];
  if (own) {
    if (!existsSync(entry(own))) fail(`DK_PDFJS has no build/pdf.min.mjs: ${own}`, "VALIDATION_ERROR", ["Unset DK_PDFJS or point it at a pdfjs-dist folder"]);
    return own;
  }
  return existsSync(entry(home(env))) ? home(env) : undefined;
}

/** Các tệp trong một gói .tgz mà `keep` nhận, bỏ thư mục đầu ("package/"). */
export function untar(tgz: Buffer, keep: RegExp): Array<{ name: string; data: Buffer }> {
  const tar = gunzipSync(tgz);
  const out: Array<{ name: string; data: Buffer }> = [];
  const str = (at: number, n: number): string => tar.toString("utf8", at, at + n).replace(/\0[\s\S]*$/, "");
  for (let at = 0; at + 512 <= tar.length; ) {
    const name = str(at, 100);
    if (!name) break;
    const size = parseInt(str(at + 124, 12).trim() || "0", 8);
    const prefix = str(at + 345, 155);
    const path = prefix ? `${prefix}/${name}` : name;
    const type = String.fromCharCode(tar[at + 156] || 48);
    if (type === "0" && keep.test(path) && !path.split("/").includes("..")) out.push({ name: path.slice(path.indexOf("/") + 1), data: tar.subarray(at + 512, at + 512 + size) });
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

/** Tải bản ghim, kiểm mã băm rồi mới đặt vào chỗ. */
export async function downloadPdfjs(env: Env): Promise<{ path: string; bytes: number }> {
  const res = await fetch(TARBALL);
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status} ${TARBALL}`);
  const tgz = Buffer.from(await res.arrayBuffer());
  const got = createHash("sha512").update(tgz).digest("base64");
  if (got !== PDFJS_SHA512) throw new Error(`checksum mismatch for pdfjs-dist ${PDFJS_VERSION}: got ${got.slice(0, 12)}…, pinned ${PDFJS_SHA512.slice(0, 12)}…; nothing was installed`);
  const dir = home(env);
  // Tên riêng mỗi tiến trình: hai lệnh setup chạy cùng lúc không giẫm lên nhau.
  const tmp = `${dir}.${process.pid}.tmp`;
  try {
    for (const f of untar(tgz, KEEP)) {
      const to = join(tmp, f.name);
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, f.data);
    }
    rmSync(dir, { recursive: true, force: true });
    renameSync(tmp, dir);
  } catch (e) {
    rmSync(tmp, { recursive: true, force: true });
    if (!existsSync(entry(dir))) throw e;
  }
  return { path: dir, bytes: tgz.length };
}
