import type { Browser, Page } from "playwright-core";
import { type DepBook, withPage } from "./load.js";
import { settleAfterChange, twoFrames } from "./settle.js";

/**
 * `tv-engine` (26/12/2026): màu của trang trên TV đời cũ. Samsung (Tizen 8.0) và LG (webOS 24) đời 2024 chạy Chromium 108, chưa có oklch(),
 * color-mix(), lab() (Chrome 111) hay light-dark() (123). Biến CSS nhận `--bg: oklch(…)` rồi hỏng ở nơi dùng: nền trong suốt, có trang ra chữ
 * đen trên nền đen. Cổng chạy trình duyệt mới nên không thấy; khối `nha-minh` của chính kit từng dính.
 *
 * Cách đo: nạp trang một lần, chép màu của mọi phần tử, đổi tên các hàm đó ngay trong stylesheet và trong thuộc tính màu (trình duyệt gặp hàm lạ thì
 * xử lý như bản cũ, và `@supports not (color: oklch(…))` của trang tự thành đúng), rồi so từng phần tử với chính nó. Nạp lại lần hai thì nội dung
 * động có thể khác. Ba thứ khác cũng làm mất màu ở đó: `image-set()` không tiền tố (Chrome 113), gradient ghi `in oklab` (111), luật CSS lồng nhau
 * (112). Script hỏi `CSS.supports` thì nhận câu trả lời của máy cũ ngay từ lúc nạp.
 */
const UNKNOWN: Array<[find: string, put: string]> = [
  [String.raw`(?<![\w-])(oklch|oklab|lch|lab|color-mix|color|light-dark|contrast-color|image-set)\(`, "dk-cu-$1("],
  [String.raw`(?<![\w-])(rgba?|hsla?|hwb)(\(\s*from\s)`, "dk-cu-$1$2"],
  [String.raw`(?<![\w-])((?:repeating-)?(?:linear|radial|conic)-gradient)(\((?=[^(),]*(?<![\w-])in\s+[a-z]))`, "dk-cu-$1$2"],
];

/** CSS như trình duyệt trước Chrome 111 đọc: hàm mới thành hàm lạ. */
export const asOldEngine = (css: string): string => UNKNOWN.reduce((t, [find, put]) => t.replace(new RegExp(find, "gi"), put), css);

interface Sheet {
  /** Địa chỉ của <link>; rỗng khi đã có `text`. */
  href: string;
  text: string;
  /** Địa chỉ gốc cho url() và @import trong `text`. */
  base: string;
}
type Pseudo = "" | "::before" | "::after";
interface Paint {
  where: string;
  /** Chỉ số của tổ tiên gần nhất trong danh sách (của phần tử giả: chính phần tử mang nó); -1 là gốc. */
  up: number;
  bg: number[];
  image: boolean;
  /** Màu trung bình của nền chuyển màu; null khi nền là ảnh, hay không có. */
  blend: number[] | null;
  /** Chữ của chính phần tử: màu, và chữ lớn (24 px, hay 18,66 px đậm). */
  fg: number[] | null;
  large: boolean;
  fill: number[] | null;
  stroke: number[] | null;
  /** Viền của ô nhập, nút: thứ cho biết chúng ở đâu khi nền không khác phía sau. */
  edge: number[] | null;
}
/** Nút, ô nhập, liên kết: lúc có focus trông có khác lúc không. */
interface Ring {
  where: string;
  seen: boolean;
}

/**
 * Chạy trước mã của trang: nhớ chữ gốc của stylesheet dựng bằng mã (Lit, styled-components). CSSOM chỉ giữ khai báo thắng, nên dòng lùi
 * `color: #111; color: oklch(…)` đọc lại từ `cssText` thì mất dòng đầu. `CSS.supports` trả lời như máy cũ, để trang chọn màu bằng script chọn đúng
 * lối lùi của nó. Lúc cổng thử focus (`__dkQuiet`) thì mã của trang không nghe thấy gì, không thì menu mở ra giữa hai lần đọc.
 */
