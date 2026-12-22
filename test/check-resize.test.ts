// Đổi khổ và chế độ màu tại chỗ (P7), --fresh, --sweep.
import { describe, expect, it } from "vitest";
import { run } from "./gate.js";

describe("resize in place, --fresh, --sweep", () => {
  it("resize in place: a page that reads the color scheme once at load gets one load per scheme, so dark is really dark", async () => {
    const { out } = await run(["check", "test/fixtures/doc-mau.html", "--no-impeccable", "--no-shots", "--no-standalone", "--viewports", "390,1280", "--full"]);
    expect(out).toContain("each color scheme loaded fresh");
    expect(out).toMatch(/hard,axe,color-contrast,.*dark\/1280 dark\/390/);
    expect(out).not.toMatch(/color-contrast.*light\//);
  }, 120_000);

  it("resize in place: a page laid out by a script that reads the width once is caught by the self-check and measured fresh", async () => {
    const { out } = await run(["check", "test/fixtures/doc-kho.html", "--no-impeccable", "--no-shots", "--no-standalone", "--viewports", "390,1280", "--schemes", "light", "--full"]);
    expect(out).toContain("resize in place not used (layout at 390px after resizing differs from a fresh load)");
    // Nạp mới ở 390 thì bảng 100%: không tràn. Đo trên trang đã đổi khổ sẽ báo tràn nhầm.
    expect(out).toContain("overflow,hard,ok");
  }, 120_000);

  it("--fresh and resize in place give the same findings on a kit block", async () => {
    const args = ["check", "blocks/html/form-dang-nhap.html", "--query", "dk=giay", "--no-impeccable", "--no-shots", "--no-standalone", "--no-cache", "--full"];
    // Chỉ lấy bảng phát hiện: since_last, notes và help khác nhau giữa hai lượt (có lượt trước hay chưa, có ghi chú hay không).
    const findings = (o: string) => o.slice(o.indexOf("findings")).replace(/^(since_last|new_since_last|fixed_since_last|notes|help)[\s\S]*/m, "");
    const [a, b] = [await run(args), await run([...args, "--fresh"])];
    expect(a.out).not.toContain("resize in place not used");
    expect(findings(a.out)).toBe(findings(b.out));
  }, 120_000);

  // Bốn ca reviewer độc lập dựng ra (19/11/2026), mỗi ca từng làm cách đổi khổ tại chỗ cho "pass" trong khi --fresh trượt.
  describe("resize in place: the self-check is not fooled", () => {
    const O = ["--no-impeccable", "--no-shots", "--no-standalone", "--no-copy", "--full"];
    const verdict = (out: string, f: string) => new RegExp(`${f}\\.html,(pass|fail)`).exec(out)?.[1];
    it("a script error that only happens when loaded narrow is reported", async () => {
      const { out } = await run(["check", "test/fixtures/loi-hep.html", "--viewports", "390,1280", ...O]);
      expect(out).toMatch(/hard,errors,page,"uncaught ReferenceError: khoiTaoMenuDiDong/);
    }, 120_000);
    it("an animated body background does not blind the fingerprint", async () => {
      const { out } = await run(["check", "test/fixtures/nen-chay.html", "--viewports", "390,1280", ...O]);
      expect(out).toMatch(/hard,overflow,390px/);
    }, 120_000);
    it("a page that keeps state from a narrow width is redone fresh, so dark at 1280 is measured right", async () => {
      const a = await run(["check", "test/fixtures/an-menu.html", "--viewports", "390,1280", ...O]);
      const b = await run(["check", "test/fixtures/an-menu.html", "--viewports", "390,1280", ...O, "--fresh"]);
      expect(a.out).toContain("after visiting narrower widths differs from the first load");
      expect(verdict(a.out, "an-menu")).toBe(verdict(b.out, "an-menu"));
      expect(a.out).toMatch(/hard,axe,color-contrast,.*dark\/1280/);
    }, 120_000);
    it("with 320 and one wide width the resize is still verified (at the narrowest width)", async () => {
      const { out } = await run(["check", "test/fixtures/doc-kho.html", "--viewports", "320,1280", "--schemes", "light", ...O]);
      expect(out).toContain("layout at 320px after resizing differs from a fresh load");
      expect(out).toContain("overflow,hard,ok");
      expect(out.match(/focus stops inspected at 1280px/g)?.length).toBe(1);
    }, 120_000);
    it("--sweep waits for a width transition before reading overflow", async () => {
      const { out } = await run(["check", "test/fixtures/tran-chuyen.html", "--schemes", "light", "--sweep", ...O]);
      expect(out).toMatch(/hard,overflow,768px/);
    }, 120_000);
  });

  it("--sweep finds overflow that only happens between the default widths", async () => {
    const base = ["check", "test/fixtures/tran-giua.html", "--no-impeccable", "--no-shots", "--no-standalone", "--schemes", "light"];
    expect((await run(base)).out).toContain("overflow,hard,ok");
    const { out } = await run([...base, "--sweep", "--full"]);
    expect(out).toMatch(/hard,overflow,768px,"page is \d+px wide, viewport 768px",[0-9a-z]{6},light\/768/);
    expect(out).not.toMatch(/overflow,(600|900|1024)px/);
    const both = await run([...base, "--sweep", "--fresh"]);
    expect(both.out).toContain("--sweep needs resize in place");
  }, 120_000);
});
