import type { Browser, Page } from "playwright-core";
import { type DepBook, withPage } from "./load.js";
import { instantScroll, scrollScreens } from "./scroll.js";
import { settleAfterChange, twoFrames } from "./settle.js";

/**
 * Hồ sơ TV (`--profile tv`, 13/12/2026): ba phép đo mềm cho trang mở trên trình duyệt của TV.
 *
 * - `tv-text`: TV nhìn từ khoảng 3 m. LG webOS đòi chữ từ 20 px ở 1920×1080 (tvOS 29 pt, Xbox 22,5 px), tức 1,04vw: ở
 *   1280×720 là 13,3 px, ở 960×540 là 10 px. Báo khi hơn 10% số ký tự nhỏ hơn mức đó.
 * - `tv-safe`: TV có thể cắt tới 5% mỗi mép (overscan); chữ và điều khiển phải nằm trong 90% giữa màn. Mép trái, phải xét mọi
 *   thứ; mép trên, dưới xét thanh cố định/dính, và mép trên của màn đầu.
 * - `tv-nav`: remote chỉ có bốn phím mũi tên và OK. Trình duyệt mở với `--enable-spatial-navigation` (đi bằng phím mũi tên
 *   như TV) và không con trỏ, không hover (`--blink-settings`, vì `Emulation.setEmulatedMedia` nhận lệnh mà không đổi
 *   pointer/hover). Từ điều khiển đầu tiên, đi mọi hướng tới hết; điều khiển không tới được thì báo.
 *
 * `data-tv-ok="<lý do>"` trên phần tử hay tổ tiên: cố ý (chữ chú thích nhỏ, ảnh tràn mép có chữ trang trí).
 */
export interface TvFinding {
  check: "tv-text" | "tv-safe" | "tv-nav";
  where: string;
  detail: string;
}

/** Cờ mở trình duyệt TV: không con trỏ, không hover, đi bằng phím mũi tên. */
export const TV_ARGS = [
  "--blink-settings=primaryPointerType=1,availablePointerTypes=1,primaryHoverType=1,availableHoverTypes=1",
  "--enable-spatial-navigation",
];

/** Cỡ chữ tối thiểu ở 1920 px bề ngang (LG webOS); khổ khác tính theo tỉ lệ bề ngang. */
export const TV_TEXT_AT_1920 = 20;

/** Phần mỗi mép TV có thể cắt. */
export const TV_OVERSCAN = 0.05;

/** Số điều khiển tối đa khi dò phím mũi tên. */
const MAX_NAV = 60;

