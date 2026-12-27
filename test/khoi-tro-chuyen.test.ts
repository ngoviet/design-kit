// Hành vi của khối tro-chuyen mà cổng không thấy: trình đọc màn hình nhận gì, bộ gõ tiếng Việt, cuộn, dừng rồi viết tiếp, mất mạng, xin phép.
import type { Browser, BrowserContextOptions, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";
import { root } from "./gate.js";

let browser: Browser;
let server: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
  server = await startServer(root);
});
afterAll(async () => {
  await browser.close();
  server.server.close();
});

/** clock: đồng hồ giả, chữ chạy ra theo lệnh của test chứ không theo máy nhanh hay chậm. */
const open = async (query: string, fn: (page: Page) => Promise<void>, { clock, ...options }: BrowserContextOptions & { clock?: boolean } = {}): Promise<void> => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  const page = await context.newPage();
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    if (clock) await page.clock.install();
    await page.goto(`${server.origin}/blocks/html/tro-chuyen.html${query}`);
    if (clock) await page.clock.pauseAt(new Date(Date.now() + 3_600_000));
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await context.close();
  }
};
const ask = async (page: Page, text: string): Promise<void> => {
  await page.fill("#cau", text);
  await page.press("#cau", "Enter");
};
const idle = (page: Page): Promise<unknown> => page.waitForFunction(() => document.getElementById("bt-dung")!.hidden && !!document.querySelector(".tin-no"));
const answer = (page: Page): Promise<string> => page.evaluate(() => [...document.querySelectorAll(".tin-no .loi")].at(-1)!.textContent ?? "");
const asked = (page: Page): Promise<number> => page.locator(".tin-minh").count();
const Q_SLOW = "Vì sao tối nay mạng chậm?";

describe("tro-chuyen: says it is an AI", () => {
  it("in words, before the first message and while talking: the title, the text box and each answer", async () => {
    // Luật Trí tuệ nhân tạo 134/2025/QH15, Điều 11 khoản 1.
    await open("?nhanh=1", async (page) => {
      expect(await page.locator("h1").textContent()).toMatch(/\bAI\b/);
      expect(await page.locator("#cau").getAttribute("placeholder")).toMatch(/\bAI\b/);
      await ask(page, Q_SLOW);
      await idle(page);
      expect(await page.locator(".tin-no").first().textContent()).toMatch(/\bAI\b/);
    });
  });
});

describe("tro-chuyen: what a screen reader hears", () => {
  it("only gets whole sentences, each added once; nothing outside the hidden tail is removed or rewritten", async () => {
    await open("?nhanh=1", async (page) => {
      await page.evaluate(() => {
        const log = document.getElementById("cuoc")!;
        const seen = { added: [] as string[], removed: 0, rewritten: 0 };
        (window as unknown as { seen: typeof seen }).seen = seen;
        const quiet = (n: Node): boolean => !!(n instanceof Element ? n : n.parentElement)?.closest("[aria-hidden=true]");
        new MutationObserver((list) => {
          for (const m of list) {
            if (quiet(m.target)) continue;
            if (m.type === "characterData") seen.rewritten++;
            for (const n of m.addedNodes) if (n instanceof HTMLSpanElement && !quiet(n) && n.closest(".loi")) seen.added.push(n.textContent!.trim());
            for (const n of m.removedNodes) if (!(n instanceof Element && n.getAttribute("aria-hidden") === "true")) seen.removed++;
          }
        }).observe(log, { childList: true, characterData: true, subtree: true });
      });
      await ask(page, "Đêm qua mạng rớt mấy lần?");
      await idle(page);
      const seen = await page.evaluate(() => (window as unknown as { seen: { added: string[]; removed: number; rewritten: number } }).seen);
      expect(seen).toEqual({
        added: [
          "Ba lần, đều trong khoảng 02:00 tới 03:30.", "02:04, mất 40 giây", "02:51, mất 3 phút", "03:26, mất 40 giây",
          "Cả ba lần modem mất tín hiệu từ nhà mạng, bộ định tuyến vẫn chạy bình thường.",
          "Nếu đêm nay còn rớt thì gọi tổng đài, đọc cho họ ba mốc giờ trên.",
        ],
        removed: 0, rewritten: 0,
      });
      expect(await page.locator("#cuoc .dang, #cuoc .nghi").count()).toBe(0);
    });
  });
  it("is told about the work, the stop and the request for permission in a status outside the log", async () => {
    await open("", async (page) => {
      const status = (): Promise<string> => page.locator("[role=status]").innerText();
      expect(await page.evaluate(() => !!document.querySelector("[role=log] [role=status]"))).toBe(false);
      await ask(page, "Đo tốc độ từng phòng");
      expect(await page.locator("[role=status]").textContent()).toContain("Đang đo tốc độ ở 4 phòng");
      await page.press("#cau", "Escape");
      await idle(page);
      expect(await status()).toContain("Đã dừng");
      await ask(page, Q_SLOW);
      await page.waitForSelector(".xin-phep");
      await idle(page);
      expect(await status()).toContain("Giữ máy tính phòng khách ở 20 Mb/s?");
    });
  });
});

