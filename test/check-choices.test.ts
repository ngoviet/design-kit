// Ba phép đo lấy từ triết lý thiết kế (26/12/2026): nhãn đứng gần ô nào, mấy nút tranh nhau, ô đồng ý bật sẵn.
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { primaryFinding, probeConsent, probeLabelGap, probePrimaries } from "../src/choices.js";
import { checkMany } from "./gate.js";

describe("check: choices", () => {
  it("reports consent already given, labels as near to the field before, and four main buttons; passes the same form done right", async () => {
    const { of } = await checkMany(["lua-chon-sai", "lua-chon-dung"], "--viewports", "390,1280", "--no-hover", "--no-density", "--focus", "0", "--touch", "0");
    const where = (check: string): string[] => of("lua-chon-sai", check).map((l) => l.match(/,(?:consent-default|label-gap|primary-count),("(?:[^"\\]|\\.)*"|[^,]*),/)?.[1]?.replace(/\\?"/g, "") ?? l);
    expect(where("consent-default").sort()).toEqual(["Nhận email khuyến mãi mỗi tuần", "Phân tích", "Tôi đồng ý với điều khoản sử dụng"]);
    expect([...new Set(where("label-gap"))].sort()).toEqual(["label Email", "label Tỉnh thành"]);
    expect(of("lua-chon-sai", "primary-count").join("\n")).toMatch(/4 different buttons are filled in one screen/);
    for (const c of ["consent-default", "label-gap", "primary-count"]) expect(of("lua-chon-dung", c)).toEqual([]);
  }, 120_000);
});

