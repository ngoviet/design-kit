import { describe, expect, it } from "vitest";
import { clock, judgeCaptions, readCaptions } from "../src/video/captions.js";

const at = (s: number): string => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", ",");
type C = [from: number, to: number, text: string];
const srt = (...list: C[]): Buffer => Buffer.from(list.map(([a, b, t], i) => `${i + 1}\n${at(a)} --> ${at(b)}\n${t}\n`).join("\n"));
const vtt = (...list: C[]): Buffer => Buffer.from(`WEBVTT\n\n${list.map(([a, b, t]) => `${at(a).replace(",", ".")} --> ${at(b).replace(",", ".")} align:center\n${t}\n`).join("\n")}`);
const said = (b: Buffer, ends?: number): string[] => judgeCaptions(readCaptions(b, b.toString("latin1", 0, 6) === "WEBVTT"), ends).findings.map((f) => `${f.gate} ${f.check} ${f.where}: ${f.detail}`);
const GOOD: C[] = [[1, 3, "Nồi cơm điện 1,8 lít"], [3.2, 6, "Nấu xong tự giữ ấm\ntới tám tiếng"]];

describe("đọc phụ đề", () => {
  it("SRT và WebVTT ra cùng câu, cùng giờ", () => {
    for (const b of [srt(...GOOD), vtt(...GOOD)]) {
      const c = readCaptions(b, b.toString("latin1", 0, 6) === "WEBVTT");
      expect(c.cues.map((x) => [x.from, x.to, x.lines])).toEqual([[1, 3, ["Nồi cơm điện 1,8 lít"]], [3.2, 6, ["Nấu xong tự giữ ấm", "tới tám tiếng"]]]);
      expect([c.wrong, c.unread]).toEqual([[], undefined]);
    }
  });
  it("câu đúng thì không báo gì", () => {
    expect(said(srt(...GOOD), 10)).toEqual([]);
    expect(said(vtt(...GOOD), 10)).toEqual([]);
  });
  it("xuống dòng kiểu Windows, dấu BOM, thiếu số thứ tự, giờ ngắn của WebVTT", () => {
    expect(said(Buffer.from(`\u{feff}${srt(...GOOD).toString().replace(/\n/g, "\r\n")}`))).toEqual([]);
    const c = readCaptions(Buffer.from("WEBVTT - phim\n\nNOTE không phải câu\n\nSTYLE\n::cue { color: red }\n\n00:01.500 --> 00:03.000 line:0\nXin chào"), true);
    expect(c.cues).toEqual([{ from: 1.5, to: 3, lines: ["Xin chào"] }]);
  });
  it("thẻ kiểu chữ, mốc giờ từng tiếng, vị trí không tính là chữ", () => {
    const c = readCaptions(srt([1, 3, "{\\an8}<i>Nấu</i> <font color=\"#fff\">nhanh</font> <00:00:02.000><c.vang>gọn</c>"], [4, 6, "3 < 5 &amp; 7 > 2"]), false);
    expect(c.cues.map((x) => x.lines[0])).toEqual(["Nấu nhanh gọn", "3 < 5 & 7 > 2"]);
  });
  it("UTF-16 thì đọc được ở SRT, còn WebVTT thì là lỗi", () => {
    const wide = (b: Buffer): Buffer => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(b.toString(), "utf16le")]);
    expect(said(wide(srt(...GOOD)))).toEqual([]);
    expect(judgeCaptions(readCaptions(wide(vtt(...GOOD)), true)).findings.map((f) => f.check)).toEqual(["captions"]);
  });
  it("không phải UTF-8 thì là lỗi, và nói là chưa đo được phần còn lại", () => {
    const j = judgeCaptions(readCaptions(Buffer.from([0x31, 0x0a, 0x4e, 0xe5, 0xd0, 0x0a]), false));
    expect(j.findings.map((f) => [f.gate, f.check])).toEqual([["hard", "captions"]]);
    expect(j.findings[0]!.detail).toContain("UTF-8");
    expect(j.gaps.has("reading")).toBe(true);
  });
  it("giờ in ra dễ đọc", () => expect([0, 12.44, 65, 3725, 59.96].map(clock)).toEqual(["0:00.0", "0:12.4", "1:05.0", "1:02:05.0", "1:00.0"]));
  it("chuỗi dấu nhỏ hơn dài không làm lệnh chậm", () => {
    const t0 = Date.now();
    readCaptions(srt([1, 3, "<a".repeat(40_000)], [4, 6, "{\\".repeat(40_000)]), false);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});

