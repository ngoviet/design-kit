import type { Page } from "playwright-core";

/** Luật axe thuộc WCAG 2.2 mức A và AA. */
export const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * Nạp axe vào trang đang mở, một lần. Qua evaluate (CDP), không qua thẻ <script>: trang có CSP `script-src 'self'` chặn thẻ chèn vào và trước kia
 * làm hỏng cả lượt kiểm. Hỏi `axe.run` chứ không hỏi `"axe" in window`: phần tử có id="axe" cũng là một thuộc tính của window.
 */
export async function loadAxe(page: Page, axeSource: string): Promise<void> {
  if (!(await page.evaluate(() => typeof (window as unknown as { axe?: { run?: unknown } }).axe?.run === "function"))) await page.evaluate(axeSource);
}
