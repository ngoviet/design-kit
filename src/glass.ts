import type { Page } from "playwright-core";

/**
 * Kính (`backdrop-filter`): chữ trên đó phải đọc được dù phía sau là gì (22/12/2026). Ảnh chụp chỉ cho biết với nền đang có, nên ở đây tính ca xấu
 * nhất: nền trắng tinh và nền đen tuyền. Trên nền đều một màu xám, blur, saturate, hue-rotate, grayscale không đổi gì; contrast, brightness, invert,
 * opacity là phép tính trên một con số. Vì vậy kết quả đúng mà không phải vẽ.
 */
export interface GlassFinding {
  where: string;
  detail: string;
}

/** Giá trị xám (0–1) của nền đều sau chuỗi hàm lọc; undefined khi có hàm không biết (url(), drop-shadow). */
export function filterGray(chain: string, gray: number): number | undefined {
  let v = gray;
  for (const m of chain.matchAll(/([a-z-]+)\(([^)]*)\)/g)) {
    const raw = m[2]!.trim();
    const n = raw.endsWith("%") ? parseFloat(raw) / 100 : parseFloat(raw);
    switch (m[1]) {
      case "blur":
      case "saturate":
      case "hue-rotate":
      case "grayscale":
        break;
      case "contrast":
        v = v * n + 0.5 - 0.5 * n;
        break;
      case "brightness":
        v = v * n;
        break;
      case "invert":
        v = v * (1 - 2 * n) + n;
        break;
      default:
        return undefined;
    }
    v = Math.max(0, Math.min(1, v));
  }
  return v;
}

const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (c: readonly number[]): number => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
export const ratio = (a: readonly number[], b: readonly number[]): number => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
type Rgba = readonly [number, number, number, number];
/** Đặt màu trong lên màu đặc (sRGB, như trình duyệt). */
const over = (top: Rgba, under: readonly number[]): number[] => [0, 1, 2].map((i) => top[i]! * top[3] + under[i]! * (1 - top[3]));

interface GlassText { text: string; color: Rgba; layers: Rgba[]; large: boolean }
interface GlassBox { where: string; filter: string; nested: boolean; onScreen: boolean; texts: GlassText[] }

