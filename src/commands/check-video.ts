import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { type FlagSpec, parseCommandArgs } from "../args.js";
import { type Code, findCodes, judgeCodes, overlaps } from "../art/codes.js";
import { launchBrowser, lazyBrowser, WITH_CARD } from "../browser.js";
import { sheetsOf } from "../doc/draw.js";
import { count, type DocFinding, places } from "../doc/text.js";
import { AxiError, fail } from "../errors.js";
import type { Bitmap } from "../image/pixels.js";
import { renderImage } from "../image/render.js";
import type { Runtime } from "../runtime.js";
import { clock, judgeCaptions, readCaptions } from "../video/captions.js";
import { VIDEO_CHECKS, VIDEO_PLACES, type VideoCheck, type VideoPlace } from "../video/checks.js";
import { type Movie, readMovie, sizeOf, type Track, VideoError } from "../video/container.js";
import { Clip, DecodeError, type Shot } from "../video/decode.js";
import { type Flash, FlashMeter, gridFor } from "../video/flash.js";
import { Scenes } from "../video/scenes.js";
import { keepOut, save } from "./check-art.js";
import { slugOf } from "./check-image.js";

const MOVIES = new Set([".mp4", ".m4v", ".mov", ".webm", ".gif"]);
const CAPTIONS = new Set([".srt", ".vtt"]);
/** Tệp video mà kit không đọc, và đường ra một định dạng đọc được. */
const OTHER = new Set([".avi", ".wmv", ".mkv", ".flv", ".mpg", ".mpeg", ".3gp", ".ts", ".mts", ".prproj", ".aep", ".drp", ".capcut"]);
const EXPORT = "export it as MP4 (H.264) and check that file";
const FRAMES = 12;
const SECONDS = 600;
const DISPLAY = 360;
/** Tệp nặng hơn thế này thì đọc cả vào bộ nhớ không còn hợp lý. */
const HEAVY = 1.5 * 1024 ** 3;

const listed = (gate: VideoCheck["gate"]): string => VIDEO_CHECKS.filter((c) => c.gate === gate).map((c) => `${c.id}${c.with ? " (with --for)" : ""}`).join(", ");
export const CHECK_VIDEO_HELP = `usage: design-kit check-video <file|dir>... [flags]
description: Check a video (MP4, MOV, WebM), an animated GIF, and caption files (.srt, .vtt). It reports flashing that can set off seizures, a file that is cut short, captions that are too long, too fast or never shown, QR codes in the picture, and the rules of the place it is posted. Pictures are decoded by your browser on this machine; nothing is uploaded. Captions named after the video (clip.srt, clip.vi.vtt) are checked with it.
flags[8]:
  --for <${Object.keys(VIDEO_PLACES).join("|")}>: check shape, size, length and format for that place
  --frames <n>: how many pictures to take out of a video, one per scene (default ${FRAMES})
  --seconds <n>: decode at most the first n seconds (default ${SECONDS}); the rest is reported as not measured
  --display <px>: width the video is shown at, for the size of codes (default ${DISPLAY}, a phone held upright)
  --shots <dir>: folder for the pictures and sheets (default .design-kit/shots/video, which git ignores)
  --no-shots: do not save pictures
  --strict: exit 1 when a file has a hard failure or a hard check could not be measured
  --full: every finding (--limit <n>: at most n, default 40)
checks[${VIDEO_CHECKS.length}]:
${VIDEO_CHECKS.map((c) => `  ${c.id}: ${c.what}`).join("\n")}
gates[3]:
  hard: ${listed("hard")}
  soft: ${listed("soft")}
  human: open the sheet: does each scene say one thing, is the offer on screen long enough to read, is the last picture the one to remember
notes[5]:
  Text that is part of the picture is not read here: run \`design-kit check-art <folder of pictures>\` on the pictures this command takes out, with a regions file for each
  Stripes, squares or fast scrolling text that swap light and dark all over the picture are a soft finding, and flash is then "not measured": watch that part
  Not measured: loudness, speech, whether captions match what is said, how long text in the picture stays, a flash that moves across the screen
  A pass on flashing is this command's own count on a grid of about half a degree, not a certificate: broadcasters ask for their own test
  Thresholds and sources: docs/tieu-chi-tai-lieu-va-hinh.md
examples[4]:
  design-kit check-video quang-cao.mp4
  design-kit check-video quang-cao.mp4 --for tiktok --strict
  design-kit check-video phu-de.vi.srt
  design-kit check-video video/ --frames 20
`;

