import { fail } from "../errors.js";
import { parseHex } from "../image/pixels.js";
import type { Box, RGB } from "./ink.js";

/** Phần người xem ảnh khai: chữ nào nằm ở đâu, màu gì. Máy nhận chữ tiếng Việt trên ảnh còn kém (đọc đủ một trong sáu dòng, 29/12/2026) nên không đoán thay. */
export interface TextRegion {
  text: string;
  box: Box;
  color: RGB;
  bold: boolean;
  /** Cỡ chữ nếu biết chắc, theo điểm ảnh của `size`. */
  px?: number;
  page: number;
}
export interface ItemRegion {
  name: string;
  box: Box;
  page: number;
}
export interface Regions {
  /** Khổ ảnh mà người khoanh đang nhìn; toạ độ tính theo khổ này. */
  size?: [number, number];
  text: TextRegion[];
  items: ItemRegion[];
  /** Những trang đã xem, khi tệp có nhiều trang: trang nằm trong đây mà không có vùng nào là trang không có chữ. */
  pages?: number[];
}

export const REGIONS_EXAMPLE = '{"size":[1080,1350],"text":[{"text":"SALE CUỐI NĂM","box":[120,130,712,112],"color":"#ffe600","bold":true}],"items":[{"name":"product","box":[60,770,225,300]}]}';

export function parseRegions(src: string, label: string): Regions {
  const bad = (what: string): never => fail(`${label}: ${what}`, "VALIDATION_ERROR", [`Shape: ${REGIONS_EXAMPLE}`, 'box is [left, top, width, height] in pixels of size; a picture with no text at all is {"text":[]}']);
  let raw: unknown;
  try {
    raw = JSON.parse(src.charCodeAt(0) === 0xfeff ? src.slice(1) : src);
  } catch (e) {
    return bad(`not JSON (${(e as Error).message})`);
  }
  const root = raw as { size?: unknown; text?: unknown; items?: unknown; pages?: unknown };
  if (!raw || typeof raw !== "object" || !Array.isArray(root.text)) return bad('needs a "text" list');
  const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const only = (it: object, at: string, known: string[]): void => {
    const odd = Object.keys(it).find((k) => !known.includes(k));
    if (odd) bad(`${at} does not know "${odd}" (it takes ${known.join(", ")})`);
  };
  only(root, "the file", ["size", "text", "items", "pages"]);
  const pages = root.pages as number[] | undefined;
  if (pages !== undefined && !(Array.isArray(pages) && pages.length && pages.every((v) => Number.isInteger(v) && v > 0))) bad('"pages" lists the pages you have looked at, such as [1, 2]');
  const size = root.size as [number, number] | undefined;
  if (size !== undefined && !(Array.isArray(size) && size.length === 2 && size.every((v) => number(v) && v > 0))) bad('"size" is [width, height]');
  if (root.items !== undefined && !Array.isArray(root.items)) bad('"items" is a list');
  const one = (v: unknown, at: string, known: string[]): { it: Record<string, unknown>; box: Box; page: number } => {
    if (!v || typeof v !== "object") return bad(`${at} is not an object`);
    only(v, at, known);
    const it = v as Record<string, unknown>;
    const b: unknown = it["box"];
    if (!Array.isArray(b) || b.length !== 4 || !b.every(number) || b[2]! <= 0 || b[3]! <= 0) return bad(`${at}.box is [left, top, width, height], with a width and height above 0`);
    const page = it["page"] ?? 1;
    if (!Number.isInteger(page) || (page as number) < 1) bad(`${at}.page is a whole number, 1 or more`);
    return { it, box: { x: b[0]!, y: b[1]!, w: b[2]!, h: b[3]! }, page: page as number };
  };
  const words = (v: unknown, why: string): string => (typeof v === "string" && v.trim() ? v.trim() : bad(why));
  return {
    ...(size ? { size } : {}),
    ...(pages ? { pages } : {}),
    text: root.text.map((v, i) => {
      const at = `text[${i}]`;
      const { it, box, page } = one(v, at, ["text", "box", "color", "bold", "px", "page"]);
      const text = words(it["text"], `${at}.text is the words in the box, with \\n where the line breaks`);
      const color = words(it["color"], `${at}.color is the colour of the letters, as #rrggbb; near enough is fine`);
      if (!/^#([\da-f]{3}|[\da-f]{6})$/i.test(color)) bad(`${at}.color is the colour of the letters, as #rrggbb; near enough is fine`);
      const px = it["px"];
      if (px !== undefined && !(number(px) && px > 0)) return bad(`${at}.px is the font size in pixels, only when you know it`);
      if (it["bold"] !== undefined && typeof it["bold"] !== "boolean") bad(`${at}.bold is true or false`);
      return { text, box, color: parseHex(color), bold: it["bold"] === true, ...(px === undefined ? {} : { px }), page };
    }),
    items: ((root.items as unknown[] | undefined) ?? []).map((v, i) => {
      const at = `items[${i}]`;
      const { it, box, page } = one(v, at, ["name", "box", "page"]);
      return { name: words(it["name"], `${at}.name says what it is: product, logo, button`), box, page };
    }),
  };
}
