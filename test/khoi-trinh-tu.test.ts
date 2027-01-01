// Hành vi của khối trinh-tu: những thao tác cổng không bấm tới. Bố cục, màu, chữ do cổng đo.
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";

const root = join(__dirname, "..");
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

const open = async (fn: (page: Page) => Promise<void>, query = "", opts: { reducedMotion?: "reduce" } = {}): Promise<void> => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    // Có một trang đứng trước, để biết nút Quay lại của trình duyệt có rời luồng hay không.
    await page.goto(`${server.origin}/blocks/html/chi-so.html`);
    await page.goto(`${server.origin}/blocks/html/trinh-tu.html${query}`);
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await ctx.close();
  }
};
const at = (page: Page) =>
  page.evaluate(async () => {
    await (document as Document & { activeViewTransition?: { updateCallbackDone: Promise<void> } | null }).activeViewTransition?.updateCallbackDone;
    const text = (id: string) => document.getElementById(id)!.textContent;
    return {
      chu: text("buoc-chu"),
      nut: text("tiep"),
      luu: text("da-luu"),
      focus: document.activeElement?.id ?? "",
      loi: [...document.querySelectorAll<HTMLElement>(".error-text")].filter((e) => !e.hidden).map((e) => e.id),
    };
  });
const DC = "14 Trần Quang Diệu, phường Nhiêu Lộc, TP. Hồ Chí Minh";
const fill = async (page: Page, sdt = "0912 345 678") => {
  await page.fill("#ten", "Nguyễn Thu Hà");
  await page.fill("#sdt", sdt);
  await page.fill("#dc", DC);
};
/** Từ trang mới tới bước 3 bằng nút, như người dùng. */
const toStep3 = async (page: Page) => {
  await page.click("#tiep");
  await fill(page);
  await page.click("#tiep");
  expect((await at(page)).chu).toBe("Bước 3/4");
};

describe("trinh-tu: phone numbers", () => {
  it.each(["+84 912 345 678", "0912.345.678", "0084912345678", "84 912-345-678", "+84 (0)912 345 678", "0912345678"])("%s is accepted and shown one way", async (sdt) => {
    await open(async (page) => {
      await page.click("#tiep");
      await fill(page, sdt);
      await page.click("#tiep");
      expect((await at(page)).chu).toBe("Bước 3/4");
      await page.click("#tiep");
      await at(page);
      expect(await page.textContent("#xem-lai")).toContain("0912 345 678");
    });
  });
  it.each(["0912 345", "091234567890", "abc"])("%s is refused, and the error goes away as soon as it is right", async (sdt) => {
    await open(async (page) => {
      await page.click("#tiep");
      await fill(page, sdt);
      await page.click("#tiep");
      expect(await at(page)).toMatchObject({ chu: "Bước 2/4", focus: "sdt", loi: ["sdt-loi"] });
      await page.fill("#sdt", "0841 234 567");
      expect((await at(page)).loi).toEqual([]);
    });
  });
});

describe("trinh-tu: the draft keeps the answers and the place", () => {
  it("a reload at step 3 stays at step 3, and so does text typed without leaving the field", async () => {
    await open(async (page) => {
      await page.click("#tiep");
      // `fill` đợi ô hiện ra, `pressSequentially` thì không: chưa đổi bước xong mà gõ thì những phím đầu rơi ra ngoài ô.
      await at(page);
      // Gõ khi bước đã đứng yên, và soát chữ đã vào đủ: xem ghi chú ở test/khoi.test.ts, hàm spoil.
      await page.evaluate(() => (document as Document & { activeViewTransition?: { finished: Promise<void> } | null }).activeViewTransition?.finished);
      await expect.poll(async () => { await page.fill("#ten", ""); await page.locator("#ten").pressSequentially("Nguyễn Thu Hà"); return page.inputValue("#ten"); }).toBe("Nguyễn Thu Hà");
      await page.reload();
      expect(await at(page)).toMatchObject({ chu: "Bước 2/4", luu: "Đã mở lại bản nháp của bạn" });
      expect(await page.inputValue("#ten")).toBe("Nguyễn Thu Hà");
      await fill(page);
      await page.click("#tiep");
      await at(page);
      await page.selectOption("#ngay", { index: 2 });
      const day = await page.inputValue("#ngay");
      await page.reload();
      expect((await at(page)).chu).toBe("Bước 3/4");
      expect(await page.inputValue("#ngay")).toBe(day);
    });
  });
  it("a new visit in the same tab reopens the same step; an answer that is no longer right stops it there", async () => {
    await open(async (page) => {
      await toStep3(page);
      const url = page.url();
      await page.goto("about:blank");
      await page.goto(url);
      expect((await at(page)).chu).toBe("Bước 3/4");
      await page.evaluate(() => {
        const d = JSON.parse(sessionStorage.getItem("dk-trinh-tu")!) as { tra: Record<string, string> };
        d.tra["sdt"] = "12";
        sessionStorage.setItem("dk-trinh-tu", JSON.stringify(d));
      });
      await page.goto("about:blank");
      await page.goto(url);
      expect((await at(page)).chu).toBe("Bước 2/4");
    });
  });
  it("the browser's Back and Forward move one step at a time", async () => {
    await open(async (page) => {
      await toStep3(page);
      const seen: Array<string | null> = [];
      for (const d of [-1, -1, 1, 1]) {
        await page.evaluate((n) => new Promise<void>((ok) => { addEventListener("popstate", () => setTimeout(ok, 0), { once: true }); history.go(n); }), d);
        seen.push((await at(page)).chu);
      }
      expect(seen).toEqual(["Bước 2/4", "Bước 1/4", "Bước 2/4", "Bước 3/4"]);
    });
  });
});

