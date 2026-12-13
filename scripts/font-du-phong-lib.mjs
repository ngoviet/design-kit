// Khối @font-face dự phòng chỉnh cỡ, sinh từ data/font-du-phong.json. Một nguồn cho tokens/fonts.css và tokens/fonts-local.css:
// scripts/sinh-font-du-phong.mjs ghi khối vào hai tệp, scripts/tai-font.mjs giữ nguyên khối khi tải lại font.

export const MO = "/* ---- font dự phòng chỉnh cỡ";
export const DONG = "/* ---- hết font dự phòng ---- */";
const KHOI = /\/\* ---- font dự phòng chỉnh cỡ[\s\S]*?\/\* ---- hết font dự phòng ---- \*\/\n?/;

/** Tên họ font dự phòng của một font web. */
export const tenDuPhong = (ho) => `${ho} Fallback`;

/** Khối CSS (kết thúc bằng xuống dòng) từ dữ liệu đã đo. */
export function khoiCss(data) {
  const mat = data.mat.map((m) => {
    const ten = data.may[m.may];
    if (!ten) throw new Error(`data/font-du-phong.json: "${m.may}" không có trong "may"`);
    return [
      "@font-face {",
      `  font-family: "${tenDuPhong(m.ho)}";`,
      `  font-style: ${m.st};`,
      `  font-weight: ${m.w};`,
      `  src: ${ten.map((t) => `local("${t}")`).join(", ")};`,
      `  size-adjust: ${m.sizeAdjust};`,
      `  ascent-override: ${m.ascentOverride};`,
      `  descent-override: ${m.descentOverride};`,
      `  line-gap-override: ${m.lineGapOverride};`,
      "}",
    ].join("\n");
  });
  return `${MO}: sinh bằng node scripts/sinh-font-du-phong.mjs từ data/font-du-phong.json, không sửa tay ---- */
/* Mỗi font web có họ "<tên> Fallback": font máy được phóng (size-adjust) và chỉnh ascent, descent cho khớp font web,
   đo trên chữ tiếng Việt. Font máy: ${data.ghiChuMay}.
   Token đặt họ này ngay sau font web, nên chữ vẽ lúc font web chưa về đã chiếm đúng chỗ của nó: font về (font-display:
   swap) thì bố cục gần như không dịch (CLS). Máy không có font nào trong src thì mặt bị bỏ qua, trình duyệt dùng font kế
   tiếp trong chuỗi như trước. */
${mat.join("\n")}
${DONG}
`;
}

/** Thay khối cũ trong `css` bằng `khoi`; chưa có thì nối vào cuối. */
export function thayKhoi(css, khoi) {
  if (KHOI.test(css)) return css.replace(KHOI, khoi);
  return `${css.replace(/\n*$/, "\n")}${khoi}`;
}

/** Khối đang có trong `css`, hoặc "" nếu chưa có. */
export const layKhoi = (css) => KHOI.exec(css)?.[0] ?? "";
