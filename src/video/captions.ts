import { count, type DocFinding, placeholderIn, places, quote } from "../doc/text.js";

/** Phụ đề rời (.srt, .vtt). Ngưỡng của Netflix cho tiếng Việt: docs/tieu-chi-tai-lieu-va-hinh.md, mục 7. */
export interface Cue {
  from: number;
  to: number;
  lines: string[];
}
export interface Captions {
  cues: Cue[];
  /** Dòng thời gian viết sai: chương trình phát bỏ qua cả câu. */
  wrong: string[];
  /** Vì sao người xem không đọc được chữ, dù kit có đọc được hay không. */
  unread?: string;
}
const LINE = 42;
const SPEED = 17;
const LEAST = 5 / 6;
const MOST = 7;

/** 12.4 → "0:12.4", 3725 → "1:02:05.0". */
export const clock = (s: number): string => {
  const t = Math.round(Math.max(0, s) * 10) / 10;
  const [h, m] = [Math.floor(t / 3600), Math.floor(t / 60) % 60];
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${(t % 60).toFixed(1).padStart(4, "0")}`;
};
const TIME = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/;
function seconds(s: string): number | undefined {
  const m = TIME.exec(s);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]!.padEnd(3, "0")) / 1000 : undefined;
}
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", nbsp: " ", lrm: "", rlm: "" };
/** Chữ người xem thấy: bỏ thẻ kiểu chữ, vị trí, mốc giờ của từng tiếng. */
const plain = (s: string): string => s.replace(/<\/?[a-z\d][^<>]{0,200}>/gi, "").replace(/\{\\[^{}]{0,80}\}/g, "").replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, n: string) => NAMED[n]!).trim().normalize("NFC");

export function readCaptions(b: Buffer, vtt: boolean): Captions {
  const wide = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : "utf-8";
  let text: string;
  try {
    text = new TextDecoder(wide, { fatal: true }).decode(b);
  } catch {
    return { cues: [], wrong: [], unread: "the file is not saved as UTF-8, so letters with accents break in most players: open it in an editor and save it again as UTF-8" };
  }
  const out: Captions = { cues: [], wrong: [] };
  if (vtt && wide !== "utf-8") out.unread = "the file is saved as UTF-16, and WebVTT has to be UTF-8: browsers show nothing";
  else if (vtt && !/^WEBVTT(?=[ \t\r\n]|$)/.test(text)) out.unread = "the first line has to be WEBVTT: without it browsers show nothing";
  let cue: Cue | undefined;
  for (const [i, raw] of text.split(/\r\n|\r|\n/).entries()) {
    const line = raw.trim();
    const arrow = line.indexOf("-->");
    if (arrow >= 0) {
      const [from, to] = [seconds(line.slice(0, arrow).trim()), seconds(line.slice(arrow + 3).trim().split(/\s/)[0] ?? "")];
      cue = undefined;
      if (from === undefined || to === undefined) out.wrong.push(`line ${i + 1}`);
      else out.cues.push((cue = { from, to, lines: [] }));
    } else if (!line) cue = undefined;
    else if (cue) {
      const said = plain(raw);
      if (said) cue.lines.push(said);
    }
  }
  return out;
}

const segments = new Intl.Segmenter("vi", { granularity: "grapheme" });
const long = (s: string): number => [...segments.segment(s)].length;
/** Chữ Hán, kana, hangul: mỗi chữ là cả một tiếng, nên giới hạn đếm theo chữ cái không áp vào được. */
const BLOCKS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;

/** "ends": video dài bao nhiêu giây, khi biết phụ đề này của video nào. */
export function judgeCaptions(c: Captions, ends?: number): { findings: DocFinding[]; gaps: Map<string, string>; notes: string[] } {
  const findings: DocFinding[] = [];
  const [gaps, notes] = [new Map<string, string>(), [] as string[]];
  const add = (gate: DocFinding["gate"], check: string, where: string, detail: string): void => void findings.push({ gate, check, where, detail, fix: "source" });
  if (c.unread) add("hard", "captions", "file", c.unread);
  if (c.wrong.length) add("hard", "captions", places(c.wrong, 4), `${count(c.wrong.length, "caption has", "captions have")} a time that players cannot read, so ${c.wrong.length === 1 ? "it is" : "they are"} skipped: write 00:01:02,500 --> 00:01:04,000 (in WebVTT a dot instead of the comma)`);
  if (!c.cues.length) {
    if (!c.unread && !c.wrong.length) add("hard", "captions", "file", "there is no caption in it");
    gaps.set("reading", "no caption could be read");
    return { findings, gaps, notes };
  }
  const at = (x: Cue): string => clock(x.from);
  const some = (list: Cue[], say: (x: Cue) => string = at): string => places(list.map(say), 4);
  const back = c.cues.filter((x) => x.to <= x.from);
  if (back.length) add("hard", "captions", some(back), `${count(back.length, "caption ends", "captions end")} before the time it starts, so nobody sees it`);
  const late = ends === undefined ? [] : c.cues.filter((x) => x.from >= ends);
  if (late.length) add("hard", "captions", some(late), `${count(late.length, "caption starts", "captions start")} after the video has ended at ${clock(ends!)}: these captions belong to another cut of the video`);
  const blank = c.cues.filter((x) => !x.lines.length);
  if (blank.length) add("soft", "reading", some(blank), `${count(blank.length, "caption is", "captions are")} empty`);
  for (const x of c.cues) {
    const left = x.lines.map(placeholderIn).find(Boolean);
    if (left) add("hard", "placeholder", at(x), `placeholder text ${quote(left)} is still there`);
  }

  const read = c.cues.filter((x) => x.lines.length && x.to > x.from);
  const all = read.flatMap((x) => x.lines).join("");
  if ((all.match(BLOCKS)?.length ?? 0) > all.length * 0.3) gaps.set("reading", "the limits count letters, and this text is in Chinese, Japanese or Korean");
  else {
    const wide = read.filter((x) => x.lines.some((l) => long(l) > LINE));
    if (wide.length) add("soft", "reading", some(wide), `${count(wide.length, "caption has", "captions have")} a line of more than ${LINE} characters (longest ${Math.max(...wide.flatMap((x) => x.lines.map(long)))}): break it in two`);
    const tall = read.filter((x) => x.lines.length > 2);
    if (tall.length) add("soft", "reading", some(tall), `${count(tall.length, "caption has", "captions have")} more than two lines: split ${tall.length === 1 ? "it" : "them"}`);
    const speed = (x: Cue): number => x.lines.reduce((a, l) => a + long(l), 0) / (x.to - x.from);
    const fast = read.filter((x) => speed(x) > SPEED + 0.05).sort((a, b) => speed(b) - speed(a));
    if (fast.length) add("soft", "reading", some(fast, (x) => `${at(x)} (${speed(x).toFixed(0)})`), `${count(fast.length, "caption goes", "captions go")} by faster than ${SPEED} characters a second, the most an adult reads comfortably: ${quote(fast[0]!.lines.join(" "))} is on screen for ${(fast[0]!.to - fast[0]!.from).toFixed(1)} s. Use fewer words or leave them longer`);
  }
  const short = read.filter((x) => x.to - x.from < LEAST - 0.02);
  if (short.length) add("soft", "reading", some(short), `${count(short.length, "caption is", "captions are")} on screen for less than 0.83 s`);
  const stay = read.filter((x) => x.to - x.from > MOST + 0.02);
  if (stay.length) add("soft", "reading", some(stay), `${count(stay.length, "caption stays", "captions stay")} longer than ${MOST} s: people start reading it again`);
  const order = [...read].sort((a, b) => a.from - b.from);
  const over = order.filter((x, i) => i > 0 && x.from < order[i - 1]!.to - 0.01);
  if (over.length) add("soft", "reading", some(over), `${count(over.length, "caption starts", "captions start")} while the one before is still showing: players stack them, or drop one`);
  notes.push(`${count(c.cues.length, "caption")}, from ${clock(order[0]?.from ?? 0)} to ${clock(order.reduce((a, x) => Math.max(a, x.to), 0))}`);
  return { findings, gaps, notes };
}
