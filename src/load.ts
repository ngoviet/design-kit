import type { Browser, BrowserContext, BrowserContextOptions, Page } from "playwright-core";
import { sha } from "./cache.js";
import { probeVisible } from "./probe.js";
import { LATE_MS, type NetWatch, settlePage, watchNetwork } from "./settle.js";

/**
 * Nạp trang. Mọi lần mở trang có đo đều đi qua đây hay `openPage` của check.ts, để không lần nào quên ba điều từng làm cổng nói sai:
 * ghi sổ phụ thuộc của bộ đệm, đợi nội dung đến muộn, và trang trắng thì không phải "đạt".
 */

/**
 * Sổ phụ thuộc của bộ đệm (N7): mỗi URL trên máy chủ cục bộ mà trang nhận, kèm băm của đúng thân phản hồi trang đã nhận ("missing"
 * khi ≥ 400, "unreadable" khi hỏng). Băm lúc nhận chứ không lúc job xong: tệp sửa giữa lượt đo không được đệm sai.
 */
export type DepBook = Map<string, Array<Promise<string>>>;

/** Ghi một tài nguyên của máy chủ cục bộ vào sổ. */
export function addDep(book: DepBook, u: string, h: Promise<string>): void {
  if (/^http:\/\/127\.0\.0\.1:\d+\//.test(u)) book.set(u, [...(book.get(u) ?? []), h]);
}

/**
 * Ghi mọi tài nguyên trang nhận. Gắn trước goto, ở MỌI lần mở trang có đo: CSS chỉ nạp trên màn chạm từng nằm ngoài sổ (25/11/2026),
 * rồi ảnh 2x chỉ nạp ở lượt mật độ (22/12/2026): sửa nó vẫn trúng đệm cũ.
 */
export function watchDeps(page: Page, book: DepBook): void {
  page.on("response", (s) => addDep(book, s.url(), s.status() >= 400 ? Promise.resolve("missing") : s.body().then((b) => sha(b), () => "unreadable")));
  page.on("requestfailed", (q) => addDep(book, q.url(), Promise.resolve("unreadable")));
}

/**
 * Nội dung có thể đến sau khi mạng đã rảnh: card đợi thư viện rồi mới vẽ, trang dựng bằng setTimeout. Đo ngay
 * thì gặp trang trắng và mọi phép đo đều "đạt". Đợi tới khi có chữ hoặc đồ hoạ, tối đa LATE_MS.
 * Trả về số ms tính từ lúc mạng rảnh tới khi nội dung hiện, 0 nếu có sẵn, -1 nếu hết giờ vẫn trắng.
 */
export async function waitForContent(page: Page, idleAt: number): Promise<number> {
  const start = Date.now();
  const seen = async () => {
    const v = await page.evaluate(probeVisible);
    return v.text > 0 || v.media > 0;
  };
  if (await seen()) return 0;
  while (Date.now() - start < LATE_MS) {
    await page.waitForTimeout(250);
    if (await seen()) {
      const at = Date.now() - idleAt;
      // Nội dung vừa tới thường kéo theo font và ảnh: chờ font xong và một nhịp ngắn cho bố cục ổn định.
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.waitForTimeout(500);
      return at;
    }
  }
  return -1;
}

export interface ExtraLoad {
  ctx: BrowserContext;
  page: Page;
  net: NetWatch;
}

/**
 * Một lần nạp phụ (điện thoại, mật độ điểm, máy gập, không hover, TV) trong ngữ cảnh riêng: ghi sổ phụ thuộc, đợi yên, đợi nội dung
 * đến muộn, chạy `measure`, rồi đóng. Trang trắng ở lần nạp này thì ném lỗi: đo trên màn trống thì phép nào cũng "đạt".
 * `mayBeBlank`: phép đo không cần nội dung (thẻ meta viewport) tự lo lấy.
 */
export async function withPage<T>(
  browser: Browser,
  url: string,
  options: BrowserContextOptions,
  deps: DepBook,
  measure: (x: ExtraLoad) => Promise<T>,
): Promise<T> {
  const ctx = await browser.newContext(options);
  try {
    const page = await ctx.newPage();
    const net = watchNetwork(page);
    watchDeps(page, deps);
    const res = await page.goto(url, { waitUntil: "load", timeout: 45_000 });
    if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()} in this load`);
    await settlePage(page, net);
    if ((await waitForContent(page, Date.now())) < 0) throw new Error("the page shows nothing in this load");
    return await measure({ ctx, page, net });
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
