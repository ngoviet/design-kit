// Trợ giúp chung cho các test chạy cả lệnh `check`. Không phải tệp test (vitest chỉ nhận *.test.ts).
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { main } from "../src/cli.js";

export const root = join(__dirname, "..");

/** Chạy CLI trong tiến trình này. `main` đặt process.exitCode, nên hai lượt không được chạy đồng thời trong một tệp test: muốn nhanh thì tách tệp. */
export async function run(argv: string[], cwd = root): Promise<{ out: string; code: number | undefined }> {
  let out = "";
  const prev = process.exitCode;
  process.exitCode = undefined;
  await main({ argv, stdout: { write: (c: string) => (out += c) }, runtime: { env: process.env, home: "", cwd } });
  const code = process.exitCode as number | undefined;
  process.exitCode = prev;
  return { out, code };
}

/** Lượt nhanh: một khổ, một chế độ màu; giữ copy, standalone và bộ đệm. */
export const FAST = ["--no-impeccable", "--no-shots", "--viewports", "390", "--schemes", "light"];
/** Lượt của một phép đo: tắt những phần không liên quan, luôn đo mới, in mọi phát hiện. */
export const BASE = ["--no-impeccable", "--no-shots", "--no-standalone", "--no-copy", "--no-cache", "--schemes", "light", "--full"];

/** Kết quả của `check` trên một fixture; không cho cờ nào thì đo ở 390 và 1280x720. */
export const check = async (page: string, ...extra: string[]): Promise<string> =>
  (await run(["check", `test/fixtures/${page}.html`, ...BASE, ...(extra.length ? extra : ["--viewports", "390,1280x720"])])).out;

/** Dòng phát hiện của một phép đo. Một trang: cột check đứng thứ hai; nhiều trang hay trạng thái: có thêm cột page ở giữa. */
export const rows = (out: string, id: string): string[] => out.split("\n").filter((l) => new RegExp(`^\\s+(hard|soft),(?:[^,]*\\.html[^,]*,)?${id},`).test(l));

/**
 * Nhiều trang trong một lượt (nhanh hơn mỗi trang một lượt). Trả hàm lấy các dòng của một phép đo trên một trang, dấu nháy đã gỡ thoát.
 * Một trang thì đầu ra không có cột tên trang (27/12/2026: lọc theo tên khi đó luôn ra rỗng, "không phát hiện nào" không bao giờ đỏ).
 */
export const checkMany = async (pages: string[], ...extra: string[]): Promise<{ out: string; of: (page: string, id: string) => string[] }> => {
  const { out } = await run(["check", ...pages.map((p) => `test/fixtures/${p}.html`), ...BASE, "--jobs", "4", ...extra]);
  const of = (page: string, id: string): string[] => {
    if (!pages.includes(page)) throw new Error(`${page} was not checked: ${pages.join(", ")}`);
    return rows(out, id).filter((l) => pages.length === 1 || l.includes(`/${page}.html`)).map((l) => l.replace(/\\"/g, '"'));
  };
  return { out, of };
};

/** Như `rows`, của một trang trong lượt nhiều trang. `state`: trạng thái sau thao tác. */
export const pageRows = (out: string, page: string, id: string, state?: string): string[] => {
  const col = `${page}\\.html${state ? ` #${state}` : ""}`;
  return out.split("\n").filter((l) => new RegExp(`^  (hard|soft),"?([^,"]*/)?${col}"?,${id},`).test(l));
};

/** Ô kết quả của một phép đo trong bảng `checks`. */
export const cell = (out: string, id: string): string | undefined => new RegExp(`^ {2}${id},(?:hard|soft),(.*)$`, "m").exec(out)?.[1]?.replace(/^"|"$/g, "");

/** Thư mục riêng của một ca, trong vùng không vào git: hai tệp test cùng ghi một chỗ thì đè nhau. */
export const own = (name: string): string => {
  const d = join(root, ".design-kit", "test", name);
  rmSync(d, { recursive: true, force: true });
  mkdirSync(d, { recursive: true });
  return d;
};
