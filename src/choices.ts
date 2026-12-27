/**
 * Ba phép đo mềm lấy từ các triết lý thiết kế (skills/design-kit/reference/philosophies.md, 26/12/2026). Mỗi hàm chạy trong trang, tự chứa.
 *
 * - `consent-default`: ô đồng ý, nhận quảng cáo, chia sẻ dữ liệu đã bật sẵn lúc mở trang. Nghị định 356/2025/NĐ-CP Điều 6 khoản 3 cấm đặt
 *   mặc định đồng ý.
 * - `label-gap`: nhãn đứng gần ô phía trước hơn (hoặc bằng) ô của chính nó. Người đọc gộp theo khoảng cách (Kubovy 1998), nên hai khoảng
 *   bằng nhau là không biết nhãn thuộc ô nào.
 * - `primary-count`: hơn hai nút tô đậm khác nhau trong một màn. Apple HIG: "one or two per view".
 */
export interface ChoiceHit {
  where: string;
  detail: string;
}

/** Ô đồng ý đã bật ngay lúc mở trang. Ô khoá (cookie bắt buộc) và câu từ chối thì bỏ qua. */
export function probeConsent(): ChoiceHit[] {
  const any = (...list: string[]): RegExp => new RegExp(list.join("|"), "iu");
  const AGREE = any("(?<!không )(?:đồng ý|chấp thuận)", "chia sẻ (?:dữ liệu|thông tin|hồ sơ)", "(?<![a-z])i (?:agree|consent|accept)(?![a-z])", "consent to", "share my (?:data|information)");
  const AD = "khuyến m[ãạ]i|ưu đãi|quảng cáo|tiếp thị|bản tin|tin tức|(?:sản phẩm|hàng|mẫu|chương trình) mới";
  const ADS = any(
    // Trong cùng một cụm: "Nhận tại cửa hàng (ưu đãi 10%)" là nhận hàng, không phải nhận quảng cáo (27/12/2026).
    `(?:nhận|gửi|đăng ký|cho phép)(?:(?! (?:tại|ở|quà|tiền|hàng(?! (?:ngày|tuần|tháng|quý|năm|mới))) )[^.,;:()])*?(?:${AD})`,
    "nhận tin(?! nhắn)(?!\\p{L})",
    "newsletter|mailing list|promotional|special offers|marketing (?:e-?mail|message|communication)|personali[sz]ed ads",
    "(?:e-?mail|text|send|notify) me [^.;:]*?(?<![a-z])(?:news|offers?|deals?|promotions?)(?![a-z])",
  );
  const COOKIE = /cookie/iu;
  const NEEDED = /(?<!không |không thực sự )(?:cần thiết|bắt buộc)|(?<!(?:not |non-?)(?:strictly )?)(?:necessary|essential|required)/iu;
  // Bật sẵn một lời từ chối là đúng. Chỉ xét đầu câu: "Nhận bản tin. Chúng tôi không chia sẻ email của bạn" vẫn là đồng ý.
  const NO = /^(?:(?:tôi|mình|em|i) )?(?:không(?! bắt buộc)|từ chối|đừng|tắt|no|off|never|reject|decline|refuse|do not|don['’]t|opt[ -]out)(?!\p{L})/iu;
  /** Câu trả lời trống nghĩa: phải đọc câu hỏi của nhóm mới biết đang đồng ý gì. */
  const YES_ONLY = /^(?:có|bật|mở|yes|on)$/iu;
  const flat = (s: string | null | undefined): string => (s ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  const all: Element[] = [];
  const walk = (root: Document | ShadowRoot): void => {
    for (const e of root.querySelectorAll("*")) {
      if (e.matches('input[type="checkbox"], input[type="radio"], [role="checkbox"], [role="switch"], [role="radio"]')) all.push(e);
      if (e.shadowRoot) walk(e.shadowRoot);
    }
  };
  walk(document);
  const labelled = (x: Element | null | undefined): string =>
    flat((x?.getAttribute("aria-labelledby") ?? "").split(/\s+/).map((id) => id && (x!.getRootNode() as Document | ShadowRoot).getElementById(id)?.textContent).join(" "));
  const labelsOf = (e: Element): Element[] => (e instanceof HTMLInputElement ? [...(e.labels ?? [])] : []);
  const nameOf = (e: Element): string => flat([e.getAttribute("aria-label"), labelled(e), ...labelsOf(e).map((l) => l.textContent), e instanceof HTMLInputElement ? "" : e.textContent].join(" "));
  const out: ChoiceHit[] = [];
  for (const e of all) {
    const native = e instanceof HTMLInputElement;
    if (!(native ? e.checked : e.getAttribute("aria-checked") === "true")) continue;
    if ((native && e.disabled) || e.getAttribute("aria-disabled") === "true" || e.closest("[data-consent-ok]")) continue;
    // Ô gốc hay bị giấu sau một công tắc vẽ riêng: nhìn thấy nhãn là đủ.
    if (![e, ...labelsOf(e)].some((x) => x.checkVisibility({ opacityProperty: false, visibilityProperty: true }) && x.getBoundingClientRect().width > 0)) continue;
    const name = nameOf(e);
    if (!name || NEEDED.test(name) || NO.test(name)) continue;
    const box = e.closest('fieldset, [role="group"], [role="radiogroup"], dialog, [role="dialog"], section');
    const group = labelled(box) || flat(box?.querySelector("legend, h1, h2, h3, h4")?.textContent ?? box?.getAttribute("aria-label"));
    const bare = YES_ONLY.test(name);
    const about = bare ? group : name;
    // Ô tròn mà cả nhóm không có lời từ chối nào là chọn một trong nhiều cách, không phải xin phép: "Ví MoMo, nhận ưu đãi 20.000đ" hay tiền mặt.
    const kin = native ? (e.type === "radio" ? all.filter((x) => x instanceof HTMLInputElement && x.name === e.name && x.form === e.form) : []) : e.getAttribute("role") === "radio" ? all.filter((x) => x.closest('[role="radiogroup"]') === e.closest('[role="radiogroup"]')) : [];
    const picks = !bare && kin.length > 0 && !kin.some((x) => x !== e && NO.test(nameOf(x)));
    if (NO.test(about) || (!AGREE.test(about) && (picks || !ADS.test(about)) && !COOKIE.test(name) && !COOKIE.test(group))) continue;
    out.push({ where: `"${name.slice(0, 60)}"`, detail: "already on when the page opens: consent is something people give, not something they find given (Vietnam: Decree 356/2025, Art. 6, bans default consent). Start it off, or data-consent-ok when it shows what this person chose before" });
  }
  return out;
}

/** Nhãn xếp trên ô: khoảng tới ô trước phải lớn hơn khoảng tới ô của nó. */
export function probeLabelGap(): ChoiceHit[] {
  type Box = { top: number; bottom: number; left: number; right: number };
  type Mark = Box & { layer: Element | null; px: number; weight: number };
  type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  const SKIP = new Set(["hidden", "checkbox", "radio", "button", "submit", "reset", "image", "range", "color"]);
  const boxOf = (e: Element): Box => e.getBoundingClientRect();
  const seen = (e: Element): boolean => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // Thanh dính, thanh nổi (nút đặt hàng ở đáy màn) trôi qua trên biểu mẫu: không phải thứ đứng trước nhãn. Chỉ so các hộp cùng một lớp.
  const layers = new Map<Element, Element | null>();
  const layerOf = (e: Element): Element | null => {
    const known = layers.get(e);
    if (known !== undefined) return known;
    const up = e.assignedSlot ?? e.parentElement ?? (e.getRootNode() as Partial<ShadowRoot>).host;
    const layer = /^(?:fixed|sticky)$/.test(getComputedStyle(e).position) ? e : up ? layerOf(up) : null;
    layers.set(e, layer);
    return layer;
  };
  const fields: Field[] = [];
  const marks: Mark[] = [];
  type Words = Box & { px: number; weight: number };
  /** Khung chữ trong `root`, kèm cỡ và độ đậm của đoạn chữ đầu tiên. */
  const words = (root: Node, not?: Element): Words | undefined => {
    let b: Words | undefined;
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) {
      if (!n.nodeValue?.trim() || !n.parentElement || not?.contains(n) || !seen(n.parentElement)) continue;
      const r = document.createRange();
      r.selectNodeContents(n);
      for (const c of r.getClientRects()) {
        // Chữ chỉ dành cho trình đọc màn hình nằm trong hộp 1 px.
        if (c.width < 2 || c.height < 2) continue;
        const st = getComputedStyle(n.parentElement);
        b = b
          ? { ...b, top: Math.min(b.top, c.top), bottom: Math.max(b.bottom, c.bottom), left: Math.min(b.left, c.left), right: Math.max(b.right, c.right) }
          : { top: c.top, bottom: c.bottom, left: c.left, right: c.right, px: parseFloat(st.fontSize), weight: Number(st.fontWeight) };
      }
    }
    return b;
  };
  const walk = (root: Document | ShadowRoot): void => {
    // Không kể tiêu đề của nhóm (h1–h6, legend; thẻ `p` to hay đậm hơn nhãn thì bỏ ở dưới): nhãn đứng sát dưới "Địa chỉ giao" là thuộc về nhóm đó,
    // không phải về ô của nhóm trước (27/12/2026).
    for (const e of root.querySelectorAll("input, select, textarea, button, p, small, span, output, [aria-live], label")) {
      if (!seen(e)) continue;
      const field = e.matches("input, select, textarea");
      if (field && SKIP.has((e as HTMLInputElement).type) && (e as HTMLInputElement).type === "hidden") continue;
      if (field && !SKIP.has((e as HTMLInputElement).type)) fields.push(e as Field);
      const t = field || e.localName === "button" ? undefined : words(e);
      const b = field || e.localName === "button" ? boxOf(e) : t;
      if (b && b.right - b.left > 1 && b.bottom - b.top > 1) marks.push({ top: b.top, bottom: b.bottom, left: b.left, right: b.right, layer: layerOf(e), px: t?.px ?? 0, weight: t?.weight ?? 0 });
    }
    for (const e of root.querySelectorAll("*")) if (e.shadowRoot) walk(e.shadowRoot);
  };
  walk(document);
  const over = (a: Box, b: Box): boolean => a.left < b.right - 1 && a.right > b.left + 1;
  const out: ChoiceHit[] = [];
  for (const f of fields) {
    const label = f.labels?.[0];
    if (!label || f.closest("[data-label-ok]")) continue;
    const t = words(label, f);
    const own = boxOf(f);
    // Nhãn nổi nằm trong ô, nhãn bên cạnh, nhãn dưới ô: không phải kiểu xếp trên.
    if (!t || t.bottom > own.top + 1 || !over(t, own)) continue;
    const layer = layerOf(f);
    const near = marks.filter((b) => b.layer === layer && over(b, own));
    const before = fields.filter((x) => x !== f && x.form === f.form && layerOf(x) === layer).map(boxOf).filter((b) => b.bottom <= t.top + 1 && over(b, own)).sort((a, b) => b.bottom - a.bottom)[0];
    if (!before) continue;
    // Tiêu đề viết bằng thẻ thường: to hay đậm hơn nhãn, và đứng gần nhãn hơn gần ô trước (dòng báo lỗi đậm của ô trước thì ngược lại).
    const title = (b: Mark): boolean => (b.px > t.px * 1.05 || b.weight > t.weight) && b.top - before.bottom > t.top - b.bottom;
    const above = near.filter((b) => b.bottom <= t.top + 1 && b.top >= before.top - 1 && !title(b)).reduce((m, b) => Math.max(m, b.bottom), before.bottom);
    const below = near.filter((b) => b.top >= t.bottom - 1 && b.bottom <= own.top + 1).reduce((m, b) => Math.min(m, b.top), own.top);
    const out1 = t.top - above;
    const in1 = below - t.bottom;
    if (in1 < 1 || out1 > in1) continue;
    out.push({ where: `label "${(label.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40)}"`, detail: `${out1.toFixed(0)}px under what comes before it, ${in1.toFixed(0)}px above its own field: people group by distance, so it reads as belonging to the field above. Make the gap between fields at least 1.5 times the gap inside` });
  }
  return out;
}

/** Nhiều nút tô đậm quá chừng này thì không nút nào còn là nút chính. */
const PRIMARY_MAX = 2;

export function primaryFinding(names: string[]): string | undefined {
  if (names.length <= PRIMARY_MAX) return undefined;
  const shown = names.slice(0, 4).map((n) => `"${n}"`).join(", ");
  return `${names.length} different buttons are filled in one screen (${shown}${names.length > 4 ? ", …" : ""}): nobody can tell which one to press. Keep the fill for one or two, give the rest an outline or plain text; data-primary-ok marks a deliberate set`;
}

/**
 * Nút tô đậm khác nhau trong màn đầu, hoặc trong hộp thoại đang mở. Thanh dính, thanh nổi là nơi riêng, tính riêng; trả nơi nhiều nút nhất: "Từ
 * chối" và "Đồng ý" tô đậm như nhau trong thanh cookie là đúng, không cộng vào nút của trang (27/12/2026).
 */
export function probePrimaries(): string[] {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const rgba = (c: string): [number, number, number, number] => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "rgb(0 0 0 / 0)";
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
  };
  const lum = (c: number[]): number => {
    const f = (x: number): number => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
  };
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host ?? null);
  const near = (e: Element, sel: string): Element | null => {
    for (let x: Element | null = e; x; x = up(x)) if (x.matches(sel)) return x;
    return null;
  };
  /** Chữ người ta đọc trên nút. Ô chọn màu, nút chỉ có hình thì rỗng: chúng không tranh nhau với nút chính. */
  const wordsOn = (e: Element): string => {
    if (e instanceof HTMLInputElement) return e.value.trim();
    const it = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    let said = "";
    for (let n = it.nextNode(); n; n = it.nextNode()) {
      const p = n.parentElement!;
      if (n.nodeValue!.trim() && p.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && p.getBoundingClientRect().width > 2) said += n.nodeValue;
    }
    return said.replace(/\s+/g, " ").trim();
  };
  /** Màu nền đang vẽ; nền chuyển màu đặc thì lấy màu trung bình của nó. */
  const paint = (s: CSSStyleDeclaration): [number, number, number, number] => {
    const stops = /url\(/.test(s.backgroundImage) ? [] : (s.backgroundImage.match(/(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/gi) ?? []).map(rgba);
    if (!stops.length || stops.some((c) => c[3] < 0.9)) return rgba(s.backgroundColor);
    const mean = (k: 0 | 1 | 2): number => stops.reduce((sum, c) => sum + c[k], 0) / stops.length;
    return [mean(0), mean(1), mean(2), 1];
  };
  const modal = [...document.querySelectorAll("dialog:modal, [aria-modal='true']")].filter((d) => d.checkVisibility()).at(-1);
  const list: Element[] = [];
  const walk = (root: Document | ShadowRoot | Element): void => {
    for (const e of root.querySelectorAll("*")) {
      if (e.matches("button, a[href], [role='button'], input[type='submit'], input[type='button']")) list.push(e);
      if (e.shadowRoot) walk(e.shadowRoot);
    }
  };
  walk(modal ?? document);
  const places = new Map<Element | null, Map<string, string>>();
  for (const e of list) {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.matches(":disabled, [aria-disabled='true'], [aria-busy='true']")) continue;
    // Chữ trên nút chứ không phải `aria-label`: sáu nút "Thêm" mang tên sáu món cho trình đọc màn hình vẫn là một nút với người nhìn (27/12/2026).
    const name = wordsOn(e);
    if (!name) continue;
    if (near(e, "nav, [role='navigation'], [role='menu'], [role='menubar'], [role='tablist'], [role='toolbar'], [role='listbox'], [role='grid'], [role='radiogroup'], th, [data-primary-ok]")) continue;
    if (e.matches("[aria-pressed='true'], [aria-selected='true'], [aria-checked='true'], [aria-current]:not([aria-current='false']), [aria-expanded='true']")) continue;
    const b = e.getBoundingClientRect();
    if (b.width < 24 || b.height < 20 || b.top >= innerHeight - 8 || b.bottom <= 8 || b.left >= innerWidth || b.right <= 0) continue;
    const fill = paint(getComputedStyle(e));
    if (fill[3] < 0.9) continue;
    let back: number[] | undefined;
    let place: Element | null = null;
    for (let x: Element | null = e; x && !(back && place); x = up(x)) {
      const s = getComputedStyle(x);
      const c = paint(s);
      if (!back && x !== e && c[3] >= 0.9) back = c;
      if (!place && /^(?:fixed|sticky)$/.test(s.position)) place = x;
    }
    back ??= [255, 255, 255];
    const [hi, lo] = [lum(fill), lum(back)].sort((x, y) => y - x) as [number, number];
    if ((hi + 0.05) / (lo + 0.05) < 3) continue;
    // Cùng một nút lặp ở mỗi dòng của danh sách ("Thêm Bánh mì", "Thêm Phở") là một lựa chọn lặp lại, không phải nhiều nút tranh nhau.
    const row = near(e, "li, tr, article, [role='listitem'], [role='row'], [role='option']");
    const key = row && (row.parentElement?.childElementCount ?? 0) > 1 ? `row ${row.localName} ${e.className}` : name.toLowerCase();
    const found = places.get(place) ?? new Map<string, string>();
    places.set(place, found);
    if (!found.has(key)) found.set(key, name.slice(0, 40));
  }
  return [...places.values()].map((m) => [...m.values()]).sort((a, b) => b.length - a.length)[0] ?? [];
}