const FLAGS: Record<string, FlagSpec> = {
  for: { type: "string", hint: "--for <place>" },
  frames: { type: "string", hint: "--frames <n>" },
  seconds: { type: "string", hint: "--seconds <n>" },
  display: { type: "string", hint: "--display <px>" },
  shots: { type: "string", hint: "--shots <dir>" },
  "no-shots": { type: "boolean", hint: "--no-shots" },
  strict: { type: "boolean", hint: "--strict" },
};

interface Row {
  file: string;
  label: string;
  kind: "video" | "captions";
  form: string;
  size: string;
  /** Dài bao nhiêu giây, khi đã đọc được. */
  seconds?: number;
  findings: DocFinding[];
  gaps: Map<string, string>;
  notes: string[];
  frames?: string;
  sheets: string[];
}

function expand(inputs: string[], cwd: string, unread: string[]): string[] {
  const out: string[] = [];
  const known = (f: string): boolean => MOVIES.has(extname(f).toLowerCase()) || CAPTIONS.has(extname(f).toLowerCase());
  for (const i of inputs) {
    const p = resolve(cwd, i);
    if (!existsSync(p)) fail(`No such file or folder: ${i}`, "VALIDATION_ERROR", ["Run `design-kit check-video --help` for usage"]);
    if (statSync(p).isDirectory()) {
      const all = readdirSync(p, { withFileTypes: true }).filter((d) => !d.isDirectory()).map((d) => d.name).sort();
      const found = all.filter(known);
      const left = all.filter((f) => OTHER.has(extname(f).toLowerCase()));
      unread.push(...left);
      if (!found.length) fail(`No video or caption file in ${i}`, "VALIDATION_ERROR", [left.length ? `${places(left)}: ${EXPORT}` : "Folders are read one level deep"]);
      out.push(...found.map((f) => join(p, f)));
    } else {
      if (OTHER.has(extname(p).toLowerCase())) fail(`${basename(p)}: ${extname(p).toLowerCase()} is not read`, "VALIDATION_ERROR", [EXPORT]);
      if (!known(p)) fail(`${basename(p)}: not a video or caption file this command reads`, "VALIDATION_ERROR", ["It reads .mp4 .m4v .mov .webm .gif .srt .vtt", "Still pictures: `design-kit check-art`; pages: `design-kit check`"]);
      out.push(p);
      // Phụ đề mang tên của video đi cùng nó.
      if (MOVIES.has(extname(p).toLowerCase())) out.push(...readdirSync(dirname(p)).filter((f) => CAPTIONS.has(extname(f).toLowerCase()) && belongs(f, basename(p))).sort().map((f) => join(dirname(p), f)));
    }
  }
  return [...new Set(out)];
}
/** "clip.srt", "clip.vi.srt" là phụ đề của "clip.mp4". */
const belongs = (captions: string, movie: string): boolean => {
  const [c, m] = [captions.slice(0, -extname(captions).length).toLowerCase(), movie.slice(0, -extname(movie).length).toLowerCase()];
  return c === m || (c.startsWith(`${m}.`) && /^[a-z]{2,3}(-[a-z\d]{2,8})*$/.test(c.slice(m.length + 1)));
};

