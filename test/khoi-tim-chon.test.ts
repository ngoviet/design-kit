// Hành vi của khối tim-chon: thứ cổng không thấy (thứ tự kết quả, bộ gõ, câu trả lời về muộn, câu đọc, focus). Bố cục, màu do cổng đo.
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

const open = async (fn: (page: Page) => Promise<void>, viewport = { width: 1280, height: 800 }): Promise<void> => {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  try {
    await page.goto(`${server.origin}/blocks/html/tim-chon.html`);
    await fn(page);
    expect(errs).toEqual([]);
  } finally {
    await page.close();
  }
};
const O = "#tim-hang";
const ten = (page: Page) => page.locator("#ds-hang [role=option] > span:first-child").allTextContents();
const tim = async (page: Page, chu: string): Promise<string[]> => {
  await page.fill(O, chu);
  await page.locator("#chon-hang .tin", { hasText: `“${chu.trim()}”` }).filter({ hasNotText: "Đang tìm" }).waitFor();
  return ten(page);
};
const tro = (page: Page, o = O) =>
  page.evaluate((s) => {
    const id = document.querySelector(s)!.getAttribute("aria-activedescendant");
    return id ? document.getElementById(id)!.querySelector("span")!.textContent : null;
  }, o);

describe("tim-chon: picking one item", () => {
  it("matches without accents, at the start of a word only, and puts exact accents first", async () => {
    await open(async (page) => {
      expect((await tim(page, "am tra")).slice(0, 3)).toEqual(["Ấm trà men lam 0,8 lít", "Ấm trà tử sa nắp tre", "Bộ ấm trà men lam 6 chén"]);
      expect((await tim(page, "muoi")).sort()).toEqual(["Hũ đựng muối nắp gỗ", "Muôi múc canh gỗ dừa", "Vợt muỗi sạc điện"].sort());
      expect((await tim(page, "muỗi"))[0]).toBe("Vợt muỗi sạc điện");
      expect((await tim(page, "muối"))[0]).toBe("Hũ đựng muối nắp gỗ");
      expect((await tim(page, "đen")).slice(0, 2).sort()).toEqual(["Lọ hoa đen nhám 20 cm", "Đế nến men đen"].sort());
      // Mã hàng gõ có hay không có gạch nối đều ra.
      expect(await tim(page, "vm-001")).toEqual(["Vợt muỗi sạc điện"]);
      expect(await tim(page, "vm001")).toEqual(["Vợt muỗi sạc điện"]);
      // "am" không khớp chữ nằm giữa từ ("chạm", "Cam").
      expect((await tim(page, "ong")).length).toBe(0);
    });
  });
  it("marks the matched letters on the original, accented text", async () => {
    await open(async (page) => {
      await tim(page, "men hoa bien");
      expect(await page.locator("#ds-hang mark").allTextContents()).toEqual(["men hoả biến"]);
      await tim(page, "hoa den");
      expect(await page.locator("#ds-hang li").first().locator("mark").allTextContents()).toEqual(["hoa đen"]);
    });
  });
  it("treats typed markup as text", async () => {
    await open(async (page) => {
      await page.fill(O, "<img src=x onerror=alert(1)>");
      await page.locator("#chon-hang .tin.nang").waitFor();
      expect(await page.locator("#chon-hang img").count()).toBe(0);
    });
  });
  it("arrows move aria-activedescendant while focus stays in the field; Enter takes the item, Enter again adds it", async () => {
    await open(async (page) => {
      await tim(page, "bát");
      expect(await tro(page)).toBeNull();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      expect(await tro(page)).toBe("Bát tô men lam 18 cm");
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowUp");
      expect(await tro(page)).toBe((await ten(page)).at(-1));
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      expect(await page.inputValue(O)).toBe("Bát cơm men rạn");
      expect(await page.getAttribute(O, "aria-expanded")).toBe("false");
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("tim-hang");
      await page.keyboard.press("Enter");
      expect(await page.locator("#tong").textContent()).toMatch(/^6 món/);
      await page.click("#vua button");
      expect(await page.locator("#tong").textContent()).toMatch(/^5 món/);
    });
  });
  it("Enter and arrows while the Vietnamese IME is composing belong to the IME", async () => {
    await open(async (page) => {
      await tim(page, "bát");
      await page.keyboard.press("ArrowDown");
      const phim = (o: object) => page.evaluate((x) => { document.querySelector("#tim-hang")!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...x })); }, o);
      await phim({ key: "Enter", isComposing: true });
      await phim({ key: "Enter", keyCode: 229 });
      await phim({ key: "ArrowDown", isComposing: true });
      expect(await tro(page)).toBe("Bát cơm men rạn");
      expect(await page.getAttribute(O, "aria-expanded")).toBe("true");
      await phim({ key: "Enter" });
      expect(await page.inputValue(O)).toBe("Bát cơm men rạn");
    });
  });
  it("drops an answer that comes back after a newer search", async () => {
    await open(async (page) => {
      // Lần tìm đầu không bao giờ trả lời; lần sau trả lời ngay. Danh sách phải là của lần sau, không còn "Đang tìm".
      await page.check("#mang-treo");
      await page.fill(O, "bát");
      await page.locator("#chon-hang .tin", { hasText: "Đang tìm “bát”" }).waitFor();
      await page.evaluate(() => { document.querySelector<HTMLInputElement>("#mang-thuong")!.checked = true; });
      expect((await tim(page, "vợt"))).toEqual(["Vợt muỗi sạc điện"]);
      await page.waitForTimeout(400);
      expect(await page.locator("#chon-hang .tin").textContent()).toBe("1 hàng khớp “vợt”");
    });
  });
  it("a failed search keeps the text, says so, and Enter tries again", async () => {
    await open(async (page) => {
      await page.check("#mang-dut");
      await page.fill(O, "lọ hoa");
      await page.locator("#chon-hang .tin.loi").waitFor();
      expect(await page.inputValue(O)).toBe("lọ hoa");
      expect(await page.getAttribute(O, "aria-expanded")).toBe("false");
      await page.press(O, "Enter");
      await page.locator("#ds-hang li").first().waitFor();
      expect((await ten(page)).slice(0, 2)).toEqual(["Lọ hoa men hoả biến 28 cm", "Lọ hoa đen nhám 20 cm"]);
    });
  });
  it("no match offers a shorter search that does match, and adding the words as a line without a price", async () => {
    await open(async (page) => {
      await page.fill(O, "ấm siêu tốc");
      const nut = page.locator("#chon-hang .loi-di button");
      await nut.first().waitFor();
      expect(await nut.allTextContents()).toEqual(["Tìm “ấm”, có 7 hàng", "Thêm “ấm siêu tốc” vào đơn, điền giá sau"]);
      await nut.first().click();
      await page.locator("#ds-hang li").first().waitFor();
      expect(await page.inputValue(O)).toBe("ấm");
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("tim-hang");
    });
  });
  it("announces the count once after typing stops, not once per key", async () => {
    await open(async (page) => {
      await page.evaluate(() => {
        const w = window as unknown as { doc: string[] };
        w.doc = [];
        const p = document.querySelector("#chon-hang [role=status]")!;
        new MutationObserver(() => { if (p.textContent) w.doc.push(p.textContent); }).observe(p, { childList: true, characterData: true, subtree: true });
      });
      // Đồng hồ giả: máy bận thì hai phím cách nhau quá 0,7 giây và câu đọc giữa chừng là đúng, không phải lỗi.
      await page.clock.install();
      await page.clock.pauseAt(new Date(Date.now() + 3_600_000));
      for (const c of "bat com") { await page.locator(O).pressSequentially(c); await page.clock.runFor(200); }
      await page.clock.runFor(2_000);
      expect(await page.evaluate(() => (window as unknown as { doc: string[] }).doc)).toEqual(["1 hàng khớp “bat com”"]);
    });
  });
  it("Esc closes the list and keeps the text; leaving the field closes it too", async () => {
    await open(async (page) => {
      await tim(page, "bát");
      await page.keyboard.press("Escape");
      expect(await page.locator("#chon-hang .goi-y").isVisible()).toBe(false);
      expect(await page.inputValue(O)).toBe("bát");
      await tim(page, "đĩa");
      await page.focus("#mo-lenh");
      expect(await page.locator("#chon-hang .goi-y").isVisible()).toBe(false);
      await page.fill(O, "ấm siêu tốc");
      await page.locator("#chon-hang .loi-di button").first().focus();
      await page.keyboard.press("Escape");
      expect(await page.locator("#chon-hang .goi-y").isVisible()).toBe(false);
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("tim-hang");
    });
  });
});

