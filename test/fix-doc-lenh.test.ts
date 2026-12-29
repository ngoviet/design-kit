// Câu lệnh fix-doc: chỗ ghi, lời từ chối, mã thoát, tệp trả lời. Quy tắc sửa nằm ở fix-doc.test.ts.
import { chmodSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Step } from "../src/doc/fix.js";
import { docx, HEADER_ROW, LONG, picture, ppic, pptx, ptable, SHEET, SLIDES, TITLE, WORD_BODY, wp, wrow, wtable, xlsx } from "./doc-mau.js";
import { own, run } from "./gate.js";

let dir = "";
beforeEach(() => void (dir = own("fix-doc")));
const put = (name: string, b: Buffer | string): string => {
  writeFileSync(join(dir, name), b);
  return name;
};
const read = (name: string): Buffer => readFileSync(join(dir, name));
const fix = async (...argv: string[]): Promise<{ out: string; code: number | undefined }> => {
  const r = await run(["fix-doc", ...argv], dir);
  return { ...r, out: r.out.replace(/\\"/g, '"') };
};
/** Lệnh phải dừng ở mã 2, nói đúng lý do, và không để lại tệp nào. */
const refused = async (argv: string[], why: RegExp | string): Promise<void> => {
  const before = readdirSync(dir).sort().map((f) => [f, existsSync(join(dir, f, ".")) ? "" : read(f).toString("base64")]);
  const { out, code } = await fix(...argv);
  if (typeof why === "string") expect(out).toContain(why);
  else expect(out).toMatch(why);
  expect(code).toBe(2);
  expect(readdirSync(dir).sort().map((f) => [f, existsSync(join(dir, f, ".")) ? "" : read(f).toString("base64")])).toEqual(before);
};
/** Có hai đoạn trống liền nhau dùng để cách dòng. */
const BAD = docx([...WORD_BODY, wp(""), wp(""), wp(LONG)]);

describe("ghi tệp", () => {
  it("ghi bản sửa ra tệp mới, tệp gốc còn nguyên từng byte", async () => {
    put("bao-gia.docx", BAD);
    const { out, code } = await fix("bao-gia.docx", "--ra", "xong/bao-gia-sua.docx");
    expect(code).toBeUndefined();
    expect(out).toContain('status: "fixed 2 things in 1 check; findings 0 hard, 1 soft → 0 hard, 0 soft (contrast not counted, check-doc measures it)"');
    expect(out).toMatch(/written: xong\/bao-gia-sua\.docx \(\d+ KB\)/);
    expect(out).toMatch(/kept: "?\d+ of \d+ parts copied byte for byte; the other 1 differ/);
    expect(out).toContain("0 findings left");
    expect(read("bao-gia.docx").equals(BAD)).toBe(true);
    // Chính tệp vừa ghi phải qua được lệnh soát.
    const after = await run(["check-doc", "xong/bao-gia-sua.docx", "--no-render", "--strict"], dir);
    expect(after.out).toContain("0 hard failures, 0 soft");
    expect(after.code).toBeUndefined();
  });

  it("--dry-run không ghi gì, kể cả khi có --ra trỏ vào tệp đang có", async () => {
    put("bao-gia.docx", BAD);
    put("cu.docx", "của người khác");
    for (const more of [[], ["--ra", "moi.docx"], ["--ra", "cu.docx"], ["--ra", "cu.docx", "--force"]]) {
      const { out, code } = await fix("bao-gia.docx", "--dry-run", ...more);
      expect(out).toContain("would fix 2 things in 1 check");
      expect(out).toContain("dry run: nothing written");
      expect(code).toBeUndefined();
    }
    expect(readdirSync(dir).sort()).toEqual(["bao-gia.docx", "cu.docx"]);
    expect(read("cu.docx").toString()).toBe("của người khác");
  });

  it("không có gì để sửa thì không ghi tệp nào", async () => {
    put("sach.docx", docx());
    const { out, code } = await fix("sach.docx", "--ra", "moi.docx");
    expect(out).toContain('status: "nothing to fix without being told more: 0 hard, 0 soft findings left (contrast not counted, check-doc measures it)"');
    expect(out).toContain("nothing written: no change");
    expect(code).toBeUndefined();
    expect(readdirSync(dir)).toEqual(["sach.docx"]);
  });

  it("tệp đích đã có thì dừng; --force mới thay", async () => {
    put("bao-gia.docx", BAD);
    put("cu.docx", "của người khác");
    await refused(["bao-gia.docx", "--ra", "cu.docx"], "cu.docx already exists, so nothing was written");
    expect((await fix("bao-gia.docx", "--ra", "cu.docx", "--force")).out).toContain("written: cu.docx");
    expect(read("cu.docx").subarray(0, 2).toString()).toBe("PK");
    expect(readdirSync(dir).sort()).toEqual(["bao-gia.docx", "cu.docx"]);
  });

  it("chỗ đích không ghi được: nói là chưa ghi, không đưa ra lỗi trần, không để lại tệp dở", async () => {
    put("bao-gia.docx", BAD);
    put("la-tep.txt", "x");
    const { out, code } = await fix("bao-gia.docx", "--ra", "la-tep.txt/moi.docx");
    expect(out).toMatch(/^error: "?la-tep\.txt\/moi\.docx could not be written \((EEXIST|ENOTDIR|ENOENT)\)/);
    expect(out).not.toContain("written: ");
    expect(code).toBe(1);
    expect(readdirSync(dir).sort()).toEqual(["bao-gia.docx", "la-tep.txt"]);
  });

  it.runIf(process.platform === "win32")("--force lên tệp chỉ đọc: tệp đó còn nguyên", async () => {
    put("bao-gia.docx", BAD);
    put("khoa.docx", "bản đã ký");
    chmodSync(join(dir, "khoa.docx"), 0o444);
    const { out, code } = await fix("bao-gia.docx", "--ra", "khoa.docx", "--force");
    chmodSync(join(dir, "khoa.docx"), 0o666);
    expect(out).toMatch(/khoa\.docx could not be written \(EPERM\)[^]*The file that was there is unchanged/);
    expect([code, read("khoa.docx").toString(), readdirSync(dir).sort()]).toEqual([1, "bản đã ký", ["bao-gia.docx", "khoa.docx"]]);
  });
});

describe("bước so cuối", () => {
  afterEach(() => {
    vi.doUnmock("../src/doc/fix-word.js");
    vi.resetModules();
  });
  it("một việc sửa đụng tới thứ nó không khai: lệnh dừng, không ghi tệp nào", async () => {
    put("bao-gia.docx", BAD);
    // Việc sửa hỏng: khai là chỉ sửa khoảng cách mà đổi cả chữ.
    const broken: Step = {
      check: "spacing",
      run: (f, say) => {
        const t = f.xml(f.main)!.all("w:t")[0]!;
        f.patch(f.main).replace(t.open, t.close, "Chữ khác");
        say("paragraph 1", "spacing");
      },
    };
    vi.resetModules();
    vi.doMock("../src/doc/fix-word.js", async (orig) => ({ ...(await orig<typeof import("../src/doc/fix-word.js")>()), WORD_STEPS: [broken] }));
    const { main } = await import("../src/cli.js");
    let out = "";
    const prev = process.exitCode;
    process.exitCode = undefined;
    await main({ argv: ["fix-doc", "bao-gia.docx", "--ra", "moi.docx"], stdout: { write: (c: string) => (out += c) }, runtime: { env: process.env, home: "", cwd: dir } });
    const code = process.exitCode;
    process.exitCode = prev;
    expect(out).toContain("differs from the original where nothing should change");
    expect(out).toContain("Nothing was written");
    expect(code).toBe(1);
    expect(readdirSync(dir)).toEqual(["bao-gia.docx"]);
  });
});

describe("từ chối", () => {
  it("tên khác mà là cùng một tệp (liên kết cứng): dừng, kể cả khi có --force", async () => {
    put("bao-gia.docx", BAD);
    linkSync(join(dir, "bao-gia.docx"), join(dir, "ten-khac.docx"));
    await refused(["bao-gia.docx", "--ra", "ten-khac.docx", "--force"], "--ra is the original file");
  });

  it("không bao giờ ghi đè tệp đang đọc, viết đường dẫn kiểu nào cũng vậy", async () => {
    put("bao-gia.docx", BAD);
    mkdirSync(join(dir, "con"));
    const same = ["bao-gia.docx", "./bao-gia.docx", "con/../bao-gia.docx", join(dir, "bao-gia.docx"), ...(process.platform === "win32" ? ["BAO-GIA.DOCX"] : [])];
    for (const ra of same) await refused(["bao-gia.docx", "--ra", ra, "--force"], "--ra is the original file");
  });

  it.runIf(process.platform === "win32")("tên có dấu hai chấm: Windows ghi vào một luồng ẩn, tệp nhìn thấy có 0 byte", async () => {
    put("bao-gia.docx", BAD);
    await refused(["bao-gia.docx", "--ra", "Báo giá 10:30.docx"], 'a Windows file name cannot hold ":"');
    // Luồng ẩn này gắn vào chính tệp gốc.
    await refused(["bao-gia.docx", "--ra", "bao-gia.docx:sua.docx", "--force"], 'a Windows file name cannot hold ":"');
    await refused(["bao-gia.docx", "--ra", "giá?.docx"], 'cannot hold "?"');
    expect((await fix("bao-gia.docx", "--ra", join(dir, "Báo giá 10h30.docx"))).out).toContain('written: Báo giá 10h30.docx');
  });

  it("ruột là loại khác với tên: chương trình mở đuôi đó không đọc được, nên không sửa", async () => {
    put("doi-ten.docx", xlsx());
    await refused(["doi-ten.docx", "--ra", "b.docx"], "it holds an Excel workbook but is named .docx");
  });

  it("thiếu --ra, đổi đuôi, trỏ vào thư mục", async () => {
    put("bao-gia.docx", BAD);
    mkdirSync(join(dir, "con.docx"));
    await refused(["bao-gia.docx"], "--ra is required");
    await refused(["bao-gia.docx"], "design-kit fix-doc bao-gia.docx --ra bao-gia-sua.docx");
    await refused(["bao-gia.docx", "--ra", "bao-gia.pdf"], "the copy keeps the original's extension (.docx)");
    await refused(["bao-gia.docx", "--ra", "con.docx", "--force"], "con.docx is a folder");
  });

  it("PDF, thư mục, tệp đời cũ, tệp không có, tệp không phải tài liệu", async () => {
    put("a.pdf", "%PDF-1.7");
    put("cu.doc", "x");
    put("a.txt", "x");
    mkdirSync(join(dir, "con"));
    await refused(["a.pdf", "--ra", "b.pdf"], "a PDF is not edited");
    await refused(["con", "--ra", "b.docx"], "con is a folder: fix-doc takes one file at a time");
    await refused(["cu.doc", "--ra", "b.doc"], "Save it as .docx");
    await refused(["khong-co.docx", "--ra", "b.docx"], "No such file or folder: khong-co.docx");
    await refused(["a.txt", "--ra", "b.txt"], "not a Word, PowerPoint, Excel or PDF file");
  });

  it("tệp hỏng: nói là không đổi gì", async () => {
    put("hong.docx", BAD.subarray(0, 900));
    await refused(["hong.docx", "--ra", "b.docx"], /hong\.docx was not changed: /);
  });

  it("--skip: để yên phép đó; tên lạ thì dừng chứ không lờ đi", async () => {
    put("bao-gia.docx", BAD);
    expect((await fix("bao-gia.docx", "--dry-run", "--skip", "spacing")).out).toContain("nothing to fix without being told more: 0 hard, 1 soft finding left");
    await refused(["bao-gia.docx", "--dry-run", "--skip", "spacing,contrast"], "--skip contrast: not something fix-doc changes");
  });

  it("ký tự điều khiển trong câu trả lời: ghi vào là tệp không mở được, nên không nhận", async () => {
    put("anh.docx", docx(WORD_BODY.map((b, i) => (i === 5 ? picture(undefined) : b))));
    put("tra-loi.json", JSON.stringify({ alt: { "after table 1 · picture Ảnh 1": "Nồi cơm\x0bđặt trên bàn" } }));
    await refused(["anh.docx", "--ra", "x.docx", "--answers", "tra-loi.json"], 'alt text for "after table 1 · picture Ảnh 1": it contains the character U+000B');
    await refused(["anh.docx", "--ra", "x.docx", "--title", "Nồi cơm\x07 điện"], "title: it contains the character U+0007");
  });

  it("tiêu đề hay chữ thay thế không nói lên gì thì không nhận", async () => {
    put("bao-gia.docx", docx([...WORD_BODY, picture(undefined)]));
    await refused(["bao-gia.docx", "--dry-run", "--title", "Document1"], /title "Document1": /);
    put("t.json", '{"alt": {"after paragraph 5 · picture Ảnh 1": "image1.png"}}');
    await refused(["bao-gia.docx", "--dry-run", "--answers", "t.json"], /alt text for "after paragraph 5 · picture Ảnh 1": /);
  });
});

describe("tệp trả lời", () => {
  it("sai chỗ nào nói chỗ đó", async () => {
    put("bao-gia.docx", BAD);
    const bad: Array<[string, string | RegExp]> = [
      ["{", /--answers t\.json: .*JSON/],
      ["[]", "--answers t.json: not a JSON object"],
      ['{"heading": {}}', 'unknown key "heading"; use title, alt, headings, tables, columns'],
      ['{"title": 5}', "title: not text"],
      ['{"alt": ["x"]}', "alt: not an object"],
      ['{"alt": {"a": ""}}', 'alt, "a": "" is not text, or null for a decorative picture'],
      ['{"headings": {"paragraph 1": 0}}', 'headings, "paragraph 1": 0 is not a level from 1 to 9'],
      ['{"headings": {"paragraph 1": "1"}}', 'headings, "paragraph 1": "1" is not a level from 1 to 9'],
      ['{"tables": {"table 1": false}}', 'tables, "table 1": false is not true'],
      ['{"columns": {"A!B": ";"}}', 'columns, "A!B": ";" is not ",", ".", "dmy", "mdy" or "text"'],
      ['{"headings": {"paragraph 99": 1}}', 'no "paragraph 99" in this file'],
      ['{"alt": {"nowhere": "Tủ điện"}}', 'no picture called "nowhere" in this file'],
    ];
    for (const [json, why] of bad) {
      put("t.json", json);
      await refused(["bao-gia.docx", "--ra", "b.docx", "--answers", "t.json"], why);
    }
    await refused(["bao-gia.docx", "--ra", "b.docx", "--answers", "khong-co.json"], /--answers khong-co\.json: /);
  });

  /** Các khoá mà lệnh hỏi, đúng như nó in ra. Bảng "fixed" cũng có dòng bắt đầu bằng "alt", nên chỉ đọc trong mục "asks". */
  const asks = (out: string): Array<[string, string]> => [...(/^asks\[[^\n]*\n((?: {2}[^\n]*\n?)*)/m.exec(out)?.[1] ?? "").matchAll(/^ {2}(alt|headings|tables|columns|title),("[^"]*"|[^,]*),/gm)].map((m) => [m[1]!, m[2]!.replace(/^"|"$/g, "")]);

  it("mọi khoá mà lệnh hỏi đều chép thẳng vào tệp trả lời được, và trả lời xong thì hết câu hỏi", async () => {
    const vague = [["Dòng máy", "Dung tích"], ["Nhỏ", "1 lít"], ["Vừa", "3 lít"]];
    const files: Array<[string, Buffer, string[]]> = [
      ["a.docx", docx([wp(LONG), wp("Giới thiệu", { run: "<w:b/>" }), wp(LONG), wtable([wrow(HEADER_ROW), wrow(["Nồi cơm điện", "2", "24.800.000"]), wrow(["Lòng nồi", "8", "6.400.000"])]), picture(undefined), wp("Điều kiện", { run: "<w:b/>" }), wp(LONG)], { title: "" }), ["alt", "headings", "headings", "tables", "title"]],
      ["b.pptx", pptx([SLIDES[0]!, TITLE("Ba dòng máy") + ptable([1, 2, 6, 2], vague, { firstRow: false }).replace(/ b="1"/g, "") + ppic("Ảnh", [8, 2, 3, 3], undefined)]), ["alt", "tables"]],
      ["c.xlsx", xlsx([{ rows: [["Tên", "Hệ số"], ["A", "1.234"], ["B", "2.500"], ["C", "3.100"]] }], { title: "" }), ["columns", "title"]],
    ];
    const VALUE: Record<string, unknown> = { alt: "Tủ điện, cửa mở", headings: 1, tables: true, columns: "," };
    for (const [name, bytes, want] of files) {
      put(name, bytes);
      const first = await fix(name, "--dry-run");
      const keys = asks(first.out);
      expect(keys.map(([k]) => k), name).toEqual(want);
      const answers: Record<string, unknown> = {};
      for (const [k, at] of keys) {
        if (k === "title") answers["title"] = "Báo giá nồi cơm điện";
        else answers[k] = { ...(answers[k] as object | undefined), [at]: VALUE[k] };
      }
      put("t.json", `\u{feff}${JSON.stringify(answers)}`);
      const { out, code } = await fix(name, "--ra", `sua-${name}`, "--answers", "t.json");
      expect(code, out).toBeUndefined();
      expect(asks(out), name).toEqual([]);
      expect(out).toContain("0 findings left");
    }
  });

  it("câu mẫu trong lời khuyên dùng đúng khoá của câu hỏi đầu tiên", async () => {
    put("a.docx", docx([...WORD_BODY, picture(undefined)]));
    expect((await fix("a.docx", "--dry-run")).out).toContain('{"alt": {"after paragraph 5 · picture Ảnh 1": "what it shows"}}');
  });

  it("--title thắng tiêu đề trong tệp trả lời; bảng tính in ghi chú tổng sẽ đổi", async () => {
    put("a.xlsx", xlsx([{ rows: SHEET.map((r, i) => (i === 2 ? [r[0], r[1], "980.000.000"] : r)) }], { title: "" }));
    put("t.json", '{"title": "Tên trong tệp"}');
    const { out } = await fix("a.xlsx", "--ra", "b.xlsx", "--answers", "t.json", "--title", " Doanh thu tháng 11 ");
    expect(out).toContain('title set to "Doanh thu tháng 11"');
    expect(out).toMatch(/notes\[1\]: .*formulas that change once Excel recalculates: Doanh thu!C5 was 4,330,000, will be 983,350,000/);
  });
});
