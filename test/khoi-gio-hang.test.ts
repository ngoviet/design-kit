// Hành vi của khối gio-hang: câu đọc, focus sau khi bỏ và hoàn tác, dữ liệu còn nguyên khi trả tiền lỗi. Bố cục, màu do cổng đo.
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

/** Mở khối, ghi lại mọi câu đi vào vùng đọc. */
const open = async (trangThai: string, fn: (page: Page, doc: () => Promise<string[]>) => Promise<void>): Promise<void> => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    await page.goto(`${server.origin}/blocks/html/gio-hang.html?trang-thai=${trangThai}`);
    await page.evaluate(() => {
      const w = window as unknown as { doc: string[] };
      w.doc = [];
      const p = document.querySelector("#tin")!;
      new MutationObserver(() => w.doc.push(p.textContent!.replace(/\u{a0}/gu, " "))).observe(p, { childList: true, characterData: true, subtree: true });
    });
    await fn(page, async () => {
      await page.waitForTimeout(800);
      return page.evaluate(() => (window as unknown as { doc: string[] }).doc);
    });
    expect(errs).toEqual([]);
  } finally {
    await page.close();
  }
};
const nut = (id: string, viec: string) => `[data-id="${id}"] [data-viec="${viec}"]`;
const tong = async (page: Page) => (await page.locator("#t-tong").textContent())!.replace(/\u{a0}/gu, " ");
const focus = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() || document.activeElement?.id);
const dien = async (page: Page, tra: string) => {
  await page.fill("#ten", "Nguyễn Thu Hà");
  await page.fill("#sdt", "0912 345 678");
  await page.selectOption("#tinh", "Hà Nội");
  await page.fill("#phuong", "Cửa Nam");
  await page.fill("#nha", "14 Trần Quốc Toản");
  await page.fill("#dan", "Gọi trước 15 phút");
  await page.check(`input[value=${tra}]`);
};

describe("gio-hang: quantities and the total", () => {
  it("shows the total with shipping from the start; no payment preselected; one live region on the page", async () => {
    await open("thuong", async (page) => {
      expect(await tong(page)).toBe("1.290.000 ₫");
      expect(await page.locator("input[name=tra]:checked").count()).toBe(0);
      expect(await page.locator("[aria-live], [role=status], [role=alert]").count()).toBe(1);
    });
  });
  it("shows tax, shipping, delivery dates and ways to pay before the order button, and repeats the same dates after it", async () => {
    // Luật Thương mại điện tử 122/2025/QH15, Điều 12 khoản 1: những thứ người mua phải thấy trước khi đặt.
    await open("thuong", async (page) => {
      const rows = await page.locator(".bang-tien > div:not([hidden])").evaluateAll((ds) => ds.map((d) => [d.querySelector("dt")!.textContent!.trim(), d.querySelector("dd")!.textContent!.trim()]));
      expect(rows.map((r) => r[0])).toEqual([expect.stringMatching(/^Tiền hàng, \d+ món$/), "Phí giao toàn quốc", "Thuế GTGT", "Dự kiến giao"]);
      expect(rows.at(-1)![1]).toMatch(/^.+, \d\d\/\d\d đến .+, \d\d\/\d\d$/);
      expect(await page.locator("input[name=tra]").count()).toBeGreaterThan(1);
    });
  });
  it("several quick presses are read as one sentence, and the buttons carry the item's name", async () => {
    await open("thuong", async (page, doc) => {
      const them = page.getByRole("button", { name: "Thêm một Bộ ấm trà men lam" });
      // Bấm ngay trong trang: máy bận thì ba lần bấm qua Playwright cách nhau cả giây, thành ba câu đúng nghĩa.
      await them.evaluate((b: HTMLElement) => { b.click(); b.click(); b.click(); });
      expect(await doc()).toEqual(["5 món, tổng 3.870.000 ₫"]);
      await page.getByRole("button", { name: "Bớt một Bộ ấm trà men lam" }).click();
      expect(await doc()).toEqual(["5 món, tổng 3.870.000 ₫", "4 món, tổng 3.010.000 ₫"]);
    });
  });
  it("stops at 1 and at the stock without losing focus; a typed number is clamped, letters give the old number back", async () => {
    await open("thuong", async (page, doc) => {
      expect(await page.getAttribute(nut("lo", "bot"), "aria-disabled")).toBe("true");
      await page.click(nut("lo", "them"));
      await page.click(nut("lo", "them"));
      expect(await page.getAttribute(nut("lo", "them"), "aria-disabled")).toBe("true");
      expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))).toBe("Thêm một Lọ hoa men hoả biến");
      const o = '[data-id="lo"] input';
      await page.fill(o, "9");
      await page.press(o, "Tab");
      expect(await page.inputValue(o)).toBe("3");
      await page.fill(o, "hai");
      await page.press(o, "Tab");
      expect(await page.inputValue(o)).toBe("3");
      await page.fill('[data-id="am"] input', "20");
      await page.press('[data-id="am"] input', "Tab");
      expect((await doc()).at(-1)).toBe("10 món, tổng 7.250.000 ₫. Trong kho chỉ còn 7");
    });
  });
});

