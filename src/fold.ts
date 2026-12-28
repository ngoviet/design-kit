import type { Browser } from "playwright-core";
import { type DepBook, withPage } from "./load.js";
import { instantScroll, scrollScreens } from "./scroll.js";
import { settleAfterChange, twoFrames } from "./settle.js";

/**
 * `fold` (13/12/2026, chạy cùng `--profile devices`): máy gập mở nửa chừng. Galaxy Z Fold7 màn trong 2184×1968 ở mật độ
 * 2,625 là 750×832 điểm CSS; cầm như sách thì nếp gập dọc ở giữa, xoay ngang đặt lên bàn thì nếp gập ngang. Nút hay ô nằm
 * vắt qua nếp khó chạm và bị gãy đôi: báo. Điều khiển rộng từ nửa màn trở lên (ô tìm kiếm, nút trải ngang) chạm được ở cả
 * hai nửa nên không tính. Chữ vắt qua nếp chỉ đếm vào ghi chú: cột chữ một cột trên máy gập mở phẳng vẫn đọc được.
 *
 * Giả lập: CDP `Emulation.setDeviceMetricsOverride` kèm `displayFeature` và `devicePosture` (đã ghi lỗi thời nhưng còn
 * chạy). `setDevicePostureOverride` mất sau khi tải lại, `setDisplayFeaturesOverride` không ăn khi Playwright đã đặt khung
 * nhìn (thử 13/12/2026; thử lại 22/12/2026 với Playwright 1.65.1, Edge 159: `setDisplayFeaturesOverride` chỉ ăn trên ngữ cảnh `viewport: null` và
 * mất khi tải lại). Trang đọc được `@media (horizontal-viewport-segments: 2)`, `env(viewport-segment-*)` và
 * `@media (device-posture: folded)`. `data-fold-ok="<lý do>"`: cố ý.
 */
export interface FoldSize {
  w: number;
  h: number;
  orientation: "vertical" | "horizontal";
  at: number;
  how: string;
}

export const FOLD_SIZES: FoldSize[] = [
  { w: 750, h: 832, orientation: "vertical", at: 375, how: "open like a book" },
  { w: 832, h: 750, orientation: "horizontal", at: 375, how: "half folded on a table" },
  // Máy gập bề ngang (26/12/2026): màn trong iPhone Duo cầm ngang, Galaxy Z Fold8 cùng dáng. Safari 27.1 chưa cho trang biết nếp (cờ thử
  // nghiệm), Chrome thì có; nút nằm trên nếp khó chạm ở cả hai.
  { w: 951, h: 585, orientation: "vertical", at: 475, how: "wider than tall, open like a book" },
];
/** Lần vẽ của một khổ gập, như cột `renders`. */
export const foldAt = (f: FoldSize): string => `fold/${f.w}x${f.h}`;

export interface FoldResult {
  findings: Array<{ where: string; detail: string; at: string }>;
  lines: number;
  adapts: boolean;
  emulated: boolean;
}