describe("choices, in one page", () => {
  let browser: Browser;
  let page: Page;
  beforeAll(async () => {
    ({ browser } = await launchBrowser(process.env));
    page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  }, 60_000);
  afterAll(() => browser.close());
  const body = (html: string): Promise<void> => page.setContent(`<!doctype html><html lang="vi"><body style="margin:0;font:16px/1.5 sans-serif;background:#fff;color:#111">${html}</body></html>`);
  const FILL = "background:#1d4ed8;color:#fff;border:0;min-height:44px;padding:0 16px";
  const nut = (names: string[], attr = ""): string => names.map((n) => `<button style="${FILL}" ${attr}>${n}</button>`).join(" ");

  it("a refusal that is on, a locked choice and a chosen language are not consent by default", async () => {
    await body(`<fieldset><legend>Cookie</legend><label><input type="radio" name="c" checked>Từ chối tất cả</label></fieldset>
      <label><input type="checkbox" checked disabled>Tôi đồng ý lưu cookie</label>
      <label><input type="radio" name="n" checked>Tiếng Việt</label>
      <label><input type="checkbox" checked>Đang khuyến mãi</label>
      <button role="switch" aria-checked="true">Chế độ tối</button>`);
    expect(await page.evaluate(probeConsent)).toEqual([]);
    await body('<button role="switch" aria-checked="true" aria-label="Chia sẻ dữ liệu với đối tác">Bật</button>');
    expect((await page.evaluate(probeConsent)).map((h) => h.where)).toEqual(['"Chia sẻ dữ liệu với đối tác Bật"']);
  });
  it("reads yes and no by the question above them, and 'không bắt buộc' is not required (27/12/2026)", async () => {
    const hoi = (cau: string, chon: string, khac: string): string => `<fieldset><legend>${cau}</legend><label><input type="radio" name="a" checked>${chon}</label><label><input type="radio" name="a">${khac}</label></fieldset>`;
    const o = (nhan: string): string => `<label><input type="checkbox" checked>${nhan}</label>`;
    const found = async (html: string): Promise<[string, number]> => (await body(html), [html, (await page.evaluate(probeConsent)).length]);
    for (const q of [
      hoi("Cookie phân tích", "Tắt", "Bật"), hoi("Nhận bản tin khuyến mãi?", "Không", "Có"), hoi("Marketing cookies", "Off", "On"),
      // "Nhận" ở đây là nhận hàng, và "Có" chỉ trả lời câu hỏi của nhóm.
      hoi("Chọn cách nhận", "Nhận tại cửa hàng (ưu đãi 10%)", "Giao tận nơi"), hoi("Bạn có gửi xe không?", "Có", "Không"),
      // Chọn cách trả tiền, bộ lọc, và tin về chính đơn hàng: không cái nào là xin gửi quảng cáo.
      hoi("Trả tiền bằng", "Ví MoMo, nhận ưu đãi 20.000đ", "Tiền mặt"), '<div role="radiogroup" aria-label="Trả tiền bằng"><div role="radio" aria-checked="true">Ví MoMo, nhận ưu đãi 20.000đ</div><div role="radio" aria-checked="false">Tiền mặt</div></div>', o("Chỉ hiện sản phẩm mới"), o("Nhận tin nhắn khi thợ sắp tới"), o("Email me when my order ships"),
    ]) expect(await found(q)).toEqual([q, 0]);
    for (const q of [
      hoi("Cookie phân tích", "Bật", "Tắt"), hoi("Nhận bản tin khuyến mãi?", "Có", "Không"), hoi("Marketing cookies", "On", "Off"), hoi("Tin từ tiệm", "Nhận email ưu đãi mỗi tuần", "Không nhận"),
      o("Tôi đồng ý chia sẻ dữ liệu với đối tác quảng cáo (không bắt buộc)"), o("Marketing cookies (not required)"),
      o("Nhận email về sản phẩm mới"), o("Đăng ký nhận tin từ cửa hàng"), o("Email me with news and offers"), o("Subscribe to our mailing list"),
    ]) expect(await found(q)).toEqual([q, 1]);
  });
  it("counts what stands out: not selected tabs, not rows of a list, not a pale button; in an open dialog only its own", async () => {
    await body(`<nav>${nut(["Một", "Hai", "Ba"])}</nav><div role="tablist">${nut(["Ngày", "Tuần", "Tháng"], 'role="tab"')}</div><main>${nut(["Lưu"])}${nut(["Bật", "Tắt"], 'aria-pressed="true"')}<button style="background:#eef">Huỷ</button><ul>${["A", "B", "C"].map((x) => `<li>${nut([`Mua ${x}`])}</li>`).join("")}</ul></main>`);
    expect(await page.evaluate(probePrimaries)).toEqual(["Lưu", "Mua A"]);
    await body(`${nut(["Một", "Hai", "Ba"])}<dialog id="d">${nut(["Xoá"])}<button>Giữ lại</button></dialog><script>document.getElementById("d").showModal()</script>`);
    expect(await page.evaluate(probePrimaries)).toEqual(["Xoá"]);
    expect(primaryFinding(["Một", "Hai"])).toBeUndefined();
  });
  it("goes by the words on the button, and by the color a gradient makes (27/12/2026)", async () => {
    // Sáu thẻ món viết bằng div, nút nào cũng là "Thêm"; tên đầy đủ chỉ trình đọc màn hình nghe.
    await body(["Phở bò", "Bún chả", "Bánh mì", "Cơm tấm", "Gỏi cuốn", "Bún riêu"].map((x) => `<div><p>${x}</p>${nut(["Thêm"], `aria-label="Thêm ${x} vào giỏ"`)}</div>`).join(""));
    expect(await page.evaluate(probePrimaries)).toEqual(["Thêm"]);
    const ten = ["Đăng ký học thử", "Xem lịch học", "Gọi tư vấn"];
    const nen = (mau: string, chu: string): string => ten.map((x) => `<button style="min-height:44px;padding:0 16px;border:0;color:${chu};background:linear-gradient(90deg,${mau})">${x}</button>`).join(" ");
    await body(nen("#1d4ed8,#7c3aed", "#fff"));
    expect(await page.evaluate(probePrimaries)).toEqual(ten);
    await body(nen("#f5f5f4,#fafaf9", "#111"));
    expect(await page.evaluate(probePrimaries)).toEqual([]);
  });
  it("color swatches are not main buttons, and a bar stuck to the screen is counted on its own (27/12/2026)", async () => {
    const mau = ["#111", "#1b3a6b", "#7a1f2b", "#3d5a2a"].map((c, i) => `<button aria-label="Màu ${i + 1}" style="width:44px;height:44px;border:0;border-radius:50%;background:${c}"></button>`).join("");
    await body(mau + nut(["Thêm vào giỏ"]));
    expect(await page.evaluate(probePrimaries)).toEqual(["Thêm vào giỏ"]);
    // Từ chối và đồng ý cùng cỡ là đúng luật: hai nút của thanh cookie không cộng vào nút của trang.
    const thanh = `<section style="position:fixed;inset:auto 0 0;background:#fff">${nut(["Từ chối", "Đồng ý"])}</section>`;
    await body(nut(["Đặt bánh"]) + thanh);
    expect(primaryFinding(await page.evaluate(probePrimaries))).toBeUndefined();
    await body(nut(["Đặt bánh", "Xem thực đơn", "Gọi cho tiệm"]) + thanh);
    expect(await page.evaluate(probePrimaries)).toEqual(["Đặt bánh", "Xem thực đơn", "Gọi cho tiệm"]);
  });
  it("the heading of a section stands between two fields without being one (27/12/2026)", async () => {
    const o = (id: string, ten: string): string => `<div style="display:grid;gap:14px"><label for="${id}">${ten}</label><input id="${id}"></div>`;
    const trang = (giua: string): string => `<form style="width:300px">${o("a", "Họ và tên")}${giua}${o("b", "Số nhà, tên đường")}</form>`;
    // Tiêu đề cách nhãn 8 px, gần hơn 14 px từ nhãn tới ô của nó, nhưng nó là tên của cả nhóm, không phải ô trước.
    await body(trang('<h2 style="margin:48px 0 8px">Địa chỉ giao</h2>'));
    expect(await page.evaluate(probeLabelGap)).toEqual([]);
    // Tiêu đề viết bằng thẻ p cũng vậy. Dòng báo lỗi in đậm của ô trước thì là phần của ô trước.
    await body(trang('<p style="margin:48px 0 8px;font-weight:700;font-size:18px">Địa chỉ giao</p>'));
    expect(await page.evaluate(probeLabelGap)).toEqual([]);
    for (const p of ['<p style="margin:48px 0 8px">Ghi đúng như trên giấy tờ</p>', '<p style="margin:4px 0 8px;font-weight:700">Họ tên còn thiếu</p>']) {
      await body(trang(p));
      expect([p, (await page.evaluate(probeLabelGap)).map((h) => h.where)]).toEqual([p, ['label "Số nhà, tên đường"']]);
    }
  });
  it("side labels, floating labels and the first field of a form say nothing about the gap", async () => {
    await body(`<form style="display:grid;gap:4px;width:300px"><label for="a">Tên</label><input id="a">
      <div style="display:flex;gap:8px"><label for="b">Tuổi</label><input id="b"></div>
      <div style="position:relative"><input id="c" style="padding-top:20px"><label for="c" style="position:absolute;top:2px;left:4px;font-size:12px">Nghề</label></div></form>`);
    expect(await page.evaluate(probeLabelGap)).toEqual([]);
  });
  it("a bar floating over the form is not what comes before a label (26/12/2026: the order bar of gio-hang)", async () => {
    const o = (id: string, ten: string): string => `<div style="display:grid;gap:8px"><label for="${id}">${ten}</label><input id="${id}" style="height:44px;box-sizing:border-box"></div>`;
    // Đáy của thanh cách nhãn thứ hai 6 px, gần hơn 8 px từ nhãn tới ô của nó; ô thật đứng trước cách 24 px.
    const trang = (kieu: string): string => `<form style="display:grid;gap:24px;width:300px">${o("a", "Họ và tên")}${o("b", "Số điện thoại")}</form><div style="${kieu};left:0;width:300px;top:70px;height:24px;background:#fff"><button style="height:24px;padding:0 8px">Đặt hàng</button></div>`;
    await body(trang("position:fixed"));
    expect(await page.evaluate(probeLabelGap)).toEqual([]);
    await body(trang("position:absolute"));
    expect((await page.evaluate(probeLabelGap)).map((h) => h.where)).toEqual(['label "Số điện thoại"']);
  });
});
