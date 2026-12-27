/**
 * Khổ màn của cổng (phép đo 1, 24/11/2026).
 *
 * Trước đây cổng chỉ có bề rộng; chiều cao lấy theo bảng HEIGHT. Hồ sơ `devices` đặt cả chiều cao thật vì màn thấp là nơi
 * thanh dính nuốt hết chỗ đọc: laptop Full HD ở mức phóng 150% chỉ còn 1280×720 điểm ảnh CSS, điện thoại xoay ngang
 * 844×390. Mặc định (320/390/1280) giữ nguyên để trang đang đạt không đổi kết quả.
 */
export interface Size {
  w: number;
  h: number;
}

/** Chiều cao cũ của ba khổ mặc định; bề rộng khác mà không ghi chiều cao thì 900. */
const DEFAULT_HEIGHT: Record<number, number> = { 320: 720, 390: 844, 1280: 800 };
export const heightFor = (w: number): number => DEFAULT_HEIGHT[w] ?? 900;

export const MIN_WIDTH = 200;
/** Tới 8K DCI (8192). Trước 13/12/2026 là 4000, nên không đo được 8K (7680×4320). */
export const MAX_WIDTH = 8192;

/** "390" hoặc "390x844" (nhận cả "×"). Trả undefined nếu sai. */
export function parseSize(s: string): Size | undefined {
  const m = /^(\d{3,4})(?:[x×](\d{3,4}))?$/i.exec(s.trim());
  if (!m) return undefined;
  const w = Number(m[1]);
  const h = m[2] ? Number(m[2]) : heightFor(w);
  if (w < MIN_WIDTH || w > MAX_WIDTH || h < 200 || h > MAX_WIDTH) return undefined;
  return { w, h };
}

/**
 * Khổ mà engine Impeccable quét trong một lượt: khổ rộng nhất, rồi 390 và 320 nếu lượt có (khổ hẹp nhất là nơi bố cục gãy
 * trước), mỗi bề rộng một lần. Chiều cao chỉ theo bề rộng: 390 là 844, 320 là 720, màn trên 2560 lấy đúng chiều cao của lượt
 * (luật phóng theo màn phải thấy màn thật), còn lại 800. Trước 14/12/2026 chiều cao theo việc bề rộng đó có rộng nhất hay không:
 * `--recheck` một phát hiện ở 390 thu lượt còn mỗi 390 nên engine quét 390x800, trong khi lượt đủ 390,1280 đã quét 390x844.
 */
export function impViewports(widths: number[], heights: Record<number, number>): string[] {
  const height = (w: number): number => (w > 2560 ? heights[w]! : w === 390 ? 844 : w === 320 ? 720 : 800);
  return [...new Set([Math.max(...widths), ...[390, 320].filter((w) => widths.includes(w))])].map((w) => `${w}x${height(w)}`);
}

/**
 * Hồ sơ `--profile`. `devices`: điểm ảnh CSS, không phải điểm ảnh vật lý. "Màn 4K" thường là 2560 (150%) hoặc 1920
 * (200%); laptop Full HD thường là 1536×864 hoặc 1280×720, nên chiều cao 720 là thứ phải đo. 480×320 là màn "320p" cầm
 * ngang: thanh dính, hộp thoại, thông báo hỏng ở đó trước (13/12/2026); 4K–8K ở tỉ lệ 100% nằm trong lượt quét.
 */