function installSheetText(finds: string[]): void {
  const w = window as unknown as { __dkSheetText: WeakMap<object, string>; __dkQuiet?: boolean };
  for (const type of ["focus", "focusin", "blur", "focusout"]) addEventListener(type, (e) => { if (w.__dkQuiet) e.stopImmediatePropagation(); }, true);
  const supports = CSS.supports.bind(CSS) as (...a: string[]) => boolean;
  CSS.supports = ((...a: string[]) => !finds.some((f) => new RegExp(f, "i").test(a.join(": "))) && supports(...a)) as typeof CSS.supports;
  w.__dkSheetText = new WeakMap();
  const p = CSSStyleSheet.prototype;
  const { replace, replaceSync, insertRule } = p;
  p.replace = function (t: string) {
    w.__dkSheetText.set(this, String(t));
    return replace.call(this, t);
  };
  p.replaceSync = function (t: string) {
    w.__dkSheetText.set(this, String(t));
    replaceSync.call(this, t);
  };
  p.insertRule = function (rule: string, index?: number) {
    const i = insertRule.call(this, rule, index);
    const r = this.cssRules[i];
    if (r) w.__dkSheetText.set(r, String(rule));
    return i;
  };
}

/** Các stylesheet có dùng hàm mới hay luật lồng nhau, của trang và của shadow root mở, theo thứ tự; tham chiếu giữ lại trong trang cho `swapSheets`. */
function readSheets(finds: string[]): Sheet[] {
  const w = window as unknown as { __dkSheetText?: WeakMap<object, string>; __dkSheets: Array<HTMLLinkElement | HTMLStyleElement | CSSStyleSheet>; __dkRoots: Array<Document | ShadowRoot> };
  const roots: Array<Document | ShadowRoot> = (w.__dkRoots = [document]);
  for (let i = 0; i < roots.length; i++) for (const e of Array.from(roots[i]!.querySelectorAll("*"))) if (e.shadowRoot) roots.push(e.shadowRoot);
  w.__dkSheets = [];
  const out: Sheet[] = [];
  const news = finds.map((f) => new RegExp(f, "i"));
  const has = (t: string): boolean => news.some((n) => n.test(t));
  const nests = (r: CSSRule): boolean => {
    const inner = (r as Partial<CSSGroupingRule>).cssRules;
    return !!inner?.length && (r instanceof CSSStyleRule || Array.from(inner).some(nests));
  };
  /** Không đọc được (khác nguồn) thì coi là có dùng. */
  const uses = (s: CSSStyleSheet | null): boolean => {
    try {
      return !!s && Array.from(s.cssRules).some((r) => has(r.cssText) || nests(r) || (r instanceof CSSImportRule && uses(r.styleSheet)));
    } catch {
      return true;
    }
  };
  const rules = (s: CSSStyleSheet, all: boolean): string => Array.from(s.cssRules).flatMap((r) => w.__dkSheetText?.get(r) ?? (all ? r.cssText : [])).join("\n");
  for (const root of roots) {
    for (const e of Array.from(root.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel~="stylesheet" i], style'))) {
      if (!e.sheet || e.sheet.disabled || !uses(e.sheet)) continue;
      w.__dkSheets.push(e);
      const base = document.baseURI;
      if (e instanceof HTMLLinkElement) out.push({ href: e.href, text: "", base });
      else out.push({ href: "", text: e.textContent?.trim() ? `${e.textContent}\n${rules(e.sheet, false)}` : rules(e.sheet, true), base });
    }
    for (const s of root.adoptedStyleSheets) {
      if (w.__dkSheets.includes(s) || !uses(s)) continue;
      w.__dkSheets.push(s);
      const known = w.__dkSheetText?.get(s);
      out.push({ href: "", text: known === undefined ? rules(s, true) : `${known}\n${rules(s, false)}`, base: document.baseURI });
    }
  }
  return out;
}

