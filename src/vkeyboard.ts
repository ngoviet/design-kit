import type { Page } from "playwright-core";
import { instantScroll } from "./scroll.js";
import { type NetWatch, settleAfterChange, twoFrames } from "./settle.js";

/**
 * Phép đo `virtual-keyboard` (mềm, 13/12/2026): bàn phím ảo của điện thoại mở ra thì ô đang gõ còn thấy không.
 *
 * Bàn phím chiếm gần nửa dưới màn: iPhone 393×852 còn khoảng 424 px nhìn thấy, cầm ngang còn khoảng 150 px.
 *
 * Chỉ trang xin `interactive-widget=resizes-content` mới bị thu khung (13/12/2026, sửa bản đầu đo mọi trang); Chrome Android từ 108, Firefox
 * Android từ 133 và Safari từ 27.3 (14/12/2026) nghe theo thẻ này, nên trên iPhone trang cũng bị thu. Mặc định cả ba chỉ thu phần nhìn thấy (`resizes-visual`), bàn phím phủ lên trang, thanh
 * dưới cố định nằm sau bàn phím chứ không đè lên ô, và phần nhìn thấy trượt được tới mọi ô. Trang mặc định thì không có gì để
 * đo; `overlays-content` để trang tự đặt chỗ (env(keyboard-inset-height)), cũng không đo.
 * Trang thu khung thì lộ ra ô bị thanh dưới cố định che (thanh hành động, khung chat bị đẩy lên trên bàn phím), ô trong hộp
 * cố định cao hơn phần còn lại và không cuộn được, ô bị thanh đầu dính che sau khi trình duyệt cuộn tới.
 * Cách đo: ở khổ điện thoại, hạ khung còn bề rộng × KB_VISIBLE, rồi cầm ngang (chiều cao cũ × KB_VISIBLE_SIDEWAYS); mỗi lần
 * cuộn về đầu, focus từng ô gõ chữ (trình duyệt tự cuộn tới ô như khi chạm), rồi hỏi điểm trên ô xem có phải chính ô không.
 * Trả khung, cuộn, focus về như cũ.
 *
 * `data-vkeyboard-ok="<lý do>"` trên ô hay tổ tiên: ô cố ý nằm sau lớp khác (ô tìm kiếm mở bằng nút).
 */
export interface OnscreenKeyboardFinding {
  check: "virtual-keyboard";
  where: string;
  detail: string;
}

/** Chiều cao còn nhìn thấy khi bàn phím mở trên điện thoại dọc (iPhone 393×852: khoảng 424 px). */
export const KB_VISIBLE = 420;

/** Chiều cao còn nhìn thấy khi bàn phím mở trên điện thoại cầm ngang (khoảng 150 px). */
export const KB_VISIBLE_SIDEWAYS = 150;

/** Giá trị `interactive-widget` trong thẻ meta viewport ("" khi không có). Chạy trong trang, hàm tự chứa. */
function readInteractiveWidget(): string {
  const metas = Array.from(document.querySelectorAll('meta[name="viewport" i]'));
  const content = metas.length ? (metas[metas.length - 1]!.getAttribute("content") ?? "") : "";
  const m = /(?:^|[,;\s])interactive-widget\s*=\s*([a-z-]+)/i.exec(content);
  return m ? m[1]!.toLowerCase() : "";
}

/** Số ô đo tối đa mỗi trang. */
const MAX_FIELDS = 12;

/** Đánh dấu các ô gõ chữ đang hiện; trả số ô. Chạy trong trang, hàm tự chứa. */
function markTypingFields(max: number): number {
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const typing = /^(|text|email|password|search|tel|url|number)$/;
  const list: Element[] = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (el.shadowRoot) walk(el.shadowRoot);
      const tag = el.tagName;
      const isField =
        (tag === "INPUT" && typing.test(((el as HTMLInputElement).getAttribute("type") ?? "").toLowerCase())) ||
        tag === "TEXTAREA" ||
        (el as HTMLElement).isContentEditable && !(el.parentElement as HTMLElement | null)?.isContentEditable;
      if (!isField) continue;
      const f = el as HTMLInputElement;
      if (f.disabled || f.readOnly || (el.getAttribute("inputmode") ?? "") === "none") continue;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      // Ô trong ngăn đang đóng (`inert`, hay cả lớp cố định trượt ra ngoài màn) chưa phải chỗ để gõ.
      let ok = false;
      for (let a: Element | null = el; a && !ok; a = up(a)) {
        ok = a.hasAttribute("data-vkeyboard-ok") || a.hasAttribute("inert");
        if (!ok && getComputedStyle(a).position === "fixed") {
          const q = a.getBoundingClientRect();
          ok = q.right <= 1 || q.bottom <= 1 || q.left >= innerWidth - 1 || q.top >= innerHeight - 1;
        }
      }
      if (!ok) list.push(el);
    }
  };
  walk(document);
  (window as unknown as { __dkFields: Element[] }).__dkFields = list.slice(0, max);
  return Math.min(list.length, max);
}

/** Focus ô thứ i như khi người dùng chạm vào. */
function focusField(i: number): void {
  window.scrollTo(0, 0);
  const el = (window as unknown as { __dkFields: HTMLElement[] }).__dkFields[i];
  el?.focus();
}

