// Bấm xong sang màn mới mà tiêu đề của màn đó nằm khuất (01/01/2027). Mỗi trang sai có một trang đúng đứng ngay cạnh.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { beforeAll, describe, expect, it } from "vitest";
import { arrivalWatch } from "../src/arrival.js";
import type { StepAction } from "../src/steps.js";
import { BASE, cell, own, pageRows, run } from "./gate.js";

const D = ".design-kit/test/man-moi";
const ONE = [...BASE, "--viewports", "390", "--touch", "0", "--no-density", "--no-hover", "--jobs", "6"];
const html = (body: string, script = "", css = ""): string => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trang thử</title><style>body{margin:0;padding:24px;font:16px/1.6 system-ui;color:#111;background:#fff}button,a,input{min-height:44px;font:inherit}.cao{height:1400px}h2{font-size:32px;line-height:40px}${css}</style></head><body>${body}<script>const $=(i)=>document.getElementById(i);${script}</script></body></html>`;
const nut = (...ids: string[]): string => ids.map((id) => `<p><button type="button" id="${id}">${id}</button></p>`).join("");

/** Màn đầu cao hơn màn hình, nút ở cuối; màn sau cũng cao như thế, nên đổi tại chỗ thì người dùng đứng ở cuối màn sau. */
const two = (buttons: string[], more = ""): string => `<main><h1>Học bơi</h1><section id="b1"><h2>Chọn lớp</h2><p>Lớp cơ bản</p><p>Lớp nâng cao</p><div class="cao"></div>${nut(...buttons)}</section><section id="b2" tabindex="-1" hidden><h2 id="t2" tabindex="-1">Đã nhận đơn đăng ký của bé Minh</h2><p>Mã đơn HB</p><p>Buổi đầu sáng thứ Bảy</p><p>Mang theo kính bơi</p><div class="cao"></div><p><label for="ghi">Lời nhắn</label> <input id="ghi"></p><p><button type="button" id="tiep-theo">Xem lịch</button></p></section>${more}</main>`;
const SANG = 'const sang=()=>{$("b1").hidden=true;$("b2").hidden=false};const im={preventScroll:true};';

/** Các trạng thái của một trang, đo trong một lượt. Trả: trạng thái nào có dòng `view-title`, và lời của dòng đó. */
async function states(page: string, list: Record<string, StepAction[]>, ...extra: string[]): Promise<{ bad: Record<string, string>; out: string }> {
  const steps = JSON.stringify(Object.entries(list).map(([name, d]) => ({ name, do: d })));
  const { out } = await run(["check", `${D}/${page}.html`, ...ONE, "--steps", steps, ...extra]);
  // Thao tác hỏng thì không có dòng nào để đọc, và "không báo" thành vô nghĩa.
  for (const s of Object.keys(list)) expect(pageRows(out, page, "steps", s), `${page} #${s}`).toEqual([]);
  const bad = Object.fromEntries(Object.keys(list).flatMap((s) => {
    const l = pageRows(out, page, "view-title", s);
    return l.length ? [[s, l.join("\n").replace(/\\"/g, '"')]] : [];
  }));
  return { bad, out };
}
const bam = (...ids: string[]): Record<string, StepAction[]> => Object.fromEntries(ids.map((x) => [x, [{ click: `#${x}` }]]));

let d = "";
beforeAll(() => {
  d = own("man-moi");
});

describe("a new view whose heading is out of sight", () => {
  it("is a soft finding, whether the page moved focus to it or did nothing at all", async () => {
    const ids = ["tieu-de", "khoi", "lich-su", "dong-dau", "phia-duoi", "quen-het"];
    writeFileSync(join(d, "sai.html"), html(
      two([...ids, "hoi"], '<dialog id="hop" aria-labelledby="hh"><h2 id="hh">Gửi đơn này?</h2><button type="button" id="gui">Gửi</button></dialog><div role="status" id="bao"></div>'),
      `${SANG}$("tieu-de").onclick=()=>{sang();$("t2").focus(im)};$("khoi").onclick=()=>{sang();$("b2").focus(im)};$("lich-su").onclick=()=>{history.pushState({},"");sang();$("t2").focus(im);scrollTo(0,0);history.back()};$("dong-dau").onclick=()=>{sang();$("t2").focus(im);scrollTo(0,scrollY+$("t2").getBoundingClientRect().top+30)};$("phia-duoi").onclick=()=>{sang();$("b2").style.paddingTop="1200px";scrollTo(0,0);$("t2").focus(im)};$("quen-het").onclick=sang;$("hoi").onclick=()=>$("hop").showModal();$("gui").onclick=()=>{$("hop").close();sang();$("bao").innerHTML="<h2>Đã gửi</h2>"}`,
    ));
    const { bad, out } = await states("sai", {
      ...bam(...ids),
      phim: [{ press: ["#tieu-de", "Enter"] }],
      "con-doi": [{ click: "#tieu-de" }, { wait: 50 }, { expect: ["#t2", "Đã nhận đơn"] }],
      "qua-hop": [{ click: "#hoi" }, { click: "#gui" }],
    });
    expect(Object.keys(bad)).toEqual([...ids, "phim", "con-doi", "qua-hop"]);
    for (const [name, l] of Object.entries(bad)) expect(l, name).toMatch(/^ {2}soft,.*h2#t2 "Đã nhận đơn/);
    expect(bad["tieu-de"]).toContain("click #tieu-de opens a new view and moves focus to this heading, but the heading is out of sight above the screen");
    expect(bad["tieu-de"]).toContain("preventScroll");
    expect(bad["lich-su"]).toContain("history.scrollRestoration");
    expect(bad["phia-duoi"]).toContain("out of sight below the screen");
    expect(bad["quen-het"]).toContain("keeps the old scroll position");
    expect(bad["quen-het"]).not.toContain("moves focus");
    expect(cell(out, "view-title")).toBe("9 soft");
  }, 240_000);

  it("is found inside a scrolling app shell and inside a component, by --fresh as well", async () => {
    writeFileSync(join(d, "vo.html"), html(two(["tieu-de", "sat-mep"]), `${SANG}$("tieu-de").onclick=()=>{sang();$("t2").focus(im)};$("sat-mep").onclick=()=>{$("tieu-de").click();const m=document.querySelector("main");m.scrollTop+=$("t2").getBoundingClientRect().top-30}`, "body{padding:0;height:100dvh;display:grid;grid-template-rows:80px 1fr}body::before{content:'';background:#ddd}main{overflow-y:auto;padding:24px}"));
    writeFileSync(join(d, "bong.html"), html(
      "<main><h1>Học bơi</h1><dang-ky></dang-ky></main>",
      `customElements.define("dang-ky",class extends HTMLElement{connectedCallback(){const r=this.attachShadow({mode:"open"});r.innerHTML='<section id="a"><h2>Chọn lớp</h2><p>Lớp cơ bản</p><div style="height:1400px"></div><button id="tieu-de">Gửi</button></section><section id="b" hidden><h2 id="t2" tabindex="-1">Đã nhận đơn</h2><p>Mã đơn HB</p><div style="height:1400px"></div><p>Hết</p></section>';r.getElementById("tieu-de").onclick=()=>{r.getElementById("a").hidden=true;r.getElementById("b").hidden=false;r.getElementById("t2").focus({preventScroll:true})}}})`,
    ));
    for (const [page, ids] of [["vo", ["tieu-de", "sat-mep"]], ["bong", ["tieu-de"]]] as const) for (const how of [[], ["--fresh"]]) {
      const { bad } = await states(page, bam(...ids), ...how);
      for (const id of ids) expect(bad[id] ?? "", `${page} #${id} ${how.join()}`).toMatch(/h2#t2 "Đã nhận đơn.*out of sight above the screen/);
    }
  }, 240_000);
});

describe("stays quiet", () => {
  it("when the page scrolled to the heading, or led people to something they can see", async () => {
    const ids = ["cuon", "cuon-muon", "khoi-cuon", "dong-hai", "toi-nut", "giau", "giau-cao", "giau-boc", "mien", "an-chu"];
    writeFileSync(join(d, "dung.html"), html(
      two(ids, '<h2 id="doc" class="an" tabindex="-1" hidden>Đã sang bước hai</h2><h2 id="doc-cao" class="cao-tit" tabindex="-1" hidden>Đã sang bước hai</h2><div class="an"><h2 id="doc-boc" tabindex="-1" hidden>Đã sang bước hai</h2></div>'),
      `${SANG}$("cuon").onclick=()=>{sang();$("t2").focus(im);$("t2").scrollIntoView()};$("cuon-muon").onclick=()=>{sang();$("t2").focus(im);setTimeout(()=>$("t2").scrollIntoView(),450)};$("khoi-cuon").onclick=()=>{sang();$("b2").focus(im);scrollTo(0,0)};$("dong-hai").onclick=()=>{sang();$("t2").focus(im);scrollTo(0,scrollY+$("t2").getBoundingClientRect().top+10)};$("toi-nut").onclick=()=>{sang();$("tiep-theo").focus()};const doc=(nut,id)=>{$(nut).onclick=()=>{sang();$(id).hidden=false;$(id).focus(im)}};doc("giau","doc");doc("giau-cao","doc-cao");doc("giau-boc","doc-boc");$("mien").onclick=()=>{$("b2").dataset.viewOk="màn sau mở ở chỗ đang đọc dở";sang();$("t2").focus(im)};$("an-chu").onclick=()=>{sang();$("t2").focus()}`,
      ".cao-tit{position:absolute;top:-9999px}.an{position:absolute;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}",
    ));
    const { bad, out } = await states("dung", {
      ...bam(...ids),
      // Playwright tự cuộn tới ô vừa điền: chỗ cuộn lúc đó không phải của trang.
      "dien-tiep": [{ click: "#cuon" }, { fill: ["#ghi", "Bé sợ nước"] }],
    });
    expect(bad).toEqual({});
    expect(cell(out, "view-title")).toBe("ok");
  }, 240_000);

  it("when it is still the same view: an error, a counter, a dialog, a list that lost a row, another page", async () => {
    writeFileSync(join(d, "ben-kia.html"), html("<main><h1>Trang bên kia</h1><p>Đã sang trang.</p></main>"));
    writeFileSync(join(d, "cung-man.html"), html(
      `<main tabindex="-1" id="m"><h1>Phiếu sửa máy</h1>${nut("xem-duoi")}<div><h2 id="dem" tabindex="-1">Còn 5 phiếu, 2 phiếu gấp</h2><p id="ghi-chu"></p></div><p id="loi" role="alert"></p><div id="ds"><h3>Kho</h3><p>Hai máy</p><p>Một quạt</p><h3>Sảnh</h3><p>Ba đèn</p></div><p>Máy lạnh phòng họp</p><p>Máy in tầng hai</p><p>Quạt trần sảnh</p><p id="cuoi">Cửa cuốn kho</p><div class="cao"></div><p><label for="ten">Tên máy</label> <input id="ten"></p><p id="chu">Bấm vào chữ này</p>${nut("sai", "xoa", "xoa-ve-dau", "mo-hop", "them", "doi-loai")}<p><a id="sang-trang" href="ben-kia.html">Sang trang</a></p><section id="moi"></section><section id="duoi"><h2>Lịch tuần này</h2><p>Thứ hai nghỉ</p><p>Thứ ba sửa quạt</p><p>Thứ tư sửa đèn</p></section></main><dialog id="hop" aria-labelledby="hh"><h2 id="hh">Xoá phiếu này?</h2><button type="button" id="dong">Xoá</button></dialog>`,
      `const bot=(s)=>{$("cuoi").remove();$("dem").textContent=s;$("ghi-chu").textContent="Vừa bỏ một phiếu"};$("sai").onclick=()=>{$("loi").textContent="Thiếu tên máy";$("ten").focus()};$("xoa").onclick=()=>bot("Còn 4 phiếu đang chờ");$("xoa-ve-dau").onclick=()=>{bot("Còn 4 phiếu, 1 phiếu gấp");$("dem").focus({preventScroll:true})};$("mo-hop").onclick=()=>$("hop").showModal();$("dong").onclick=()=>{$("hop").close();bot("Chỉ còn vài phiếu")};$("them").onclick=()=>{$("moi").innerHTML="<h2>Phiếu vừa thêm</h2><p>Bơm nước</p>"};$("chu").onclick=()=>{$("dem").textContent="Đang xem cả tháng"};$("doi-loai").onclick=()=>{$("ds").innerHTML="<h3>Tầng ba</h3><p>Bốn bàn</p><p>Sáu ghế</p><h3>Tầng tư</h3><p>Hai tủ</p>"};$("xem-duoi").onclick=()=>{$("duoi").innerHTML="<h2>Việc của tháng sau</h2><p>Thay lọc gió</p><p>Kiểm bình chữa cháy</p><p>Bảo dưỡng thang máy</p>"}`,
    ));
    const { bad } = await states("cung-man", {
      ...bam("sai", "xoa", "xoa-ve-dau", "mo-hop", "them", "doi-loai", "xem-duoi", "sang-trang", "chu"),
      "xoa-qua-hop": [{ click: "#mo-hop" }, { click: "#dong" }],
    });
    expect(bad).toEqual({});
  }, 240_000);
});

it("says so when it could not watch the page, instead of passing it", async () => {
  await expect(arrivalWatch([{ click: "#gui" }]).findings({} as Page)).rejects.toThrow("could not be watched");
  // Trạng thái không bấm gì thì không có màn mới nào để hỏi.
  expect(await arrivalWatch([{ fill: ["#ten", "Hà"] }]).findings({} as Page)).toEqual([]);
});
