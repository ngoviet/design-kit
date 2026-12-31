/**
 * Hai dòng chữ in chồng lên nhau mà giữa chúng không có nền nào: không dòng nào đọc được. `probeCovered` (probe.ts) chỉ thấy vật che có nền, và bỏ qua
 * mọi thứ đặt tuyệt đối, nên bảng giá có số tiền in đè lên tên hàng vẫn "đạt" (31/12/2026).
 *
 * Hai bước. Hình học trước: hai dòng, của hai phần tử hay của cùng một đoạn văn, có vùng thân chữ giao nhau đủ cao và đủ rộng; phần lớn trang không có cặp nào và dừng ở
 * đây. Rồi cuộn tới từng cặp và hỏi trình duyệt tại chỗ giao: cả hai cùng nằm dưới điểm đó, và giữa chúng không có gì được sơn.
 *
 * Không tính: chữ có nền riêng nằm trên (nhãn, thẻ nổi, menu, chính là một lớp có chủ ý); cùng một câu in hai lần (bóng chữ, chữ gợi ý, hai lớp sao);
 * một trong hai mờ tới mức chữ kia vẫn đọc rõ (số lớn trang trí sau tiêu đề); chữ xoay; thanh dính so với nội dung cuộn dưới nó; chữ không
 * có chữ cái hay chữ số; `aria-hidden`; `data-overlap-ok="lý do"`. Không đo được: chữ
 * `pointer-events: none` (`elementsFromPoint` không trả nó về), và hai khối chữ dọc đứng cạnh nhau mà dính vào nhau (Chromium chỉ nhận điểm nằm trong bề rộng của
 * cột). Hai khối chữ dọc đè hẳn lên nhau, hay một đoạn chữ dọc tự đè lên nó, thì vẫn thấy.
 */
import type { Page } from "playwright-core";
import { installKeyLib, type KeyLib } from "./keyboard.js";
import type { ProbeHit } from "./probe.js";

/** Thử nhiều nhất chừng này cặp: bảng nghìn dòng mà dòng nào cũng đè thì vài chục cặp đầu đã nói đủ. */
const PAIRS = 200;

/**
 * Cần `installKeyLib`. Hàm tự chứa; trả chỗ cuộn về như cũ. Thử từ cặp thứ `from`; quá `ms` thì dừng và trả `next`, cặp phải thử tiếp: ở trang 144.000 phần
 * tử, cuộn rồi hỏi một điểm mất tới một giây. `full`: còn cặp chưa đếm tới.
 */