/** Ô thứ i còn thấy không, cái gì che. Chạy trong trang, hàm tự chứa. */
function probeField(i: number): { where: string; problem?: string } {
  const el = (window as unknown as { __dkFields: HTMLElement[] }).__dkFields[i]!;
  const label = (e: Element): string => {
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    const name = e.getAttribute("name");
    return `${e.tagName.toLowerCase()}${id || (name ? `[name=${name}]` : "")}`;
  };
  const where = label(el);
  const r = el.getBoundingClientRect();
  const vh = window.visualViewport?.height ?? innerHeight;
  // Ô nhiều dòng chỉ cần thấy phần đầu (nơi con trỏ đang ở).
  const bottom = Math.min(r.bottom, r.top + 48);
  if (r.top < -1 || bottom > vh + 1) {
    return { where, problem: `out of view (${Math.round(r.top)}–${Math.round(bottom)}px of ${Math.round(vh)}px) and the browser cannot scroll it into view` };
  }
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const inside = (hit: Element | null): boolean => {
    for (let a: Element | null = hit; a; a = up(a)) {
      if (a === el) return true;
      if (a.tagName === "LABEL" && ((a as HTMLLabelElement).control === el)) return true;
    }
    return false;
  };
  const y = (r.top + bottom) / 2;
  for (const x of [r.left + 8, (r.left + r.right) / 2, r.right - 8]) {
    // Thanh nằm trong web component: document chỉ trả vỏ của nó, đi tiếp xuống từng shadow root.
    let hit = document.elementFromPoint(x, y);
    for (let h = hit?.shadowRoot?.elementFromPoint(x, y); h && h !== hit; h = h.shadowRoot?.elementFromPoint(x, y)) hit = h;
    if (!hit || inside(hit)) continue;
    // Chỉ thanh fixed/sticky mới che ô khi khung thấp đi. Nút nằm trên ô (Hiện mật khẩu, biểu tượng xoá) là thiết kế; chồng
    // lấn khác đã có text-covered. Thanh chứa luôn cả ô (hộp thoại cố định) cũng không phải thứ che.
    let bar: Element | null = null;
    for (let a: Element | null = hit; a && !bar; a = up(a)) {
      const pos = getComputedStyle(a).position;
      if (pos === "fixed" || pos === "sticky") bar = a;
    }
    let holds = false;
    for (let a: Element | null = el; a && !holds; a = up(a)) holds = a === bar;
    if (!bar || holds) continue;
    const pos = getComputedStyle(bar).position;
    return {
      where,
      problem: `covered by ${label(bar)} (${pos}): give html scroll-padding (top or bottom) the bar's height, or let the bar scroll away on short screens (@media (max-height: 30rem))`,
    };
  }
  return { where };
}

function blurAll(): void {
  let a: Element | null = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  (a as HTMLElement | null)?.blur?.();
  window.scrollTo(0, 0);
}

/**
 * Bàn phím mở ở khổ điện thoại hiện tại, cầm dọc rồi cầm ngang. Trang không có ô gõ chữ, hay không xin thu khung, thì không
 * đổi gì; trang có ô mà không xin thu khung thì trả ghi chú.
 */
export async function onscreenKeyboardPass(page: Page, net: NetWatch): Promise<{ findings: OnscreenKeyboardFinding[]; note?: string }> {
  const size = page.viewportSize();
  if (!size) return { findings: [] };
  const n = await page.evaluate(markTypingFields, MAX_FIELDS);
  if (!n) return { findings: [] };
  const mode = await page.evaluate(readInteractiveWidget);
  if (mode === "overlays-content") {
    return { findings: [], note: "virtual-keyboard: interactive-widget=overlays-content leaves placing fields above the keyboard to the page (env(keyboard-inset-height)); not measured" };
  }
  if (mode !== "resizes-content") {
    return { findings: [], note: "virtual-keyboard: the on-screen keyboard covers this page without resizing it (resizes-visual, the default in Chrome, Firefox and Safari), so a bar fixed to the bottom hides behind it and every field can be scrolled to; only pages with interactive-widget=resizes-content are measured" };
  }
  const out: OnscreenKeyboardFinding[] = [];
  const held = [
    { width: size.width, height: KB_VISIBLE, how: `(${KB_VISIBLE}px left)` },
    { width: size.height, height: KB_VISIBLE_SIDEWAYS, how: `on a phone held sideways (${size.height}x${KB_VISIBLE_SIDEWAYS} left)` },
  ];
  try {
    // Trình duyệt cuộn tới ô khi focus: trang cuộn mượt thì hai khung hình sau ô còn đang trên đường (22/12/2026).
    await instantScroll(page);
    for (const h of held) {
      await page.setViewportSize({ width: h.width, height: h.height });
      await settleAfterChange(page, net);
      // Đổi bề rộng thì bố cục đổi: chọn lại ô (ô chỉ có ở khổ dọc thì thôi).
      const m = h.width === size.width ? n : await page.evaluate(markTypingFields, MAX_FIELDS);
      for (let i = 0; i < m; i++) {
        await page.evaluate(focusField, i);
        await twoFrames(page);
        const f = await page.evaluate(probeField, i);
        if (f.problem) out.push({ check: "virtual-keyboard", where: f.where, detail: `with the on-screen keyboard open ${h.how} the focused field is ${f.problem}` });
      }
      await page.evaluate(blurAll).catch(() => undefined);
    }
  } finally {
    await page.evaluate(blurAll).catch(() => undefined);
    await instantScroll(page, false).catch(() => undefined);
    await page.setViewportSize(size);
    await settleAfterChange(page, net);
  }
  return { findings: out };
}
