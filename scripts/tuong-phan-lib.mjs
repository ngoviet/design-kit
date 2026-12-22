// Bản tương phản cao của một hướng (máy người dùng bật "tăng tương phản", prefers-contrast: more): cùng bộ giải với bộ màu, ngưỡng AAA cho chữ.
// Khối nằm cuối tokens/<hướng>.css giữa hai dấu mốc; script sinh-tuong-phan.mjs ghi, doi-mau tính lại khi đổi sắc.
import { modes } from "./mau-lib.mjs";
import { asHex, moreContrast } from "./themes-lib.mjs";

const MO = "/* ---- tương phản cao";
const DONG = "/* ---- hết tương phản cao ---- */";
const KHOI = /\n*\/\* ---- tương phản cao[\s\S]*?\/\* ---- hết tương phản cao ---- \*\/\n?/;
// Thứ tự ghi. Nền, bóng, chữ trên nút giữ nguyên nên không có ở đây.
const GHI = ["text", "text-2", "accent", "accent-text", "ok", "warn", "bad", "info", "border-strong", "focus"];

/** Token khác bản thường: { light: {...}, dark: {...} }, màu hex. */
export function tuongPhan(css, huong) {
  const m = modes(css, huong);
  const cao = (mode) => {
    const t = { "bg-edge": m[mode]["bg"], ...m[mode] };
    const more = moreContrast(t, mode);
    return Object.fromEntries(GHI.filter((k) => more[k] !== t[k]).map((k) => [k, asHex(more[k])]));
  };
  return { light: cao("light"), dark: cao("dark") };
}

/** `css` với khối tương phản cao tính lại từ chính các màu trong nó. */
export function ghiTuongPhan(css, huong) {
  const { light, dark } = tuongPhan(css, huong);
  const body = (t, pad) => Object.entries(t).map(([k, v]) => `${pad}--${k}: ${v};`).join("\n");
  // Vạch chia cũng đậm lên: máy đã xin thấy rõ ranh giới.
  const vien = (pad) => `\n${pad}--border: var(--border-strong); --card-border: var(--border-strong); --pop-border: var(--border-strong);`;
  const khoi = `${MO}: sinh bằng node scripts/sinh-tuong-phan.mjs từ các màu ở trên, không sửa tay ---- */
@media (prefers-contrast: more) {
  [data-dk="${huong}"] {
${body(light, "    ")}${vien("    ")}
  }
  @media (prefers-color-scheme: dark) {
    [data-dk="${huong}"]:not([data-theme="light"]) {
${body(dark, "      ")}${vien("      ")}
    }
  }
  [data-dk="${huong}"][data-theme="dark"] {
${body(dark, "    ")}${vien("    ")}
  }
}
${DONG}
`;
  return `${css.replace(KHOI, "\n").replace(/\n*$/, "\n")}\n${khoi}`;
}
