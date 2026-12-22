// Hành vi của khối bai-hoc mà cổng không thấy: chữ sáng theo tiếng, giọng đọc, một lần thử lại, nhớ lựa chọn, hết bài đứng yên.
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

type Voice = { lang: string; name: string };
type Fake = { spoken: Array<{ text: string; lang: string; rate: number }>; cancels: number; last?: Record<string, (e: unknown) => void> };
/** Giọng đọc giả: ghi lại những gì trang nhờ đọc, sự kiện do test bắn. Tắt cờ webdriver để trang dùng nhánh có tiếng. */
const fakeSpeech = (voices: Voice[]): void => {
  const f: Fake = { spoken: [], cancels: 0 };
  (window as unknown as { f: Fake }).f = f;
  Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
  Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class { text: string; lang = ""; rate = 1; constructor(t: string) { this.text = t; } } });
  Object.defineProperty(window, "speechSynthesis", { value: {
    getVoices: () => voices, cancel: () => { f.cancels++; },
    speak: (u: { text: string; lang: string; rate: number }) => { f.spoken.push({ text: u.text, lang: u.lang, rate: u.rate }); f.last = u as unknown as NonNullable<Fake["last"]>; },
  } });
};
const US: Voice[] = [{ lang: "en-GB", name: "Sonia" }, { lang: "en-US", name: "Zira" }];
const open = async (query: string, fn: (page: Page) => Promise<void>, o: BrowserContextOptions & { voices?: Voice[]; clock?: boolean } = {}): Promise<void> => {
  const { voices, clock, ...options } = o;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  const page = await context.newPage();
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    if (voices) await page.addInitScript(fakeSpeech, voices);
    if (clock) await page.clock.install();
    await page.goto(`${server.origin}/blocks/html/bai-hoc.html${query}`);
    if (clock) await page.clock.pauseAt(new Date(Date.now() + 3_600_000));
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await context.close();
  }
};
const lit = (page: Page): Promise<{ line: number; word: string }> =>
  page.evaluate(() => ({ line: [...document.querySelectorAll(".cau")].findIndex((b) => b.classList.contains("dang")), word: document.querySelector(".tu.dang .en")?.textContent ?? "" }));
const spoken = (page: Page): Promise<Fake["spoken"]> => page.evaluate(() => (window as unknown as { f: Fake }).f.spoken);
const fire = (page: Page, name: string, e: Record<string, unknown> = {}): Promise<void> => page.evaluate(([n, ev]) => (window as unknown as { f: Fake }).f.last![n as string]!(ev), [name, e] as const);

