// Lối lùi màu cho trình duyệt chưa có oklch() và color-mix() (Chromium dưới 111). TV Samsung và LG đời 2024 chạy Chromium 108, đời 2023 chạy 94;
// webview của bảng treo tường có khi còn cũ hơn. Trình duyệt đó vẫn nhận `--bg: oklch(…)` rồi hỏng ở nơi dùng var(--bg): nền trong suốt, có trang ra
// chữ đen trên nền đen. Hai dòng liền nhau (mã hex rồi oklch) không cứu được biến; chỉ ghi đè chính biến đó trong @supports not (…) mới được.
// Khối nằm ngay sau luật cuối cùng có hai hàm này, trước khối tương phản cao: đặt ở cuối tệp thì nó đè lên bản tương phản cao.
// Hàm thuần, không phụ thuộc gói nào: themes-lib.mjs dùng nó và cũng giữ như vậy.

const HAM = /\b(?:oklch|color-mix)\(/;
const MO = "/* ---- màu cho trình duyệt cũ";
const DONG = "/* ---- hết màu cho trình duyệt cũ ---- */";
const KHOI = /\n\/\* ---- màu cho trình duyệt cũ[\s\S]*?\/\* ---- hết màu cho trình duyệt cũ ---- \*\//;

/** oklch(L C H) → hex, hay rgba() khi có độ trong: hai cách viết mọi trình duyệt đều hiểu. Ma trận của Björn Ottosson, như CSS Color 4. */
export function sRGB(v) {
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)\s*)?\)$/.exec(v);
  if (!m) throw new Error(`không đọc được: ${v}`);
  const [L, C, H, A] = m.slice(1).map((x) => (x === undefined ? 1 : Number(x)));
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const n = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const kenh = [4.0767416621 * l - 3.3077115913 * n + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * n - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * n + 1.707614701 * s]
    .map((x) => Math.round(Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)) * 255));
  return A < 1 ? `rgba(${kenh.join(", ")}, ${A})` : `#${kenh.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Giá trị tương đương không dùng hai hàm mới. color-mix() trên biến không tính sẵn được (bộ màu người dùng chọn đổi biến đó), nên lấy màu gần nhất:
 * mặt trong mờ thành mặt đặc, vạch pha loãng thành --border, màu pha giữa hai token thành token chiếm phần lớn hơn.
 */
export function mauCu(v) {
  const s = v
    .replace(/color-mix\(in oklab, (var\(--[\w-]+\)) (\d+)%, transparent\)/g, (_, a, n) => (+n >= 50 ? a : "var(--border)"))
    .replace(/color-mix\(in oklab, (var\(--[\w-]+\)), (var\(--[\w-]+\)) (\d+)%\)/g, (_, a, b, n) => (+n > 50 ? b : a))
    .replace(/oklch\([^()]*\)/g, sRGB);
  if (HAM.test(s)) throw new Error(`chưa có lối lùi cho trình duyệt cũ: ${v}`);
  return s;
}

/** Các câu lệnh ở một tầng: [{ dau, than, tu, den }], `than` là phần trong ngoặc. Bỏ qua chú thích và chuỗi. */
function cau(css, tu = 0, den = css.length) {
  const out = [];
  let bat = -1;
  let mo = -1;
  let sau = 0;
  for (let i = tu; i < den; i++) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      i = css.indexOf("*/", i + 2) + 1;
      continue;
    }
    if (c === '"' || c === "'") {
      if (bat < 0) bat = i;
      i = css.indexOf(c, i + 1);
      continue;
    }
    if (bat < 0 && /\S/.test(c)) bat = i;
    if (c === "{" && sau++ === 0) mo = i;
    else if (c === "}" && --sau === 0) {
      out.push({ dau: css.slice(bat, mo).trim(), than: [mo + 1, i], tu: bat, den: i + 1 });
      bat = -1;
    } else if (c === ";" && sau === 0) bat = -1;
  }
  return out;
}

/** Bản lùi của một câu lệnh: chỉ những khai báo có hàm mới. Rỗng khi không có gì. */
function lui(css, c, pad) {
  if (/^@supports\b|prefers-contrast/.test(c.dau)) return "";
  if (c.dau.startsWith("@")) {
    const trong = cau(css, ...c.than).map((x) => lui(css, x, `${pad}  `)).join("");
    return trong && `${pad}${c.dau} {\n${trong}${pad}}\n`;
  }
  const than = css.slice(...c.than).replace(/\/\*[\s\S]*?\*\//g, "");
  const khai = than.split(";").map((d) => d.trim()).filter((d) => HAM.test(d)).map((d) => {
    const i = d.indexOf(":");
    return `${d.slice(0, i).trim()}: ${mauCu(d.slice(i + 1).trim())};`;
  });
  if (!khai.length) return "";
  // Gói nhiều khai báo vào một dòng: khối sinh tự động, không ai sửa tay.
  const dong = [""];
  for (const k of khai) {
    if (dong.at(-1) && dong.at(-1).length + k.length > 140) dong.push("");
    dong[dong.length - 1] += `${dong.at(-1) ? " " : ""}${k}`;
  }
  return `${pad}${c.dau} {\n${dong.map((d) => `${pad}  ${d}\n`).join("")}${pad}}\n`;
}

/** `css` với khối lối lùi tính lại từ chính các màu trong nó. `lenh`: lệnh sinh, ghi vào dấu mốc. */
export function ghiMauCu(css, lenh) {
  const goc = css.replace(KHOI, "");
  const co = cau(goc).map((c) => ({ c, s: lui(goc, c, "  ") })).filter((x) => x.s);
  if (!co.length) return goc;
  const den = co.at(-1).c.den;
  const khoi = `\n${MO} (chưa có oklch(), color-mix()): sinh bằng ${lenh}, không sửa tay ---- */\n@supports not (color: oklch(0 0 0)) {\n${co.map((x) => x.s).join("")}}\n${DONG}`;
  return goc.slice(0, den) + khoi + goc.slice(den);
}
