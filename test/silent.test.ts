// Cổng không được đứng im mãi (src/silent.ts). Đồng hồ giả: các hạn chờ thật dài hàng phút.
import { EventEmitter } from "node:events";
import type { Browser, Page } from "playwright-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SilentError, untilSilent, type Watch, within } from "../src/silent.js";

/** `evaluate(ms)` trả lời sau `ms`, không cho số thì không bao giờ. Đóng ngữ cảnh thì lệnh còn chờ báo lỗi, như Playwright; `deaf`: đóng cũng không xong. */
function fake(deaf = false) {
  const log: string[] = [];
  const waiting = new Set<(e: Error) => void>();
  const end = (): void => waiting.forEach((no) => no(new Error("Target closed")));
  const browser = {
    isConnected: () => true,
    close: async () => {
      log.push("browser closed");
      end();
    },
    newContext: async () => {
      log.push("opened");
      const reply = (ms?: number): Promise<void> => new Promise((ok, no) => {
        waiting.add(no);
        if (ms !== undefined) setTimeout(ok, ms);
      });
      const closed = new Set<EventEmitter>();
      const pages: EventEmitter[] = [];
      const ctx: EventEmitter = Object.assign(new EventEmitter(), {
        newPage: async () => {
          const page: EventEmitter = Object.assign(new EventEmitter(), {
            evaluate: reply, goto: reply, reload: reply, waitForLoadState: reply, waitForTimeout: reply,
            isClosed: () => closed.has(page),
            close: async () => void closed.add(page),
          });
          pages.push(page);
          ctx.emit("page", page);
          return page;
        },
        cookies: async () => [],
        close: async () => {
          log.push("closed");
          if (deaf) return new Promise(() => undefined);
          for (const page of pages) closed.add(page);
          end();
          ctx.emit("close");
        },
      });
      return ctx;
    },
  };
  return { log, browser: browser as unknown as Browser };
}
const open = async (w: Watch, b: Browser): Promise<(ms?: number) => Promise<unknown>> => {
  const page: Page = await (await w.over(b).newContext()).newPage();
  return (ms) => page.evaluate(ms as never);
};