export const PROFILES: Record<string, { sizes: Size[]; sweep: boolean; tv?: boolean; fold?: boolean; about: string }> = {
  devices: {
    sizes: [
      { w: 320, h: 568 },
      { w: 390, h: 844 },
      { w: 480, h: 320 },
      { w: 768, h: 1024 },
      { w: 1280, h: 720 },
      { w: 1920, h: 1080 },
    ],
    sweep: true,
    fold: true,
    about: "320x568, 390x844, 480x320, 768x1024, 1280x720, 1920x1080 with --sweep (to 7680x4320), and a foldable half folded (fold)",
  },
  // TV (13/12/2026): Samsung, LG báo 1920×1080 như màn máy tính (TV HD 1280×720), Android TV 960×540 ở mật độ 2. Không bật
  // theo khổ được, nên là hồ sơ riêng; tv-text, tv-safe, tv-nav chạy trong một trình duyệt không con trỏ, đi bằng phím mũi tên.
  tv: {
    sizes: [
      { w: 960, h: 540 },
      { w: 1280, h: 720 },
      { w: 1920, h: 1080 },
    ],
    sweep: false,
    tv: true,
    about: "960x540, 1280x720, 1920x1080 as TV browsers report them, plus tv-text, tv-safe and tv-nav (no pointer, arrow keys)",
  },
};

/**
 * Khổ quét của `--sweep`: điện thoại hẹp và rộng, máy gập, máy tính bảng dọc và ngang, laptop ở các mức phóng, màn siêu
 * rộng, 4K (cả đặt dọc), 5K và 8K ở tỉ lệ 100%. Kèm các khổ thấp: 320×256 (WCAG 1.4.10 cho cuộn dọc, 1280×1024 phóng 400%),
 * 360×400 (màn ngoài máy gập vỏ sò), 568×320 (điện thoại nhỏ nằm ngang), 640×360 (1280×720 phóng trình duyệt 200%) và 844×390
 * (điện thoại xoay ngang). Khổ phổ biến theo StatCounter 11/2026: 375×667 (với 414×736 khoảng 4,7% lượt xem điện thoại ở
 * Việt Nam), 800×1280 (máy tính bảng Android, thứ hai thế giới), 1440×900, 1470×956 (MacBook), 1920×1200; thêm kiosk dọc
 * 1080×1920, 5120×1440 (32:9) và 500×495 (cửa sổ nhỏ nhất của Quest). Máy gập bề ngang (26/12/2026): 669×867 và 951×585 là khung nhìn
 * Safari 27.1 trên iPhone Duo (webkit.org/blog/18486), Galaxy Z Fold8 cũng theo dáng này; 960×480 và 1024×600 là bảng điều khiển trong nhà và máy tính bảng 7 inch (tài liệu thiết bị Alexa, Fire). Kiểm ở vài khổ gợi ý chỉ thấy 66–81% lỗi bố cục mà quét cả dải tìm ra (ReDeCheck,
 * docs/nguon.md c40); dải này cũng là khổ chọn sẵn, nên không thay được quét đủ từng bước. Xếp theo bề rộng rồi chiều cao.
 */
export const SWEEP_SIZES: Size[] = [
  { w: 320, h: 256 },
  { w: 344, h: 882 },
  { w: 360, h: 400 },
  { w: 360, h: 800 },
  { w: 375, h: 667 },
  { w: 414, h: 896 },
  { w: 480, h: 900 },
  { w: 500, h: 495 }, // cửa sổ trình duyệt nhỏ nhất của Quest (kính thực tế ảo; mặc định 1280×670)
  { w: 568, h: 320 },
  { w: 600, h: 960 },
  { w: 640, h: 360 },
  { w: 669, h: 867 }, // iPhone Duo, màn trong cầm dọc
  { w: 768, h: 1024 },
  { w: 800, h: 1280 },
  { w: 820, h: 1180 },
  { w: 844, h: 390 },
  { w: 900, h: 900 },
  { w: 951, h: 585 }, // iPhone Duo, màn trong cầm ngang: rộng như máy tính bảng mà thấp như laptop phóng to
  { w: 960, h: 480 }, // màn để bàn nhỏ nằm ngang (cỡ bố cục "Hub Landscape Small" của Alexa): rộng mà rất thấp
  { w: 1024, h: 600 }, // máy tính bảng 7 inch cầm ngang (Fire 7), hay gắn tường: bố cục máy tính bật lên trong 600 px chiều cao
  { w: 1024, h: 768 },
  { w: 1080, h: 1920 },
  { w: 1180, h: 820 },
  { w: 1366, h: 768 },
  { w: 1440, h: 900 },
  { w: 1470, h: 956 },
  { w: 1536, h: 864 },
  { w: 1920, h: 1080 },
  { w: 1920, h: 1200 },
  { w: 2160, h: 3840 },
  { w: 2560, h: 1440 },
  { w: 3440, h: 1440 },
  { w: 3840, h: 2160 },
  { w: 5120, h: 1440 },
  { w: 5120, h: 2880 },
  { w: 7680, h: 4320 },
];