/** Chạy trong trang: mọi mặt kính đang thấy, chữ trong đó, và các lớp nền nằm giữa chữ với mặt kính (dưới lên trên). */
function collectGlass(): GlassBox[] {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const g = cv.getContext("2d", { willReadFrequently: true })!;
  const rgba = (c: string): [number, number, number, number] => {
    g.clearRect(0, 0, 1, 1);
    g.fillStyle = "#000";
    g.fillStyle = c;
    g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return [d[0]! / 255, d[1]! / 255, d[2]! / 255, d[3]! / 255];
  };
  const up = (e: Element): Element | null => (e as HTMLElement).assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const filterOf = (e: Element): string => {
    const cs = getComputedStyle(e) as CSSStyleDeclaration & { webkitBackdropFilter?: string };
    return cs.backdropFilter || cs.webkitBackdropFilter || "none";
  };
  const name = (e: Element): string => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : e.classList[0] ? `.${e.classList[0]}` : ""}`;
  const all: Element[] = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);
  const seen = (e: Element): boolean => (e as HTMLElement).checkVisibility({ opacityProperty: true, visibilityProperty: true } as CheckVisibilityOptions);
  const out: GlassBox[] = [];
  for (const el of all) {
    const filter = filterOf(el);
    if (filter === "none" || !seen(el)) continue;
    const r = el.getBoundingClientRect();
    // Lớp phủ mờ cả màn (nền của hộp thoại) không mang chữ của chính nó; mặt nhỏ hơn 24px là trang trí.
    if (r.width < 24 || r.height < 24) continue;
    if (el.closest("[data-glass-ok]")) continue;
    let nested = false;
    // popover đang mở, hộp thoại modal nằm ở top layer, ngoài thanh kính bọc nó trong DOM: vẫn đọc được trang (đo bằng điểm ảnh 22/12/2026: sọc
    // sau lớp trong lệch 8,9 như khi không lồng; phần tử thường lồng trong kính lệch 115,0, tức là không mờ).
    const top = (e: Element): boolean => e.matches(":popover-open, dialog:modal");
    for (let e: Element = el, a = up(el); a && !top(e); e = a, a = up(a)) if (filterOf(a) !== "none") nested = true;
    const texts: GlassText[] = [];
    // Con theo cây phẳng: slot thì lấy nút được đưa vào nó, không có mới lấy nội dung dự phòng.
    const kids = (e: Element): Node[] => {
      const given = e instanceof HTMLSlotElement ? e.assignedNodes() : [];
      return given.length ? given : Array.from((e.shadowRoot ?? e).childNodes);
    };
    const tw = (from: Element): void => {
      for (const n of kids(from)) {
        if (n.nodeType === 1) {
          const e = n as Element;
          // Slot không có hộp nên `checkVisibility` trả false; chữ trong nó thì vẫn hiện.
          if (filterOf(e) !== "none" || (e.tagName !== "SLOT" && !seen(e))) continue;
          tw(e);
          continue;
        }
        if (n.nodeType !== 3 || !n.textContent?.trim() || texts.length >= 60) continue;
        const p = from;
        const cs = getComputedStyle(p);
        const layers: Array<[number, number, number, number]> = [];
        let skip = false;
        for (let a: Element | null = p; a; a = up(a)) {
          const s = getComputedStyle(a);
          if (parseFloat(s.opacity) < 1 || (a !== el && s.backgroundImage !== "none") || /url\(/.test(s.backgroundImage)) skip = true;
          const c = rgba(s.backgroundColor);
          if (c[3] > 0) layers.unshift(c);
          if (a === el) break;
        }
        if (skip) continue;
        const px = parseFloat(cs.fontSize);
        texts.push({ text: n.textContent.trim().replace(/\s+/g, " ").slice(0, 28), color: rgba(cs.color), layers, large: px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700) });
      }
    };
    tw(el);
    out.push({ where: name(el), filter, nested, onScreen: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth, texts });
  }
  return out;
}

/** Mặt kính nhiều nhất cùng lúc trên một màn: mỗi mặt là một lượt lọc lại điểm ảnh phía sau. */
export const GLASS_MAX = 3;

export function judgeGlass(boxes: readonly GlassBox[]): GlassFinding[] {
  const out: GlassFinding[] = [];
  for (const b of boxes) {
    if (b.nested) out.push({ where: b.where, detail: "glass inside glass: the inner blur reads the outer one, not the page; make the inner surface opaque" });
    let worst: { t: GlassText; k: number; on: string } | undefined;
    for (const [on, gray] of [["white", 1], ["black", 0]] as const) {
      const v = filterGray(b.filter, gray);
      if (v === undefined) continue;
      for (const t of b.texts) {
        let bg: number[] = [v, v, v];
        for (const l of t.layers) bg = over(l, bg);
        const k = ratio(over(t.color, bg), bg);
        const need = t.large ? 3 : 4.5;
        if (k < need - 0.02 && (!worst || k / need < worst.k / (worst.t.large ? 3 : 4.5))) worst = { t, k, on };
      }
    }
    if (worst)
      out.push({
        where: `${b.where} "${worst.t.text}"`,
        detail: `text on glass drops to ${worst.k.toFixed(2)}:1 when what lies behind is ${worst.on} (needs ${worst.t.large ? "3" : "4.5"}:1): raise the tint, or end backdrop-filter with a clamp such as contrast(.35) brightness(1.5) on light, brightness(.5) on dark`,
      });
  }
  const live = boxes.filter((b) => b.onScreen && !b.nested);
  if (live.length > GLASS_MAX) out.push({ where: "page", detail: `${live.length} glass surfaces on one screen (${[...new Set(live.map((b) => b.where))].slice(0, 5).join(", ")}): each one re-filters the pixels behind it on every frame; keep ${GLASS_MAX} at most, put several controls on one bar` });
  return out;
}

export async function glassPass(page: Page): Promise<GlassFinding[]> {
  return judgeGlass(await page.evaluate(collectGlass));
}
