/**
 * Thao tác cuối của một trạng thái có làm trang đổi gì không. Nút hỏng thì trạng thái "sau khi bấm" chính là trang lúc chưa bấm, và cổng đo nó
 * thêm một lần rồi ghi đạt (31/12/2026: nút Gửi không có mã nghe, trạng thái `xong` vẫn "pass").
 *
 * So trang ngay lúc chuột hay phím vừa nhấn xuống (trước mọi mã nghe của trang, sau khi con trỏ đã tới) với trang lúc đã yên: phần tử, thuộc tính, chữ,
 * giá trị ô nhập, thứ đang hiện, chỗ cuộn, focus. Chỉ kết luận khi chắc:
 * - Trình duyệt trả lời thay trang (hộp chọn tệp, in, chép, tiếng, bóng báo ô bắt buộc, thư, điện thoại, thẻ mới): không phải nút hỏng.
 * - Có chữ hiện ra rồi mất: trang đã trả lời.
 * - Yêu cầu gửi đi sau cú bấm mà máy chủ chưa trả lời gì: máy chủ chậm, không phải nút hỏng. Luồng mở sẵn từ trước thì không tính.
 * - Cú bấm vừa đặt một hẹn giờ từ một giây: `timersPass` nói (hold.ts).
 * - Có canvas, iframe, thành phần đóng kín đang hiện: thay đổi có thể ở trong đó, không nhìn thấy được.
 */
import type { Page } from "playwright-core";
import type { NetWatch } from "./settle.js";
import { type ActionWatch, describeAction, type StepAction } from "./steps.js";

/** Hẹn giờ ngắn hơn một giây là phản hồi của chính thao tác (hold.ts): đợi qua chúng rồi mới nói là không có gì đổi. */
const ANSWER_MS = 1500;

type Look = { same: string; path: string; blind: boolean };
type Press = { at: number; before: string; active: Element | null; target: Element | null; done: boolean; ripple: boolean };
type Answering = { __dkAnswerLook?: () => Look; __dkPress?: Press; __dkSince?: (at: number) => boolean; __dkClosed?: WeakSet<Element> };

/** Đặt `__dkAnswerLook` (`__dkLook` là của emulate.ts): băm mọi thứ người dùng thấy hay máy đọc được trên trang. Hàm tự chứa. */
function installLook(): void {
  const w = window as Answering;
  if (w.__dkAnswerLook) return;
  w.__dkAnswerLook = () => {
    // Hai băm 32 bit chạy song song: trang chục nghìn phần tử mà không phải giữ một chuỗi dài.
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    const put = (s: string): void => {
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        h1 = Math.imul(h1 ^ c, 2654435761);
        h2 = Math.imul(h2 ^ c, 1597334677);
      }
      h1 = Math.imul(h1 ^ 0x1f, 2654435761);
      h2 = Math.imul(h2 ^ 0x1f, 1597334677);
    };
    let blind = false;
    const sheets = (root: Document | ShadowRoot): void => {
      for (const s of [...Array.from(root.styleSheets), ...(root.adoptedStyleSheets ?? [])]) {
        let n = -1;
        try {
          n = s.cssRules.length;
        } catch {
          /* tệp CSS ở tên miền khác */
        }
        put(`css ${s.disabled} ${n}`);
      }
    };
    const walk = (e: Element): void => {
      if (/^(SCRIPT|NOSCRIPT|TEMPLATE)$/.test(e.tagName)) return;
      const shown = e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      put(`${e.tagName} ${shown}`);
      for (const a of Array.from(e.attributes)) put(`${a.name}=${a.value}`);
      if (e.scrollTop || e.scrollLeft) put(`scroll ${Math.round(e.scrollTop / 4)} ${Math.round(e.scrollLeft / 4)}`);
      if (e instanceof HTMLInputElement) put(`${e.value}|${e.checked}|${e.indeterminate}|${e.files?.length ?? 0}`);
      else if (e instanceof HTMLTextAreaElement) put(e.value);
      else if (e instanceof HTMLSelectElement) put(Array.from(e.selectedOptions, (o) => o.index).join());
      else if (e instanceof HTMLMediaElement) put(`${e.paused} ${e.muted} ${e.volume} ${e.currentSrc}`);
      else if (e instanceof HTMLDialogElement) put(String(e.matches(":modal")));
      if (e.hasAttribute("popover")) put(String(e.matches(":popover-open")));
      if (shown && !blind) {
        const r = e.matches("canvas, iframe, object, embed") || (e.tagName.includes("-") && !e.shadowRoot && (w.__dkClosed?.has(e) || !e.childNodes.length)) ? e.getBoundingClientRect() : undefined;
        blind = !!r && r.width > 1 && r.height > 1;
      }
      if (e.shadowRoot) {
        sheets(e.shadowRoot);
        for (const c of Array.from(e.shadowRoot.childNodes)) node(c);
      }
      for (const c of Array.from(e.childNodes)) node(c);
    };
    const node = (n: Node): void => {
      if (n instanceof Element) walk(n);
      else if (n.nodeType === Node.TEXT_NODE && n.nodeValue!.trim()) put(n.nodeValue!);
    };
    for (const a of Array.from(document.documentElement.attributes)) put(`${a.name}=${a.value}`);
    put(document.title);
    sheets(document);
    if (document.body) walk(document.body);
    // Neo (#gui) không tính: liên kết trỏ vào chỗ không có cũng đổi địa chỉ. Neo có thật thì trang cuộn, hoặc `:target` làm hiện ra thứ gì đó.
    put(`${Math.round(scrollX / 4)} ${Math.round(scrollY / 4)} ${!!document.fullscreenElement}`);
    return { same: `${h1 >>> 0}.${h2 >>> 0}`, path: location.origin + location.pathname, blind };
  };
}

