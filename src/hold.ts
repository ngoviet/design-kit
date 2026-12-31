/**
 * Trạng thái sau thao tác phải đứng yên lúc được đo. Thông báo tự ẩn, lời xin xác nhận tự huỷ sau vài giây: máy bận thì phép đo rơi đúng lúc nó
 * đổi (26/12/2026: `nha-minh` xin mở khoá, tự huỷ sau 6 giây, cổng báo tương phản 1,47 của chữ nút mới trên nền nút cũ), máy chậm hơn nữa thì đo
 * một trang đã về như cũ mà vẫn ghi đạt.
 *
 * Hẹn giờ từ một giây trở lên còn đang chờ lúc trạng thái sẵn sàng thì bỏ. Hẹn giờ ngắn hơn (phản hồi của chính thao tác) vẫn chạy, hẹn giờ đặt sau
 * đó cũng vậy. Trạng thái chỉ tới sau một hẹn giờ dài thì tệp steps ghi `wait`.
 *
 * Bỏ ở mọi lượt thì hai thứ không ai thấy (27/12/2026): mã hỏng nằm trong hẹn giờ ("Đang lưu" rồi ném lỗi, người dùng đứng đó mãi), và màn tới sau
 * nó ("Đang gửi" rồi "Đã nhận đơn"). Nên trạng thái có hẹn giờ thì được nạp thêm một lần để chúng chạy thật tới ba giây (`timersPass` trong check.ts),
 * và cổng nói ra khi trang đã sang màn khác hay đã mở trang khác. Lần nạp đó không đo gì khác: gộp với lượt giảm chuyển động thì máy nhanh và máy
 * chậm cho hai kết quả.
 */
import type { Page } from "playwright-core";
import { ENTRANCE_MS, settleAnimations } from "./probe.js";
import { type NetWatch, settleAfterChange, settleThrough } from "./settle.js";
import type { ActionWatch } from "./steps.js";

/** Lời báo của chính thao tác (chuyển cảnh, chờ gõ xong) ngắn hơn thế. */
const HOLD_FROM_MS = 1000;
/** Lượt để hẹn giờ chạy thật ở lại tối đa ngần này. Lời báo tự ẩn thường để lâu hơn. */
const RUN_ON_MS = 3000;

/** Những gì đang hiện: từng dòng chữ, từng hình, nút, ô nhập (`<svg> 1`, `<svg> 2`…), và có tràn ngang không. */
export type View = string[];
type Held = {
  /** Còn bao lâu nữa thì từng hẹn giờ đang chờ chạy. */
  __dkDue?: () => number[];
  /** Có hẹn giờ nào đặt từ lúc `at` mà còn đang chờ không (answer.ts). */
  __dkSince?: (at: number) => boolean;
  /** Bỏ hẹn giờ đang chờ, trả như trên. */
  __dkHold?: () => number[];
  __dkView?: () => View;
  /** Bắt đầu nhìn màn. `again`: đang nhìn rồi thì nhìn lại từ đầu. */
  __dkWatch?: (again: boolean) => void;
  /** Từ thao tác cuối tới lúc thứ sau cùng hiện ra là bao lâu, trong những thứ còn đang hiện mà `old` không có. */
  __dkNews?: (old: View) => number | undefined;
};

