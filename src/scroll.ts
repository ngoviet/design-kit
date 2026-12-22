import type { Page } from "playwright-core";

/**
 * Cuộn trong lúc đo (22/12/2026). Trang có `scroll-behavior: smooth` thì mọi lần cuộn không ghi rõ `behavior: "instant"` chạy khoảng nửa giây, kể
 * cả lần trình duyệt tự cuộn khi `focus()`: phép đo đọc vị trí giữa chừng, ảnh lười tải ở cuối trang không bao giờ được nạp. PC1 tắt hiệu
 * ứng của Windows nên không thấy; muốn thấy thì mở trình duyệt với `--enable-smooth-scrolling` (test/check-smooth.test.ts).
 */

/** Stylesheet đè scroll-behavior ở document và mọi open shadow root (constructable nên CSP không chặn). Chạy trong trang, hàm tự chứa. */
function toggleInstant(on: boolean): void {
  const w = window as unknown as { __dkInstant?: CSSStyleSheet };
  if (!w.__dkInstant) {
    w.__dkInstant = new CSSStyleSheet();
    w.__dkInstant.replaceSync("* { scroll-behavior: auto !important; }");
  }
  const sheet = w.__dkInstant;
  const walk = (root: Document | ShadowRoot): void => {
    const rest = root.adoptedStyleSheets.filter((s) => s !== sheet);
    if (on || rest.length !== root.adoptedStyleSheets.length) root.adoptedStyleSheets = on ? [...rest, sheet] : rest;
    for (const el of Array.from(root.querySelectorAll("*"))) if (el.shadowRoot) walk(el.shadowRoot);
  };
  walk(document);
}

/** Mọi lần cuộn từ đây là tức thì. Trên trang còn dùng để đo tiếp thì gọi lại với `false` khi xong. */
export const instantScroll = (page: Page, on = true): Promise<void> => page.evaluate(toggleInstant, on);

/**
 * Cuộn hết trang rồi về đầu, để ảnh `loading=lazy` tải. Vỏ ứng dụng cuộn trong một hộp (`main` cao gần bằng màn) thì cuộn cả hộp đó; hộp
 * thấp hơn nửa màn (danh sách thả xuống, dải mã) thì thôi. Chạy trong trang, hàm tự chứa.
 */
export async function scrollThrough(): Promise<void> {
  const page = document.scrollingElement ?? document.documentElement;
  const boxes: Element[] = [page];
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (el.shadowRoot) walk(el.shadowRoot);
      if (el === document.documentElement || el === document.body || boxes.length > 4) continue;
      if (el.clientHeight >= innerHeight / 2 && el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) boxes.push(el);
    }
  };
  walk(document);
  for (const b of boxes) {
    const step = b === page ? innerHeight : b.clientHeight;
    const H = Math.min(b.scrollHeight, 40_000);
    for (let y = 0; y < H; y += step) {
      b.scrollTo({ top: y, behavior: "instant" });
      await new Promise((ok) => setTimeout(ok, 40));
    }
    b.scrollTo({ top: 0, behavior: "instant" });
  }
}

/** Đưa trang và mọi hộp cuộn cao từ nửa màn (vỏ ứng dụng) tới `top`: thanh dính nằm trong hộp nào thì phải cuộn hộp đó mới thấy nó dính. Hàm tự chứa. */
export function scrollScreens(top: number): void {
  window.scrollTo({ top, behavior: "instant" });
  const walk = (root: Document | ShadowRoot): void => {
    for (const el of Array.from(root.querySelectorAll("*"))) {
      if (el.shadowRoot) walk(el.shadowRoot);
      if (el === document.documentElement || el === document.body) continue;
      if (el.clientHeight >= innerHeight / 2 && el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollTo({ top, behavior: "instant" });
    }
  };
  walk(document);
}