/** Thay nội dung từng stylesheet, rồi bỏ luật lồng nhau trong đó; trả có luật nào bị bỏ không. */
function swapSheets(texts: string[]): boolean {
  const w = window as unknown as { __dkSheets: Array<HTMLLinkElement | HTMLStyleElement | CSSStyleSheet> };
  let nested = false;
  const flat = (list: CSSRuleList | undefined): void => {
    for (const r of Array.from(list ?? []) as Array<CSSRule & Partial<CSSGroupingRule>>) {
      if (!(r instanceof CSSStyleRule)) flat(r.cssRules);
      else for (; r.cssRules?.length; nested = true) r.deleteRule!(0);
    }
  };
  w.__dkSheets.forEach((s, i) => {
    if (s instanceof CSSStyleSheet) {
      s.replaceSync(texts[i]!);
      return flat(s.cssRules);
    }
    const next = document.createElement("style");
    next.textContent = texts[i]!;
    if (s.media) next.media = s.media;
    s.replaceWith(next);
    flat(next.sheet?.cssRules);
  });
  return nested;
}

/** Màu viết thẳng trên phần tử (style, thuộc tính màu của SVG), cả trong shadow root: có dùng hàm mới không; `swap` thì đổi như trong stylesheet. */
function ownColors({ pairs, swap }: { pairs: Array<[string, string]>; swap: boolean }): boolean {
  const { __dkRoots: roots } = window as unknown as { __dkRoots: Array<Document | ShadowRoot> };
  const names = ["style", "fill", "stroke", "color", "stop-color", "flood-color"];
  let any = false;
  for (const e of roots.flatMap((r) => Array.from(r.querySelectorAll(names.map((n) => `[${n}]`).join())))) {
    for (const n of names) {
      const v = e.getAttribute(n);
      if (!v) continue;
      const old = pairs.reduce((t, [find, put]) => t.replace(new RegExp(find, "gi"), put), v);
      if (old === v) continue;
      any = true;
      if (swap) e.setAttribute(n, old);
    }
  }
  return any;
}

/**
 * Đưa mọi hiệu ứng về chỗ cuối, vòng lặp vô hạn thì tắt; gọi trước cả hai lần đọc. Thay stylesheet làm hiệu ứng chạy lại từ đầu, còn tắt hẳn thì mất
 * thứ nó để lại: thẻ hiện dần (`opacity: 0` cho tới khi hiệu ứng xong) không được đo, nút nhận màu từ hiệu ứng bị báo oan (27/12/2026).
 */
function endMotion(): void {
  for (const root of (window as unknown as { __dkRoots: Array<Document | ShadowRoot> }).__dkRoots) for (const m of root.getAnimations()) {
    try {
      m.finish();
    } catch {
      m.cancel();
    }
  }
}

