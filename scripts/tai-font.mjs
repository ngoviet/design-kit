// Tải bản tự host của tám font (giấy phép SIL OFL 1.1) về tokens/fonts/ và sinh tokens/fonts-local.css.
// Cùng URL với tokens/fonts.css (Google Fonts CSS API), chỉ giữ bộ chữ latin và vietnamese: đủ cho tiếng Việt,
// nhẹ hơn nhiều so với tải mọi bộ chữ. Chạy lại khi đổi font hay độ đậm trong token.
// Dùng: node scripts/tai-font.mjs
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { layKhoi } from "./font-du-phong-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CSS_URL =
  "https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Hanken+Grotesk:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&family=Baloo+2:wght@600;700&family=Nunito:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap";
const KEEP = new Set(["latin", "vietnamese"]);
// API trả woff2 (và bản biến thiên cho trục opsz) khi user-agent là trình duyệt hiện đại.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const get = async (url, init) => {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
};
const css = await (await get(CSS_URL, { headers: { "user-agent": UA } })).text();
const blocks = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)].filter((m) => KEEP.has(m[1]));
if (!blocks.length) throw new Error("Google Fonts không trả @font-face nào: kiểm URL hoặc mạng");

const dir = join(root, "tokens", "fonts");
const faces = blocks.map(([, subset, face]) => ({
  subset,
  face,
  family: face.match(/font-family:\s*'([^']+)'/)[1],
  style: face.match(/font-style:\s*(\w+)/)[1],
  weight: Number(face.match(/font-weight:\s*(\d+)/)[1]),
  url: face.match(/url\((https:[^)]+\.woff2)\)/)[1],
}));
// Font biến thiên: nhiều @font-face (mỗi độ đậm một khối) dùng chung một tệp ⇒ đặt tên theo dải độ đậm.
const weightsOf = (url) => faces.filter((f) => f.url === url).map((f) => f.weight);
const files = new Map(); // url → tên tệp
const data = []; // [tên tệp, nội dung]
const out = [];
for (const { subset, face, family, style, url } of faces) {
  if (!files.has(url)) {
    const w = weightsOf(url);
    const weight = Math.min(...w) === Math.max(...w) ? `${w[0]}` : `${Math.min(...w)}-${Math.max(...w)}`;
    const name = `${family.toLowerCase().replace(/\s+/g, "-")}-${style}-${weight}-${subset}.woff2`;
    const buf = Buffer.from(await (await get(url)).arrayBuffer());
    if (buf.toString("latin1", 0, 4) !== "wOF2") throw new Error(`${url}: không phải tệp woff2`);
    data.push([name, buf]);
    files.set(url, name);
  }
  out.push(`/* ${subset} */\n${face.replace(url, `fonts/${files.get(url)}`)}`);
}

// Giấy phép đòi mỗi bản chép kèm toàn văn và dòng bản quyền của từng họ font, nên OFL.txt viết tay và được giữ nguyên.
const ofl = join(dir, "OFL.txt");
const giayPhep = existsSync(ofl) ? readFileSync(ofl, "utf8") : "";

// Tải đủ rồi mới thay thư mục: mạng lỗi giữa chừng thì bộ font đang có còn nguyên.
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
for (const [name, buf] of data) writeFileSync(join(dir, name), buf);
writeFileSync(ofl, giayPhep);

const header = `/* design-kit · font tự host (thay cho tokens/fonts.css khi không muốn gọi Google Fonts: mạng nội bộ, card Home Assistant,
   trang chạy offline, riêng tư). Sinh bằng: node scripts/tai-font.mjs, không sửa tay.
   Font: Be Vietnam Pro, Literata, Bricolage Grotesque, Hanken Grotesk, IBM Plex Sans, Baloo 2, Nunito, JetBrains Mono, giấy phép SIL Open Font License 1.1 (tokens/fonts/OFL.txt).
   Chỉ gồm bộ chữ latin và vietnamese. Nạp tệp này ĐẦU TIÊN, như fonts.css. */\n`;
// Khối font dự phòng (scripts/sinh-font-du-phong.mjs) giữ nguyên: nó không đến từ Google Fonts.
const localCss = join(root, "tokens", "fonts-local.css");
const duPhong = existsSync(localCss) ? layKhoi(readFileSync(localCss, "utf8")) : "";
writeFileSync(localCss, header + out.join("\n") + "\n" + duPhong);
const kb = readdirSync(dir).filter((f) => f.endsWith(".woff2")).reduce((s, f) => s + statSync(join(dir, f)).size, 0) / 1024;
const thieu = [...new Set(faces.map((f) => f.family))].filter((f) => !giayPhep.split("\n").includes(f));
console.log(`status: "${files.size} tệp woff2, ${Math.round(kb)} KB, ${out.length} @font-face"\nfile: tokens/fonts-local.css`);
if (thieu.length) console.log(`canh_bao: "tokens/fonts/OFL.txt chưa có dòng bản quyền của: ${thieu.join(", ")}. Chép từ https://github.com/google/fonts/tree/main/ofl"`);
