/**
 * Phép đo `view-title` (mềm, 01/01/2027): bấm xong trang sang màn mới mà tiêu đề của màn đó nằm khuất. Người dùng rơi vào giữa màn, không biết đơn đã
 * gửi hay chưa. Tìm ra ở cả 5 trang đăng ký dựng thử: trang có cuộn lên đầu, rồi gọi `history.go(-n)`, và trình duyệt đặt lại chỗ cuộn cũ đè lên.
 * Chữ vẫn có trong DOM và "đang hiện", nên `expect` và mọi phép đo khác đều đạt.
 *
 * Hai dấu hiệu, cái nào cũng cần tiêu đề chưa có lúc bấm (con số trong chữ không tính: "Còn 5 phiếu" thành "Còn 4 phiếu" vẫn là màn cũ):
 * - Trang đưa focus tới tiêu đề đó, hay tới khối chứa nó, mà dòng đầu của nó nằm ngoài khung nhìn.
 * - Trang không dời focus đi đâu, đúng một tiêu đề cũ mất và đúng một tiêu đề mới thay, phần quanh nó hầu hết là chữ mới, và nó nằm phía trên.
 *
 * Trang đưa focus tới ô sai đầu tiên, tới nút hay lời báo đang thấy thì đã dẫn người dùng rồi: im. Tiêu đề giấu cho trình đọc màn hình cũng im.
 * Chưa đo: tiêu đề nằm dưới thanh dính; màn đổi mà không có tiêu đề. Miễn: `data-view-ok="lý do"` trên tiêu đề hay tổ tiên.
 */
import type { Page } from "playwright-core";
import { installKeyLib, type KeyLib } from "./keyboard.js";
import { type ActionWatch, describeAction, lastPress, type StepAction } from "./steps.js";

export interface ArrivalFinding {
  check: "view-title";
  where: string;
  detail: string;
}

/** Trang cuộn mượt tới tiêu đề mất chừng nửa giây, có trang còn đợi chuyển cảnh xong mới cuộn: chỗ nằm phải đứng yên ngần này mới tính. */
const STILL_MS = 600;
/** Quá ngần này mà còn trôi thì không kết luận. */
const CAP_MS = 4000;

interface Arrival {
  /** Cú nhấn đã tới trang. */
  pressed: boolean;
  /**
   * Phần tử giữ focus lúc `click`, hay lúc phím nhấn xuống: trình duyệt đã tự đưa focus vào thứ vừa nhấn, nên focus ở chỗ khác sau đó là do trang. Không
   * nghe `focusin`: nó không ra khỏi shadow root khi focus đi giữa hai phần tử của cùng một root.
   */
  active: Element | null;
  heads: Array<{ el: Element; key: string; level: number }>;
  lines: Set<string>;
  /** Lịch sử lùi hay tiến sau cú nhấn: trình duyệt đặt lại chỗ cuộn cũ. */
  popped: boolean;
  /** Mỗi hộp đã cuộn mấy lần sau cú nhấn. Chỉ hỏi chỗ nằm theo nhịp thì trang nhích qua nhích lại đúng nhịp đó trông như đứng yên. */
  moves: Map<EventTarget, number>;
}
interface ArrivalLib {
  heads(): Arrival["heads"];
  lines(root?: Element): string[];
}
type Watching = { __dkKeys: KeyLib; __dkArrivalLib?: ArrivalLib; __dkArrival?: Arrival };

/** Cần `installKeyLib`. Hàm tự chứa. */
function installArrival(): void {
  const w = window as unknown as Watching;
  if (w.__dkArrivalLib) return;
  const K = w.__dkKeys;
  const plain = (s: string): string => s.normalize("NFC").replace(/\d+(?:[.,:/]\d+)*/g, "0").replace(/\s+/g, " ").trim();
  // Không xét độ mờ: tiêu đề đang hiện dần lúc bấm là tiêu đề đã có.
  const on = (e: Element): boolean => e.checkVisibility({ visibilityProperty: true });
  w.__dkArrivalLib = {
    heads: () =>
      K.all()
        .filter((e) => e.matches("h1, h2, h3, h4, h5, h6, [role=heading]") && on(e))
        .map((el) => ({ el, key: plain(el.textContent ?? ""), level: Number(el.getAttribute("aria-level") ?? /^H(\d)$/.exec(el.tagName)?.[1] ?? 2) }))
        .filter((h) => h.key),
    lines: (root) =>
      K.all()
        .filter((e) => !/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(e.tagName) && (!root || K.inside(root, e)) && on(e))
        .map((e) => plain(Array.from(e.childNodes, (c) => (c.nodeType === Node.TEXT_NODE ? c.nodeValue! : " ")).join("")))
        .filter((s) => /\p{L}/u.test(s)),
  };
}