describe("bai-hoc: words light up with the sound", () => {
  it("the clock alone walks through every word and line, then stops at the end without starting again", async () => {
    await open("", async (page) => {
      // Ghi lại mọi lần đổi chữ ngay trong trang: hỏi từ ngoài theo từng nhịp thì chậm và có thể lỡ chữ ngắn.
      await page.evaluate("window.seen = []; { const goc = sang; sang = (i, k) => { if (i >= 0) seen.push(i + ' ' + LOI[i].tu[k][0]); goc(i, k); }; }");
      await page.click("#phat");
      await page.clock.runFor(60_000);
      const seen = await page.evaluate("seen") as string[];
      expect(seen).toHaveLength(5 + 6 + 5 + 7 + 5);
      expect(seen.slice(0, 6)).toEqual(["0 Hi!", "0 What", "0 would", "0 you", "0 like?", "1 A"]);
      expect(await page.locator("#phat-chu").innerText()).toBe("Nghe lại");
      expect(await page.locator("#buoc").innerText()).toBe("Bước 2/4 · Gọi món");
      expect((await lit(page)).line).toBe(-1);
    }, { clock: true });
  });
  it("the current word is underlined, also in forced colors, and no word or line moves while it plays", async () => {
    await open("", async (page) => {
      await page.click("[data-lop=pa]");
      const boxes = (): Promise<string> => page.evaluate(() => JSON.stringify([...document.querySelectorAll<HTMLElement>(".cau, .tu")].map((e) => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight])));
      await page.click("#phat");
      const first = await boxes();
      for (let i = 0; i < 12; i++) {
        await page.clock.runFor(300);
        expect(await boxes()).toBe(first);
      }
      const mark = (): Promise<string> => page.evaluate(() => getComputedStyle(document.querySelector(".tu.dang .en")!).textDecorationLine);
      expect(await mark()).toBe("underline");
      await page.emulateMedia({ forcedColors: "active" });
      expect(await mark()).toBe("underline");
      // Tắt tiếng Anh: phụ đề sáng cả dòng, cũng bằng gạch chân.
      await page.click("[data-lop=en]");
      expect(await page.evaluate(() => getComputedStyle(document.querySelector(".cau.dang .vi")!).textDecorationLine)).toBe("underline");
    }, { clock: true });
  });
  it("follows the voice when it reports words, waits for it to finish, and slows down on request", async () => {
    await open("", async (page) => {
      expect(await spoken(page)).toEqual([]);
      await page.click("#phat");
      expect(await spoken(page)).toEqual([{ text: "Hi! What would you like?", lang: "en-US", rate: 1 }]);
      await fire(page, "onstart");
      await fire(page, "onboundary", { name: "word", charIndex: 15 });
      expect(await lit(page)).toEqual({ line: 0, word: "you" });
      // Giọng còn đọc thì chưa sang câu sau, dù đồng hồ ước lượng đã hết.
      await page.clock.runFor(2_500);
      expect((await lit(page)).line).toBe(0);
      await fire(page, "onend");
      await page.clock.runFor(600);
      expect((await lit(page)).line).toBe(1);
      expect((await spoken(page)).at(-1)!.text).toBe("A bowl of noodle soup, please.");
      await page.click("#cham");
      expect((await spoken(page)).at(-1)).toEqual({ text: "A bowl of noodle soup, please.", lang: "en-US", rate: 0.85 });
      // Nghe một từ mới là dừng bài đang phát: không bao giờ hai tiếng chồng nhau.
      await page.click(".nghe-tu >> nth=1");
      expect((await spoken(page)).at(-1)!.text).toBe("spicy");
      expect(await page.locator("#phat-chu").innerText()).toBe("Nghe tiếp");
      const n = (await spoken(page)).length;
      await page.clock.runFor(20_000);
      expect(await spoken(page)).toHaveLength(n);
      expect(await page.isVisible("#khong-tieng")).toBe(false);
    }, { voices: US, clock: true });
  });
  it("with no American voice it says so and the words still light up", async () => {
    await open("", async (page) => {
      await page.click("#phat");
      expect(await page.isVisible("#khong-tieng")).toBe(true);
      await page.clock.runFor(900);
      expect((await lit(page)).word).not.toBe("Hi!");
      expect(await spoken(page)).toEqual([]);
    }, { voices: [{ lang: "en-GB", name: "Sonia" }], clock: true });
  });
  it("tapping a line plays only that line", async () => {
    await open("", async (page) => {
      await page.click(".cau >> nth=2");
      expect(await lit(page)).toEqual({ line: 2, word: "Would" });
      await page.clock.runFor(8_000);
      expect((await lit(page)).line).toBe(-1);
      expect(await page.locator("#phat-chu").innerText()).toBe("Nghe tiếp");
    }, { clock: true });
  });
});

describe("bai-hoc: subtitles and phonetics", () => {
  it("original, translation and phonetics switch on their own, and the choice is remembered", async () => {
    await open("", async (page) => {
      const state = (): Promise<Record<string, boolean>> => page.evaluate(() => {
        const on = (s: string): boolean => (document.querySelector(s) as HTMLElement).checkVisibility();
        return { en: on(".dong-en"), vi: on(".cau .vi"), pa: on(".pa"), tat: on("#het-chu") };
      });
      expect(await state()).toEqual({ en: true, vi: true, pa: false, tat: false });
      await page.click("[data-lop=pa]");
      await page.click("[data-lop=vi]");
      expect(await state()).toEqual({ en: true, vi: false, pa: true, tat: false });
      await page.reload();
      expect(await state()).toEqual({ en: true, vi: false, pa: true, tat: false });
      await page.click("[data-lop=en]");
      expect(await state()).toEqual({ en: false, vi: false, pa: false, tat: true });
      await page.click("[data-lop=vi]");
      expect(await state()).toEqual({ en: false, vi: true, pa: false, tat: false });
      expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(["dk-bai-hoc:nghe:bi"]);
    });
  });
  it("every new word has American phonetics and its own button; English and phonetics carry their lang", async () => {
    await open("", async (page) => {
      const got = await page.evaluate(() => ({
        words: [...document.querySelectorAll("#tu-moi li")].map((li) => ({ button: li.querySelector("button")!.innerText.trim() !== "", ipa: li.querySelector("[lang=en-fonipa]")?.textContent ?? "" })),
        phonetics: [...document.querySelectorAll("[lang=en-fonipa]")].map((e) => e.textContent).join(" "),
        lang: [...document.querySelectorAll(".en")].every((e) => e.closest("[lang]")!.getAttribute("lang") === "en"),
        live: !!document.querySelector("#loi")!.closest("[aria-live], [role=status], [role=log]"),
      }));
      expect(got.words).toHaveLength(4);
      expect(got.words.every((w) => w.button && /^\/.+\/$/.test(w.ipa))).toBe(true);
      expect(got.phonetics).not.toMatch(/əʊ|ɒ|ː/);
      expect(got.phonetics).toMatch(/oʊ/);
      expect({ lang: got.lang, live: got.live }).toEqual({ lang: true, live: false });
    });
  });
});

