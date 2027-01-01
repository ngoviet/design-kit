/**
 * Danh sách phép đo của cổng, và lời nói về phép đo chưa cho kết quả.
 *
 * Trước 22/12/2026 một phép đo phụ hỏng (máy chủ dev tắt, bước bấm hụt, CDP từ chối) chỉ để lại ghi chú, còn bảng vẫn ghi "ok" và
 * `--recheck` nói "fixed" (issue 18). Nay mỗi chỗ hỏng là một `Gap`: bảng, dòng `status`, so với lượt trước và `--recheck` cùng đọc nó.
 */
export type Gate = "hard" | "soft";

/** Mọi phép đo có tên ở đây, để bảng `checks` liệt kê cả phép đo đã đạt. */
export const CHECKS = [
  ["render", "hard"], ["errors", "hard"], ["viewport", "hard"], ["overflow", "hard"], ["axe", "hard"], ["text-min", "hard"], ["heading-lh", "soft"], ["lang", "hard"], ["motion", "hard"],
  ["steps", "hard"], ["impeccable", "hard"], ["body-size", "soft"], ["body-lh", "soft"], ["measure", "soft"], ["font", "soft"],
  ["focus", "soft"], ["inner-scroll", "soft"], ["text-clip", "soft"], ["text-covered", "soft"], ["long-form", "soft"], ["input-zoom", "soft"], ["guide", "soft"], ["copy", "soft"], ["lcp", "soft"], ["cls", "soft"], ["standalone", "soft"], ["axe-bp", "soft"], ["pause", "soft"], ["reveal", "soft"],
  ["sticky", "soft"], ["screen-scale", "soft"], ["dialog-fit", "soft"], ["orientation", "soft"], ["autoplay", "soft"], ["permission", "soft"], ["touch", "soft"], ["text-zoom", "soft"], ["text-scale", "soft"], ["virtual-keyboard", "soft"], ["image-density", "soft"], ["hover-only", "soft"], ["safe-inset", "soft"], ["fold", "soft"], ["tv-text", "soft"], ["tv-safe", "soft"], ["tv-nav", "soft"], ["tv-engine", "soft"], ["text-spacing", "soft"], ["font-unit", "soft"], ["nfc", "soft"], ["lang-part", "soft"],
  ["word-break", "soft"], ["glass", "soft"], ["label-gap", "soft"], ["primary-count", "soft"], ["consent-default", "soft"],
  ["stress", "soft"], ["contrast-px", "soft"], ["keyboard", "soft"], ["tab-trap", "soft"], ["skip-link", "soft"], ["dialog-focus", "soft"], ["contrast-more", "soft"], ["forced-colors", "soft"], ["offline", "soft"], ["aria-state", "soft"], ["view-title", "soft"], ["css", "soft"],
] as const satisfies ReadonlyArray<readonly [string, Gate]>;
export type CheckId = (typeof CHECKS)[number][0];

/**
 * Phép đo không chạy ở mọi trang của lượt: chỉ ở trạng thái đầu, chỉ ở trạng thái sau thao tác. Số trang trong "not measured on 1 of 2 pages"
 * đếm theo đây: trang mà phép đo vốn không áp dụng thì không phải chỗ hổng.
 */
export const ONLY: Partial<Record<CheckId, "first" | "state">> = {
  viewport: "first", impeccable: "first", lcp: "first", cls: "first", standalone: "first", pause: "first", sticky: "first", autoplay: "first", permission: "first",
  "text-zoom": "first", "text-scale": "first", "virtual-keyboard": "first", "text-spacing": "first", stress: "first", "tab-trap": "first", "skip-link": "first",
  "contrast-more": "first", offline: "first", "hover-only": "first", fold: "first", "tv-text": "first", "tv-safe": "first", "tv-nav": "first", "tv-engine": "first", "consent-default": "first",
  steps: "state", "dialog-focus": "state", "aria-state": "state", "view-title": "state",
};

