import type { BrowserContext, Page } from "playwright-core";
import { instantScroll, scrollScreens } from "./scroll.js";
import { twoFrames } from "./settle.js";
import { type Edges, probeEdges } from "./tv.js";

/**
 * `safe-inset` (13/12/2026): trang có `viewport-fit=cover` trải tới mép kính, dưới tai thỏ, Dynamic Island và thanh home.
 * Đo thật bằng CDP `Emulation.setSafeAreaInsetsOverride` (env(safe-area-inset-*) đổi theo): iPhone 15 cầm dọc chừa 59 px
 * trên, 34 px dưới; cầm ngang 59 px hai bên, 21 px dưới. Chữ hay điều khiển nằm trong phần chừa thì báo. Đây là phép đo
 * thay cho phép đoán theo CSS của `css` (safe-area), chỉ chạy trên Chromium; WebKit vẫn dùng phép đoán.
 * `data-safe-ok="<lý do>"`: cố ý.
 */
export interface SafeFinding {
  where: string;
  detail: string;
  at: string;
}

const PORTRAIT = { top: 59, right: 0, bottom: 34, left: 0 };
const SIDEWAYS = { top: 0, right: 59, bottom: 21, left: 59 };

const UNDER: Record<string, string> = {
  top: "status bar and Dynamic Island",
  bottom: "home indicator",
  left: "notch",
  right: "notch",
};

export const coversNotch = (meta: string | null): boolean => /viewport-fit\s*=\s*cover/i.test(meta ?? "");

export async function safeInsetPass(ctx: BrowserContext, page: Page, width: number, height: number): Promise<SafeFinding[]> {
  const cdp = await ctx.newCDPSession(page);
  const out: SafeFinding[] = [];
  const seen = new Set<string>();
  try {
    await instantScroll(page);
    for (const [ins, w, h, how] of [
      [PORTRAIT, width, height, ""],
      [SIDEWAYS, height, width, " held sideways"],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      // Kèm mức lớn nhất: bỏ trống thì env(safe-area-max-inset-*) (Chrome 135) về 0 và trang chừa đúng theo nó bị báo.
      const max = { topMax: ins.top, rightMax: ins.right, bottomMax: ins.bottom, leftMax: ins.left };
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: ins.top, right: ins.right, bottom: ins.bottom, left: ins.left, ...max } });
      const edges: Edges = { ...ins, frac: false, ok: "data-safe-ok" };
      // Đầu trang, rồi cuộn một màn: thanh dính chỉ dính sau khi cuộn.
      for (const y of [0, h]) {
        await page.evaluate(scrollScreens, y);
        await twoFrames(page);
        for (const s of await page.evaluate(probeEdges, edges)) {
          const inset = ins[s.side as keyof typeof ins];
          const key = `${s.where}|${s.side}`;
          if (seen.has(key) || out.length >= 6) continue;
          seen.add(key);
          out.push({
            where: s.where,
            detail: `with viewport-fit=cover it sits ${s.px}px from the ${s.side} edge, under the ${UNDER[s.side]} (${inset}px) on a ${w}x${h} phone${how}: pad its container with env(safe-area-inset-${s.side})`,
            at: `mobile/${w}x${h}`,
          });
        }
      }
    }
  } finally {
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: {} }).catch(() => undefined);
    await cdp.detach().catch(() => undefined);
  }
  return out;
}
