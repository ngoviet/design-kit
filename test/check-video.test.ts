// check-video chạy cả lệnh: video, GIF, phụ đề. Mọi tệp mẫu đều dựng tại chỗ.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { launchBrowser } from "../src/browser.js";
import { main } from "../src/cli.js";
import { VIDEO_CHECKS, VIDEO_PLACES } from "../src/video/checks.js";
import { placeFindings } from "../src/commands/check-video.js";
import { QR_REPO } from "./art-mau.js";
import { own } from "./gate.js";
import { type Coded, type Draw, encode, gif, mp4, studio, webm } from "./video-mau.js";

const dir = own("video");
let browser: Browser;
let page: Page;
let calm: Coded;
beforeAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  browser = (await launchBrowser(process.env)).browser;
  page = await studio(browser);
  calm = await make({ seconds: 3, draw: "g.fillStyle = t < 1.5 ? '#204060' : '#d0c090'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(40 + t * 20, 40, 60, 30);" });
}, 120_000);
afterAll(() => browser?.close());
const make = (o: Draw): Promise<Coded> => encode(page, o);

async function run(argv: string[]): Promise<{ out: string; code: number | undefined }> {
  let out = "";
  process.exitCode = undefined;
  await main({ argv: ["check-video", ...argv, ...(argv.includes("--shots") ? [] : ["--no-shots"])], stdout: { write: (c: string) => (out += c) }, runtime: { env: { ...process.env }, home: "", cwd: dir } });
  const code = process.exitCode as number | undefined;
  process.exitCode = undefined;
  return { out: out.replace(/\\"/g, '"'), code };
}
const findings = (out: string): string[] => out.split("\n").filter((l) => /^ {2}(hard|soft),(?!.*(ok|not measured|findings?)$)/.test(l)).map((l) => l.trim());
const kinds = (out: string): string[] => findings(out).map((l) => l.split(",").slice(0, 2).join(" "));
const put = (name: string, data: Buffer | string): string => {
  writeFileSync(join(dir, name), data);
  return name;
};
/** Vẽ mã QR của repo, cạnh trái trên ở (x, y), mỗi ô "cell" điểm, có viền trắng bốn ô. */
const qr = (x: string, y: string, cell: number): string => `const m = ${JSON.stringify(QR_REPO)}; const X = ${x}, Y = ${y}; g.fillStyle = '#fff'; g.fillRect(X - ${cell * 4}, Y - ${cell * 4}, ${cell * 37}, ${cell * 37}); g.fillStyle = '#000'; m.forEach((r, j) => [...r].forEach((c, k) => c === '#' && g.fillRect(X + k * ${cell}, Y + j * ${cell}, ${cell}, ${cell})));`;

describe("video", () => {
  it("video lành: đạt, có tờ soát và mỗi cảnh một ảnh", async () => {
    put("lanh.mp4", mp4(calm, { sound: true }));
    const { out, code } = await run(["lanh.mp4", "--shots", "anh", "--strict"]);
    expect(findings(out)).toEqual([]);
    expect(out).toContain('status: "pass: 1 file, 0 hard failures, 0 soft; words inside the picture are not read here, see help"');
    expect(out).toContain("320 × 180, 3.0 s, 30 fps");
    expect(code).toBeUndefined();
    expect(existsSync(join(dir, "anh", "lanh-mp4.png"))).toBe(true);
    const shots = readdirSync(join(dir, "anh", "lanh-mp4"));
    expect(shots).toHaveLength(2);
    expect(Number(shots[0]!.slice(0, 7))).toBeLessThan(1.5);
    expect(Number(shots[1]!.slice(0, 7))).toBeGreaterThan(1.5);
    expect(out).toContain("design-kit check-art anh/lanh-mp4");
    // Tệp sinh trong lượt thử không đẻ ra .gitignore trong thư mục người dùng chọn.
    expect(existsSync(join(dir, "anh", ".gitignore"))).toBe(false);
  });
  it("chạy lại trên bản dựng mới thì bỏ ảnh cũ của chính nó, giữ tệp khoanh vùng và tệp khác", async () => {
    put("doi.mp4", mp4(calm));
    await run(["doi.mp4", "--shots", "anh"]);
    const at = join(dir, "anh", "doi-mp4");
    const old = readdirSync(at);
    writeFileSync(join(at, old[0]!.replace(".png", ".regions.json")), "{}");
    writeFileSync(join(at, "cua-toi.png"), "x");
    put("doi.mp4", mp4({ ...calm, chunks: calm.chunks.slice(0, 30) }));
    await run(["doi.mp4", "--shots", "anh"]);
    const now = readdirSync(at);
    expect(now).toContain("cua-toi.png");
    expect(now).toContain(old[0]!.replace(".png", ".regions.json"));
    expect(now.filter((f) => /^\d{4}\.\d\ds\.png$/.test(f))).toHaveLength(1);
    expect(now).not.toContain(old[1]);
  });
  it("chớp bảy lần một giây là lỗi cứng, ba lần thì đạt", async () => {
    const strobe = (hz: number): Promise<Coded> => make({ seconds: 2, draw: `g.fillStyle = Math.floor(t * ${hz} * 2 + 1e-6) % 2 ? '#fff' : '#101010'; g.fillRect(0, 0, w, h);` });
    put("chop.mp4", mp4(await strobe(7.5)));
    put("chop-cham.mp4", mp4(await strobe(3)));
    const bad = await run(["chop.mp4", "--strict"]);
    expect(kinds(bad.out)).toEqual(["hard flash"]);
    expect(bad.out).toMatch(/flashes about 7\.\d times a second on 100% of it/);
    expect(bad.code).toBe(1);
    const good = await run(["chop-cham.mp4", "--strict"]);
    expect(findings(good.out)).toEqual([]);
    expect(good.code).toBeUndefined();
  });
  it("tệp tải dở: nói thiếu bao nhiêu khung, không coi là đạt", async () => {
    const b = mp4(calm);
    put("cut.mp4", b.subarray(0, Math.round(b.length * 0.6)));
    const { out, code } = await run(["cut.mp4", "--strict"]);
    expect(kinds(out)).toEqual(["hard file"]);
    expect(out).toMatch(/cut short: \d+ of 90 pictures are missing/);
    expect(code).toBe(1);
  });
  it("khung hình bị phá ở giữa", async () => {
    const b = mp4(calm);
    const at = b.indexOf(calm.chunks[40]!.data);
    b.fill(0xff, at, at + calm.chunks.slice(40, 60).reduce((a, c) => a + c.data.length, 0));
    put("hong.mp4", b);
    const { out } = await run(["hong.mp4"]);
    expect(kinds(out)).toEqual(["hard file"]);
    expect(out).toMatch(/stops decoding after \d+ of 90 frames/);
  });
  it("đuôi .mp4 mà ruột là thứ khác", async () => {
    put("gia.mp4", "<!doctype html>không phải video");
    const { out } = await run(["gia.mp4"]);
    expect(findings(out)[0]).toContain("not an MP4, MOV or WebM file");
  });
  it("loại nén mà trình duyệt không giải được: chưa đo, không phải lỗi của tệp, và --strict không cho đạt", async () => {
    const b = mp4(calm);
    b.write("mp4v", b.indexOf("vp09"), "latin1");
    b.write("esds", b.indexOf("vpcC"), "latin1");
    put("cu.mp4", b);
    const { out, code } = await run(["cu.mp4", "--strict", "--for", "web"]);
    expect(findings(out)).toEqual([]);
    expect(out).toContain("not fully measured");
    expect(out).toContain("cannot decode MPEG-4 Part 2");
    expect(out).toMatch(/start,soft,ok/);
    expect(code).toBe(1);
  });
  it("ô cờ đảo màu cả màn hình: nhắc mềm, và --strict không cho qua vì phải có người xem", async () => {
    put("o-co.mp4", mp4(await make({ seconds: 2, draw: "for (let y = 0; y < 6; y++) for (let x = 0; x < 10; x++) { g.fillStyle = (x + y + Math.floor(i / 3)) % 2 ? '#ffffff' : '#101010'; g.fillRect(x * 32, y * 32, 32, 32); }" })));
    const { out, code } = await run(["o-co.mp4", "--strict"]);
    expect(kinds(out)).toEqual(["soft flash"]);
    expect(out).toMatch(/flash,hard,"1 finding[^"]*; not measured: light and dark parts swap fast/);
    expect(code).toBe(1);
  });
  it("trình duyệt nói không nhận kiểu nén này: chưa đo, không phải tệp hỏng", async () => {
    // HEVC bậc 5 (nhiều góc nhìn): không trình duyệt nào giải được, như video điện thoại trên máy không có card hợp.
    put("hevc-la.mp4", mp4(calm, { as: { entry: "hvc1", conf: "hvcC", data: Buffer.concat([Buffer.from([1, 5, 4, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 93]), Buffer.alloc(10)]) } }));
    const { out, code } = await run(["hevc-la.mp4", "--strict"]);
    expect(findings(out)).toEqual([]);
    expect(out).toContain("this browser cannot decode HEVC");
    expect(code).toBe(1);
  });
  it("tệp chỉ có tiếng: nói vậy, và là lỗi", async () => {
    const b = mp4(calm, { sound: true });
    b.write("meta", b.indexOf("vide"), "latin1");
    put("chi-tieng.mp4", b);
    expect(findings((await run(["chi-tieng.mp4"])).out)).toEqual([expect.stringMatching(/^hard,chi-tieng\.mp4,file,.*there is sound in it but no picture|^hard,file,.*there is sound in it but no picture/)]);
  });
  it("--for tiktok đo thật trên video, và chỉ khi được hỏi", async () => {
    const { out } = await run(["lanh.mp4", "--for", "tiktok"]);
    expect(kinds(out).filter((k) => k.endsWith("place")).length).toBeGreaterThan(0);
    expect(findings((await run(["lanh.mp4"])).out)).toEqual([]);
  });
  it("video HDR: ngưỡng chớp tính khác nên ghi là chưa đo", async () => {
    put("hdr.mp4", mp4(calm, { colr: 16 }));
    const { out } = await run(["hdr.mp4"]);
    expect(out).toMatch(/flash,hard,"not measured: the video is HDR/);
  });
  it("dài hơn --seconds: phần còn lại ghi là chưa đo", async () => {
    const { out, code } = await run(["lanh.mp4", "--seconds", "1", "--strict"]);
    expect(out).toContain("only the first 1 of 3 s were decoded");
    expect(code).toBe(1);
  });
  it("--for web: mục lục ở cuối tệp thì nhắc, ở đầu thì thôi", async () => {
    put("cuoi.mp4", mp4(calm, { late: true }));
    expect(kinds((await run(["cuoi.mp4", "--for", "web"])).out)).toEqual(["soft start"]);
    expect(kinds((await run(["cuoi.mp4"])).out)).toEqual([]);
    expect(kinds((await run(["lanh.mp4", "--for", "web"])).out)).toEqual([]);
  });
  it("--for youtube: dải đen làm sẵn trong hình thì nhắc; phông đen của chính cảnh quay thì không", async () => {
    const film = "for (let k = 0; k < 16; k++) { g.fillStyle = 'hsl(' + (k * 40 + t * 60) + ' 60% 60%)'; g.fillRect(k * w / 16, 0, w / 16 + 1, h); }";
    put("dai-den.mp4", mp4(await make({ seconds: 1, draw: `${film} g.fillStyle = '#000'; g.fillRect(0, 0, w, 24); g.fillRect(0, h - 24, w, 24);` })));
    put("nen-den.mp4", mp4(await make({ seconds: 1, draw: "g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe600'; g.fillRect(60, 70, 200, 36);" })));
    put("day.mp4", mp4(await make({ seconds: 1, draw: film })));
    const { out } = await run(["dai-den.mp4", "nen-den.mp4", "day.mp4", "--for", "youtube"]);
    expect(findings(out)).toHaveLength(1);
    expect(findings(out)[0]).toMatch(/^soft,dai-den.mp4,bars.*top and bottom are part of the picture and take 2[0-9]% of it/);
  });
  it("WebM cũng đo được", async () => {
    put("lanh.webm", webm(calm, { live: true }));
    const { out } = await run(["lanh.webm", "--strict"]);
    expect(out).toContain("pass: 1 file");
    expect(out).toContain("WebM, VP9");
  });
});

describe("mã QR trong video", () => {
  it("đọc được nội dung, và chỉ kể một lần dù hiện ở nhiều cảnh", async () => {
    put("qr.mp4", mp4(await make({ w: 480, h: 480, seconds: 2, draw: `g.fillStyle = t < 1 ? '#335577' : '#c0b070'; g.fillRect(0, 0, w, h); ${qr("130", "130", 8)}` })));
    const { out } = await run(["qr.mp4"]);
    expect(findings(out)).toEqual([]);
    expect(out.match(/QR code, /g)).toHaveLength(1);
    expect(out).toContain("https://github.com/ngoviet/design-kit");
  });
  it("mã bị che gần hết: lỗi cứng", async () => {
    put("qr-hong.mp4", mp4(await make({ w: 480, h: 480, seconds: 2, draw: `g.fillStyle = '#335577'; g.fillRect(0, 0, w, h); ${qr("130", "130", 8)} g.fillStyle = '#e02020'; g.fillRect(200, 200, 100, 100);` })));
    expect(kinds((await run(["qr-hong.mp4"])).out)).toEqual(["hard code"]);
  });
  it("mã đọc được ở cảnh này, bị che ở cảnh sau, cùng một chỗ: không phải mã hỏng", async () => {
    put("ma-hai-canh.mp4", mp4(await make({ w: 480, h: 480, seconds: 4, draw: `g.fillStyle = t < 2 ? '#ffffff' : '#c8d8c0'; g.fillRect(0, 0, w, h); ${qr("120", "120", 8)} if (t >= 2) { g.fillStyle = '#c1121f'; g.fillRect(190, 190, 90, 160); }` })));
    const { out } = await run(["ma-hai-canh.mp4"]);
    expect(findings(out).filter((l) => l.startsWith("hard"))).toEqual([]);
    expect(out).toContain("github.com/ngoviet/design-kit");
  });
  it("khung chụp rơi đúng lúc mã đang bị vật khác lướt qua: xem khung bên cạnh rồi mới nói", async () => {
    put("qr-luot.mp4", mp4(await make({ w: 480, h: 480, seconds: 2, draw: `g.fillStyle = '#335577'; g.fillRect(0, 0, w, h); ${qr("130", "130", 8)} if (t > 0.85 && t < 1.15) { g.fillStyle = '#e02020'; g.fillRect(200, 200, 100, 100); }` })));
    const { out } = await run(["qr-luot.mp4"]);
    expect(findings(out)).toEqual([]);
    expect(out).toContain("https://github.com/ngoviet/design-kit");
  });
});

describe("GIF", () => {
  it("GIF chớp là lỗi, chậm thì đạt", async () => {
    put("chop.gif", gif(320, 180, [0, 1], 7));
    put("cham.gif", gif(320, 180, [0, 1], 50));
    const { out } = await run(["chop.gif", "cham.gif"]);
    expect(findings(out)).toHaveLength(1);
    expect(findings(out)[0]).toMatch(/^hard,chop\.gif,flash/);
  });
  it("chỗ nối đầu với cuối cũng soát: một vòng chỉ có hai lần chớp, chạy lặp thì thành bảy lần một giây", async () => {
    // Một vòng 0,28 giây: đen, trắng, đen, trắng. Phát một lần thì chưa đủ bốn lần chớp.
    put("lap.gif", gif(320, 180, [0, 1, 0, 1], 7));
    expect(kinds((await run(["lap.gif"])).out)).toEqual(["hard flash"]);
  });
  it("GIF bị cắt ở giữa là lỗi; dài hơn --seconds thì phần sau ghi là chưa đo", async () => {
    const whole = gif(320, 180, Array.from({ length: 30 }, (_, i) => i % 2), 50);
    put("gif-dai.gif", whole);
    put("gif-cut.gif", whole.subarray(0, Math.floor(whole.length * 0.55)));
    expect(kinds((await run(["gif-cut.gif"])).out)[0]).toMatch(/^hard/);
    const { out } = await run(["gif-dai.gif", "--seconds", "3"]);
    expect(findings(out)).toEqual([]);
    expect(out).toMatch(/only the first 3 of 15 s were measured/);
  });
  it("GIF cũng ra mỗi cảnh một ảnh", async () => {
    put("hai-canh.gif", gif(320, 180, [0, 0, 1, 1], 100));
    await run(["hai-canh.gif", "--shots", "anh"]);
    expect(readdirSync(join(dir, "anh", "hai-canh-gif")).filter((f) => f.endsWith(".png"))).toHaveLength(2);
    expect(existsSync(join(dir, "anh", "hai-canh-gif.png"))).toBe(true);
  });
  it("GIF một khung là ảnh tĩnh", async () => {
    put("tinh.gif", gif(40, 40, [3], 10));
    const { out } = await run(["tinh.gif"]);
    expect(findings(out)).toEqual([]);
    expect(out).toContain("one still picture");
  });
});

describe("phụ đề đi cùng video", () => {
  const srt = (to: string): string => `1\n00:00:00,500 --> 00:00:02,000\nNấu xong tự giữ ấm\n\n2\n${to}\nMua ngay hôm nay\n`;
  it("cùng tên thì tự soát cùng, và so độ dài với video", async () => {
    put("phim.mp4", mp4(calm));
    put("phim.srt", srt("00:00:05,000 --> 00:00:07,000"));
    put("phim.en.vtt", `WEBVTT\n\n00:00.500 --> 00:02.000\nKeeps rice warm\n`);
    put("phim-khac.srt", srt("00:00:05,000 --> 00:00:07,000"));
    const { out } = await run(["phim.mp4"]);
    expect(out).not.toContain("phim-khac.srt");
    expect(out).toContain("phim.en.vtt");
    expect(findings(out)).toHaveLength(1);
    expect(findings(out)[0]).toMatch(/^hard,phim\.srt,captions.*after the video has ended at 0:03\.0/);
  });
  it("đứng một mình thì vẫn soát, và nói là chưa so với video", async () => {
    const { out, code } = await run(["phim-khac.srt", "--strict"]);
    expect(out).toContain("pass: 1 file");
    expect(out).toContain("checked without its video");
    expect(out).toContain("nothing decoded");
    expect(code).toBeUndefined();
  });
});

describe("nơi đăng", () => {
  const ok = { w: 1080, h: 1920, seconds: 30, bytes: 20e6, format: "MP4" };
  const said = (goal: string, v: Partial<typeof ok>): string[] => placeFindings(VIDEO_PLACES[goal]!, { ...ok, ...v }).map((f) => f.detail);
  it("video hợp quy định thì không báo ở nơi nào", () => {
    for (const goal of Object.keys(VIDEO_PLACES)) expect(said(goal, {}), goal).toEqual([]);
    expect(said("tiktok", { w: 1280, h: 720 })).toEqual([]);
    expect(said("shorts", { w: 1080, h: 1080, seconds: 180 })).toEqual([]);
  });
  it("mỗi quy định một lỗi", () => {
    expect(said("reels", { w: 1080, h: 1350 })).toEqual([expect.stringContaining("is not a shape a Reels ad takes: 9:16")]);
    expect(said("shorts", { w: 1920, h: 1080 })).toEqual([expect.stringContaining("lies on its side")]);
    expect(said("shorts", { seconds: 185 })).toEqual([expect.stringContaining("3:05.0 is too long for YouTube Shorts: at most 3 minutes")]);
    expect(said("tiktok", { w: 360, h: 640 })).toEqual([expect.stringContaining("at least 540 × 960")]);
    expect(said("tiktok", { w: 1080, h: 1350 })).toEqual([expect.stringContaining("9:16, 16:9, 1:1")]);
    expect(said("tiktok", { seconds: 700, bytes: 100e6 })).toEqual([expect.stringContaining("at most 10 minutes")]);
    expect(said("tiktok", { bytes: 600 * 1024 ** 2 })).toEqual([expect.stringContaining("600 MB is too heavy")]);
    expect(said("tiktok", { bytes: 1e6 })).toEqual([expect.stringContaining("267 kbps is less")]);
    expect(said("tiktok", { format: "WebM" })).toEqual([expect.stringContaining("MP4 or MOV")]);
  });
  it("phép đo nơi đăng chỉ có mặt khi nơi đó có quy định", async () => {
    const [plain, web, shorts] = [await run(["lanh.mp4"]), await run(["lanh.mp4", "--for", "web"]), await run(["lanh.mp4", "--for", "shorts"])].map((r) => r.out.split("\n").filter((l) => /^ {2}[a-z-]+,(hard|soft),/.test(l)).map((l) => l.trim().split(",")[0]));
    expect(plain).toEqual(["file", "flash", "code", "code-print"]);
    expect(web).toEqual(["file", "flash", "code", "code-print", "start"]);
    expect(shorts).toEqual(["file", "flash", "code", "place", "code-print", "bars"]);
  });
});

describe("lời gọi", () => {
  it("nhiều phát hiện quá thì nói còn bao nhiêu và xem bằng cờ nào; cờ đó chạy thật", async () => {
    put("nhieu.srt", "1\n00:00:01,000 --> 00:00:01,300\nMột câu dài hơn bốn mươi hai ký tự thì phải bẻ ra làm hai dòng cho dễ đọc\n\n2\n00:00:03,000 --> 00:00:12,000\n[TODO]\n");
    const few = (await run(["nhieu.srt", "--limit", "1"])).out;
    expect(findings(few)).toHaveLength(1);
    expect(few).toMatch(/more findings: add --full/);
    const all = (await run(["nhieu.srt", "--full"])).out;
    expect(findings(all).length).toBeGreaterThan(2);
    expect(all).not.toContain("add --full");
  });
  it("sai cách gọi thì nói ngay cách sửa", async () => {
    const { out, code } = await run(["khong-co.mp4"]);
    expect([out.includes("No such file"), code]).toEqual([true, 2]);
    put("cu.avi", "x");
    expect((await run(["cu.avi"])).out).toContain("export it as MP4");
    expect((await run(["lanh.mp4", "--for", "facebook"])).out).toContain("Known: reels, shorts, tiktok, youtube, web");
    expect((await run(["lanh.mp4", "--frames", "0"])).code).toBe(2);
  });
  it("thư mục có tệp không đọc được thì nói ra, và --strict không cho đạt", async () => {
    mkdirSync(join(dir, "tron"), { recursive: true });
    put("tron/a.srt", "1\n00:00:01,000 --> 00:00:03,000\nXin chào\n");
    put("tron/b.wmv", "x");
    const { out, code } = await run(["tron", "--strict"]);
    expect(out).toContain("1 file was not read (b.wmv)");
    expect(code).toBe(1);
  });
  it("trợ giúp kể đủ phép đo và nơi đăng", async () => {
    const { out } = await run(["--help"]);
    for (const c of VIDEO_CHECKS) expect(out).toContain(`  ${c.id}: `);
    for (const p of Object.keys(VIDEO_PLACES)) expect(out).toContain(p);
  });
});