/** Đợi cú nhấn sắp tới, chụp trang đúng lúc nó tới, và nghe xem có ai trả lời. Cần `installLook`. Hàm tự chứa. */
function waitForPress(kind: "pointerdown" | "keydown"): void {
  const w = window as Answering;
  const rec: Press = { at: -1, before: "", active: null, target: null, done: false, ripple: false };
  w.__dkPress = rec;
  const deep = (): Element | null => {
    let a = document.activeElement;
    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    return a;
  };
  const onPress = (e: Event): void => {
    if (rec.at >= 0) return;
    rec.target = (e.composedPath().find((n) => n instanceof Element) as Element | undefined) ?? null;
    rec.active = deep();
    // Bấm lại thứ đang chọn thì đứng yên là đúng.
    if (rec.target?.closest('[aria-selected="true"], [aria-current]:not([aria-current="false"]), [role="radio"][aria-checked="true"], [role="menuitemradio"][aria-checked="true"]')) rec.done = true;
    const radio = rec.target?.closest("label")?.control ?? rec.target;
    if (radio instanceof HTMLInputElement && radio.type === "radio" && radio.checked) rec.done = true;
    rec.before = `${location.origin}${location.pathname}${location.search} ${w.__dkAnswerLook!().same}`;
    rec.at = performance.now();
  };
  addEventListener(kind, onPress, true);
  const yes = (): void => void (rec.at >= 0 && (rec.done = true));
  // Ô bắt buộc còn trống: trình duyệt hiện bóng báo, DOM không đổi gì.
  addEventListener("invalid", yes, true);
  addEventListener("click", (e) => {
    for (const n of e.composedPath()) {
      if (!(n instanceof Element)) continue;
      if (n instanceof HTMLAnchorElement && n.hasAttribute("href")) {
        const to = n.getAttribute("href")!;
        let id = to.slice(1);
        try {
          id = decodeURIComponent(id);
        } catch {
          /* "%" viết sai trong neo */
        }
        if (n.hasAttribute("download") || (n.target && !/^_(self|top|parent)$/i.test(n.target)) || !/^(https?|file|javascript|blob|data):$/.test(n.protocol)) yes();
        else if (to.length > 1 && to.startsWith("#") && (document.getElementById(id) || document.getElementsByName(id).length)) yes();
      }
      if (n.matches("select, input[type=file], input[type=date], input[type=time], input[type=month], input[type=week], input[type=datetime-local], input[type=color], video[controls], audio[controls]")) yes();
    }
  }, true);
  // Có chữ hiện ra, dù sau đó mất: trang đã trả lời.
  const seen = new MutationObserver((list) => {
    for (const m of list) {
      // Gợn sóng: một thẻ không chữ thêm vào chính nút vừa bấm, lát sau gỡ đi.
      if (m.addedNodes.length && rec.target?.contains(m.target)) rec.ripple = true;
      if (m.type === "characterData" ? m.target.nodeValue?.trim() : Array.from(m.addedNodes).some((n) => !(n instanceof Element && n.matches("script, style, link, template")) && n.textContent?.trim())) yes();
    }
  });
  const roots = (root: Document | ShadowRoot): void => {
    seen.observe(root === document ? document.documentElement : root, { childList: true, characterData: true, subtree: true });
    for (const e of Array.from(root.querySelectorAll("*"))) if (e.shadowRoot) roots(e.shadowRoot);
  };
  roots(document);
  // Việc trình duyệt làm thay trang, không để lại dấu trong DOM.
  const heard = (o: unknown, names: string[], when: (self: unknown) => boolean = () => true): void => {
    for (const name of names) {
      const host = o as Record<string, unknown> | undefined;
      const real = host?.[name];
      if (typeof real !== "function") continue;
      try {
        host![name] = function (this: unknown, ...rest: unknown[]): unknown {
          if (when(this)) yes();
          return (real as (...a: unknown[]) => unknown).apply(this, rest);
        };
      } catch {
        /* thuộc tính chỉ đọc */
      }
    }
  };
  heard(window, ["alert", "confirm", "prompt", "print", "open", "showOpenFilePicker", "showSaveFilePicker", "showDirectoryPicker"]);
  heard(navigator, ["share"]);
  heard(navigator.clipboard, ["write", "writeText", "read", "readText"]);
  heard(navigator.geolocation, ["getCurrentPosition", "watchPosition"]);
  heard(navigator.mediaDevices, ["getUserMedia", "getDisplayMedia"]);
  heard(navigator.credentials, ["get", "create"]);
  heard(window.Notification, ["requestPermission"]);
  heard(window.speechSynthesis, ["speak"]);
  heard(document, ["execCommand"]);
  heard(HTMLMediaElement.prototype, ["play"]);
  heard(window.AudioScheduledSourceNode?.prototype, ["start"]);
  heard(HTMLInputElement.prototype, ["showPicker"]);
  heard(HTMLSelectElement.prototype, ["showPicker"]);
  heard(HTMLElement.prototype, ["click"], (x) => x instanceof Element && x.matches("input[type=file], a[href]"));
  // Rung cả thẻ khi sai mã là trả lời; gợn sóng trong chính nút vừa bấm thì nút nào cũng có.
  heard(Element.prototype, ["animate"], (x) => x instanceof Element && !rec.target?.contains(x) && !(x.contains(rec.target) && x.matches("button, a, [role=button]")));
}

