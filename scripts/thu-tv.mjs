// Thử khối mẫu trên TV thật, hay trên bất cứ màn nào trong nhà (27/12/2026).
// Cổng giả lập được màu, cỡ chữ, mép cắt và đường đi của mũi tên; còn trình duyệt của chính cái TV thì phải nhìn tận nơi.
// Dùng: node scripts/thu-tv.mjs [--host 192.168.1.10] [--port 8108] [--gio 12]
// In ra một địa chỉ trong mạng nhà. Mở nó trên TV: mỗi bước mở một khối, bấm Quay lại, rồi chọn Được hay Hỏng.
// Câu trả lời, kèm phiên bản trình duyệt và những gì nó thiếu, ghi vào .design-kit/thu-tv.jsonl.
// Máy chủ chỉ nghe ở một địa chỉ trong mạng nhà, chỉ đưa ra blocks/html và tokens, và tự tắt sau 12 giờ.
import { appendFileSync, createReadStream, mkdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { setTimeout } from "node:timers";
import { URL, fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LOAI = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
/** Mức sàn của khối HTML: Chromium 108 (TV Samsung, LG đời 2024). */
const SAN = 108;

const MAU = ["mau", "Màu có đủ không: nền, nút, chữ, không chỗ nào trống hay nhìn xuyên qua?"];
const MEP = ["mep", "Mọi chữ và nút có nằm trọn trong màn, không bị mép TV cắt không?"];
const DI = ["di", "Bấm mũi tên trên remote: có thấy rõ đang đứng ở nút nào, và tới được mọi nút không?"];
const DOC = ["doc", "Ngồi ở ghế xem TV, chữ nhỏ nhất có đọc được không?"];
/** Mỗi bước: tên, khối cần mở (bước đầu không có), các câu hỏi. */
export const BUOC = [
  { ten: "Mép màn hình", hoi: [["khung", "Khung lớn nhất còn thấy đủ bốn cạnh là khung nào?", ["Khung 1", "Khung 2", "Khung 3"]]] },
  { ten: "Nhà mình, hướng Kính", mo: "nha-minh.html?dk=kinh&theme=dark&xa", hoi: [MAU, MEP, DI, DOC, ["muot", "Cuộn trang và bật tắt đèn có mượt không?"]] },
  { ten: "Biểu đồ, hướng Đêm", mo: "bieu-do.html?dk=dem&theme=dark&xa", hoi: [MAU, DI, DOC] },
  { ten: "Trang quản lý, hướng Nét", mo: "thanh-ben.html?dk=net&theme=light&xa", hoi: [MAU, MEP, DI] },
  { ten: "Menu và tab, hướng Giấy", mo: "thuc-don.html?dk=giay&theme=light&xa", hoi: [DI, ["thoat", "Mở một menu rồi thoát ra: có ra được, không bị kẹt trong đó không?"]] },
  { ten: "Bài nghe, hướng Vui", mo: "bai-hoc.html?dk=vui&theme=light&xa", hoi: [MAU, DI, DOC] },
  { ten: "Màn chờ", mo: "nha-minh.html?dk=dem&theme=dark&xa&cho=ngay", hoi: [["den", "Nền có đen hẳn, đồng hồ có mờ và dễ đọc không?"], ["thuc", "Bấm nút đầu tiên: có chỉ mở lại màn, không bật tắt thứ gì không?"], ["nhay", "Để yên hai phút: đồng hồ có đổi chỗ không?"]] },
];

const thoat = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Trang của một bước. CSS và script viết theo lối cũ, không dùng token của kit: TV nào cũng phải mở được trang này, kể cả khi khối hỏng. */
export function trang(so) {
  const cuoi = so > BUOC.length;
  const b = BUOC[so - 1];
  const ten = cuoi ? "Xong rồi" : b.ten;
  const cau = cuoi ? "" : b.hoi.map(([ma, chu, chon = ["Được", "Hỏng"]]) => `
      <li><p id="c-${ma}">${thoat(chu)}</p><div class="chon" role="group" aria-labelledby="c-${ma}">${chon.map((x) => `<button type="button" aria-pressed="false" data-cau="${ma}">${thoat(x)}</button>`).join("")}</div></li>`).join("");
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="text-scale" content="scale">
<title>${cuoi ? "Xong" : `Bước ${so}/${BUOC.length}`}: ${thoat(ten)}</title>
<style>
  html { font-size: 106%; color-scheme: dark; }
  @media (min-width: 900px) { html { font-size: 131%; } }
  @media (min-width: 1800px) { html { font-size: 175%; } }
  body { margin: 0; padding: 6vh 6vw; background: #12181b; color: #f1f4f3; font: 400 1rem/1.5 sans-serif; }
  h1 { margin: 0; font-size: 1.7rem; line-height: 1.25; }
  p { margin: 0; }
  .buoc, .may { color: #b9c4c1; }
  .may { margin-top: 0.4rem; }
  a, button { display: inline-block; box-sizing: border-box; min-height: 3rem; padding: 0.7rem 1.3rem; border: 2px solid #8fa39d; border-radius: 0.5rem; background: #12181b; color: #f1f4f3; font: inherit; font-weight: 700; line-height: 1.4; text-decoration: none; cursor: pointer; }
  a:focus, button:focus { outline: 5px solid #ffd166; outline-offset: 4px; }
  .mo { margin-top: 1.2rem; background: #f1f4f3; color: #12181b; }
  ol { margin: 1.6rem 0 0; padding: 0; list-style: none; }
  li { padding: 1rem 0; border-top: 1px solid #52625d; }
  .chon { margin-top: 0.7rem; }
  .chon button { margin-right: 1rem; }
  button[aria-pressed="true"] { background: #f1f4f3; color: #12181b; }
  button[aria-pressed="true"]::before { content: "\\2713\\00a0"; }
  .di { margin-top: 1.2rem; padding-top: 1.4rem; border-top: 1px solid #52625d; }
  .di a { margin-right: 1rem; }
  .khung { position: fixed; border: 4px solid; pointer-events: none; }
  .khung b { position: absolute; left: 0.4rem; top: 50%; line-height: 1.3; }
  .k1 { top: 0; right: 0; bottom: 0; left: 0; color: #ff9b8f; }
  .k2 { top: 2.5%; right: 2.5%; bottom: 2.5%; left: 2.5%; color: #ffd166; }
  .k3 { top: 5%; right: 5%; bottom: 5%; left: 5%; color: #7fd6b4; }
  .co-khung { padding: 12vh 9vw; }
</style>
</head>
<body${so === 1 ? ' class="co-khung"' : ""}>
${so === 1 ? '<div class="khung k1" aria-hidden="true"><b>1</b></div><div class="khung k2" aria-hidden="true"><b>2</b></div><div class="khung k3" aria-hidden="true"><b>3</b></div>' : ""}
<main>
  <p class="buoc">${cuoi ? "Thử khối mẫu trên màn này" : `Bước ${so} trong ${BUOC.length}`}</p>
  <h1>${thoat(ten)}</h1>
  ${cuoi ? "<p>Câu trả lời đã nằm trong máy tính. Đóng trình duyệt này được rồi.</p>" : so === 1 ? '<p>Bảy bước, chừng mười phút. Quanh màn có ba khung lồng nhau.</p><p class="may" id="may"></p>' : `<p>Mở trang, nhìn và bấm thử, rồi bấm nút Quay lại trên remote để trả lời.</p>
  <a class="mo" href="/blocks/html/${thoat(b.mo)}">Mở ${thoat(b.ten)}</a>`}
  ${cau ? `<ol>${cau}
  </ol>` : ""}
  <div class="di">${so > 1 ? `<a href="/?b=${so - 1}">Bước trước</a>` : ""}${cuoi ? "" : `<a href="/?b=${so + 1}">${so === BUOC.length ? "Kết thúc" : "Bước sau"}</a>`}</div>
</main>
<script>
(function () {
  var buoc = ${so}, i;
  function gui(o) {
    o.buoc = buoc;
    try { var x = new XMLHttpRequest(); x.open("POST", "/ghi", true); x.setRequestHeader("Content-Type", "application/json"); x.send(JSON.stringify(o)); } catch (e) {}
  }
  function nho(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) {} return null; }
  function chon(nut) {
    var ds = nut.parentNode.getElementsByTagName("button");
    for (var j = 0; j < ds.length; j++) ds[j].setAttribute("aria-pressed", String(ds[j] === nut));
  }
  var nut = document.getElementsByTagName("button");
  for (i = 0; i < nut.length; i++) {
    (function (n) {
      var cau = n.getAttribute("data-cau"), chu = n.textContent;
      if (nho(buoc + cau) === chu) chon(n);
      n.onclick = function () { chon(n); nho(buoc + cau, chu); gui({ loai: "tra-loi", cau: cau, chon: chu }); };
    })(nut[i]);
  }
  // Phím nào của remote tới được trang: TV dùng con trỏ thì không phím mũi tên nào tới.
  var da = {}, dem = 0;
  document.addEventListener("keydown", function (e) {
    var ten = String(e.key || "") + "/" + e.keyCode;
    if (da[ten] || dem >= 12) return;
    da[ten] = true; dem++; gui({ loai: "phim", phim: ten });
  });
  if (buoc !== 1) return;
  function css(a, b) { return !!(window.CSS && CSS.supports && (b ? CSS.supports(a, b) : CSS.supports(a))); }
  var co = {
    "oklch()": css("color", "oklch(0.5 0.1 200)"), "color-mix()": css("color", "color-mix(in srgb, red, blue)"), "light-dark()": css("color", "light-dark(red, blue)"),
    "luật lồng nhau": css("selector(&)"), ":has()": css("selector(:has(a))"), "dvh": css("height", "1dvh"), "container": css("container-type", "inline-size"),
    "popover": "popover" in document.body, "dialog": !!(window.HTMLDialogElement && HTMLDialogElement.prototype.showModal),
    "backdrop-filter": css("backdrop-filter", "blur(1px)") || css("-webkit-backdrop-filter", "blur(1px)")
  };
  var thieu = [];
  for (var k in co) if (!co[k]) thieu.push(k);
  var m = /Chrom(?:e|ium)\\/(\\d+)/.exec(navigator.userAgent), ban = m ? Number(m[1]) : 0;
  document.getElementById("may").textContent = (ban ? "Trình duyệt này: Chromium " + ban + ". " : "") + (ban && ban < ${SAN} ? "Cũ hơn mức kit hỗ trợ (${SAN}): bố cục có thể lệch, nhưng màu thì phải đủ." : "");
  gui({ loai: "may", ban: ban, rong: window.innerWidth, cao: window.innerHeight, dpr: window.devicePixelRatio, man: screen.width + "x" + screen.height, thieu: thieu.join(", ") });
})();
</script>
</body>
</html>
`;
}

/** Địa chỉ trong mạng nhà của máy này. Bỏ card ảo và địa chỉ tự đặt khi không có mạng (169.254). */
export function diaChi(cards = networkInterfaces()) {
  return Object.entries(cards).flatMap(([ten, ds]) => (/vEthernet|WSL|docker|Tailscale|ZeroTier|VirtualBox|VMware|Loopback/i.test(ten) ? [] : ds ?? []))
    .filter((a) => a.family === "IPv4" && !a.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address)).map((a) => a.address);
}

const GIU = ["loai", "buoc", "cau", "chon", "phim", "ban", "rong", "cao", "dpr", "man", "thieu"];

/** Mở máy chủ. Trả về server đã nghe. */
export async function moMay({ host, port = 8108, gio = 12, ghi = join(ROOT, ".design-kit", "thu-tv.jsonl") }) {
  let dong = 0;
  const server = createServer((req, res) => {
    const tra = (ma, chu = "", loai = "text/plain; charset=utf-8") => {
      res.writeHead(ma, { "content-type": loai, "cache-control": "no-store", "x-content-type-options": "nosniff" });
      res.end(req.method === "HEAD" ? undefined : chu);
    };
    let url;
    let duong;
    try {
      url = new URL(req.url, "http://tv");
      duong = decodeURIComponent(url.pathname);
    } catch {
      return tra(400);
    }
    if (req.method === "POST" && duong === "/ghi") {
      let than = "";
      req.setEncoding("utf8").on("data", (d) => {
        than += d;
        if (than.length > 4096) req.destroy();
      }).on("end", () => {
        let o;
        try {
          o = JSON.parse(than);
        } catch {
          return tra(400);
        }
        if (!o || typeof o !== "object" || dong >= 2000) return tra(400);
        dong++;
        const viet = Object.fromEntries(GIU.filter((k) => /^(string|number)$/.test(typeof o[k])).map((k) => [k, String(o[k]).slice(0, 200)]));
        mkdirSync(dirname(ghi), { recursive: true });
        appendFileSync(ghi, `${JSON.stringify({ luc: new Date().toISOString(), ...viet, ua: String(req.headers["user-agent"] ?? "").slice(0, 300) })}\n`);
        tra(204);
      });
      return undefined;
    }
    if (req.method !== "GET" && req.method !== "HEAD") return tra(405);
    if (duong === "/") return tra(200, trang(Math.min(BUOC.length + 1, Math.max(1, Number(url.searchParams.get("b")) || 1))), LOAI[".html"]);
    const tep = resolve(ROOT, `.${duong}`);
    const trong = relative(ROOT, tep).split(sep).join("/");
    const loai = LOAI[extname(tep).toLowerCase()];
    if (!/^(blocks\/html|tokens)\//.test(trong) || !loai || !statSync(tep, { throwIfNoEntry: false })?.isFile()) return tra(404, "Không có trang này");
    res.writeHead(200, { "content-type": loai, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    if (req.method === "HEAD") return res.end();
    return createReadStream(tep).pipe(res);
  });
  await new Promise((ok, hong) => server.once("error", hong).listen(port, host, ok));
  setTimeout(() => {
    server.close();
    server.closeAllConnections();
  }, gio * 3_600_000).unref();
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const doc = (ten) => (process.argv.includes(ten) ? process.argv[process.argv.indexOf(ten) + 1] : undefined);
  const co = diaChi();
  const host = doc("--host") ?? co[0];
  const port = Number(doc("--port") ?? 8108);
  const gio = Number(doc("--gio") ?? 12);
  if (!host) {
    console.log('error: "máy này chưa có địa chỉ trong mạng nhà: nối mạng, hay chỉ rõ --host"');
    process.exitCode = 1;
  } else {
    try {
      await moMay({ host, port, gio });
      console.log(`mo: "http://${host}:${port}"\nghi: .design-kit/thu-tv.jsonl\ntat: "Ctrl+C, hoặc tự tắt sau ${gio} giờ"${co.length > 1 ? `\nkhac: ${co.filter((x) => x !== host).join(" ")}` : ""}`);
    } catch (e) {
      console.log(`error: "${e.code === "EADDRINUSE" ? `cổng ${port} đang có chương trình khác dùng: thêm --port` : e.message}"`);
      process.exitCode = 1;
    }
  }
}