/** Màu đang vẽ của các phần tử nhìn thấy, cả `::before`, `::after` có nền. Lần đầu chọn phần tử, lần sau đọc lại đúng những phần tử đó. */
function readPaint(first: boolean): Paint[] {
  const w = window as unknown as { __dkPaint: Array<[Element, Pseudo]>; __dkQuiet?: boolean };
  if (first) {
    // Ô tự nhận focus lúc mở trang: `readRings` bỏ focus của nó giữa hai lần đọc, viền đậm lúc có focus mất đi mà không phải vì máy cũ.
    let at = document.activeElement;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
    w.__dkQuiet = true;
    (at as HTMLElement | null)?.blur?.();
    w.__dkQuiet = false;
  }
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const x = cv.getContext("2d", { willReadFrequently: true })!;
  const memo = new Map<string, number[]>();
  const rgba = (c: string): number[] => {
    let v = memo.get(c);
    if (!v) {
      x.clearRect(0, 0, 1, 1);
      x.fillStyle = "#000";
      x.fillStyle = c;
      x.fillRect(0, 0, 1, 1);
      const d = x.getImageData(0, 0, 1, 1).data;
      v = [d[0]!, d[1]!, d[2]!, d[3]! / 255];
      memo.set(c, v);
    }
    return v;
  };
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  if (first) {
    w.__dkPaint = [[document.documentElement, ""]];
    const walk = (root: Document | ShadowRoot): void => {
      for (const e of Array.from(root.querySelectorAll("*"))) {
        if (w.__dkPaint.length >= 3000) return;
        if (e.shadowRoot) walk(e.shadowRoot);
        const r = e.getBoundingClientRect();
        if (e === document.documentElement || !r.width || !r.height || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true } as CheckVisibilityOptions)) continue;
        let ok = false;
        for (let a: Element | null = e; a && !ok; a = up(a)) ok = a.hasAttribute("data-tv-ok");
        if (ok) continue;
        w.__dkPaint.push([e, ""]);
        for (const pseudo of ["::before", "::after"] as const) {
          const cs = getComputedStyle(e, pseudo);
          if (cs.content === "none" || cs.content === "normal" || cs.display === "none" || !(parseFloat(cs.width) > 0 && parseFloat(cs.height) > 0)) continue;
          if (rgba(cs.backgroundColor)[3]! > 0 || cs.backgroundImage !== "none") w.__dkPaint.push([e, pseudo]);
        }
      }
    };
    walk(document);
  }
  const at = new Map(w.__dkPaint.flatMap(([e, pseudo], i) => (pseudo ? [] : [[e, i] as const])));
  return w.__dkPaint.map(([e, pseudo]) => {
    const cs = getComputedStyle(e, pseudo || null);
    let p = pseudo ? e : up(e);
    while (p && !at.has(p)) p = up(p);
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    const px = parseFloat(cs.fontSize);
    const shape = !pseudo && e instanceof SVGElement && /^(path|circle|rect|ellipse|polygon|line|polyline|text)$/.test(e.tagName.toLowerCase());
    const control = !pseudo && e.matches("input:not([type=checkbox], [type=radio], [type=range]), select, textarea, button, [role=button], [role=textbox], [role=combobox]");
    const lines = control ? (["Top", "Right", "Bottom", "Left"] as const).filter((s) => parseFloat(cs[`border${s}Width`]) >= 1).map((s) => rgba(cs[`border${s}Color`])) : [];
    const own = !shape && !pseudo && Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.nodeValue!.trim());
    const plain = (c: string): number[] | null => (c === "none" || c.startsWith("url") ? null : rgba(c));
    // Giá trị đã tính chỉ còn hàm màu, không còn biến hay tên màu.
    const img = cs.backgroundImage;
    const stops = /url\(/.test(img) ? [] : (img.match(/(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/gi) ?? []).map(rgba);
    const alpha = stops.reduce((s, c) => s + c[3]!, 0);
    return {
      where: `${e.tagName.toLowerCase()}${id}${pseudo}`,
      up: p ? at.get(p)! : -1,
      bg: rgba(cs.backgroundColor),
      image: img !== "none",
      blend: stops.length ? [...[0, 1, 2].map((k) => (alpha ? stops.reduce((s, c) => s + c[k]! * c[3]!, 0) / alpha : 0)), alpha / stops.length] : null,
      fg: own ? rgba(cs.color) : null,
      large: px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700),
      fill: shape ? plain(cs.fill) : null,
      stroke: shape ? plain(cs.stroke) : null,
      edge: lines.sort((m, n) => n[3]! - m[3]!)[0] ?? null,
    };
  });
}