describe("gio-hang: removing and undoing", () => {
  it("focus goes to the next item, the undo stays in place, and undo brings back the quantity", async () => {
    await open("thuong", async (page, doc) => {
      await page.click(nut("am", "them"));
      await page.click(nut("am", "bo"));
      expect(await focus(page)).toBe("Lọ hoa men hoả biến");
      expect(await tong(page)).toBe("430.000 ₫");
      expect(await page.locator("#ds-mon > li").first().textContent()).toContain("Đã bỏ Bộ ấm trà men lam.");
      await page.click(nut("am", "lai"));
      expect(await focus(page)).toBe("Bộ ấm trà men lam");
      expect(await page.inputValue('[data-id="am"] input')).toBe("2");
      expect(await page.locator("#ds-mon > li").first().getAttribute("data-id")).toBe("am");
      expect((await doc()).at(-1)).toBe("Đã đưa lại Bộ ấm trà men lam. 3 món, tổng 2.150.000 ₫");
    });
  });
  it("removing the last one: previous item, then the empty heading, which can put items back", async () => {
    await open("thuong", async (page, doc) => {
      await page.click(nut("lo", "bo"));
      expect(await focus(page)).toBe("Bộ ấm trà men lam");
      await page.click(nut("am", "bo"));
      expect(await focus(page)).toBe("Giỏ đang trống");
      expect((await doc()).at(-1)).toBe("Đã bỏ Bộ ấm trà men lam. Giỏ đang trống");
      expect(await page.locator("#dat").isVisible()).toBe(false);
      await page.getByRole("button", { name: "Đưa lại vào giỏ Lọ hoa men hoả biến" }).click();
      expect(await focus(page)).toBe("Lọ hoa men hoả biến");
      expect(await tong(page)).toBe("430.000 ₫");
    });
  });
});

describe("gio-hang: out of stock, new price, voucher", () => {
  it("an item out of stock is not in the total nor in the order; swapping the glaze puts it back in", async () => {
    await open("het", async (page) => {
      expect(await tong(page)).toBe("1.290.000 ₫");
      await page.click(nut("bat", "thay"));
      expect(await tong(page)).toBe("1.470.000 ₫");
      expect(await focus(page)).toBe("Bát cơm men rạn");
    });
  });
  it("a new price has to be agreed to before the order goes out", async () => {
    await open("gia", async (page) => {
      await dien(page, "cod");
      await page.click("#dat");
      expect(await focus(page)).toBe("Đồng ý giá mới");
      expect(await page.locator("#gia-lo").isVisible()).toBe(true);
      await page.click(nut("lo", "dong-y"));
      expect(await tong(page)).toBe("1.330.000 ₫");
      await page.click("#dat");
      await page.locator("#xong").waitFor();
    });
  });
  it("Enter in the voucher field applies the voucher and does not place the order", async () => {
    await open("thuong", async (page) => {
      await dien(page, "cod");
      await page.click("#hop-ma summary");
      await page.fill("#ma", "GOM5");
      await page.press("#ma", "Enter");
      expect(await page.locator("#ma-loi").textContent()).toContain("GOM5");
      await page.fill("#ma", "gom50");
      await page.press("#ma", "Enter");
      expect(await tong(page)).toBe("1.240.000 ₫");
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("go-ma");
      expect(await page.locator("#dat").textContent()).toBe("Đặt hàng");
      await page.click("#go-ma");
      expect(await tong(page)).toBe("1.290.000 ₫");
    });
  });
});

