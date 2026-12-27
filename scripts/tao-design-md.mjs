// Sinh design/<huong>/DESIGN.md từ tokens/core.css + tokens/<huong>.css (nguồn duy nhất là CSS).
// Dùng: node scripts/tao-design-md.mjs   rồi   npx @google/design.md lint design/<huong>/DESIGN.md
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const core = readFileSync(join(root, "tokens/core.css"), "utf8");

const HUONG = {
  dem: {
    name: "design-kit · Đêm",
    dung: "ứng dụng, dashboard, công cụ quản trị, card Home Assistant",
    overview:
      "Giao diện làm việc, đọc nhanh và dày thông tin. Tối là chế độ chính, sáng là bản phụ có cùng cấu trúc. Trung tính nhuốm lam rất nhẹ (h 250) để nền tối không chết, một màu nhấn xanh ngọc duy nhất dành cho hành động chính và trạng thái chọn. Không trang trí: phân cấp bằng cỡ chữ, độ đậm và khoảng cách, không bằng gradient hay bóng đổ lớn.",
    type: "Be Vietnam Pro cho mọi chữ (thiết kế cho tiếng Việt, dấu chồng không bị cắt). Số liệu và mã dùng JetBrains Mono với `font-variant-numeric: tabular-nums`. Thân 16px, chữ phụ 14px, nhãn nhỏ nhất 12px.",
    layout: "Lưới 12 cột, khoảng cách bậc 4px. Mật độ cao nhưng mỗi nhóm cách nhau ít nhất `--sp-5` (24px). Thành phần tự co theo khung chứa bằng container queries, không theo bề rộng màn hình.",
    trietLy: [
      ["Calm", "chỉ thứ bất thường mới có màu và chữ"],
      ["Seamful", "số đang sống luôn kèm tuổi và nguồn"],
    ],
    dos: [
      "Một hành động chính mỗi vùng, dùng `--accent`; hành động phụ dùng nút viền.",
      "Màu trạng thái luôn đi kèm chữ hoặc icon, không dùng màu làm tín hiệu duy nhất.",
      "Số liệu dùng mono + tabular-nums để cột thẳng hàng.",
    ],
    donts: [
      "Không đặt thẻ trong thẻ; không dùng viền trái màu làm điểm nhấn.",
      "Không glow, không gradient tím/xanh trên nền tối.",
      "Không chữ dưới 12px, kể cả nhãn biểu đồ.",
    ],
  },
  giay: {
    name: "design-kit · Giấy",
    dung: "tài liệu, báo cáo, bài viết dài, trang hướng dẫn",
    overview:
      "Trang để đọc lâu. Sáng là chế độ chính. Nền gần trắng trung hoà (không dùng nền kem), chữ thân có chân Literata 18px, tiêu đề không chân Be Vietnam Pro. Một màu nhấn xanh mực cho liên kết và điểm nhấn hiếm. Phân cấp đến từ thang chữ và khoảng trắng.",
    type: "Thân Literata 18px, giãn dòng 1.7, độ dài dòng tối đa `var(--measure)` (32em). Tiêu đề Be Vietnam Pro 600–650. Giao diện phụ (nút, nhãn, bảng) dùng Be Vietnam Pro qua `--font-ui`.",
    layout: "Một cột đọc chính rộng tối đa `var(--measure)` (32em), mục lục bên trái trên màn rộng, thu thành hàng chip trên điện thoại. Khoảng cách giữa các mục lớn (`--sp-8`).",
    trietLy: [
      ["Tufte và Swiss", "tiêu đề nói thẳng kết luận, ít mép trái"],
      ["Gestalt", "khoảng cách trước, khung sau"],
    ],
    dos: [
      "Liên kết có gạch chân, `text-underline-offset: 3px`.",
      "Bảng có viền mảnh, chữ 14px, cột số căn phải.",
      "Trích dẫn và ghi chú dùng nền `--surface-2`, không dùng viền trái màu.",
    ],
    donts: [
      "Không nền kem / be (bị coi là dấu hiệu UI do AI làm).",
      "Không tiêu đề chữ nghiêng có chân cỡ lớn.",
      "Không quá 75 ký tự mỗi dòng ở thân bài.",
    ],
  },
  dam: {
    name: "design-kit · Đậm",
    dung: "landing page, marketing, trang giới thiệu sản phẩm",
    overview:
      "Trang thuyết phục, có cá tính. Tiêu đề Bricolage Grotesque cỡ lớn và đậm, màu nhấn đỏ son dùng mạnh tay cho hành động chính. Trung tính ấm rất nhẹ (h 40). Một khoảnh khắc chuyển động duy nhất mỗi trang, luôn có nhánh giảm chuyển động.",
    type: "Tiêu đề Bricolage Grotesque 700–800, tracking -0.02em, hero tới ~61px. Thân Be Vietnam Pro 17px.",
    layout: "Các mục rộng, nhịp lớn (`--sp-8`, `--sp-9`). Lưới linh hoạt, cho phép bất đối xứng. Hero không dùng số liệu khổng lồ làm điểm nhấn.",
    trietLy: [
      ["Norman", "một hành động hiển nhiên mỗi màn"],
      ["Rams", "chỉ nói điều đúng, bỏ thứ không đổi quyết định nào"],
    ],
    dos: [
      "Một lời kêu gọi chính, màu `--accent`, cao tối thiểu 44px.",
      "Hình minh hoạ thật (ảnh sản phẩm, ảnh chụp màn hình) thay cho icon trang trí.",
      "Mỗi mục có một ý, tiêu đề nói thẳng ý đó.",
    ],
    donts: [
      "Không eyebrow / kicker viết hoa phía trên tiêu đề.",
      "Không chữ gradient, không nền lưới, không vầng sáng toả tròn.",
      "Không ba thẻ tính năng giống hệt nhau xếp hàng.",
    ],
  },
  kinh: {
    name: "design-kit · Kính",
    dung: "nhà thông minh, nghe nhạc xem phim, ảnh, bản đồ, ứng dụng kiểu điện thoại, màn treo tường",
    overview:
      "Nội dung nằm trên mặt đặc, góc mềm. Chỉ lớp nổi trên cùng là kính: thanh đầu trang, thanh tab, trình phát, menu, hộp thoại. Kính cần có thứ thật phía sau (ảnh phòng, bìa album, bản đồ, tranh nền); trang nền trơn thì chọn Đêm. Bộ lọc của kính kẹp độ sáng phía sau nên chữ đủ tương phản dù ảnh trắng hay đen.",
    type: "Hanken Grotesk, tiêu đề 700. Chữ trên kính từ 500 trở lên và từ 14px. Số liệu JetBrains Mono.",
    layout: "Thẻ lớn, ít thẻ, khoảng cách rộng. Góc lồng nhau đồng tâm: bán kính trong = bán kính ngoài − đệm. Điều khiển hay dùng nằm trong tầm ngón cái ở điện thoại.",
    trietLy: [
      ["Calm", "lúc yên thì không mảng nào rực"],
      ["Seamful", "thiết bị chưa xác nhận thì nói là chưa"],
    ],
    dos: [
      "Thẻ, bảng, biểu mẫu dùng `.surface` (đặc); thanh dính dùng `.bar`, menu và hộp thoại dùng `.pop` (kính).",
      "Nhiều nhất ba mặt kính cùng lúc trên một màn; một thanh chứa nhiều nút thay cho nhiều nút kính rời.",
      "Có công tắc Giảm trong suốt trong phần cài đặt (`data-trong-suot=\"tat\"` trên `<html>`): Safari và Firefox chưa báo ý muốn này của máy.",
    ],
    donts: [
      "Không phủ kính lên thẻ nội dung, không đặt kính trong kính.",
      "Không kính trên nền trơn hay trên các đốm màu gradient dựng sẵn.",
      "Không làm chuyển động độ mờ, không quầng sáng phát quang, không giả khúc xạ.",
    ],
  },
  net: {
    name: "design-kit · Nét",
    dung: "công cụ kỹ thuật, trang quản trị, danh sách công việc, tài liệu API, nhật ký",
    overview:
      "Cấu trúc cảm thấy được chứ không phô ra. Khung trang tối hơn vùng làm việc một bậc; viền là một vòng mực rất nhạt, chỉ quanh vùng làm việc và lớp nổi; hàng tách nhau bằng khoảng cách và nền khi rê. Gần như một màu mực, nút chính bằng mực, một màu xanh chỉ cho mục đang chọn, focus và liên kết.",
    type: "IBM Plex Sans, tiêu đề 600, tracking −0.018em. Tên cột viết như câu thường, độ đậm 500. JetBrains Mono chỉ cho mã, địa chỉ, phím tắt và số cần thẳng cột.",
    layout: "Mật độ cao: hàng 36–40px với chuột, 44px với chạm (`--row-pad`). Hai vùng là đủ: điều hướng mờ hơn, vùng làm việc sáng hơn. Căn thẳng mép chữ giữa các vùng.",
    trietLy: [
      ["Cooper và Raskin", "viết kết quả cần đạt trước khi bày màn, lệnh nằm yên một chỗ"],
      ["Norman", "thứ bấm được trông ra bấm được, cả lúc đứng yên"],
    ],
    dos: [
      "Phân vùng bằng sắc độ nền (`--bg` với `--surface`) trước, viền sau.",
      "Phím tắt cho việc lặp lại, hiện cạnh tên lệnh.",
      "Số căn phải, `tabular-nums`, cùng số chữ số thập phân.",
    ],
    donts: [
      "Không góc vuông hàng loạt, nhãn chữ đơn cách, nhãn viết hoa giãn chữ, vạch lưới hay dấu cộng trang trí: đó là dấu hiệu của giao diện do máy sinh.",
      "Không kẻ vạch dưới mọi hàng rồi còn bọc thẻ quanh bảng.",
      "Không mũi tên sau mọi liên kết, không đánh số 01 / 02 cho các mục.",
    ],
  },
  vui: {
    name: "design-kit · Vui",
    dung: "học tập, gia đình, trẻ em, sức khoẻ, trò chơi nhỏ, chào người dùng mới",
    overview:
      "Khối tròn to, mặt màu nhạt thay cho viền xám, nút như phím đồ chơi: có gờ và lún xuống khi bấm. Bán kính đổi theo tầm quan trọng, không một cỡ cho mọi thứ. Mỗi việc làm xong được đáp lại ngay bằng một chuyển động nảy nhẹ. Vui ở hình khối và phản hồi, còn thông tin vẫn rõ và gọn.",
    type: "Tiêu đề Baloo 2 700, thân Nunito 17px, nút Nunito 800. Chữ cho trẻ em từ 18px. Nhãn viết như câu thường, không viết hoa toàn bộ.",
    layout: "Một việc mỗi màn hoặc mỗi thẻ. Đích bấm lớn (từ 48px), khoảng cách rộng. Tiến độ luôn thấy được.",
    trietLy: [
      ["Norman lúc thoải mái", "phản hồi rõ, tha thứ lỗi nhỏ"],
      ["Slow", "một nhịp dừng đúng chỗ, có điểm kết thúc"],
    ],
    dos: [
      "Phản hồi trong 100ms: nút lún khi bấm (`--btn-press`), kết quả hiện bằng `--ease-spring`.",
      "Dùng mặt màu `--accent-soft`, `--ok-soft`, `--info-soft` để phân nhóm; mỗi thẻ một màu.",
      "Khen cụ thể việc vừa làm được, sai thì chỉ cách làm lại, không trừ điểm hay doạ mất chuỗi ngày.",
    ],
    donts: [
      "Không nảy khi máy xin giảm chuyển động, không chuyển động lặp vô hạn.",
      "Không quá hai màu mạnh trong một màn, không confetti cho việc nhỏ.",
      "Không dùng cho bảng số liệu dày hay trang pháp lý, tài chính.",
    ],
  },
};