/** Đặt focus lần lượt vào tối đa 40 thứ bấm được, xem trông có khác lúc không. Vòng trong suốt, bóng trong suốt không tính là khác. */
function readRings(first: boolean): Ring[] {
  const w = window as unknown as { __dkPaint: Array<[Element, Pseudo]>; __dkFocus: HTMLElement[]; __dkQuiet?: boolean };
  if (first) w.__dkFocus = w.__dkPaint.filter(([e, pseudo]) => !pseudo && e.matches("a[href], button, input, select, textarea, summary, [tabindex]") && !e.matches(":disabled, [tabindex^='-']")).slice(0, 40).map(([e]) => e as HTMLElement);
  const clear = (c: string): boolean => /^rgba\([^)]*, 0\)$|\/ 0\)$|^transparent$/.test(c);
  const look = (e: Element): string => {
    const cs = getComputedStyle(e);
    void cs.outlineColor;
    for (const m of e.getAnimations()) {
      try {
        m.finish();
      } catch {
        m.cancel();
      }
    }
    const shadows = cs.boxShadow.split(/,(?![^(]*\))/).filter((s) => !/rgba\([^)]*, 0\)|\/ 0\)|^none$/.test(s.trim()));
    return [cs.outlineStyle === "none" || clear(cs.outlineColor) ? "" : `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, shadows.join(), cs.borderColor, cs.borderWidth, cs.backgroundColor, cs.backgroundImage, cs.color, cs.textDecorationLine, cs.transform, cs.scale, cs.filter].join("|");
  };
  w.__dkQuiet = true;
  const out = w.__dkFocus.map((e) => {
    const plain = look(e);
    e.focus({ preventScroll: true });
    const on = look(e);
    e.blur();
    const id = e.id ? `#${e.id}` : typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/)[0]}` : "";
    return { where: `${e.tagName.toLowerCase()}${id}`, seen: on !== plain };
  });
  w.__dkQuiet = false;
  return out;
}

const over = (top: number[], under: number[]): number[] => [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!));
const apart = (a: number[], b: number[]): number => Math.max(...[0, 1, 2].map((i) => Math.abs(a[i]! - b[i]!)));
const lum = (c: number[]): number => {
  const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: number[], b: number[]): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (hi! + 0.05) / (lo! + 0.05);
};
/** Mảng màu khác thứ phía sau từ mức này (0–255) thì mất nó là mất hình khối; nền phớt dưới mức này thì không. */
const STRONG = 32;

/** So hai lần đọc của cùng các phần tử. */
export function lostColors(before: Paint[], after: Paint[]): { fills: string[]; texts: string[]; shapes: string[]; edges: string[] } {
  // Phía sau phần tử i là gì; null khi có ảnh ở giữa (không biết màu).
  const behind = (list: Paint[], i: number): number[] | null => {
    const stack: number[][] = [];
    for (let k = i; k >= 0; k = list[k]!.up) {
      if (list[k]!.image) return null;
      stack.push(list[k]!.bg);
      if (list[k]!.bg[3]! >= 1) break;
    }
    return stack.reduceRight((under, top) => over(top, under), [255, 255, 255]);
  };
  /** Mảng màu phần tử tự vẽ: nền chuyển màu nằm trên màu nền. */
  const fill = (p: Paint): number[] => {
    if (!p.blend) return p.bg;
    const [t, u] = [p.blend[3]!, p.bg[3]! * (1 - p.blend[3]!)];
    return [...[0, 1, 2].map((k) => (t + u ? (p.blend![k]! * t + p.bg[k]! * u) / (t + u) : 0)), t + u];
  };
  const out = { fills: [] as string[], texts: [] as string[], shapes: [] as string[], edges: [] as string[] };
  before.forEach((b, i) => {
    const a = after[i]!;
    const back = b.up < 0 ? [255, 255, 255] : behind(before, b.up);
    const [was, left] = [fill(b), fill(a)];
    // Ảnh đứng chung khai báo với một chuyển màu viết bằng hàm mới thì mất theo.
    const photo = b.image && !b.blend && !a.image && a.bg[3]! < 0.5;
    // Trên ảnh thì không biết màu phía sau: lớp phủ, thẻ đủ đậm để đỡ chữ mà mất hơn nửa là mất.
    const gonePale = left[3]! < was[3]! / 2 && (back ? apart(over(was, back), back) >= STRONG : was[3]! >= 0.3);
    if (photo || gonePale) out.fills.push(b.where);
    const marks = (c: number[] | null): number => (c && back ? apart(over(c, back), back) : 0);
    if (marks(b.edge) >= STRONG && marks(a.edge) < STRONG / 2 && marks(left) < STRONG && !gonePale) out.edges.push(b.where);
    const [on, now] = [behind(before, i), behind(after, i)];
    if (b.fg && a.fg && on && now && ratio(over(b.fg, on), on) >= (b.large ? 3 : 4.5) && ratio(over(a.fg, now), now) < 3) out.texts.push(b.where);
    const gone = (m: number[] | null, n: number[] | null): boolean => !!m && m[3]! > 0 && (!n || n[3] === 0 || (apart(n, [0, 0, 0]) === 0 && apart(m, [0, 0, 0]) >= STRONG));
    if (gone(b.fill, a.fill) || gone(b.stroke, a.stroke)) out.shapes.push(b.where);
  });
  return out;
}