describe("tro-chuyen: the typing box", () => {
  it("Enter sends, but not while a Vietnamese input method is composing; Shift+Enter is a new line", async () => {
    await open("?nhanh=1", async (page) => {
      await page.fill("#cau", "mạng chậm");
      const enter = (init: Record<string, unknown>): Promise<boolean> =>
        page.evaluate((i) => document.getElementById("cau")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...i })), init);
      // Sự kiện không bị chặn (true): bộ gõ được nhận phím Enter của nó.
      expect(await enter({ isComposing: true })).toBe(true);
      expect(await enter({ keyCode: 229 })).toBe(true);
      expect(await asked(page)).toBe(0);
      await page.press("#cau", "Shift+Enter");
      expect(await page.inputValue("#cau")).toBe("mạng chậm\n");
      expect(await asked(page)).toBe(0);
      await page.press("#cau", "Enter");
      expect(await asked(page)).toBe(1);
      expect(await page.inputValue("#cau")).toBe("");
    });
  });
  it("grows with the text up to a limit and goes back to one line after sending", async () => {
    await open("?nhanh=1", async (page) => {
      const h = (): Promise<number> => page.evaluate(() => document.getElementById("cau")!.offsetHeight);
      const one = await h();
      await page.fill("#cau", "một\nhai\nba\nbốn");
      expect(await h()).toBeGreaterThan(one + 40);
      await page.fill("#cau", "dòng\n".repeat(40));
      expect(await h()).toBeLessThanOrEqual(320);
      await page.press("#cau", "Enter");
      expect(await h()).toBe(one);
    });
  });
  it("a double click on Gửi does not stop the answer it just asked for; an empty box sends nothing", async () => {
    await open("", async (page) => {
      await page.click("#gui", { force: true });
      expect(await asked(page)).toBe(0);
      await page.fill("#cau", "Đo tốc độ từng phòng");
      await page.dblclick("#gui");
      expect(await page.isVisible("#bt-dung")).toBe(true);
      expect(await page.locator(".cuoi").count()).toBe(0);
    });
  });
});

describe("tro-chuyen: scrolling", () => {
  it("follows the answer, stops following once the reader scrolls up, and comes back with the button", async () => {
    await open("", async (page) => {
      const bottom = (): Promise<unknown> => page.waitForFunction(() => document.documentElement.scrollHeight - innerHeight - scrollY < 2);
      const at = (): Promise<number> => page.evaluate(() => Math.round(scrollY));
      await page.click("[data-hoi^='Đêm']");
      await page.clock.runFor(6_000);
      await idle(page);
      await bottom();
      expect(await page.isVisible("#xuong-cuoi")).toBe(false);
      await ask(page, "Đọc lại nhật ký cả tuần");
      await page.clock.runFor(1_000);
      await bottom();
      await page.mouse.move(180, 200);
      await page.mouse.wheel(0, -260);
      await page.waitForSelector("#xuong-cuoi", { state: "visible" });
      const y = await at();
      const before = (await answer(page)).length;
      await page.clock.runFor(1_500);
      expect((await answer(page)).length).toBeGreaterThan(before + 40);
      expect(await at()).toBe(y);
      await page.click("#xuong-cuoi");
      await bottom();
      expect(await page.isVisible("#xuong-cuoi")).toBe(false);
      expect(await page.evaluate(() => document.activeElement?.classList.contains("tin-no"))).toBe(true);
    }, { viewport: { width: 360, height: 480 }, reducedMotion: "reduce", clock: true });
  });
});

