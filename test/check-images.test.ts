// image-density ngoài thẻ <img> đang nằm trong màn: ảnh nền dưới lớp phủ gradient, ảnh nền của ::before, ảnh lười tải trong vỏ ứng dụng.
import { expect, it } from "vitest";
import { checkMany } from "./gate.js";

it("measures background photos under a gradient and on ::before, and lazy images of a shell that scrolls inside main", async () => {
  const { of } = await checkMany(["anh-nen-lop-phu-sai", "anh-nen-truoc-sai", "anh-nen-lop-phu-dung", "anh-nen-van-dung", "anh-luoi-khung-sai", "anh-qua-80-sai"], "--viewports", "390", "--no-hover");
  for (const p of ["anh-nen-lop-phu-sai", "anh-nen-truoc-sai"]) {
    const l = of(p, "image-density").join("\n");
    expect(l, p).toMatch(/\(background\)[^\n]*blurry at 2x: the 800×450 file/);
    expect(l, p).toMatch(/blurry at 1\.25x/);
  }
  expect(of("anh-nen-truoc-sai", "image-density").join("\n")).toContain("::before");
  expect(of("anh-nen-lop-phu-dung", "image-density")).toEqual([]);
  expect(of("anh-nen-van-dung", "image-density")).toEqual([]);
  // Trần 80 ảnh mỗi trang tính theo chỗ vẽ lớn trước, không theo thứ tự trong trang.
  expect(of("anh-qua-80-sai", "image-density").join("\n")).toMatch(/img#ban-do/);
  expect(of("anh-luoi-khung-sai", "image-density").length).toBeGreaterThanOrEqual(4);
}, 240_000);