describe("chấm phụ đề", () => {
  it("dòng dài quá 42 chữ thì nhắc, đúng 42 thì thôi", () => {
    const line = (n: number): string => "Nấu cơm ngon hơn mỗi ngày với nồi mới của nhà mình đây".slice(0, n);
    expect(said(srt([1, 6, line(42)]))).toEqual([]);
    expect(said(srt([1, 6, line(43)]))).toEqual([expect.stringMatching(/^soft reading 0:01.0: 1 caption has a line of more than 42 characters \(longest 43\)/)]);
  });
  it("dấu viết rời không làm một chữ thành hai ba chữ", () => {
    const text = "Mỗi bữa cơm đều dẻo thơm nhờ lòng nồi dày";
    expect(text.normalize("NFD").length).toBeGreaterThan(48);
    expect(said(srt([1, 5, text.normalize("NFD")]))).toEqual([]);
  });
  it("quá 17 chữ một giây thì nhắc, và nói câu nhanh nhất", () => {
    const text = "Lòng nồi dày ba lớp chống dính";
    expect(text.length).toBe(30);
    expect(said(srt([1, 1 + 30 / 17, text]))).toEqual([]);
    const [f] = said(srt([1, 2.5, text], [3, 6, text]));
    expect(f).toMatch(/^soft reading 0:01.0 \(20\): 1 caption goes by faster than 17 characters a second/);
  });
  it("ba dòng, hiện quá ngắn, để quá lâu, chồng lên nhau, câu rỗng", () => {
    expect(said(srt([1, 4, "Một\nHai\nBa"]))[0]).toContain("more than two lines");
    expect(said(srt([1, 1.5, "Nhé"]))[0]).toContain("less than 0.83 s");
    expect(said(srt([1, 9, "Giữ ấm"]))[0]).toContain("longer than 7 s");
    expect(said(srt([1, 4, "Một câu"], [3, 6, "Câu nữa"]))[0]).toContain("while the one before is still showing");
    expect(said(srt([1, 3, "Một câu"], [4, 6, "<i></i>"]))[0]).toContain("1 caption is empty");
    // Câu sau bắt đầu đúng lúc câu trước hết là chuyện thường.
    expect(said(srt([1, 3, "Một câu"], [3, 5, "Câu nữa"]))).toEqual([]);
  });
  it("giờ viết sai, kết thúc trước khi bắt đầu: người xem không thấy, nên là lỗi cứng", () => {
    expect(said(srt([5, 3, "Ngược"], [6, 8, "Xuôi"]))).toEqual([expect.stringMatching(/^hard captions 0:05.0: 1 caption ends before/)]);
    expect(said(Buffer.from("1\n00:00:01,000 -> 00:00:03,000\nMũi tên sai\n"))).toEqual([expect.stringMatching(/^hard captions file: there is no caption/)]);
    expect(said(Buffer.from("1\n00:00:0l,000 --> 00:00:03,000\nChữ l thay số 1\n\n2\n00:00:04,000 --> 00:00:06,000\nĐúng\n"))).toEqual([expect.stringMatching(/^hard captions line 2: 1 caption has a time that players cannot read/)]);
  });
  it("WebVTT thiếu dòng đầu thì trình duyệt không hiện gì", () => {
    const j = judgeCaptions(readCaptions(srt(...GOOD), true));
    expect(j.findings.map((f) => f.detail)).toEqual([expect.stringContaining("WEBVTT")]);
  });
  it("câu nằm sau khi video đã hết", () => {
    expect(said(srt(...GOOD, [12, 14, "Mua ngay hôm nay"]), 10)).toEqual([expect.stringMatching(/^hard captions 0:12.0: 1 caption starts after the video has ended at 0:10.0/)]);
    expect(said(srt(...GOOD, [12, 14, "Mua ngay hôm nay"]), 14)).toEqual([]);
  });
  it("chữ giữ chỗ còn sót", () => {
    expect(said(srt([1, 4, "Lorem ipsum dolor"]))).toEqual([expect.stringMatching(/^hard placeholder 0:01.0/)]);
  });
  it("tiếng Trung, Nhật, Hàn: nói là chưa đo, không áp giới hạn của chữ cái", () => {
    const j = judgeCaptions(readCaptions(srt([1, 2, "这是一个非常好用的电饭煲非常好用真的非常好用啊"]), false));
    expect([j.findings, [...j.gaps.keys()]]).toEqual([[], ["reading"]]);
  });
});
