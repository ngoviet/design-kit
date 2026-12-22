// hover-only: điều khiển chỉ hiện khi rê chuột. Các ca trong check-devices.test.ts giữ hành vi gốc; ở đây là web component, Tailwind v4, trang tự lo cho
// máy chạm, và danh sách dài.
import { expect, it } from "vitest";
import { checkMany } from "./gate.js";

const BAD = ["hover-bong-sai", "hover-bong-host-sai", "hover-bong-long-sai", "hover-bong-thang-sai", "hover-tailwind-sai-gon", "hover-sau-bo-loc-sai", "hover-co-nut-mo-sai", "hover-nhan-trung-dung"];
const GOOD = ["hover-bong-dung", "hover-tailwind-dung-gon", "hover-may-cham-dung", "hover-mui-ten-dung", "hover-sau-bo-loc-dung"];

it("tries controls as a touch device and hovers as a mouse: shadow roots, Tailwind v4 group-hover, long filters; one line per region", async () => {
  const { of } = await checkMany([...BAD, ...GOOD, "hover-nhan-trung-sai", "hover-bam-cung-mo-dung"], "--viewports", "1280", "--no-density");
  for (const p of BAD) expect(of(p, "hover-only"), p).toHaveLength(1);
  for (const p of GOOD) expect(of(p, "hover-only"), p).toEqual([]);
  // Hai vùng khác nhau cùng lớp "group", nút chỉ có biểu tượng: hai dòng, gọi bằng aria-label.
  const two = of("hover-nhan-trung-sai", "hover-only").join("\n");
  expect(two).toContain('button.p-2 "Đổi ảnh bìa"');
  expect(two).toContain('button.p-2 "Trả lời Bà ngoại"');
  // Menu bấm cũng mở mà không khai aria-expanded: cổng không bấm thử (trang có thể là app thật), nên báo kèm cách khai.
  expect(of("hover-bam-cung-mo-dung", "hover-only").join("\n")).toMatch(/if a tap opens it too, put aria-expanded on the button/);
}, 240_000);
