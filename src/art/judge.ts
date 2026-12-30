import { count, type DocFinding, FontCount, isLegacyFont, placeholderIn, places, quote } from "../doc/text.js";
import { luminance, toHex } from "../image/pixels.js";
import { type Box, passing, type RGB } from "./ink.js";
import type { Place } from "./places.js";
import type { ArtMark, ArtRow } from "./sheet.js";

/** Từ số đo của một bức tới phát hiện, dòng trong bảng, khung trên tờ soát. Không mở trình duyệt, không đọc tệp. */
export interface Words {
  text: string;
  /** Khung nét chữ, tính bằng điểm ảnh của bức hình đang đo. */
  box: Box;
  /** Cỡ chữ, cùng đơn vị với khung; thiếu là không ước được. */
  px?: number;
  /** Không ước được cỡ thì vẫn biết cỡ lớn nhất có thể, từ chiều cao của nét. */
  most?: number;
  /** Những chữ đã khai không vừa với khung: thiếu chỗ xuống hàng, hay thiếu chữ. */
  unsized?: true;
  /** Cỡ chữ đọc từ tệp, hay ước từ nét (sai tới 15%, đo 30/12/2026 trên 16 phông). */
  sure: boolean;
  bold: boolean;
  font?: string;
  ink?: { fg: RGB; bg: RGB; ratio: number; dark?: number; light?: number; rim?: { c: RGB; ratio: number } };
  /** Chữ có mặt trong tệp mà không thấy nét nào trên hình. */
  unseen?: true;
  /** Vì sao không đo được tương phản. */
  why?: string;
  /** Đo được một con số, nhưng nó có thể không nói về mọi chữ đã khai: trượt thì vẫn là trượt, còn đạt thì chưa phải là đạt. */
  doubt?: string;
  /** Số chữ cái không thấy được, trên số chữ cái của dòng. */
  lost?: { n: number; of: number; gone?: true };
  /** Khung ôm đúng thân chữ của một dòng nằm ngang (chữ sống trong PDF), không phải khung của cả khối hay hộp bao của dòng nghiêng. */
  line?: true;
}
export interface ArtPage {
  n: number;
  w: number;
  h: number;
  words: Words[];
  items: Array<{ name: string; box: Box }>;
  /** Vì sao chưa biết chữ nằm ở đâu. */
  blind?: string;
  /** Một điểm của bức hình đang đo là mấy đơn vị của tệp (ảnh lớn được thu nhỏ, trang PDF được phóng to): mọi con số khuyên người sửa phải theo tệp. */
  unit?: number;
  unitName?: string;
}
export interface Show {
  /** Bề rộng lúc hiện trên màn hình (px). */
  display: number;
  /** Khổ in (mm); có thì mọi cỡ tính bằng pt trên giấy. */
  print?: { w: number; h: number };
  place?: Place;
}
export interface Judged {
  findings: DocFinding[];
  gaps: Map<string, string>;
  marks: ArtMark[];
  rows: ArtRow[];
}

/** Sai số của cỡ chữ ước từ nét. */
export const SLACK = 0.15;
const EDGE = 0.03;

const two = (r: number): string => (Math.floor(r * 100) / 100).toFixed(2);
const hex = (c: RGB): string => toHex(...c);
/** Tên phông trong PDF và Photoshop viết liền kiểu: "Arial-BoldMT", "TimesNewRomanPS-ItalicMT". */
export const plainFont = (f: string): string => (isLegacyFont(f) ? f : f.replace(/[-,].*$/, "").replace(/(PS)?(MT)?$/, "") || f);

/** Khung hai dòng chữ khác nhau đè lên nhau quá phần này của khung nhỏ hơn. */
const PILED = 0.35;
const letters = (s: string): string => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** Những cặp dòng nằm chồng lên nhau. Cùng một câu vẽ hai lần là chữ có bóng, không phải chồng nhau. */
export function piled(words: Array<{ text: string; box: Box }>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const said = words.map((t) => letters(t.text));
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const [a, b] = [words[i]!.box, words[j]!.box];
      const [w, h] = [Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)];
      // Phông thiếu một chữ thì PDF cắt từ thành mấy mẩu, mẩu một chữ cái lấn sang mẩu bên cạnh: phải đè lên nhau hơn một cỡ chữ mới tính.
      if (w <= 0 || h <= 0 || w < 1.6 * Math.min(a.h, b.h) || w * h < PILED * Math.min(a.w * a.h, b.w * b.h)) continue;
      if (said[i]!.includes(said[j]!) || said[j]!.includes(said[i]!)) continue;
      out.push([i, j]);
    }
  }
  return out;
}

