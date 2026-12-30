import type { Browser } from "playwright-core";
import type { Box, Look } from "./ink.js";
import type { Place } from "./places.js";

/** Tờ soát của một bức: ảnh có thước và số thứ tự từng dòng chữ, cỡ thật trên điện thoại, thang xám, bản nheo mắt, bản đồ khác màu, bảng số đo. */
export interface ArtMark {
  id: string;
  box: Box;
  state: "bad" | "ok" | "unknown" | "item";
}
export interface ArtRow {
  id: string;
  text: string;
  fg?: string;
  bg?: string;
  contrast: string;
  size: string;
  state: ArtMark["state"];
}
export interface ArtSheet {
  title: string;
  sub: string;
  /** data: URL của bức hình và khổ của nó. */
  picture: string;
  w: number;
  h: number;
  /** Số trên thước ứng với một điểm của bức hình, và đơn vị của thước. */
  unit: number;
  unitName: string;
  marks: ArtMark[];
  rows: ArtRow[];
  covered?: Place["covered"];
  display: number;
  map: Look["map"];
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const INKS = { bad: "#d4006a", ok: "#0b7a4b", unknown: "#a35400", item: "#1f5fa8" };
const CSS = `*{box-sizing:border-box}body{margin:0;background:#e4e7eb;color:#1c2126;font:14px/1.45 "Segoe UI",system-ui,sans-serif}#sheet{width:1480px;padding:28px}h1{font-size:20px;margin:0}p{margin:4px 0 20px;color:#46505a}
main{display:flex;gap:36px;align-items:flex-start}figure{margin:0}figcaption{margin-top:6px;font-size:13px;color:#46505a}main>svg{flex:none}.side{display:flex;flex-wrap:wrap;gap:24px 20px;width:460px}.side img,.side canvas{display:block}
table{border-collapse:collapse;margin-top:26px;width:100%;background:#fff}th,td{padding:7px 12px;text-align:left;border-bottom:1px solid #d5dae0}th{font-size:13px;color:#46505a;font-weight:600}td.n{font-weight:700}i.sw{display:inline-block;width:15px;height:15px;border:1px solid #8a939c;vertical-align:-2px;margin-right:5px}td b{font-weight:600}svg text{font-family:"Segoe UI",system-ui,sans-serif}`;

/** Bước chia thước tròn số, để chừng mười vạch trên cạnh dài. */
function step(long: number): number {
  const raw = long / 10;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((k) => k * p).find((v) => v >= raw)!;
}

function html(x: ArtSheet): string {
  const scale = Math.min(860 / x.w, 1080 / x.h);
  const [w, h] = [Math.round(x.w * scale), Math.round(x.h * scale)];
  const every = step(Math.max(x.w, x.h) * x.unit);
  const ticks: string[] = [];
  for (let v = 0; v <= x.w * x.unit; v += every) ticks.push(`<path d="M${(v / x.unit) * scale} 0v${h}" stroke="#000" stroke-opacity=".18"/><path d="M${(v / x.unit) * scale} -7v7" stroke="#46505a"/><text x="${(v / x.unit) * scale}" y="-11" font-size="12" text-anchor="middle" fill="#46505a">${+v.toPrecision(4)}</text>`);
  for (let v = every; v <= x.h * x.unit; v += every) ticks.push(`<path d="M0 ${(v / x.unit) * scale}h${w}" stroke="#000" stroke-opacity=".18"/><path d="M-7 ${(v / x.unit) * scale}h7" stroke="#46505a"/><text x="-10" y="${(v / x.unit) * scale + 4}" font-size="12" text-anchor="end" fill="#46505a">${+v.toPrecision(4)}</text>`);
  const c = x.covered;
  const cover = c ? [[0, 0, 1, c.top ?? 0], [0, 1 - (c.bottom ?? 0), 1, c.bottom ?? 0], [0, 0, c.left ?? 0, 1], [1 - (c.right ?? 0), 0, c.right ?? 0, 1]].filter((r) => r[2]! > 0 && r[3]! > 0).map((r) => `<rect x="${r[0]! * w}" y="${r[1]! * h}" width="${r[2]! * w}" height="${r[3]! * h}" fill="url(#cover)"/>`) : [];
  const marks = x.marks.map((m) => {
    const [bx, by, bw, bh] = [m.box.x * scale - 3, m.box.y * scale - 3, m.box.w * scale + 6, m.box.h * scale + 6];
    const ink = INKS[m.state];
    const tag = 12 + m.id.length * 8;
    // Số nằm ngoài khung khi còn chỗ, để không che chữ đang đo.
    const [tx, ty] = [Math.max(0, Math.min(w - tag, bx)), by >= 20 ? by - 20 : Math.min(h - 20, by + bh)];
    return `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="none" stroke="#fff" stroke-width="4"/><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="none" stroke="${ink}" stroke-width="2"${m.state === "item" ? ' stroke-dasharray="7 4"' : ""}/><rect x="${tx}" y="${ty}" width="${tag}" height="20" fill="${ink}"/><text x="${tx + tag / 2}" y="${ty + 15}" font-size="13" font-weight="700" text-anchor="middle" fill="#fff">${esc(m.id)}</text>`;
  });
  const side = Math.min(220, Math.round((300 * x.w) / x.h));
  const view = (label: string, style: string): string => `<figure><img data-pic width="${side}" height="${Math.round((side * x.h) / x.w)}" style="${style}" alt=""><figcaption>${label}</figcaption></figure>`;
  const phone = Math.min(460, x.display);
  const said = { bad: "fails", ok: "passes", unknown: "not measured", item: "" };
  const rows = x.rows.map((r) => `<tr><td class="n" style="color:${INKS[r.state]}">${esc(r.id)}</td><td>${esc(r.text)}</td><td>${r.fg ? `<i class="sw" style="background:${r.fg}"></i>${r.fg}` : ""}</td><td>${r.bg ? `<i class="sw" style="background:${r.bg}"></i>${r.bg}` : ""}</td><td>${esc(r.contrast)}</td><td>${esc(r.size)}</td><td style="color:${INKS[r.state]}"><b>${said[r.state]}</b></td></tr>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${CSS}</style></head><body><div id="sheet"><h1>${esc(x.title)}</h1><p>${esc(x.sub)}</p><main>
<svg width="${w + 60}" height="${h + 34}" viewBox="-46 -26 ${w + 60} ${h + 34}"><defs><pattern id="cover" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#1c2126" fill-opacity=".38"/><path d="M0 0v10" stroke="#fff" stroke-opacity=".5" stroke-width="3"/></pattern></defs><image data-pic width="${w}" height="${h}"/>${ticks.join("")}${cover.join("")}${marks.join("")}</svg>
<div class="side"><figure><img data-pic width="${phone}" height="${Math.round((phone * x.h) / x.w)}" alt=""><figcaption>${x.display > 460 ? `${phone} px wide (shown at ${x.display})` : `Real size, ${phone} px wide`}: can you read every word?</figcaption></figure>
${view("Grayscale: does the order still show?", "filter:grayscale(1)")}${view("Squint: what stands out first?", "filter:blur(5px)")}
<figure><canvas data-map width="${x.map.w}" height="${x.map.h}" style="width:${side}px;height:${Math.round((side * x.h) / x.w)}px"></canvas><figcaption>Where colour differs most.<br>A hint, not eye tracking.</figcaption></figure></div></main>
${rows ? `<table><tr><th>No.</th><th>Text</th><th>Letters</th><th>Behind them</th><th>Contrast</th><th>Shown size</th><th></th></tr>${rows}</table>` : ""}
<p style="margin:14px 0 0">Ruler in ${esc(x.unitName)} of the file.</p></div></body></html>`;
}

export async function shootArt(browser: Browser, x: ArtSheet, path: string): Promise<void> {
  const ctx = await browser.newContext({ viewport: { width: 1480, height: 900 }, deviceScaleFactor: 1 });
  try {
    const page = await ctx.newPage();
    await page.setContent(html(x), { waitUntil: "load" });
    await page.evaluate(async (a: { src: string; map: string }) => {
      await Promise.all([...document.querySelectorAll("[data-pic]")].map(async (el) => {
        if (el instanceof HTMLImageElement) {
          el.src = a.src;
          await el.decode();
        } else await new Promise((done) => {
          el.addEventListener("load", done, { once: true });
          el.addEventListener("error", done, { once: true });
          el.setAttribute("href", a.src);
        });
      }));
      const cv = document.querySelector<HTMLCanvasElement>("[data-map]")!;
      const g = cv.getContext("2d")!;
      const d = g.createImageData(cv.width, cv.height);
      const v = atob(a.map);
      for (let i = 0; i < v.length; i++) {
        const t = Math.min(1, v.charCodeAt(i) / 190);
        d.data.set([28 + 227 * t, 33 + 190 * t, 38 + 30 * t, 255], i * 4);
      }
      g.putImageData(d, 0, 0);
    }, { src: x.picture, map: Buffer.from(Uint8Array.from(x.map.v, (v) => Math.round(v * 255))).toString("base64") });
    await page.locator("#sheet").screenshot({ path });
  } finally {
    await ctx.close();
  }
}