/** Từ bề rộng này trở lên, lượt quét đo thêm độ dài dòng: màn rộng hay kéo giãn chữ (BC-03). */
export const WIDE_FROM = 1536;

/**
 * Màn lớn gấp bao nhiêu lần 2560×1440: cạnh dài so với 2560, cạnh ngắn so với 1440, lấy số nhỏ hơn, nên màn đặt dọc
 * (2160×3840) bằng màn nằm ngang. Từ 1,5 (3840×2160) trang phải phóng theo (`screen-scale`).
 */
export const screenFactor = (w: number, h: number): number => Math.min(Math.max(w, h) / 2560, Math.min(w, h) / 1440);
export const SCALE_FROM = 1.5;

/**
 * Cỡ chữ phổ biến nhất (trung vị theo số ký tự) đang hiện trên trang, đã tính `zoom`. Chạy trong trang, hàm tự chứa.
 */
export function probeReadingSize(): number {
  const sizes: Array<[number, number]> = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (el.shadowRoot) walk(el.shadowRoot);
      if (el instanceof SVGElement || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(el.tagName)) continue;
      let n = 0;
      for (const c of Array.from(el.childNodes)) if (c.nodeType === 3) n += (c.textContent ?? "").trim().length;
      if (!n || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) continue;
      const zoom = (el as Element & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
      sizes.push([parseFloat(getComputedStyle(el).fontSize) * zoom, n]);
    }
  };
  walk(document);
  sizes.sort((a, b) => a[0] - b[0]);
  let half = sizes.reduce((s, [, n]) => s + n, 0) / 2;
  for (const [px, n] of sizes) if ((half -= n) <= 0) return px;
  return 0;
}

/**
 * Lời báo của `screen-scale` (mềm), hoặc undefined. Cần 14px × (1 + hệ số)/2, trần 2: 4K 17,5px, 8K 28px. Mức lỏng hơn
 * token của kit (22 và 40px) để trang tự phóng theo cách khác vẫn đạt; trang giữ cỡ desktop (14–16px) thì trượt.
 */
export function screenScaleFinding(px: number, w: number, h: number): string | undefined {
  const f = screenFactor(w, h);
  if (f < SCALE_FROM || px <= 0) return undefined;
  const need = 14 * Math.min(2, (1 + f) / 2);
  if (px >= need - 0.1) return undefined;
  return `most text is ${+px.toFixed(1)}px on a ${w}x${h} screen (need ${+need.toFixed(1)}px): the page does not grow on 4K/8K at 100% scaling and shrinks into a small block; size in rem and scale the root font size above 2560x1440 (tokens/core.css does)`;
}

/**
 * Hộp thoại đang mở: nút, liên kết, ô nhập không tới được (nằm ngoài màn mà không cuộn tới được), hoặc hộp ít lựa chọn
 * (≤ 3) mà một lựa chọn không nằm trọn trong tầm thấy lúc mở. Chạy trong trang, hàm tự chứa.
 *
 * Phần tử "fixed" không nhất thiết là chính hộp (22/12/2026): shadcn đặt ngay trên hộp, hộp tự viết nằm trong một lớp phủ cố định, Headless UI thì
 * hộp chứa các lớp cố định. Vì vậy đi từ điều khiển lên tới lớp cố định gần nhất, không đi từ hộp.
 */