/** Điều khiển và dòng chữ vắt qua nếp. Chạy trong trang, hàm tự chứa. */
function probeFold(f: { orientation: "vertical" | "horizontal"; at: number }): { controls: Array<{ where: string; a: number; b: number }>; lines: number; adapts: boolean } {
  const W = document.documentElement.clientWidth;
  const H = innerHeight;
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const label = (e: Element): string => {
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    const text = (e.getAttribute("aria-label") || (e as HTMLInputElement).labels?.[0]?.textContent || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
    return `${e.tagName.toLowerCase()}${id}${!e.id && text ? ` "${text}"` : ""}`;
  };
  const ok = (e: Element | null): boolean => {
    for (let a = e; a; a = up(a)) if (a.hasAttribute("data-fold-ok")) return true;
    return false;
  };
  const pinned = (e: Element): boolean => {
    for (let a: Element | null = e; a; a = up(a)) {
      const p = getComputedStyle(a).position;
      if (p === "fixed" || p === "sticky") return true;
    }
    return false;
  };
  // Dải cuộn ngang chứa nó: kéo sang bên là nó rời nếp dọc.
  const slides = (e: Element): boolean => {
    for (let a = up(e); a && a !== document.body; a = up(a)) if (a.scrollWidth > a.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(a).overflowX)) return true;
    return false;
  };
  const vertical = f.orientation === "vertical";
  // Chỉ thứ nằm trên nếp mãi mới tính. Nếp ngang: trang cuộn nên chỉ thanh cố định, dính; nếp dọc: mọi thứ trừ thứ nằm trong dải cuộn ngang.
  const stays = (e: Element): boolean => (vertical ? !slides(e) : pinned(e));
  const crosses = (r: DOMRect, fixed: boolean): [number, number] | null => {
    if (!fixed) return null;
    if (vertical) return r.left < f.at - 1 && r.right > f.at + 1 ? [f.at - r.left, r.right - f.at] : null;
    return r.top < f.at - 1 && r.bottom > f.at + 1 ? [f.at - r.top, r.bottom - f.at] : null;
  };
  // Chữ của chính điều khiển bị nếp cắt đôi.
  const labelBroken = (el: Element, fixed: boolean): boolean => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return Array.from(range.getClientRects()).some((r) => r.width > 1 && crosses(r, fixed) !== null);
  };
  const controls: Array<{ where: string; a: number; b: number }> = [];
  let lines = 0;
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=menuitem]';
  const walk = (root: Document | ShadowRoot): void => {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (n.nodeType === 1) {
        const el = n as Element;
        if (el.shadowRoot) walk(el.shadowRoot);
        if (!el.matches(sel) || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || ok(el)) continue;
        const r = el.getBoundingClientRect();
        // Rộng từ nửa màn: chạm được ở cả hai nửa.
        if (r.width < 2 || r.height < 2 || (vertical ? r.width >= W / 2 : r.height >= H / 2)) continue;
        const fixed = stays(el);
        const c = crosses(r, fixed);
        // Báo khi nếp cắt đôi chữ của nó, hay không nửa nào đủ 44 px để chạm; ô rộng chia đều hai nửa thì chạm được.
        if (c && (labelBroken(el, fixed) || Math.max(c[0], c[1]) < 44)) controls.push({ where: label(el), a: Math.round(c[0]), b: Math.round(c[1]) });
        continue;
      }
      const el = n.parentElement;
      if (!el || !(n.textContent ?? "").trim() || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"].includes(el.tagName) || ok(el)) continue;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      // Chữ ẩn kiểu sr-only: hộp 1px cắt chữ, nhưng hộp dòng vẫn trải rộng như chưa cắt.
      const box = el.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const fixed = stays(el);
      for (const r of Array.from(range.getClientRects())) if (r.width > 1 && crosses(r, fixed)) lines++;
    }
  };
  walk(document);
  // Trang có tính tới nếp gập không: CSS hay script nhắc tới phân đoạn khung nhìn hay tư thế máy.
  let css = "";
  for (const s of Array.from(document.styleSheets)) {
    try {
      css += Array.from(s.cssRules).map((x) => x.cssText).join("");
    } catch {
      /* stylesheet khác nguồn */
    }
  }
  const scripts = Array.from(document.scripts).map((s) => s.textContent ?? "").join("");
  const adapts = /viewport-segment|device-posture|viewportSegments|devicePosture/.test(css + scripts);
  return { controls, lines, adapts };
}

export async function foldPass(browser: Browser, url: string, deps: DepBook): Promise<FoldResult> {
  const out: FoldResult = { findings: [], lines: 0, adapts: false, emulated: true };
  for (const f of FOLD_SIZES) {
    await withPage(browser, url, { viewport: { width: f.w, height: f.h }, isMobile: true, hasTouch: true, colorScheme: "light", reducedMotion: "reduce" }, deps, async ({ ctx, page, net }) => {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: f.w,
        height: f.h,
        deviceScaleFactor: 0,
        mobile: true,
        displayFeature: { orientation: f.orientation, offset: f.at, maskLength: 0 },
        devicePosture: { type: "folded" },
      });
      await settleAfterChange(page, net);
      const q = f.orientation === "vertical" ? "(horizontal-viewport-segments: 2)" : "(vertical-viewport-segments: 2)";
      if (!(await page.evaluate((m) => matchMedia(m).matches, q))) {
        out.emulated = false;
        return;
      }
      // Nếp ngang: cuộn một màn trước, để thanh dính ở đúng chỗ nó dính; còn ở đầu trang thì thanh chưa dính, cuộn là nó đi.
      await instantScroll(page);
      await page.evaluate(scrollScreens, f.orientation === "horizontal" ? f.h : 0);
      await twoFrames(page);
      const p = await page.evaluate(probeFold, { orientation: f.orientation, at: f.at });
      out.lines += p.lines;
      out.adapts ||= p.adapts;
      for (const c of p.controls.slice(0, 5)) {
        out.findings.push({
          where: c.where,
          detail: `sits across the fold of a ${f.w}x${f.h} foldable ${f.how} (${c.a}px on one side, ${c.b}px on the other): a tap on the crease is unreliable and the label breaks in two; keep it on one side, or lay out two panes with @media (${f.orientation === "vertical" ? "horizontal" : "vertical"}-viewport-segments: 2) and env(viewport-segment-${f.orientation === "vertical" ? "right" : "bottom"} 0 0)`,
          at: foldAt(f),
        });
      }
    });
  }
  return out;
}
