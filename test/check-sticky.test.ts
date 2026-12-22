// Thanh dính, khoá hướng, tự phát tiếng, tự xin quyền.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { onloadFinding } from "../src/onload.js";
import { lockedOrientation, stickyFinding } from "../src/sizes.js";
import { BASE, check, root, rows, run } from "./gate.js";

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
    const d = join(root, ".design-kit", "test", "dinh-ngan");
    mkdirSync(d, { recursive: true });
    const page = async (name: string, css: string, body: string): Promise<string> => {
      writeFileSync(join(d, `${name}.html`), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Dính</title><style>body{margin:0;font:1rem/1.5 system-ui;color:#111;background:#fff}header{height:300px;background:#dde}h1{margin:0}${css}</style></head><body>${body}</body></html>`);
      return rows((await run(["check", `.design-kit/test/dinh-ngan/${name}.html`, ...BASE, "--viewports", "390x844,1280x720"])).out, "sticky").join("\n");
    };
    const bar = "<header><h1>Đăng nhập</h1></header>";
    expect(await page("ngan", "header{position:sticky;top:0}", `<main>${bar}<p>Trang ngắn hơn một màn.</p></main>`)).toBe("");
    expect(await page("co-dinh", "header{position:fixed;top:0;left:0;right:0}", `${bar}<main style="padding-top:310px"><p>Trang ngắn hơn một màn.</p></main>`)).toContain("stuck bars take");
    expect(await page("vo-cuon", "html,body{height:100%}.vo{height:100vh;overflow:auto}header{position:sticky;top:0}", `<main class="vo">${bar}<p style="height:2400px">Vỏ tự cuộn.</p></main>`)).toContain("stuck bars take");
    // Vỏ app có thanh tiêu đề: thanh dính ở mép khung cuộn (kể cả đệm và viền của nó), không phải ở mép màn.
    const SHELL = "html,body{height:100%}body{display:flex;flex-direction:column}nav{height:56px;flex:none}main{overflow:auto;flex:1;padding:16px 0;border-top:3px solid}header{position:sticky;top:0}";
    const pane = (inner: string): string => `<nav>Ứng dụng</nav><main>${inner}</main>`;
    expect(await page("khung", SHELL, pane(`${bar}<p style="height:2400px">Khung cuộn dưới thanh tiêu đề.</p>`))).toMatch(/header 300px/);
    expect(await page("khung-day", `${SHELL}header{top:auto;bottom:0}`, pane(`<p style="height:2400px">Ô nhắn ở đáy khung.</p>${bar}`))).toMatch(/header 300px/);
    expect(await page("khung-long", SHELL, pane(`<div style="overflow:hidden auto">${bar}</div><p style="height:2400px">Khung không cuộn nằm trong khung cuộn.</p>`))).toBe("");
    // Chưa dính, hay khung nằm trong một trang tự cuộn (cuộn trang thì khung đi theo): không chiếm chỗ.
    expect(await page("khung-chua-dinh", SHELL, pane(`<p style="height:200px">Đoạn đầu.</p>${bar}<p style="height:2400px">Khung cuộn.</p>`))).toBe("");
    expect(await page("khung-trong-trang", ".bang{margin:1000px 0;height:400px;overflow:auto}header{position:sticky;top:0}", `<main><div class="bang">${bar}<p style="height:900px">Bảng dài.</p></div></main>`)).toBe("");
    // Vỏ app: thanh nằm cạnh khung cuộn, không nằm trong nó, nhưng chiếm chỗ suốt lúc đọc.
    expect(await page("vo-canh", "html,body{height:100%}body{display:flex;flex-direction:column}header{position:sticky;top:0;flex:none}main{overflow:auto}", `${bar}<main><p style="height:2400px">Khung cuộn riêng.</p></main>`)).toContain("stuck bars take");
  }, 120_000);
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