export function probeDialogFit(): Array<{ where: string; detail: string }> {
  const out: Array<{ where: string; detail: string }> = [];
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const label = (el: Element): string => {
    const text = el.getAttribute("aria-label") || (el as HTMLInputElement).labels?.[0]?.textContent || el.textContent || el.getAttribute("name") || "";
    return `${el.tagName.toLowerCase()} "${text.trim().replace(/\s+/g, " ").slice(0, 28)}"`;
  };
  const all: Element[] = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);
  const dialogs = all.filter((d) => d.matches("dialog[open], [role='dialog'], [role='alertdialog']") && d.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
  if (!dialogs.length) return out;
  const inside = (anc: Element, n: Element): boolean => {
    for (let a: Element | null = n; a; a = up(a)) if (a === anc) return true;
    return false;
  };
  const inert = (el: Element): boolean => {
    for (let a: Element | null = el; a; a = up(a)) if (a.hasAttribute("inert")) return true;
    return false;
  };
  const layerOf = (el: Element): Element | null => {
    for (let a: Element | null = el; a; a = up(a)) if (getComputedStyle(a).position === "fixed") return a;
    return null;
  };
  const covers = (r: DOMRect): boolean => r.left <= 8 && r.top <= 8 && r.right >= innerWidth - 8 && r.bottom >= innerHeight - 8;
  const off = (r: DOMRect): boolean => r.right <= 1 || r.bottom <= 1 || r.left >= innerWidth - 1 || r.top >= innerHeight - 1;
  for (const dlg of dialogs) {
    const controls = all.filter((c) => c.matches("button, a[href], input, select, textarea") && inside(dlg, c) && !inert(c) && c.checkVisibility({ checkVisibilityCSS: true }) && c.getBoundingClientRect().width > 1);
    for (const c of controls) {
      const layer = layerOf(c);
      // Không lớp cố định nào: cuộn theo trang. Lớp cố định nhỏ bọc ngoài hộp (bong bóng của Radix) đi theo nút mở nó: bỏ qua.
      if (!layer || !(layer === dlg || inside(dlg, layer) || covers(layer.getBoundingClientRect()))) continue;
      // Ngăn kéo đang đóng, trượt hẳn ra ngoài màn.
      if (off(layer.getBoundingClientRect())) continue;
      const r = c.getBoundingClientRect();
      // Phần thấy được: khung nhìn giao với mọi tổ tiên cắt hay cuộn, tới chính lớp cố định. Cuộn được theo đúng trục bị cắt thì tới được.
      let [top, bottom, left, right] = [0, innerHeight, 0, innerWidth];
      let [sx, sy, tucked] = [false, false, false];
      for (let a = c === layer ? null : up(c); a; a = a === layer ? null : up(a)) {
        const cs = getComputedStyle(a);
        if (cs.overflowY === "visible" && cs.overflowX === "visible") continue;
        const q = a.getBoundingClientRect();
        if (/auto|scroll/.test(cs.overflowY) && a.scrollHeight > a.clientHeight + 1) sy = true;
        if (/auto|scroll/.test(cs.overflowX) && a.scrollWidth > a.clientWidth + 1) sx = true;
        // Mục gập còn cao 0, hay bước kế nằm hẳn cạnh khung cắt của hộp nhiều bước: giấu có chủ ý.
        const beside = a !== layer && a !== dlg && /hidden|clip/.test(cs.overflowX) && (r.left >= q.right - 1 || r.right <= q.left + 1);
        if (q.height <= 1 || q.width <= 1 || beside) tucked = true;
        [top, bottom, left, right] = [Math.max(top, q.top), Math.min(bottom, q.bottom), Math.max(left, q.left), Math.min(right, q.right)];
      }
      if (tucked) continue;
      const cutY = r.top < top - 1 || r.bottom > bottom + 1;
      const cutX = r.left < left - 1 || r.right > right + 1;
      if (!cutX && !cutY) continue;
      if ((cutY && !sy) || (cutX && !sx)) out.push({ where: label(c), detail: "is off screen in the open dialog and nothing scrolls to it: give the dialog max-height and overflow-y: auto" });
      else if (controls.length <= 3) out.push({ where: label(c), detail: "is not fully visible when the dialog opens: keep the actions in view (sticky footer on short screens)" });
    }
  }
  return out;
}

