// Thư viện màu dùng chung: đọc khối token theo chế độ, kiểm cặp tương phản, kẹp gamut.
import { pathToFileURL } from "node:url";

// Tên gói, không phải đường dẫn: npm đưa gói phụ thuộc lên node_modules của nơi cài (25/11/2026).
const colorjs = process.env.DK_COLORJS ? pathToFileURL(process.env.DK_COLORJS).href : "colorjs.io";
export const { default: Color } = await import(colorjs);

// [chữ/thành phần, nền, ngưỡng WCAG]
export const PAIRS = [
  ["text", "bg", 4.5], ["text", "surface", 4.5], ["text", "surface-2", 4.5],
  ["text-2", "bg", 4.5], ["text-2", "surface", 4.5], ["text-2", "surface-2", 4.5],
  ["accent-text", "bg", 4.5], ["accent-text", "surface", 4.5], ["accent-text", "accent-soft", 4.5],
  ["on-accent", "accent", 4.5],
  ["ok", "bg", 4.5], ["ok", "ok-soft", 4.5], ["warn", "bg", 4.5], ["warn", "warn-soft", 4.5],
  ["bad", "bg", 4.5], ["bad", "bad-soft", 4.5], ["info", "bg", 4.5], ["info", "info-soft", 4.5],
  ["border-strong", "surface", 3], ["focus", "bg", 3], ["accent", "bg", 3],
];

/**
 * Khối sáng và tối của một hướng, nguyên văn: { light: {tên: "oklch(...)"}, dark: {...} }. Cho doi-mau (chép lại đúng chuỗi cũ)
 * và tao-design-md; muốn biết màu người dùng thật sự thấy thì dùng `modes`.
 */
export function blocks(css, huong) {
  const light = css.match(new RegExp(`\\[data-dk="${huong}"\\]\\s*\\{([^}]*)\\}`))?.[1];
  const dark = css.match(new RegExp(`\\[data-dk="${huong}"\\]\\[data-theme="dark"\\]\\s*\\{([^}]*)\\}`))?.[1];
  // Sai --huong (tệp của hướng khác) từng đổ vỡ với "Cannot read properties of null" (19/11/2026).
  if (light === undefined || dark === undefined) throw new Error(`no [data-dk="${huong}"]${light === undefined ? "" : '[data-theme="dark"]'} block in the file: wrong --huong?`);
  const vars = (s) => Object.fromEntries([...s.matchAll(/--([\w-]+):\s*(oklch\([^)]*\))/g)].map((m) => [m[1], m[2]]));
  return { light: vars(light), dark: vars(dark) };
}

const isColor = (v) => {
  try {
    new Color(v);
    return true;
  } catch {
    return false;
  }
};

/** Bỏ các khối @media (prefers-contrast: more) { … } và @supports not (color: …) { … }, đếm ngoặc vì bên trong còn khối lồng. */
export function boKhoiSinh(css) {
  let out = "";
  for (let i = 0; i < css.length; ) {
    const n = css.slice(i).search(/@media \(prefers-contrast: more\)|@supports not \(color:/);
    const j = n < 0 ? -1 : i + n;
    if (j < 0) return out + css.slice(i);
    out += css.slice(i, j);
    let k = css.indexOf("{", j) + 1;
    for (let sau = 1; k < css.length && sau; k++) sau += css[k] === "{" ? 1 : css[k] === "}" ? -1 : 0;
    i = k;
  }
  return out;
}

/**
 * Màu ở từng chế độ, theo thứ tự đè của CSS: khối cùng bộ chọn thì khối sau thắng, khối tối đè lên khối sáng (bộ chọn mạnh hơn),
 * token khối tối không nhắc tới thì lấy của khối sáng. `system-dark` là khối trong prefers-color-scheme, thứ người để máy ở chế
 * độ tối nhận được: hai khối tối là hai bản chép, sửa một bản quên bản kia là chuyện thường (22/12/2026).
 */
export function modes(css, huong) {
  // Khối tương phản cao và khối cho trình duyệt cũ (sinh-tuong-phan.mjs) dùng lại đúng các bộ chọn này: bỏ ra, không thì màu của chúng đè lên
  // màu thường khi đọc.
  const bare = boKhoiSinh(css.replace(/\/\*[\s\S]*?\*\//g, ""));
  const dk = `\\[data-dk=["']?${huong}["']?\\]`;
  const read = (sel) => {
    const found = [...bare.matchAll(new RegExp(`${sel}\\s*\\{([^}]*)\\}`, "g"))];
    return found.length ? Object.fromEntries(found.flatMap((m) => [...m[1].matchAll(/--([\w-]+)\s*:\s*([^;]*)/g)].map((x) => [x[1], x[2].replace(/!important\s*$/, "").trim()]))) : undefined;
  };
  const light = read(dk);
  const dark = read(`${dk}\\[data-theme=["']?dark["']?\\]`);
  const auto = read(`${dk}:not\\(\\[data-theme=["']?light["']?\\]\\)`);
  if (!light || !dark) throw new Error(`no [data-dk="${huong}"]${light ? '[data-theme="dark"]' : ""} block in the file: wrong --huong?`);
  // var(--x) trỏ tới token khác trong cùng chế độ; vòng lặp thì dừng sau vài bước.
  const settle = (v) => Object.fromEntries(Object.entries(v).map(([k, raw]) => {
    let s = raw;
    for (let i = 0, m; i < 6 && (m = /^var\(\s*--([\w-]+)\s*\)$/.exec(s)); i++) s = v[m[1]] ?? "";
    return [k, s];
  }));
  return { light: settle(light), dark: settle({ ...light, ...dark }), ...(auto ? { "system-dark": settle({ ...light, ...auto }) } : {}) };
}

export const wcag = (fg, bg) => new Color(bg).contrast(new Color(fg), "WCAG21");
export const apca = (fg, bg) => Math.abs(new Color(bg).contrast(new Color(fg), "APCA"));
export const inGamut = (c) => new Color(c).inGamut("srgb");

/** Chroma lớn nhất còn trong sRGB ở L, H cho trước. */
export function maxChroma(L, H) {
  let lo = 0, hi = 0.4;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (new Color(`oklch(${L} ${mid} ${H})`).inGamut("srgb")) lo = mid;
    else hi = mid;
  }
  return lo;
}

export const ok = (L, C, H) => `oklch(${L.toFixed(3)} ${C.toFixed(3)} ${H.toFixed(1)})`;
export const parse = (s) => s.match(/oklch\(([\d.]+%?)\s+([\d.]+)\s+([\d.]+)/).slice(1, 4).map((v) => (v.endsWith("%") ? parseFloat(v) / 100 : parseFloat(v)));

/** Kiểm mọi cặp; trả danh sách cặp trượt { mode, pair, wcag }. */
export function checkPairs(sets) {
  const fails = [];
  let total = 0;
  for (const [mode, v] of Object.entries(sets)) {
    for (const [fg, bg, min] of PAIRS) {
      total++;
      const bad = [fg, bg].find((k) => !v[k] || !isColor(v[k]));
      if (bad) { fails.push({ mode, pair: `${fg}/${bg}`, wcag: v[bad] ? `cannot read --${bad}: ${v[bad].slice(0, 60)}` : `missing token --${bad}` }); continue; }
      const w = wcag(v[fg], v[bg]);
      const out = !inGamut(v[fg]) || !inGamut(v[bg]);
      if (w < min || out) fails.push({ mode, pair: `${fg}/${bg}`, wcag: `${w.toFixed(2)}${out ? " (out of sRGB gamut)" : ""}` });
    }
  }
  return { fails, total };
}
