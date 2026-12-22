import type { Browser, Page } from "playwright-core";
import { type DepBook, withPage } from "./load.js";
import { instantScroll } from "./scroll.js";
import { settleAfterChange, twoFrames } from "./settle.js";

/**
 * `hover-only` (13/12/2026): điều khiển chỉ hiện khi con trỏ rê lên vùng chứa nó (nút Sửa/Xoá hiện khi rê lên thẻ, menu
 * con mở khi rê lên mục). Điện thoại, máy tính bảng, TV và kính (Vision Pro, Android XR không báo hover cho trang) không
 * bao giờ thấy nó.
 *
 * Trang nạp như trên máy chạm (`hasTouch`: hover none, pointer coarse) rồi mới lập danh sách điều khiển đang ẩn, sau đó đổi chính trang đó sang
 * chuột để thử rê. Tới 22/12/2026 cả hai bước chạy trong trình duyệt TV không con trỏ: luật `group-hover:` của Tailwind v4 nằm trong
 * `@media (hover: hover)` nên rê vào không có gì hiện ra (sót), còn trang luôn hiện nút ở `@media (pointer: coarse)` thì bị báo oan.
 * Với mỗi điều khiển ẩn (opacity, visibility, display), rê lên tổ tiên gần nhất đang hiện; điều khiển hiện ra thì báo. Bỏ qua: vùng có nút bật tắt
 * (`aria-expanded`, `aria-controls`: chạm vào nút đó cũng mở được), điều khiển có chuột là hiện sẵn, `data-hover-ok="<lý do>"`.
 */
export interface HoverFinding {
  where: string;
  detail: string;
}

const MAX_CANDIDATES = 30;

interface Hidden {
  where: string;
  host: string;
  /** Số thứ tự của vùng chứa: hai vùng cùng tên lớp vẫn là hai vùng. */
  region: number;
  /** Tên vùng không kèm chữ, để danh sách lặp cùng một thẻ chỉ ra một dòng. */
  kind: string;
}

/** Điều khiển đang ẩn và tổ tiên gần nhất đang hiện của nó. Chạy trong trang, hàm tự chứa. */
function markHidden(max: number): { list: Hidden[]; more: boolean } {
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const label = (e: Element): string => {
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    const text = (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
    return `${e.tagName.toLowerCase()}${id}${!e.id && text ? ` "${text}"` : ""}`;
  };
  const shown = (e: Element): number => {
    if (!e.checkVisibility({ checkVisibilityCSS: true })) return 0;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return 0;
    let o = 1;
    for (let a: Element | null = e; a; a = up(a)) o *= parseFloat(getComputedStyle(a).opacity);
    return o;
  };
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=menuitem], [tabindex]:not([tabindex="-1"])';
  const out: Hidden[] = [];
  let more = false;
  const hosts: Element[] = [];
  const found: Element[] = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (el.shadowRoot) walk(el.shadowRoot);
      if (more || !el.matches(sel) || shown(el) >= 0.1) continue;
      // Ẩn kiểu chỉ cho trình đọc màn hình (1 px, clip): không phải ẩn chờ hover.
      const cs = getComputedStyle(el);
      if (cs.position === "absolute" && (cs.getPropertyValue("clip") !== "auto" || cs.clipPath !== "none") && el.checkVisibility()) continue;
      // Ô tích, nút chọn, ô tệp tự vẽ: input trong suốt mà nhãn đang hiện thì bấm nhãn là bấm nó. Một bộ lọc dài từng dùng hết cả danh sách.
      if (/^(checkbox|radio|file)$/.test((el as HTMLInputElement).type ?? "") && Array.from((el as HTMLInputElement).labels ?? []).some((l) => shown(l) >= 0.5)) continue;
      let host: Element | null = null;
      let skip = false;
      for (let a = up(el); a && !host && !skip; a = up(a)) {
        if (a.hasAttribute("data-hover-ok") || a.hasAttribute("inert") || a.tagName === "DIALOG" || a.tagName === "TEMPLATE") skip = true;
        else if (a.tagName === "DETAILS" && !(a as HTMLDetailsElement).open) skip = true;
        else if (a.id && document.querySelector(`[aria-controls~="${CSS.escape(a.id)}"]`)) skip = true;
        else if (shown(a) >= 0.5) host = a;
      }
      if (skip || !host || el.hasAttribute("data-hover-ok") || host === document.body || host === document.documentElement) continue;
      // Vùng có nút bật tắt đang hiện: chạm nút đó cũng mở được.
      // Nút nói rõ nó mở chỗ khác (aria-controls trỏ tới khối không chứa điều khiển này) thì không tính.
      const elsewhere = (t: Element): boolean => {
        const ids = (t.getAttribute("aria-controls") ?? "").split(/\s+/).filter(Boolean);
        const at = ids.map((id) => (t.getRootNode() as Document | ShadowRoot).getElementById(id));
        return ids.length > 0 && at.every((x) => x !== null && !x.contains(el));
      };
      const toggle = Array.from(host.querySelectorAll("[aria-expanded], [aria-controls]")).some((t) => t !== el && shown(t) >= 0.5 && !elsewhere(t));
      if (toggle) continue;
      if (out.length >= max) {
        more = true;
        continue;
      }
      found.push(el);
      hosts.push(host);
      const name = label(host);
      out.push({ where: label(el), host: name, region: hosts.indexOf(host), kind: name.split(' "')[0]! });
    }
  };
  walk(document);
  (window as unknown as { __dkHover: Element[][] }).__dkHover = [found, hosts];
  return { list: out, more };
}