/** Chữ nhỏ hơn `min` px: tỉ lệ ký tự và vài phần tử nhỏ nhất. Chạy trong trang, hàm tự chứa. */
function probeTvText(min: number): { total: number; small: number; common: number; worst: Array<{ where: string; px: number }> } {
  const label = (e: Element): string => {
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    return `${e.tagName.toLowerCase()}${id}`;
  };
  const ok = (e: Element | null): boolean => {
    for (let a = e; a; a = a.parentElement ?? ((a.getRootNode() as ShadowRoot).host || null)) if (a.hasAttribute("data-tv-ok")) return true;
    return false;
  };
  // Sân khấu vẽ sẵn ở một cỡ rồi `transform: scale()` hay `zoom` cho vừa màn: cỡ chữ người xem thấy là cỡ đã phóng.
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const drawn = (e: Element): number => {
    let k = (e as Element & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
    for (let a: Element | null = e; a; a = up(a)) {
      const cs = getComputedStyle(a);
      if (cs.display === "inline") continue;
      if (cs.transform !== "none") {
        const m = new DOMMatrixReadOnly(cs.transform);
        k *= Math.hypot(m.c, m.d);
      }
      if (cs.scale && cs.scale !== "none") {
        const [x, y] = cs.scale.split(/\s+/).map(Number);
        k *= y ?? x ?? 1;
      }
    }
    return k;
  };
  let total = 0;
  let small = 0;
  const bySize = new Map<number, number>();
  const worst = new Map<Element, number>();
  const walk = (root: Document | ShadowRoot): void => {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (n.nodeType === 1) {
        const sr = (n as Element).shadowRoot;
        if (sr) walk(sr);
        continue;
      }
      const t = (n.textContent ?? "").replace(/\s+/g, "");
      const el = n.parentElement;
      if (!t.length || !el || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"].includes(el.tagName)) continue;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || ok(el)) continue;
      const px = Math.round(parseFloat(getComputedStyle(el).fontSize) * drawn(el) * 10) / 10;
      total += t.length;
      bySize.set(px, (bySize.get(px) ?? 0) + t.length);
      if (px < min - 0.05) {
        small += t.length;
        worst.set(el, px);
      }
    }
  };
  walk(document);
  const common = [...bySize.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const list = [...worst.entries()].sort((a, b) => a[1] - b[1]).slice(0, 4).map(([e, px]) => ({ where: label(e), px }));
  return { total, small, common, worst: list };
}

/** Khoảng chừa ở bốn mép: px, hay phần của khung khi `frac`. `ok`: thuộc tính đánh dấu cố ý. */
export interface Edges {
  top: number;
  right: number;
  bottom: number;
  left: number;
  frac: boolean;
  ok: string;
}

/**
 * Chữ và điều khiển chạm vào dải mép (TV cắt mép, tai thỏ và thanh home của điện thoại). Trái, phải: mọi thứ, trừ phần bị chính dải cuộn
 * ngang của nó cắt (phim kế ló ra ở mép); trên: thanh cố định/dính, và mọi thứ chưa cuộn đi; dưới: thanh cố định/dính, và thứ mà cả trang lẫn
 * hộp cuộn nào cũng không đưa đi chỗ khác được (vỏ ứng dụng cao 100dvh, 22/12/2026). Mép có khoảng chừa 0 thì không có gì che: bỏ qua. Chạy
 * trong trang, hàm tự chứa.
 */
export function probeEdges(e: Edges): Array<{ where: string; side: string; px: number }> {
  const W = document.documentElement.clientWidth;
  const H = innerHeight;
  const L = e.frac ? W * e.left : e.left;
  const R = W - (e.frac ? W * e.right : e.right);
  const T = e.frac ? H * e.top : e.top;
  const B = H - (e.frac ? H * e.bottom : e.bottom);
  const label = (e: Element): string => {
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    const text = (e.getAttribute("aria-label") || (e as HTMLInputElement).labels?.[0]?.textContent || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
    return `${e.tagName.toLowerCase()}${id}${!e.id && text ? ` "${text}"` : ""}`;
  };
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const ok = (el: Element | null): boolean => {
    for (let a = el; a; a = up(a)) if (a.hasAttribute(e.ok)) return true;
    return false;
  };
  const pinned = (e: Element): boolean => {
    for (let a: Element | null = e; a; a = up(a)) {
      const p = getComputedStyle(a).position;
      if (p === "fixed" || p === "sticky") return true;
    }
    return false;
  };
  // Cuộn dọc đưa nó đi chỗ khác được không (trang, hay hộp cuộn chứa nó), và đã cuộn chưa.
  const page = document.scrollingElement ?? document.documentElement;
  const locked = [document.documentElement, document.body].some((x) => /hidden|clip/.test(getComputedStyle(x).overflowY));
  const scrolls = (e: Element): { can: boolean; moved: boolean } => {
    let can = !locked && page.scrollHeight > H + 1;
    let moved = scrollY > 0;
    for (let a = up(e); a; a = up(a)) {
      if (a === document.body || a === document.documentElement || a.scrollHeight <= a.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(a).overflowY)) continue;
      can = true;
      if (a.scrollTop > 0) moved = true;
    }
    return { can, moved };
  };
  // Khối gần nhất làm tên: dòng chữ thuộc về đoạn hay nút chứa nó.
  const owner = (e: Element): Element => {
    for (let a: Element | null = e; a; a = up(a)) {
      const d = getComputedStyle(a).display;
      if (!d.startsWith("inline") || /^(A|BUTTON|LABEL)$/.test(a.tagName)) return a;
    }
    return e;
  };
  // Khối chứa: absolute bỏ qua tổ tiên static, fixed thoát hết. Chỉ hộp cắt trên chuỗi này mới cắt được phần tử.
  const cb = (e: Element): Element | null => {
    const p = getComputedStyle(e).position;
    if (p === "fixed") return null;
    let a = up(e);
    if (p === "absolute") while (a && a !== document.documentElement && getComputedStyle(a).position === "static") a = up(a);
    return a;
  };
  // Phần còn thấy sau các hộp cắt (dải cuộn ngang, overflow: hidden): phim ngoài phần đang thấy của dải không sát mép màn.
  // `railL`, `railR`: nằm trong dải cuộn ngang còn kéo được, nên kéo dải là nó rời mép đó (phim kế ló ra ở mép phải là có ý).
  // `text`: dòng chữ còn bị chính hộp chứa nó cắt (chữ sr-only trong hộp 1 px); hộp inline thì overflow không có tác dụng.
  const visible = (e: Element, r: DOMRect, text: boolean): { left: number; right: number; top: number; bottom: number; railL: boolean; railR: boolean } | null => {
    let { left, right, top, bottom } = r;
    let [railL, railR] = [false, false];
    for (let a = text ? e : cb(e); a && a !== document.documentElement && a !== document.body; a = cb(a)) {
      const cs = getComputedStyle(a);
      if (cs.display === "inline" || (cs.overflowX === "visible" && cs.overflowY === "visible")) continue;
      const c = a.getBoundingClientRect();
      if (cs.overflowX !== "visible") {
        const max = /auto|scroll/.test(cs.overflowX) ? a.scrollWidth - a.clientWidth : 0;
        const at = cs.direction === "rtl" ? a.scrollLeft + max : a.scrollLeft;
        if (max > 1) [railL, railR] = [railL || at > 1, railR || at < max - 1];
        [left, right] = [Math.max(left, c.left), Math.min(right, c.right)];
      }
      if (cs.overflowY !== "visible") [top, bottom] = [Math.max(top, c.top), Math.min(bottom, c.bottom)];
      if (right - left <= 1 || bottom - top <= 1) return null;
    }
    return { left, right, top, bottom, railL, railR };
  };
  const out = new Map<Element, { side: string; px: number }>();
  const note = (e: Element, rects: DOMRect[], text = false): void => {
    const o = owner(e);
    if (out.has(o) || ok(o)) return;
    const fixed = pinned(o);
    for (const box of rects) {
      if (box.width <= 1 || box.height <= 1) continue;
      const r = visible(e, box, text);
      if (!r) continue;
      // Hẳn ngoài trang (ngăn kéo đóng, link "bỏ qua" chờ focus ở trên mép): giấu có chủ ý.
      if (r.right <= 0 || r.left >= W || r.bottom + scrollY <= 0) continue;
      let side = "";
      let px = 0;
      if (L > 0 && !r.railL && r.left < L - 0.5) [side, px] = ["left", r.left];
      else if (R < W && !r.railR && r.right > R + 0.5) [side, px] = ["right", W - r.right];
      else if (r.top < T - 0.5 && r.bottom > 0 && (fixed || !scrolls(o).moved)) [side, px] = ["top", r.top];
      else if (r.bottom > B + 0.5 && r.top < H && (fixed || !scrolls(o).can)) [side, px] = ["bottom", H - r.bottom];
      if (side) {
        out.set(o, { side, px: Math.max(0, Math.round(px)) });
        return;
      }
    }
  };
  const control = /^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/;
  const walk = (root: Document | ShadowRoot): void => {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (n.nodeType === 1) {
        const el = n as Element;
        if (el.shadowRoot) walk(el.shadowRoot);
        if ((control.test(el.tagName) || el.getAttribute("role") === "button") && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
          note(el, [el.getBoundingClientRect()]);
        }
        continue;
      }
      const el = n.parentElement;
      if (!el || !(n.textContent ?? "").trim() || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"].includes(el.tagName)) continue;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      // Chữ trang trí hay chữ lặp (dòng chữ chạy tràn mép) mà tác giả đã giấu khỏi trình đọc màn hình.
      if (el.closest('[aria-hidden="true"]')) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      note(el, Array.from(range.getClientRects()), true);
    }
  };
  walk(document);
  return [...out.entries()].slice(0, 8).map(([e, v]) => ({ where: label(e), ...v }));
}

/** Điều khiển đi tới được bằng phím: đánh dấu, trả tên và loại. Chạy trong trang, hàm tự chứa. */
function markNav(max: number): { items: Array<{ where: string; kind: "text" | "number" | "list" | "range" | "other" }>; total: number } {
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const label = (e: Element): string => {
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    const text = (e.getAttribute("aria-label") || (e as HTMLInputElement).labels?.[0]?.textContent || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
    return `${e.tagName.toLowerCase()}${id}${!e.id && text ? ` "${text}"` : ""}`;
  };
  const W = document.documentElement.scrollWidth;
  const list: Element[] = [];
  const sel = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable=""], [contenteditable="true"]';
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (el.shadowRoot) walk(el.shadowRoot);
      if (!el.matches(sel)) continue;
      const h = el as HTMLElement;
      if ((h as HTMLButtonElement).disabled || h.tabIndex < 0 || (el.tagName === "INPUT" && (el as HTMLInputElement).type === "hidden")) continue;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.right + scrollX <= 0 || r.left + scrollX >= W || r.bottom + scrollY <= 0) continue;
      let skip = false;
      for (let a: Element | null = el; a && !skip; a = up(a)) skip = a.hasAttribute("inert") || a.getAttribute("aria-hidden") === "true" || a.hasAttribute("data-tv-ok");
      // Điều khiển khoá (bước chưa tới của trinh-tu): không cần tới.
      if (el.getAttribute("aria-disabled") === "true") skip = true;
      if (!skip) list.push(el);
    }
  };
  walk(document);
  const kept = list.slice(0, max);
  (window as unknown as { __dkNav: Element[] }).__dkNav = kept;
  const items = kept.map((e) => {
    const t = e.tagName === "INPUT" ? ((e as HTMLInputElement).type || "text").toLowerCase() : "";
    const kind = t === "range" ? "range" : /^(number|date|time|month|week|datetime-local)$/.test(t) ? "number"
      : e.tagName === "SELECT" && ((e as HTMLSelectElement).multiple || (e as HTMLSelectElement).size > 1) ? "list"
      : e.tagName === "TEXTAREA" || (e as HTMLElement).isContentEditable || /^(|text|email|password|search|tel|url)$/.test(t) && e.tagName === "INPUT" ? "text" : "other";
    return { where: label(e), kind } as const;
  });
  return { items, total: list.length };
}

