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
      const ctx: EventEmitter = Object.assign(new EventEmitter(), {
        newPage: async () => {
          const page = { evaluate: reply, goto: reply, reload: reply, waitForLoadState: reply, waitForTimeout: reply };
          ctx.emit("page", page);
          return page;
        },
        close: async () => {
          log.push("closed");
          if (deaf) return new Promise(() => undefined);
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

  it("within: the result, or the stand-in once time is up; no timer stays", async () => {
    expect(await within(Promise.resolve(1), 1_000, "late")).toBe(1);
    const late = within(new Promise(() => undefined), 1_000, "late");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await late).toBe("late");
    expect(vi.getTimerCount()).toBe(0);
  });
});