describe("gio-hang: placing the order", () => {
  it("missing details: errors beside the fields, focus on the first, payment asked for too", async () => {
    await open("thuong", async (page, doc) => {
      await page.click("#dat");
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("ten");
      expect(await page.locator("#don .error-text:visible").count()).toBe(6);
      expect(await doc()).toEqual(["Còn 6 chỗ cần xem lại"]);
      await page.fill("#ten", "Hà");
      expect(await page.locator("#ten-loi").isVisible()).toBe(false);
    });
  });
  it("a payment error keeps the cart and every field, moves focus to the message, and can switch to COD", async () => {
    await open("loi", async (page) => {
      await page.click(nut("am", "them"));
      await dien(page, "the");
      const luu = () => page.evaluate(() => JSON.stringify([...new FormData(document.querySelector<HTMLFormElement>("#don")!)]));
      const truoc = await luu();
      await page.click("#dat");
      await page.locator("#loi-tra").waitFor();
      expect(await focus(page)).toBe("Thẻ chưa trả được");
      expect(await luu()).toBe(truoc);
      expect(await tong(page)).toBe("2.150.000 ₫");
      expect(await page.locator("#dat").textContent()).toBe("Đặt hàng");
      await page.click("#doi-cod");
      await page.click("#dat");
      await page.locator("#xong").waitFor();
      expect((await page.locator("#chi-tiet").textContent())!.replace(/\u{a0}/gu, " ")).toContain("2.150.000 ₫");
    });
  });
  it("sending twice sends once, and the form cannot change meanwhile", async () => {
    await open("treo", async (page) => {
      await dien(page, "cod");
      await page.evaluate(() => {
        const w = window as unknown as { gui: number };
        w.gui = 0;
        new MutationObserver(() => { if (document.querySelector("#dat")!.textContent === "Đang gửi đơn…") w.gui++; }).observe(document.querySelector("#dat")!, { childList: true });
      });
      await page.click("#dat");
      await page.evaluate(() => { document.querySelector<HTMLElement>("#dat")!.click(); document.querySelector<HTMLFormElement>("#don")!.requestSubmit(); });
      await page.keyboard.press("Enter");
      expect(await page.evaluate(() => (window as unknown as { gui: number }).gui)).toBe(1);
      expect(await page.evaluate(() => document.querySelector<HTMLElement>("#trai")!.inert)).toBe(true);
    });
  });
  it("done: focus on the heading, order code, delivery days; a bank transfer shows amount and memo", async () => {
    await open("thuong", async (page) => {
      await dien(page, "qr");
      await page.click("#dat");
      await page.locator("#xong").waitFor();
      expect(await focus(page)).toBe("Đã đặt hàng");
      expect(await page.locator("#ma-don").textContent()).toMatch(/^GBD.4821$/);
      expect((await page.locator("#ck-tien").textContent())!.replace(/\u{a0}/gu, " ")).toBe("1.290.000 ₫");
      // Mở app là app của người mua: VietQR trả trang "Link thanh toán chưa đầy đủ" (HTTP 400) khi thiếu ?app= (22/12/2026).
      const app = await page.locator(".mo-app a").evaluateAll((l) => l.map((a) => (a as HTMLAnchorElement).href));
      expect(app.length).toBeGreaterThan(5);
      for (const h of app) expect(h).toMatch(/^https:\/\/dl\.vietqr\.io\/pay\?app=[a-z]+$/);
      expect(await page.locator("#chi-tiet").textContent()).toMatch(/Dự kiến giao.*, \d\d\/\d\d đến .*, \d\d\/\d\d/);
    });
  });
  it("typed details survive a reload; after ordering nothing is left behind", async () => {
    await open("thuong", async (page) => {
      await dien(page, "cod");
      await page.reload();
      expect(await page.inputValue("#nha")).toBe("14 Trần Quốc Toản");
      expect(await page.inputValue("#tinh")).toBe("Hà Nội");
      await page.click("#dat");
      await page.locator("#xong").waitFor();
      await page.reload();
      expect(await page.inputValue("#nha")).toBe("");
    });
  });
});

// `@media` đo rem theo cỡ chữ của trình duyệt, còn data-dk-xa phóng thêm cỡ chữ gốc: chữ 200% trên TV từng ép tên món còn 0 px, nằm dưới thẻ tính tiền.
it("in far-viewing mode the total sits beside the items; with the reader's text at 200% it moves below them (27/12/2026)", async () => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  try {
    const cdp = await page.context().newCDPSession(page);
    const at = async (px: number): Promise<{ name: number; beside: boolean; below: boolean }> => {
      await cdp.send("Page.setFontSizes", { fontSizes: { standard: px, fixed: Math.round(px * 0.8125) } });
      await page.goto(`${server.origin}/blocks/html/gio-hang.html?dk=dem&xa`);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      return page.evaluate(() => {
        const box = (s: string): DOMRect => document.querySelector(s)!.getBoundingClientRect();
        const name = box(".mon h3"), total = box(".ben");
        return { name: Math.round(name.width), beside: total.left >= name.right, below: total.top >= box(".trai").bottom };
      });
    };
    const usual = await at(16);
    expect(usual).toMatchObject({ beside: true, below: false });
    const large = await at(32);
    expect(large.name).toBeGreaterThan(usual.name);
    expect(large.below).toBe(true);
  } finally {
    await page.close();
  }
});

it("gio-hang fits 240x320 without horizontal scroll in all six directions", async () => {
  const page = await browser.newPage({ viewport: { width: 240, height: 320 } });
  const wide: string[] = [];
  try {
    for (const dk of ["dem", "giay", "dam", "kinh", "net", "vui"]) for (const tt of ["het", "gia", "trong"]) {
      await page.goto(`${server.origin}/blocks/html/gio-hang.html?dk=${dk}&trang-thai=${tt}`);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (o > 1) wide.push(`${dk} ${tt}: ${o}`);
    }
  } finally {
    await page.close();
  }
  expect(wide).toEqual([]);
}, 120_000);
