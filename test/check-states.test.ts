// Phép đo ở trạng thái sau thao tác, màu ép buộc, tương phản cao, service worker; chỉ báo focus bằng viền hay nền.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright-core";
import { describe, expect, it } from "vitest";
import { holdState } from "../src/hold.js";
import type { NetWatch } from "../src/settle.js";
import { runActions, type StepState } from "../src/steps.js";
import { BASE, check, pageRows, root, rows, run } from "./gate.js";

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

describe("a state that exists at some widths only", () => {
  const QUIET = ["--no-hover", "--focus", "0", "--touch", "0"];
  it("is opened at those widths; without a limit it is opened at every width", async () => {
    const { out } = await run(["check", "test/fixtures/trang-thai-hep.html", "test/fixtures/trang-thai-moi-kho.html", ...BASE, ...QUIET, "--no-density", "--viewports", "390,1280"]);
    expect(rows(out, "steps")).toEqual([]);
    // Đối chứng: bỏ giới hạn thì nút menu, chỉ có ở khổ hẹp, không bấm được ở 1280.
    const all = await check("trang-thai-hep", ...QUIET, "--no-density", "--viewports", "390,1280", "--steps", JSON.stringify([{ name: "menu", do: [{ click: "#nut-menu" }] }]));
    expect(rows(all, "steps").join("\n")).toMatch(/click #nut-menu failed[^\n]*light\/1280/);
  }, 120_000);
  it("has its blurry images worked out at a width it has (26/12/2026: only 320 meant never, and the table said ok)", async () => {
    const [state] = JSON.parse(readFileSync(join(root, "test/fixtures/mat-do-buoc.steps.json"), "utf8")) as StepState[];
    const out = await check("mat-do-buoc", ...QUIET, "--viewports", "320,390,1280", "--steps", JSON.stringify([{ ...state, viewports: [320] }]));
    expect(rows(out, "image-density").join("\n")).toMatch(/#xem,image-density,img#nho,"blurry at 2x:[^\n]*light\/320/);
  }, 120_000);
});

describe("a state that ends by itself", () => {
  it("is held while it is measured: a request that expires after a second is still there when axe reads the page (26/12/2026)", async () => {
    const out = await check("trang-thai-tu-het", "--viewports", "390", "--focus", "0", "--touch", "0", "--no-hover", "--no-density", "--steps", JSON.stringify([{ name: "xin", do: [{ click: "#mo" }] }]));
    expect(rows(out, "axe")).toEqual([]);
    expect(out).toMatch(/^status: "pass/m);
  }, 60_000);
  it("but its timers run in one load: what they throw is reported, and a view that only comes after them is named as not measured (27/12/2026)", async () => {
    const names = ["luu", "noi", "hoi-loi", "gui", "qr", "giam", "hoi", "di", "ma", "nhan", "anh", "tai", "mo-hop"];
    const steps = [...names.map((name) => ({ name, do: [{ click: `#${name}` }] })), { name: "xong-gui", do: [{ click: "#gui" }, { wait: 2900 }] }];
    const only = (s: StepState[]) => check("trang-thai-loi-tre", "--viewports", "390", "--focus", "0", "--touch", "0", "--no-hover", "--no-density", "--jobs", "4", "--steps", JSON.stringify(s));
    const out = await only(steps);
    // Lỗi nằm trong một hẹn giờ, trong hẹn giờ thứ hai nối sau một cái ngắn, trong hẹn giờ lặp.
    for (const s of ["luu", "noi", "hoi-loi"]) expect([s, pageRows(out, "trang-thai-loi-tre", "errors", s).join("\n")]).toEqual([s, expect.stringMatching(/uncaught TypeError/)]);
    // Màn chỉ tới sau: một câu chữ, một mã QR không kèm chữ nào, một màn mà máy giảm chuyển động cho tới ngay, một lần hỏi lại máy chủ.
    const told = (out.match(/"(?:[^"\\]|\\.)*a timer changed the page(?:[^"\\]|\\.)*"/g) ?? []).join("\n");
    for (const s of ["gui", "qr", "giam", "hoi"]) expect([s, told]).toEqual([s, expect.stringMatching(new RegExp(`loi-tre\\.html #${s}(?![\\w-])`))]);
    // Hai trạng thái cùng một con số thì chung một ghi chú.
    const wait = Number(/end the steps with \{\\"wait\\":(\d+)\}/.exec(told.split("\n").find((n) => /#gui(?![\w-])/.test(n)) ?? "")?.[1]);
    // Làm đúng theo số gợi ý thì tới được màn đó.
    expect([wait >= 2600, wait <= 3000, wait]).toEqual([true, true, wait]);
    expect(await only([{ name: "gui", do: [{ click: "#gui" }, { wait }] }])).not.toContain("a timer changed the page");
    expect(out).toMatch(/loi-tre\.html #di: a timer opened \S*loi-tre\.html\?ve soon after these steps, and that page was not measured/);
    // Đếm ngược cũng đổi chữ mỗi giây, mà vẫn là màn đó; lời báo tự ẩn thì không có gì mới; câu trả lời tới ngay, hộp hiện dần thì lượt chính đã đo;
    // chờ đủ lâu rồi thì không còn gì để nói. Trạng thái nào cũng có đồng hồ, dấu chấm chạy, số đếm và một câu ngẫu nhiên mỗi lần nạp.
    expect(told).not.toMatch(/#(?:ma|nhan|anh|tai|mo-hop|xong-gui)(?![\w-])/);
  }, 120_000);
});

describe("a timer that ran just before it could be dropped", () => {
  it("has its request finished before the view is read (27/12/2026)", async () => {
    let open = 1;
    const seen: string[] = [];
    const page = {
      evaluate: async (f: () => unknown) => {
        const what = /__dk(Hold|View)/.exec(String(f))?.[1];
        if (what === "View") seen.push(open ? "early" : "done");
        return what === "Hold" ? [500] : what === "View" ? ["Đã nhận đơn"] : true;
      },
    } as unknown as Page;
    const net = { pending: () => open, stuck: () => false, lastActivity: () => 0, quiet: async () => ({ waited: (open = 0), capped: false }) } as unknown as NetWatch;
    expect(await holdState(page, net)).toEqual(["Đã nhận đơn"]);
    expect(seen).toEqual(["done"]);
  });
});

describe("a step whose element never shows", () => {
  it("is not waited for twice: a watcher that used up the time leaves the click one second (26/12/2026)", async () => {
    const asked: Array<number | undefined> = [];
    const page = { click: async (_: string, o?: { timeout?: number }) => { asked.push(o?.timeout); throw new Error("page.click: Timeout exceeded."); } } as unknown as Page;
    const late = { before: async () => Promise.reject(Object.assign(new Error("Timeout 5000ms exceeded."), { name: "TimeoutError" })) };
    const gone = { before: async () => Promise.reject(new Error("Execution context was destroyed")) };
    for (const w of [late, gone]) expect(await runActions(page, [{ click: "#x" }], {} as NetWatch, [w])).toBe("click #x failed: Timeout exceeded.");
    expect(asked).toEqual([1000, 5000]);
  });
});
