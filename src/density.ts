import type { Browser } from "playwright-core";
import { type DepBook, withPage } from "./load.js";
import { scrollThrough } from "./scroll.js";
import { settleAfterChange } from "./settle.js";

/**
 * Lượt mật độ điểm (13/12/2026): trang được đo với 1 điểm ảnh trên 1 px CSS, nhưng 34% lượt xem có mật độ từ 2 trở lên
 * (iPhone 82% là 3) và 41% máy Windows đặt tỉ lệ từ 125% (StatCounter 11/2026). Hai lần nạp riêng, mỗi lần một ngữ cảnh có
 * `deviceScaleFactor` (trình duyệt chọn ảnh trong srcset theo mật độ thật):
 * - 390×844 mật độ 2: điện thoại.
 * - 1536×864 mật độ 1,25: máy xách tay Full HD đặt 125%, khổ phổ biến nhất của máy bàn.
 * Đo tràn ngang (cứng, như khổ quét) và `image-density` (mềm): ảnh mờ vì tệp nhỏ hơn chỗ vẽ.
 *
 * Công thức của Lighthouse `image-size-responsive`: mật độ làm tròn xuống 1, 1,5 hay 2; ảnh cần ít nhất
 * hệ số × mật độ điểm ảnh tệp trên mỗi px CSS đã vẽ, hệ số 0,75, ảnh vẽ không quá 64×64 thì 1. Kích thước tệp đọc bằng một
 * `Image` mới từ `currentSrc`, vì `naturalWidth` của ảnh có srcset đã chia cho mật độ khai báo (tệp 780 px "2x" báo 390).
 * Theo `object-fit` (cover, contain, none, scale-down). Bỏ SVG, `image-rendering: pixelated`/`crisp-edges`, ảnh chưa tải. Tính cả ảnh chờ của video.
 * Ảnh nền (của phần tử, `::before`, `::after`): chỉ lớp có `background-size` là `cover`, `contain` hay `100%`, khi cả nền có đúng một `url()`
 * (gradient phủ lên không tính; ảnh lặp và `image-set()` là ý của tác giả). Nền `fixed` vẽ theo khung nhìn, không theo phần tử.
 *
 * `data-density-ok="<lý do>"` trên ảnh hay tổ tiên: ảnh cố ý mờ (ảnh xem trước nhỏ, hiệu ứng).
 */
export interface DensitySize {
  w: number;
  h: number;
  dpr: number;
}

export const DENSITY_SIZES: DensitySize[] = [
  { w: 390, h: 844, dpr: 2 },
  { w: 1536, h: 864, dpr: 1.25 },
];

export interface DensityHits {
  hits: Array<{ where: string; detail: string }>;
  /** Chưa đo, không phải đạt: số tệp không trả lời trong ba giây, và số tệp đứng sau 80 tệp đầu. */
  late: number;
  left: number;
}
export interface DensityResult extends DensityHits {
  overflow?: string;
}

/**
 * Ảnh mờ ở mật độ hiện tại. Chạy trong trang, hàm tự chứa (bất đồng bộ: đọc kích thước tệp thật).
 *
 * `assume` (trạng thái sau thao tác, 13/12/2026): trang đang ở mật độ 1, không nạp lại; tính tệp trình duyệt sẽ chọn ở
 * mật độ `assume` theo `srcset` (của `<img>`, hay `<source>` đầu tiên khớp `media` trong `<picture>`): ứng viên nhỏ nhất
 * có mật độ ≥ `assume`, không có thì ứng viên lớn nhất. Mật độ của ứng viên `w` là `w / sizes`, và `sizes` đã tính đọc được
 * từ `naturalWidth` (độ rộng tự nhiên của ảnh chọn theo `w` chính là `sizes`). Kích thước tệp vẫn đọc từ tệp thật.
 */
