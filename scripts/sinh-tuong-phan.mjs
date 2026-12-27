// Ghi hai khối sinh vào tokens/<hướng>.css: tương phản cao (prefers-contrast: more) và màu cho trình duyệt cũ (mau-cu-lib.mjs). Chạy lại sau
// mỗi lần đổi màu của hướng.
// Dùng: node scripts/sinh-tuong-phan.mjs [--kiem]   (--kiem: chỉ so, lệch thì thoát 1)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HUONG } from "./doi-mau-lib.mjs";
import { ghiMauCu } from "./mau-cu-lib.mjs";
import { ghiTuongPhan } from "./tuong-phan-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const kiem = process.argv.includes("--kiem");
const lech = [];
for (const h of HUONG) {
  const p = join(root, "tokens", `${h}.css`);
  const cu = readFileSync(p, "utf8").replace(/\r\n/g, "\n");
  const moi = ghiMauCu(ghiTuongPhan(cu, h), "node scripts/sinh-tuong-phan.mjs");
  if (moi === cu) continue;
  lech.push(`tokens/${h}.css`);
  if (!kiem) writeFileSync(p, moi);
}
if (kiem && lech.length) {
  console.log(`error: "khối tương phản cao hay khối màu cho trình duyệt cũ lệch với màu của hướng: ${lech.join(", ")}"\nhelp[1]: "Chạy node scripts/sinh-tuong-phan.mjs"`);
  process.exit(1);
}
console.log(`status: "${HUONG.length} hướng, ${kiem || !lech.length ? "khớp" : `đã ghi ${lech.join(", ")}`}"`);