const some = (list: string[]): string => `${[...new Set(list)].slice(0, 3).join(", ")}${new Set(list).size > 3 ? "…" : ""}`;

/** Chú thích CSS; nhóm 1 là chuỗi và url() không nháy, giữ nguyên để dấu mở chú thích nằm trong đó không bị tính. */
const COMMENT = /("(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|url\([^"')]*\))|\/\*[^]*?\*\//gi;
/** Đầu tệp CSS: chỉ @charset và lệnh @layer được đứng trước @import; gặp thứ khác thì @import phía sau không còn hiệu lực. */
const PRELUDE = /^\s*(?:@charset\s[^;]*;|@layer\s[^;{]*;)/i;
const IMPORT = /^\s*@import\s*(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)|"([^"]*)"|'([^']*)')([^;{}]*)(?:;|$)/i;

/** Nội dung một @import, bọc theo điều kiện đứng sau nó: layer, supports(), rồi danh sách media. */
function under(css: string, condition: string): string {
  let c = condition.trim();
  const layer = /^layer(?![\w-])(?:\(([^)]*)\))?/i.exec(c);
  if (layer) {
    c = c.slice(layer[0].length).trim();
    css = `@layer ${layer[1]?.trim() ?? ""} {\n${css}\n}`;
  }
  if (/^supports\(/i.test(c)) {
    let end = 8;
    for (let deep = 0; end < c.length; end++) if (c[end] === "(") deep++; else if (c[end] === ")" && !--deep) break;
    const test = c.slice(9, end).trim();
    css = `@supports ${/^(?:\(|not\b|selector\()/i.test(test) ? test : `(${test})`} {\n${css}\n}`;
    c = c.slice(end + 1).trim();
  }
  return c ? `@media ${c} {\n${css}\n}` : css;
}

/**
 * Một stylesheet thành một khối chữ đứng riêng: @import gộp vào tại chỗ, url() tương đối thành tuyệt đối. `load` trả chữ của một địa chỉ,
 * hay undefined khi máy chủ nói không có tệp đó (trình duyệt cũng bỏ qua nó).
 */