/** Gắn bằng addInitScript trước khi trang chạy, để biết trang còn hẹn giờ nào. Hàm tự chứa. */
function rememberTimers(from: number): void {
  const w = window as Held;
  const waiting = new Map<number, { at: number; ms: number; every: boolean }>();
  const every = window.setInterval;
  for (const name of ["setTimeout", "setInterval"] as const) {
    const real = window[name] as (fn: TimerHandler, ms?: number, ...rest: unknown[]) => number;
    (window as unknown as Record<string, unknown>)[name] = (fn: TimerHandler, ms?: number, ...rest: unknown[]): number => {
      const id = real.call(window, fn, ms, ...rest);
      if (Number(ms) >= from) waiting.set(id, { at: performance.now(), ms: Number(ms), every: name === "setInterval" });
      return id;
    };
  }
  // Hai hàm bỏ hẹn giờ dùng chung một dãy số.
  for (const name of ["clearTimeout", "clearInterval"] as const) {
    const real = window[name] as (id?: number) => void;
    (window as unknown as Record<string, unknown>)[name] = (id?: number): void => {
      waiting.delete(Number(id));
      real.call(window, id);
    };
  }
  w.__dkDue = () =>
    [...waiting.values()]
      .map(({ at, ms, every: again }) => {
        const gone = performance.now() - at;
        return again ? ms - (gone % ms) : ms - gone;
      })
      .filter((left) => left > 0);
  w.__dkSince = (at) => [...waiting.values()].some((t) => t.at >= at && (t.every || performance.now() - t.at < t.ms));
  w.__dkHold = () => {
    const due = w.__dkDue!();
    for (const id of [...waiting.keys()]) clearTimeout(id);
    return due;
  };
  // Đếm hình và nút theo từng loại: mã QR thay cho cả một biểu mẫu không thêm chữ nào mà vẫn là màn khác. Con số trong chữ và dấu chấm chạy ở cuối dòng
  // thì bỏ qua: đồng hồ, "Gửi lại mã sau 59 giây", "Đang tải..." đổi luôn mà vẫn là màn đó.
  w.__dkView = () => {
    const said = [document.body?.innerText ?? ""];
    const seen: string[] = [];
    const many = new Map<string, number>();
    const walk = (root: Document | ShadowRoot): void => {
      for (const e of Array.from(root.querySelectorAll("*"))) {
        if (e.matches("img, svg, canvas, video, iframe, button, input, select, textarea") && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
          const n = (many.get(e.localName) ?? 0) + 1;
          many.set(e.localName, n);
          seen.push(`<${e.localName}> ${n}`);
        }
        if (!e.shadowRoot) continue;
        said.push(...Array.from(e.shadowRoot.children, (c) => (c as HTMLElement).innerText ?? ""));
        walk(e.shadowRoot);
      }
    };
    walk(document);
    const { scrollWidth, clientWidth } = document.documentElement;
    if (scrollWidth > clientWidth + 1) seen.push("<overflow>");
    const lines = said.join("\n").replace(/\d+(?:[.,:/]\d+)*/g, "0").split("\n").map((l) => l.trim().replace(/[\s.…|]+$/, ""));
    return [...new Set(lines.filter(Boolean)), ...seen];
  };
  /** Màn trước khi thao tác, và màn ở lần nhìn gần nhất. */
  let first: Set<string> | undefined;
  let last: Set<string> | undefined;
  /** Lúc thao tác cuối tới trang, không phải lúc lệnh bấm trả về: hai mốc có thể cách nhau gần một giây. Tài liệu vừa mở thì đếm từ lúc mở. */
  let acted = 0;
  /** Thứ nào hiện ra lúc nào, kể từ khi bắt đầu nhìn. */
  const came = new Map<string, number>();
  const look = (): void => {
    const now = w.__dkView!();
    for (const x of now) if (last && !last.has(x)) came.set(x, performance.now());
    last = new Set(now);
  };
  w.__dkWatch = (again) => {
    if (last && !again) return;
    last = new Set(w.__dkView!());
    came.clear();
    if (first) return;
    first = last;
    every.call(window, look, 200);
    for (const t of ["pointermove", "pointerdown", "keydown", "input", "change"]) window.addEventListener(t, () => void (acted = performance.now()), true);
  };
  // Chỉ mất đi thì không phải màn mới: lời báo tự ẩn trả về màn đã đo. Màn trước khi thao tác cũng đã đo rồi ("Đã chép" trở lại thành "Chép"). Thứ có
  // sẵn lúc bắt đầu nhìn mà `old` không có (mẹo ngẫu nhiên mỗi lần nạp) thì không phải do hẹn giờ.
  w.__dkNews = (old) => {
    look();
    const had = new Set([...old, ...(first ?? [])]);
    const at = [...last!].filter((x) => came.has(x) && !had.has(x)).map((x) => came.get(x)!);
    return at.length ? Math.max(...at) - acted : undefined;
  };
}

export const installHold = (page: Page): Promise<unknown> => page.addInitScript(rememberTimers, HOLD_FROM_MS);

/**
 * Gọi khi trạng thái đã sẵn sàng: bỏ hẹn giờ. Trả màn sắp được đo khi có cái đáng lẽ chạy trong ba giây tới. Trang vừa chuyển đi thì thôi: tài liệu mới
 * có sổ của nó.
 */
export async function holdState(page: Page, net: NetWatch): Promise<View | undefined> {
  const due = await page.evaluate(() => (window as Held).__dkHold?.() ?? []).catch(() => []);
  // Máy chậm: một hẹn giờ kịp chạy ngay trước khi bị bỏ, và đang gọi dữ liệu.
  if (net.pending()) await settleThrough(page, net);
  if (!due.some((left) => left <= RUN_ON_MS)) return undefined;
  // Hộp thoại đang hiện dần: nút của nó là của màn này, và phép đo cũng đợi nó hiện xong.
  return page
    .evaluate(settleAnimations, ENTRANCE_MS)
    .then(() => page.evaluate(() => (window as Held).__dkView?.()))
    .catch(() => undefined);
}

/** Nhìn màn từ lúc thao tác cuối vừa xong. */
const watchView = (page: Page): Promise<void> => page.evaluate(() => (window as Held).__dkWatch?.(true));
export const viewWatch: ActionWatch = { start: watchView, after: watchView };

/**
 * Để hẹn giờ của trang chạy tới khi không còn cái nào chạy trong RUN_ON_MS, kể cả hẹn giờ nối tiếp và lặp. `held`: màn mà lượt chính đã đo. Trả số mili
 * giây cho bước `wait` khi trang đã sang một màn mà `held` không có, không thì undefined.
 */
export async function runTimers(page: Page, net: NetWatch, held: View): Promise<number | undefined> {
  const t0 = Date.now();
  // Thao tác vừa mở trang khác thì tài liệu mới chưa có ai nhìn.
  await page.evaluate(() => (window as Held).__dkWatch?.(false));
  for (;;) {
    // Hẹn giờ vừa chạy có thể đang gọi dữ liệu hay mở trang khác: hỏi ngay thì màn vẫn là màn cũ.
    await settleAfterChange(page, net);
    const due = (await page.evaluate(() => (window as Held).__dkDue?.() ?? [])).filter((left) => Date.now() - t0 + left <= RUN_ON_MS);
    if (!due.length) break;
    await page.waitForTimeout(Math.min(...due) + 50);
  }
  const ms = await page.evaluate((old) => (window as Held).__dkNews?.(old), held);
  // Tròn trăm, dư một nhịp.
  return ms === undefined ? undefined : Math.ceil(ms / 100 + 2) * 100;
}
