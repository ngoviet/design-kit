// Hồi quy (soát 25/11/2026): phép đo trong trang gọi thẳng trên trang nhỏ, cộng vài lỗi của mau, impeccable, home, textresize.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";
import { main } from "../src/cli.js";
import { engineBrowserLine } from "../src/commands/setup.js";
import { dkCache, ENGINE_VERSION, findImpeccable, runImpeccable } from "../src/impeccable.js";
import { probeImageDensity, unread } from "../src/density.js";
import { coveredHits } from "../src/lost.js";
import { probeFocus, probePage, probeStandalone, STANDALONE_TOKENS } from "../src/probe.js";
import { runStandalone } from "../src/standalone.js";
import { probeFontUnit } from "../src/textresize.js";

const tmp = mkdtempSync(join(tmpdir(), "dk-hoi-quy-"));
let browser: Browser;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
}, 60_000);
afterAll(async () => {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function on<T>(css: string, body: string, use: (p: Page) => Promise<T>, width = 1280): Promise<T> {
  const p = await browser.newPage({ viewport: { width, height: 800 } });
  try {
    await p.setContent('<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>t</title><style>body{font:16px/1.5 Arial,sans-serif;margin:24px;color:#111;background:#fff}' + css + "</style></head><body><main>" + body + "</main></body></html>");
    return await use(p);
  } finally {
    await p.close();
  }
}
async function run(argv: string[], env: Record<string, string | undefined> = process.env): Promise<{ out: string; code: number | undefined }> {
  let out = "";
  const prev = process.exitCode;
  process.exitCode = undefined;
  await main({ argv, stdout: { write: (c: string) => (out += c) }, runtime: { env, home: "", cwd: tmp } });
  const code = process.exitCode as number | undefined;
  process.exitCode = prev;
  return { out, code };
}

describe("Vietnamese text (26/12/2026)", () => {
  const vi = (...lines: string[]): Promise<boolean> => on("", lines.map((l) => `<p>${l}</p>`).join(""), async (p) => (await p.evaluate(probePage)).vietnamese);

  it("is told from the letters only Vietnamese has, not from any accent", async () => {
    expect(await vi("Les élèves étaient à côté", "Déjà payé", "Où êtes-vous ?", "Très bien")).toBe(false);
    expect(await vi("Avión y café", "Mañana será otro día", "¿Dónde está?")).toBe(false);
    expect(await vi("Perché no? È già tardi", "Città e università", "Così è più facile")).toBe(false);
    // Nhãn ngắn: vài nhãn chỉ có dấu mà tiếng khác cũng có ("Nhà", "Bàn").
    expect(await vi("Nhà", "Bàn", "Đèn phòng khách đang bật", "Cài đặt", "Giá")).toBe(true);
  });
  it("counts a label once and prices never: a shop with a price and a sold count under every product is still Vietnamese (27/12/2026)", async () => {
    const hang = ["Áo thun cổ tròn", "Quần jean ống rộng", "Váy hoa nhí", "Áo khoác gió", "Giày vải trắng", "Túi đeo chéo", "Mũ len", "Khăn choàng"];
    expect(await vi("Hàng mới về", "Giao trong ngày ở nội thành", ...hang.flatMap((x, i) => [x, `${i + 1}99.000đ`, `${i + 2}50.000 đ`, `Đã bán ${i * 37 + 12}`]))).toBe(true);
    expect(await vi("Iced tea 45.000đ", "Black coffee 25.000đ", "Lemon soda 29.000 đ", "Open daily until 9 pm")).toBe(false);
  });
  it("an English page with a few addresses in Vietnam is not a Vietnamese page (27/12/2026)", async () => {
    expect(await vi("Three shops in Vietnam, open every day from eight in the morning", "12 Nguyễn Huệ, District 1", "45 Trần Phú, Hội An", "8 Lý Thường Kiệt, Hanoi", "Call before you come and we will keep a table for you by the window")).toBe(false);
    // Thực đơn: cứ ba từ thì một từ có dấu, mà chữ viết thường của trang là tiếng Anh.
    expect(await vi("Phở bò tái", "Rare beef noodle soup", "Bún chả Hà Nội", "Grilled pork with rice noodles", "Bánh xèo", "Crispy pancake with shrimp", "Cơm tấm sườn", "Broken rice with pork chop", "Open daily from ten until nine")).toBe(false);
  });
  it("combining marks, English product names and blocks of code do not hide a Vietnamese page (27/12/2026)", async () => {
    expect(await vi(...["Quán mở cửa từ mười giờ sáng", "Cá lóc kho tộ, ăn kèm dưa giá", "Gọi trước để giữ bàn"].map((x) => x.normalize("NFD")))).toBe(true);
    // Tên máy, cấu hình, giá: phần lớn chữ trên trang là của hãng.
    const may = ["iPhone 17 Pro Max", "Samsung Galaxy S26 Ultra", "Xiaomi 16 Pro", "OPPO Find X9 Pro", "Google Pixel 11 Pro", "Honor Magic8 Pro"];
    expect(await vi("Điện thoại chính hãng", "Giao trong hai giờ, bảo hành mười hai tháng.", ...may.flatMap((x, i) => [x, "OLED 120Hz, WiFi 7, USB-C", "Snapdragon 8 Elite Gen 5", `${i + 1}9.990.000đ`, "Trả góp 0%"]))).toBe(true);
    // Nhãn viết hoa đầu từ, như nhiều tiệm hay làm: không có từ viết thường nào để đếm.
    expect(await vi("Điện Thoại", "Phụ Kiện", "Giỏ Hàng", ...may.flatMap((x) => [x, "OLED 120Hz, WiFi 7, USB-C", "Trả Góp"]))).toBe(true);
    // Tên phụ kiện là cả câu tiếng Anh, quá nửa số từ của trang; chữ của chính tiệm thì vẫn là tiếng Việt.
    const phuKien = ["Slim case with ring stand for iPhone 17 Pro Max", "Fast wall charger with cable for Galaxy S26 Ultra", "Sport strap with steel buckle for Apple Watch", "Folding stand with fan for iPad Pro and MacBook Air", "Clear cover with pen slot for Galaxy Tab S11 Ultra", "Wireless mouse with silent click for Windows and Mac"];
    const tiem = ["Phụ kiện chính hãng", "Giao trong hai giờ, đổi trả ở mọi cửa hàng", "Lọc theo giá", "Thêm vào giỏ", "Xem tất cả phụ kiện", "Hỏi thợ trước khi mua", "Đổi trả trong bảy ngày"];
    expect(await vi(...tiem, ...phuKien.flatMap((x, i) => [x, `${i + 1}90.000đ`]))).toBe(true);
    const ma = "<pre><code><span>npm init</span> <span>npm install express jsonwebtoken bcrypt dotenv nodemon</span> <span>const app require use json post async req res body user find compare hash sign token expires status send catch error next listen port console log route module exports process env secret</span></code></pre>";
    expect(await vi("Dựng máy chủ nhỏ", "Tạo thư mục mới rồi cài các gói cần dùng.", ma, "Chạy thử rồi mở trình duyệt.")).toBe(true);
  });
});

describe("text-min: text in an SVG", () => {
  const svg = (id: string, attrs: string, inner: string, wrap = ""): string => '<div style="' + wrap + '"><svg ' + attrs + ">" + inner.replace("<text", '<text id="' + id + '" x="10" y="50"') + "</svg></div>";
  const small = (body: string, css = ""): Promise<string[]> => on(css, body, async (p) => (await p.evaluate(probePage)).textMin.map((h) => /#([\w-]+)/.exec(h.where)![1]! + " " + h.value));

  it("is measured by its own height on screen, not by the width of the drawing", async () => {
    expect(await small(svg("cao", 'viewBox="0 0 100 1000" width="200" height="200"', '<text font-size="40">42</text>'))).toEqual(["cao 8.0px rendered"]);
    expect(await small(svg("vuong", 'viewBox="0 0 1000 1000" width="200" height="200"', '<text font-size="40">42</text>'))).toEqual(["vuong 8.0px rendered"]);
    expect(await small(svg("bep", 'viewBox="0 0 100 800" width="200" height="200" preserveAspectRatio="none"', '<text font-size="40">42</text>'))).toEqual(["bep 10.0px rendered"]);
    expect(await small(svg("nhom", 'viewBox="0 0 400 400" width="200" height="200"', '<g transform="scale(.5)"><text font-size="40">42</text></g>'))).toEqual(["nhom 10.0px rendered"]);
  });
  it("slanted text is as tall as its line, not as long as its slanted stroke", async () => {
    expect(await small(svg("xien", 'viewBox="0 0 400 200" width="400" height="200"', '<text font-size="11" transform="skewX(30)">42</text>'))).toEqual(["xien 11.0px rendered"]);
  });
  it("a scale within half a percent of 1 is 1", async () => {
    expect(await small(svg("gan-1", 'viewBox="0 0 400 400" width="399" height="399"', '<text font-size="12">42</text>'))).toEqual([]);
  });
  it("stays quiet when the text is large enough on screen", async () => {
    const ok = [
      svg("slice", 'viewBox="0 0 100 1000" width="200" height="200" preserveAspectRatio="xMidYMid slice"', '<text font-size="10">42</text>'),
      // Hình kéo lệch trục: chữ xoay đứng, và chữ tự bù lại trục bị bóp.
      svg("xoay-dung", 'viewBox="0 0 100 400" width="200" height="200" preserveAspectRatio="none"', '<text font-size="20" transform="rotate(90 10 50)">42</text>'),
      svg("tu-bu", 'viewBox="0 0 100 800" width="200" height="200" preserveAspectRatio="none"', '<text font-size="14" transform="scale(1 4)">42</text>'),
      svg("xoay-le", 'viewBox="0 0 400 400" width="200" height="200"', '<text font-size="26" transform="rotate(37)">42</text>'),
      svg("html-xoay", 'viewBox="0 0 400 400" width="400" height="400"', '<text font-size="12">42</text>', "transform:rotate(30deg)"),
      svg("nhom-to", 'viewBox="0 0 400 400" width="200" height="200"', '<g transform="scale(2)"><text font-size="14">42</text></g>'),
      svg("long", 'viewBox="0 0 400 400" width="200" height="200"', '<svg viewBox="0 0 40 40" width="400" height="400"><text font-size="3">42</text></svg>'),
      svg("dung-12", 'viewBox="0 0 300 300" width="100" height="100"', '<text font-size="36">42</text>'),
    ];
    for (const s of ok) expect(await small(s)).toEqual([]);
  });
  it("text that is not drawn, or is pulsing, keeps the old measure", async () => {
    const css = "@keyframes nhip{from{transform:scale(.4)}to{transform:scale(.4001)}}.nhip{animation:nhip 2s linear infinite}";
    const ok = [
      svg("an", 'viewBox="0 0 400 400" width="400" height="400"', '<g opacity="0" transform="scale(.5)"><text font-size="16">42</text></g>'),
      svg("thu", 'viewBox="0 0 400 400" width="400" height="400"', '<g transform="scale(0)"><text font-size="16">42</text></g>'),
      svg("kho", 'viewBox="0 0 400 400" width="400" height="400"', '<defs><g id="k" transform="scale(.1)"><text font-size="16">42</text></g></defs><use href="#k" transform="scale(10)"/>'),
      svg("nhip", 'viewBox="0 0 400 400" width="400" height="400"', '<g class="nhip"><text font-size="16">42</text></g>'),
    ];
    for (const s of ok) expect(await small(s, css)).toEqual([]);
  });
});

describe("body-lh and measure: padding is not a line of text", () => {
  const probe = (css: string, body: string): Promise<{ lh: number; measure: number }> => on(css, body, async (p) => {
    const r = await p.evaluate(probePage);
    return { lh: r.bodyTight.length, measure: r.measure.length };
  });
  const LONG = "Đoạn chữ này đủ dài để xuống dòng trong một khung rộng, nên giãn dòng và độ dài dòng đều phải được đo như cũ. ".repeat(3);
  it("a single line with padding and border is not reported", async () => {
    expect(await probe("li{padding:14px 0;line-height:1.3;border-bottom:1px solid}", "<ul><li>Phòng khách</li></ul>")).toEqual({ lh: 0, measure: 0 });
    expect(await probe("p{padding:20px 0;line-height:1.3;transform:scale(1.5);transform-origin:0 0}", "<p>Phòng khách</p>")).toEqual({ lh: 0, measure: 0 });
  });
  it("a single line in a tall row is not reported: min-height, a tall control, a big icon", async () => {
    expect(await probe("li{min-height:56px;line-height:1.3}", "<ul><li>Phòng khách</li></ul>")).toEqual({ lh: 0, measure: 0 });
    expect(await probe("li{display:flex;align-items:center;gap:12px;line-height:1.3}button{height:64px}", "<ul><li><span>Đèn</span> Phòng khách <button>Bật</button></li></ul>")).toEqual({ lh: 0, measure: 0 });
    expect(await probe("li{line-height:1.3}img{height:60px;width:60px}", '<ul><li><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="> Phòng khách, H<sub>2</sub>O, x<sup>2</sup> <b style="font-size:28px">24°</b></li></ul>')).toEqual({ lh: 0, measure: 0 });
    expect(await probe("li{height:56px;line-height:1.3;transform:scale(.6);transform-origin:0 0}", "<ul><li>Phòng khách</li></ul>")).toEqual({ lh: 0, measure: 0 });
  });
  it("two real lines in a tall row still are, however they come about", async () => {
    const two = [
      ["li{min-height:90px;line-height:1.3;width:120px}", "<ul><li>Phòng khách tầng một</li></ul>"],
      ["li{min-height:90px;line-height:1.3}", "<ul><li>Phòng khách<br>Đang bật</li></ul>"],
      ["li{min-height:90px;line-height:1.3}small{display:block}", "<ul><li>Phòng khách <small>Đang bật</small></li></ul>"],
      ["li{display:flex;align-items:center;min-height:90px;line-height:1.3}span{width:90px}", "<ul><li><span>Phòng khách tầng một</span> Bật</li></ul>"],
      ["p{line-height:.8;width:150px}", "<p>Phòng khách tầng một của nhà mình</p>"],
      ["p{line-height:1.3;width:150px;transform:rotate(90deg);margin:150px}", "<p>Phòng khách tầng một của nhà mình</p>"],
      ["p{line-height:1.3;width:150px;transform:scale(.4)}", "<p>Phòng khách tầng một của nhà mình</p>"],
    ] as const;
    for (const [css, body] of two) expect([css, (await probe(css, body)).lh]).toEqual([css, 1]);
    // Chữ đi vào bằng slot không nằm trong cây của khối.
    const slot = await on("the-x{display:block;width:120px}", "<the-x>Phòng khách tầng một của nhà</the-x>", async (p) => {
      await p.evaluate(() => {
        document.querySelector("the-x")!.attachShadow({ mode: "open" }).innerHTML = '<p style="line-height:1.3;margin:0">Ở <slot></slot></p>';
      });
      return (await p.evaluate(probePage)).bodyTight.length;
    });
    expect(slot).toBe(1);
  });
  it("a padded paragraph of several lines still is", async () => {
    expect(await probe("p{padding:30px;border:4px solid;line-height:1.3;width:1100px}", "<p>" + LONG + "</p>")).toEqual({ lh: 1, measure: 1 });
    expect(await probe("p{padding:30px;line-height:1.3;width:300px}", "<p>Hai dòng chữ nằm trong một khung hẹp có đệm rộng</p>")).toEqual({ lh: 1, measure: 0 });
    expect(await probe("p{padding:30px;box-sizing:border-box;line-height:1.3;width:1100px;transform:scale(.8)}", "<p>" + LONG + "</p>")).toEqual({ lh: 1, measure: 1 });
  });
});

describe("measure is the longest real line, not what the box could hold (issue 4)", () => {
  const CSS = "main{max-width:680px;margin:0 auto}p,ul{margin:0 0 16px}.msg{padding:12px 16px;border:1px solid #2f6f3e}.bao{display:flex;gap:12px}.bao p{margin:0;flex:1}.icon{flex:none;width:48px;height:48px}";
  const DAI = "Phòng khám mở cửa từ thứ hai tới thứ bảy, buổi sáng nhận bệnh từ bảy giờ, buổi chiều nhận bệnh tới bốn giờ rưỡi, chủ nhật chỉ trực cấp cứu. ".repeat(3).trim();
  const look = (body: string, css = ""): Promise<{ measure: string[]; lh: string[] }> => on(CSS + css, body, async (p) => {
    const r = await p.evaluate(probePage);
    const row = (h: { where: string; value: string }): string => `${/#([\w-]+)/.exec(h.where)?.[1] ?? h.where} ${h.value}`;
    return { measure: r.measure.map(row), lh: r.bodyTight.map(row) };
  });
  /** Số ký tự của dòng dài nhất, đếm từng ký tự bằng Range: mốc độc lập với cách chia bề rộng của phép đo. */
  const counted = (body: string, css: string): Promise<number> => on(CSS + css, body, (p) => p.evaluate(() => {
    const rows = new Map<number, number>();
    const range = document.createRange();
    const walker = document.createTreeWalker(document.querySelector("#x")!, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (t.parentElement!.tagName === "SUP") continue;
      for (let i = 0; i < t.textContent!.length; i++) {
        range.setStart(t, i);
        range.setEnd(t, i + 1);
        const q = range.getBoundingClientRect();
        if (q.width > 0) rows.set(Math.round(q.bottom), (rows.get(Math.round(q.bottom)) ?? 0) + 1);
      }
    }
    return Math.max(...rows.values());
  }));

  it("a short message in a padded or stretched box, and two short lines broken by <br>, are not long lines", async () => {
    expect(await look('<p id="a" class="msg">Đã ghi.</p><p id="b">Đã ghi.</p><p id="c" class="msg" style="line-height:1.4">Đã ghi.</p><div class="bao"><span class="icon"></span><p id="d">Đã ghi.</p></div>')).toEqual({ measure: [], lh: [] });
    expect(await look('<p id="e">Dòng ngắn thứ nhất<br>Dòng ngắn thứ hai</p>')).toEqual({ measure: [], lh: [] });
  });
  it("a paragraph that really wraps past 80 characters still is, and the number is its longest line", async () => {
    for (const [css, body] of [
      ["", `<p id="x">${DAI}</p>`],
      [".msg{box-sizing:border-box}", `<p id="x" class="msg">${DAI}</p>`],
      ["", `<p id="x">${DAI.replace("thứ bảy", "<strong>thứ bảy</strong>").replace("bốn giờ rưỡi", '<a href="#">bốn giờ rưỡi</a><sup>1</sup>')}</p>`],
      ["p{transform:scale(.8);transform-origin:0 0}", `<p id="x">${DAI}</p>`],
    ] as const) {
      const { measure } = await look(body, css);
      const said = Number(/^x ~(\d+) chars\/line$/.exec(measure[0] ?? "")?.[1]);
      const real = await counted(body, css);
      expect(real, css + body.slice(0, 60)).toBeGreaterThan(80);
      expect(Math.abs(said - real), `said ${said}, counted ${real}`).toBeLessThanOrEqual(4);
    }
    expect((await look(`<p id="x" style="line-height:1.2">${DAI}</p>`)).lh).toEqual(["x 1.20"]);
  });
  it("side by side blocks are not added up, a nested paragraph speaks for itself, a long block inside an item is still found", async () => {
    const half = "Hai cột ngắn cạnh nhau trong một mục";
    expect((await look(`<ul><li id="x">Giờ mở cửa<div style="display:grid;grid-template-columns:1fr 1fr"><div>${half}<br>${half}</div><div>${half}<br>${half}</div><div>${half}</div><div>${half}</div></div></li></ul>`, "main{max-width:900px}")).measure).toEqual([]);
    expect((await look(`<ul><li id="x">Giờ mở cửa<p id="y">${DAI}</p></li></ul>`)).measure).toEqual([expect.stringMatching(/^y ~\d+/)]);
    expect((await look(`<ul><li id="x">Giờ mở cửa<div>${DAI}</div></li></ul>`)).measure).toEqual([expect.stringMatching(/^x ~\d+/)]);
  });
});

describe("long-form counts the fields a person sees (issue 4)", () => {
  const o = (n: number): string => Array.from({ length: n }, (_, i) => `<label>Ô ${i + 1} <input name="o${i + 1}"></label>`).join("");
  const fields = (body: string, open = false): Promise<{ seen: number; typing: number }> => on("label{display:block}", body, async (p) => {
    if (open) await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    const r = await p.evaluate(probePage);
    return { seen: r.visibleFields, typing: r.typingFields.length };
  });
  const DETAILS = `<details><summary>Người liên hệ</summary>${o(8)}<label>Tỉnh <select><option>A</option></select></label></details>` +
    `<details><summary>Thanh toán <input name="tim" aria-label="Lọc"></summary>${o(3)}<label>Ghi chú <textarea></textarea></label><label><input type="radio" name="kieu"> Tiền mặt</label><label><input type="radio" name="kieu"> Chuyển khoản</label><label><input type="checkbox"> Hoá đơn</label></details>`;
  it("fields inside a closed <details> wait there: only the one in the summary counts, but the text size of all is still read", async () => {
    expect(await fields(DETAILS)).toEqual({ seen: 1, typing: 14 });
    expect(await fields(DETAILS, true)).toEqual({ seen: 16, typing: 14 });
  });
  it("fields below the fold in content-visibility: auto, and custom checkboxes with a hidden input, still count", async () => {
    expect((await fields(`<div style="min-height:2400px"></div><form style="content-visibility:auto;contain-intrinsic-size:auto 900px">${o(13)}</form>`)).seen).toBe(13);
    expect((await fields('<label><input type="checkbox" style="opacity:0;position:absolute"><span>Bật báo</span></label>')).seen).toBe(1);
  });
});

describe("guide: an empty message at the top of the page", () => {
  const dead = async (body: string, root = "body"): Promise<string[]> => {
    const p = await browser.newPage();
    try {
      await p.setContent('<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>t</title></head><body>' + (root === "body" ? body : "<the-x></the-x>") + "</body></html>");
      if (root !== "body") await p.evaluate((h) => (document.querySelector("the-x")!.attachShadow({ mode: "open" }).innerHTML = h), body);
      return (await p.evaluate(probePage)).emptyDeadEnd.map((h) => h.where);
    } finally {
      await p.close();
    }
  };
  it("is not a dead end when a button stands next to it, directly or in a block", async () => {
    for (const root of ["body", "shadow"]) {
      expect(await dead("<p>Chưa có dữ liệu</p><button>Thêm phòng</button>", root)).toEqual([]);
      expect(await dead('<h2>Phòng</h2><p>Chưa có dữ liệu</p><p>Thêm phòng đầu tiên để xem nhiệt độ.</p><div><a href="#x">Thêm phòng</a></div>', root)).toEqual([]);
    }
  });
  it("is one when the only actions are in the page frame, or far from it", async () => {
    expect(await dead("<p>Chưa có dữ liệu</p>")).toEqual(["p \"Chưa có dữ liệu\""]);
    expect(await dead('<header><a href="/">Trang chủ</a></header><nav><a href="/b">Bài</a></nav><p>Chưa có dữ liệu</p><footer><a href="/c">Liên hệ</a></footer>')).toHaveLength(1);
    expect(await dead('<header><a href="/">Trang chủ</a></header><main><p>Chưa có dữ liệu</p></main>')).toHaveLength(1);
    expect(await dead("<p>Chưa có dữ liệu</p><p>" + "Nội dung khác của trang. ".repeat(30) + "</p><button>Thêm phòng</button>")).toHaveLength(1);
    expect(await dead("<button>Tiếp</button><p>Chưa có dữ liệu</p><div>Khối khác</div><button>Sắp xếp</button>")).toHaveLength(1);
    expect(await dead("<p>Chưa có dữ liệu</p><button hidden>Thêm phòng</button>")).toHaveLength(1);
  });
});

describe("focus inside two shadow roots", () => {
  const card = (extra: string): string =>
    "<outer-card></outer-card><script>customElements.define('inner-card',class extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<button>Bật đèn</button>'}});customElements.define('outer-card',class extends HTMLElement{constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<inner-card></inner-card>'}});</script>" + extra;
  const focus = (extra: string): Promise<boolean> => on("outer-card{display:block}.che{position:fixed;inset:0;background:#fff}", card(extra), async (p) => {
    await p.keyboard.press("Tab");
    const f = await p.evaluate(probeFocus);
    expect(f!.where).toContain("Bật đèn");
    return f!.obscured;
  });
  it("is not reported as covered by its own host, and is when something covers it", async () => {
    expect(await focus("")).toBe(false);
    expect(await focus('<div class="che"></div>')).toBe(true);
  });
});

describe("a focused button with something on top of it", () => {
  // Nút phủ cả màn, đồng hồ của màn chờ nằm trên nó và mỗi phút đổi chỗ: phút nào nó ở ngay giữa thì từng bị báo (28/12/2026).
  const obscured = (top: string): Promise<boolean> => on("button{position:absolute;inset:40px}div{position:absolute;background:#fff}", `<button aria-label="Mở lại"></button><div style="${top}">14:05</div>`, async (p) => {
    await p.keyboard.press("Tab");
    return (await p.evaluate(probeFocus))!.obscured;
  });
  it("is covered when its ring is hidden somewhere, not when the ring shows all around", async () => {
    expect(await obscured("left:40%;top:40%;width:20%;height:20%")).toBe(false);
    for (const side of ["inset:0", "left:0;top:0;width:100%;height:60%", "left:0;bottom:0;width:100%;height:60%", "left:0;top:0;width:60%;height:100%", "right:0;top:0;width:60%;height:100%", "left:40%;top:0;width:20%;height:60%", "left:40%;bottom:0;width:20%;height:60%", "left:0;top:40%;width:60%;height:20%", "right:0;top:40%;width:60%;height:20%"])
      expect([side, await obscured(side)]).toEqual([side, true]);
  });
});

describe("text-covered: alpha of any color function", () => {
  const covered = (bg: string): Promise<number> => on(".s{display:grid;max-width:400px}.s>*{grid-area:1/1}.v{background:" + bg + "}", '<div class="s"><p>Chữ nằm dưới một lớp phủ.</p><div class="v"></div></div>', async (p) => (await coveredHits(p)).length);
  it("a see-through veil is not a cover, an opaque one is", async () => {
    for (const bg of ["oklch(1 0 0 / 0)", "color(srgb 1 1 1 / 0.2)", "lab(100 0 0 / 10%)", "oklch(1 0 0 / none)", "rgb(255 255 255 / 0)", "transparent"]) expect([bg, await covered(bg)]).toEqual([bg, 0]);
    for (const bg of ["oklch(1 0 0)", "oklch(1 0 0 / 0.9)", "color(srgb 1 1 1)", "#fff"]) expect([bg, await covered(bg)]).toEqual([bg, 1]);
  });
  it("a page too long for one call is measured in parts: the same findings, and the page back where it was (27/12/2026)", async () => {
    const part = (i: number): string => `<div class="s"><p>Chữ thứ ${i} nằm dưới một lớp phủ.</p><div class="v"></div></div><div style="height:900px"></div>`;
    await on(".s{display:grid;max-width:400px}.s>*{grid-area:1/1}.v{background:#fff}", [1, 2, 3, 4].map(part).join(""), async (p) => {
      await p.evaluate(() => scrollTo(0, 50));
      const whole = await coveredHits(p);
      expect(whole.map((h) => h.where)).toEqual([1, 2, 3, 4].map((i) => expect.stringContaining(`Chữ thứ ${i}`)));
      let calls = 0;
      const counted = { evaluate: (...a: Parameters<Page["evaluate"]>) => (calls++, p.evaluate(...a)) } as unknown as Page;
      expect(await coveredHits(counted, 0)).toEqual(whole);
      expect(calls).toBeGreaterThan(4);
      expect(await p.evaluate(() => scrollY)).toBe(50);
    });
  });
});

describe("standalone: CSS the page imports from its own <style>", () => {
  async function standalone(head: string): Promise<string> {
    const d = mkdtempSync(join(tmp, "sa-"));
    const body = '<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>t</title>' + head + "</head><body><main><p>Nội dung</p></main></body></html>";
    writeFileSync(join(d, "page.html"), body);
    writeFileSync(join(d, "site.css"), "p{background:#e6eefc}");
    writeFileSync(join(d, "chu.css"), "@font-face{font-family:X;src:local(Arial)}");
    const { server, origin } = await startServer(d);
    const p = await browser.newPage();
    try {
      await p.goto(origin + "/page.html");
      const a = await p.evaluate(probeStandalone, STANDALONE_TOKENS);
      const r = await runStandalone(browser, join(d, "page.html"), a, true, { width: 1280, height: 800 }, "light");
      return [...r.findings.map((f) => f.detail), ...r.notes].join("\n");
    } finally {
      await p.close();
      server.close();
    }
  }
  it("is reported when it does not load from a file", async () => {
    expect(await standalone('<style>@import url("site.css");</style>')).toContain("loses 1 stylesheet (site.css)");
    expect(await standalone('<style>@import "chu.css";</style>')).toContain("font stylesheets do not load (chu.css)");
  });
  it("is not when the page never had it, or it carries its own CSS", async () => {
    expect(await standalone('<style>@import "thieu.css"; p{color:red}</style>')).toBe("");
    expect(await standalone('<style>@import url("data:text/css,p{color:red}"); p{color:red}</style>')).toBe("");
  });
});

describe("font-unit: a rule on html", () => {
  const units = (css: string): Promise<string[]> => on(css, "<h1>Bảng giá</h1><p>Đoạn chữ</p>", async (p) => (await p.evaluate(probeFontUnit)).map((h) => h.where));
  it("does not hide itself or the rules after it", async () => {
    // Khổ 1280: 1,3vw = 16,64 px, lớn hơn 16 px nên phần theo khung nhìn thắng.
    expect(await units("html{font-size:max(16px,1.3vw)} h1{font-size:6vw}")).toEqual(["html", "h1"]);
    expect(await units(":root{font-size:1.3vw}")).toEqual([":root"]);
  });
  it("a rule on html that loses, or follows the reader, is not reported", async () => {
    expect(await units("html{font-size:1.3vw} html{font-size:100%} h1{font-size:6vw}")).toEqual(["h1"]);
    expect(await units("html{font-size:calc(1rem + 1vw)}")).toEqual([]);
  });
});

describe("color commands: arguments", () => {
  it("doi-mau creates the folder of --ra", async () => {
    const { out } = await run(["doi-mau", "--huong", "giay", "--nhan", "145", "--ra", "src/styles/giay.css"]);
    expect(out).toContain("pass: 63 pairs");
    expect(existsSync(join(tmp, "src", "styles", "giay.css"))).toBe(true);
  });
  it("an empty hue is refused, not read as 0", async () => {
    for (const bad of [["--nhan="], ["--nhan", " "], ["--nhan", "45", "--trung-tinh="]]) {
      const { out, code } = await run(["doi-mau", "--huong", "dem", ...bad, "--ra", "rong.css"]);
      expect(out).toContain("must be a hue between 0 and 360");
      expect(code).toBe(2);
    }
    expect(existsSync(join(tmp, "rong.css"))).toBe(false);
  });
  it("kiem-mau --huong without a file is a usage error; without the flag it checks the kit", async () => {
    const a = await run(["kiem-mau", "--huong", "giay"]);
    expect(a.out).toContain("--huong needs a file");
    expect(a.code).toBe(2);
    expect((await run(["kiem-mau"])).out).toContain("pass: 378 pairs");
  });
});

describe("Impeccable engine", () => {
  it("setup says which browser the engine opens (14/12/2026)", async () => {
    // Engine có sẵn (chính node), để setup không tải 20 MB trong test.
    const env = { ...process.env, IMPECCABLE_BIN: process.execPath, IMPECCABLE_BROWSER: undefined, PUPPETEER_EXECUTABLE_PATH: undefined, CHROME_PATH: undefined };
    const line = (out: string): string => /^impeccable_browser: (.*)$/m.exec(out)?.[1] ?? out;
    const plain = await run(["setup"], env);
    expect(plain.code).toBeUndefined();
    const via = /^browser: (.*)$/m.exec(plain.out)?.[1];
    // PC1: Edge theo kênh, engine tự tìm. CI: Chromium của Playwright, cổng đưa bản đầy đủ cho engine.
    if (via === "msedge" || via === "chrome") expect(line(plain.out)).toContain("itself");
    else expect(line(plain.out)).toContain("(the gate hands it to the engine)");
    expect(plain.out).toContain("status: \"ready: the gate can run every check on this machine\"");
    const mine = await run(["setup"], { ...env, CHROME_PATH: process.execPath });
    expect(line(mine.out)).toMatch(/^"?CHROME_PATH=/);
  });
  it("the engine browser line covers every case, and says what to do when the gate has nothing to hand", () => {
    expect(engineBrowserLine({ name: "CHROME_PATH", value: "/x/chrome" }, undefined, "msedge")).toEqual({ line: "CHROME_PATH=/x/chrome" });
    expect(engineBrowserLine(undefined, "/ms-playwright/chrome", "chromium (playwright)")).toEqual({ line: "/ms-playwright/chrome (the gate hands it to the engine)" });
    for (const via of ["msedge", "chrome"]) expect(engineBrowserLine(undefined, undefined, via).line).toContain("itself");
    // Chỉ có headless shell của Playwright: setup không biết engine có tự tìm được Chromium hay Brave không, nên không nói "none".
    const blind = engineBrowserLine(undefined, undefined, "chromium (playwright)");
    expect(blind.line).toMatch(/^not handed \(Playwright's full Chromium is not downloaded\)/);
    expect(blind.hint).toContain("npx playwright install chromium");
  });
  it("IMPECCABLE_BIN that does not exist is an error, not another engine in silence", async () => {
    const env = { ...process.env, IMPECCABLE_BIN: join(tmp, "khong-co.exe") };
    expect(() => findImpeccable(env)).toThrow(/IMPECCABLE_BIN does not exist/);
    const setup = await run(["setup", "--no-browser"], env);
    expect(setup.out).toContain("IMPECCABLE_BIN does not exist");
    expect(setup.out).not.toContain("ready");
    expect(setup.code).toBe(2);
    // Màn mở đầu vẫn hiện, ghi rõ chỗ sai.
    const home = await run([], env);
    expect(home.out).toContain("IMPECCABLE_BIN does not exist");
    expect(home.out).toContain("directions:");
    expect(home.code).toBeUndefined();
    // Rỗng coi như không đặt.
    expect(() => findImpeccable({ IMPECCABLE_BIN: "" })).not.toThrow();
  });
  it("an empty DK_HOME or IMPECCABLE_HOME counts as unset", () => {
    expect(dkCache({ DK_HOME: "" })).toBe(dkCache({}));
    const cwd = process.cwd();
    const exe = process.platform === "win32" ? "impeccable.exe" : "impeccable";
    mkdirSync(join(tmp, "bin", ENGINE_VERSION), { recursive: true });
    writeFileSync(join(tmp, "bin", ENGINE_VERSION, exe), "");
    process.chdir(tmp);
    try {
      expect(findImpeccable({ IMPECCABLE_HOME: "" })).not.toBe(join("bin", ENGINE_VERSION, exe));
    } finally {
      process.chdir(cwd);
    }
  });
  it("an unknown exit code with no findings is an error, not a clean page", async () => {
    // Engine giả: chính node, nạp sẵn một tệp in JSON rồi thoát với mã cần thử (chạy được cả Windows lẫn Linux).
    const prev = process.env["NODE_OPTIONS"];
    const fake = async (code: number, json: string): Promise<{ findings?: unknown[]; error?: string }> => {
      const f = join(tmp, "engine-" + code + ".cjs").replace(/\\/g, "/");
      writeFileSync(f, "require('fs').writeSync(1," + JSON.stringify(json) + ");process.exit(" + code + ")");
      process.env["NODE_OPTIONS"] = '--require "' + f + '"';
      try {
        return await runImpeccable(process.execPath, "http://127.0.0.1/", "1280x800");
      } finally {
        if (prev === undefined) delete process.env["NODE_OPTIONS"];
        else process.env["NODE_OPTIONS"] = prev;
      }
    };
    expect(await fake(0, "[]")).toEqual({ findings: [] });
    expect(await fake(2, '[{"antipattern":"a"}]')).toEqual({ findings: [{ antipattern: "a" }] });
    expect((await fake(1, "[]")).error).toBe("scan failed");
    const odd = await fake(101, "[]");
    expect(odd.findings).toBeUndefined();
    expect(odd.error).toMatch(/exit 101/);
  });
  it("an engine that cannot even be started is an error of the engine, not of the run (26/12/2026)", async () => {
    // Node ném lỗi ngay khi mở một .cmd (Windows, EINVAL); ở Linux thì báo qua sự kiện `error` (EACCES).
    const f = join(tmp, "engine.cmd");
    writeFileSync(f, "@echo []");
    expect((await runImpeccable(f, "http://127.0.0.1/", "1280x800")).error).toMatch(/spawn/);
  });
});

describe("image-density: srcset (26/12/2026)", () => {
  it("reads an address with a comma in it the way a browser does", async () => {
    const png = readFileSync(join(__dirname, "fixtures", "mat-do", "anh-390.png"));
    const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
    try {
      await p.route("http://anh.test/**", (r) => (r.request().url().endsWith("/") ? r.fulfill({ contentType: "text/html", body: '<!doctype html><img id="a" width="390" height="220" src="anh,w_390.png" srcset="anh,w_390.png 1x, anh,w_391.png 2x">' }) : /\/anh,w_39[01]\.png$/.test(r.request().url()) ? r.fulfill({ contentType: "image/png", body: png }) : r.fulfill({ status: 404 })));
      await p.goto("http://anh.test/");
      // Tệp cho mật độ 2 cũng chỉ rộng 390 px: mờ. Tách địa chỉ ở dấu phẩy thì đọc phải tệp không có và ảnh bị bỏ qua.
      expect((await p.evaluate(probeImageDensity, 2)).hits.map((h) => h.where)).toEqual(["img#a"]);
    } finally {
      await p.close();
    }
  });
});

describe("image-density: a slow server (27/12/2026)", () => {
  it("does not hide the last files: six are read at a time, each with its own 3 seconds", async () => {
    // Bản cho mật độ 2 chỉ được xin lúc đo, mỗi tệp mất nửa giây: xin cả 48 cùng lúc thì trình duyệt xếp hàng sáu kết nối và mười hai tệp cuối hết giờ.
    const png = readFileSync(join(__dirname, "fixtures", "mat-do", "anh-390.png"));
    const srv = createServer((q, s) => {
      if (q.url === "/") return void s.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html>${Array.from({ length: 48 }, (_, i) => `<img width="390" height="220" src="a.png?${i}" srcset="a.png?${i} 1x, b.png?${i} 2x">`).join("")}`);
      setTimeout(() => s.writeHead(200, { "content-type": "image/png" }).end(png), q.url!.startsWith("/b") ? 500 : 0);
    });
    await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
    const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
    try {
      await p.goto(`http://127.0.0.1:${(srv.address() as AddressInfo).port}/`);
      expect((await p.evaluate(probeImageDensity, 2)).hits).toHaveLength(48);
    } finally {
      await p.close();
      srv.closeAllConnections();
      srv.close();
    }
  }, 60_000);
});

describe("image-density: how large a picture is drawn (27/12/2026)", () => {
  const png = readFileSync(join(__dirname, "fixtures", "mat-do", "anh-390.png"));
  const read = async (html: string): Promise<Awaited<ReturnType<typeof probeImageDensity>>> => {
    const p = await browser.newPage({ viewport: { width: 200, height: 110 } });
    try {
      await p.route("http://anh.test/**", (r) => (r.request().url().endsWith("/") ? r.fulfill({ contentType: "text/html", body: `<!doctype html><style>body{margin:0}</style>${html}` }) : r.fulfill({ contentType: "image/png", body: png })));
      await p.goto("http://anh.test/");
      return await p.evaluate(probeImageDensity, 2);
    } finally {
      await p.close();
    }
  };
  it("a fixed background fills the screen, not its tall element; a photo turned 90 degrees keeps its own sides", async () => {
    // Tệp 390×220. Đo theo phần tử cao 3000 px, hay theo hộp bao của ảnh đã xoay, thì cả hai bị báo mờ oan.
    expect((await read('<div style="height:3000px;background:url(a.png) center/cover fixed"></div><div style="rotate:90deg"><img src="b.png" style="width:240px;height:60px"></div><img src="c.png" style="width:240px;height:60px;transform:rotate(-90deg)">')).hits).toEqual([]);
    expect((await read('<img id="a" src="b.png" style="width:300px;height:75px;transform:rotate(90deg)">')).hits.map((h) => h.where)).toEqual(["img#a"]);
  });
  it("a background at 100% width and the poster of a video count too", async () => {
    const { hits } = await read('<div id="n" style="width:400px;height:150px;background:url(a.png) center/100% no-repeat"></div><video id="v" poster="p.png" style="width:400px;height:226px"></video><div style="width:250px;height:141px;background:url(b.png) center/100% auto no-repeat"></div>');
    expect(hits.map((h) => h.where).sort()).toEqual(["div#n (background)", "video#v (poster)"]);
  });
  it("one file drawn a hundred times is read once; files beyond the eightieth are counted, not dropped", async () => {
    const anh = (n: number, src: (i: number) => string): string => Array.from({ length: n }, (_, i) => `<img src="${src(i)}" width="390" height="220">`).join("");
    const same = await read(anh(100, () => "a.png"));
    expect([same.hits.length, same.left]).toEqual([100, 0]);
    const many = await read(anh(93, (i) => `a.png?${i}`));
    expect([many.hits.length, many.left]).toEqual([80, 13]);
    expect(unread(many)).toBe("13 more image file(s), drawn smaller than the 80 read");
  }, 60_000);
});

describe("home", () => {
  it("names every browser the gate tries, in order", async () => {
    const env = { ...process.env, DK_BROWSER: undefined };
    expect((await run([], env)).out).toContain("Edge, else Chrome (playwright-core channel), else Playwright's Chromium");
    expect(readFileSync(join(__dirname, "..", "src", "browser.ts"), "utf8")).toContain('CHANNELS = ["msedge", "chrome"]');
  });
});