export async function checkVideoCommand(args: string[], rt: Runtime): Promise<Record<string, unknown>> {
  const p = parseCommandArgs("check-video", args, FLAGS, { min: 1, max: Infinity, usage: "<file|dir>..." });
  const whole = (name: string, or: number, least: number): number => {
    const v = p.str(name) === undefined ? or : Number(p.str(name));
    if (!Number.isInteger(v) || v < least) fail(`--${name}: a whole number, ${least} or more`, "VALIDATION_ERROR");
    return v;
  };
  const [frames, seconds, display] = [whole("frames", FRAMES, 1), whole("seconds", SECONDS, 1), whole("display", DISPLAY, 50)];
  const goal = p.str("for");
  if (goal !== undefined && !Object.hasOwn(VIDEO_PLACES, goal)) fail(`--for ${goal}: not a place this command knows`, "VALIDATION_ERROR", [`Known: ${Object.keys(VIDEO_PLACES).join(", ")}`]);
  const place: VideoPlace | undefined = goal === undefined ? undefined : VIDEO_PLACES[goal];
  const unread: string[] = [];
  const files = expand(p.positionals, rt.cwd, unread);
  const own = p.str("shots") === undefined;
  const shotsDir = p.bool("no-shots") ? undefined : resolve(rt.cwd, p.str("shots") ?? ".design-kit/shots/video");
  const rel = (f: string): string => relative(rt.cwd, f).replace(/\\/g, "/") || basename(f);
  const t0 = Date.now();
  let via = "";
  const lazy = lazyBrowser(async () => {
    const b = await launchBrowser(rt.env);
    via = b.via;
    return b.browser;
  });
  // HEVC chỉ giải được trên card đồ hoạ; các loại khác thì để CPU ghép hình lại nhanh gần gấp đôi (đo 31/12/2026).
  const card = lazyBrowser(async () => (await launchBrowser(rt.env, "chromium", [], WITH_CARD)).browser);
  const clips = new Map<boolean, Clip>();
  const clipOf = async (withCard: boolean): Promise<Clip> => {
    const c = clips.get(withCard) ?? (await Clip.open((withCard ? card : lazy).browser));
    clips.set(withCard, c);
    return c;
  };
  const rows: Row[] = [];
  try {
    for (const file of files) {
      const kind = CAPTIONS.has(extname(file).toLowerCase()) ? "captions" : "video";
      const row: Row = { file, label: rel(file), kind, form: extname(file).slice(1).toUpperCase(), size: "", findings: [], gaps: new Map(), notes: [], sheets: [] };
      rows.push(row);
      const blind = (why: string, but: string[] = []): void => VIDEO_CHECKS.forEach((c) => c.only.includes(kind) && !but.includes(c.id) && !row.gaps.has(c.id) && row.gaps.set(c.id, why));
      if (kind === "captions") {
        const movie = rows.find((r) => r.kind === "video" && r.seconds !== undefined && dirname(r.file) === dirname(file) && belongs(basename(file), basename(r.file)));
        const read = readCaptions(readFileSync(file), extname(file).toLowerCase() === ".vtt");
        const j = judgeCaptions(read, movie?.seconds);
        row.findings.push(...j.findings);
        j.gaps.forEach((v, k) => row.gaps.set(k, v));
        row.size = count(read.cues.length, "caption");
        row.notes.push(...j.notes, ...(movie || !read.cues.length ? [] : ["checked without its video: put them side by side under the same name to compare lengths"]));
        continue;
      }
      try {
        if (statSync(file).size > HEAVY) throw new VideoError(`${(statSync(file).size / 1024 ** 3).toFixed(1)} GB is more than this command loads: check a shorter export`);
        const bytes = readFileSync(file);
        const what = bytes.toString("latin1", 0, 3) === "GIF" ? await gif(bytes, await clipOf(false), row, frames, seconds) : await film(bytes, clipOf, row, frames, seconds, blind);
        if (!what) continue;
        if (place) row.findings.push(...placeFindings(place, { ...what.size, seconds: row.seconds!, bytes: bytes.length, format: what.format }));
        if (place?.front && what.late) row.findings.push(soft("start", "the index of the file (moov) sits at its end, so nothing plays until the whole file has arrived: export with Fast Start, or run ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4"));
        if (place?.bars && what.bars) row.findings.push(soft("bars", `black bars ${what.bars.say} are part of the picture and take ${Math.round(what.bars.share * 100)}% of it: export the video in its own shape, the player adds bars where it needs them`));
        for (const f of what.flashes) row.findings.push(f.kind === "pattern" ? {
          gate: "soft", check: "flash", where: `${clock(f.from)} to ${clock(f.to)}`, fix: "source",
          detail: `light and dark parts swap about ${f.times.toFixed(f.times < 10 ? 1 : 0)} times a second over ${Math.round(f.share * 100)}% of the picture. Text or a list scrolling by fast is fine; stripes or squares that flip in place can set off a seizure: watch this part, and slow it down to three a second if it is a pattern`,
        } : {
          gate: "hard", check: "flash", where: `${clock(f.from)} to ${clock(f.to)}`, fix: "source",
          detail: `${f.kind === "red" ? "flashes in and out of strong red" : "the picture flashes"} about ${f.times.toFixed(f.times < 10 ? 1 : 0)} times a second on ${Math.round(f.share * 100)}% of it, and more than three can set off a seizure: slow it down to three a second or fewer, make the change weaker, or keep it to a small part of the picture`,
        });
        // Nhắc mềm thôi thì --strict vẫn cho qua một ô cờ đảo màu cả màn hình. 184 video thật không cái nào gặp lời nhắc này (31/12/2026), nên bắt người xem quyết là đáng.
        if (what.flashes.some((f) => f.kind === "pattern") && !row.gaps.has("flash")) row.gaps.set("flash", "light and dark parts swap fast, and the count cannot tell a flipping pattern from scrolling text: somebody has to watch that part");
        if (what.shots.length) await codes(row, what.shots, await clipOf(false), display, what.again);
        if (shotsDir && what.shots.length) {
          const slug = slugOf(row.label);
          const dir = join(shotsDir, slug);
          mkdirSync(shotsDir, { recursive: true });
          keepOut(shotsDir, own);
          const names = what.shots.map((s) => `${s.t.toFixed(2).padStart(7, "0")}s.png`);
          // Ảnh của bản video trước mà còn nằm lại thì check-art đo cả nó. Chỉ xoá đúng tên do lệnh này đặt; tệp khoanh vùng thì giữ.
          if (existsSync(dir)) for (const f of readdirSync(dir)) if (/^\d{4}\.\d\ds\.png$/.test(f) && !names.includes(f)) rmSync(join(dir, f));
          what.shots.forEach((s, i) => save(dir, names[i]!, Buffer.from(s.png.slice(s.png.indexOf(",") + 1), "base64"), false));
          row.frames = rel(dir);
          row.sheets = (await sheetsOf(lazy.browser, `${row.label} · ${row.size}`, what.shots.map((s, i) => ({ n: i + 1, label: clock(s.t), shot: s.png })), what.size.w > what.size.h, (n) => join(shotsDir, `${slug}${what.shots.length > 6 ? `-${n}` : ""}.png`))).map(rel);
        }
      } catch (e) {
        if (e instanceof AxiError) throw e;
        const said = String((e as Error).message ?? e).split("\n")[0]!.slice(0, 200);
        if (e instanceof VideoError) row.findings.push({ gate: "hard", check: "file", where: "file", detail: said, fix: "source" });
        blind(e instanceof VideoError ? "the file finding stopped it" : e instanceof DecodeError ? said : `the browser stopped (${said})`, e instanceof VideoError ? ["file"] : []);
        if (!(e instanceof VideoError)) {
          for (const c of clips.values()) await c.close();
          clips.clear();
        }
      }
    }
  } finally {
    for (const c of clips.values()) await c.close();
    await Promise.all([lazy.close(), card.close()]);
  }
  return report(rows, { p, place, goal, via, t0, unread, rel });
}
const soft = (check: string, detail: string): DocFinding => ({ gate: "soft", check, where: "file", detail, fix: "source" });

