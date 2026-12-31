// Chữ in chồng lên chữ (31/12/2026): bảng giá có số tiền đè lên tên hàng từng qua cổng với 0 phát hiện.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { clashHits } from "../src/clash.js";
import { BASE, own, rows, run } from "./gate.js";

let browser: Browser;
beforeAll(async () => {
  ({ browser } = await launchBrowser(process.env));
}, 120_000);
afterAll(() => browser.close());

const BASE_CSS = "body{margin:0;padding:24px;font:16px/1.6 system-ui,sans-serif;color:#1a1a1a;background:#fff}.h{position:relative;width:320px;height:48px}.g{position:absolute;left:60px;top:0;color:#b00020}";
/** Thân trang → các dòng phát hiện, gọn: "trên | dưới". */
async function clash(body: string, css = "", scroll = 0): Promise<string[]> {
  const page = await browser.newPage({ viewport: { width: 390, height: 700 } });
  try {
    await page.setContent(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Thử</title><style>${BASE_CSS}${css}</style></head><body>${body}</body></html>`);
    if (scroll) await page.evaluate((y) => scrollTo(0, y), scroll);
    const list = await clashHits(page);
    expect(await page.evaluate(() => Math.round(scrollY))).toBe(scroll);
    return list.map((h) => `${h.where} | ${/text of (.*?)(?: \(\d+ pairs| with nothing)/.exec(h.value)?.[1]}${/\(\d+ pairs/.test(h.value) ? ` ×${/\((\d+)/.exec(h.value)![1]}` : ""}`);
  } finally {
    await page.close();
  }
}
const HAI = '<div class="h"><span id="ten">Thay màn hình máy tính</span><b class="g" id="gia">450.000 đ</b></div>';

describe("text printed over text", () => {
  it("is found: absolute, negative margin, a grid cell, a squeezed line, in a shadow root, in a fixed panel, far down the page", async () => {
    expect(await clash(HAI)).toEqual(['b#gia "450.000 đ" | span#ten "Thay màn hình máy tính"']);
    // Không có gì đặt tuyệt đối.
    expect(await clash('<div style="display:flex;width:240px"><span id="ten" style="white-space:nowrap">Thay màn hình máy tính</span><b id="gia" style="margin-left:-90px;white-space:nowrap">450.000 đ</b></div>')).toHaveLength(1);
    expect(await clash('<div style="display:grid"><span id="ten" style="grid-area:1/1">Thay màn hình máy tính</span><b id="gia" style="grid-area:1/1;padding-left:40px">450.000 đ</b></div>')).toHaveLength(1);
    // Hai dòng dính vào nhau, lệch 6 px.
    expect(await clash('<p id="mot" style="margin:0;line-height:6px">Nhận sửa tại nhà</p><p id="hai" style="margin:0;line-height:6px">Bảo hành sáu tháng</p>')).toHaveLength(1);
    // Một đoạn văn tự đè lên nó: chiều cao dòng quá nhỏ.
    expect(await clash('<p id="mot" style="margin:0;width:150px;line-height:.4">Lắp ổ cứng, chép dữ liệu sang máy mới</p>')).toHaveLength(1);
    expect(await clash('<div id="v"></div><script>document.getElementById("v").attachShadow({mode:"open"}).innerHTML=\'<div style="position:relative"><i id="a">Đang chờ hàng về</i><b id="b" style="position:absolute;left:20px;top:0">Còn 3 cái</b></div>\'</script>')).toEqual(['div::shadow b#b "Còn 3 cái" | div::shadow i#a "Đang chờ hàng về"']);
    expect(await clash(`<div style="position:fixed;inset:auto 0 0 0;background:#eee">${HAI}</div>`)).toHaveLength(1);
    expect(await clash(`<div style="height:3000px"></div>${HAI}`)).toHaveLength(1);
    // Menu mở ra mà quên nền: chữ của menu lẫn với chữ của trang.
    expect(await clash('<div class="h"><span id="ten">Mục trong trang này dài</span><ul style="position:absolute;top:0;left:0;margin:0;padding:0;list-style:none"><li id="m">Đơn đã giao xong</li></ul></div>')).toHaveLength(1);
    expect(await clash('<div style="position:relative;writing-mode:vertical-rl;width:40px;height:300px"><span id="ten">Thay màn hình máy tính</span><b id="gia" style="position:absolute;right:0;top:40px">450.000 đ</b></div>')).toHaveLength(1);
    expect(await clash('<p style="writing-mode:vertical-rl;font-size:40px;line-height:.4;height:330px;margin:0">Xuân về trên phố, Tết đến ngoài hiên</p>')).toHaveLength(1);
    // Chữ ngang in qua một cột chữ dọc.
    expect(await clash('<div style="position:relative;height:300px"><span style="writing-mode:vertical-rl;font-size:32px">Xuân về trên phố</span><b style="position:absolute;left:0;top:80px;font-size:32px;line-height:1">Tết đến</b></div>')).toHaveLength(1);
    // Hai màu khác nhau mà cả hai đều đọc được trên nền trắng, và chữ tô chuyển màu.
    expect(await clash(HAI, "#ten{color:#0b57d0}#gia{color:#1a1a1a}")).toHaveLength(1);
    expect(await clash(HAI, "#gia{color:transparent;background:linear-gradient(#b00020,#700);-webkit-background-clip:text;background-clip:text}")).toHaveLength(1);
  });

  it("on a page too big for one go it carries on where it stopped, and says so when it could not look at every place", async () => {
    // Bốn nhãn có nền đứng trước: phải thử từng cái mới biết là không sao. Chỗ hỏng thật nằm cuối.
    const nhan = HAI.replace('id="gia"', 'style="background:#fff"').repeat(4);
    const page = await browser.newPage({ viewport: { width: 390, height: 700 } });
    try {
      const at = async (body: string, max?: number): Promise<[number, number]> => {
        let unsure = 0;
        await page.setContent(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Thử</title><style>${BASE_CSS}</style></head><body>${body}</body></html>`);
        return [(await clashHits(page, () => void unsure++, -1, max)).length, unsure];
      };
      expect(await at(nhan + HAI)).toEqual([1, 0]);
      expect(await at(nhan)).toEqual([0, 0]);
      expect(await at(nhan + HAI, 3)).toEqual([0, 1]);
      expect(await at(HAI + nhan, 3)).toEqual([1, 0]);
    } finally {
      await page.close();
    }
  });

  it("counts a repeated layout once, and gives the page back where it was", async () => {
    const hang = Array.from({ length: 5 }, (_, i) => `<div class="h"><span class="ten">Việc số ${i} trong bảng giá</span><b class="g">${i + 1}50.000 đ</b></div>`).join("");
    expect(await clash(`<div style="height:900px"></div>${hang}<div style="height:900px"></div>`, "", 300)).toEqual(['b.g "150.000 đ" | span.ten "Việc số 0 trong bảng giá" ×5']);
  });

  it("is not: a layer with a background, tight headings, effects, faint numerals, what cannot be seen", async () => {
    const good: Record<string, [string, string?]> = {
      "nhãn có nền": [HAI, "#gia{background:#fff}"],
      "nhãn có nền từ khung bao": [HAI.replace("<b ", '<div style="position:absolute;inset:0;background:#fffbe6"><b ').replace("</b>", "</b></div>")],
      "nền vẽ bằng ::before": [HAI, "#gia::before{content:'';position:absolute;inset:-4px;background:#fff;z-index:-1}#gia{isolation:isolate}"],
      "tiêu đề ba dòng sát nhau": ['<h1 style="font-size:40px;line-height:1;margin:0"><span style="display:block">Ổn định, giữ ấm</span><span style="display:block">Ẩm thực Huế</span><span style="display:block">Ghé quán</span></h1>'],
      "tiêu đề rất sát, 0,8": ['<h1 style="font-size:40px;line-height:.8;margin:0"><span style="display:block">Giữ ấm</span><span style="display:block">Ghé quán</span></h1>'],
      "một tiêu đề tự xuống dòng, 0,8": ['<h1 style="font-size:40px;line-height:.8;margin:0;width:200px">Giữ ấm cả mùa đông, ghé quán</h1>'],
      "chữ cái đầu lớn bằng ::first-letter": ['<p class="m">Nhà nằm trong ngõ, đi bộ ba phút là ra tới bờ sông.</p>', ".m::first-letter{float:left;font-size:56px;line-height:.8}"],
      "chỉ số trên, chữ cái đầu lớn": ['<p>Diện tích 25 m<sup>2</sup> và H<sub>2</sub>O</p><p><span style="float:left;font-size:56px;line-height:.8">N</span>hà nằm trong ngõ, đi bộ ba phút là ra tới bờ sông.</p>'],
      "số lớn mờ sau tiêu đề": ['<div class="h"><span style="position:absolute;font-size:96px;line-height:1;top:-20px;color:#e8e8e8">01</span><h2 style="position:relative;margin:0">Chọn ngày giao</h2></div>'],
      "số lớn mờ bằng opacity": ['<div class="h"><span style="position:absolute;font-size:96px;line-height:1;top:-20px;opacity:.1">01</span><h2 style="position:relative;margin:0">Chọn ngày giao</h2></div>'],
      "bóng chữ, cùng một câu": ['<div class="h"><b>Mở cửa cả tuần</b><b class="g">Mở cửa cả tuần</b></div>', ".g{left:2px}"],
      "chữ gợi ý sau chữ đang gõ": ['<div class="h"><span>quạt đứng loại nhỏ</span><span class="g" style="left:0">quạt đứng</span></div>'],
      "hai lớp sao": ['<div class="h"><span>★★★★★</span><span class="g" style="left:0;overflow:hidden;width:60px">★★★★★</span></div>'],
      "lớp đang ẩn": [HAI, "#gia{opacity:0}"],
      "lớp cắt về không": [HAI, "#gia{clip-path:inset(50%)}"],
      "chữ dành cho máy đọc": [HAI, "#gia{width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}"],
      "bị hộp cắt mất đúng chỗ chồng": ['<div class="h" style="display:flex"><span style="width:60px;overflow:hidden;white-space:nowrap">Thay màn hình máy tính</span><b>450.000 đ</b></div>'],
      "con dấu xoay": [HAI, "#gia{rotate:-14deg}"],
      "con dấu xoay bằng transform": [HAI, "#gia{transform:rotate(-14deg)}"],
      "thanh dính trong suốt trên nội dung": ['<header style="position:fixed;top:24px;left:24px"><b>Thực đơn hôm nay</b></header><p style="margin:0">Cà phê sữa đá, bạc xỉu</p>'],
      "thẻ lật hai mặt": ['<div class="h" style="transform-style:preserve-3d"><span style="position:absolute;backface-visibility:hidden">Mặt trước tấm thẻ</span><span style="position:absolute;backface-visibility:hidden;transform:rotateY(180deg)">Lời giải nằm đây</span></div>'],
      "trang trí đã khai aria-hidden": [HAI.replace('id="gia"', 'id="gia" aria-hidden="true"')],
      "đã ghi lý do": [HAI.replace('class="h"', 'class="h" data-overlap-ok="hiệu ứng chữ chồng của áp phích"')],
      "tiêu đề chữ dọc tự xuống cột, 0,8": ['<h1 style="writing-mode:vertical-rl;font-size:40px;line-height:.8;height:330px;margin:0">Xuân về trên phố, Tết đến ngoài hiên</h1>'],
      // Bỏ hết điều kiện hình học thì vẫn không báo: Chromium không nhận điểm nào thuộc cả hai cột. Dòng này canh cho điều đó còn đúng.
      "hai cột chữ dọc sát nhau": ['<div style="writing-mode:vertical-rl;font-size:40px;line-height:.9;height:600px"><span style="display:block">Xuân về trên phố</span><span style="display:block">Tết đến ngoài hiên</span></div>'],
      "hai ô cạnh nhau": ['<div style="display:flex;gap:4px"><span>Thay màn hình</span><b>450.000 đ</b></div>'],
      "chạm mép vài điểm ảnh": ['<div style="display:flex"><span>Thay màn hình</span><b style="margin-left:-4px">450.000 đ</b></div>'],
      "chữ trong hình SVG": ['<svg width="200" height="40"><text x="0" y="20">Tháng một</text><text x="10" y="20">Tháng hai</text></svg>'],
    };
    for (const [name, [body, css]] of Object.entries(good)) expect(await clash(body, css), name).toEqual([]);
  });

  it("in the gate: a hard row under text-covered, at every size where it happens, and --strict exits 1", async () => {
    const d = own("chu-de-chu");
    writeFileSync(join(d, "gia.html"), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bảng giá</title><style>body{margin:0;padding:24px;font:16px/1.6 system-ui;color:#1a1a1a;background:#fff}.r{position:relative}.r b{position:absolute;right:0;top:0}</style></head><body><main><h1>Bảng giá</h1><p class="r">Lắp ổ cứng, chép dữ liệu sang máy mới<b>650.000 đ, trả sau</b></p></main></body></html>`);
    const { out, code } = await run(["check", ".design-kit/test/chu-de-chu/gia.html", ...BASE, "--viewports", "390,1280", "--touch", "0", "--no-density", "--no-hover", "--strict"]);
    // Màn rộng thì số tiền nằm tận mép phải, không đè lên gì.
    expect(rows(out, "text-covered").join("\n")).toMatch(/^ {2}hard,text-covered,.*is printed over the text of p\.r.*,light\/390$/);
    expect(code).toBe(1);
  }, 120_000);
});