function probeClash({ max, from, ms }: { max: number; from: number; ms: number }): { list: ProbeHit[]; next?: number; full: boolean } {
  const began = performance.now();
  const K = (window as unknown as { __dkKeys: KeyLib }).__dkKeys;
  const de = document.documentElement;
  type Box = { top: number; bottom: number; left: number; right: number };
  type Line = Box & { el: Element; size: number; upright: boolean };
  const styles = new Map<Element, CSSStyleDeclaration>();
  const css = (e: Element): CSSStyleDeclaration => {
    let s = styles.get(e);
    if (!s) styles.set(e, (s = getComputedStyle(e)));
    return s;
  };
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  ctx.canvas.width = ctx.canvas.height = 1;
  const rgba = (c: string): [number, number, number, number] => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
  };
  const lum = (c: [number, number, number, number]): number => {
    const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const painted = (e: Element, pseudo: string | null): boolean => {
    const s = getComputedStyle(e, pseudo);
    return !(pseudo && (s.content === "none" || s.content === "normal")) && ((s.backgroundImage !== "none" && s.backgroundClip !== "text") || rgba(s.backgroundColor)[3] >= 0.5);
  };
  const paints = (e: Element): boolean => /^(IMG|VIDEO|CANVAS|SVG|IFRAME|INPUT|SELECT|TEXTAREA)$/i.test(e.tagName) || [null, "::before", "::after"].some((p) => painted(e, p));

  // Của cả nhánh: thứ gì ở tổ tiên làm chữ này đứng ngoài. `layer`: thanh dính, hộp cố định chứa nó; hai lớp khác nhau thì trượt qua nhau khi cuộn.
  const branch = new Map<Element, { out: boolean; layer: Element | null; opacity: number }>();
  const of = (e: Element): { out: boolean; layer: Element | null; opacity: number } => {
    let b = branch.get(e);
    if (b) return b;
    const p = K.up(e);
    const above = p && p !== de ? of(p) : { out: false, layer: null, opacity: 1 };
    const s = css(e);
    const turned = [s.rotate, s.transform].some((t) => {
      if (!t || t === "none") return false;
      if (!t.startsWith("matrix")) return true; // `rotate: 45deg`
      const m = t.slice(t.indexOf("(") + 1).split(",").map(parseFloat);
      const skew = t.startsWith("matrix3d") ? [m[1], m[2], m[4], m[6], m[8], m[9]] : [m[1], m[2]];
      return skew.some((v) => Math.abs(v ?? 0) > 0.02);
    });
    b = {
      out: above.out || turned || s.pointerEvents === "none" || e.getAttribute("aria-hidden") === "true" || e.hasAttribute("data-overlap-ok"),
      layer: s.position === "fixed" || s.position === "sticky" ? e : above.layer,
      opacity: above.opacity * (parseFloat(s.opacity) || 0),
    };
    branch.set(e, b);
    return b;
  };

  const range = document.createRange();
  const said = (e: Element): string => Array.from(e.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(" ").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
  // Vùng thân chữ: từ đỉnh chữ hoa tới chân chữ. Hộp của dòng cao cỡ 1,2 lần cỡ chữ, gồm cả chỗ cho dấu và chân chữ g; lấy cả hộp thì hai dòng sát nhau
  // của một tiêu đề cũng "chồng".
  const linesOf = (el: Element): Line[] => {
    const out: Line[] = [];
    const size = parseFloat(css(el).fontSize);
    const upright = css(el).writingMode !== "horizontal-tb";
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType !== 3 || !/[\p{L}\p{N}]/u.test(n.nodeValue ?? "")) continue;
      range.selectNodeContents(n);
      for (const q of Array.from(range.getClientRects())) {
        if (q.width < 6 || q.height < 6) continue;
        const b = { top: q.top + scrollY, bottom: q.bottom + scrollY, left: q.left + scrollX, right: q.right + scrollX };
        // Chữ dọc nằm nghiêng 90 độ: đỉnh chữ quay sang phải.
        out.push(upright ? { ...b, el, size, upright, left: b.left + q.width * 0.22, right: b.right - q.width * 0.2 } : { ...b, el, size, upright, top: b.top + q.height * 0.2, bottom: b.bottom - q.height * 0.22 });
      }
    }
    return out;
  };
  const cross = (a: Line, b: Line): Box | undefined => {
    const x = { top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom), left: Math.max(a.left, b.left), right: Math.min(a.right, b.right) };
    const [w, h] = [x.right - x.left, x.bottom - x.top];
    // Đủ sâu theo bề dày của dòng, đủ dài theo chiều đọc.
    const deep = (l: Line): boolean => (l.upright ? w >= 0.3 * (l.right - l.left) : h >= 0.3 * (l.bottom - l.top));
    const long = Math.max(6, 0.4 * Math.min(a.size, b.size));
    if (a.upright !== b.upright) return deep(a) && deep(b) ? x : undefined;
    return (deep(a) || deep(b)) && (a.upright ? h : w) >= long ? x : undefined;
  };

  // Màu chữ như người xem thấy; undefined: chữ không vẽ ra.
  const ink = (e: Element): [number, number, number, number] | "gradient" | undefined => {
    const s = css(e);
    const c = rgba(s.webkitTextFillColor || s.color);
    if (c[3] * of(e).opacity >= 0.35) return c;
    return s.backgroundClip === "text" && s.backgroundImage !== "none" ? "gradient" : undefined;
  };
  // Cùng đọc được trên một nền thì tỉ lệ tương phản giữa hai màu chữ không vượt nổi 21 / 4,5. Vượt là có một chữ rất mờ, hay nằm trên nền khác.
  const legible = (a: Element, b: Element): boolean => {
    const [p, q] = [ink(a), ink(b)];
    if (!p || !q) return true;
    if (p === "gradient" || q === "gradient") return false;
    const [hi, lo] = [lum(p), lum(q)].sort((u, v) => v - u) as [number, number];
    return (hi + 0.05) / (lo + 0.05) >= 4.5;
  };

  // 1. Hình học, và màu: cặp nào còn đọc được thì bỏ ngay.
  const lines: Line[] = [];
  for (const el of K.all()) {
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|TITLE)$/.test(el.tagName) || el.closest("svg")) continue;
    if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.nodeValue!.trim())) continue;
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || of(el).out) continue;
    lines.push(...linesOf(el));
  }
  lines.sort((a, b) => a.top - b.top);
  const met = new Map<Element, Set<Element>>();
  const pairs: Array<[Element, Element]> = [];
  for (let i = 0; i < lines.length && pairs.length < max; i++) {
    const a = lines[i]!;
    for (let j = i + 1; j < lines.length && lines[j]!.top < a.bottom && pairs.length < max; j++) {
      const b = lines[j]!;
      if (of(a.el).layer !== of(b.el).layer || met.get(a.el)?.has(b.el) || met.get(b.el)?.has(a.el) || !cross(a, b)) continue;
      // Cùng một phần tử: hai dòng của một đoạn văn có chiều cao dòng quá nhỏ.
      const [s, t] = [said(a.el), said(b.el)];
      if ((a.el !== b.el && (s.includes(t) || t.includes(s))) || legible(a.el, b.el)) continue;
      met.set(a.el, (met.get(a.el) ?? new Set()).add(b.el));
      pairs.push([a.el, b.el]);
    }
  }

  // 2. Hỏi trình duyệt. Mọi thứ dưới một điểm, trên cùng trước, đi vào từng shadow root mở.
  const under = (root: Document | ShadowRoot, x: number, y: number): Element[] =>
    root.elementsFromPoint(x, y).filter((e) => e.getRootNode() === root).flatMap((e) => (e.shadowRoot ? [...under(e.shadowRoot, x, y), e] : [e]));
  const [sx, sy] = [scrollX, scrollY];
  const found = new Map<string, { top: Element; low: Element; n: number }>();
  let next: number | undefined;
  for (let k = from; k < pairs.length; k++) {
    if (k > from && performance.now() - began > ms) {
      next = k;
      break;
    }
    const [a, b] = pairs[k]!;
    const spots = (): Box[] => linesOf(a).flatMap((p, i) => linesOf(b).flatMap((q, j) => (a === b && j <= i ? [] : (cross(p, q) ?? []))));
    const first = spots()[0];
    if (!first) continue;
    if (first.top < scrollY || first.bottom > scrollY + innerHeight) window.scrollTo({ top: Math.max(0, (first.top + first.bottom - innerHeight) / 2), left: sx, behavior: "instant" });
    // Cuộn xong bố cục có thể đã khác (ảnh tải muộn): tính lại.
    const hit = spots().slice(0, 4).flatMap((s) => [0.5, 0.2, 0.8].map((f): [number, number] => [s.left + (s.right - s.left) * f - scrollX, (s.top + s.bottom) / 2 - scrollY])).find(([x, y]) => {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
      const all = under(document, x, y);
      const [i, j] = [all.indexOf(a), all.indexOf(b)].sort((u, v) => u - v) as [number, number];
      return i >= 0 && !all.slice(i, j).some(paints);
    });
    if (!hit) continue;
    const all = under(document, ...hit);
    const [top, low] = all.indexOf(a) < all.indexOf(b) ? [a, b] : [b, a];
    const key = `${K.name(top)}|${K.name(low)}`;
    const same = found.get(key);
    if (same) same.n++;
    else found.set(key, { top, low, n: 1 });
  }
  window.scrollTo({ top: sy, left: sx, behavior: "instant" });
  const list = Array.from(found.values(), ({ top, low, n: k }) => ({
    where: K.label(top),
    value: top === low ? `has lines printed over each other${k > 1 ? ` (${k} like this)` : ""}, so none can be read: line-height is ${css(top).lineHeight} for ${css(top).fontSize} text, raise it, or data-overlap-ok="<why>" on a deliberate effect` : `is printed over the text of ${K.label(low)}${k > 1 ? ` (${k} pairs like this)` : ""} with nothing painted between them, so neither can be read: give each its own room (grid or flex with a gap, let it wrap), or data-overlap-ok="<why>" on a deliberate effect`,
  }));
  return { list, ...(next === undefined ? {} : { next }), full: pairs.length >= max };
}

/**
 * Chữ in chồng lên chữ ở bố cục hiện tại. Mỗi lệnh tới trang làm chừng `ms`; quãng nào thấy thì thôi. `unsure`: có quá nhiều cặp, và không cặp nào trong số đã thử
 * là chữ đè chữ, nên phần còn lại chưa ai biết.
 */
export async function clashHits(page: Page, unsure?: () => void, ms = 4_000, max = PAIRS): Promise<ProbeHit[]> {
  await page.evaluate(installKeyLib);
  for (let from = 0; ; ) {
    const { list, next, full } = await page.evaluate(probeClash, { max, from, ms });
    if (list.length) return list;
    if (next === undefined) {
      if (full) unsure?.();
      return [];
    }
    from = next;
  }
}
