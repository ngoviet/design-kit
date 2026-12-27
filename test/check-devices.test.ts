// Khổ màn và thiết bị: hồ sơ, màn lớn, màn thấp, máy gập, tai thỏ, TV, trang không hover, mật độ điểm. Mỗi phép đo có trang sai và trang
// đúng trong test/fixtures/: trang đúng gom các ca dễ báo oan.
import { describe, expect, it } from "vitest";
import { heightFor, impViewports, parseSize, PROFILES, screenScaleFinding, SWEEP_SIZES } from "../src/sizes.js";
import { BASE, check, rows, run } from "./gate.js";

describe("sizes", () => {
  it("reads a width or WxH, keeps the old heights of the three default widths", () => {
    expect(parseSize("390")).toEqual({ w: 390, h: 844 });
    expect(parseSize("320")).toEqual({ w: 320, h: 720 });
    expect(parseSize("1280")).toEqual({ w: 1280, h: 800 });
    expect(parseSize("1024")).toEqual({ w: 1024, h: 900 });
    expect(parseSize(" 1280x720 ")).toEqual({ w: 1280, h: 720 });
    expect(parseSize("844×390")).toEqual({ w: 844, h: 390 });
    expect(heightFor(2560)).toBe(900);
    expect(parseSize("7680x4320")).toEqual({ w: 7680, h: 4320 });
    expect(parseSize("8192x4320")).toEqual({ w: 8192, h: 4320 });
    for (const bad of ["99", "9000", "390x", "x390", "390x99", "abc", "12.5"]) expect(parseSize(bad)).toBeUndefined();
  });
  it("the devices profile has real heights and a short landscape, and the sweep reaches 8K with the low screens", () => {
    expect(PROFILES["devices"]!.sizes.map((s) => `${s.w}x${s.h}`)).toEqual(["320x568", "390x844", "480x320", "768x1024", "1280x720", "1920x1080"]);
    expect(Math.max(...SWEEP_SIZES.map((s) => s.w))).toBe(7680);
    expect(SWEEP_SIZES).toContainEqual({ w: 568, h: 320 });
    expect(SWEEP_SIZES).toContainEqual({ w: 3840, h: 2160 });
    expect(SWEEP_SIZES).toContainEqual({ w: 640, h: 360 });
    expect(SWEEP_SIZES).toContainEqual({ w: 844, h: 390 });
    // Khổ phổ biến còn sót (StatCounter 11/2026) và hai đầu: WCAG 320×256, màn ngoài máy gập vỏ sò, kiosk dọc, 32:9
    for (const s of ["375x667", "360x400", "800x1280", "1440x900", "1470x956", "1920x1200", "1080x1920", "320x256", "5120x1440", "500x495", "669x867", "951x585", "960x480", "1024x600"]) {
      expect(SWEEP_SIZES.map((z) => `${z.w}x${z.h}`)).toContain(s);
    }
    expect(SWEEP_SIZES).toHaveLength(36);
    expect(new Set(SWEEP_SIZES.map((z) => `${z.w}x${z.h}`)).size).toBe(36);
    expect([...SWEEP_SIZES].sort((x, y) => x.w - y.w || x.h - y.h)).toEqual(SWEEP_SIZES);
  });
  it("Impeccable scans a width at one height whether or not it is the widest of the run (14/12/2026)", () => {
    const hOf = (ws: number[], h: Record<number, number> = {}): Record<number, number> => Object.fromEntries(ws.map((w) => [w, h[w] ?? heightFor(w)]));
    const imp = (ws: number[], h?: Record<number, number>): string[] => impViewports(ws, hOf(ws, h));
    expect(imp([320, 390, 1280])).toEqual(["1280x800", "390x844", "320x720"]);
    // --recheck thu lượt còn đúng khổ của phát hiện: trước kia 390 → 390x800, 320 → 320x800.
    expect(imp([390])).toEqual(["390x844"]);
    expect(imp([320])).toEqual(["320x720"]);
    expect(imp([1280])).toEqual(["1280x800"]);
    expect(imp([320, 390])).toEqual(["390x844", "320x720"]);
    expect(imp([768])).toEqual(["768x800"]);
    // Màn trên 2560: đúng chiều cao của lượt. Hồ sơ devices: 320 vẫn quét 320x720 như trước.
    expect(imp([390, 3840], { 3840: 2160 })).toEqual(["3840x2160", "390x844"]);
    const dev = PROFILES["devices"]!.sizes;
    expect(impViewports(dev.map((s) => s.w), Object.fromEntries(dev.map((s) => [s.w, s.h])))).toEqual(["1920x800", "390x844", "320x720"]);
    // Bất biến: khổ engine của mỗi bề rộng trong lượt đủ chính là khổ của lượt chỉ có bề rộng đó.
    for (const ws of [[320, 390, 1280], [390, 1280], [320, 390], [390, 3840]]) {
      for (const vp of imp(ws, { 3840: 2160 })) expect(imp([Number(vp.split("x")[0])], { 3840: 2160 })).toEqual([vp]);
    }
  });
  it("rejects an unknown profile, a profile with --viewports, a width given twice and a bad --touch", async () => {
    const bad = async (...a: string[]) => run(["check", "test/fixtures/tot.html", ...a]);
    for (const [args, msg] of [
      [["--profile", "watch"], "unknown profile watch"],
      [["--profile", "devices", "--viewports", "390"], "drop --viewports"],
      [["--profile", "devices", "--fresh"], "--profile devices includes --sweep, which needs resize in place: drop --fresh"],
      [["--viewports", "390x844,390x600"], "each width once"],
      [["--viewports", "390x"], "--viewports: widths between"],
      [["--touch", "500"], "--touch must be"],
      [["--engine", "gecko"], "--engine: chromium or webkit"],
    ] as const) {
      const { out, code } = await bad(...args);
      expect(out).toContain(msg);
      expect(code).toBe(2);
    }
  });
  it("defaults stay 320/390/1280, the profile prints its sizes and measures the page at each", async () => {
    const d = await run(["check", "test/fixtures/mo-dan.html", "--no-impeccable", "--no-shots", "--no-standalone", "--no-copy", "--no-cache", "--schemes", "light"]);
    expect(d.out).toContain("light × 320/390/1280 px via");
    const p = await check("mo-dan", "--profile", "devices");
    expect(p).toMatch(/light × 320x568\/390\/480x320\/768x1024\/1280x720\/1920x1080 px \+ 34 swept sizes via/);
    expect(p).toContain("pass: 1 pages");
  }, 120_000);
});

