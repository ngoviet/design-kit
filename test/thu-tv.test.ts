// Máy chủ thử trên TV mở ra mạng nhà: chỉ đưa ra khối mẫu và token, chỉ ghi đúng những gì trang của nó gửi.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { type Server, request } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { root } from "./gate.js";

interface Kit {
  moMay(o: { host: string; port: number; gio?: number; ghi: string }): Promise<Server>;
  diaChi(cards: Record<string, Array<{ family: string; internal: boolean; address: string }>>): string[];
  BUOC: Array<{ ten: string; mo?: string; hoi: unknown[] }>;
}
const ghi = join(root, ".design-kit", "test", "thu-tv", "ghi.jsonl");
let kit: Kit;
let server: Server;
let browser: Browser;
let port = 0;
beforeAll(async () => {
  kit = (await import(new URL("../scripts/thu-tv.mjs", import.meta.url).href)) as Kit;
  server = await kit.moMay({ host: "127.0.0.1", port: 0, ghi });
  port = (server.address() as AddressInfo).port;
  ({ browser } = await launchBrowser(process.env));
});
afterAll(async () => {
  await browser.close();
  server.close();
  server.closeAllConnections();
});
beforeEach(() => rmSync(ghi, { force: true }));

/** Gửi nguyên đường dẫn: `fetch` tự gộp ".." trước khi gửi. */
const hoi = (path: string, method = "GET", than?: string): Promise<{ ma: number; chu: string }> => new Promise((ok, hong) => {
  const r = request({ host: "127.0.0.1", port, path, method }, (res) => {
    let chu = "";
    res.setEncoding("utf8").on("data", (d: string) => (chu += d)).on("end", () => ok({ ma: res.statusCode!, chu })).on("error", hong);
  });
  r.on("error", hong).end(than);
});
const dong = (): Array<Record<string, string>> => (existsSync(ghi) ? readFileSync(ghi, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, string>) : []);

describe("thu-tv: what the server gives out", () => {
  it("every block of every step, with the tokens it links to", async () => {
    for (const b of kit.BUOC.filter((x) => x.mo)) expect([b.mo, (await hoi(`/blocks/html/${b.mo}`)).ma]).toEqual([b.mo, 200]);
    expect((await hoi("/tokens/core.css")).chu).toContain("--sp-4");
    expect((await hoi("/")).chu).toContain("Bước 1 trong 7");
    expect((await hoi("/?b=99")).chu).toContain("Xong rồi");
  });
  it.each(["/package.json", "/blocks/html/../../package.json", "/blocks/html/%2e%2e/%2e%2e/package.json", "/tokens/..%5c..%5cpackage.json", "/blocks/html/", "/blocks/html/nha-minh.steps.json", "/blocks/react/index.html", "/src/cli.ts", "/.git/config", "/blocks/html.html"])("nothing else: %s", async (path) => {
    expect((await hoi(path)).ma).toBe(404);
  });
  it("answers bad requests without stopping", async () => {
    expect([(await hoi("/%zz")).ma, (await hoi("/", "PUT", "x")).ma, (await hoi("/tokens/core.css", "DELETE")).ma, (await hoi("/ghi", "POST", "không phải JSON")).ma, (await hoi("/ghi", "POST", "null")).ma]).toEqual([400, 405, 405, 400, 400]);
    await expect(hoi("/ghi", "POST", JSON.stringify({ loai: "x".repeat(9000) }))).rejects.toThrow();
    expect(dong()).toEqual([]);
    expect((await hoi("/")).ma).toBe(200);
  });
  it("writes only the fields it knows, cut short", async () => {
    expect((await hoi("/ghi", "POST", JSON.stringify({ loai: "tra-loi", cau: "mau", chon: "Được".repeat(200), la: "khác", thieu: { a: 1 } }))).ma).toBe(204);
    expect(dong()).toEqual([{ luc: expect.any(String), loai: "tra-loi", cau: "mau", chon: "Được".repeat(50), ua: "" }]);
  });
  it("picks the address of the home network, not a virtual card or one the machine gave itself", () => {
    const a = (address: string, internal = false) => ({ family: "IPv4", internal, address });
    expect(kit.diaChi({ "vEthernet (WSL)": [a("172.20.0.1")], "Wi-Fi": [a("169.254.3.4")], lo: [a("127.0.0.1", true)], Ethernet: [{ family: "IPv6", internal: false, address: "fe80::1" }, a("192.168.7.20")], VPN: [a("100.90.1.1")] })).toEqual(["192.168.7.20"]);
  });
});

describe("thu-tv: a walk with the remote", () => {
  it("arrows and OK are enough; the answer is written down and still marked after coming back from the block", async () => {
    const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    const errs: string[] = [];
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/?b=2`);
    await page.click("a.mo");
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-dk-xa"));
    await page.goBack();
    await page.click('button[data-cau="mau"]:text("Hỏng")');
    await expect.poll(() => dong().filter((d) => d["loai"] === "tra-loi").map((d) => [d["buoc"], d["cau"], d["chon"]])).toEqual([["2", "mau", "Hỏng"]]);
    await page.reload();
    expect(await page.locator('[aria-pressed="true"]').allTextContents()).toEqual(["Hỏng"]);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => dong().map((d) => d["loai"]).sort()).toEqual(["may", "phim", "tra-loi"]);
    expect(dong().find((d) => d["loai"] === "may")).toMatchObject({ rong: "1920", cao: "1080", thieu: "" });
    expect(errs).toEqual([]);
    await page.context().close();
  });
});