interface Seen {
  format: string;
  size: { w: number; h: number };
  late: boolean;
  flashes: Flash[];
  shots: Shot[];
  bars: ReturnType<Scenes["bars"]>;
  /** Chụp lại ở gần một giờ khác, để biết mã hỏng thật hay chỉ đang chạy vào khung. */
  again: (t: number) => Promise<Shot | undefined>;
}

async function film(b: Buffer, clipOf: (withCard: boolean) => Promise<Clip>, row: Row, frames: number, seconds: number, blind: (why: string, but?: string[]) => void): Promise<Seen | undefined> {
  const m: Movie = readMovie(b);
  const t: Track | undefined = m.tracks.filter((x) => x.kind === "video").sort((p, q) => q.samples.length - p.samples.length)[0];
  if (!t || !t.samples.length || !t.w || !t.h) throw new VideoError(m.tracks.length ? "there is sound in it but no picture" : "there is no picture in it");
  const size = sizeOf(t);
  const span = t.samples.reduce((a, s) => Math.max(a, s.t + s.d), 0);
  row.seconds = m.seconds;
  row.form = `${m.format}, ${t.name}`;
  row.size = `${size.w} × ${size.h}, ${m.seconds.toFixed(1)} s, ${Math.round((t.samples.length / (span || 1)) * 10) / 10} fps`;
  if (!m.tracks.some((x) => x.kind === "sound")) row.notes.push("no sound track");
  const lost = t.samples.filter((s) => s.from + s.size > b.length).length;
  if (lost) row.findings.push({ gate: "hard", check: "file", where: "file", detail: `the file is cut short: ${lost} of ${t.samples.length} pictures are missing from it. Export or download it again`, fix: "source" });
  const whole: Track = lost ? { ...t, samples: t.samples.slice(0, t.samples.findIndex((s) => s.from + s.size > b.length)) } : t;
  const base = { format: m.format, size, late: m.late, flashes: [], shots: [], bars: undefined, again: () => Promise.resolve(undefined) };
  const cannot = `this browser cannot decode ${t.name}: install Microsoft Edge or Google Chrome, or check an H.264 copy`;
  if (!whole.samples.length || !t.codec) {
    blind(t.codec ? "no picture is left in the file" : cannot, lost ? ["file", "place", "start"] : ["place", "start"]);
    return base;
  }
  const clip = await clipOf(t.name === "HEVC");
  const g = gridFor(size.w, size.h);
  const [meter, scenes] = [new FlashMeter(g), new Scenes(g)];
  const got = await clip.play(b, whole, g, seconds, (at, px) => {
    meter.push(at, px);
    scenes.push(at, px);
  });
  // Hỏi thì trình duyệt bảo giải được mà không ra khung nào: chuyện của máy này, không phải lỗi của tệp.
  if (got.unsupported || (got.fail && !scenes.frames && /unsupported|not supported/i.test(got.fail))) {
    blind(cannot, ["place", "start"]);
    return base;
  }
  const due = whole.samples.filter((s) => s.t < seconds).length;
  if (got.fail) {
    row.findings.push({ gate: "hard", check: "file", where: clock((scenes.frames / Math.max(1, due)) * Math.min(seconds, span)), detail: `the picture stops decoding after ${scenes.frames} of ${due} frames (${got.fail}): players stop or show blocks here. Export it again`, fix: "source" });
    row.gaps.set("flash", "the picture stops decoding part of the way");
  } else if (scenes.frames < due * 0.98 - 1) row.gaps.set("flash", `only ${scenes.frames} of ${due} pictures came out of the decoder`);
  if (t.hdr) row.gaps.set("flash", "the video is HDR, and its flash limits are counted in another way: check the SDR export");
  if (span > seconds) for (const id of ["flash", "file", "code"]) if (!row.gaps.has(id)) row.gaps.set(id, `only the first ${seconds} of ${Math.round(span)} s were decoded (--seconds)`);
  const picked = scenes.pick(frames);
  if (picked.scenes > picked.at.length) row.notes.push(`${picked.scenes} scenes, pictures of the ${picked.at.length} longest (--frames)`);
  const shots: Shot[] = [];
  // Bốn khung một lúc: nén PNG chạy ở luồng riêng, nên phim dọc 1080 × 1920 chụp nhanh gấp đôi.
  for (let i = 0; i < picked.at.length; i += 4) shots.push(...(await Promise.all(picked.at.slice(i, i + 4).map((at) => clip.grab(b, whole, at)))).filter((s): s is Shot => !!s));
  if (!shots.length) row.gaps.set("code", "no picture could be taken out");
  const again = (at: number): Promise<Shot | undefined> => clip.grab(b, whole, whole.samples.reduce((p, s) => (Math.abs(s.t - at) < Math.abs(p.t - at) ? s : p)).t);
  return { ...base, flashes: meter.flashes, shots, bars: scenes.bars(), again };
}

