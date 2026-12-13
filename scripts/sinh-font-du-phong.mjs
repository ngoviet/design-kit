// Ghi khối @font-face dự phòng (data/font-du-phong.json) vào tokens/fonts.css và tokens/fonts-local.css, giữa hai dấu mốc.
// Không cần mạng. Dùng: node scripts/sinh-font-du-phong.mjs [--kiem]   (--kiem: chỉ kiểm, lệch thì thoát 1)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { khoiCss, thayKhoi } from "./font-du-phong-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const kiem = process.argv.includes("--kiem");
const data = JSON.parse(readFileSync(join(root, "data", "font-du-phong.json"), "utf8"));
const khoi = khoiCss(data);
const lech = [];
for (const f of ["tokens/fonts.css", "tokens/fonts-local.css"]) {
  const p = join(root, f);
  const cu = readFileSync(p, "utf8");
  const moi = thayKhoi(cu, khoi);
  if (moi === cu) continue;
  lech.push(f);
  if (!kiem) writeFileSync(p, moi);
}
if (kiem && lech.length) {
  console.log(`error: "khối font dự phòng lệch với data/font-du-phong.json: ${lech.join(", ")}"\nhelp[1]: "Chạy node scripts/sinh-font-du-phong.mjs"`);
  process.exit(1);
}
console.log(`status: "${data.mat.length} mặt dự phòng, ${kiem ? "khớp" : lech.length ? `đã ghi ${lech.join(", ")}` : "không đổi"}"`);
