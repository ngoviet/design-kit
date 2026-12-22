// Phép đo ở trạng thái sau thao tác, màu ép buộc, tương phản cao, service worker; chỉ báo focus bằng viền hay nền.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BASE, check, root, rows, run } from "./gate.js";

describe("focus: an indicator drawn with border or background counts (q5)", () => {
  const page = (css: string): string => {
    const d = join(root, ".design-kit", "test", "vong-2");
    mkdirSync(d, { recursive: true });
    const n = `${css.length}-${css.replace(/\W+/g, "").slice(0, 20)}`;
    writeFileSync(join(d, `${n}.html`), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Vòng</title><style>body{font:1rem/1.6 system-ui;background:#fff;color:#111}button{min-height:44px;font:inherit;border:2px solid #777;background:#fff;color:#111;border-radius:4px}button:focus{outline:none;${css}}</style></head><body><main><h1>Vòng focus</h1><button id="a">Nút một</button><button id="b">Nút hai</button></main></body></html>`);
    return `.design-kit/test/vong-2/${n}.html`;
  };
  it("a strong border or background change is seen, nothing at all is reported", async () => {
    for (const css of ["border-color:#000;", "background:#111;color:#fff;"]) expect((await run(["check", page(css), ...BASE, "--viewports", "390"])).out).toContain("focus,soft,ok");
    expect(rows((await run(["check", page(""), ...BASE, "--viewports", "390"])).out, "focus").join("\n")).toContain("nothing else about it changes");
  }, 120_000);
});

describe("wired into check: states, modes, service worker", () => {
  const S = (o: unknown): string => JSON.stringify(o);
  it("dialog-focus and aria-state run in states after steps, also with --fresh", async () => {
    const steps = S([{ name: "hop", do: [{ click: "#mo-ngoai" }] }, { name: "kin", do: [{ click: "#mo-kin" }] }]);
    for (const extra of [[], ["--fresh"]]) {
      const out = await check("ban-phim-hop-sai", "--viewports", "1280", "--steps", steps, ...extra);
      expect(rows(out, "dialog-focus").join("\n")).toMatch(/#hop,dialog-focus,/);
      expect(rows(out, "dialog-focus").join("\n")).toMatch(/#kin,dialog-focus,.*Esc/);
      expect(rows(out, "dialog-focus").length).toBeGreaterThan(1);
    }
    const ok = await check("ban-phim-hop-dung", "--viewports", "1280");
    expect(ok).toContain('dialog-focus,soft,"none: no steps file"');
    const aria = await check("may-nguoi-dung-aria-sai", "--viewports", "1280", "--steps", S([{ name: "quen", do: [{ click: "#quen" }] }]));
    expect(rows(aria, "aria-state").join("\n")).toMatch(/aria-expanded/);
  }, 180_000);
  it("forced-colors, contrast-more and offline run on the initial state", async () => {
    expect(rows(await check("may-nguoi-dung-ep-mau-sai", "--viewports", "1280"), "forced-colors").length).toBeGreaterThan(0);
    expect(rows(await check("may-nguoi-dung-tuong-phan-sai", "--viewports", "1280"), "contrast-more").length).toBeGreaterThan(0);
    expect(rows(await check("may-nguoi-dung-ngoai-tuyen-sai", "--viewports", "1280"), "offline").length).toBeGreaterThan(0);
    for (const [id, p] of [["forced-colors", "ep-mau"], ["contrast-more", "tuong-phan"], ["offline", "ngoai-tuyen"]] as const) expect(await check(`may-nguoi-dung-${p}-dung`, "--viewports", "1280")).toContain(`${id},soft,ok`);
  }, 180_000);
  it("stress runs at the narrow width too", async () => {
    expect(rows(await check("keo-dai-sai", "--viewports", "390,1280"), "stress").some((l) => /light\/390/.test(l))).toBe(true);
  }, 120_000);
  it("a page with a service worker is never cached: fixing the worker is seen on the next run", async () => {
    const d = join(root, ".design-kit", "test", "sw");
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "package.json"), "{}");
    writeFileSync(join(d, "a.html"), '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SW</title><style>body{font:1rem/1.6 system-ui;background:#fff;color:#111}</style></head><body><main><h1>Trang có worker</h1><p>Nội dung của trang.</p></main><script>navigator.serviceWorker.register("sw.js")</script></body></html>');
    writeFileSync(join(d, "sw.js"), "self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));");
    const a = ["check", "a.html", "--no-impeccable", "--no-shots", "--no-standalone", "--no-copy", "--schemes", "light", "--viewports", "1280", "--full"];
    expect(rows((await run(a, d)).out, "offline").length).toBeGreaterThan(0);
    const again = await run(a, d);
    expect(again.out).not.toContain("unchanged since their last check");
  }, 120_000);
});
