import type { Page } from "playwright-core";
import { type NetWatch, settleAfterChange, twoFrames } from "./settle.js";

/**
 * Phép đo `virtual-keyboard` (mềm, 13/12/2026): bàn phím ảo của điện thoại mở ra thì ô đang gõ còn thấy không.
 *
 * Bàn phím chiếm gần nửa dưới màn: iPhone 393×852 còn khoảng 424 px nhìn thấy. Trang chỉ được đo với khung đầy đủ nên không
 * lộ ra ô bị thanh dưới cố định che (thanh hành động, khung chat, banner cookie bị đẩy lên trên bàn phím), ô trong hộp cố định
 * cao hơn phần còn lại và không cuộn được (hộp thoại căn giữa màn), ô bị thanh đầu dính che sau khi trình duyệt cuộn tới.
 * Cách đo: ở khổ điện thoại, hạ chiều cao khung còn KB_VISIBLE (như Chrome Android `interactive-widget=resizes-content`), cuộn
 * về đầu, focus từng ô gõ chữ (trình duyệt tự cuộn tới ô như khi chạm), rồi hỏi điểm trên ô xem có phải chính ô không.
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
      let ok = false;
      for (let a: Element | null = el; a && !ok; a = up(a)) ok = a.hasAttribute("data-vkeyboard-ok");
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
  const root = el.getRootNode() as Document | ShadowRoot;
  const inside = (hit: Element | null): boolean => {
    for (let a: Element | null = hit; a; a = a.parentElement ?? ((a.getRootNode() as ShadowRoot).host || null)) {
      if (a === el) return true;
      if (a.tagName === "LABEL" && ((a as HTMLLabelElement).control === el)) return true;
    }
    return false;
  };
  const y = (r.top + bottom) / 2;
  for (const x of [r.left + 8, (r.left + r.right) / 2, r.right - 8]) {
    const hit = root.elementFromPoint(x, y);
    if (!hit || inside(hit)) continue;
    // Chỉ thanh fixed/sticky mới che ô khi khung thấp đi. Nút nằm trên ô (Hiện mật khẩu, biểu tượng xoá) là thiết kế; chồng
    // lấn khác đã có text-covered. Thanh chứa luôn cả ô (hộp thoại cố định) cũng không phải thứ che.
    let bar: Element | null = null;
    for (let a: Element | null = hit; a && !bar; a = a.parentElement) {
      const pos = getComputedStyle(a).position;
      if (pos === "fixed" || pos === "sticky") bar = a;
    }
    if (!bar || bar.contains(el)) continue;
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

/** Bàn phím mở ở khổ điện thoại hiện tại. Trang không có ô gõ chữ thì không đổi gì. */
export async function onscreenKeyboardPass(page: Page, net: NetWatch): Promise<OnscreenKeyboardFinding[]> {
  const size = page.viewportSize();
  if (!size) return [];
  const n = await page.evaluate(markTypingFields, MAX_FIELDS);
  if (!n) return [];
  const out: OnscreenKeyboardFinding[] = [];
  await page.setViewportSize({ width: size.width, height: KB_VISIBLE });
  try {
    await settleAfterChange(page, net);
    for (let i = 0; i < n; i++) {
      await page.evaluate(focusField, i);
      await page.waitForFunction(() => new Promise<boolean>((ok) => {
        const y = scrollY;
        requestAnimationFrame(() => requestAnimationFrame(() => ok(scrollY === y)));
      }), undefined, { timeout: 2_000 }).catch(() => undefined);
      await twoFrames(page);
      const f = await page.evaluate(probeField, i);
      if (f.problem) out.push({ check: "virtual-keyboard", where: f.where, detail: `with the on-screen keyboard open (${KB_VISIBLE}px left) the focused field is ${f.problem}` });
    }
  } finally {
    await page.evaluate(blurAll).catch(() => undefined);
    await page.setViewportSize(size);
    await settleAfterChange(page, net);
  }
  return out;
}