describe("tro-chuyen: stop, error, no network", () => {
  it("stopping keeps what was written, and Viết tiếp ends with the same text as an answer never stopped", async () => {
    let whole = "";
    await open("?nhanh=1", async (page) => {
      await ask(page, Q_SLOW);
      await idle(page);
      whole = await answer(page);
    });
    await open("", async (page) => {
      await ask(page, Q_SLOW);
      await page.clock.runFor(1_400);
      await page.click("#gui");
      const part = await answer(page);
      expect(part.length).toBeGreaterThan(40);
      expect(part.length).toBeLessThan(whole.length);
      expect(whole.startsWith(part)).toBe(true);
      await page.click("text=Viết tiếp");
      await page.clock.runFor(8_000);
      await idle(page);
      expect(await answer(page)).toBe(whole);
      expect(await page.locator(".xin-phep").count()).toBe(1);
      expect(await page.locator(".cuoi").count()).toBe(0);
    }, { clock: true });
  });
  it("an error keeps the question and offers Thử lại, which works", async () => {
    await open("?nhanh=1", async (page) => {
      await ask(page, "Khởi động lại modem");
      await idle(page);
      expect(await page.locator(".error-text").innerText()).toContain("Modem không phản hồi");
      expect(await page.locator(".tin-minh").innerText()).toContain("Khởi động lại modem");
      await page.click("text=Thử lại");
      await page.waitForSelector(".xin-phep");
      expect(await page.locator(".error-text").count()).toBe(0);
      expect(await asked(page)).toBe(1);
    });
  });
  it("without network the question waits and goes out by itself when the network is back; a cut answer goes on where it was", async () => {
    await open("", async (page) => {
      await page.context().setOffline(true);
      await page.waitForSelector("#mat-mang", { state: "visible" });
      await ask(page, "Có máy lạ nào vừa vào mạng không?");
      expect(await page.locator(".cuoi").innerText()).toContain("Chờ có mạng");
      expect(await answer(page)).toBe("");
      await page.context().setOffline(false);
      await page.waitForSelector("#mat-mang", { state: "hidden" });
      await page.clock.runFor(1_400);
      expect((await answer(page)).length).toBeGreaterThan(40);
      await page.context().setOffline(true);
      await page.waitForSelector("text=Mất mạng giữa chừng");
      const part = await answer(page);
      await page.context().setOffline(false);
      await page.waitForSelector("#mat-mang", { state: "hidden" });
      await page.clock.runFor(8_000);
      await idle(page);
      const whole = await answer(page);
      expect(whole.startsWith(part)).toBe(true);
      expect(whole.match(/Có một máy chưa đặt tên/g)).toHaveLength(1);
      expect(whole).toContain("nên chưa chặn.");
      expect(await page.isVisible("#mat-mang")).toBe(false);
    }, { clock: true });
  });
});

describe("tro-chuyen: an action that needs a yes", () => {
  it("does nothing until Đồng ý is pressed, then says what was done and can be undone", async () => {
    await open("?nhanh=1", async (page) => {
      await page.click("[data-hoi^='Tắt']");
      await idle(page);
      const badge = (): Promise<string> => page.locator(".xin-phep .badge").first().innerText();
      expect(await badge()).toBe("Chờ bạn đồng ý");
      // Gõ tiếp và Enter ở khung gõ là một câu hỏi khác, không phải đồng ý.
      await ask(page, "Có máy lạ nào không?");
      await idle(page);
      expect(await badge()).toBe("Chờ bạn đồng ý");
      await page.click(".xin-phep .btn-primary");
      await page.waitForSelector("text=Đã đặt lịch");
      expect(await badge()).toBe("Đã làm");
      expect(await page.evaluate(() => document.activeElement?.className)).toBe("ket");
      await page.click(".xin-phep .hang-nut .btn");
      await page.waitForSelector("text=Đã bỏ lịch tắt");
      expect(await badge()).toBe("Đã hoàn tác");
      expect(await page.locator(".xin-phep button").count()).toBe(0);
    });
  });
  it("Không leaves everything as it was", async () => {
    await open("?nhanh=1", async (page) => {
      await page.click("[data-hoi^='Tắt']");
      await page.click(".xin-phep .btn-secondary");
      expect(await page.locator(".xin-phep .ket").innerText()).toContain("Không đặt lịch");
      expect(await page.locator(".xin-phep button").count()).toBe(0);
    });
  });
});

it("tro-chuyen fits 240x320 without horizontal scroll, before and after an answer, in all six directions", async () => {
  const wide: string[] = [];
  await open("?nhanh=1", async (page) => {
    const sweep = async (state: string): Promise<void> => {
      for (const dk of ["dem", "giay", "dam", "kinh", "net", "vui"]) {
        const over = await page.evaluate((d) => { document.documentElement.dataset["dk"] = d; return document.fonts.ready.then(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); }, dk);
        if (over > 1) wide.push(`${dk}, ${state}: ${over}px`);
      }
    };
    await sweep("empty");
    await page.click("[data-hoi^='Vì sao']");
    await idle(page);
    await sweep("answered");
  }, { viewport: { width: 240, height: 320 } });
  expect(wide).toEqual([]);
});
