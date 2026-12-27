// Thanh dính, khoá hướng, tự phát tiếng, tự xin quyền.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { onloadFinding } from "../src/onload.js";
import { lockedOrientation, stickyFinding } from "../src/sizes.js";
import { BASE, check, own, pageRows, rows, run } from "./gate.js";

describe("sticky and orientation", () => {
  it("allows 30% of the height, 40% on a low screen", () => {
    const s = (share: number) => ({ share, parts: [{ where: "header", height: 100 }] });
    expect(stickyFinding(s(0.3), 1280, 720)).toBeUndefined();
    expect(stickyFinding(s(0.32), 1280, 720)).toMatch(/take 32% of a 1280x720 screen \(limit 30%\): header 100px/);
    expect(stickyFinding(s(0.39), 844, 390)).toBeUndefined();
    expect(stickyFinding(s(0.35), 900, 470)).toBeUndefined();
    expect(stickyFinding(s(0.35), 900, 480)).toMatch(/limit 30%/);
    expect(stickyFinding(s(0.42), 844, 390)).toMatch(/limit 40%/);
  });
  it("reports bars that stay stuck after scrolling, and a manifest that locks the orientation", async () => {
    const out = await check("man-thap-sai");
    expect(rows(out, "sticky").join("\n")).toMatch(/1280x720,"stuck bars take 40% .*header 120px, div\.loc 72px, footer 96px/);
    expect(rows(out, "orientation").join("\n")).toContain('\\"portrait\\" locks');
  }, 120_000);
  it("a button half under the field of a stuck bar is not too small, since scrolling clears it; one covered for good is (27/12/2026)", async () => {
    // Ô nhập trong thanh dính cắt ngang nút thứ mười sáu, còn hở 14px; nút tròn 28px thì không có gì ở bốn góc hộp; thẻ góp ý nằm giữa mép phải,
    // cùng đầu trang dính, thì che nút lúc nó được cuộn ra giữa màn và ra hai mép. Hai trang cuối thì cuộn không cứu được: liên kết đè lên nút, chỉ hở 12px; và vỏ khoá cuộn (overflow: hidden), mã
    // cuộn được mà ngón tay thì không, nút trả tiền chỉ hở 16px trên thanh đáy.
    const nut = (n: number): string => Array.from({ length: n }, (_, i) => `<button type="button">Xem ngày ${i + 1}</button>`).join("");
    const bot = (kieu: string): string => `<style>main button{width:28px;height:28px;padding:0;${kieu}}</style><main><h1>Giỏ hàng</h1>${Array.from({ length: 40 }, (_, i) => `<button type="button" aria-label="Bớt món ${i + 1}">−</button>`).join("")}</main>`;
    const pages: Record<string, string> = {
      thanh: `<main><h1>Lịch sử mạng</h1>${nut(60)}</main><footer><input name="hoi" aria-label="Hỏi thêm"></footer>`,
      tron: `${bot("margin:0 0 20px;border-radius:50%")}<footer><input name="hoi" aria-label="Hỏi thêm"></footer>`,
      giua: `<header style="position:sticky;top:0;height:60px;background:#dde">Tiệm gỗ An Khê</header>${bot("margin:0 16px 20px auto")}<button type="button" style="position:fixed;right:0;top:50%;width:44px;height:120px;margin:-60px 0 0;padding:0">Góp ý</button><footer><input name="hoi" aria-label="Hỏi thêm"></footer>`,
      de: `<main><h1>Lịch sử mạng</h1>${nut(3)}<div class="bi-de"><button type="button">Xem ngày 4</button><a class="the" href="#ngay-4">Mở ngày 4</a></div>${nut(3)}</main>`,
      khoa: `<style>html,body,main{height:100%;overflow:hidden}body{position:relative}.truoc{height:calc(100dvh - 120px)}p{margin:0}.sau{height:700px}.day{position:absolute;inset:auto 0 0}</style><main><h1>Thanh toán</h1><div class="truoc"><p>Kiểm tra lại địa chỉ rồi trả tiền.</p></div><button type="button">Trả tiền ngay</button><p class="sau">Đơn sẽ tới trong ngày.</p></main><div class="day"><input name="ma" aria-label="Mã giảm giá" style="height:64px"></div>`,
    };
    const d = own("dinh-che-nut");
    for (const [name, body] of Object.entries(pages)) {
      writeFileSync(join(d, `${name}.html`), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lịch sử</title><style>body{margin:0;font:1rem/1.5 system-ui;color:#111;background:#fff}h1{height:40px;margin:0;font-size:1.25rem}button{display:block;box-sizing:border-box;width:300px;height:44px;margin:0 0 4px;font:inherit}footer{position:sticky;bottom:0;height:70px;background:#dde}.bi-de{position:relative}.the{position:absolute;top:12px;left:0;width:300px;height:80px;background:#dde}input{display:block;width:100%;font:inherit;height:44px;box-sizing:border-box}</style></head><body>${body}</body></html>`);
    }
    const { out } = await run(["check", ".design-kit/test/dinh-che-nut", ...BASE, "--jobs", "2", "--viewports", "390x844"]);
    expect(out).toContain("5 pages");
    for (const p of ["thanh", "tron", "giua"]) expect([p, rows(out, "axe").filter((l) => l.includes(`/${p}.html`))]).toEqual([p, []]);
    for (const p of ["de", "khoa"]) expect([p, rows(out, "axe").filter((l) => l.includes(`/${p}.html`)).join("\n")]).toEqual([p, expect.stringMatching(/target-size.*partially obscured/)]);
  }, 120_000);
  it("and every scroller is back where it was afterwards, the one around a slot too (27/12/2026)", async () => {
    // Khung cuộn nằm trong shadow root, nội dung nằm ngoài và lọt vào qua <slot>. Bỏ sót nó thì trang đứng ở giữa danh sách cho mọi phép đo sau và ảnh chụp.
    const d = own("khung-cuon-slot");
    writeFileSync(join(d, "a.html"), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lịch sử</title><style>body{margin:0;font:1rem/1.5 system-ui;color:#111;background:#fff}h1{height:40px;margin:0;font-size:1.25rem}vo-app{display:block;height:100dvh}main button{display:block;box-sizing:border-box;width:300px;height:44px;margin:0 0 4px;font:inherit}footer{position:sticky;bottom:0;height:70px;background:#dde}input{display:block;width:100%;font:inherit;height:44px;box-sizing:border-box}</style></head><body><vo-app><main><h1>Lịch sử mạng</h1>${Array.from({ length: 60 }, (_, i) => `<button type="button">Xem ngày ${i + 1}</button>`).join("")}</main><footer><input name="hoi" aria-label="Hỏi thêm"></footer></vo-app>
<script>customElements.define("vo-app", class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: "open" }).innerHTML = '<style>div{height:100%;overflow:auto}</style><div tabindex="0" role="region" aria-label="Nội dung"><slot></slot></div>'; } });</script></body></html>`);
    const { out } = await run(["check", ".design-kit/test/khung-cuon-slot/a.html", ...BASE, "--viewports", "390x844,1280x844", "--focus", "0", "--touch", "0", "--no-density", "--no-hover"]);
    expect(rows(out, "axe"), out).toEqual([]);
    // Dấu vân lúc về lại khổ rộng nhất phải trùng lần nạp đầu.
    expect(out).not.toContain("resize in place not used");
  }, 120_000);
  it("the sweep measures stuck bars on low screens too", async () => {
    const out = await check("man-thap-sai", "--viewports", "390", "--sweep");
    expect(rows(out, "sticky").join("\n")).toMatch(/844x390,"stuck bars take 7\d%/);
    expect(rows(out, "sticky").join("\n")).toMatch(/640x360,/);
  }, 120_000);
  it("leaves side columns, decoration, an app shell that scrolls itself, live regions, sticky blocks not stuck yet, a menu opened by a step, and orientation any", async () => {
    const out = await check("man-thap-dung", "--viewports", "390,1280x720", "--steps", '[{"name":"mo","do":[{"click":"#mo"}]}]');
    expect(out).toContain("#mo,");
    expect(out).toContain("sticky,soft,ok");
    expect(out).toContain("orientation,soft,ok");
  }, 120_000);
  it("a sticky bar on a page that does not scroll takes no room; in a shell that scrolls itself, or fixed, it still does (25/11/2026)", async () => {
    // Chín trang trong một lượt: chín lượt nối nhau từng quá 120 giây lúc máy bận (27/12/2026).
    const bar = "<header><h1>Đăng nhập</h1></header>";
    const SHELL = "html,body{height:100%}body{display:flex;flex-direction:column}nav{height:56px;flex:none}main{overflow:auto;flex:1;padding:16px 0;border-top:3px solid}header{position:sticky;top:0}";
    const pane = (inner: string): string => `<nav>Ứng dụng</nav><main>${inner}</main>`;
    const pages: Record<string, [css: string, body: string, want: "none" | RegExp]> = {
      ngan: ["header{position:sticky;top:0}", `<main>${bar}<p>Trang ngắn hơn một màn.</p></main>`, "none"],
      "co-dinh": ["header{position:fixed;top:0;left:0;right:0}", `${bar}<main style="padding-top:310px"><p>Trang ngắn hơn một màn.</p></main>`, /stuck bars take/],
      "vo-cuon": ["html,body{height:100%}.vo{height:100vh;overflow:auto}header{position:sticky;top:0}", `<main class="vo">${bar}<p style="height:2400px">Vỏ tự cuộn.</p></main>`, /stuck bars take/],
      // Vỏ app có thanh tiêu đề: thanh dính ở mép khung cuộn (kể cả đệm và viền của nó), không phải ở mép màn.
      khung: [SHELL, pane(`${bar}<p style="height:2400px">Khung cuộn dưới thanh tiêu đề.</p>`), /header 300px/],
      "khung-day": [`${SHELL}header{top:auto;bottom:0}`, pane(`<p style="height:2400px">Ô nhắn ở đáy khung.</p>${bar}`), /header 300px/],
      "khung-long": [SHELL, pane(`<div style="overflow:hidden auto">${bar}</div><p style="height:2400px">Khung không cuộn nằm trong khung cuộn.</p>`), "none"],
      // Chưa dính, hay khung nằm trong một trang tự cuộn (cuộn trang thì khung đi theo): không chiếm chỗ.
      "khung-chua-dinh": [SHELL, pane(`<p style="height:200px">Đoạn đầu.</p>${bar}<p style="height:2400px">Khung cuộn.</p>`), "none"],
      "khung-trong-trang": [".bang{margin:1000px 0;height:400px;overflow:auto}header{position:sticky;top:0}", `<main><div class="bang">${bar}<p style="height:900px">Bảng dài.</p></div></main>`, "none"],
      // Vỏ app: thanh nằm cạnh khung cuộn, không nằm trong nó, nhưng chiếm chỗ suốt lúc đọc.
      "vo-canh": ["html,body{height:100%}body{display:flex;flex-direction:column}header{position:sticky;top:0;flex:none}main{overflow:auto}", `${bar}<main><p style="height:2400px">Khung cuộn riêng.</p></main>`, /stuck bars take/],
    };
    const d = own("dinh-ngan");
    for (const [name, [css, body]] of Object.entries(pages)) {
      writeFileSync(join(d, `${name}.html`), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Dính</title><style>body{margin:0;font:1rem/1.5 system-ui;color:#111;background:#fff}header{height:300px;background:#dde}h1{margin:0}${css}</style></head><body>${body}</body></html>`);
    }
    const { out } = await run(["check", ".design-kit/test/dinh-ngan", ...BASE, "--jobs", "4", "--viewports", "390x844,1280x720"]);
    expect(out).toContain("9 pages");
    for (const [name, [, , want]] of Object.entries(pages)) {
      const found = pageRows(out, name, "sticky").join("\n");
      expect([name, found]).toEqual([name, want === "none" ? "" : expect.stringMatching(want)]);
    }
  }, 240_000);
  it("CSS that turns the page back when the device turns is a soft orientation finding (axe css-orientation-lock)", async () => {
    const out = await check("khoa-huong-css", "--viewports", "1280x720");
    expect(rows(out, "orientation").join("\n")).toMatch(/soft,orientation,css-orientation-lock/);
    // Không có khổ điện thoại vẫn đo: bảng không được ghi là bỏ qua.
    expect(out).toMatch(/orientation,soft,"?1 soft/);
    expect(out).toContain("axe,hard,ok");
  }, 120_000);
  it("reads the manifest's orientation, also from broken JSON without failing", () => {
    expect(lockedOrientation('{"orientation":"landscape-primary"}')).toBe("landscape-primary");
    // Tệp có BOM (PowerShell, Notepad ghi): trình duyệt đọc được thì cổng cũng phải đọc (25/11/2026).
    expect(lockedOrientation('\uFEFF{"orientation":"portrait"}')).toBe("portrait");
    for (const m of ['{"orientation":"any"}', "{}", "not json", '{"orientation":3}']) expect(lockedOrientation(m)).toBeUndefined();
  }, 120_000);
});