/**
 * Đặt focus như người dùng vừa tới đó: focus() lên phần tử đang có focus thì trình duyệt không cuộn lại tới nó (sau khi
 * phím Xuống đã cuộn trang đi, phím Phải sẽ xuất phát từ ngoài màn), nên bỏ focus trước rồi kéo vào màn.
 */
function focusNav(i: number): void {
  const e = (window as unknown as { __dkNav: HTMLElement[] }).__dkNav[i];
  if (!e) return;
  (document.activeElement as HTMLElement | null)?.blur();
  e.focus();
  e.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
}

/** Vị trí cuộn của trang và mọi hộp cuộn chứa phần tử đang focus: đổi tức là phím vừa bấm đã cuộn. */
function scrollMark(): string {
  let a: Element | null = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  const r = a?.getBoundingClientRect();
  const out = [scrollX, scrollY, r?.left ?? 0, r?.top ?? 0];
  for (let e = a; e; e = e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null)) out.push(e.scrollLeft, e.scrollTop);
  return `${a?.tagName ?? ""}:${out.map(Math.round).join(",")}`;
}

function activeNav(): number {
  let a: Element | null = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a ? (window as unknown as { __dkNav: Element[] }).__dkNav.indexOf(a) : -1;
}

/**
 * Phím mũi tên đưa focus rời được từng loại điều khiển, đo trong trình duyệt `TV_ARGS` (22/12/2026): danh sách chọn đang đóng đi được cả bốn hướng
 * (không đổi lựa chọn); ô chữ cũng vậy, sau khi con trỏ chữ tới mép; hộp danh sách mở sẵn thì sau dòng đầu hay cuối; ô số, ngày, giờ chỉ rời bằng
 * trái/phải (lên/xuống đổi giá trị mãi); thanh trượt không rời được bằng phím nào.
 */
