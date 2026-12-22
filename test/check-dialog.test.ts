// dialog-fit: hộp thoại đang mở có nút, ô nằm ngoài tầm với. Các hình dạng hộp thật (shadcn, lớp phủ tự viết, Headless UI, shadow root), và những
// chỗ giấu có chủ ý (ngăn kéo đóng, hàng vuốt ngang, bước kế, mục gập) mà cổng từng báo oan.
import { expect, it } from "vitest";
import { checkMany } from "./gate.js";

const BAD = ["hop-thoai-shadcn-sai", "hop-thoai-lop-phu-sai", "hop-thoai-headless-sai", "hop-thoai-bong-sai", "hop-thoai-tu-cat-sai", "ngan-keo-mo-sai"];
const GOOD = ["hop-thoai-lop-phu-dung", "hop-thoai-headless-dung", "hop-thoai-popover-dung", "ngan-keo-dong-dung", "hop-thoai-hang-ngang-dung", "hop-thoai-nhieu-buoc-dung", "hop-thoai-muc-gap-dung"];

it("finds the button cut off below the screen whichever element is fixed: the dialog, the overlay around it or a layer inside it", async () => {
  const { of } = await checkMany([...BAD, ...GOOD], "--viewports", "320,1280", "--no-density", "--no-hover");
  for (const p of BAD) expect(of(p, "dialog-fit").join("\n"), p).toMatch(/is off screen in the open dialog and nothing scrolls to it/);
  expect(of("hop-thoai-lop-phu-sai", "dialog-fit").join("\n")).toContain('button "Lưu thiết bị"');
  // Ô nhập không có chữ bên trong: gọi bằng nhãn của nó.
  expect(of("hop-thoai-lop-phu-sai", "dialog-fit").join("\n")).toContain('input "Hạn bảo hành"');
  for (const p of GOOD) expect(of(p, "dialog-fit"), p).toEqual([]);
}, 240_000);
