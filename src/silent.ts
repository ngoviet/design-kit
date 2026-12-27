import type { Browser, BrowserContext, BrowserContextOptions, Page } from "playwright-core";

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

/** Trang mới, hay lỗi khi ngữ cảnh mất trước: trình duyệt bị giết đúng lúc đang mở trang thì `newPage` của Playwright đợi mãi (28/12/2026: 45 trên 96 lần). */
const pageIn = (ctx: BrowserContext, newPage: () => Promise<Page>): Promise<Page> =>
  Promise.race([newPage(), new Promise<never>((_, no) => ctx.once("close", () => no(new Error("the browser closed while it was opening a page"))))]);

/** Trình duyệt còn mở được một trang trơn. */
async function opens(browser: Browser): Promise<boolean> {
  const ctx = await browser.newContext().catch(() => undefined);
  const page = ctx && (await pageIn(ctx, () => ctx.newPage()).catch(() => undefined));
  await ctx?.close().catch(() => undefined);
  return !!page;
}

export interface Watch {
  /** Trình duyệt đưa cho việc đo: trang mở qua nó thì được canh. */
  over(browser: Browser): Browser;
  /** Đợi một việc ở ngoài trang, tự có hạn của nó (engine): trong lúc đó trang im là bình thường. */
  aside<T>(p: Promise<T>): Promise<T>;
  /** Việc đo đã bị bỏ: việc ở ngoài trang cũng thôi. */
  stop: AbortSignal;
  /** Có trang mất ngang lúc đang đo: trình duyệt sập, đang tắt. Số đo khi đó có thể thiếu, cả khi không lỗi nào lên tới người gọi. */
  cut(): boolean;
}

/** Chạy `work`. Nó im quá `ms` thì đóng mọi thứ nó đã mở, rồi ném SilentError; việc sau vẫn chạy được. */
export async function untilSilent(work: (w: Watch) => Promise<void>, ms = SILENT_MS): Promise<void> {
  /** Ngữ cảnh đang mở, và cách đóng nó. */
  const open = new Map<BrowserContext, () => Promise<void>>();
  const browsers = new Set<Browser>();
  let last = Date.now();
  let outside = 0;
  let cut = false;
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
  /** Không mở được: trình duyệt hỏng, hay chỉ không nhận tuỳ chọn của lượt này (bản cũ)? Mở thử một trang trơn thì biết. */
  const refused = async (browser: Browser, e: unknown, gone = false): Promise<never> => {
    cut ||= gone || !(await opens(browser));
    throw e;
  };
  /** Trang việc đo đã mở mà chưa đóng. */
  const mine = new Map<Page, BrowserContext>();
  const lost = (): boolean => [...mine.keys()].some((page) => page.isClosed());
  /**
   * Hỏi thẳng trang còn sống không, ngay trước khi việc đo đóng nó. Đoán theo lời lỗi thì chỗ nào bắt lỗi rồi đi tiếp là lọt chỗ đó: trang bị cắt ở một lượt
   * phụ vẫn đạt mà thiếu số đo (27/12/2026).
   */
  const guard = (ctx: BrowserContext, browser: Browser): void => {
    const [newPage, close] = [ctx.newPage.bind(ctx), ctx.close.bind(ctx)];
    open.set(ctx, close);
    ctx.on("close", () => open.delete(ctx));
    ctx.newPage = async () => {
      const page = await pageIn(ctx, newPage).catch((e: unknown) => refused(browser, e, !open.has(ctx)));
      const shut = page.close.bind(page);
      mine.set(page, ctx);
      page.on("crash", () => void (cut = true));
      page.close = (how) => {
        mine.delete(page);
        return shut(how);
      };
      return page;
    };
    ctx.close = async (how) => {
      // Lỗi của trang có khi tới trước tin nó đã đóng. Trình duyệt trả lời xong một câu hỏi thì tin đó cũng đã tới.
      await ctx.cookies().catch(() => undefined);
      cut ||= lost();
      for (const [page, its] of mine) if (its === ctx) mine.delete(page);
      await close(how);
    };
  };
  const over = (browser: Browser): Browser => {
    browsers.add(browser);
    const newContext = async (o?: BrowserContextOptions): Promise<BrowserContext> => {
      // Lượt phụ sau của cùng trang: mỗi lượt lại đợi hết ngần ấy thì một trang mất hàng chục phút.
      if (dropped.signal.aborted) throw new SilentError("no answer");
      beat();
      const ctx = await browser.newContext(o).catch((e: unknown) => refused(browser, e));
      beat();
      if (dropped.signal.aborted) await ctx.close().catch(() => undefined);
      guard(ctx, browser);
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
  const job = work({ over, aside, stop: dropped.signal, cut: () => cut || lost() });
  const ended = job.then(() => true, () => true);
  for (let left = ms; !(await within(ended, left, false)); left = last + ms - Date.now()) {
    if (outside) beat();
    if (Date.now() - last < ms) continue;
    dropped.abort();
    // Trang đóng thì lệnh nào còn chờ nó cũng báo lỗi, và việc đo tự đi tới cuối.
    for (const close of open.values()) void close().catch(() => undefined);
    if (!(await within(ended, CLOSE_MS, false))) {
      for (const b of browsers) void b.close().catch(() => undefined);
      await within(ended, KILL_MS, false);
    }
    throw new SilentError(`no answer for ${ms / 1000} s`);
  }
  return job;
}