/** Phép đo đã chạy mà không cho kết quả ở một lần vẽ (`render`, như cột `renders`; "sweep": cả lượt quét), hay ở cả trang (không có `render`). */
export interface Gap {
  check: string;
  render?: string;
  /** Chỉ một luật của phép đo hỏng (tên như cột `where`: luật axe tự ném lỗi), các luật khác vẫn cho kết quả. */
  where?: string;
}

/**
 * Gộp chỗ hổng của một trang: phép đo hỏng ở mọi lần nó chạy (không lần nào xong, cũng không có phát hiện nào) thì cả trang chưa được nó
 * đo; hỏng ở vài lần thì giữ từng lần.
 */
export function settleGaps(gaps: Gap[], done: ReadonlySet<string>): Gap[] {
  const rule = (g: Gap): boolean => g.where !== undefined;
  const whole = new Set(gaps.filter((g) => !rule(g) && (g.render === undefined || !done.has(g.check))).map((g) => g.check));
  const part = new Map(gaps.filter((g) => !whole.has(g.check)).map((g) => [`${g.check}|${g.render}|${g.where ?? ""}`, g]));
  return [...[...whole].map((check) => ({ check })), ...part.values()];
}

/** Chỗ hổng của một phép đo trên cả lượt: số trang nó phải đo, số trang chưa đo gì, số trang chỉ thiếu vài khổ. */
export interface GapCount {
  due: number;
  whole: number;
  part: number;
  /** Số trang có luật hỏng trong khi các luật khác vẫn đo được. */
  rules?: number;
  /** Mọi trang nó phải đo đều không có gì để đo (trắng, không mở được). */
  blank?: boolean;
}

/** Ô kết quả của một phép đo: số phát hiện kèm chỗ chưa đo, "not measured" khi không trang nào đo được, "ok" chỉ khi đã đo hết. */
export function resultCell(hard: number, soft: number, g: GapCount): string {
  const counts = [hard && `${hard} hard`, soft && `${soft} soft`].filter(Boolean).join(", ");
  if (g.blank || (g.whole > 0 && g.whole >= g.due)) return [counts, "not measured"].filter(Boolean).join(", ");
  const of = `of ${g.due} page${g.due > 1 ? "s" : ""}`;
  const gaps = [g.whole && `not measured on ${g.whole} ${of}`, g.part && `some sizes not measured on ${g.part} ${of}`, g.rules && `some rules not measured on ${g.rules} ${of}`].filter(Boolean).join(", ");
  if (!gaps) return counts || "ok";
  return counts ? `${counts}, ${gaps}` : `${gaps}, ok where measured`;
}

/**
 * Đuôi của dòng `status`: phép đo cứng chưa cho kết quả ở trang nào đó. Dòng đầu tiên là dòng duy nhất người vội đọc, nên "pass" không được
 * giấu phép đo chưa chạy. Rỗng khi mọi phép đo cứng đã đo mọi trang (thiếu vài khổ thì bảng nói).
 */
export function statusGaps(rows: Array<{ check: string; gate: Gate; gaps: GapCount }>): string {
  const list = rows.filter((x) => x.gate === "hard").flatMap(({ check, gaps: g }) => [
    ...(g.whole > 0 ? [g.whole >= g.due ? check : `${check} on ${g.whole}`] : []),
    ...(g.rules ? [`some ${check} rules on ${g.rules}`] : []),
  ]);
  return list.length ? ` (not measured: ${list.join(", ")})` : "";
}

/**
 * Ghi chú của nhiều trang: một dòng cho mỗi câu, kèm trang nào. Câu có ở mọi trang thì để trần. Trước 22/12/2026 chỉ ba loại ghi chú có tên
 * trang, các loại khác bị gộp mà không nói của trang nào.
 */
export function mergeNotes(pages: Array<{ page: string; notes: string[] }>): string[] {
  const by = new Map<string, string[]>();
  for (const { page, notes } of pages) for (const n of new Set(notes)) by.set(n, [...(by.get(n) ?? []), page]);
  return [...by].map(([n, on]) => {
    if (on.length === pages.length) return n;
    if (on.length === 1) return `${on[0]}: ${n}`;
    return `${n} [on ${on.length} pages: ${on.slice(0, 3).join(", ")}${on.length > 3 ? ", …" : ""}]`;
  });
}