export function judge(p: ArtPage, show: Show, where: (id?: string) => string): Judged {
  const out: Judged = { findings: [], gaps: new Map(), marks: [], rows: [] };
  const add = (gate: DocFinding["gate"], check: string, at: string, detail: string): void => void out.findings.push({ gate, check, where: at, detail, fix: "source" });
  const unit = show.print ? "pt" : "px";
  const scale = show.print ? ((show.print.w / 25.4) * 72) / p.w : show.display / p.w;
  const [big, bold, small] = show.print ? [18, 14, 8] : [24, 24 * (7 / 9), 12];
  const [unitOf, unitName] = [p.unit ?? 1, p.unitName ?? "px"];
  const at = show.print ? `printed ${show.print.w} mm wide` : `the picture is shown ${show.display} px wide`;
  if (p.blind) for (const id of ["contrast", "placeholder", "text-size", "edge", ...(show.place?.covered ? ["safe-zone"] : [])]) out.gaps.set(id, p.blind);

  const tiny: Array<{ id: string; text: string; shown: number; sure: boolean }> = [];
  const nosize: string[] = [];
  /** Chữ chưa đo được, gom theo lý do: kể hết một lần để sửa tệp khoanh vùng một lần. */
  const open = { contrast: new Map<string, string[]>(), "text-size": new Map<string, string[]>() };
  const leaveOpen = (id: keyof typeof open, why: string, text: string): void => void open[id].set(why, [...(open[id].get(why) ?? []), text]);
  const unseen: Array<{ id: string; text: string }> = [];
  const torn: Array<{ id: string; text: string; n: number; of: number }> = [];
  const close: Array<{ id: string; text: string; far: number }> = [];
  const poor = new Map<string, { id: string; n: number; gate: "hard" | "soft"; detail: string; text: string }>();
  p.words.forEach((t, i) => {
    const id = String(i + 1);
    // Máy đếm cụm nét, không đếm chữ cái ("%" là ba cụm): nói lại bằng số chữ cái của chính câu đó.
    const signs = t.text.normalize("NFC").replace(/\s/g, "").length;
    const lost = t.lost && { n: Math.min(signs, Math.max(1, Math.round((t.lost.n * signs) / t.lost.of))), of: signs };
    const shown = t.px === undefined ? undefined : t.px * scale;
    const slack = t.sure ? 0 : SLACK;
    const large = (v: number | undefined): boolean => v !== undefined && v >= (t.bold ? bold : big) - 0.05;
    // Cỡ chỉ ước được thì có một khoảng: chắc chắn trượt là cứng, còn tuỳ cỡ thật mới biết thì là mềm.
    const most = shown === undefined ? (t.most === undefined ? undefined : t.most * scale) : shown * (1 + slack);
    const least = shown === undefined ? undefined : shown * (1 - slack);
    const kind = most === undefined || large(most) ? 3 : 4.5;
    const strict = large(least) ? 3 : 4.5;
    let state: ArtMark["state"] = "ok";
    let contrast = "";
    if (t.unseen) {
      state = "bad";
      contrast = "not visible";
      unseen.push({ id, text: t.text });
    } else if (!t.ink) {
      state = "unknown";
      leaveOpen("contrast", t.why ?? "not read", t.text);
    } else {
      const { fg, bg, ratio, rim } = t.ink;
      const need = ratio < kind - 0.05 ? kind : strict;
      // Sai số khử răng cưa 0,05 được bỏ qua, nên số in ra ở dòng đạt làm tròn tới một chữ số: "4,45, cần 4,5, đạt" đọc như lỗi.
      contrast = `${ratio < need - 0.05 ? two(ratio) : Math.round(ratio * 10) / 10}:1, needs ${need}:1`;
      if (ratio < need - 0.05) {
        // Viền hay quầng bóng ôm kín nét mà đủ tương phản thì mắt vẫn đọc được: không phải lỗi cứng, nhưng cũng không im lặng cho qua, vì thu nhỏ ảnh thì viền mảnh mất trước.
        const held = rim && rim.ratio >= strict - 0.05 ? rim : undefined;
        const gate = ratio < kind - 0.05 && !held ? "hard" : "soft";
        state = "bad";
        const dark = t.ink.dark ?? luminance(...bg);
        const light = t.ink.light ?? dark;
        const better = passing(fg, dark, light, need);
        const cure = better ? `the nearest colour that passes here is ${hex(better)}` : "no single text colour passes on this background: put a plain panel behind the text, or move it to a calmer part";
        const key = `${hex(fg)} ${hex(bg)} ${need} ${gate}`;
        const seen = poor.get(key);
        if (seen) seen.n++;
        else poor.set(key, { id, n: 1, gate, text: t.text, detail: `${contrast}: ${hex(fg)} on ${hex(bg)}${held ? `; only the outline or shadow around the letters (${hex(held.c)}, ${two(held.ratio)}:1) keeps them readable: check that it still shows when ${at}` : gate === "soft" ? `; enough only if the letters are really ${t.bold ? "bold and " : ""}${Math.round((t.bold ? bold : big) * 10) / 10} ${unit} or more when ${at}` : ""}${lost && !t.lost?.gone ? `; ${lost.n} of ${count(lost.of, "letter")} ${lost.n === 1 ? "has" : "have"} nearly the colour of what is behind ${lost.n === 1 ? "it" : "them"}` : ""}; ${cure}` });
        if (gate === "soft" && !held && shown === undefined) leaveOpen("contrast", "needs 3:1 or 4.5:1 depending on its size, which is not known: add its px to the regions file", t.text);
      } else if (t.doubt) {
        state = "unknown";
        contrast = `not measured (${contrast} where it was read)`;
        leaveOpen("contrast", t.doubt, t.text);
      }
    }
    if (lost && (t.lost?.gone || state !== "bad")) {
      contrast = `${lost.n} of ${count(lost.of, "letter")} not visible${state === "bad" ? `; ${contrast}` : ""}`;
      state = "bad";
      torn.push({ id, text: t.text, ...lost });
    }
    if (shown === undefined && !t.unsized && !t.unseen && !(most !== undefined && most < small - 0.05)) nosize.push(t.text);
    if (t.unsized) leaveOpen("text-size", "the text does not fit its box: write \\n where the line breaks, and every word that is in the box", t.text);
    if (most !== undefined && most < small - 0.05) tiny.push({ id, text: t.text, shown: shown ?? most, sure: t.sure && shown !== undefined });
    const far = Math.min(t.box.x, t.box.y, p.w - t.box.x - t.box.w, p.h - t.box.y - t.box.h) / Math.min(p.w, p.h);
    if (far < EDGE) close.push({ id, text: t.text, far });
    const left = placeholderIn(t.text);
    if (left) add("hard", "placeholder", where(id), `placeholder text ${quote(left)} is still there`);
    out.marks.push({ id, box: t.box, state });
    out.rows.push({ id, text: t.text.replace(/\s+/g, " ").slice(0, 90), ...(t.ink ? { fg: hex(t.ink.fg), bg: hex(t.ink.bg) } : {}), contrast: contrast || "not measured", size: shown === undefined ? "not known" : `${t.sure ? "" : "about "}${Math.round(shown * 10) / 10} ${unit}`, state });
  });
  for (const id of ["contrast", "text-size"] as const) {
    const said = [...open[id]].map(([why, texts]) => `${places(texts.map((s) => quote(s, 28)))}: ${why}`);
    if (said.length && !out.gaps.has(id)) out.gaps.set(id, said.join("; "));
  }
  if (nosize.length && !out.gaps.has("text-size")) out.gaps.set("text-size", `the size of ${places(nosize.map((s) => quote(s, 28)))} is not known: add its px to the regions file`);
  if (unseen.length) add("hard", "contrast", where(unseen[0]!.id), `${places(unseen.map((t) => quote(t.text)))} cannot be seen: ${unseen.length === 1 ? "it has the colour of what is behind it, or something covers it" : "they have the colour of what is behind them, or something covers them"}`);
  if (torn.length) add("hard", "contrast", where(torn[0]!.id), `letters are missing in ${places(torn.map((t) => `${quote(t.text)} (about ${t.n} of ${t.of})`))}: something covers them, or they have the colour of what is behind`);
  const over: Array<{ id: string; say: string }> = [];
  const live = p.words.filter((t) => t.line && !t.unseen);
  for (const [i, j] of piled(live)) {
    // Số lớn mờ nằm dưới dòng chữ nhỏ là một kiểu trang trí thường gặp: chỉ tính khi hai màu cũng gần nhau, hay hai dòng cùng cỡ.
    const [a, b] = [live[i]!, live[j]!];
    const alike = !a.ink || !b.ink || (Math.max(luminance(...a.ink.fg), luminance(...b.ink.fg)) + 0.05) / (Math.min(luminance(...a.ink.fg), luminance(...b.ink.fg)) + 0.05) < 3;
    const near = Math.max(a.px ?? 1, b.px ?? 1) / Math.min(a.px ?? 1, b.px ?? 1) < 2;
    if (alike || near) over.push({ id: String(p.words.indexOf(a) + 1), say: `${quote(a.text, 28)} and ${quote(b.text, 28)}` });
  }
  if (over.length) add("hard", "contrast", where(over[0]!.id), `printed over each other: ${places(over.map((x) => x.say))}. Move one of them`);
  for (const x of poor.values()) {
    add(x.gate, "contrast", where(x.id), `${x.detail}. ${quote(x.text)}${x.n > 1 ? ` and ${x.n - 1} more` : ""}`);
  }
  if (tiny.length) {
    tiny.sort((a, b) => a.shown - b.shown);
    const list = places(tiny.map((t) => `${quote(t.text, 28)} ${t.sure ? "" : "about "}${Math.round(t.shown * 10) / 10} ${unit}`));
    add("soft", "text-size", where(tiny[0]!.id), `${count(tiny.length, "text is", "texts are")} under ${small} ${unit} when ${at}: ${list}. ${show.print ? "Letters that small fill in when they are printed in two inks or knocked out of a colour" : `Use ${Math.ceil((small / scale) * unitOf)} ${unitName} or more in a file ${Math.round(p.w * unitOf)} ${unitName} wide, or cut words`}`);
  }
  if (close.length) add("soft", "edge", where(close[0]!.id), `${count(close.length, "text")} closer to the edge than ${EDGE * 100}% of the short side (${places(close.map((c) => `${quote(c.text, 28)} ${c.far < 0 ? "runs over it" : `${(c.far * 100).toFixed(1)}%`}`))}): frames, rounded corners and trimming cut there`);

  const cover = show.place?.covered;
  p.items.forEach((x) => out.marks.push({ id: x.name.slice(0, 14), box: x.box, state: "item" }));
  if (cover) {
    const clear = { x: (cover.left ?? 0) * p.w, y: (cover.top ?? 0) * p.h, r: (1 - (cover.right ?? 0)) * p.w, b: (1 - (cover.bottom ?? 0)) * p.h };
    const hidden = [...p.words.map((t, i) => ({ id: String(i + 1), name: quote(t.text, 28), box: t.box })), ...p.items.map((x) => ({ id: "", name: x.name, box: x.box }))].flatMap((x) => {
      const inside = Math.max(0, Math.min(clear.r, x.box.x + x.box.w) - Math.max(clear.x, x.box.x)) * Math.max(0, Math.min(clear.b, x.box.y + x.box.h) - Math.max(clear.y, x.box.y));
      const out2 = 1 - inside / (x.box.w * x.box.h || 1);
      return out2 > 0.05 ? [{ ...x, out: out2 }] : [];
    });
    if (hidden.length) add("hard", "safe-zone", where(hidden[0]!.id || undefined), `${places(hidden.map((x) => `${x.name} (${Math.round(x.out * 100)}%)`))} ${hidden.length === 1 ? "sits" : "sit"} where ${show.place!.name} is covered by buttons and names, or cut on some screens: move ${hidden.length === 1 ? "it" : "them"} into the part left clear on the sheet`);
  }
  const share = show.place?.textShare;
  if (share !== undefined && !p.blind) {
    // Khung của chữ sống trong PDF chỉ cao bằng thân chữ, khung của ảnh phẳng thì có cả dấu và chân chữ: tính theo cỡ chữ để hai bản của một thiết kế ra cùng một số.
    const used = p.words.reduce((a, t) => a + t.box.w * (t.line ? Math.max(t.box.h, t.px ?? 0) : t.box.h), 0) / (p.w * p.h);
    if (used > share) add("hard", "place", where(), `text takes ${Math.round(used * 100)}% of the picture, and ${show.place!.name} allows ${share * 100}%`);
  }
  if (show.place?.noText && p.words.length) add("hard", "place", where("1"), `${show.place.name} may not carry promotional text, and ${quote(p.words[0]!.text)} is on it: keep the words in the listing`);
  return out;
}