const ALL = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"];
const KEYS: Record<string, string[]> = { text: ALL, number: ["ArrowRight", "ArrowLeft"], list: ALL, range: [], other: ALL };
const BACK: Record<string, string> = { ArrowDown: "ArrowUp", ArrowUp: "ArrowDown", ArrowLeft: "ArrowRight", ArrowRight: "ArrowLeft" };

/** Con trỏ chữ (hay dòng đang chọn) tới mép theo hướng phím, như người giữ phím: lần bấm kế mới đưa focus đi. Chạy trong trang. */
function caretToEdge(key: string): void {
  let a: Element | null = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  const end = /Down|Right/.test(key);
  if (a instanceof HTMLSelectElement) a.selectedIndex = end ? a.options.length - 1 : 0;
  else getSelection()?.modify("move", end ? "forward" : "backward", "documentboundary");
}

async function navPass(page: Page, note: (text: string) => void): Promise<TvFinding[]> {
  const { items, total } = await page.evaluate(markNav, MAX_NAV);
  if (items.length < 2) return [];
  if (total > items.length) note(`tv-nav: the first ${items.length} of ${total} controls were tried with the arrow keys`);
  const seen = new Set([0]);
  const queue = [0];
  // Tới được mọi điều khiển rồi thì các phím còn lại không đổi được kết quả.
  while (queue.length && seen.size < items.length) {
    const i = queue.shift()!;
    for (const key of KEYS[items[i]!.kind]!) {
      await page.evaluate(focusNav, i);
      const kind = items[i]!.kind;
      if (kind === "text" || kind === "list") await page.evaluate(caretToEdge, key);
      // Không có ứng viên trong phần đang thấy thì phím chỉ cuộn trang (hay hộp cuộn); bấm tiếp như người dùng.
      // Phím chỉ cuộn (không có ứng viên trong phần đang thấy), hay focus dừng ở phần tử ngoài danh sách (thẻ label có hành
      // vi bấm, hộp cuộn): bấm tiếp như người dùng, tới khi gặp điều khiển khác hay không còn gì đổi.
      let j = i;
      let still = 0;
      let away = 0;
      for (let n = 0; n < 25; n++) {
        const before = await page.evaluate(scrollMark);
        await page.keyboard.press(key);
        j = await page.evaluate(activeNav);
        // Đi qua phần tử ngoài danh sách rồi về chỗ cũ: bộ thẻ quay vòng, hết một vòng là trang lại như lúc đầu.
        if (j >= 0 && (j !== i || away)) break;
        if (j < 0) away++;
        // Ô nhập: phím có thể chỉ di con trỏ chữ (textarea) hay sang phần kế (ngày, giờ), dấu vị trí không đổi.
        if ((await page.evaluate(scrollMark)) !== before) still = 0;
        else if (++still > (kind === "other" ? 0 : 3)) break;
      }
      // Dừng ở phần tử ngoài danh sách: phím đã đổi thẻ (khung nội dung cũ bị giấu) hay mở menu. Trả trang về như cũ, không thì các bước sau đo
      // một trang khác: đi ngược lại, còn kẹt (menu giữ mũi tên) thì Esc, như người xem bấm Back.
      let home = j >= 0;
      for (let n = 0; !home && n < away; n++) {
        await page.keyboard.press(BACK[key]!);
        home = (await page.evaluate(activeNav)) === i;
      }
      if (!home) await page.keyboard.press("Escape");
      if (j >= 0 && !seen.has(j)) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  const missed = items.map((x, i) => ({ ...x, i })).filter((x) => !seen.has(x.i));
  return missed.slice(0, 8).map((x) => ({
    check: "tv-nav",
    where: x.where,
    detail: `cannot be reached with the arrow keys from ${items[0]!.where} (${seen.size} of ${items.length} controls can): a TV remote has only arrows and OK; check that nothing covers it and that it lines up with its neighbours`,
  }));
}

/** Một khổ TV: nạp trang trong trình duyệt TV, đo ba phép. `note`: chỗ chưa đo hết. */
export function tvPass(browser: Browser, url: string, size: { w: number; h: number }, deps: DepBook, note: (text: string) => void): Promise<TvFinding[]> {
  return withPage(browser, url, { viewport: { width: size.w, height: size.h }, colorScheme: "light", reducedMotion: "reduce" }, deps, async ({ page, net }) => {
    const out: TvFinding[] = [];
    await instantScroll(page);
    const min = Math.round((TV_TEXT_AT_1920 * size.w) / 1920 * 10) / 10;
    const t = await page.evaluate(probeTvText, min);
    if (t.total && t.small / t.total > 0.1) {
      out.push({
        check: "tv-text",
        where: "page",
        detail: `${Math.round((t.small / t.total) * 100)}% of the text is under ${min}px at ${size.w}x${size.h} (most is ${t.common}px; smallest ${t.worst.map((w) => `${w.where} ${w.px}px`).join(", ")}): a TV is read from about 3 m, LG webOS asks for 20px at 1920x1080 (1.04vw); put data-dk-xa on <html> (design-kit tokens) or raise the root font size for TV`,
      });
    }
    const edges: Edges = { top: TV_OVERSCAN, right: TV_OVERSCAN, bottom: TV_OVERSCAN, left: TV_OVERSCAN, frac: true, ok: "data-tv-ok" };
    const seen = new Set<string>();
    // Đầu trang, rồi cuộn một màn: thanh dính chỉ dính sau khi cuộn.
    for (const y of [0, size.h]) {
      await page.evaluate(scrollScreens, y);
      await twoFrames(page);
      for (const s of await page.evaluate(probeEdges, edges)) {
        if (seen.has(`${s.where}|${s.side}`)) continue;
        seen.add(`${s.where}|${s.side}`);
        out.push({
          check: "tv-safe",
          where: s.where,
          detail: `reaches into the ${s.side} ${TV_OVERSCAN * 100}% of the screen (${s.px}px from the edge at ${size.w}x${size.h}) that a TV may crop: keep text and controls in the middle 90% (padding: 5vh 5vw, or data-dk-xa)`,
        });
      }
    }
    await page.evaluate(scrollScreens, 0);
    out.push(...(await navPass(page, note)));
    await settleAfterChange(page, net).catch(() => undefined);
    return out;
  });
}