describe("big and short screens", () => {
  it("screen-scale asks for bigger text only from 1.5x of 2560x1440, and only when the page did not grow", () => {
    expect(screenScaleFinding(16, 3840, 2160)).toContain("need 17.5px");
    expect(screenScaleFinding(16, 7680, 4320)).toContain("need 28px");
    expect(screenScaleFinding(22, 3840, 2160)).toBeUndefined();
    expect(screenScaleFinding(40, 7680, 4320)).toBeUndefined();
    expect(screenScaleFinding(16, 2160, 3840)).toContain("need 17.5px");
    for (const [w, h] of [[2560, 1440], [3440, 1440], [1920, 1080], [1440, 2560], [1080, 1920]] as const) expect(screenScaleFinding(16, w, h)).toBeUndefined();
  });
  it("fixed px text on a 4K screen and a dialog cut off at 480x320 are reported; a kit page with a scrolling dialog is not", async () => {
    const sizes = ["--viewports", "480x320,3840x2160"];
    const bad = await check("man-lon-sai", ...sizes);
    expect(rows(bad, "screen-scale")).toHaveLength(1);
    expect(rows(bad, "screen-scale")[0]).toContain("3840x2160");
    expect(rows(bad, "dialog-fit").join(" ")).toContain("480x320");
    const good = await check("man-lon-dung", ...sizes);
    expect(rows(good, "screen-scale")).toEqual([]);
    expect(rows(good, "dialog-fit")).toEqual([]);
    // Cỡ chữ người đọc chọn phải đi trọn qua công thức phóng màn lớn: 200% ở 4K là 22 → 44 px, không phải 22 → 32.
    expect(rows(good, "text-zoom")).toEqual([]);
  }, 120_000);
});

