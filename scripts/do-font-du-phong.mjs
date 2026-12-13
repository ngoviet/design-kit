// Đo tỉ lệ giữa font web của token và font máy, để chỉnh mặt dự phòng (size-adjust, ascent/descent/line-gap-override)
// trong data/font-du-phong.json. Phép đo nằm trong scripts/do-font-du-phong.html, chạy trên chữ tiếng Việt thật
// (README.vi.md, docs/). Tệp này chỉ mở máy chủ tĩnh ở gốc repo, mở trang bằng Edge (hoặc Chrome) và in kết quả.
// Dùng: node scripts/do-font-du-phong.mjs [--ra <tệp.json>] [--ghi]
//   in bảng: mỗi cặp font web → font máy, tỉ lệ bề rộng theo cỡ, size-adjust, ascent/descent-override, số đoạn lệch dòng
//   --ra: ghi toàn bộ số đo (JSON) ra tệp; --ghi: cập nhật số của các mặt trong data/font-du-phong.json, rồi chạy
//   node scripts/sinh-font-du-phong.mjs.
// Linux (không cần Node): trong gốc repo chạy `python3 -m http.server 8765`, rồi
//   google-chrome --headless=new --virtual-time-budget=60000 --dump-dom http://localhost:8765/scripts/do-font-du-phong.html
// và lấy JSON trong <pre id="ket-qua">.
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { URL, fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".woff2": "font/woff2", ".md": "text/markdown; charset=utf-8", ".json": "application/json" };
const server = createServer(async (req, res) => {
  const p = normalize(join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (!p.startsWith(root + sep)) return res.writeHead(403).end();
  try {
    const body = await readFile(p);
    res.writeHead(200, { "content-type": MIME[extname(p)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const { port } = server.address();

let browser;
for (const channel of ["msedge", "chrome"]) {
  try {
    browser = await chromium.launch({ channel });
    break;
  } catch {
    /* thử kênh sau */
  }
}
if (!browser) browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (e) => console.error(`pageerror: ${e.message}`));
  await page.goto(`http://127.0.0.1:${port}/scripts/do-font-du-phong.html`);
  await page.waitForSelector("#ket-qua[data-xong]", { timeout: 120_000 });
  const json = await page.textContent("#ket-qua");
  const ket = JSON.parse(json);
  if (ket.loi) throw new Error(`trang đo lỗi: ${ket.loi}`);
  const ra = process.argv.indexOf("--ra");
  if (ra > 0) {
    await writeFile(process.argv[ra + 1], json);
    console.log(`file: ${process.argv[ra + 1]}`);
  }
  console.log(`trinhDuyet: "${ket.ua.match(/(Edg|Chrome)\/[\d.]+/)?.[0] ?? ket.ua}"\nmau: "${ket.mau.kyTu} ký tự văn xuôi, ${ket.mau.doan} đoạn, ${ket.mau.tieuDe} tiêu đề"`);
  console.log(`cap[${ket.cap.length}]{web,may,tiLe,sizeAdjust,ascent,descent,lineGap,doanLech}:`);
  for (const c of ket.cap) {
    console.log(`  ${c.web},${c.may},${c.tiLe.map((t) => `${t.co}px:${t.tiLe}`).join(" ")},${c.sizeAdjust},${c.ascentOverride},${c.descentOverride},${c.lineGapOverride},${c.doanLech}`);
  }
  const thieu = Object.entries(ket.may).filter(([, m]) => m.thieu);
  if (thieu.length) console.log(`thieuChuViet[${thieu.length}]: ${thieu.map(([k, m]) => `${k} (${[...m.thieu].length} chữ)`).join(", ")}`);
  if (process.argv.includes("--ghi")) {
    const tep = join(root, "data", "font-du-phong.json");
    const data = JSON.parse(await readFile(tep, "utf8"));
    for (const m of data.mat) {
      const kw = `${m.ho} ${m.st === "italic" ? "i" : ""}${m.w}`;
      const c = ket.cap.find((x) => x.web === kw && x.may === m.may);
      if (!c) throw new Error(`không đo được cặp ${kw} → ${m.may} (máy thiếu font?)`);
      if (c.goc !== m.co) throw new Error(`${kw}: data ghi cỡ ${m.co}px, trang đo lấy ${c.goc}px; sửa một trong hai`);
      Object.assign(m, { sizeAdjust: c.sizeAdjust, ascentOverride: c.ascentOverride, descentOverride: c.descentOverride, lineGapOverride: c.lineGapOverride, doanLech: c.doanLech });
    }
    data.do.ngay = new Date().toISOString().slice(0, 10);
    // Mỗi mặt và mỗi danh sách tên một dòng, như bản viết tay.
    const dong = (o) => JSON.stringify(o).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/^\{/, "{ ").replace(/\}$/, " }");
    const may = Object.entries(data.may).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v).replace(/","/g, '", "')}`);
    const text = JSON.stringify({ ...data, may: "@MAY", mat: "@MAT" }, null, 2)
      .replace('"@MAY"', `{\n${may.join(",\n")}\n  }`)
      .replace('"@MAT"', `[\n${data.mat.map((m) => `    ${dong(m)}`).join(",\n")}\n  ]`);
    await writeFile(tep, `${text}\n`);
    console.log(`file: data/font-du-phong.json (${data.mat.length} mặt)\nhelp[1]: "Chạy node scripts/sinh-font-du-phong.mjs để ghi khối CSS"`);
  }
} finally {
  await browser.close();
  server.close();
}