export async function probeImageDensity(assume?: number | void): Promise<DensityHits> {
  const dpr = typeof assume === "number" ? assume : window.devicePixelRatio;
  const q = dpr >= 2 ? 2 : dpr >= 1.5 ? 1.5 : 1;
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const label = (e: Element): string => {
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    return `${e.tagName.toLowerCase()}${id}`;
  };
  const okd = (e: Element): boolean => {
    for (let a: Element | null = e; a; a = up(a)) if (a.hasAttribute("data-density-ok")) return true;
    return false;
  };
  let late = 0;
  const fileSize = (src: string): Promise<{ w: number; h: number } | null> => new Promise((done) => {
    const im = new Image();
    const t = setTimeout(() => { late++; done(null); }, 3000);
    im.onload = () => { clearTimeout(t); done({ w: im.naturalWidth, h: im.naturalHeight }); };
    im.onerror = () => { clearTimeout(t); done(null); };
    im.src = src;
  });
  const svg = (src: string): boolean => /^data:image\/svg/i.test(src) || /\.svgz?(?:[?#]|$)/i.test(src);
  // Tệp trình duyệt sẽ chọn ở mật độ `d`; không có srcset thì undefined (giữ tệp đang hiện).
  const pick = (img: HTMLImageElement, d: number): string | undefined => {
    let set = img.getAttribute("srcset");
    const pic = img.parentElement?.tagName === "PICTURE" ? img.parentElement : null;
    if (pic) {
      for (const s of Array.from(pic.querySelectorAll(":scope > source"))) {
        const m = s.getAttribute("media");
        if (m && !matchMedia(m).matches) continue;
        set = s.getAttribute("srcset");
        break;
      }
    }
    if (!set) return undefined;
    const list: Array<{ url: string; d: number }> = [];
    // Như trình duyệt: địa chỉ chạy tới khoảng trắng, dấu phẩy ở cuối mới là dấu ngăn (`anh,w_400.jpg 400w` là một địa chỉ).
    for (const c of set.matchAll(/[\s,]*(\S*[^\s,])(?:\s+(\d*\.?\d+)([wxh]))?[^,]*(?:,|$)/g)) {
      if (/^data:/i.test(c[1]!)) continue;
      const v = c[2] ? parseFloat(c[2]) : 1;
      list.push({ url: new URL(c[1]!, document.baseURI).href, d: c[3] === "w" ? v / (img.naturalWidth || v) : v });
    }
    if (!list.length) return undefined;
    list.sort((a, b) => a.d - b.d);
    return (list.find((c) => c.d + 1e-3 >= d) ?? list[list.length - 1]!).url;
  };
  // `sizes` mà trình duyệt đã tính (ứng viên theo `w`): độ rộng tự nhiên của ảnh chọn theo `w` chính là nó.
  const sizesOf = (img: HTMLImageElement): number | undefined => {
    const sets = [img.getAttribute("srcset") ?? "", ...Array.from(img.parentElement?.tagName === "PICTURE" ? img.parentElement.querySelectorAll(":scope > source") : []).map((s) => s.getAttribute("srcset") ?? "")];
    return sets.some((s) => /\d\s*w\s*(?:,|$)/.test(s)) && img.naturalWidth ? img.naturalWidth : undefined;
  };
  // Tách danh sách lớp nền theo dấu phẩy ngoài ngoặc và nháy: gradient và URL `data:` có dấu phẩy bên trong.
  const split = (s: string): string[] => {
    const out: string[] = [];
    let [depth, quote, cur] = [0, "", ""];
    for (const c of s) {
      if (quote) quote = c === quote ? "" : quote;
      else if (c === '"' || c === "'") quote = c;
      else if (c === "(") depth++;
      else if (c === ")") depth--;
      if (c === "," && !depth && !quote) {
        out.push(cur.trim());
        cur = "";
      } else cur += c;
    }
    return [...out, cur.trim()];
  };
  /** Lớp ảnh duy nhất của nền, khi nó phủ hay vừa khung. */
  const photo = (cs: CSSStyleDeclaration): { src: string; fit: string; fixed: boolean } | null => {
    if (cs.backgroundImage === "none") return null;
    const [sizes, hold] = [split(cs.backgroundSize), split(cs.backgroundAttachment)];
    const files = split(cs.backgroundImage).map((v, i) => ({ v, fit: sizes[i % sizes.length]!, fixed: hold[i % hold.length] === "fixed" })).filter((x) => x.v.startsWith("url("));
    const m = files.length === 1 && /^(?:cover|contain|100%(?: auto| 100%)?|auto 100%)$/.test(files[0]!.fit) ? /^url\("?(.+?)"?\)$/.exec(files[0]!.v) : null;
    return m ? { src: m[1]!, fit: files[0]!.fit, fixed: files[0]!.fixed } : null;
  };
  /** Bị xoay, tự nó hay theo tổ tiên: hộp bao khi đó không còn là cỡ của ảnh (xoay 90° thì hai cạnh đổi chỗ). */
  const turned = (e: Element): boolean => {
    for (let a: Element | null = e; a; a = up(a)) {
      const s = getComputedStyle(a);
      if (s.rotate !== "none" || /^matrix(?:3d)?\([^,]+, (?!0,)/.test(s.transform)) return true;
    }
    return false;
  };
  type Item = { el: Element; src: string; cw: number; ch: number; fit: string; bg: "" | "background" | "poster" | "::before" | "::after"; sizes?: number };
  const items: Item[] = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (el.shadowRoot) walk(el.shadowRoot);
      const cs = getComputedStyle(el);
      if (/pixelated|crisp-edges/.test(cs.imageRendering)) continue;
      if (el.tagName === "IMG") {
        const img = el as HTMLImageElement;
        const src = img.currentSrc || img.src;
        if (!src || svg(src) || !img.complete || !img.naturalWidth) continue;
        if (!img.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || okd(el)) continue;
        const r = turned(img) ? { width: img.offsetWidth, height: img.offsetHeight } : img.getBoundingClientRect();
        const px = (v: string): number => parseFloat(v) || 0;
        const cw = r.width - px(cs.paddingLeft) - px(cs.paddingRight) - px(cs.borderLeftWidth) - px(cs.borderRightWidth);
        const ch = r.height - px(cs.paddingTop) - px(cs.paddingBottom) - px(cs.borderTopWidth) - px(cs.borderBottomWidth);
        const sizes = sizesOf(img);
        if (cw >= 2 && ch >= 2) items.push({ el, src: (typeof assume === "number" && pick(img, assume)) || src, cw, ch, fit: cs.objectFit, bg: "", ...(sizes ? { sizes } : {}) });
        continue;
      }
      if (el instanceof HTMLVideoElement && el.poster && !svg(el.poster) && el.paused && !el.currentTime && el.clientWidth >= 2 && el.clientHeight >= 2 && !okd(el) && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
        items.push({ el, src: el.poster, cw: el.clientWidth, ch: el.clientHeight, fit: cs.objectFit, bg: "poster" });
      for (const pseudo of [null, "::before", "::after"] as const) {
        const ps = pseudo ? getComputedStyle(el, pseudo) : cs;
        const bg = photo(ps);
        if (!bg || svg(bg.src) || okd(el)) continue;
        if (pseudo && (ps.content === "none" || ps.content === "normal" || ps.display === "none" || ps.visibility === "hidden" || Number(ps.opacity) === 0)) continue;
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
        // Phần tử giả không có clientWidth: lấy cỡ đã tính, quy về hộp đệm (nền vẽ từ đó).
        const n = (...v: string[]): number => v.reduce((sum, x) => sum + (parseFloat(x) || 0), 0);
        const border = ps.boxSizing === "border-box";
        const cw = bg.fixed ? innerWidth : !pseudo ? el.clientWidth : n(ps.width) + (border ? -n(ps.borderLeftWidth, ps.borderRightWidth) : n(ps.paddingLeft, ps.paddingRight));
        const ch = bg.fixed ? innerHeight : !pseudo ? el.clientHeight : n(ps.height) + (border ? -n(ps.borderTopWidth, ps.borderBottomWidth) : n(ps.paddingTop, ps.paddingBottom));
        if (cw >= 2 && ch >= 2) items.push({ el, src: bg.src, cw, ch, fit: bg.fit, bg: pseudo ?? "background" });
      }
    }
  };
  walk(document);
  const out: Array<{ where: string; detail: string }> = [];
  // Mỗi tệp đọc một lần, tối đa 80 tệp, chỗ vẽ lớn trước: trước 22/12/2026 lấy 80 ảnh đầu tiên, nên 90 biểu tượng đứng trước che mất tấm bản đồ mờ ở cuối.
  items.sort((a, b) => b.cw * b.ch - a.cw * a.ch);
  const srcs = [...new Set(items.map((i) => i.src))];
  const read = srcs.slice(0, 80);
  // Sáu tệp một lúc, như số kết nối của trình duyệt tới một máy chủ: lần lượt thì mỗi tệp treo mất trọn 3 giây, xin cả tám mươi thì những tệp cuối hết
  // giờ khi còn đang xếp hàng (27/12/2026).
  const files = new Map<string, { w: number; h: number } | null>();
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < read.length) {
      const src = read[next++]!;
      files.set(src, await fileSize(src));
    }
  }));
  for (const it of items) {
    const f = files.get(it.src);
    if (!f || !f.w || !f.h) continue;
    // Kích thước ảnh đã vẽ (px CSS) theo cách vừa khung.
    let dw = it.cw;
    let dh = it.ch;
    const cover = Math.max(it.cw / f.w, it.ch / f.h);
    const contain = Math.min(it.cw / f.w, it.ch / f.h);
    const s = it.fit === "cover" ? cover : it.fit === "contain" ? contain : it.fit === "none" ? 1 : it.fit === "scale-down" ? Math.min(1, contain) : /^100%(?: auto)?$/.test(it.fit) ? it.cw / f.w : it.fit === "auto 100%" ? it.ch / f.h : undefined;
    if (s !== undefined) { dw = f.w * s; dh = f.h * s; }
    const small = it.cw <= 64 && it.ch <= 64;
    const need = (small ? 1 : 0.75) * q;
    const density = Math.min(f.w / dw, f.h / dh);
    if (density + 1e-3 >= need) continue;
    const want = `${Math.ceil(dw * need)}×${Math.ceil(dh * need)}`;
    // sizes khai nhỏ hơn chỗ vẽ: trình duyệt chọn tệp nhỏ dù srcset có tệp lớn.
    const fix = it.sizes && it.sizes < it.cw * 0.8
      ? `sizes says ${Math.round(it.sizes)}px but it is drawn at ${Math.round(it.cw)}px, so the browser picks a small file: fix sizes`
      : it.bg === "poster" ? "a larger poster file" : it.bg ? "a larger file, or image-set() after a plain url() line" : "srcset/sizes with a larger file";
    out.push({
      where: `${label(it.el)}${it.bg.startsWith("::") ? it.bg : ""}${it.bg === "poster" ? " (poster)" : it.bg ? " (background)" : ""}`,
      detail: `blurry at ${+dpr.toFixed(2)}x: the ${f.w}×${f.h} file is drawn at ${Math.round(dw)}×${Math.round(dh)} CSS px and needs ${want} (${fix}, or draw it smaller; data-density-ok when deliberate)`,
    });
  }
  return { hits: out, late, left: srcs.length - read.length };
}

/** Lời ghi khi còn ảnh chưa đo. */
export const unread = ({ late, left }: DensityHits): string =>
  [late && `${late} image(s) did not answer within 3 s`, left && `${left} more image file(s), drawn smaller than the 80 read`].filter(Boolean).join("; ");

/** Một lần nạp ở mật độ cho trước. */
export function densityPass(browser: Browser, url: string, size: DensitySize, deps: DepBook): Promise<DensityResult> {
  return withPage(browser, url, { viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.dpr, colorScheme: "light", reducedMotion: "reduce" }, deps, async ({ page, net }) => {
    await page.evaluate(scrollThrough);
    await settleAfterChange(page, net);
    const o = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
    const images = await page.evaluate(probeImageDensity);
    return { ...(o.s > o.c + 1 ? { overflow: `page is ${o.s}px wide, viewport ${o.c}px` } : {}), ...images };
  });
}
