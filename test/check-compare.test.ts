// Mã phát hiện, so với lượt trước, đo lại theo mã, ảnh đánh số (K9): không bao giờ nói "đã sửa" khi chưa đo lại.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { root, rows, run } from "./gate.js";

describe("ids, comparison with the last run, recheck, numbered screenshots (K9)", () => {
  const d = join(root, ".design-kit", "test", "k9");
  const page = (h: string): void => {
    writeFileSync(join(d, "a.html"), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="text-scale" content="scale"><title>K9</title><style>body{font:1rem/1.6 system-ui;background:#fff;color:#111}</style></head><body><main><h1>Trang thử</h1>${h}</main></body></html>`);
  };
  const SMALL = '<p id="nho" style="font-size:10px">Chữ nhỏ quá mức cho phép</p>';
  const GREY = '<p id="mo" style="color:#bbb">Chữ mờ khó đọc trên nền trắng</p>';
  const args = ["check", "a.html", "--no-impeccable", "--no-standalone", "--no-copy", "--no-cache", "--schemes", "light", "--viewports", "390", "--full"];
  const idOf = (out: string, check: string): string => /,([0-9a-hjkmnp-tv-z]{6}),light\/390/.exec(rows(out, check)[0] ?? "")?.[1] ?? "";

  it("says what was fixed and what is new, rechecks by id, refuses unknown ids, and numbers the findings on a screenshot", async () => {
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d, { recursive: true });
    page(SMALL + GREY);
    const first = await run(args, d);
    expect(first.out).not.toContain("since_last");
    const small = idOf(first.out, "text-min");
    const grey = idOf(first.out, "axe");
    expect(small).toMatch(/^[0-9a-z]{6}$/);
    expect(grey).toMatch(/^[0-9a-z]{6}$/);
    expect(readdirSync(join(d, ".design-kit", "shots", "a"))).toContain("marked-light-390.png");
    expect(first.out).toMatch(/marked-light-390\.png: 1 [0-9a-z]{6}/);

    // Sửa chữ nhỏ, để nguyên chữ mờ: đo lại theo mã.
    page(GREY);
    const re = await run([...args, "--recheck", `${small},${grey}`], d);
    expect(re.out).toMatch(new RegExp(`${small},fixed,a\\.html,text-min`));
    expect(re.out).toMatch(new RegExp(`${grey},still there,a\\.html,axe`));
    // Lượt đo lại không ghi đè lượt trước: lượt đủ sau đó vẫn thấy phần đã sửa.
    const second = await run(args, d);
    expect(second.out).toMatch(/since_last: "?2 fixed, 0 new, \d+ same on 1 page\(s\)/); // text-min và text-zoom của cùng dòng chữ
    expect(second.out).toContain(small);
    // Thêm lỗi mới.
    page(GREY + SMALL);
    expect((await run(args, d)).out).toMatch(/since_last: "?0 fixed, 2 new/);
    // Đổi bộ khổ thì không so, và nói vì sao.
    const other = [...args];
    other[other.indexOf("390")] = "1280";
    expect((await run(other, d)).out).toMatch(/since_last: "?not compared: sizes differ/);

    const unknown = await run([...args, "--recheck", "zzzzzz"], d);
    expect(unknown.out).toContain("not in the last run: zzzzzz");
    expect(unknown.code).toBe(2);
    rmSync(join(d, ".design-kit", "runs"), { recursive: true, force: true });
    const none = await run([...args, "--recheck", small], d);
    expect(none.out).toContain("no earlier run");
    expect(none.code).toBe(2);
    expect(existsSync(join(d, ".design-kit", "runs"))).toBe(false);
  }, 180_000);
});

describe("ids, comparison and recheck: never say fixed without measuring again", () => {
  const d = join(root, ".design-kit", "test", "k9b");
  const html = (head: string, body: string): string => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>K9</title><style>body{font:1rem/1.6 system-ui;background:#fff;color:#111;margin:0}${head}</style></head><body><main><h1>Trang thử</h1>${body}</main></body></html>`;
  const put = (name: string, head: string, body: string): void => writeFileSync(join(d, name), html(head, body));
  const fresh = (): void => {
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "package.json"), "{}");
  };
  const A = (pages: string[], ...extra: string[]): string[] => ["check", ...pages, "--no-impeccable", "--no-standalone", "--no-shots", "--no-cache", "--full", ...extra];
  const ids = (out: string, check: string): string[] => rows(out, check).map((l) => /,([0-9a-hjkmnp-tv-z]{6}),(?:light|dark|mobile|touch)\/\d+/.exec(l)?.[1] ?? "");

  it("two axe findings on different elements get different ids", async () => {
    fresh();
    put("a.html", ".mo{color:#bbb}", '<p id="doan-1" class="mo">Đoạn một mờ khó đọc</p><p id="doan-2" class="mo">Đoạn hai mờ khó đọc</p>');
    const out = (await run(A(["a.html"], "--no-copy", "--viewports", "390", "--schemes", "light"), d)).out;
    expect(new Set(ids(out, "axe")).size).toBe(2);
  }, 60_000);

  it("recheck measures only the page and sizes of the finding, and falls back to the schemes of the last run", async () => {
    fresh();
    put("a.html", "@media(max-width:600px){#nho{font-size:10px}} #mo{color:#bbb} @media(prefers-color-scheme:dark){#mo{color:#111}}", '<p id="nho">Chữ nhỏ ở khổ hẹp</p><p id="mo">Chữ mờ ở bản sáng</p>');
    put("b.html", "", "<p>Trang thứ hai không có lỗi.</p>");
    const args = A(["a.html", "b.html"], "--no-copy", "--viewports", "390,1280");
    const first = (await run(args, d)).out;
    const small = ids(first, "text-min")[0]!;
    expect(small).toMatch(/^[0-9a-z]{6}$/);
    const re = (await run([...args, "--recheck", small], d)).out;
    expect(re).toMatch(new RegExp(`${small},still there,a\\.html`));
    expect(re).toMatch(/renders: "?light\+dark × 390 px/);
    expect(re).toMatch(/pages\[1\]/);
    const grey = ids(first, "axe")[0]!;
    expect(rows(first, "axe").join("\n")).not.toContain("dark/");
    expect((await run([...args, "--schemes", "dark", "--recheck", grey], d)).out).toMatch(new RegExp(`${grey},still there`));
    // Cờ khác lượt trước (ít điểm dừng Tab hơn, ngưỡng chạm khác) thì từ chối, không nói "fixed".
    for (const other of [["--focus", "3"], ["--touch", "24"], ["--fresh"], ["--no-density"]]) {
      const no = await run([...args, ...other, "--recheck", small], d);
      expect(no.code, other.join(" ")).toBe(2);
      expect(no.out).toMatch(/last run used other flags/);
    }
  }, 180_000);

  it("recheck of a swept size sweeps again; a run without --sweep is not compared with one that had it", async () => {
    fresh();
    put("a.html", "@media(min-width:700px) and (max-width:800px){#rong{width:900px}} @media(min-width:905px) and (max-width:906px){#rong{width:1100px}}", '<div id="rong">Khối rộng ở khổ giữa</div>');
    const args = A(["a.html"], "--no-copy", "--viewports", "390,1280", "--schemes", "light");
    const first = (await run([...args, "--sweep"], d)).out;
    const wide = ids(first, "overflow");
    expect(wide.length).toBeGreaterThan(0);
    const re = (await run([...args, "--recheck", wide[0]!], d)).out;
    expect(re).toMatch(new RegExp(`${wide[0]},still there`));
    // Dải 905–906: không khổ định sẵn nào trúng, chỉ khổ sát điểm gãy của trang; đo lại ở khổ rộng nhất vẫn phải quét từ khổ hẹp nhất.
    const band = rows(first, "overflow").filter((l) => /overflow,90[56]px/.test(l)).map((l) => /,([0-9a-z]{6}),light/.exec(l)?.[1])[0]!;
    expect(band).toMatch(/^[0-9a-z]{6}$/);
    expect((await run([...args, "--recheck", band], d)).out).toMatch(new RegExp(`${band},still there`));
    expect((await run(args, d)).out).toMatch(/since_last: "?not compared: options differ/);
    expect((await run([...args, "--focus", "0"], d)).out).toMatch(/not compared: options differ/);
  }, 180_000);

  it("a check switched off, or a state that can no longer be reached, is not a fix", async () => {
    fresh();
    put("a.html", "", "<p>Chắc chắn rồi! Dưới đây là nội dung của trang.</p><button id=\"mo\" style=\"min-height:44px\" onclick=\"document.getElementById('x').hidden=false\">Mở</button><p id=\"x\" hidden style=\"font-size:9px\">Chữ nhỏ sau khi bấm</p>");
    const steps = JSON.stringify([{ name: "mo", do: [{ click: "#mo" }] }]);
    const args = A(["a.html"], "--viewports", "390", "--schemes", "light", "--steps", steps);
    const first = (await run(args, d)).out;
    const tiny = ids(first, "text-min")[0]!;
    expect(tiny).toBeTruthy();
    const words = ids(first, "copy")[0]!;
    expect(words).toBeTruthy();
    const off = await run([...args, "--no-copy", "--recheck", `${words},${tiny}`], d);
    expect(off.out).toMatch(new RegExp(`${words},not measured`));
    expect(off.out).toMatch(new RegExp(`${tiny},still there`));
    const noState = await run([...args.slice(0, args.indexOf("--steps")), "--recheck", `${words},${tiny}`], d);
    expect(noState.out).toMatch(new RegExp(`${words},still there`));
    expect(noState.out).toMatch(new RegExp(`${tiny},not measured`));
    expect((await run([...args, "--no-copy"], d)).out).toMatch(/since_last: "?0 fixed, 0 new/);
    await run(args, d);
    put("a.html", "", "<p>Trang đã đổi.</p><button id=\"khac\" style=\"min-height:44px\">Mở</button>");
    expect((await run([...args, "--recheck", tiny], d)).out).toMatch(new RegExp(`${tiny},not measured`));
  }, 180_000);

  it("numbered screenshots of fixed pages do not linger, and --sweep --fresh fails before a browser opens", async () => {
    fresh();
    put("a.html", "", '<p style="font-size:10px">Chữ nhỏ</p>');
    const args = ["check", "a.html", "--no-impeccable", "--no-standalone", "--no-copy", "--no-cache", "--schemes", "light", "--viewports", "390"];
    await run([...args, "--steps", JSON.stringify([{ name: "cham", do: [{ click: "p" }] }])], d);
    const shots = join(d, ".design-kit", "shots", "a");
    const marked = (): string[] => readdirSync(join(d, ".design-kit", "shots")).filter((s) => readdirSync(join(d, ".design-kit", "shots", s)).some((f) => f.startsWith("marked-")));
    // Trạng thái sau thao tác cũng có ảnh đánh số của nó.
    expect(marked().length).toBe(2);
    await run(args, d);
    expect(readdirSync(shots).some((f) => f.startsWith("marked-"))).toBe(true);
    put("a.html", "", "<p>Chữ thường</p>");
    await run(args, d);
    expect(readdirSync(shots).some((f) => f.startsWith("marked-"))).toBe(false);
    const bad = await run([...args, "--sweep", "--fresh"], d);
    expect(bad.code).toBe(2);
  }, 120_000);
});