/** Khung nhìn thấp hơn mốc này là lớp "compact height" của Android (< 480 dp, N50): phần dính được phép tới 40%. */
export const LOW_HEIGHT = 480;

/**
 * Phép đo `sticky` (mềm): các thanh dính (fixed, sticky đang dính) rộng từ 60% màn chiếm quá 30% chiều cao khung nhìn (40%
 * khi khung thấp dưới 480px). Số 30% và 40% là quy ước. Chạy trong trang, hàm tự chứa.
 *
 * Cuộn xuống một khung rồi mới đo: phần tử sticky ở đầu trang chưa dính thì nằm trong dòng chảy, không chiếm chỗ. Bỏ qua
 * lớp phủ (dialog, popover, role dialog), vùng thông báo (status, alert, aria-live) và phần tử không vẽ gì.
 */
export function probeSticky(): { share: number; parts: Array<{ where: string; height: number }> } {
  const W = innerWidth;
  const H = innerHeight;
  const de = document.documentElement;
  const sx = scrollX;
  const sy = scrollY;
  const max = Math.max(0, de.scrollHeight - H);
  window.scrollTo({ top: Math.min(max, H), left: 0, behavior: "instant" });
  const label = (el: Element): string =>
    el.tagName.toLowerCase() + (el.id ? `#${el.id}` : typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : "");
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
  const exempt = (el: Element): boolean => {
    for (let a: Element | null = el; a && a !== de; a = up(a)) {
      if (a.tagName === "DIALOG" || a.hasAttribute("popover") || a.hasAttribute("inert")) return true;
      if (/^(dialog|alertdialog|status|alert|log)$/.test(a.getAttribute("role") ?? "") || a.hasAttribute("aria-live") || a.getAttribute("aria-hidden") === "true") return true;
    }
    return false;
  };
  const alpha = (c: string): number => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return c && c !== "transparent" ? 1 : 0;
    const p = m[1]!.split(/[,/\s]+/).filter(Boolean);
    return p.length >= 4 ? parseFloat(p[3]!) : 1;
  };
  // Mép mà phần tử sticky dính vào: khung cuộn gần nhất (vùng trong đệm, như trình duyệt tính), hoặc màn. Chỉ tính khung khi trang không
  // cuộn: khung trong một trang cuộn đi theo trang nên thanh của nó không giữ chỗ (25/11/2026).
  const edges = (el: Element): [number, number] => {
    for (let a = up(el); a && a !== de && a !== document.body && max === 0; a = up(a)) {
      const cs = getComputedStyle(a);
      if (cs.overflowY === "visible" || cs.overflowY === "clip") continue;
      if (a.scrollHeight <= a.clientHeight + 1) break;
      const top = a.getBoundingClientRect().top + a.clientTop;
      return [top + parseFloat(cs.paddingTop), top + a.clientHeight - parseFloat(cs.paddingBottom)];
    }
    return [0, H];
  };
  // Không có gì cuộn (cả trang lẫn khung cuộn rộng trong trang) thì phần tử sticky chỉ là một khối trong trang ngắn (25/11/2026).
  let scrolls = max > 0;
  let bars: Array<{ el: Element; top: number; bottom: number; sticky: boolean }> = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (el.shadowRoot) walk(el.shadowRoot);
      const cs = getComputedStyle(el);
      if (!scrolls && /^(auto|scroll)$/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1 && el.clientWidth >= W * 0.6) scrolls = true;
      if (cs.position !== "fixed" && cs.position !== "sticky") continue;
      if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.05) continue;
      const r = el.getBoundingClientRect();
      if (r.width < W * 0.6 || r.height < 1 || r.bottom <= 0 || r.top >= H) continue;
      // Cao gần cả màn thì không phải thanh: vỏ app tự cuộn (`fixed; inset: 0; overflow: auto`) hay lớp nền. Thanh bên trong vỏ
      // vẫn được xét vì vẫn đi tiếp xuống cây con.
      if (r.height >= H * 0.7) continue;
      if (cs.position === "sticky") {
        const [top, bottom] = edges(el);
        const stuckTop = cs.top !== "auto" && Math.abs(r.top - top - parseFloat(cs.top)) <= 1.5;
        const stuckBottom = cs.bottom !== "auto" && Math.abs(bottom - r.bottom - parseFloat(cs.bottom)) <= 1.5;
        if (!stuckTop && !stuckBottom) continue;
      }
      if (alpha(cs.backgroundColor) < 0.05 && cs.backgroundImage === "none" && !(el.textContent ?? "").trim()) continue;
      // Nền trang trí trải hết màn, nằm sau nội dung hoặc không bấm được, không chiếm chỗ đọc.
      if (cs.pointerEvents === "none" || Number(cs.zIndex) < 0) continue;
      if (exempt(el)) continue;
      bars.push({ el, top: Math.max(0, r.top), bottom: Math.min(H, r.bottom), sticky: cs.position === "sticky" });
    }
  };
  walk(document);
  if (!scrolls) bars = bars.filter((b) => !b.sticky);
  window.scrollTo({ top: sy, left: sx, behavior: "instant" });
  // Gộp các đoạn chồng nhau (thanh dính nằm trong thanh dính) để không tính hai lần.
  const spans = bars.map((b) => [b.top, b.bottom] as [number, number]).sort((a, b) => a[0] - b[0]);
  let used = 0;
  let end = -1;
  for (const [t, b] of spans) {
    used += Math.max(0, b - Math.max(t, end));
    end = Math.max(end, b);
  }
  const outer = bars.filter((b) => !bars.some((o) => o !== b && o.el.contains(b.el)));
  return { share: H ? used / H : 0, parts: outer.map((b) => ({ where: label(b.el), height: Math.round(b.bottom - b.top) })) };
}