describe("engine", () => {
  it("webkit runs when installed, else says how to install it; nothing is downloaded by itself", async () => {
    const { out, code } = await run(["check", "test/fixtures/loi.html", ...BASE, "--viewports", "390", "--engine", "webkit"]);
    if (out.includes("BROWSER_MISSING")) {
      expect(out).toContain("npx playwright install webkit");
      expect(code).not.toBe(0);
      return;
    }
    expect(out).toContain("via webkit (playwright)");
    // Trên WebKit chỉ render và errors còn cứng.
    for (const l of out.split("\n").filter((x) => /^\s+hard,/.test(x))) expect(l).toMatch(/^\s+hard,(render|errors),/);
  }, 120_000);
});

describe("fold", () => {
  it("reports a control across the fold of a half-folded foldable, with --profile devices only", async () => {
    const out = await check("gap-sai", "--profile", "devices");
    expect(rows(out, "fold").join("\n")).toMatch(/button \\?"Chọn giờ\\?"[^\n]*sits across the fold of a 750x832 foldable open like a book/);
    expect(out).toMatch(/fold: 1 page put \d+ lines of text across the fold/);
    expect(await check("gap-sai", "--viewports", "390")).toMatch(/fold,soft,skipped/);
  });

  it("passes a page that lays out two panes on the viewport segments", async () => {
    const out = await check("gap-dung", "--profile", "devices");
    expect(rows(out, "fold")).toEqual([]);
    expect(out).not.toMatch(/fold: \d+ page/);
  });
});

describe("safe-inset", () => {
  it("emulates the notch and the home indicator on a viewport-fit=cover page, upright and sideways", async () => {
    const out = await check("tai-tho-sai", "--viewports", "390,1280x720");
    const l = rows(out, "safe-inset").join("\n");
    expect(l).toMatch(/header \\?"Mạng nhà\\?"[^\n]*14px from the top edge, under the status bar and Dynamic Island \(59px\) on a 390x844 phone/);
    expect(l).toMatch(/a \\?"Trang chủ\\?"[^\n]*from the bottom edge, under the home indicator \(34px\)/);
    expect(l).toMatch(/h1 \\?"Thiết bị\\?"[^\n]*16px from the left edge, under the notch \(59px\) on a 844x390 phone held sideways/);
    // Đo được thì phép đoán theo CSS nhường chỗ.
    expect(rows(out, "css").join("\n")).not.toMatch(/safe-area:/);
  });

  it("passes env(safe-area-inset-*) padding and data-safe-ok; without a phone width the CSS guess stays", async () => {
    expect(rows(await check("tai-tho-dung", "--viewports", "390,1280x720"), "safe-inset")).toEqual([]);
    // env(safe-area-max-inset-*): CDP để 0 khi chỉ giả lập phần chừa hiện tại, nên trang viết đúng từng bị báo (26/12/2026).
    expect(rows(await check("tai-tho-toi-da-dung", "--viewports", "390"), "safe-inset")).toEqual([]);
    const wide = await check("tai-tho-sai", "--viewports", "1280x720");
    expect(wide).toMatch(/safe-inset,soft,skipped/);
    expect(rows(wide, "css").join("\n")).toMatch(/safe-area: viewport-fit=cover lets this top bar slide under/);
  });
});