/** Khổ, tỉ lệ, định dạng so với nơi đăng. `px` thiếu khi tệp là hình véc-tơ: xuất cỡ nào cũng được. */
export function placeFindings(place: Place, f: { w: number; h: number; vector: boolean; alpha: boolean; format: string }): DocFinding[] {
  const out: DocFinding[] = [];
  const add = (gate: DocFinding["gate"], detail: string): void => void out.push({ gate, check: "place", where: "picture", detail, fix: "source" });
  const size = `${Math.round(f.w)} × ${Math.round(f.h)}`;
  const wrong = place.ratio && (f.w / f.h < place.ratio.from || f.w / f.h > place.ratio.to);
  if (wrong) add("hard", `the shape is ${(f.w / f.h).toFixed(2)}:1 (${size}) and ${place.name} is ${place.ratio!.say}: it gets cropped or refused`);
  if (f.vector) return out;
  const under = (min: [number, number]): boolean => f.w < min[0] || f.h < min[1];
  const say = ([w, h]: [number, number]): string => (h ? `${w} × ${h}` : `${w} px wide`);
  if (place.exact && (f.w !== place.exact[0] || f.h !== place.exact[1])) add("hard", `the picture is ${size} px and ${place.name} is exactly ${say(place.exact)}`);
  else if (place.min && under(place.min)) add("hard", `the picture is ${size} px and ${place.name} needs at least ${say(place.min)}`);
  else if (place.best && under(place.best)) add("soft", `the picture is ${size} px; ${place.name} looks best from ${say(place.best)}`);
  if (place.opaque && (f.alpha || !["png", "jpeg"].includes(f.format))) add("hard", `${place.name} is a JPEG, or a PNG without transparency${f.alpha ? "; this one has an alpha channel" : `, not ${f.format.toUpperCase()}`}`);
  return out;
}