async function gif(b: Buffer, clip: Clip, row: Row, frames: number, seconds: number): Promise<Seen | undefined> {
  const size = { w: b.length > 10 ? b.readUInt16LE(6) : 0, h: b.length > 10 ? b.readUInt16LE(8) : 0 };
  if (!size.w || !size.h) throw new VideoError("the GIF has no size: the file is damaged");
  const g = gridFor(size.w, size.h);
  const got = await clip.gif(b, g);
  if (!got.total || !got.frames.length) throw new VideoError(`the browser cannot read this GIF (${got.fail ?? "no picture in it"})`);
  row.seconds = got.ends;
  row.form = "GIF";
  row.size = `${size.w} × ${size.h}, ${got.ends.toFixed(1)} s, ${count(got.total, "frame")}`;
  if (got.fail) row.findings.push({ gate: "hard", check: "file", where: `frame ${got.total + 1}`, detail: `the GIF breaks here (${got.fail}): export it again`, fix: "source" });
  if (got.frames.length === 1) row.notes.push("one still picture, not an animation: `design-kit check-art` measures it");
  const [meter, scenes] = [new FlashMeter(g), new Scenes(g)];
  got.frames.forEach((f) => scenes.push(f.t, f.px));
  // GIF chạy lặp, nên chỗ nối đầu với cuối cũng phải soát: phát thêm ít nhất hai giây.
  if (got.frames.length > 1 && got.ends > 0) for (let from = 0; from < Math.min(seconds, got.ends + 2); from += got.ends) for (const f of got.frames) if (from + f.t < got.ends + 2) meter.push(from + f.t, f.px);
  if (got.ends > seconds) row.gaps.set("flash", `only the first ${seconds} of ${Math.round(got.ends)} s were measured (--seconds)`);
  const picked = scenes.pick(frames);
  const { shots } = await clip.gif(b, g, picked.at);
  const again = async (at: number): Promise<Shot | undefined> => (await clip.gif(b, g, [got.frames.reduce((p, f) => (Math.abs(f.t - at) < Math.abs(p.t - at) ? f : p)).t])).shots[0];
  return { format: "GIF", size, late: false, flashes: meter.flashes, shots, bars: scenes.bars(), again };
}