describe("autoplay and permission", () => {
  it("words each kind", () => {
    expect(onloadFinding({ kind: "sound", what: "audio.play()", at: 40 })).toEqual({ check: "autoplay", where: "audio.play()", detail: expect.stringContaining("40 ms after load") });
    expect(onloadFinding({ kind: "permission", what: "getUserMedia(microphone)", at: 0 }).check).toBe("permission");
  });
  it("reports every way to make sound or ask before any tap, even though the gate's browser blocks the sound", async () => {
    const out = await check("tu-keu-sai", "--viewports", "390");
    const a = rows(out, "autoplay").join("\n");
    for (const w of ["audio.play()", "OscillatorNode.start()", "speechSynthesis.speak()", 'id=\\"nen\\" autoplay']) expect(a).toContain(w);
    const p = rows(out, "permission").join("\n");
    for (const w of ["getUserMedia(microphone)", "Notification.requestPermission()", "geolocation.getCurrentPosition()"]) expect(p).toContain(w);
    expect(rows(out, "autoplay").every((l) => /^\s+soft,/.test(l))).toBe(true);
  }, 120_000);
  it("leaves sound and permission behind a button, muted autoplay, an idle AudioContext, offline rendering and permissions.query", async () => {
    const out = await check("tu-keu-dung", "--viewports", "390");
    expect(out).toContain("autoplay,soft,ok");
    expect(out).toContain("permission,soft,ok");
    // Các bản --fresh (nạp riêng mỗi khổ) đọc cùng một sổ.
    expect(rows(await check("tu-keu-sai", "--viewports", "390,1280", "--fresh"), "permission")).toHaveLength(3);
  }, 120_000);
});

describe("autoplay on an element that is not in the page (25/11/2026)", () => {
  it("reports new Audio(url) with autoplay = true", async () => {
    const r = rows(await check("tieng-roi-sai", "--viewports", "390"), "autoplay");
    expect(r).toHaveLength(1);
    expect(r[0]).toContain('id=\\"nhac-nen\\" autoplay');
  }, 120_000);
  it("leaves one muted after, without a file, switched off again, paused at once, at volume 0, or set behind a button", async () => {
    expect(await check("tieng-roi-dung", "--viewports", "390")).toContain("autoplay,soft,ok");
    // Nguồn hằng số lái âm lượng không kêu (Tone.js bật một cái khi tạo synth).
    expect(await check("tieng-hang-so-dung", "--viewports", "390")).toContain("autoplay,soft,ok");
  }, 120_000);
});