/** Đợi cú nhấn sắp tới, ghi lại màn đang có đúng lúc nó tới, rồi nghe xem trang dời focus đi đâu. Hàm tự chứa. */
function watchArrival(kind: "pointerdown" | "keydown"): void {
  const w = window as unknown as Watching;
  const rec: Arrival = { pressed: false, active: null, heads: [], lines: new Set(), popped: false, moves: new Map() };
  w.__dkArrival = rec;
  addEventListener(kind, () => {
    if (rec.pressed) return;
    rec.pressed = true;
    rec.active = w.__dkKeys.active();
    rec.heads = w.__dkArrivalLib!.heads();
    rec.lines = new Set(w.__dkArrivalLib!.lines());
  }, true);
  let clicked = kind === "keydown";
  addEventListener("click", () => {
    if (clicked || !rec.pressed) return;
    clicked = true;
    rec.active = w.__dkKeys.active();
  }, true);
  addEventListener("popstate", () => void (rec.popped ||= rec.pressed), true);
  addEventListener("scroll", (e) => void (rec.pressed && e.target && rec.moves.set(e.target, (rec.moves.get(e.target) ?? 0) + 1)), true);
}

/** Tiêu đề của màn mới đang khuất. `at`: chỗ nằm, để biết trang đã đứng yên chưa. */
type Hidden = { where: string; side: "above" | "below"; led: boolean; popped: boolean; at: string };

/** Hàm tự chứa. undefined: trang đã mở tài liệu khác, không sang màn mới, hay tiêu đề đang thấy. */
function readArrival(): Hidden | undefined {
  const w = window as unknown as Watching;
  const rec = w.__dkArrival;
  const K = w.__dkKeys;
  const L = w.__dkArrivalLib;
  if (!rec?.pressed || !K || !L) return undefined;
  const had = new Set(rec.heads.map((h) => h.key));
  const now = L.heads();
  const fresh = now.filter((h) => !had.has(h.key));

  /** Dòng đầu của tiêu đề nằm ngoài khung nhìn, hay ngoài hộp cuộn chứa nó, về phía nào. */
  const hidden = (e: Element): { side: "above" | "below"; y: number } | undefined => {
    const box = e.getBoundingClientRect();
    const words = document.createRange();
    words.selectNodeContents(e);
    const line = Array.from(words.getClientRects()).find((r) => r.width > 1 && r.height > 1) ?? box;
    const y = (line.top + line.bottom) / 2;
    let top = 0;
    let bottom = innerHeight;
    let scrolled = scrollY;
    let fixed = getComputedStyle(e).position === "fixed";
    for (let a = K.up(e); a && !fixed && a !== document.body && a !== document.documentElement; a = K.up(a)) {
      const cs = getComputedStyle(a);
      scrolled += a.scrollTop;
      if (cs.overflowY !== "visible") {
        const r = a.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) return undefined;
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
      }
      fixed = cs.position === "fixed";
    }
    // Giấu có chủ ý, chỉ cho trình đọc màn hình: bóp còn 1 px, hay đẩy hẳn ra ngoài chỗ cuộn tới được.
    if (box.width <= 1 || box.height <= 1 || box.right <= 0 || box.left >= innerWidth || box.bottom + scrolled <= 0) return undefined;
    return y < top ? { side: "above", y } : y > bottom ? { side: "below", y } : undefined;
  };
  const tell = (e: Element, led: boolean, sides: string[]): Hidden | undefined => {
    for (let a: Element | null = e; a; a = K.up(a)) if (a.hasAttribute("data-view-ok")) return undefined;
    const h = hidden(e);
    if (!h || !sides.includes(h.side)) return undefined;
    // Chỉ đếm hộp có chứa tiêu đề: khung nhật ký tự cuộn ở chỗ khác không làm trang "còn trôi".
    let moves = rec.moves.get(document) ?? 0;
    for (let a = K.up(e); a; a = K.up(a)) moves += rec.moves.get(a) ?? 0;
    return { where: K.label(e), side: h.side, led, popped: rec.popped, at: `${Math.round(h.y)} ${Math.round(scrollY)} ${moves}` };
  };

  const a = K.active();
  if (a && a !== rec.active) {
    // Ô sai đầu tiên, nút của lời báo không chứa tiêu đề nào: trang đã đưa người dùng tới việc phải làm.
    const title = fresh.find((h) => h.el === a) ?? fresh.find((h) => K.inside(a, h.el));
    return title && tell(title.el, true, ["above", "below"]);
  }

  // Trang không dời focus: chỉ nói khi chắc là đã sang màn khác.
  const ASIDE = "dialog, [role=dialog], [role=alertdialog], [popover], aside, nav, [aria-live]:not([aria-live=off]), [role=status], [role=alert], [role=log]";
  const main = (e: Element): boolean => {
    for (let x: Element | null = e; x; x = K.up(x)) if (x.matches(ASIDE)) return false;
    return true;
  };
  const left = new Set(now.map((h) => h.key));
  const gone = rec.heads.filter((h) => !left.has(h.key) && (!h.el.isConnected || main(h.el)));
  const top = (list: Arrival["heads"]): Arrival["heads"] => list.filter((h) => h.level === Math.min(...list.map((x) => x.level)));
  const [was, is] = [top(gone), top(fresh.filter((h) => main(h.el)))];
  if (was.length !== 1 || is.length !== 1) return undefined;
  const title = is[0]!.el;
  for (let box = K.up(title); box && box !== document.documentElement; box = K.up(box)) {
    const lines = L.lines(box).filter((s) => s !== is[0]!.key);
    if (lines.length < 3) continue;
    return lines.filter((s) => rec.lines.has(s)).length * 2 < lines.length ? tell(title, false, ["above"]) : undefined;
  }
  return undefined;
}