describe("trinh-tu: review and sending", () => {
  it("Edit on the review page comes back to it with one press", async () => {
    await open(async (page) => {
      await page.click('#xem-lai button[data-to="1"]');
      expect(await at(page)).toMatchObject({ chu: "Bước 1/4", nut: "Tiếp: Xem lại và gửi" });
      await page.check("input[value='Gia đình']");
      await page.click("#tiep");
      expect((await at(page)).chu).toBe("Bước 4/4");
      expect(await page.textContent("#xem-lai")).toContain("Gia đình");
    }, "?buoc=4");
  });
  it("the last page names the day, the time and the place, says nothing about a draft, and Back leaves the flow", async () => {
    await open(async (page) => {
      await toStep3(page);
      const day = await page.evaluate(() => (document.getElementById("ngay") as HTMLSelectElement).selectedOptions[0]!.text);
      expect(day).toMatch(/^Thứ (Hai|Ba|Tư|Năm|Sáu|Bảy), \d{2}\/\d{2}$/);
      // Bấm vào nhãn như người dùng: Playwright chờ bước mới trượt xong (0,2 giây) mới bấm; ép bấm vào ô ẩn thì trúng lúc còn trượt.
      await page.click(".slots label:has([value='14:00–16:00'])");
      await page.click("#tiep");
      await at(page);
      await page.click("#tiep");
      expect(await at(page)).toMatchObject({ chu: "Hoàn tất", luu: "", focus: "h5b" });
      const text = await page.textContent('[data-step="5"]');
      for (const s of [day, "14:00–16:00", DC, "0912 345 678"]) expect(text).toContain(s);
      expect(await page.evaluate(() => sessionStorage.getItem("dk-trinh-tu"))).toBeNull();
      await page.waitForFunction(() => (history.state as { sau: number }).sau === 0);
      await page.goBack();
      expect(new URL(page.url()).pathname).toBe("/blocks/html/chi-so.html");
    });
  });
});

describe("trinh-tu: keyboard and motion", () => {
  it("Enter in a field goes on, and the address never carries the answers", async () => {
    await open(async (page) => {
      await page.click("#tiep");
      await fill(page);
      await page.press("#dc", "Enter");
      expect(await at(page)).toMatchObject({ chu: "Bước 3/4", focus: "h3b" });
      expect(new URL(page.url()).search).toBe("");
    });
  });
  it.each([undefined, "reduce" as const])("two quick presses are two steps, checked in order (reduced motion: %s)", async (reducedMotion) => {
    await open(async (page) => {
      await page.evaluate(() => { const b = document.getElementById("tiep")!; b.click(); b.click(); });
      await expect.poll(async () => await at(page)).toMatchObject({ chu: "Bước 2/4", focus: "ten", loi: ["ten-loi", "sdt-loi", "dc-loi"] });
    }, "", reducedMotion ? { reducedMotion } : {});
  });
  it("the last view opens with its heading on screen, also on a phone held sideways", async () => {
    // Trình duyệt đặt lại chỗ cuộn cũ trước hay sau khi trang cuộn là tuỳ lúc: chưa sửa thì gần một nửa số lượt hỏng, nên chạy nhiều lượt cùng lúc.
    const tops = await Promise.all(Array.from({ length: 12 }, async () => {
      const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
      try {
        const page = await ctx.newPage();
        await page.goto(`${server.origin}/blocks/html/trinh-tu.html`);
        await toStep3(page);
        await page.click("#tiep");
        await page.click("#tiep");
        await expect.poll(async () => (await at(page)).focus).toBe("h5b");
        await page.waitForTimeout(600);
        return await page.evaluate(() => { const r = document.getElementById("h5b")!.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
      } finally {
        await ctx.close();
      }
    }));
    expect(tops).toEqual(tops.map(() => true));
  }, 60_000);
  it("while the step slides, a press still reaches the button under it", async () => {
    await open(async (page) => {
      expect(await page.evaluate(async () => {
        const n = document.getElementById("tiep")!;
        n.click();
        await (document as Document & { activeViewTransition?: { ready: Promise<void> } | null }).activeViewTransition?.ready;
        // Dừng hiệu ứng lại giữa chừng để đo, không đua với 0,2 giây.
        const run = document.getAnimations();
        run.forEach((a) => a.pause());
        const r = n.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        run.forEach((a) => a.finish());
        return { sliding: run.length > 0, hit: hit?.id };
      })).toEqual({ sliding: true, hit: "tiep" });
    });
  });
  it("the name of the moving part is set only while a step changes", async () => {
    await open(async (page) => {
      await page.click("#tiep");
      await at(page);
      await page.waitForFunction(() => !("doiBuoc" in document.documentElement.dataset));
      expect(await page.evaluate(() => [getComputedStyle(document.documentElement).viewTransitionName, getComputedStyle(document.querySelector(".than")!).viewTransitionName])).toEqual(["root", "none"]);
    });
  });
});