/** Mã trên các khung đã chụp. Một mã hiện ở nhiều cảnh chỉ báo một lần, ở khung đọc được đầu tiên. */
async function codes(row: Row, shots: Shot[], clip: Clip, display: number, again: Seen["again"]): Promise<void> {
  const bitmap = async (s: Shot): Promise<Bitmap> => (await renderImage(clip.desk, s.png, [{ w: s.w, h: s.h }])).bitmaps[0]!;
  const good = new Map<string, { s: Shot; bm: Bitmap; c: Code }>();
  const bad: Array<{ s: Shot; bm: Bitmap; c: Code }> = [];
  for (const s of shots) {
    const bm = await bitmap(s);
    for (const c of await findCodes(bm)) {
      if (c.broken) bad.push({ s, bm, c });
      else if (!good.has(c.text)) good.set(c.text, { s, bm, c });
    }
  }
  const list = [...good.values()];
  for (const x of bad) {
    if (list.some((y) => overlaps(y.c.box, x.c.box))) continue;
    // Khung có thể rơi đúng lúc mã đang mờ dần hay trượt vào: xem thêm hai khung bên cạnh trước khi nói nó hỏng.
    const near = await Promise.all([await again(x.s.t + 0.4), await again(x.s.t - 0.4)].map(async (s) => (s && Math.abs(s.t - x.s.t) > 0.05 ? { s, bm: await bitmap(s) } : undefined)));
    let read: typeof x | undefined;
    for (const n of near) if (n && !read) {
      const c = (await findCodes(n.bm)).find((c) => !c.broken && overlaps(c.box, x.c.box));
      if (c) read = { ...n, c };
    }
    list.push(read ?? x);
  }
  for (const [i, { s, bm, c }] of list.entries()) {
    const j = await judgeCodes(bm, [c], [], { display, unit: 1 }, clock(s.t));
    const name = (t: string): string => t.replace(/\bQ1\b/, `Q${i + 1}`);
    row.findings.push(...j.findings.map((f) => ({ ...f, where: name(f.where) })));
    row.notes.push(...j.notes.map((n) => `${clock(s.t)}: ${name(n)}`));
  }
}