/**
 * Móc cho `runActions`, và câu hỏi sau khi trang đã yên: gọi trước mọi phép đo có cuộn trang. Chỉ xét cú bấm hay phím cuối, và chỉ khi sau nó không còn
 * thao tác nào: điền hay tích một ô thì Playwright tự cuộn tới ô đó, chỗ cuộn không còn là của trang. Ném lỗi khi không đo được.
 */
export function arrivalWatch(actions: StepAction[]): { watch: ActionWatch; findings: (page: Page) => Promise<ArrivalFinding[]> } {
  const pressed = lastPress(actions);
  let armed = false;
  return {
    watch: {
      async before(page, action) {
        if (action !== pressed) return;
        await page.evaluate(installKeyLib);
        await page.evaluate(installArrival);
        await page.evaluate(watchArrival, action.click !== undefined ? "pointerdown" as const : "keydown" as const);
        armed = true;
      },
    },
    async findings(page) {
      if (!pressed) return [];
      if (!armed) throw new Error("the page could not be watched before the last step");
      const t0 = Date.now();
      let since = t0;
      let last: string | undefined;
      for (;;) {
        const h = await page.evaluate(readArrival);
        if (!h) return [];
        const now = Date.now();
        if (h.at !== last) [last, since] = [h.at, now];
        else if (now - since >= STILL_MS) {
          const why = h.popped
            ? "The browser put an old scroll position back when the history moved (history.go() or Back): set history.scrollRestoration = \"manual\" when the page loads (not right before go()), then scroll"
            : h.led ? "focus({preventScroll: true}) leaves the page where it was: scroll the heading into view as well" : "A view swapped in place keeps the old scroll position: scroll to the heading and move focus to it";
          return [{
            check: "view-title",
            where: h.where,
            detail: `${describeAction(pressed)} opens a new view${h.led ? " and moves focus to this heading" : ""}, but the heading is out of sight ${h.side} the screen, so people do not see where they are. ${why}, or data-view-ok="<why>"`,
          }];
        }
        if (now - t0 >= CAP_MS) throw new Error("the page was still scrolling after the last step");
        await page.waitForTimeout(100);
      }
    },
  };
}