/** Độ phân giải lúc in; ngưỡng của GWG 2015, khổ lớn theo xưởng in. `ppi` nhỏ nhất đứng trước. */
export function printFindings(shots: Array<{ where: string; ppi: number }>, sheet: { w: number; h: number }): DocFinding[] {
  const large = Math.min(sheet.w, sheet.h) >= 419 && Math.max(sheet.w, sheet.h) >= 593;
  const [bad, fine] = large ? [0, 100] : [149.5, 224.5];
  return [...shots].sort((a, b) => a.ppi - b.ppi).slice(0, 1).flatMap((x) => {
    if (x.ppi >= fine) return [];
    const n = shots.filter((s) => s.ppi < fine).length;
    return [{ gate: x.ppi < bad ? "hard" as const : "soft" as const, check: "resolution", where: x.where, fix: "source" as const, detail: `${Math.round(x.ppi)} ppi when printed ${sheet.w} × ${sheet.h} mm${n > 1 ? `, and ${n - 1} more under ${Math.round(fine)}` : ""}: ${large ? "large sheets need at least 100" : "225 is enough, under 150 looks coarse"}. Use a larger original; enlarging this one adds no detail` }];
  });
}

/** Phông của cả tệp: nhiều quá hai họ, và phông mã cũ. */
export function fontFindings(words: Array<{ font: string; text: string; where: string }>): { findings: DocFinding[]; note: string[] } {
  const c = new FontCount();
  for (const w of words) c.add(plainFont(w.font), w.text, w.where);
  return { findings: c.findings().map((f) => ({ ...f, fix: "source" as const })), note: c.note };
}
