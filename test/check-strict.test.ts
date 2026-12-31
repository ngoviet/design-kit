// --strict: phép đo cứng chưa cho kết quả thì chưa phải là đạt (31/12/2026). Engine Impeccable được thay bằng một bản giả cho cả tệp này.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type * as Impeccable from "../src/impeccable.js";
import { cell, own, run } from "./gate.js";

const engine = vi.hoisted(() => ({ bin: undefined as string | undefined, say: (() => ({ findings: [] })) as (url: string, vp: string) => { findings?: never[]; error?: string } }));
vi.mock("../src/impeccable.js", async (real) => ({
  ...(await real<typeof Impeccable>()),
  findImpeccable: () => engine.bin,
  runImpeccable: async (_bin: string, url: string, vp: string) => engine.say(url, vp),
}));

const D = ".design-kit/test/nghiem-ngat";
const ONE = ["--no-shots", "--no-standalone", "--no-copy", "--no-density", "--no-hover", "--touch", "0", "--schemes", "light", "--viewports", "390,1280", "--strict"];
const gate = (...argv: string[]) => run(["check", `${D}/tot.html`, ...ONE, ...argv]);
const status = (out: string): string => /^status: "?(.*?)"?$/m.exec(out)?.[1] ?? "";

beforeAll(() => {
  const d = own("nghiem-ngat");
  for (const [name, body] of [["tot", "Giờ mở cửa: 8 giờ tới 17 giờ."], ["kia", "Chủ nhật nghỉ."]] as const) {
    writeFileSync(join(d, `${name}.html`), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trang thử</title></head><body><main><h1>Trang thử</h1><p>${body}</p></main></body></html>`);
  }
});

describe("--strict does not pass a page a hard check never measured", () => {
  it("an engine that fails everywhere: not a pass, exit 1, and the page says so too", async () => {
    engine.bin = process.execPath;
    engine.say = () => ({ error: "exit 3" });
    const { out, code } = await gate("--no-cache");
    expect(status(out)).toBe("not fully measured: 1 pages, 0 hard failures where measured (not measured: impeccable)");
    expect(out).toMatch(/^ {2}\S*tot\.html,not fully measured,0,/m);
    expect(out).toContain("Not a pass yet: (not measured: impeccable) is unknown, not ok");
    expect(code).toBe(1);
  }, 60_000);

  it("no engine on this machine and nobody turned it off: the same, with both ways out; the cache still works", async () => {
    engine.bin = undefined;
    const first = await gate("--no-cache");
    expect(cell(first.out, "impeccable")).toBe("not measured");
    expect(status(first.out)).toContain("(not measured: impeccable)");
    expect(first.out).toContain("run `design-kit setup`");
    expect(first.out).toContain("--no-impeccable leaves it out on purpose");
    expect(first.code).toBe(1);
    // Trang đã đo vẫn lấy lại từ bộ đệm, và lần lấy lại đó cũng không được thành "đạt".
    const again = await gate();
    const cached = again.out.includes("results reused") ? again : await gate();
    expect(cached.out).toContain("results reused");
    expect(status(cached.out)).toContain("(not measured: impeccable)");
    expect(cached.code).toBe(1);
  }, 90_000);

  it("turned off with its flag: skipped on purpose, a pass", async () => {
    engine.bin = undefined;
    const { out, code } = await gate("--no-cache", "--no-impeccable");
    expect(cell(out, "impeccable")).toBe("skipped");
    expect(status(out)).toBe("pass: 1 pages, 0 hard failures");
    expect(out).toMatch(/^ {2}\S*tot\.html,pass,0,/m);
    expect(code).not.toBe(1);
  }, 60_000);

  it("an engine that measures: a pass. One size lost: still measured, the table names the gap", async () => {
    engine.bin = process.execPath;
    engine.say = () => ({ findings: [] });
    const all = await gate("--no-cache");
    expect(status(all.out)).toBe("pass: 1 pages, 0 hard failures");
    expect(all.code).not.toBe(1);
    engine.say = (_url, vp) => (vp.startsWith("390") ? { error: "exit 3" } : { findings: [] });
    const some = await gate("--no-cache");
    expect(cell(some.out, "impeccable")).toContain("some sizes not measured on 1 of 1 page");
    expect(status(some.out)).toBe("pass: 1 pages, 0 hard failures");
    expect(some.code).not.toBe(1);
  }, 90_000);

  it("one page of two: the other one keeps its pass, the run does not", async () => {
    engine.bin = process.execPath;
    engine.say = (url) => (url.includes("kia") ? { error: "exit 3" } : { findings: [] });
    const { out, code } = await run(["check", `${D}/tot.html`, `${D}/kia.html`, ...ONE, "--no-cache"]);
    expect(status(out)).toBe("not fully measured: 2 pages, 0 hard failures where measured (not measured: impeccable on 1)");
    expect(out).toMatch(/^ {2}\S*tot\.html,pass,0,/m);
    expect(out).toMatch(/^ {2}\S*kia\.html,not fully measured,0,/m);
    expect(code).toBe(1);
  }, 60_000);

  it("without --strict the words change, the exit code does not", async () => {
    engine.bin = undefined;
    const { out, code } = await run(["check", `${D}/tot.html`, ...ONE.filter((x) => x !== "--strict"), "--no-cache"]);
    expect(status(out)).toContain("not fully measured");
    expect(code).not.toBe(1);
  }, 60_000);
});