/** Lời báo của `sticky`, hoặc undefined khi phần dính còn trong mức. */
export function stickyFinding(s: { share: number; parts: Array<{ where: string; height: number }> }, w: number, h: number): string | undefined {
  const limit = h < LOW_HEIGHT ? 0.4 : 0.3;
  if (s.share <= limit + 0.005) return undefined;
  return `stuck bars take ${Math.round(s.share * 100)}% of a ${w}x${h} screen (limit ${limit * 100}%): ${s.parts.map((p) => `${p.where} ${p.height}px`).join(", ")}; unstick some below that height`;
}

/** Địa chỉ manifest của trang. Chạy trong trang. */
export function manifestHref(): string | undefined {
  return document.querySelector<HTMLLinkElement>('link[rel~="manifest"]')?.href || undefined;
}

/** Hướng màn bị khoá trong manifest (WCAG 1.3.4, N02): giá trị `orientation`, hoặc undefined. */
export function lockedOrientation(manifest: string): string | undefined {
  try {
    // Trình duyệt giải mã UTF-8 nên bỏ BOM; JSON.parse thì không (25/11/2026).
    const m = JSON.parse(manifest.replace(/^\uFEFF/, "")) as { orientation?: unknown };
    return typeof m.orientation === "string" && /^(portrait|landscape)/.test(m.orientation) ? m.orientation : undefined;
  } catch {
    return undefined;
  }
}
