import type { Page } from "playwright-core";
import { probeCovered, probePage, type ProbeHit } from "./probe.js";

/** Chữ bị cắt và bị che ở bố cục hiện tại. Các phép đo đổi chữ (phóng, giãn, kéo dài) so trước với sau. */
export interface TextLost {
  clip: ProbeHit[];
  covered: ProbeHit[];
}

/** Chữ bị phần tử khác vẽ đè. Mỗi lệnh tới trang làm nhiều nhất chừng `ms`: trang rất lớn thì cần nhiều lệnh. */
export async function coveredHits(page: Page, ms = 10_000): Promise<ProbeHit[]> {
  for (let more = false; ; more = true) {
    const found = await page.evaluate(probeCovered, { more, ms });
    if (found) return found;
  }
}

export const textLost = async (page: Page): Promise<TextLost> => ({
  clip: (await page.evaluate(probePage)).textClip,
  covered: await coveredHits(page),
});

/**
 * Phát hiện mới so với trước khi đổi chữ. Mỗi nhãn chỉ được trừ đúng số lần nó đã có: hai ô cùng nhãn mà một ô vốn đã bị cắt thì ô kia
 * hỏng thêm vẫn phải báo. `was`: nhãn của phát hiện khi chữ còn như cũ.
 */
export function newHits<T>(after: readonly T[], before: readonly ProbeHit[], was: (hit: T) => string): T[] {
  const left = new Map<string, number>();
  for (const h of before) left.set(h.where, (left.get(h.where) ?? 0) + 1);
  return after.filter((h) => {
    const n = left.get(was(h)) ?? 0;
    if (n > 0) left.set(was(h), n - 1);
    return n <= 0;
  });
}
