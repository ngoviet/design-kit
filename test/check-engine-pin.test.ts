// Cổng chạy bằng engine của skill thay cho bản ghim thì phải nói ra (02/01/2027): engine 0.1.16 chấm "ok" một trang mà bản ghim báo hai lỗi cứng, không kèm lời nào.
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import type * as Os from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type * as Impeccable from "../src/impeccable.js";
import { dkCache, ENGINE_VERSION, skillEngine, unpinnedEngine } from "../src/impeccable.js";
import { cell, own, run } from "./gate.js";

const fake = vi.hoisted(() => ({ home: "", bin: undefined as string | undefined, found: [] as object[] }));
// Thư mục nhà giả chỉ cho mã của kit: đổi biến HOME thì trình duyệt cũng đổi theo.
vi.mock("node:os", async (real) => ({ ...(await real<typeof Os>()), homedir: () => fake.home }));
vi.mock("../src/impeccable.js", async (real) => ({
  ...(await real<typeof Impeccable>()),
  findImpeccable: () => fake.bin,
  runImpeccable: async () => ({ findings: fake.found }),
}));

const D = ".design-kit/test/engine-ghim";
const ONE = ["check", `${D}/tot.html`, "--no-shots", "--no-standalone", "--no-copy", "--no-density", "--no-hover", "--touch", "0", "--schemes", "light", "--viewports", "390", "--strict"];
const LINE = `(engine 0.1.16 from the Impeccable skill, not the pinned ${ENGINE_VERSION})`;
const NOTE = "impeccable ran with engine 0.1.16 from the Impeccable skill";
const put = (path: string, text: string): string => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
};
const versionFile = (): string => join(dirname(skillEngine()), "..", "..", "VERSION");

beforeAll(() => {
  const d = own("engine-ghim");
  fake.home = join(d, "nha");
  writeFileSync(join(d, "tot.html"), '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Trang thử</title></head><body><main><h1>Trang thử</h1><p>Giờ mở cửa: 8 giờ tới 17 giờ.</p></main></body></html>');
});
beforeEach(() => {
  put(skillEngine(), "engine cũ");
  put(versionFile(), "0.1.16\n");
  fake.found = [];
});
afterEach(() => vi.unstubAllEnvs());

describe("which engine is worth a word", () => {
  it("the one in the skill folder, unless it is the pinned build or the user chose it", () => {
    const sha = createHash("sha256").update("engine cũ").digest("hex");
    expect(unpinnedEngine(skillEngine(), {})).toBe("engine 0.1.16 from the Impeccable skill");
    expect(unpinnedEngine(skillEngine(), {}, sha)).toBeUndefined();
    expect(unpinnedEngine(skillEngine(), { IMPECCABLE_BIN: skillEngine() })).toBeUndefined();
    expect(unpinnedEngine(put(dkCache({}), "engine cũ"), {})).toBeUndefined();
    expect(unpinnedEngine(undefined, {})).toBeUndefined();
  });

  it("no version file, or one with something else in it: says so instead of guessing", () => {
    for (const text of ["", "latest", "<b>1</b>"]) {
      put(versionFile(), text);
      expect(unpinnedEngine(skillEngine(), {}), text).toBe("an engine of unknown version from the Impeccable skill");
    }
    rmSync(versionFile());
    expect(unpinnedEngine(skillEngine(), {})).toBe("an engine of unknown version from the Impeccable skill");
  });

  it("findImpeccable falls back to that very path, and only when the pinned one is not there", async () => {
    const { findImpeccable } = await vi.importActual<typeof Impeccable>("../src/impeccable.js");
    const env = { DK_HOME: join(fake.home, "dk"), IMPECCABLE_HOME: join(fake.home, "imp") };
    expect(findImpeccable(env)).toBe(skillEngine());
    const pinned = put(dkCache(env), "");
    expect(findImpeccable(env)).toBe(pinned);
  });
});

describe("the gate, home and setup say it", () => {
  it("check: on the renders line and in a note, also for cached pages; verdict and exit code stay", async () => {
    fake.bin = skillEngine();
    for (const extra of [["--no-cache"], []]) {
      const { out, code } = await run([...ONE, ...extra]);
      expect(out).toContain(`impeccable on ${LINE}`);
      expect(out).toContain(NOTE);
      expect(out).toContain("Run `design-kit setup --download`");
      expect(out).toMatch(/^status: "pass: 1 pages, 0 hard failures"$/m);
      expect(cell(out, "impeccable")).toBe("ok");
      expect(code).not.toBe(1);
      if (!extra.length) expect(out).toContain("results reused");
    }
  }, 90_000);

  it("check with the pinned engine, with one the user chose, or without Impeccable: not a word", async () => {
    const quiet = async (...argv: string[]): Promise<void> => {
      const { out } = await run([...ONE, "--no-cache", ...argv]);
      expect(out).toMatch(/^status: "pass: /m);
      expect(out).not.toContain("not the pinned");
      expect(out).not.toContain("impeccable ran with");
    };
    fake.bin = put(dkCache({}), "");
    await quiet();
    fake.bin = skillEngine();
    await quiet("--no-impeccable");
    vi.stubEnv("IMPECCABLE_BIN", skillEngine());
    await quiet();
  }, 120_000);

  it("what the older engine does not report is not called fixed", async () => {
    fake.bin = put(dkCache({}), "");
    fake.found = [{ antipattern: "straggler", category: "quality", severity: "advisory", snippet: "chữ lẻ" }];
    const first = await run([...ONE, "--no-cache"]);
    const id = /impeccable,straggler,[^,]*,([0-9a-z]{6}),/.exec(first.out)?.[1];
    expect(id, first.out).toBeDefined();
    fake.bin = skillEngine();
    fake.found = [];
    const again = await run([...ONE, "--no-cache", "--recheck", id!]);
    expect(again.out).toContain("the last run used other flags");
    expect(again.out).toContain("This run would use engine 0.1.16 from the Impeccable skill");
    expect(again.out).not.toContain("fixed");
    const full = await run([...ONE, "--no-cache"]);
    expect(full.out).toMatch(/^since_last: "not compared: options differ /m);
    expect(full.out).not.toContain("fixed_since_last");
    // Cùng một engine ở cả hai lượt thì vẫn so như cũ.
    expect((await run([...ONE, "--no-cache"])).out).toMatch(/^since_last: "0 fixed, 0 new/m);
    fake.bin = dkCache({});
    expect((await run([...ONE, "--no-cache", "--recheck", id!])).out).toContain("not in the last run");
  }, 180_000);

  it("home and setup name it beside the path, and name nothing for the pinned one", async () => {
    for (const argv of [["home"], ["setup", "--no-browser"]]) {
      fake.bin = skillEngine();
      const row = async (): Promise<string> => /^impeccable: (.*)$/m.exec((await run(argv)).out)?.[1] ?? "";
      expect(await row(), argv[0]).toMatch(/\(engine 0\.1\.16 from the Impeccable skill.*--download/);
      fake.bin = put(dkCache({}), "");
      expect(await row(), argv[0]).toMatch(/impeccable(\.exe)?"?$/);
    }
  });
});