describe("untilSilent", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  /** Chạy tới khi `p` xong; trả lỗi của nó, và đã qua bao nhiêu giây. */
  const run = async (p: Promise<void>): Promise<{ error?: unknown; s: number }> => {
    const t0 = Date.now();
    let r: { error?: unknown } | undefined;
    void p.then(() => (r = {}), (error: unknown) => (r = { error }));
    while (!r) await vi.advanceTimersByTimeAsync(500);
    return { ...r, s: (Date.now() - t0) / 1000 };
  };

  it("ends with the work, hands its error on, and leaves no timer behind", async () => {
    expect((await run(untilSilent(async () => undefined))).error).toBeUndefined();
    expect((await run(untilSilent(async () => Promise.reject(new Error("steps failed"))))).error).toMatchObject({ message: "steps failed" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("closes what the work opened when a call never returns, and opens nothing more for it", async () => {
    const { browser, log } = fake();
    const r = await run(untilSilent(async (w) => {
      const ask = await open(w, browser);
      await ask().catch(() => log.push("call failed"));
      await w.over(browser).newContext().catch((e: Error) => log.push(e.message));
    }, 10_000));
    expect(r.error).toBeInstanceOf(SilentError);
    expect(r.s).toBeLessThan(12);
    expect(log).toEqual(["opened", "closed", "call failed", "no answer"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("lets work take longer than the limit while its page answers, or while it waits for something outside the page", async () => {
    const { browser, log } = fake();
    const r = await run(untilSilent(async (w) => {
      const ask = await open(w, browser);
      for (let i = 0; i < 5; i++) {
        await ask(8_000);
        await new Promise((ok) => setTimeout(ok, 4_000));
      }
      await w.aside(new Promise((ok) => setTimeout(ok, 40_000)));
      await ask(8_000);
    }, 10_000));
    expect(r).toEqual({ s: expect.closeTo(108, 0) });
    expect(log).toEqual(["opened"]);
  });

  it("watches the page again once that wait is over", async () => {
    const { browser, log } = fake();
    const r = await run(untilSilent(async (w) => {
      const ask = await open(w, browser);
      await w.aside(new Promise((ok) => setTimeout(ok, 40_000)));
      await ask();
    }, 10_000));
    expect(r.error).toBeInstanceOf(SilentError);
    expect(r.s).toBeGreaterThan(48);
    expect(r.s).toBeLessThan(62);
    expect(log).toEqual(["opened", "closed"]);
  });

  it("stops what runs outside the page, so nothing else has to be closed", async () => {
    const { browser, log } = fake();
    const r = await run(untilSilent(async (w) => {
      const engine = new Promise((ok) => w.stop.addEventListener("abort", ok));
      await (await open(w, browser))().catch(() => undefined);
      await w.aside(engine);
    }, 10_000));
    expect(r.error).toBeInstanceOf(SilentError);
    expect(r.s).toBeLessThan(12);
    expect(log).toEqual(["opened", "closed"]);
  });

  it("closes the browser too when its pages do not close", async () => {
    const { browser, log } = fake(true);
    const r = await run(untilSilent(async (w) => void (await (await open(w, browser))()), 10_000));
    expect(r.error).toBeInstanceOf(SilentError);
    expect(log).toEqual(["opened", "closed", "browser closed"]);
  });

  it("gives up on work that waits for something no browser can end", async () => {
    const r = await run(untilSilent(() => new Promise(() => undefined), 10_000));
    expect(r.error).toBeInstanceOf(SilentError);
    expect(r.s).toBeLessThan(75);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("says when a page was taken away, although the work caught the error; not when the work closed it", async () => {
    type Raw = { newContext: () => Promise<{ newPage: () => Promise<Page & { emit: (name: string) => void }>; cookies: () => Promise<unknown> }> };
    const cut = async (breaks: (raw: Raw) => void, work: (b: Browser) => Promise<unknown> = async (b) => {
      const ctx = await b.newContext();
      await ctx.newPage();
      await ctx.close();
    }): Promise<boolean> => {
      const { browser } = fake();
      breaks(browser as unknown as Raw);
      let was = false;
      expect((await run(untilSilent((w) => work(w.over(browser)).then(() => undefined, () => undefined).finally(() => void (was = w.cut()))))).error).toBeUndefined();
      return was;
    };
    /** Đổi trang ngay khi nó vừa mở, trước khi việc đo nhận được nó. */
    const each = (raw: Raw, change: (page: Page & { emit: (name: string) => void }, ctx: { cookies: () => Promise<unknown> }) => unknown): void => {
      const newContext = raw.newContext.bind(raw);
      raw.newContext = async () => {
        const ctx = await newContext();
        const newPage = ctx.newPage.bind(ctx);
        ctx.newPage = async () => {
          const page = await newPage();
          await change(page, ctx);
          return page;
        };
        return ctx;
      };
    };
    expect(await cut(() => undefined)).toBe(false);
    expect(await cut(() => undefined, async (b) => {
      const ctx = await b.newContext();
      await (await ctx.newPage()).close(); // trang tự chuyển đi thì việc đo tự đóng nó
      await ctx.close();
    })).toBe(false);
    expect(await cut((raw) => each(raw, (page) => page.close()))).toBe(true);
    expect(await cut((raw) => each(raw, (page) => page.close()), async (b) => (await b.newContext()).newPage())).toBe(true); // hỏng trước khi kịp đóng
    // Tin trang đã đóng tới sau lỗi của nó.
    expect(await cut((raw) => each(raw, (page, ctx) => void (ctx.cookies = page.close.bind(page))))).toBe(true);
    expect(await cut((raw) => each(raw, (page) => void setTimeout(() => page.emit("crash"), 100)), async (b) => {
      const ctx = await b.newContext();
      await (await ctx.newPage()).evaluate(200 as never);
      await ctx.close();
    })).toBe(true);
    // Không mở được trang nào nữa là trình duyệt hỏng; trang trơn vẫn mở được thì chỉ là nó không nhận tuỳ chọn của lượt đó.
    const first = (e: string): (() => Promise<void>) => {
      let n = 0;
      return () => (n++ ? Promise.resolve() : Promise.reject(new Error(e)));
    };
    expect(await cut((raw) => each(raw, () => Promise.reject(new Error("Failed to open a new tab"))))).toBe(true);
    expect(await cut((raw) => each(raw, first("Emulation.setEmulatedMedia: not supported")))).toBe(false);
    expect(await cut((raw) => void (raw.newContext = () => Promise.reject(new Error("browser has been closed"))))).toBe(true);
    expect(await cut((raw) => {
      const [newContext, once] = [raw.newContext.bind(raw), first("options.contrast: not supported")];
      raw.newContext = () => once().then(newContext);
    })).toBe(false);
  });

  it("does not wait for a page that the browser was opening when it died: Playwright never answers that call", async () => {
    const { browser, log } = fake();
    const raw = browser as unknown as { newContext: () => Promise<EventEmitter & { newPage: () => Promise<Page> }> };
    const newContext = raw.newContext.bind(raw);
    raw.newContext = async () => {
      const ctx = await newContext();
      ctx.newPage = () => {
        setTimeout(() => ctx.emit("close"), 100);
        return new Promise(() => undefined);
      };
      return ctx;
    };
    const r = await run(untilSilent(async (w) => {
      await open(w, browser).catch((e: Error) => log.push(e.message));
      log.push(String(w.cut()));
    }, 10_000));
    expect(r).toEqual({ s: expect.closeTo(0.5, 0) });
    expect(log).toEqual(["opened", "the browser closed while it was opening a page", "true"]);
  });

  it("within: the result, or the stand-in once time is up; no timer stays", async () => {
    expect(await within(Promise.resolve(1), 1_000, "late")).toBe(1);
    const late = within(new Promise(() => undefined), 1_000, "late");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await late).toBe("late");
    expect(vi.getTimerCount()).toBe(0);
  });
});