export async function flattenCss(css: string, base: string, load: (url: string) => Promise<string | undefined>, depth = 0): Promise<string> {
  const abs = (u: string): string => (/^(?:data:|blob:|#)/i.test(u) || !URL.canParse(u, base) ? u : new URL(u, base).href);
  let rest = css.replace(COMMENT, "$1");
  let head = "";
  for (;;) {
    const pre = PRELUDE.exec(rest);
    const at = pre ? undefined : IMPORT.exec(rest);
    if (!pre && !at) break;
    rest = rest.slice((pre ?? at)![0].length);
    if (pre) {
      if (!/@charset/i.test(pre[0])) head += pre[0];
      continue;
    }
    const href = abs(at!.slice(1, 6).find((x) => x !== undefined)!);
    const text = depth < 5 ? await load(href) : undefined;
    if (text !== undefined) head += `${under(await flattenCss(text, href, load, depth + 1), at![6]!)}\n`;
  }
  return head + rest.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (_, q: string, u: string) => `url(${q}${abs(u)}${q})`);
}

/** Đọc một stylesheet như trang đọc: qua ngữ cảnh của trang (cookie, máy chủ cục bộ). */
async function readUrl(page: Page, url: string): Promise<string | undefined> {
  if (!/^https?:/i.test(url)) return page.evaluate((u) => fetch(u).then((r) => r.text()), url);
  const r = await page.request.get(url);
  if (r.ok()) return r.text();
  if (r.status() === 404 || r.status() === 410) return undefined;
  throw new Error(`HTTP ${r.status()} for ${url}`);
}

/** Một lần nạp trong trình duyệt TV: màu nào mất khi trình duyệt chưa có các hàm mới. */
export function oldEnginePass(browser: Browser, url: string, size: { w: number; h: number }, deps: DepBook): Promise<Array<{ where: string; detail: string }>> {
  const finds = UNKNOWN.map(([find]) => find);
  return withPage(
    browser,
    url,
    { viewport: { width: size.w, height: size.h }, colorScheme: "light", reducedMotion: "reduce", bypassCSP: true },
    deps,
    async ({ page, net }) => {
      const sheets = await page.evaluate(readSheets, finds);
      if (!(await page.evaluate(ownColors, { pairs: UNKNOWN, swap: false })) && !sheets.length) return [];
      const load = (u: string): Promise<string | undefined> => readUrl(page, u);
      const old = await Promise.all(sheets.map(async (s) => {
        const text = s.href ? await load(s.href) : s.text;
        if (text === undefined) throw new Error(`the stylesheet ${s.href} is gone`);
        return asOldEngine(await flattenCss(text, s.href || s.base, load));
      }));
      await page.evaluate(endMotion);
      await twoFrames(page);
      const before = await page.evaluate(readPaint, true);
      const rings = await page.evaluate(readRings, true);
      const nested = await page.evaluate(swapSheets, old);
      await page.evaluate(ownColors, { pairs: UNKNOWN, swap: true });
      await twoFrames(page);
      await settleAfterChange(page, net).catch(() => undefined);
      await page.evaluate(endMotion);
      await twoFrames(page);
      const { fills, texts: dim, shapes, edges } = lostColors(before, await page.evaluate(readPaint, false));
      const left = await page.evaluate(readRings, false);
      const blind = rings.filter((x, i) => x.seen && !left[i]!.seen).map((x) => x.where);
      const where = fills[0] ?? dim[0] ?? shapes[0] ?? edges[0] ?? blind[0];
      if (!where) return [];
      const parts = [
        fills.length && `${fills.length} fill(s) turn transparent (${some(fills)})`,
        dim.length && `${dim.length} text(s) drop below 3:1 (${some(dim)})`,
        shapes.length && `${shapes.length} shape(s) turn black or vanish (${some(shapes)})`,
        edges.length && `${edges.length} control border(s) vanish (${some(edges)})`,
        blind.length && `${blind.length} control(s) lose their focus ring, so nobody sees where the remote is (${some(blind)})`,
      ].filter(Boolean);
      const fix = [
        "redefine those variables with plain colors in @supports not (color: oklch(0 0 0)), as the design-kit tokens do",
        old.some((t) => t.includes("dk-cu-image-set(")) && "put a plain url() line before image-set()",
        nested && "write nested rules flat",
      ].filter(Boolean);
      return [{
        where,
        detail: `loses color on Samsung and LG TVs of 2024 and older (Chromium 108: no oklch(), color-mix(), lab(), light-dark(), image-set(), "in oklab" gradients, nested rules): ${parts.join(", ")}; ${fix.join("; ")} (data-tv-ok when deliberate)`,
      }];
    },
    (page) => page.addInitScript(installSheetText, finds),
  );
}
