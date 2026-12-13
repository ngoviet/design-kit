import type { Browser } from "playwright-core";
import { settleAfterChange, settlePage, watchNetwork } from "./settle.js";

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
 * Theo `object-fit` (cover, contain, none, scale-down). Bỏ SVG, `image-rendering: pixelated`/`crisp-edges`, ảnh chưa tải.
 * Ảnh nền: chỉ `background-size: cover`/`contain` với đúng một `url()` (ảnh lặp và `image-set()` là ý của tác giả).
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

export interface DensityResult {
  overflow?: string;
  images: Array<{ where: string; detail: string }>;
}

/** Ảnh mờ ở mật độ hiện tại. Chạy trong trang, hàm tự chứa (bất đồng bộ: đọc kích thước tệp thật). */
export async function probeImageDensity(): Promise<Array<{ where: string; detail: string }>> {
  const dpr = window.devicePixelRatio;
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
  const fileSize = (src: string): Promise<{ w: number; h: number } | null> => new Promise((done) => {
    const im = new Image();
    const t = setTimeout(() => done(null), 3000);
    im.onload = () => { clearTimeout(t); done({ w: im.naturalWidth, h: im.naturalHeight }); };
    im.onerror = () => { clearTimeout(t); done(null); };
    im.src = src;
  });
  const svg = (src: string): boolean => /^data:image\/svg/i.test(src) || /\.svgz?(?:[?#]|$)/i.test(src);
  type Item = { el: Element; src: string; cw: number; ch: number; fit: string; bg: boolean };
  const items: Item[] = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (items.length >= 80) return;
      if (el.shadowRoot) walk(el.shadowRoot);
      const cs = getComputedStyle(el);
      if (/pixelated|crisp-edges/.test(cs.imageRendering)) continue;
      if (el.tagName === "IMG") {
        const img = el as HTMLImageElement;
        const src = img.currentSrc || img.src;
        if (!src || svg(src) || !img.complete || !img.naturalWidth) continue;
        if (!img.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || okd(el)) continue;
        const r = img.getBoundingClientRect();
        const px = (v: string): number => parseFloat(v) || 0;
        const cw = r.width - px(cs.paddingLeft) - px(cs.paddingRight) - px(cs.borderLeftWidth) - px(cs.borderRightWidth);
        const ch = r.height - px(cs.paddingTop) - px(cs.paddingBottom) - px(cs.borderTopWidth) - px(cs.borderBottomWidth);
        if (cw >= 2 && ch >= 2) items.push({ el, src, cw, ch, fit: cs.objectFit, bg: false });
        continue;
      }
      if (cs.backgroundImage === "none" || !/^(cover|contain)$/.test(cs.backgroundSize)) continue;
      const m = /^url\("?(.+?)"?\)$/.exec(cs.backgroundImage);
      if (!m || svg(m[1]!) || okd(el)) continue;
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const cw = (el as HTMLElement).clientWidth;
      const ch = (el as HTMLElement).clientHeight;
      if (cw >= 2 && ch >= 2) items.push({ el, src: m[1]!, cw, ch, fit: cs.backgroundSize, bg: true });
    }
  };
  walk(document);
  const out: Array<{ where: string; detail: string }> = [];
  for (const it of items) {
    const f = await fileSize(it.src);
    if (!f || !f.w || !f.h) continue;
    // Kích thước ảnh đã vẽ (px CSS) theo cách vừa khung.
    let dw = it.cw;
    let dh = it.ch;
    const cover = Math.max(it.cw / f.w, it.ch / f.h);
    const contain = Math.min(it.cw / f.w, it.ch / f.h);
    const s = it.fit === "cover" ? cover : it.fit === "contain" ? contain : it.fit === "none" ? 1 : it.fit === "scale-down" ? Math.min(1, contain) : undefined;
    if (s !== undefined) { dw = f.w * s; dh = f.h * s; }
    const small = it.cw <= 64 && it.ch <= 64;
    const need = (small ? 1 : 0.75) * q;
    const density = Math.min(f.w / dw, f.h / dh);
    if (density + 1e-3 >= need) continue;
    const want = `${Math.ceil(dw * need)}×${Math.ceil(dh * need)}`;
    out.push({
      where: `${label(it.el)}${it.bg ? " (background)" : ""}`,
      detail: `blurry at ${+dpr.toFixed(2)}x: the ${f.w}×${f.h} file is drawn at ${Math.round(dw)}×${Math.round(dh)} CSS px and needs ${want} (${it.bg ? "image-set() with a larger file" : "srcset/sizes with a larger file"}, or draw it smaller; data-density-ok when deliberate)`,
    });
  }
  return out;
}

/** Cuộn hết trang để ảnh `loading=lazy` tải, rồi về đầu. */
function scrollThrough(): Promise<void> {
  return (async () => {
    const H = Math.min(document.documentElement.scrollHeight, 40_000);
    for (let y = 0; y < H; y += innerHeight) {
      scrollTo(0, y);
      await new Promise((ok) => setTimeout(ok, 40));
    }
    scrollTo(0, 0);
  })();
}

/** Một lần nạp ở mật độ cho trước. */
export async function densityPass(browser: Browser, url: string, size: DensitySize): Promise<DensityResult> {
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.dpr, colorScheme: "light", reducedMotion: "reduce" });
  try {
    const page = await ctx.newPage();
    const net = watchNetwork(page);
    await page.goto(url, { waitUntil: "load", timeout: 45_000 });
    await settlePage(page, net);
    await page.evaluate(scrollThrough);
    await settleAfterChange(page, net);
    const o = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
    const images = await page.evaluate(probeImageDensity);
    return { ...(o.s > o.c + 1 ? { overflow: `page is ${o.s}px wide, viewport ${o.c}px` } : {}), images };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