describe("hover-only", () => {
  it("reports controls shown only on hover, in a browser that has no hover", async () => {
    const l = rows(await check("hover-sai", "--viewports", "1280x720"), "hover-only").join("\n");
    expect(l).toMatch(/hover-only,"?button \\?"Sửa\\?"[^\n]*appears only while the pointer is over div\.card/);
    expect(l).toMatch(/hover-only,"?a \\?"Camera\\?"[^\n]*appears only while the pointer is over li/);
    // Sửa và Xoá cùng một thẻ: một dòng.
    expect(l).not.toMatch(/Xoá/);
  });

  it("passes hover kept inside @media (hover: hover), a toggle button and data-hover-ok; --no-hover skips it", async () => {
    expect(rows(await check("hover-dung", "--viewports", "1280x720"), "hover-only")).toEqual([]);
    expect(await check("hover-sai", "--viewports", "1280x720", "--no-hover")).toMatch(/hover-only,soft,skipped|hover-only,skipped/);
  });
});

describe("tv profile", () => {
  it("lists TV sizes and stays out of the default run", async () => {
    expect(PROFILES.tv!.sizes.map((x) => `${x.w}x${x.h}`)).toEqual(["960x540", "1280x720", "1920x1080"]);
    expect(rows(await check("tv-sai", "--viewports", "1280x720"), "tv-(text|safe|nav)")).toEqual([]);
  });

  it("reports small text, the 5% edges and controls the arrow keys cannot reach", async () => {
    const l = rows(await check("tv-sai", "--profile", "tv"), "tv-(text|safe|nav)").join("\n");
    expect(l).toMatch(/tv-text,page,"?\d+% of the text is under 20px at 1920x1080/);
    expect(l).not.toMatch(/tv-text.*(960x540|1280x720)/);
    expect(l).toMatch(/tv-safe,"?a \\?"Trang chủ\\?"[^\n]*left 5% of the screen \(8px from the edge at 960x540\)/);
    expect(l).toMatch(/tv-nav,"?a \\?"Phim thứ tư\\?"[^\n]*cannot be reached with the arrow keys/);
  });

  it("passes a page on data-dk-xa with a scrolling rail and a marked footnote", async () => {
    expect(rows(await check("tv-dung", "--profile", "tv"), "tv-(text|safe|nav)")).toEqual([]);
  });
});

describe("image-density", () => {
  it("reports images whose file is smaller than they are drawn at 2x and 1.25x; leaves srcset, big enough files, pixel art, SVG and marked ones", async () => {
    const bad = await check("mat-do-sai", "--viewports", "390");
    const list = rows(bad, "image-density").join("\n");
    expect(list).toMatch(/img#anh,"blurry at 2x: the 390×220 file is drawn at 358×202 CSS px and needs 537×303 .*light\/390x844@2x/);
    expect(list).toMatch(/img#anh,"blurry at 1.25x: .*light\/1536x864@1.25x/);
    // Ảnh không quá 64×64 cần đủ mật độ (hệ số 1): 32 px vẽ 48 px mờ cả ở 1,25.
    expect(list).toMatch(/img#bieu-tuong,"blurry at 1.25x: the 32×32 file is drawn at 48×48 CSS px and needs 48×48/);
    expect(list).toMatch(/div#bia \(background\),"blurry at 2x: the 200×120 file/);
    const good = await check("mat-do-dung", "--viewports", "390");
    expect(rows(good, "image-density")).toEqual([]);
    expect(good).toContain("image-density,soft,ok");
    expect(await check("mat-do-sai", "--viewports", "390", "--no-density")).toContain("image-density,soft,skipped");
  }, 240_000);

  it("works out blurry images in a state after steps from srcset, and names a sizes that is too small", async () => {
    const out = await check("mat-do-buoc", "--viewports", "390,1280");
    // Hai trang (lần nạp đầu và trạng thái): mỗi dòng có thêm cột trang.
    const list = out.split("\n").filter((l) => l.includes(" #xem,image-density,")).join("\n");
    expect(out.split("\n").filter((l) => /mat-do-buoc\.html,image-density,/.test(l))).toEqual([]);
    expect(list).toMatch(/img#nho,"blurry at 2x: the 390×220 file is drawn at 358×202 CSS px and needs 537×303 \(srcset\/sizes with a larger file.*light\/390/);
    expect(list).toMatch(/img#sai-sizes,"blurry at 2x: .*sizes says 96px but it is drawn at 358px.*light\/390/);
    expect(list).toMatch(/img#nho,"blurry at 1.25x: .*light\/1280/);
    // srcset có tệp 1200 và sizes đúng: trình duyệt chọn tệp lớn ở mật độ 2.
    expect(list).not.toMatch(/img#dung/);
    expect(await check("mat-do-buoc", "--viewports", "390", "--no-density")).not.toMatch(/image-density,img/);
  }, 240_000);
});