/** `silent`: trang y như lúc nhấn. `ripple`: chỗ khác có thể chỉ là gợn sóng trong nút, đợi nó tan. `later`: còn hẹn giờ dài. */
type Reading = { fresh: true } | { fresh: false; silent: boolean; ripple: boolean; later: boolean; ms: number };

/** Trang đã trả lời cú nhấn chưa. `fresh`: tài liệu này không phải tài liệu đã nhận cú nhấn. Hàm tự chứa. */
function readPress(): Reading {
  const w = window as Answering;
  const rec = w.__dkPress;
  if (!rec || !w.__dkAnswerLook) return { fresh: true };
  // Cú nhấn không tới trang (nằm trong khung con): không biết gì để nói.
  if (rec.at < 0 || rec.done) return { fresh: false, silent: false, ripple: false, later: false, ms: 0 };
  let a = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  // Bấm nút thì focus về chính nút, hay rời ô đang gõ: nút hỏng cũng thế.
  const moved = !!a && a !== rec.active && a !== document.body && !!rec.target && !a.contains(rec.target) && !rec.target.contains(a) && rec.target.closest("label")?.control !== a;
  const now = w.__dkAnswerLook();
  return {
    fresh: false,
    silent: !moved && !now.blind && rec.before === `${location.origin}${location.pathname}${location.search} ${now.same}`,
    ripple: rec.ripple && !moved,
    later: w.__dkSince?.(rec.at) ?? false,
    ms: performance.now() - rec.at,
  };
}

const WAYS = 'Make the control answer, end the steps on something that changes the page, or keep this state to the sizes where it does ("viewports")';

/**
 * Móc cho `runActions` và câu hỏi sau cùng. `verdict` trả câu báo lỗi khi thao tác bấm cuối không làm trang đổi gì, và phải được gọi khi trang đã yên mà
 * hẹn giờ của trang chưa bị bỏ (hold.ts). Trạng thái không bấm gì, hay còn điền, chọn, rê sau cú bấm cuối: không xét.
 */
export function answerWatch(actions: StepAction[]): { watch: ActionWatch; verdict: (page: Page, net: NetWatch) => Promise<string | undefined> } {
  const last = actions.findLastIndex((a) => a.click !== undefined || a.press !== undefined);
  const pressed = last < 0 || actions.slice(last + 1).some((a) => a.wait === undefined && a.expect === undefined) ? undefined : actions[last]!;
  let start: Look | undefined;
  let armed = 0;
  return {
    watch: {
      async start(page) {
        if (!pressed) return;
        await page.evaluate(installLook);
        start = await page.evaluate(() => (window as Answering).__dkAnswerLook!());
      },
      async before(page, action) {
        if (action !== pressed) return;
        await page.evaluate(installLook);
        await page.evaluate(waitForPress, action.click !== undefined ? "pointerdown" as const : "keydown" as const);
        armed = Date.now();
      },
    },
    async verdict(page, net) {
      if (!pressed || !armed) return undefined;
      const what = describeAction(pressed);
      try {
        for (;;) {
          const now = await page.evaluate(readPress);
          if (now.fresh) {
            await page.evaluate(installLook);
            const look = await page.evaluate(() => (window as Answering).__dkAnswerLook!());
            // Biểu mẫu không ai nghe thì trình duyệt gửi nó về chính trang này: trang nạp lại, ô nào cũng trống như lúc đầu.
            if (look.blind || look.path !== start?.path || look.same !== start.same) return undefined;
            return `${what} only loaded the page again, as it was before the steps (a form nothing handles?): this state is the first view measured twice. ${WAYS}`;
          }
          if ((!now.silent && !now.ripple) || now.later || net.unansweredSince(armed)) return undefined;
          if (now.ms >= ANSWER_MS) return !now.silent ? undefined : `the page looks the same after ${what} as before it: this state is the earlier view measured twice. ${WAYS}`;
          await page.waitForTimeout(100);
        }
      } catch {
        return undefined; // trang vừa đi: việc khác nói
      }
    },
  };
}