describe("bai-hoc: answering", () => {
  const live = (page: Page): Promise<number> => page.locator(".dap:not([aria-disabled=true])").count();
  it("wrong once: a hint and a second try; wrong twice: the answer with the reason", async () => {
    await open("", async (page) => {
      await page.click("[data-dap='0']");
      expect(await page.locator("#phan-hoi").innerText()).toContain("Nghe hai từ ngay sau A bowl of.");
      expect(await live(page)).toBe(2);
      expect(await page.locator(".dap.dung").count()).toBe(0);
      // Bấm lại ô đã sai không tính thêm một lần.
      await page.click("[data-dap='0']", { force: true });
      expect(await live(page)).toBe(2);
      await page.click("text=Nghe lại câu 2");
      expect((await lit(page)).line).toBe(1);
      await page.click("[data-dap='2']");
      expect(await live(page)).toBe(0);
      expect(await page.locator("[data-dap='1']").innerText()).toContain("Đáp án");
      expect(await page.locator("#phan-hoi").innerText()).toContain("Đáp án: Một bát mì nước.");
      expect(await page.locator("#phan-hoi").innerText()).toContain("soup là món nước.");
      await page.click("text=Câu 2: Ăn cay");
      expect(await page.evaluate(() => document.activeElement?.textContent)).toBe("Vì sao Lan không muốn cay quá?");
    });
  });
  it("the end says what went well and stands still; the unsure question can be done again", async () => {
    await open("", async (page) => {
      const next = (): Promise<void> => page.click("#hang-nut .btn >> nth=0");
      await page.click("[data-dap='1']");
      await next();
      await page.click("[data-dap='0']");
      await next();
      await page.click("[data-dap='0']");
      await page.click("[data-dap='2']");
      expect(await page.locator("#phan-hoi").innerText()).toContain("nhấn âm đầu");
      await next();
      expect(await page.locator("#het-ket").innerText()).toContain("2/3 câu. Nên nghe lại đoạn: trả tiền.");
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("het-h");
      const n = (await spoken(page)).length;
      const moved = await page.evaluate(() => new Promise<number>((ok) => {
        let c = 0;
        new MutationObserver((l) => (c += l.length)).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
        setTimeout(() => ok(c), 1_200);
      }));
      expect(moved).toBe(0);
      expect(await spoken(page)).toHaveLength(n);
      await page.click("text=Làm lại 1 câu chưa chắc");
      expect(await page.locator("#hoi-h").innerText()).toBe("Lan phải trả bao nhiêu?");
      await page.click("[data-dap='2']");
      await page.click("text=Xem kết quả");
      expect(await page.locator("#het-ket").innerText()).toContain("3/3 câu");
    }, { voices: US });
  });
});

it("bai-hoc fits 240x320 without horizontal scroll, with phonetics and after two wrong answers, in all six directions", async () => {
  const wide: string[] = [];
  await open("", async (page) => {
    const sweep = async (state: string): Promise<void> => {
      for (const dk of ["dem", "giay", "dam", "kinh", "net", "vui"]) {
        const over = await page.evaluate((d) => { document.documentElement.dataset["dk"] = d; return document.fonts.ready.then(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); }, dk);
        if (over > 1) wide.push(`${dk}, ${state}: ${over}px`);
      }
    };
    await page.click("[data-lop=pa]");
    await sweep("start");
    await page.click("[data-dap='0']");
    await page.click("[data-dap='2']");
    await sweep("answered");
  }, { viewport: { width: 240, height: 320 } });
  expect(wide).toEqual([]);
});
