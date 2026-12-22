import type { Page } from "playwright-core";

/**
 * Chờ trang yên theo tín hiệu thật thay cho chờ cố định.
 *
 * Trước 15/11/2026 mỗi lần nạp dùng `waitUntil: "networkidle"` (Playwright: mạng im đủ 500 ms, tài liệu của họ ghi
 * không nên dùng để chờ trang sẵn sàng) cộng 300 ms cố định: 0,8 s trong mỗi 1,05 s của một lượt render là chờ, kể cả
 * với trang tĩnh không gọi mạng lần nào sau `load`. Giờ: nạp tới `load`, đợi font, rồi đợi tới khi không còn yêu cầu
 * dở suốt QUIET_MS. Trang tĩnh mất đúng QUIET_MS; trang còn gọi dữ liệu thì đợi tới khi dữ liệu về.
 * Nội dung đến muộn hơn nữa (dựng bằng setTimeout) vẫn do `waitForContent` trong check.ts lo.
 */
export const QUIET_MS = 200;
/** Mạng không chịu im (luồng sự kiện, long polling, video): hết ngần này thì đo luôn và ghi chú. */
export const QUIET_CAP_MS = 10_000;

/** Phần của Page mà bộ theo dõi cần: tách ra để test bằng EventEmitter, không cần trình duyệt. */
interface RequestEvents {
  on(event: "request" | "requestfinished" | "requestfailed", listener: (request: object) => void): unknown;
}

export interface NetWatch {
  /** Số yêu cầu đã gửi mà chưa xong hay hỏng. */
  inflight(): number;
  /** Như trên, trừ luồng giữ mở đã nhận ra (xem STREAMS): số yêu cầu còn đáng đợi. */
  pending(): number;
  /** Mốc (ms) của yêu cầu gần nhất được gửi, xong hoặc hỏng; 0 nếu chưa có yêu cầu nào. */
  lastActivity(): number;
  /** Đợi tới khi không còn yêu cầu dở suốt `quietMs`. `capped`: hết `capMs` mà mạng vẫn bận. */
  quiet(quietMs?: number, capMs?: number): Promise<{ waited: number; capped: boolean }>;
}

/**
 * Địa chỉ từng giữ kết nối mở tới hết QUIET_CAP_MS (luồng sự kiện, long polling, camera). Mỗi trang có năm lần nạp và chừng ấy lần đổi khổ:
 * lần nào cũng đợi đủ 10 giây cho một kết nối không bao giờ xong thì một trang mất hơn hai phút (22/12/2026). Đợi đủ một lần, các lần sau chỉ
 * cho nó STREAM_MS để gửi dữ liệu đầu tiên.
 */
const STREAMS = new Set<string>();
const STREAM_MS = 2_000;
const addressOf = (q: object): string => {
  const u = (q as { url?: unknown }).url;
  return typeof u === "function" ? String(u.call(q)).replace(/[?#].*$/, "") : "";
};

/** Gắn TRƯỚC `page.goto`, để không sót yêu cầu nào của lần nạp. */
export function watchNetwork(page: RequestEvents): NetWatch {
  /** Yêu cầu dở, kèm mốc gửi. */
  const open = new Map<object, number>();
  let lastActivity = 0;
  const pending = (): number => [...open].filter(([q, at]) => !(STREAMS.has(addressOf(q)) && Date.now() - at >= STREAM_MS)).length;
  const touch = (): void => {
    lastActivity = Date.now();
  };
  page.on("request", (q) => {
    open.set(q, Date.now());
    touch();
  });
  const done = (q: object): void => {
    open.delete(q);
    touch();
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  return {
    inflight: () => open.size,
    pending,
    lastActivity: () => lastActivity,
    async quiet(quietMs = QUIET_MS, capMs = QUIET_CAP_MS) {
      const start = Date.now();
      // Cửa sổ im tính từ lúc gọi: yêu cầu xong ngay trước đó không được tính là "đã im từ lâu".
      lastActivity = Math.max(lastActivity, start);
      for (;;) {
        const now = Date.now();
        if (now - lastActivity >= quietMs && pending() === 0) return { waited: now - start, capped: false };
        if (now - start >= capMs) {
          for (const [q, at] of open) if (now - at >= capMs && addressOf(q)) STREAMS.add(addressOf(q));
          return { waited: now - start, capped: true };
        }
        await new Promise((ok) => setTimeout(ok, 20));
      }
    },
  };
}

/** Hai khung hình: bố cục và kiểu vừa đổi kịp được tính và vẽ. */
export const twoFrames = (page: Page): Promise<void> =>
  page.evaluate(() => new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));

/** Font xong; tệp font không bao giờ trả lời thì thôi đợi sau QUIET_CAP_MS (22/12/2026: `document.fonts.ready` treo cả cổng). false: hết giờ. */
export const fontsReady = (page: Page): Promise<boolean> =>
  page.evaluate((ms) => Promise.race([document.fonts.ready.then(() => true), new Promise<boolean>((ok) => setTimeout(() => ok(false), ms))]), QUIET_CAP_MS);

/**
 * Sau `load` hoặc sau một loạt thao tác: font xong, mạng im, hai khung hình cho bố cục kịp chạy. Script chạy trong
 * hai khung hình đó mà gọi mạng tiếp thì đợi im thêm một lần; trang tĩnh thì không mất thêm gì.
 * Trả `capped` khi mạng không im trước QUIET_CAP_MS.
 */
export async function settlePage(page: Page, net: NetWatch): Promise<{ capped: boolean }> {
  if (!(await fontsReady(page))) return { capped: true };
  const first = await net.quiet();
  if (first.capped) return { capped: true };
  const mark = Date.now();
  await twoFrames(page);
  if (net.pending() === 0 && net.lastActivity() < mark) return { capped: false };
  return { capped: (await net.quiet()).capped };
}

/**
 * Sau khi đổi khổ hay chế độ màu ngay trên trang đang mở (không nạp lại): hai khung hình cho bố cục mới; trang có gọi
 * mạng vì thay đổi đó (ảnh `srcset`, ảnh lười tải vừa lọt vào màn) thì đợi như sau một lần nạp.
 */
export async function settleAfterChange(page: Page, net: NetWatch): Promise<{ capped: boolean }> {
  const mark = Date.now();
  await twoFrames(page);
  if (net.pending() === 0 && net.lastActivity() < mark) return { capped: false };
  return settlePage(page, net);
}

/** Lỗi của Playwright khi tài liệu đang mở bị thay giữa chừng: trang tự chuyển đi, tự nạp lại. */
const LEFT = /context was destroyed|because of a navigation|interrupted by another navigation|cannot find context/i;
export const leftPage = (e: unknown): boolean => LEFT.test((e as Error).message ?? "");

/** Số lần đợi lại khi trang tự chuyển trong lúc đợi: quá ngần này thì nó không định đứng yên. */
export const MOVES_MAX = 3;

/** Như settlePage, nhưng trang chuyển sang tài liệu khác trong lúc đợi (thao tác bấm một liên kết, gửi form) thì đợi tài liệu mới. */
export async function settleThrough(page: Page, net: NetWatch): Promise<{ capped: boolean }> {
  for (let i = 0; ; i++) {
    try {
      return await settlePage(page, net);
    } catch (e) {
      if (i >= MOVES_MAX || !leftPage(e)) throw e;
      await page.waitForLoadState("load", { timeout: 45_000 });
    }
  }
}

/** Nội dung có thể đến sau khi mạng đã rảnh (card đợi thư viện rồi mới vẽ): đợi tối đa ngần này trước khi coi là trắng. */
export const LATE_MS = 5_000;