/** Cuộn tổ tiên vào màn, trả toạ độ điểm rê (trong tổ tiên, không bị phần tử khác che). */
function hostPoint(i: number): { x: number; y: number } | null {
  const host = (window as unknown as { __dkHover: Element[][] }).__dkHover[1]![i]!;
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  host.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  const r = host.getBoundingClientRect();
  for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.5], [0.5, 0.1], [0.9, 0.5], [0.1, 0.1]] as const) {
    const x = r.left + r.width * fx;
    const y = r.top + r.height * fy;
    // document chỉ trả phần tử ngoài cùng của web component: đi tiếp xuống từng shadow root, rồi hỏi ngược lên có gặp vùng không.
    let hit = document.elementFromPoint(x, y);
    for (let h = hit?.shadowRoot?.elementFromPoint(x, y); h && h !== hit; h = h.shadowRoot?.elementFromPoint(x, y)) hit = h;
    for (let a: Element | null = hit; a; a = up(a)) if (a === host) return { x, y };
  }
  return null;
}

/** Hiệu ứng chuyển tiếp chạy tới cuối, rồi đọc điều khiển i đã hiện chưa. */
function revealed(i: number): boolean {
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const el = (window as unknown as { __dkHover: Element[][] }).__dkHover[0]![i]!;
  // document.getAnimations() không trả hiệu ứng trong shadow root: hỏi thêm chính điều khiển và tổ tiên của nó.
  const live = new Set(document.getAnimations());
  for (let a: Element | null = el; a; a = up(a)) for (const x of a.getAnimations()) live.add(x);
  for (const a of live) {
    try {
      a.finish();
    } catch {
      /* hiệu ứng vô hạn */
    }
  }
  if (!el.checkVisibility({ checkVisibilityCSS: true })) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  let o = 1;
  for (let a: Element | null = el; a; a = up(a)) o *= parseFloat(getComputedStyle(a).opacity);
  return o >= 0.5;
}

function focusHidden(i: number): void {
  (document.activeElement as HTMLElement | null)?.blur();
  ((window as unknown as { __dkHover: HTMLElement[][] }).__dkHover[0]![i]!).focus();
}

async function away(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await twoFrames(page);
}

/** Cần trình duyệt thường của cổng, không phải trình duyệt TV: cờ của nó chặn cả lần đổi sang chuột. */
export function hoverOnlyPass(browser: Browser, url: string, deps: DepBook): Promise<{ findings: HoverFinding[]; note?: string }> {
  return withPage(browser, url, { viewport: { width: 1280, height: 800 }, hasTouch: true, colorScheme: "light", reducedMotion: "reduce" }, deps, async ({ ctx, page, net }) => {
    await instantScroll(page);
    const { list, more } = await page.evaluate(markHidden, MAX_CANDIDATES);
    const findings: HoverFinding[] = [];
    if (!list.length) return { findings };
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await settleAfterChange(page, net);
    if (!(await page.evaluate(() => matchMedia("(hover: hover)").matches))) throw new Error("this browser did not switch from touch to mouse");
    const regions = new Set<number>();
    const seen = new Set<string>();
    for (let i = 0; i < list.length && findings.length < 8; i++) {
      const c = list[i]!;
      // Một vùng chứa nhiều nút cùng ẩn (Sửa, Xoá): báo một lần cho vùng.
      if (regions.has(c.region)) continue;
      await away(page);
      // Có chuột là hiện sẵn, không cần rê (mũi tên của dải ảnh trong @media (pointer: fine)): không phải chờ hover.
      if (await page.evaluate(revealed, i)) continue;
      const pt = await page.evaluate(hostPoint, i);
      if (!pt) continue;
      await page.mouse.move(pt.x, pt.y);
      await twoFrames(page);
      if (!(await page.evaluate(revealed, i))) continue;
      regions.add(c.region);
      // Danh sách lặp cùng một thẻ (cùng loại vùng, cùng tên nút): một dòng cho cả danh sách.
      if (seen.has(`${c.kind}|${c.where}`)) continue;
      seen.add(`${c.kind}|${c.where}`);
      await away(page);
      await page.evaluate(focusHidden, i);
      await twoFrames(page);
      const byFocus = await page.evaluate(revealed, i);
      findings.push({
        where: c.where,
        detail: `appears only while the pointer is over ${c.host}${byFocus ? " (focus shows it too, so keyboards are fine)" : ""}: phones, tablets, TVs and headsets (Vision Pro, Android XR) have no hover and never see it; show it always, or hide it only inside @media (hover: hover); if a tap opens it too, put aria-expanded on the button that does`,
      });
    }
    return { findings, ...(more ? { note: `hover-only: only the first ${MAX_CANDIDATES} hidden controls were tried` } : {}) };
  });
}
