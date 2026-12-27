import type { Browser, BrowserContext, BrowserContextOptions } from "playwright-core";

/**
 * Cổng không được đứng im mãi. Lệnh chạy trong trang (`page.evaluate`, bấm phím, CDP) không có hạn: trang mắc trong một script chạy mãi thì lệnh đợi mãi, và
 * cả lượt chỉ in ở cuối nên người gọi không thấy gì (27/12/2026: `for (;;) {}` sau một lần bấm là `check` không bao giờ xong).
 *
 * Đo một trang là một chuỗi lệnh nối nhau, nên chỉ cần canh lúc nó im: không lệnh nào tới trang hay trả lời suốt ngần này thì thôi đợi. Lệnh lâu nhất khi đo
 * các khối trên bốn nhân mất 3 giây. Phải dài hơn hạn của lệnh có hạn dài nhất: mở trang, 45 giây (load.ts).
 */
export const SILENT_MS = 60_000;
/** Lệnh lâu, và lệnh chạy dày nhất: thấy chúng là biết trang còn trả lời. */
const CALLS = ["evaluate", "goto", "reload", "waitForLoadState", "waitForTimeout"];
/** Đã đóng mọi trang mà việc đo chưa dừng: tắt cả trình duyệt. */
const CLOSE_MS = 20_000;
/** Playwright giết trình duyệt không chịu tắt sau 30 giây. */
const KILL_MS = 40_000;

export class SilentError extends Error {}

/** `p`, hay `late` khi quá `ms`. Xong sớm thì gỡ hẹn giờ: để lại nó thì lệnh in kết quả rồi vẫn đứng thêm chừng đó. */
export async function within<T, L>(p: Promise<T>, ms: number, late: L): Promise<T | L> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p, new Promise<L>((ok) => (timer = setTimeout(() => ok(late), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

export interface Watch {
  /** Trình duyệt đưa cho việc đo: trang mở qua nó thì được canh. */
  over(browser: Browser): Browser;
  /** Đợi một việc ở ngoài trang, tự có hạn của nó (engine): trong lúc đó trang im là bình thường. */
  aside<T>(p: Promise<T>): Promise<T>;
  /** Việc đo đã bị bỏ: việc ở ngoài trang cũng thôi. */
  stop: AbortSignal;
}

/** Chạy `work`. Nó im quá `ms` thì đóng mọi thứ nó đã mở, rồi ném SilentError; việc sau vẫn chạy được. */
export async function untilSilent(work: (w: Watch) => Promise<void>, ms = SILENT_MS): Promise<void> {
  const open = new Set<BrowserContext>();
  const browsers = new Set<Browser>();
  let last = Date.now();
  let outside = 0;
  const dropped = new AbortController();
  const beat = (): void => void (last = Date.now());
  const aside = async <T>(p: Promise<T>): Promise<T> => {
    outside++;
    try {
      return await p;
    } finally {
      outside--;
      beat();
    }
  };
  const over = (browser: Browser): Browser => {
    browsers.add(browser);
    const newContext = async (o?: BrowserContextOptions): Promise<BrowserContext> => {
      // Lượt phụ sau của cùng trang: mỗi lượt lại đợi hết ngần ấy thì một trang mất hàng chục phút.
      if (dropped.signal.aborted) throw new SilentError("no answer");
      beat();
      const ctx = await browser.newContext(o);
      beat();
      if (dropped.signal.aborted) await ctx.close().catch(() => undefined);
      open.add(ctx);
      ctx.on("close", () => open.delete(ctx));
      ctx.on("page", (page) => {
        const calls = page as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
        for (const k of CALLS) {
          const real = calls[k]!.bind(page);
          calls[k] = (...a) => {
            beat();
            return real(...a).finally(beat);
          };
        }
      });
      return ctx;
    };
    return { newContext, isConnected: () => browser.isConnected() } as Pick<Browser, "newContext" | "isConnected"> as Browser;
  };
  const job = work({ over, aside, stop: dropped.signal });
  const ended = job.then(() => true, () => true);
  for (let left = ms; !(await within(ended, left, false)); left = last + ms - Date.now()) {
    if (outside) beat();
    if (Date.now() - last < ms) continue;
    dropped.abort();
    // Trang đóng thì lệnh nào còn chờ nó cũng báo lỗi, và việc đo tự đi tới cuối.
    for (const ctx of open) void ctx.close().catch(() => undefined);
    if (!(await within(ended, CLOSE_MS, false))) {
      for (const b of browsers) void b.close().catch(() => undefined);
      await within(ended, KILL_MS, false);
    }
    throw new SilentError(`no answer for ${ms / 1000} s`);
  }
  return job;
}