const lightBlock = (css, t) => css.match(new RegExp(`\\[data-dk="${t}"\\]\\s*\\{([^}]*)\\}`))[1];
const darkBlock = (css, t) => css.match(new RegExp(`\\[data-dk="${t}"\\]\\[data-theme="dark"\\]\\s*\\{([^}]*)\\}`))[1];
const vars = (s) => Object.fromEntries([...s.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const fam = (s) => s.split(",")[0].replace(/"/g, "").trim();
const coreVars = vars(core.match(/:root\s*\{([\s\S]*?)\n\}/)[1]);
// Token chất liệu: mặc định ở khối ":root, [data-dk]" của core.css, hướng ghi đè cái nó cần. Bỏ chú thích trước khi đọc.
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
const matVars = vars(bare(core.match(/:root, \[data-dk\]\s*\{([\s\S]*?)\n\}/)[1]));

for (const [t, h] of Object.entries(HUONG)) {
  const css = readFileSync(join(root, `tokens/${t}.css`), "utf8");
  const L = vars(bare(lightBlock(css, t)));
  const D = vars(bare(darkBlock(css, t)));
  // Hình khối: hướng ghi đè thì lấy của hướng, không thì của core.
  const V = { ...coreVars, ...matVars, ...L };
  const inPx = (v) => (/rem$/.test(v) ? `${+(parseFloat(v) * 16).toFixed(2)}px` : v === "0" ? "0" : v);
  const size = (v) => { const m = /^var\(--([\w-]+)\)$/.exec(v); return m ? size(V[m[1]]) : v; };
  const key = (v) => { const m = /^var\(--r-(sm|md|lg|full)\)$/.exec(v); return m ? `"{rounded.${m[1]}}"` : v; };
  const flat = V["pop-blur"] === "none";
  const body = L["fs-body"] === "var(--fs-base)" ? "1rem" : L["fs-body"];
  const lhBody = V["lh-body"];
  const displayFam = fam(L["font-display"]);
  const bodyFam = fam(L["font-body"]);
  const uiFam = fam(L["font-ui"] ?? L["font-body"]);
  const monoFam = fam(L["font-mono"]);
  const heroSize = t === "dam" ? "3.8rem" : "2.45rem";

  const colorMap = {
    primary: "accent", "on-primary": "on-accent", "primary-text": "accent-text", "primary-soft": "accent-soft",
    background: "bg", surface: "surface", "surface-variant": "surface-2", outline: "border",
    "on-surface": "text", "on-surface-variant": "text-2",
    success: "ok", "success-soft": "ok-soft", warning: "warn", "warning-soft": "warn-soft",
    error: "bad", "error-soft": "bad-soft", info: "info", "info-soft": "info-soft",
  };
  // Token phi chữ (ngưỡng 3:1, WCAG 1.4.11): lint DESIGN.md chỉ biết 4.5:1 cho chữ nên chỉ ghi ở bảng.
  const nonText = { "outline-strong (viền ô nhập)": "border-strong", "focus (vòng focus)": "focus" };
  const colors = Object.entries(colorMap).map(([k, v]) => `  ${k}: "${L[v]}"`).join("\n");
  const darkRows = Object.entries({ ...colorMap, ...nonText }).map(([k, v]) => `| \`${k}\` | \`--${v}\` | \`${L[v]}\` | \`${D[v]}\` |`).join("\n");

  const yaml = `---
version: alpha
name: "${h.name}"
description: "Hướng thẩm mỹ cho ${h.dung}. Sinh từ tokens/core.css + tokens/${t}.css — sửa CSS rồi chạy lại scripts/tao-design-md.mjs, không sửa tay tệp này."
colors:
${colors}
typography:
  display:
    fontFamily: ${displayFam}
    fontSize: ${heroSize}
    fontWeight: ${L["weight-display"]}
    lineHeight: 1.1
    letterSpacing: ${L["tracking-display"]}
  headline-lg:
    fontFamily: ${displayFam}
    fontSize: 2.45rem
    fontWeight: ${L["weight-display"]}
    lineHeight: 1.2
    letterSpacing: ${L["tracking-display"]}
  headline-md:
    fontFamily: ${displayFam}
    fontSize: 1.95rem
    fontWeight: 650
    lineHeight: 1.2
  title:
    fontFamily: ${displayFam}
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: ${bodyFam}
    fontSize: ${body}
    fontWeight: 400
    lineHeight: ${lhBody}
  body-sm:
    fontFamily: ${uiFam}
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: ${uiFam}
    fontSize: 0.75rem
    fontWeight: 600
    lineHeight: 1.35
  mono:
    fontFamily: ${monoFam}
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: ${V["r-sm"]}
  md: ${V["r-md"]}
  lg: ${V["r-lg"]}
  full: ${V["r-full"]}
spacing:
${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `  ${i}: ${coreVars[`sp-${i}`]}`).join("\n")}
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-sm}"
    rounded: ${key(V["r-btn"])}
    height: 44px
    padding: 0 20px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-sm}"
    rounded: ${key(V["r-btn"])}
    height: 44px
    padding: 0 20px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body}"
    rounded: ${key(V["r-input"])}
    height: 44px
    padding: 0 12px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: 24px
  page:
    backgroundColor: "{colors.background}"
    textColor: "{colors.on-surface}"
  muted-panel:
    backgroundColor: "{colors.surface-variant}"
    textColor: "{colors.on-surface-variant}"
  link:
    backgroundColor: "{colors.background}"
    textColor: "{colors.primary-text}"
  badge-primary:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-text}"
    typography: "{typography.label}"
    rounded: ${key(V["r-chip"])}
  badge-success:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    typography: "{typography.label}"
    rounded: ${key(V["r-chip"])}
  badge-warning:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    typography: "{typography.label}"
    rounded: ${key(V["r-chip"])}
  badge-error:
    backgroundColor: "{colors.error-soft}"
    textColor: "{colors.error}"
    typography: "{typography.label}"
    rounded: ${key(V["r-chip"])}
  badge-info:
    backgroundColor: "{colors.info-soft}"
    textColor: "{colors.info}"
    typography: "{typography.label}"
    rounded: ${key(V["r-chip"])}
  divider:
    backgroundColor: "{colors.outline}"
---`;

  const md = `${yaml}

# ${h.name}

Dùng cho: ${h.dung}. Token gốc ở \`tokens/core.css\` và \`tokens/${t}.css\`; gắn \`data-dk="${t}"\` lên \`<html>\`.

## Overview

${h.overview}

## Colors

Mọi cặp chữ/nền đã kiểm bằng \`node scripts/kiem-cap-mau.mjs\`: chữ ≥ 4.5:1, viền ô nhập và vòng focus ≥ 3:1, ở cả sáng lẫn tối, trong gamut sRGB. Dùng màu theo vai trò, không theo sắc:

- \`primary\` để tô nền nút chính; chữ màu nhấn dùng \`primary-text\` (đậm hơn một chút để đạt 4.5:1 trên nền).
- \`*-soft\` là nền nhạt cho huy hiệu và thông báo; chữ trên đó dùng màu đậm cùng tên.
- Màu trạng thái luôn kèm chữ hoặc icon.

Bản tối (khi \`prefers-color-scheme: dark\` hoặc \`data-theme="dark"\`):

| Token | Biến CSS | Sáng | Tối |
| --- | --- | --- | --- |
${darkRows}

## Typography

${h.type}

Thang tỉ lệ 1.25: 12 · 14 · 16 · 20 · 25 · 31 · 39${t === "dam" ? " · 61" : ""} px, các bậc lớn co giãn bằng \`clamp()\` (xem \`--fs-*\` trong \`tokens/core.css\`). Tiêu đề giãn dòng ≥ 1.2 để dấu tiếng Việt không chạm dòng trên. Luôn đặt \`lang="vi"\`.

## Layout

${h.layout}

Bề rộng tối thiểu phải chạy được: 320px, không cuộn ngang. Vùng bấm ≥ 24×24px, nút chính ≥ 44px.

## Elevation & Depth

Thẻ nằm yên dùng nhóm token \`--card-*\` (lớp \`.surface\`), lớp nổi (menu, hộp thoại, thông báo) dùng \`--pop-*\` (lớp \`.pop\`), thanh dính dùng \`--bar-*\`.

| Vai trò | Nền | Viền | Mờ phía sau |
| --- | --- | --- | --- |
| Thẻ | \`${V["card-bg"]}\` | \`${V["card-border"]}\` | \`${V["card-blur"]}\` |
| Lớp nổi | \`${V["pop-bg"]}\` | \`${V["pop-border"]}\` | \`${V["pop-blur"]}\` |

${flat ? "Ở chế độ tối, độ sâu đến từ nền sáng dần (`background` → `surface` → `surface-variant`), bóng chỉ phụ." : "Máy xin bớt trong suốt, xin tương phản cao, hay trình duyệt không có `backdrop-filter` thì mọi mặt tự thành đặc (đã viết sẵn trong tệp token)."}

## Shapes

Bo góc: nút ${inPx(size(V["r-btn"])).replace("999px", "tròn hẳn")}, ô nhập ${inPx(size(V["r-input"]))}, thẻ nhỏ ${inPx(V["r-md"])}, thẻ lớn và hộp thoại ${inPx(V["r-lg"])}, huy hiệu ${inPx(size(V["r-chip"])).replace("999px", "tròn hẳn")}${V["corner"] === "squircle" ? ", góc kiểu squircle (`corner-shape`; trình duyệt chưa có thì bo tròn thường)" : ""}. Không trộn quá hai mức bo trong một thành phần. Viền thẻ ${V["bw"]}, viền điều khiển ${V["bw-ctl"]}.

## Components

Khối mẫu đã qua cổng nằm ở \`blocks/html/\` (HTML/CSS thuần) và \`blocks/react/\` (React + shadcn/ui). Mỗi vùng dữ liệu có đủ bốn trạng thái: rỗng, đang tải, lỗi (kèm cách khắc phục), không có quyền.

## Triết lý

Một triết lý dẫn, một triết lý giữ thăng bằng (cách chọn: \`reference/philosophies.md\` của skill). Dưới đây là gợi ý của hướng này; mỗi dòng ghi thêm **phần tử nào
trên trang mang nó**. Không phần tử nào mang thì xoá dòng đó, đừng để lời hứa suông.

- Dẫn: **${h.trietLy[0][0]}** (${h.trietLy[0][1]}). Phần tử mang nó: …
- Giữ thăng bằng: **${h.trietLy[1][0]}** (${h.trietLy[1][1]}). Phần tử mang nó: …

## Dấu riêng

Token giúp trang đúng, không giúp trang này khác trang kia. Trước khi dựng, điền một câu: **dấu riêng của sản phẩm này là …** (một cách bày số liệu, một
kiểu ảnh, một cử chỉ, một cặp font, một sắc nhấn lấy từ thương hiệu) và để nó hiện ở đúng một chỗ dễ nhớ. Đổi sắc bằng \`design-kit doi-mau\`.

## Do's and Don'ts

Nên:
${h.dos.map((d) => `- ${d}`).join("\n")}
- Tôn trọng \`prefers-reduced-motion\`; chuyển động 120–320ms, easing ra${t === "vui" ? "; phần thưởng và nút được nảy nhẹ bằng `--ease-spring` (420ms)" : ", không nảy"}.

Không nên:
${h.donts.map((d) => `- ${d}`).join("\n")}
- Không dùng Inter / Roboto làm font mặc định.
`;
  mkdirSync(join(root, "design", t), { recursive: true });
  // Token đổi chỗ trong CSS thì chỗ đọc ở trên ra undefined: dừng, đừng ghi tệp sai.
  const thieu = md.split("\n").filter((l) => /\b(undefined|NaN)\b/.test(l));
  if (thieu.length) { console.error(`${t}: thiếu giá trị ở ${thieu.length} dòng: ${thieu[0].trim()}`); process.exit(1); }
  writeFileSync(join(root, "design", t, "DESIGN.md"), md);
  console.log(`design/${t}/DESIGN.md`);
}