export function placeFindings(place: VideoPlace, v: { w: number; h: number; seconds: number; bytes: number; format: string }): DocFinding[] {
  const out: DocFinding[] = [];
  const hard = (detail: string): void => void out.push({ gate: "hard", check: "place", where: "file", detail, fix: "source" });
  const is = `${v.w} × ${v.h}`;
  const alike = (a: { w: number; h: number }): boolean => Math.abs((v.w / v.h) / (a.w / a.h) - 1) <= 0.015;
  if (place.shapes) {
    const shape = place.shapes.find(alike);
    const say = (a: { w: number; h: number }): string => (a.w === a.h ? "1:1" : a.w < a.h ? "9:16" : "16:9");
    if (!shape) hard(`${is} is not a shape ${place.name} takes: ${place.shapes.map(say).join(", ")}`);
    else if (shape.least && (v.w < shape.w || v.h < shape.h)) hard(`${is} is too small for ${place.name}: at least ${shape.w} × ${shape.h}`);
  }
  if (place.tall && v.w > v.h) hard(`${is} lies on its side: ${place.name} takes square or upright videos, this one is published as an ordinary video`);
  if (place.seconds !== undefined && v.seconds > place.seconds + 0.5) hard(`${clock(v.seconds)} is too long for ${place.name}: at most ${place.seconds / 60} minutes`);
  if (place.bytes !== undefined && v.bytes > place.bytes) hard(`${Math.round(v.bytes / 1024 ** 2)} MB is too heavy for ${place.name}: at most ${Math.round(place.bytes / 1024 ** 2)} MB`);
  const rate = (v.bytes * 8) / Math.max(0.1, v.seconds);
  if (place.rate !== undefined && rate < place.rate) hard(`${Math.round(rate / 1000)} kbps is less than ${place.name} takes: at least ${place.rate / 1000} kbps. Export it at a higher bitrate from the project, not from this file`);
  if (place.formats && !place.formats.includes(v.format)) hard(`${v.format} is not a format ${place.name} takes: ${place.formats.join(" or ")}`);
  return out;
}

