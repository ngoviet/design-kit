// Trạng thái sau cú bấm mà trang vẫn y nguyên thì không phải là trạng thái nào cả; `expect` nói thứ phải thấy (31/12/2026).
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { parseSteps, type StepAction } from "../src/steps.js";
import { BASE, cell, own, pageRows, run } from "./gate.js";

const D = ".design-kit/test/tra-loi";
const ONE = [...BASE, "--viewports", "390", "--touch", "0", "--no-density", "--no-hover", "--jobs", "6"];
const html = (body: string, script = "", css = ""): string => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trang thử</title><style>body{margin:0;padding:24px;font:16px/1.6 system-ui;color:#111;background:#fff}button,a,input,label,summary{min-height:44px;font:inherit}${css}</style></head><body><main><h1>Trang thử</h1>${body}</main><script>const $=(i)=>document.getElementById(i);${script}</script></body></html>`;
const nut = (id: string, chu = id): string => `<p><button type="button" id="${id}">${chu}</button></p>`;

/** Các trạng thái của một trang, đo trong một lượt. Trả: trạng thái nào có dòng `steps` cứng, và lời của dòng đó. */
async function states(page: string, list: Record<string, StepAction[]>, ...extra: string[]): Promise<{ bad: Record<string, string>; out: string; code: number | undefined }> {
  const steps = JSON.stringify(Object.entries(list).map(([name, d]) => ({ name, do: d })));
  const { out, code } = await run(["check", `${D}/${page}.html`, ...ONE, "--steps", steps, ...extra]);
  const bad = Object.fromEntries(Object.keys(list).flatMap((s) => {
    const l = pageRows(out, page, "steps", s);
    return l.length ? [[s, l.join("\n").replace(/\\"/g, '"')]] : [];
  }));
  return { bad, out, code };
}

let d = "";
beforeAll(() => {
  d = own("tra-loi");
});

describe("a state whose last click changed nothing", () => {
  it("is a hard finding: dead button, dead link, dead key, a form sent to nobody", async () => {
    writeFileSync(join(d, "chet.html"), html(
      `<label for="ten">Tên</label> <input id="ten">${nut("gui", "Gửi")}${nut("song", "Có gợn sóng")}${nut("mang", "Gọi máy chủ")}<p><span class="meo"><button type="button" id="ra">Có mẹo</button><i>Mẹo hiện khi rê</i></span></p><p><a href="#" id="thang">Xem</a> <a href="#khong-co" id="lac">Xem nữa</a></p><form><label for="q">Tìm</label> <input id="q" name="q"><button id="ve">Tìm</button></form>`,
      `$("song").onclick=(e)=>{const s=document.createElement("span");e.target.append(s);s.animate([{opacity:1},{opacity:0}],200);setTimeout(()=>s.remove(),250)};$("mang").onclick=()=>fetch("chet.html");$("lac").onclick=()=>{}`,
      ".meo i{visibility:hidden}.meo:hover i{visibility:visible}",
    ));
    const { bad, out, code } = await states("chet", {
      nut: [{ click: "#gui" }],
      "go-roi-gui": [{ fill: ["#ten", "Hà"] }, { click: "#gui" }],
      "cho-them": [{ click: "#gui" }, { wait: 400 }],
      song: [{ click: "#song" }],
      mang: [{ click: "#mang" }],
      "re-co-meo": [{ click: "#ra" }],
      "neo-rong": [{ click: "#thang" }],
      "neo-lac": [{ click: "#lac" }],
      phim: [{ press: ["#ten", "F9"] }],
      "ve-chinh-no": [{ fill: ["#q", "ao"] }, { click: "#ve" }],
    }, "--strict");
    expect(Object.keys(bad)).toEqual(["nut", "go-roi-gui", "cho-them", "song", "mang", "re-co-meo", "neo-rong", "neo-lac", "phim", "ve-chinh-no"]);
    for (const [name, l] of Object.entries(bad)) expect(l, name).toMatch(/^ {2}hard,/);
    expect(bad["nut"]).toContain("the page looks the same after click #gui as before it");
    expect(bad["ve-chinh-no"]).toContain("click #ve only loaded the page again");
    // Không đo lại màn đầu dưới tên trạng thái, và nói vì sao.
    expect(out).toContain("its steps did not reach this state at any size");
    expect(code).toBe(1);
  }, 240_000);

  it("is measured when the page, or the browser for it, answered", async () => {
    writeFileSync(join(d, "ben-kia.html"), html("<p>Trang bên kia.</p>"));
    writeFileSync(join(d, "song.html"), html(
      [
        `<p id="tb" hidden>Đã nhận</p><p id="thoang"></p>`,
        ...["chu", "lop", "chinh-no", "hop", "vao-o", "in", "chep", "tep", "hen-dai", "hen-ngan", "mat-nhanh", "toi", "lac-the", "noi", "bao", "them-hinh"].map((x) => nut(x)),
        '<nav class="menu"><button type="button" id="menu">Mục</button><ul><li>Một</li></ul></nav>',
        '<form id="bat"><label for="mail">Thư</label> <input id="mail" type="email" required><button id="gui-bat">Gửi thư</button></form>',
        '<p><a href="tel:19001000" id="goi">Gọi</a> <a href="ben-kia.html" target="_blank" id="the-moi">Thẻ mới</a> <a href="ben-kia.html" id="sang">Sang trang</a> <a href="#tb-neo" id="neo">Tới neo</a></p><h2 id="tb-neo">Neo</h2>',
        '<div role="tablist" aria-label="Kỳ"><button role="tab" aria-selected="true" id="tab">Tháng này</button></div>',
        '<p><input type="radio" name="r" id="r1" checked><label for="r1" id="nhan-r1">Một</label></p>',
        '<p><input type="checkbox" id="o"><label for="o" id="nhan-o">Nhớ</label></p>',
        '<details><summary id="gap">Thêm</summary>Chi tiết</details>',
        '<button type="button" popovertarget="nho" id="mo-nho">Mở nhỏ</button><div popover id="nho">Hộp nhỏ</div>',
        '<dialog id="d" aria-label="Hộp"><p>Trong hộp</p><button type="button" id="dong">Đóng</button></dialog>',
        `<the-bam></the-bam><div style="height:1800px"></div>${nut("len-dau")}`,
      ].join(""),
      `$("chu").onclick=()=>{$("tb").hidden=false};$("lop").onclick=()=>{$("tb").className="moi"};$("chinh-no").onclick=(e)=>{e.target.textContent="Đã thích"};$("hop").onclick=()=>$("d").showModal();$("dong").onclick=()=>$("d").close();$("vao-o").onclick=()=>$("mail").focus();$("len-dau").onclick=()=>scrollTo(0,0);$("them-hinh").onclick=(e)=>e.target.append(document.createElement("hr"));$("in").onclick=()=>window.print();$("chep").onclick=()=>navigator.clipboard?.writeText("x").catch(()=>{});$("tep").onclick=()=>{const i=document.createElement("input");i.type="file";i.click()};$("hen-dai").onclick=()=>setTimeout(()=>{$("tb").hidden=false},1300);$("hen-ngan").onclick=()=>setTimeout(()=>{$("tb").hidden=false},850);$("mat-nhanh").onclick=()=>{$("thoang").textContent="Đã chép";setTimeout(()=>{$("thoang").textContent=""},300)};$("toi").onclick=()=>{const s=new CSSStyleSheet();s.replaceSync("body{background:#111;color:#eee}");document.adoptedStyleSheets=[s]};$("lac-the").onclick=()=>document.querySelector("h1").animate([{translate:"0"},{translate:"9px"},{translate:"0"}],200);$("noi").onclick=()=>new Audio("x.mp3").play().catch(()=>{});$("bao").onclick=()=>alert("Đã nhận");$("bat").onsubmit=(e)=>e.preventDefault();customElements.define("the-bam",class extends HTMLElement{connectedCallback(){const r=this.attachShadow({mode:"open"});r.innerHTML='<button type="button" id="trong">Trong bóng</button><p></p>';r.getElementById("trong").onclick=()=>{r.querySelector("p").textContent="Đã bấm"}}})`,
      ".menu ul{display:none}.menu:focus-within ul{display:block}",
    ));
    const bam = (...ids: string[]): Record<string, StepAction[]> => Object.fromEntries(ids.map((x) => [x, [{ click: `#${x}` }]]));
    const { bad, out } = await states("song", {
      ...bam("chu", "lop", "chinh-no", "hop", "vao-o", "len-dau", "in", "chep", "tep", "hen-dai", "hen-ngan", "mat-nhanh", "toi", "lac-the", "noi", "bao", "them-hinh", "menu", "gui-bat", "goi", "the-moi", "sang", "neo", "tab", "nhan-r1", "nhan-o", "gap", "mo-nho", "trong"),
      // Ô đang gõ dở đã có focus: bóng báo của trình duyệt là dấu hiệu duy nhất.
      "gui-sai": [{ fill: ["#mail", "abc"] }, { press: ["#mail", "Enter"] }],
      dong: [{ click: "#hop" }, { click: "#dong" }],
      "tab-phim": [{ press: ["#mail", "Tab"] }],
      "chi-dien": [{ fill: ["#mail", "a@b.vn"] }],
      "bam-roi-dien": [{ click: "#mail" }, { fill: ["#mail", "a@b.vn"] }],
      "chi-re": [{ hover: "#chu" }],
    });
    expect(bad).toEqual({});
    // Hàm answer.ts đặt trên trang từng trùng tên với hàm của emulate.ts: mọi trạng thái sau một cú bấm mất phép đo forced-colors, mà không bài thử nào đỏ.
    expect(cell(out, "forced-colors")).not.toContain("not measured");
    expect(out).not.toContain("is not a function");
    // Hẹn giờ dài: không phải lỗi, nhưng vẫn nói là màn sau đó chưa ai đo.
    expect(out).toContain("a timer changed the page soon after these steps");
  }, 400_000);

  it("waits for a server that has not answered yet, but not for a stream that was open before the click", async () => {
    const server = createServer(() => undefined);
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    try {
      const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const goi = (path: string): string => `fetch("${at}/${path}").then((r)=>r.text()).then(()=>{$("goi").textContent="Đã trả lời"})`;
      writeFileSync(join(d, "cham.html"), html(nut("goi", "Hỏi"), `$("goi").onclick=()=>${goi("hoi")}`));
      writeFileSync(join(d, "luong.html"), html(nut("goi", "Hỏi"), goi("luong")));
      const hoi: Record<string, StepAction[]> = { hoi: [{ click: "#goi" }] };
      expect((await states("cham", hoi)).bad).toEqual({});
      expect(Object.keys((await states("luong", hoi)).bad)).toEqual(["hoi"]);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }, 300_000);

  it("takes the browser's own bubble on an empty required field for an answer", async () => {
    writeFileSync(join(d, "bong-bao.html"), html('<form><label for="q">Tên</label> <input id="q" required></form>', 'document.querySelector("form").onsubmit=(e)=>e.preventDefault()'));
    const gui: Record<string, StepAction[]> = { trong: [{ press: ["#q", "Enter"] }], "du-chu": [{ fill: ["#q", "Hà"] }, { press: ["#q", "Enter"] }] };
    expect(Object.keys((await states("bong-bao", gui)).bad)).toEqual(["du-chu"]);
  }, 240_000);

  it("says nothing when the change may be inside a canvas or a frame; a player with controls answers by itself", async () => {
    writeFileSync(join(d, "khung.html"), html(`<canvas id="c" width="200" height="80" role="img" aria-label="Biểu đồ"></canvas>${nut("ve", "Vẽ")}`, '$("ve").onclick=()=>$("c").getContext("2d").fillRect(0,0,50,50)'));
    writeFileSync(join(d, "khung-con.html"), html(`<iframe src="ben-kia.html" title="Khung con"></iframe>${nut("ve", "Vẽ")}`));
    writeFileSync(join(d, "khung-an.html"), html(`<canvas hidden></canvas>${nut("ve", "Vẽ")}`));
    const ve: Record<string, StepAction[]> = { ve: [{ click: "#ve" }] };
    expect((await states("khung", ve)).bad).toEqual({});
    expect((await states("khung-con", ve)).bad).toEqual({});
    expect(Object.keys((await states("khung-an", ve)).bad)).toEqual(["ve"]);
  }, 240_000);
});

describe("steps: expect", () => {
  it("passes when it is there, waits for it, and names what it saw instead", async () => {
    writeFileSync(join(d, "thay.html"), html(
      `<label for="ten">Tên</label> <input id="ten">${nut("gui", "Gửi")}<p class="tb" hidden>Ẩn</p><p class="tb" id="tb" style="text-transform:uppercase"></p>`,
      '$("gui").onclick=()=>setTimeout(()=>{$("tb").innerHTML="Đã nhận&nbsp;đơn <b>số 7</b>"},700)',
    ));
    const { bad, out } = await states("thay", {
      dung: [{ click: "#gui" }, { expect: ".tb" }],
      "dung-chu": [{ click: "#gui" }, { expect: [".tb", "đã nhận đơn số 7"] }],
      "dung-o": [{ fill: ["#ten", "Hà"] }, { expect: ["#ten", "Hà"] }],
      "khong-co": [{ click: "#gui" }, { expect: "#loi" }],
      "dang-an": [{ expect: "p[hidden]" }],
      "sai-chu": [{ click: "#gui" }, { expect: ["#tb", "Đã huỷ đơn"] }],
      "sai-bo-chon": [{ expect: "p[" }],
    });
    expect(Object.keys(bad)).toEqual(["khong-co", "dang-an", "sai-chu", "sai-bo-chon"]);
    expect(bad["khong-co"]).toMatch(/^ {2}hard,.*expect #loi failed: not seen after 5 s, no element matches/);
    expect(bad["dang-an"]).toContain("not seen after 5 s, the element that matches is not visible");
    expect(bad["sai-chu"]).toMatch(/expect #tb → Đã huỷ đơn failed: not seen after 5 s, it says "đã nhận đơn số 7"/i);
    expect(bad["sai-bo-chon"]).not.toContain("not seen after");
    expect(cell(out, "steps")).toMatch(/^4 hard/);
  }, 240_000);

  it("reads the format, and refuses one that says nothing", () => {
    const one = (a: unknown): string => JSON.stringify([{ name: "a", do: [a] }]);
    expect(parseSteps(one({ expect: "#tb" }), "x")[0]!.do).toEqual([{ expect: "#tb" }]);
    expect(parseSteps(one({ expect: ["#tb", "Đã nhận"] }), "x")[0]!.do).toEqual([{ expect: ["#tb", "Đã nhận"] }]);
    for (const a of [{ expect: "" }, { expect: ["#tb", ""] }, { expect: ["#tb"] }, { expect: 3 }, { expect: ["", "x"] }]) expect(() => parseSteps(one(a), "x"), JSON.stringify(a)).toThrow(/not valid/);
  });
});
