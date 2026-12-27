// Cặp trang sai, đúng của các phép đo trong trang (22/12/2026), gọi thẳng hàm: thẻ bấm được cả khối, nhãn của công tắc tự dựng, liên kết bỏ qua sau
// bảng cookie, số thứ tự trong lịch, chữ có bóng và trang nhiều ảnh.
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser, startServer } from "../src/browser.js";
import { ariaStateWatch } from "../src/emulate.js";
import { keyboardPass, tabPass } from "../src/keyboard.js";
import { measurePixelText, pixelContrastPass, PX_BLOCKS } from "../src/pixelcontrast.js";
import { type NetWatch, settlePage, watchNetwork } from "../src/settle.js";
import { runActions } from "../src/steps.js";
import { stressPass } from "../src/stress.js";
import { root } from "./gate.js";

let browser: Browser;
let server: Server;
let origin = "";
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
  ({ server, origin } = await startServer(root));
}, 120_000);
afterAll(async () => {
  await browser.close();
  server.close();
});

async function on<T>(name: string, f: (page: Page, net: NetWatch) => Promise<T>, width = 1280, html?: string): Promise<T> {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  try {
    const net = watchNetwork(page);
    if (html === undefined) await page.goto(`${origin}/test/fixtures/${name}.html`, { waitUntil: "load" });
    else await page.setContent(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${name}</title></head><body>${html}</body></html>`);
    await settlePage(page, net);
    return await f(page, net);
  } finally {
    await page.close();
  }
}
const text = (l: Array<{ where: string; detail: string }>): string => l.map((x) => `${x.where}: ${x.detail}`).join("\n");

describe("keyboard", () => {
  it("a card that opens on a click while Tab only reaches its cart button", async () => {
    const bad = await on("the-bam-ca-khoi-sai", (p) => keyboardPass(p));
    expect(bad).toHaveLength(1);
    expect(text(bad)).toMatch(/article\.the .*opens on a click anywhere in it \(3 like this\), but the only Tab stops inside are buttons that do something else/);
    expect(text(await on("the-bam-ca-khoi-dung", (p) => keyboardPass(p)))).toBe("");
  });

  it("stays quiet on cards whose button is the card's own action", async () => {
    const card = (inner: string): string => `<div class="the" style="cursor:pointer;width:300px;padding:16px;border:1px solid" onclick="1"><p>Bó hoa hồng Đà Lạt</p>${inner}</div>`;
    const own = ["<button>Xem chi tiết</button>", '<button aria-label="Mở đơn hàng">→</button>', '<button aria-expanded="false">Bó hoa</button>', '<button aria-pressed="false">Thích</button>', "<button><h3>Bó hoa</h3></button>", '<a href="x.html">Bó hoa</a>', '<input type="checkbox" aria-label="Chọn">', "<button>Đóng</button>", '<button style="width:100%;height:120px">Đặt ngay</button>'];
    expect(text(await on("thẻ", (p) => keyboardPass(p, 30), 1280, own.map(card).join("")))).toBe("");
  });

  it("the label of a switch built from a div: fine when Tab reaches the switch", async () => {
    expect(text(await on("nhan-cong-tac-sai", (p) => keyboardPass(p)))).toMatch(/label#nb .*has a click listener but Tab never reaches it/);
    expect(text(await on("nhan-cong-tac-dung", (p) => keyboardPass(p)))).toBe("");
  });
});

describe("skip-link", () => {
  it("does not count the buttons of a cookie notice as the first Tab stops", async () => {
    expect(text(await on("bo-qua-sau-cookie-sai", (p) => tabPass(p)))).toMatch(/none of the first 3 Tab stops skips them/);
    expect(text(await on("bo-qua-sau-cookie-dung", (p) => tabPass(p)))).toBe("");
  });

  it("a cookie policy link in the navigation is not a notice", async () => {
    const nav = '<nav><a href="a.html">Hoa</a> <a href="cookie.html">Cookie</a> <a href="c.html">Chậu</a> <a href="d.html">Phân</a> <a href="e.html">Bài viết</a></nav><a href="#nd">Bỏ qua tới nội dung</a><main id="nd"><h1>Hoa</h1></main>';
    expect(text(await on("nav cookie", (p) => tabPass(p), 1280, nav))).toMatch(/skips them/);
  });
});

describe("stress: numbers", () => {
  it("days of a calendar do not grow three digits, amounts in the same grid do", async () => {
    expect(text(await on("so-thu-tu-dung", (p, n) => stressPass(p, n)))).toBe("");
    const bad = await on("so-thu-tu-sai", (p, n) => stressPass(p, n));
    expect(bad).toHaveLength(5);
    expect(text(bad)).toContain("with three more digits");
  });

  it("does not tell people to break ordinary words letter by letter", () => {
    const src = readFileSync(join(root, "src/stress.ts"), "utf8");
    expect(/fix: "add overflow-wrap: (\w[\w-]*)/.exec(src)?.[1]).toBe("break-word");
  });
});

describe("aria-state", () => {
  it("also watches a button that appears two seconds late, as the click itself does", async () => {
    const late = '<div id="g"></div><script>setTimeout(()=>{document.getElementById("g").innerHTML=\'<button id="b" aria-expanded="false" onclick="this.nextElementSibling.hidden=!this.nextElementSibling.hidden">Câu hỏi</button><p hidden>Trả lời.</p>\'},2000)</script>';
    const aria = ariaStateWatch();
    expect(await on("nút muộn", (p, n) => runActions(p, [{ click: "#b" }], n, [aria.watch]), 1280, late)).toBeUndefined();
    expect(text(aria.findings)).toMatch(/button#b .*aria-expanded stays "false"/);
  });
});

describe("contrast-px", () => {
  it("measures text with a shadow: a faint one does not make white on a light picture readable, a dark halo does", async () => {
    for (const w of [1280, 390]) {
      const bad = await on("bong-chu-mo-sai", (p) => pixelContrastPass(p), w);
      expect(bad.map((x) => x.where), String(w)).toHaveLength(2);
      expect(text(bad)).toContain("its shadow included");
      expect(text(await on("bong-chu-dam-dung", (p) => pixelContrastPass(p), w)), String(w)).toBe("");
      expect(await on("bong-chu-dam-dung", (p) => measurePixelText(p), w), String(w)).toHaveLength(2);
    }
  });

  it("finds the unreadable card among eighteen, and says how many blocks it left out when there are too many", async () => {
    const bad = await on("nhieu-anh-sai", (p) => pixelContrastPass(p));
    expect(bad).toHaveLength(1);
    expect(text(await on("nhieu-anh-dung", (p) => pixelContrastPass(p)))).toBe("");
    const left: number[][] = [];
    const note = (n: number, of: number): void => void left.push([n, of]);
    await on("nhieu-anh-dung", (p) => pixelContrastPass(p, note));
    expect(left).toEqual([]);
    const many = `<main style="background:linear-gradient(#fff,#f4f4f4)">${Array.from({ length: PX_BLOCKS + 5 }, (_, i) => `<p style="margin:0">Dòng chữ thứ ${i}</p>`).join("")}</main>`;
    await on("nhiều", (p) => pixelContrastPass(p, note), 1280, many);
    expect(left).toEqual([[5, PX_BLOCKS + 5]]);
  });

  it("measures text under a see-through link that covers the whole card, which axe leaves open (27/12/2026)", async () => {
    const bad = await on("duoi-tam-trong-sai", (p) => pixelContrastPass(p));
    expect(bad.map((x) => x.where)).toEqual(['p.gia "Còn 12 ổ"']);
    expect(text(bad)).toContain("text #9a9a9a over #ffffff is 2.8");
    expect(text(await on("duoi-tam-trong-dung", (p) => pixelContrastPass(p)))).toBe("");
    // Ba thẻ cùng kiểu: mỗi màu chữ trên mỗi nền đo một khối (tên bánh, mô tả, số còn). Chữ ngoài thẻ thì axe đo được, không lặp lại.
    expect((await on("duoi-tam-trong-dung", (p) => measurePixelText(p))).map((x) => x.where)).toEqual(['h2 "Bánh mì bơ tỏi"', 'p "Nướng lúc sáu giờ sáng."', 'p.gia "Còn 12 ổ"']);
  });

  it("text behind an open dialog is not measured, the text of the dialog is", async () => {
    const page = (mau: string): string => `<main style="background:#fff"><p style="color:#bbb">Chữ nhạt nằm khuất phía dưới</p></main><dialog style="position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;border:0;background:#000;color:${mau}"><p>Mười giờ kém năm</p><button style="position:absolute;inset:0;width:100%;height:100%;background:none;border:0" aria-label="Mở lại"></button></dialog><script>document.querySelector("dialog").showModal();</script>`;
    expect((await on("tối", (p) => pixelContrastPass(p), 1280, page("#3a3a3a"))).map((x) => x.where)).toEqual(['p "Mười giờ kém năm"']);
    expect(await on("rõ", (p) => measurePixelText(p), 1280, page("#808080"))).toHaveLength(1);
    // Hộp nhỏ: chữ của trang còn thấy qua lớp mờ, nhưng lúc này không ai đọc nó, và trạng thái chưa mở hộp đã đo.
    const nho = readFileSync(join(root, "test/fixtures/duoi-tam-trong-sai.html"), "utf8").replace("</body>", '<dialog style="top:auto"><p>Đã thêm vào giỏ</p></dialog><script>document.querySelector("dialog").showModal();</script></body>');
    expect(await on("hộp nhỏ", (p) => pixelContrastPass(p), 1280, nho)).toEqual([]);
  });
});
