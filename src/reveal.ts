import type { Page } from "playwright-core";
import { fadedState, probeReveal, type ProbeHit, revealByScroll, settleAnimations } from "./probe.js";
import { type NetWatch, settleAfterChange } from "./settle.js";

/** Hiệu ứng vào trang chạy xong mới biết chữ nào còn chờ cuộn. */
const ENTRANCE_MS = 1_500;

/**
 * Chữ hiện dần khi cuộn: đưa trang về trạng thái người đọc thấy sau khi cuộn, trước mọi phép đo. Gọi sau MỌI lần nạp và mỗi lần đổi khổ, để
 * trang đổi khổ tại chỗ và trang nạp mới vẫn trùng dấu vân. Trang không có chữ như vậy chỉ mất một lần hỏi.
 */
export async function showScrolled(page: Page, net: NetWatch): Promise<void> {
  if (!(await page.evaluate(revealByScroll, false))) return;
  await page.evaluate(settleAnimations, ENTRANCE_MS);
  // Cuộn qua làm ảnh lười tải chạy: đợi mạng im lại.
  if (await page.evaluate(revealByScroll, true)) await settleAfterChange(page, net);
}

/**
 * Phép đo `reveal`. Chữ mờ hẳn mà hiện ra khi rê chuột tới hay khi focus vào bên trong thì chờ người dùng chứ không phải hiện dần hỏng: đó là
 * cách `hover-only` khuyên làm (`hover-dung.html` từng bị báo, 22/12/2026).
 */
export async function revealPass(page: Page): Promise<ProbeHit[]> {
  const out: ProbeHit[] = [];
  for (const [i, h] of (await page.evaluate(probeReveal)).entries()) {
    const at = await page.evaluate(fadedState, { i, do: "aim" as const });
    await page.mouse.move(at.x, at.y);
    let faded = (await page.evaluate(fadedState, { i, do: "look" as const })).faded;
    await page.mouse.move(0, 0);
    if (faded) faded = (await page.evaluate(fadedState, { i, do: "focus" as const })).faded;
    if (faded) out.push(h);
  }
  return out;
}
