import type { DocKind } from "./text.js";

/** Các phép đo của check-doc. Ngưỡng và nguồn từng dòng: docs/tieu-chi-tai-lieu-va-hinh.md, mục 1 và 3. */
export interface DocCheck {
  id: string;
  /** Mức nặng nhất của phép đo ở từng loại tệp; loại không có tên ở đây thì không đo. */
  gate: Partial<Record<DocKind, "hard" | "soft">>;
  /** Phải vẽ trang ra mới đo được. */
  drawn?: true;
  /** Chỉ đo khi có bản gốc để so (--against). */
  against?: true;
  what: string;
}
const office = <T>(g: T): Record<"docx" | "pptx" | "xlsx", T> => ({ docx: g, pptx: g, xlsx: g });

export const DOC_CHECKS: DocCheck[] = [
  { id: "kept", gate: office("hard"), against: true, what: "with --against: words, numbers, formulas, pictures, charts, links and comments of the original are still there. Not seen: numbers Word makes by itself, rows under a merged cell, ranges behind a chart or a list, text in pictures" },
  { id: "placeholder", gate: { ...office("hard"), pdf: "hard" }, what: "no lorem ipsum, TODO, [insert …, Click to add left in the text" },
  { id: "alt", gate: { ...office("hard"), pdf: "hard" }, what: "pictures and charts have alt text that is not a file name or a path" },
  { id: "table-header", gate: office("hard"), what: "a data table marks its header row, so it repeats on the next page and has column names; in a long sheet it stays in view" },
  { id: "table-simple", gate: office("soft"), what: "no merged cells or nested tables inside data" },
  { id: "fonts", gate: office("soft"), what: "at most two font families, none of the pre-Unicode Vietnamese ones (.Vn…, VNI-…)" },
  { id: "doc-title", gate: { ...office("soft"), pdf: "hard" }, what: "the properties carry a title that names the topic" },
  { id: "language", gate: { docx: "soft", pptx: "soft", pdf: "hard" }, what: "the text declares its language, and Vietnamese text says Vietnamese" },
  { id: "contrast", gate: { ...office("hard"), pdf: "hard" }, drawn: true, what: "text at 4.5:1 or more against what is drawn behind it, large text 3:1" },
  { id: "heading", gate: { docx: "soft" }, what: "headings use heading styles and skip no level" },
  { id: "spacing", gate: { docx: "soft" }, what: "space comes from styles, not from empty paragraphs or runs of three spaces and more" },
  { id: "slide-title", gate: { pptx: "hard" }, what: "every slide has a title in a real title placeholder" },
  { id: "text-size", gate: { pptx: "soft" }, what: "slide text at 18 pt or more, inherited sizes and shrink-to-fit counted" },
  { id: "geometry", gate: { pptx: "soft" }, what: "nothing past the slide edge, no overlap, no stretched picture, text at least 0.5 in from the edge" },
  { id: "sums", gate: { docx: "hard", pptx: "hard", xlsx: "soft" }, what: "a table agrees with itself: quantity × price is the amount, and typed totals and taxes match the rows above" },
  { id: "chart", gate: office("hard"), what: "columns, bars and areas start at 0 and are not cut off, slices add up to 100% with no total among them, typed labels say what the data says; no 3D. Not seen: charts pasted as pictures (check-art measures those)" },
  { id: "chart-colour", gate: office("soft"), what: "at most four series or slices told apart by colour, and 3:1 against what is next to them unless the numbers are written on the shapes" },
  { id: "number-text", gate: { xlsx: "hard" }, what: "numbers and dates are stored as numbers and dates" },
  { id: "sum-range", gate: { xlsx: "hard" }, what: "a total covers every row of numbers above it" },
  { id: "formula-error", gate: { xlsx: "hard" }, what: "no cell shows #REF!, #DIV/0!, #NAME?, #VALUE!" },
  { id: "negative-red", gate: { xlsx: "hard" }, what: "negative numbers are not marked by red alone" },
  { id: "number-format", gate: { xlsx: "soft" }, what: "amounts carry thousands separators, ratios are not raw decimals, a column shows its dates in one order" },
  { id: "column-width", gate: { xlsx: "soft" }, what: "numbers fit their column instead of showing ####, and no text is cut off by the next cell" },
  { id: "sheet-name", gate: { xlsx: "soft" }, what: "sheets are named for what they hold, and none is blank" },
  { id: "print", gate: { xlsx: "soft" }, what: "prints one page wide, with the header row on every page" },
  { id: "text-layer", gate: { pdf: "hard" }, drawn: true, what: "every page has real text that copies out as readable Unicode" },
  { id: "tags", gate: { pdf: "hard" }, drawn: true, what: "the file is tagged and no text sits outside the tags" },
  { id: "fonts-embedded", gate: { pdf: "hard" }, drawn: true, what: "every font travels inside the file" },
];
export const checksFor = (kind: DocKind): DocCheck[] => DOC_CHECKS.filter((c) => c.gate[kind]);
