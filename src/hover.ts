import type { Browser, Page } from "playwright-core";
import { settlePage, twoFrames, watchNetwork } from "./settle.js";

/**
 * `hover-only` (13/12/2026): điều khiển chỉ hiện khi con trỏ rê lên vùng chứa nó (nút Sửa/Xoá hiện khi rê lên thẻ, menu
 * con mở khi rê lên mục). Điện thoại, máy tính bảng, TV và kính (Vision Pro, Android XR không báo hover cho trang) không
 * bao giờ thấy nó.
 *
 * Trang nạp trong trình duyệt không con trỏ, không hover (`TV_ARGS`): `@media (hover: hover)` ở đó sai, nên trang chỉ giấu
 * điều khiển khi có hover thì đã hiện sẵn và không bị báo. Với mỗi điều khiển đang ẩn (opacity, visibility, display), rê
 * lên tổ tiên gần nhất đang hiện; điều khiển hiện ra thì báo. Bỏ qua: vùng có nút bật tắt (`aria-expanded`,
 * `aria-controls`: chạm vào nút đó cũng mở được), `data-hover-ok="<lý do>"`.
 */
export interface HoverFinding {
  where: string;
  detail: string;
}

const MAX_CANDIDATES = 30;

/** Điều khiển đang ẩn và tổ tiên gần nhất đang hiện của nó. Chạy trong trang, hàm tự chứa. */
function markHidden(max: number): Array<{ where: string; host: string; x: number; y: number }> {
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const label = (e: Element): string => {
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    const text = (e.textContent ?? e.getAttribute("aria-label") ?? "").trim().replace(/\s+/g, " ").slice(0, 24);
    return `${e.tagName.toLowerCase()}${id}${!id && text ? ` "${text}"` : ""}`;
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
  const out: Array<{ where: string; host: string; x: number; y: number }> = [];
  const hosts: Element[] = [];
  const found: Element[] = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (el.shadowRoot) walk(el.shadowRoot);
      if (out.length >= max || !el.matches(sel) || shown(el) >= 0.1) continue;
      // Ẩn kiểu chỉ cho trình đọc màn hình (1 px, clip): không phải ẩn chờ hover.
      const cs = getComputedStyle(el);
      if (cs.position === "absolute" && (cs.getPropertyValue("clip") !== "auto" || cs.clipPath !== "none") && el.checkVisibility()) continue;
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
      const toggle = Array.from(host.querySelectorAll("[aria-expanded], [aria-controls]")).some((t) => t !== el && shown(t) >= 0.5);
      if (toggle) continue;
      const r = host.getBoundingClientRect();
      found.push(el);
      hosts.push(host);
      out.push({ where: label(el), host: label(host), x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 20) });
    }
  };
  walk(document);
  (window as unknown as { __dkHover: Element[][] }).__dkHover = [found, hosts];
  return out;
}

/** Cuộn tổ tiên vào màn, trả toạ độ điểm rê (trong tổ tiên, không bị phần tử khác che). */
function hostPoint(i: number): { x: number; y: number } | null {
  const host = (window as unknown as { __dkHover: Element[][] }).__dkHover[1]![i]!;
  host.scrollIntoView({ block: "center", inline: "nearest" });
  const r = host.getBoundingClientRect();
  for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.5], [0.5, 0.1], [0.9, 0.5], [0.1, 0.1]] as const) {
    const x = r.left + r.width * fx;
    const y = r.top + r.height * fy;
    const hit = document.elementFromPoint(x, y);
    if (hit && (hit === host || host.contains(hit))) return { x, y };
  }
  return null;
}

/** Hiệu ứng chuyển tiếp chạy tới cuối, rồi đọc điều khiển i đã hiện chưa. */
function revealed(i: number): boolean {
  for (const a of document.getAnimations()) {
    try {
      a.finish();
    } catch {
      /* hiệu ứng vô hạn */
    }
  }
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const el = (window as unknown as { __dkHover: Element[][] }).__dkHover[0]![i]!;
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

export async function hoverOnlyPass(noHover: Browser, url: string): Promise<HoverFinding[]> {
  const ctx = await noHover.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "light", reducedMotion: "reduce" });
  try {
    const page = await ctx.newPage();
    const net = watchNetwork(page);
    await page.goto(url, { waitUntil: "load", timeout: 45_000 });
    await settlePage(page, net);
    const list = await page.evaluate(markHidden, MAX_CANDIDATES);
    const out: HoverFinding[] = [];
    const seenHosts = new Set<string>();
    for (let i = 0; i < list.length && out.length < 8; i++) {
      const c = list[i]!;
      await away(page);
      const pt = await page.evaluate(hostPoint, i);
      if (!pt) continue;
      await page.mouse.move(pt.x, pt.y);
      await twoFrames(page);
      if (!(await page.evaluate(revealed, i))) continue;
      await away(page);
      await page.evaluate(focusHidden, i);
      await twoFrames(page);
      const byFocus = await page.evaluate(revealed, i);
      // Một vùng chứa nhiều nút cùng ẩn (Sửa, Xoá): báo một lần cho vùng.
      if (seenHosts.has(c.host)) continue;
      seenHosts.add(c.host);
      out.push({
        where: c.where,
        detail: `appears only while the pointer is over ${c.host}${byFocus ? " (focus shows it too, so keyboards are fine)" : ""}: phones, tablets, TVs and headsets (Vision Pro, Android XR) have no hover and never see it; show it always, or hide it only inside @media (hover: hover)`,
      });
    }
    return out;
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
