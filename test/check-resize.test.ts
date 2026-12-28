// Đổi khổ và chế độ màu tại chỗ (P7), --fresh, --sweep.
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { own, run } from "./gate.js";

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
    it("a bar that leaves at the first scroll is still measured at phone width (27/12/2026)", async () => {
      const { out } = await run(["check", "test/fixtures/doi-khi-cuon.html", "--viewports", "320,390,1280", "--schemes", "light", ...O]);
      expect(out).toMatch(/hard,overflow,320px/);
      expect(out).toMatch(/hard,text-min,"div#moi [^\n]*light\/320 light\/390/);
    }, 120_000);
    // Báo oan thì mất cả lượt quét: bieu-do, nha-minh (có giờ) mất nó mỗi khi sang phút giữa hai lần nạp, thanh-ben (biểu đồ tự cuộn) lần nào cũng mất.
    it("the time on the page, a running clock and a chart that scrolls itself to its newest bar are not a broken layout (27/12/2026)", async () => {
      // Giờ đổi sau lần nạp đầu. /tinh ghi giờ một lần lúc nạp, /chay tự cập nhật.
      const loads = new Map<string, number>();
      const gio = (p: string): string => ((loads.get(p) ?? 0) > 1 ? "Cập nhật lúc 14:20 hôm nay" : "Cập nhật lúc 4:19");
      const page = (p: string): string => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nhiệt độ tủ mạng</title>
<style>body{margin:0;padding:24px;font:1rem/1.6 system-ui;color:#111;background:#fff}.tran{overflow-x:auto}.cot{display:flex;gap:4px;align-items:end;width:1600px;height:120px}.cot i{flex:1;height:60%;background:#456}.giua{height:8px}@media (min-width:600px) and (max-width:900px){.giua{width:1000px}}</style></head><body><main><h1>Nhiệt độ tủ mạng</h1>
<p><b id="luc">${gio(p)}</b> <span>từ cảm biến trong tủ.</span></p><div class="giua"></div>${p === "/cuon" ? `<div class="tran" id="bd" tabindex="0" role="region" aria-label="Biểu đồ, cuộn ngang"><div class="cot">${"<i></i>".repeat(72)}</div></div><script>bd.scrollLeft = bd.scrollWidth</script>` : ""}${p === "/chay" ? `<script>setInterval(async () => { luc.textContent = await (await fetch("/gio?p=/chay")).text(); }, 900)</script>` : ""}
</main></body></html>`;
      const srv = createServer((q, s) => {
        const u = new URL(q.url!, "http://x");
        const ask = u.pathname === "/gio";
        if (!ask) loads.set(u.pathname, (loads.get(u.pathname) ?? 0) + 1);
        s.writeHead(200, { "content-type": `text/${ask ? "plain" : "html"}; charset=utf-8` }).end(ask ? gio(u.searchParams.get("p")!) : page(u.pathname));
      });
      await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
      try {
        const at = (p: string): string => `http://127.0.0.1:${(srv.address() as AddressInfo).port}${p}`;
        const { out } = await run(["check", at("/tinh"), at("/chay"), at("/cuon"), "--viewports", "320,390,1280", "--schemes", "light", "--sweep", ...O]);
        expect(out).toContain("3 pages");
        // Chỗ tràn chỉ có ở giữa dải, nơi chỉ lượt quét tới: thấy nó là lượt quét đã chạy.
        for (const p of ["tinh", "chay", "cuon"]) expect([p, out]).toEqual([p, expect.stringMatching(new RegExp(`hard,[^\\n]*/${p}[^\\n]*,overflow,768px`))]);
        expect(out).not.toContain("--sweep skipped");
        expect(out).not.toMatch(/\/cuon[^\n]*resize in place not used/);
      } finally {
        srv.closeAllConnections();
        srv.close();
      }
    }, 240_000);
    it("a strip between the widths that leaves at the first scroll is still found, what scrolling spoils is named, and one late page is one note (27/12/2026)", async () => {
      // Dải chữ chỉ không xuống dòng ở 481–767 px. Lượt quét từng đo sau khi chính nó đã cuộn: báo là có quét mà không thấy gì.
      writeFileSync(join(own("quet-cuon"), "a.html"), `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bàn ghế</title><style>body{margin:0;font:1rem/1.6 system-ui;color:#111;background:#fff}main{padding:16px}#dai{display:none;margin:0;padding:12px 16px}@media (max-width:767px){#dai{display:block}}@media (min-width:481px) and (max-width:767px){#dai{white-space:nowrap}}</style></head><body><div id="goc"></div>
<script>setTimeout(() => {
  goc.innerHTML = '<p id="dai">Tải ứng dụng của xưởng để nhận mã giảm cho đơn đầu tiên, xem trước bàn ghế ngay trong phòng của bạn và theo dõi thợ giao hàng tới tận cửa</p><main><h1>Bàn ghế gỗ sồi</h1>' + "<p>Ghế, bàn và tủ làm từ gỗ sồi trong nước, sơn hai lớp.</p>".repeat(60) + "</main>";
  addEventListener("scroll", () => dai.remove(), { once: true });
}, 900)</script></body></html>`);
      const { out } = await run(["check", ".design-kit/test/quet-cuon/a.html", "--viewports", "320,390,1280", "--schemes", "light", "--sweep", ...O]);
      expect(out).toMatch(/hard,overflow,640px/);
      expect(out).toContain("--sweep: only overflow measured at the in-between sizes, scrolling changes this page");
      expect(out).not.toContain("--sweep skipped");
      expect(out.split("content appeared").length, out).toBe(2);
    }, 180_000);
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
