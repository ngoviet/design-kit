import type { Page } from "playwright-core";
import { stopVitals } from "./probe.js";

/** Chromium vẽ tối đa ngần này điểm ảnh mỗi chiều; quá thì phần thừa lặp lại đầu trang (đo 25/12/2026: cả chiều ngang lẫn chiều dọc). */
export const SHOT_SIDE = 16_384;
/**
 * Trần diện tích cho phần tràn ngang. Ảnh trên 2 GiB (rộng × cao × 4 byte) làm Skia dừng cả trình duyệt, mất mọi phép đo của lượt: Edge 159 chụp được
 * 23000×23000, sập ở 23200×23200 (25/12/2026). Trần này là 256 MiB, đủ xa ngưỡng cả khi `--jobs 8` chụp cùng lúc.
 */
export const SHOT_AREA = 4_096 * SHOT_SIDE;

export interface Extent {
  w: number;
  h: number;
}

/** Phần trên trái của trang sẽ chụp, hay undefined khi chụp trọn được. Diện tích chỉ cắt phần tràn: không bao giờ hẹp hơn khung nhìn `vw`. */
export function shotCut(page: Extent, vw: number): Extent | undefined {
  const h = Math.min(page.h, SHOT_SIDE);
  const w = Math.min(page.w, SHOT_SIDE, Math.max(vw, Math.floor(SHOT_AREA / h)));
  return w < page.w || h < page.h ? { w, h } : undefined;
}

/** Chụp cả trang vào `path`, cắt ở giới hạn của Chromium. Trả lời ghi chú khi ảnh bị cắt; `name` là tên ảnh trong lời đó. */
export async function shootPage(page: Page, path: string, name: string): Promise<string | undefined> {
  // Cùng cách Playwright tính ảnh `fullPage`: body có thể rộng hơn html.
  const full = await page.evaluate(() => {
    const all = [document.documentElement, document.body].filter((e) => !!e);
    return {
      w: Math.max(...all.flatMap((e) => [e.scrollWidth, e.offsetWidth, e.clientWidth])),
      h: Math.max(...all.flatMap((e) => [e.scrollHeight, e.offsetHeight, e.clientHeight])),
    };
  });
  const cut = shotCut(full, page.viewportSize()?.width ?? full.w);
  await page.evaluate(stopVitals);
  await page.screenshot({ path, fullPage: true, ...(cut ? { clip: { x: 0, y: 0, width: cut.w, height: cut.h } } : {}) });
  return cut && `${name} shows only the top left ${cut.w}x${cut.h} px of a ${full.w}x${full.h} px page (Chromium repeats a picture past ${SHOT_SIDE} px a side and crashes on a very large one): look at the rest in a browser`;
}