function report(rows: Row[], x: { p: ReturnType<typeof parseCommandArgs>; place: VideoPlace | undefined; goal: string | undefined; via: string; t0: number; unread: string[]; rel: (f: string) => string }): Record<string, unknown> {
  const { p, place, goal } = x;
  const asked = (w: VideoCheck["with"]): boolean => w === undefined || (!!place && (w === "place" ? !!(place.shapes ?? place.tall ?? place.seconds) : !!place[w]));
  const measured = (c: VideoCheck, r: Row): boolean => c.only.includes(r.kind) && asked(c.with);
  const hardOf = (r: Row): DocFinding[] => r.findings.filter((f) => f.gate === "hard");
  const failing = rows.filter((r) => hardOf(r).length);
  const softs = rows.reduce((a, r) => a + r.findings.length - hardOf(r).length, 0);
  const left = (r: Row): string[] => VIDEO_CHECKS.filter((c) => c.gate === "hard" && measured(c, r)).flatMap((c) => r.gaps.get(c.id) ?? []);
  const blind = rows.filter((r) => left(r).length);
  const unmeasured = [blind.length ? `${count(blind.length, "file has", "files have")} hard checks left unmeasured (${places([...new Set(blind.flatMap(left))], 2)})` : "", x.unread.length ? `${count(x.unread.length, "file was", "files were")} not read (${places(x.unread)})` : ""].filter(Boolean);
  const many = rows.length > 1;
  const all = rows.flatMap((r) => r.findings.map((f) => ({ ...f, file: r.label }))).sort((a, b) => (a.gate === b.gate ? 0 : a.gate === "hard" ? -1 : 1));
  const out: Record<string, unknown> = {
    status: failing.length
      ? `fail: ${failing.length} of ${count(rows.length, "file")} ${failing.length === 1 ? "has" : "have"} hard failures (${rows.reduce((a, r) => a + hardOf(r).length, 0)} hard, ${softs} soft)${unmeasured.length ? "; some checks are not measured" : ""}`
      : unmeasured.length ? `not fully measured: 0 hard failures in what was read, but ${unmeasured.join(", and ")}` : `pass: ${count(rows.length, "file")}, 0 hard failures, ${softs} soft${rows.some((r) => r.kind === "video") ? "; words inside the picture are not read here, see help" : ""}`,
    shown: `${place ? `for ${place.name}; ` : ""}${x.via ? `via ${x.via}` : "nothing decoded"}; ${((Date.now() - x.t0) / 1000).toFixed(1)} s`,
    files: rows.map((r) => ({ file: r.label, kind: r.form, size: r.size || "not read", hard: hardOf(r).length, soft: r.findings.length - hardOf(r).length })),
    checks: VIDEO_CHECKS.filter((c) => rows.some((r) => measured(c, r))).map((c) => {
      const mine = rows.filter((r) => measured(c, r));
      const n = mine.reduce((a, r) => a + r.findings.filter((f) => f.check === c.id).length, 0);
      const gaps = mine.filter((r) => r.gaps.has(c.id));
      return { check: c.id, gate: c.gate, result: [n ? count(n, "finding") : "", gaps.length ? `not measured${many && gaps.length < mine.length ? ` in ${count(gaps.length, "file")}` : ""}: ${gaps[0]!.gaps.get(c.id)!}` : ""].filter(Boolean).join("; ") || "ok" };
    }),
  };
  const limit = p.global.full ? Infinity : (p.global.limit ?? 40);
  const shown = all.slice(0, limit);
  if (shown.length < all.length) out["count"] = `${shown.length} of ${all.length} total`;
  out["findings"] = shown.length ? shown.map((f) => ({ gate: f.gate, ...(many ? { file: f.file } : {}), check: f.check, where: f.where, detail: f.detail })) : "0 findings found";
  const notes = rows.flatMap((r) => r.notes.map((n) => (many ? `${r.label}: ${n}` : n)));
  if (notes.length) out["notes"] = notes;
  const help: string[] = [];
  if (failing.length) help.push("Fix hard failures in the editing project, export again and rerun the same command; soft ones need a fix or a written reason");
  const pictures = rows.filter((r) => r.frames);
  if (pictures.length) {
    const sheets = pictures.flatMap((r) => r.sheets);
    help.push(`Open the ${sheets.length === 1 ? "sheet" : "sheets"} (${places(sheets, 4)}): does each scene say one thing, is the offer up long enough to read, is the last picture the one to remember`);
    help.push(`Text in the picture is not measured here: box it for each picture that has some, then run \`design-kit check-art ${pictures[0]!.frames}${goal && place?.art ? ` --for ${place.art}` : ""} --strict\``);
  }
  if (x.unread.length) help.push(`${places(x.unread)}: ${EXPORT}`);
  if (all.length > shown.length) help.push(`${all.length - shown.length} more findings: add --full`);
  out["help"] = help;
  if (p.bool("strict") && (failing.length || unmeasured.length)) process.exitCode = 1;
  return out;
}