describe("tim-chon: the command palette", () => {
  const nhom = (page: Page) => page.locator("#ds-lenh .ten-nhom").allTextContents();
  it("opens with Ctrl+K and with the button, first command ready, and gives focus back", async () => {
    await open(async (page) => {
      await page.focus(O);
      await page.keyboard.press("Control+k");
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("tim-lenh");
      expect(await tro(page, "#tim-lenh")).toBe("Tìm hàng để thêm");
      await page.keyboard.press("Escape");
      expect(await page.locator("#lenh").isVisible()).toBe(false);
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("tim-hang");
      await page.click("#mo-lenh");
      expect(await page.locator("#lenh").isVisible()).toBe(true);
      await page.keyboard.press("Control+k");
      expect(await page.locator("#lenh").isVisible()).toBe(false);
    });
  });
  it("puts the commands just used first, without listing them twice, and remembers them", async () => {
    await open(async (page) => {
      await page.click("#mo-lenh");
      expect((await nhom(page))[0]).toBe("Đơn này");
      await page.keyboard.type("in phieu");
      await page.keyboard.press("Enter");
      await expect.poll(() => page.locator("#lenh").isVisible()).toBe(false);
      await page.reload();
      await page.keyboard.press("Control+k");
      expect((await nhom(page))[0]).toBe("Vừa dùng");
      expect(await tro(page, "#tim-lenh")).toBe("In phiếu giao");
      expect(await page.locator("#ds-lenh [role=option]", { hasText: "In phiếu giao" }).count()).toBe(1);
    });
  });
  it("Enter pressed before the list caught up with the typing takes the new match, not the item of the old list", async () => {
    await open(async (page) => {
      const goRoiEnter = (o: string, chu: string) => page.evaluate(([s, c]) => {
        const e = document.querySelector<HTMLInputElement>(s!)!;
        e.value = c!;
        e.dispatchEvent(new Event("input", { bubbles: true }));
        e.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      }, [o, chu]);
      await page.click("#mo-lenh");
      expect(await tro(page, "#tim-lenh")).toBe("Tìm hàng để thêm");
      await goRoiEnter("#tim-lenh", "in phieu");
      await expect.poll(() => page.locator("#lenh").isVisible()).toBe(false);
      expect(await page.textContent("#tin-don")).toContain("In phiếu giao");
      // Ô chọn hàng: đang trỏ mục của chữ cũ, gõ chữ khác rồi Enter thì không được thêm mục cũ vào đơn.
      const don = () => page.evaluate(() => document.querySelector("#tin-don")!.closest("main")!.textContent!.match(/\d+ món, [\d.]+/)![0]);
      const cu = await don();
      await page.fill(O, "am tra");
      await expect.poll(() => page.locator("#ds-hang [role=option]").count()).toBeGreaterThan(0);
      await page.focus(O);
      await page.keyboard.press("ArrowDown");
      await goRoiEnter(O, "khong co mon nay");
      await expect.poll(() => page.locator("#ds-hang [role=option]").count()).toBe(0);
      expect(await don()).toBe(cu);
    });
  });
  it("every shortcut shown beside a command works", async () => {
    await open(async (page) => {
      await page.keyboard.press("Alt+t");
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("tim-hang");
      for (const [phim, chu] of [["Alt+p", "In phiếu giao"], ["Alt+n", "Tạo đơn mới"], ["Alt+i", "Nhập hàng vào kho"], ["Alt+1", "Đơn hàng"], ["Alt+2", "Kho hàng"], ["Alt+3", "Khách hàng"]] as const) {
        await page.keyboard.press(phim);
        expect(await page.locator("#tin-don").textContent()).toContain(chu);
      }
    });
  });
  it("no command by that name: the way on carries the words to the item search", async () => {
    await open(async (page) => {
      await page.click("#mo-lenh");
      await page.keyboard.type("khay");
      await page.locator("#lenh .loi-di button").click();
      await page.locator("#ds-hang li").first().waitFor();
      expect(await page.inputValue(O)).toBe("khay");
      expect(await ten(page)).toEqual(["Khay trà gỗ hương"]);
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("tim-hang");
    });
  });
});

it("tim-chon fits 240x320 without horizontal scroll in all six directions", async () => {
  const page = await browser.newPage({ viewport: { width: 240, height: 320 } });
  const wide: string[] = [];
  try {
    for (const dk of ["dem", "giay", "dam", "kinh", "net", "vui"]) {
      await page.goto(`${server.origin}/blocks/html/tim-chon.html?dk=${dk}`);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const tran = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await page.fill(O, "am tra");
      await page.locator("#ds-hang li").first().waitFor();
      const a = await tran();
      await page.click("#mo-lenh");
      const b = await tran();
      if (a > 1 || b > 1) wide.push(`${dk}: ${a}, ${b}`);
    }
  } finally {
    await page.close();
  }
  expect(wide).toEqual([]);
}, 120_000);
