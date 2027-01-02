import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import type { Browser, BrowserContext, Page } from "playwright-core";
import { type FlagSpec, listFlag, parseCommandArgs } from "../args.js";
import { AXE_TAGS, loadAxe } from "../axe.js";
import { browserPool, chromiumForTools, type Engine, launchBrowser, lazyBrowser, serveRoot, startServer, urlFor } from "../browser.js";
import { fail } from "../errors.js";
import { answerWatch } from "../answer.js";
import { arrivalWatch } from "../arrival.js";
import { clashHits } from "../clash.js";
import { CHECKS, type CheckId, type Gap, type GapCount, type Gate, mergeNotes, ONLY, resultCell, settleGaps, statusGaps } from "../checks.js";
import { primaryFinding, probeConsent, probeLabelGap, probePrimaries } from "../choices.js";
import { type AssumedHit, type CopyRules, loadCopyRules, probeCopy } from "../copy.js";
import { holdState, installHold, runTimers, type View, viewWatch } from "../hold.js";
import { ENGINE_BROWSER_VARS, ENGINE_VERSION, acrossModal, engineBrowserEnv, findImpeccable, runImpeccable, unpinnedEngine } from "../impeccable.js";
import { ENTRANCE_MS, installSchemeWatch, installVitals, probeFingerprint, probeFocus, probeMotion, probePage, probePause, probeStandalone, probeVisible, rememberUnfocused, schemeReadOnce, settleAnimations, STANDALONE_TOKENS, type ProbeHit } from "../probe.js";
import { revealPass, showScrolled } from "../reveal.js";
import { addDep, BlankPageError, type DepBook, type DocWatch, EARLY_MOVE_MS, landed, type Moved, openUrl, PageMovedError, sameAddress, shortUrl, signInInstead, uncaught, waitedForMove, waitForMove, watchDeps, watchDocs, withPage } from "../load.js";
import type { Runtime } from "../runtime.js";
import { LATE_MS, leftPage, type NetWatch, QUIET_CAP_MS, settleAfterChange, watchNetwork } from "../settle.js";
import { inputZoomFinding } from "../zoom.js";
import { heightFor, impViewports, lockedOrientation, LOW_HEIGHT, manifestHref, MAX_WIDTH, MIN_WIDTH, parseSize, probeDialogFit, probeReadingSize, probeSticky, PROFILES, SCALE_FROM, screenFactor, screenScaleFinding, type Size, stickyFinding, SWEEP_SIZES, WIDE_FROM } from "../sizes.js";
import { installOnload, onloadFinding, readOnload } from "../onload.js";
import { probeLangParts } from "../langparts.js";
import { probeTouch, TOUCH_MIN, touchFinding } from "../touch.js";
import { coveredHits } from "../lost.js";
import { fontUnitWhy, probeFontUnit, type ResizeFinding, spacingPass, zoomPass } from "../textresize.js";
import { KB_VISIBLE, KB_VISIBLE_SIDEWAYS, onscreenKeyboardPass } from "../vkeyboard.js";
import { DENSITY_SIZES, densityPass, probeImageDensity, unread } from "../density.js";
import { oldEnginePass } from "../oldengine.js";
import { TV_ARGS, tvPass } from "../tv.js";
import { hoverOnlyPass } from "../hover.js";
import { glassPass } from "../glass.js";
import { coversNotch, safeInsetPass } from "../safearea.js";
import { FOLD_SIZES, foldAt, foldPass } from "../fold.js";
import { probeCss, probePaste } from "../csscheck.js";
import { stressPass } from "../stress.js";
import { probeBreakpoints, sweepAround } from "../breakpoints.js";
import { pixelContrastPass, PX_BLOCKS, PX_VIEWS } from "../pixelcontrast.js";
import { dialogEntry, dialogFocusFrom, dialogFocusPass, type DialogState, focusLogWatch, keyboardPass, tabPass } from "../keyboard.js";
import { ariaStateWatch, contrastMorePass, forcedColorsPass, offlinePass, registersWorker } from "../emulate.js";
import { clearMarks, diffRuns, drawMarks, findingId, inGap, labelOf, loadRun, locateLabels, lostPages, recheckPlan, type Run, saveRun } from "../report.js";
import { applyWaivers, loadWaivers, pageOf, WAIVER_MAX_PER_PAGE } from "../waivers.js";
import { cacheKey, depPath, entryValid, fileSha, readEntry, sha, writeEntry } from "../cache.js";
import { VERSION } from "../version.js";
import { fileURLToPath } from "node:url";
import { SilentError, untilSilent, type Watch, within } from "../silent.js";
import { runStandalone } from "../standalone.js";
import { shootPage } from "../shot.js";
import { type ActionWatch, loadSteps, parseSteps, runActions, STEPS_FORMAT, type StepAction, type StepState } from "../steps.js";

export const CHECK_HELP = `usage: design-kit check <file|dir|url>... [flags]
description: Design gate. Renders each page at 320/390/1280 px in light and dark, then measures what a person would hit: axe-core (WCAG 2.2 AA), horizontal overflow, text size and line height (through open shadow roots), text cut off by ellipsis or overflow, Vietnamese lang and fonts, line length, reduced motion, keyboard focus, LCP/CLS, guidance (vague "Next" buttons, dead-end empty states, up-front tours), copy that reads as unedited AI text (stock phrases, chatbot residue, placeholders, markdown left in) and the Impeccable detector. States reached by clicking (form errors, step 3, an open dialog) are measured too, from a steps file. A local file is also opened the way the Claude app's browser pane opens it (a data: URL, no server), to catch a page that loses its linked CSS. Prints one verdict per page and state: hard failures block "done", soft ones need a reason. Facts the agent filled in itself (marked data-assumed) are listed for the owner to confirm
flags[29]:
  --query <q,q>: run each page once per query string (e.g. dk=dem,dk=giay,dk=dam for design-kit blocks)
  --steps <file.json|json>: states to reach by clicking/typing, each measured like a page (overrides <page>.steps.json). Timers of a second or more still pending when a state is ready are dropped, so a toast that closes itself is there while it is measured; one load lets them run, to catch what they throw and to say when the page moves on by itself within 3 s
  --no-steps: ignore <page>.steps.json files next to the pages
  --viewports <w,w|WxH>: widths in px, or width x height, up to 8192 (default 320,390,1280). Layout, text and axe are measured at every size; focus at the widest and the narrowest above 320, resizing, stress, forced colors and the other checks that change the page at one or two of them (the \`renders\` column says where)
  --profile devices: real device sizes instead of --viewports (320x568, 390x844, 480x320, 768x1024, 1280x720, 1920x1080) plus --sweep, which reaches 4K, 5K and 8K (7680x4320)
  --profile tv: 960x540, 1280x720 and 1920x1080 as TV browsers report them, plus tv-text (20px at 1920, 1.04vw), tv-safe (text and controls in the middle 90%), tv-nav (every control reachable with the arrow keys, in a browser with no pointer and spatial navigation) and tv-engine (colors that vanish on Chromium 108, the engine of 2024 Samsung and LG sets: no oklch() or color-mix()); TVs report the same sizes as desktops, so this is opt-in; data-tv-ok marks a deliberate exception
  --engine <chromium|webkit>: browser engine (default chromium). webkit is Playwright's WebKit, closer to Safari but not iOS Safari: only render, errors and steps stay hard there, checks that need Chromium (text-zoom, standalone) are noted as not measured; install it once with npx playwright install webkit
  --touch <px>: smallest touch target wanted on a touch screen (default 44, 0 to skip)
  --schemes <light,dark>: color schemes to render (default light,dark)
  --shots <dir>: screenshot folder (default .design-kit/shots); --no-shots to skip
  --no-shots: do not save screenshots
  --no-impeccable: skip the Impeccable detector (faster). Without this flag an engine that is missing or fails reads "not measured", and --strict exits 1
  --no-copy: skip the copy check and the data-assumed list
  --no-standalone: skip opening local files as a data: URL (a page only ever served over http)
  --no-density: skip the two extra loads at device pixel ratio 2 (390x844) and 1.25 (1536x864) that look for blurry images and overflow
  --no-hover: skip the extra load that looks for controls shown only while the pointer is over their container (hover-only), which phones, TVs and headsets never show
  --focus <n>: Tab stops to inspect (default 15)
  --strict: exit 1 when any page has a hard failure, when a hard check could not be measured on some page (a check you turn off with its own flag does not count), or when an address only led to a sign-in page
  --jobs <n>: pages checked at once (default 3, max 16); a browser of its own for every 4, so 12 suits a machine with 16 cores or more
  --waivers <file.json>: soft findings reviewed as fine, each with a reason (default .design-kit/waivers.json when it exists); listed under "waived", never hidden; --no-waivers ignores the file
  --no-waivers: show every finding, ignoring the waivers file
  --no-cache: measure every page again (and refresh the cache); by default a local page whose every loaded file is unchanged since its last check (same flags, same design-kit, axe, Impeccable and browser) reuses that result, and the output says how many
  --sweep: also check horizontal overflow, text painted over, stuck bars (and line length from 1536px) at ${SWEEP_SIZES.length} more sizes from 320 to 7680 px wide (4K, 5K and 8K at 100% scaling, 4K on its side, a 1080x1920 kiosk, 5120x1440), with 320x256 (WCAG reflow), 360x400 (a flip phone's cover screen), 568x320 (a small phone on its side), 640x360 (a 1280x720 screen zoomed to 200%), 844x390, 669x867 and 951x585 (a wide foldable), 960x480 and 1024x600 (wall panels), and one pixel to each side of the page's own @media breakpoints, on the open page; about 0.3 s per size
  --fresh: load the page again for every width and color scheme (default: load once, resize and switch scheme in place, verified against one fresh load per page and redone fresh when the layout differs)
  --recheck <id,id>: measure again only the pages, states and sizes of these findings (ids from the last run of the same pages) and say which are fixed
  --limit <n>: findings to show (default 25)
  --full: every finding
  --fields <a,b>: columns of the findings table to print (gate, page, check, where, detail, id, renders)
  --help: this help
gates[3]:
  hard: a page that shows nothing (no text, image or graphic, also 5 s after the network went idle), an uncaught script error or a script/stylesheet that fails to load, a page a phone lays out wider than its screen and shrinks (no width=device-width viewport meta; measured once with a mobile-emulated render at the widest --viewports width ≤ 480), a page wider than its screen at any size measured, axe serious/critical (contrast, target size, labels…), text < 12px (text-min; a short superscript, subscript or footnote number in readable text is exempt), missing lang="vi", animation that moves, scales or rotates things and ignores reduced motion (fades and color changes are allowed), a step that cannot be done (selector not found), a click or key after which the page looks the same as before (the state would be the earlier view measured twice), an {"expect":…} that never shows, a label shown as a button for an input the keyboard cannot reach (keyboard: input hidden or display: none; data-keyboard-ok), a line of text printed over another line with nothing painted between them (text-covered; data-overlap-ok), Impeccable slop rules and quality rules a user trips on (low-contrast, tiny-text, overflow, occlusion, script errors)
  soft: a custom element that is never defined, axe moderate/minor and its best practices (axe-bp), body text < 16px (body-size) or line-height < 1.5 (body-lh), heading line-height < 1.2 in Vietnamese (heading-lh), lines > 80ch (measure), a scroll box hiding content (inner-scroll: a cut-off table), text painted over by another box (text-covered), a word or number broken in a narrow box (word-break), text cut off (text-clip: an ellipsis or line-clamp hiding words, overflow hidden/clip cutting letters or Vietnamese accents; reports the text still shown and the width), more than 12 fields on one screen (long-form), pause (motion or a looping video over 5 s with no way to stop it), reveal (text still invisible after scrolling to it with reduced motion), screen-scale (text that does not grow on a screen from 3840x2160), dialog-fit (a button or field of an open dialog that cannot be reached), glass (text on a backdrop-filter under 4.5:1 over pure white or black; data-glass-ok), safe-inset (text or a control under the notch or home indicator of a viewport-fit=cover page; data-safe-ok), hover-only (a control that only hovering reveals; data-hover-ok), fold (with --profile devices: a control across the crease of a half-folded foldable; data-fold-ok), input-zoom (a typing field with small text at phone width: iOS zooms the page in when it is tapped; rule in src/zoom.ts), guide (button that only says "Tiếp"/"Next", empty state with no next action, tour or welcome modal on load), label-gap (a label stacked above its field but as near to the field before it; data-label-ok), primary-count (more than two different filled buttons in the first screen or an open dialog; data-primary-ok), consent-default (consent, advertising or data sharing already on when the page opens; data-consent-ok when it shows an earlier choice), web font not loaded, focus ring missing or hidden, copy (generation 1: stock phrases, template openers, chatbot residue such as "Chắc chắn rồi!", placeholders like [Tên công ty] or {{name}} or lorem ipsum, markdown ## or ** shown as text; generation 2: a row of 3–4 short stats under the hero, a heading in fragments "X. Y.", a link that only says "Xem thêm"/"Learn more"; lists in data/copy-tells.json; data-copy-ok), sticky (bars that stay stuck take over 30% of the screen height, 40% under 480px high), orientation (the web app manifest or CSS locks portrait or landscape), autoplay (sound started before any tap or key: audio/video play() or autoplay without muted, Web Audio start(), speech), permission (microphone, camera, notification, push or location asked before any tap or key), touch (a target under 44x44 px on a touch screen, links inside a sentence exempt; 24 stays hard through axe), text-zoom (with the reader's font size at 200%: body text that does not grow, text newly cut off or painted over, page wider than the screen; data-zoom-ok marks deliberate px text), text-spacing (text newly cut off or painted over with WCAG 1.4.12 spacing), font-unit (font-size in viewport units with no rem, em or %), image-density (an image whose file is smaller than it is drawn at device pixel ratio 2 (390x844) or 1.25 (1536x864), Lighthouse's rule: 0.75 of the ratio, 1 for images up to 64x64; img and cover/contain backgrounds; data-density-ok), virtual-keyboard (pages with interactive-widget=resizes-content, at phone width with the on-screen keyboard open, ${KB_VISIBLE}px left, then ${KB_VISIBLE_SIDEWAYS}px held sideways: a focused typing field out of view or covered by a fixed or sticky bar; data-vkeyboard-ok), text-scale (a page whose text all follows the reader's font size but has no <meta name="text-scale" content="scale">, so Chrome and Edge on Android ignore the system text size; or a page with it that sets the root font size), stress (layout that breaks with text 50% longer, a 37-letter word or three more digits; data-stress-ok), contrast-px (text over images and gradients, or under a see-through link over the card, below 4.5:1, large 3:1, at its worst part; data-contrast-ok), keyboard (anything else to click that Tab never reaches; data-keyboard-ok), tab-trap (Tab circles in one corner; data-tab-trap-ok), skip-link (a navigation of 5+ links with no working skip link; data-skip-ok), dialog-focus (an open modal loses focus, lets Tab out, ignores Esc or does not give focus back; data-dialog-ok), contrast-more (a page that has prefers-contrast rules still under 7:1), forced-colors (a control or its selected state disappears in forced-colors mode; data-forced-ok), offline (a page with a service worker is blank without network), aria-state (a click changes the page but aria-expanded/pressed/selected/checked stays; data-aria-ok), view-title (the last click or key of a state opens a new view whose heading is above or below the visible screen; data-view-ok), css (100vh blocks, transition: all, Vietnamese hyphenation, color-scheme, safe-area, image size, theme-color, blocked paste; data-css-ok), nfc (letters typed as letter + combining mark), lang-part (Han characters outside lang zh/ja/ko, an English sentence inside lang="vi"; data-lang-ok marks deliberate ones), LCP > 2.5s (lcp), CLS > 0.1 (cls), standalone (opened as a file the page loses stylesheets or tokens, is over 400 KB (the pane opens at most 512 KiB), or draws Vietnamese letters from a second font), other Impeccable quality rules and advisories
  human: hierarchy and taste, and the task map (every hesitation point has a guide pattern): open the screenshots
steps:
  ${STEPS_FORMAT}
  Each state starts from a fresh load of the page and runs its own actions, then gets the same checks, except those that run once per page on the initial state (Impeccable, LCP/CLS, standalone, stress, text spacing and zoom, tab order, offline, hover-only, TV, fold…); the output names them. A state whose "viewports" are not among the sizes of the run is "not measured", not a pass
  Put them in <page>.steps.json beside <page>.html and \`check\` picks them up, also when checking a folder
notes[6]:
  data-assumed="<why>" on an element marks a fact the agent filled in (opening hours, price, a number): listed under "assumed", not a finding, until the owner confirms it and the attribute is removed
  Local files are served over http://127.0.0.1 from the nearest folder with .git or package.json, so ../ links resolve; a build whose files are linked from / (/assets/app.js) is served from its own folder, and outside a repo the root is as high as the page's own ../ links need
  standalone: the Claude app's browser pane opens file:///page.html as data:text/html,… so relative <link>s never load; fix with \`design-kit inline <page>\`
  Exit 0 whenever at least one page loaded: read \`status\`. Exit 1 when no page loads, or with --strict when a page has a hard failure or a hard check was not measured; exit 2 for a wrong command
  A page that goes to another address by itself (a splash screen, a language prefix) is measured where it lands, and its verdict names that address. When it lands on a sign-in page the page you asked for reads "not measured" and --strict exits 1: give steps that sign in, or check the sign-in page under its own address. A page that never stays put fails alone
  Browser: DK_BROWSER, else Edge, else Chrome (channel), else Playwright's Chromium. Impeccable: IMPECCABLE_BIN, else the pinned engine (~/.impeccable, ~/.design-kit), else the skill's bundled engine (the \`renders\` line and a note say so when it is not the pinned version); the engine opens its own Chromium (IMPECCABLE_BROWSER; else, when the gate runs on DK_BROWSER or Playwright's Chromium, the gate hands it that browser, the full Chromium; else Chrome, Edge or Brave where installed), and a page where it fails at every size reads "not measured"
examples[4]:
  design-kit check index.html
  design-kit check blocks/html --query dk=dem,dk=giay,dk=dam --strict
  design-kit check http://localhost:5173 --viewports 390,1280
  design-kit check signup.html --steps '[{"name":"loi","do":[{"click":"text=Tạo tài khoản"}]}]'
`;

const FLAGS: Record<string, FlagSpec> = {
  query: { type: "string", hint: "--query <q,q>" },
  viewports: { type: "string", hint: "--viewports <w,w|WxH>" },
  schemes: { type: "string", hint: "--schemes light,dark" },
  profile: { type: "string", hint: "--profile devices" },
  touch: { type: "string", hint: "--touch <px>" },
  engine: { type: "string", hint: "--engine <chromium|webkit>" },
  recheck: { type: "string", hint: "--recheck <id,id>" },
  shots: { type: "string", hint: "--shots <dir>" },
  "no-shots": { type: "boolean", hint: "--no-shots" },
  "no-impeccable": { type: "boolean", hint: "--no-impeccable" },
  "no-copy": { type: "boolean", hint: "--no-copy" },
  "no-standalone": { type: "boolean", hint: "--no-standalone" },
  "no-density": { type: "boolean", hint: "--no-density" },
  "no-hover": { type: "boolean", hint: "--no-hover" },
  focus: { type: "string", hint: "--focus <n>" },
  strict: { type: "boolean", hint: "--strict" },
  jobs: { type: "string", hint: "--jobs <n>" },
  steps: { type: "string", hint: "--steps <file.json|json>" },
  "no-steps": { type: "boolean", hint: "--no-steps" },
  fresh: { type: "boolean", hint: "--fresh" },
  sweep: { type: "boolean", hint: "--sweep" },
  waivers: { type: "string", hint: "--waivers <file.json>" },
  "no-waivers": { type: "boolean", hint: "--no-waivers" },
  "no-cache": { type: "boolean", hint: "--no-cache" },
};

interface Finding {
  gate: Gate;
  check: string;
  where: string;
  detail: string;
  renders: Set<string>;
}
interface PageReport {
  target: string;
  findings: Map<string, Finding>;
  notes: string[];
  shots: number;
  assumed: AssumedHit[];
  /** Bộ đệm N7: mọi tệp trang đã nhận ở mọi lần nạp có đo (src/load.ts). */
  deps: DepBook;
  /** Trang có service worker: tệp của worker không nằm trong sổ phụ thuộc, nên kết quả không được đệm. */
  noCache?: boolean;
  /** Phép đo không cho kết quả ở một lần vẽ; `settleGaps` gộp lại khi trang đo xong (src/checks.ts). */
  gaps: Gap[];
  /** Phép đo có thể hỏng mà đã xong ít nhất một lần ở trang này. */
  done: Set<CheckId>;
  /** Lần vẽ có nội dung để đo. Rỗng khi trang trắng hay không tới được trạng thái ở mọi khổ: "ok" ở đó không có nghĩa gì. */
  seen: Set<string>;
  /** Trạng thái mà không khổ nào của nó có trong lượt: chưa đo gì. */
  off?: boolean;
  /** Trang tự rời tài liệu đang đo ở lượt chính (src/load.ts). */
  moved?: Moved;
  /** Số dòng chữ vắt qua nếp máy gập (ghi chú gộp cho cả lượt). */
  foldLines?: number;
  /** Trang khác địa chỉ được hỏi: số đo là của trang này. `signIn`: nó xin đăng nhập, nên trang được hỏi chưa ai đo. */
  landed?: { to: string; signIn: boolean };
  /** Engine Impeccable hỏng ở mọi khổ: lời lỗi ở khổ đầu (ghi chú gộp cho cả lượt). */
  engineError?: string;
}
const newReport = (target: string): PageReport => ({ target, findings: new Map(), notes: [], shots: 0, assumed: [], deps: new Map(), gaps: [], done: new Set(), seen: new Set() });
/** Bỏ mọi thứ đã đo ở trang này: nó tự chuyển đi, hay cổng hỏng giữa chừng, nên không biết phần nào là của trang nào. */
function wipe(r: PageReport): void {
  const { target, deps } = r;
  for (const k of Object.keys(r)) Reflect.deleteProperty(r, k);
  Object.assign(r, newReport(target), { deps });
}

/** Nhận một bản nháp vào sổ của trang: phát hiện có ở cả hai thì gộp lần vẽ, ghi chú không lặp. */
function mergeReport(r: PageReport, d: PageReport): void {
  for (const [k, f] of d.findings) {
    const known = r.findings.get(k);
    if (known) for (const at of f.renders) known.renders.add(at);
    else r.findings.set(k, f);
  }
  for (const [u, l] of d.deps) r.deps.set(u, [...(r.deps.get(u) ?? []), ...l]);
  // "content appeared 412 ms after…" ở hai lần nạp là một ghi chú.
  const plain = (n: string): string => n.replace(/\d+/g, "#");
  const had = new Set(r.notes.map(plain));
  for (const n of d.notes) if (!had.has(plain(n))) r.notes.push(n);
  r.shots += d.shots;
  r.assumed.push(...d.assumed);
  if (d.noCache) r.noCache = true;
  if (d.landed) r.landed ??= d.landed;
  r.gaps.push(...d.gaps);
  for (const c of d.done) r.done.add(c);
  for (const at of d.seen) r.seen.add(at);
}

/** Có thao tác hết giờ, hay chưa thấy trang trả lời: trang chậm, bộ chọn sai, nút hỏng, hay máy đang bận. */
const timedOut = (f: { gate: Gate; check: string; detail: string }): boolean => f.gate === "hard" && f.check === "steps" && /timeout|exceeded|failed: not seen after|^the page looks the same after/i.test(f.detail);
const stepsTimedOut = (r: PageReport): boolean => [...r.findings.values()].some(timedOut);
/** Đo lại nhiều nhất chừng này trạng thái hết giờ, và chừng này trang im. */
const LATE_MAX = 8;
/** Trạng thái và bước hỏng: cùng khoá ở nhiều trang (sáu hướng của một khối) là cùng một nguyên nhân. */
const lateKey = (r: PageReport, state: string | undefined): string => `${state}|${[...r.findings.values()].find(timedOut)?.detail.split(" failed:")[0]}`;

/** Khổ tối đa còn tính là điện thoại (phép đo input-zoom, viewport). */
const PHONE_MAX = 480;
/** Khổ tối đa còn tính là máy tính bảng (phép đo touch). */
const TABLET_MAX = 1024;

/**
 * Cổng cho luật Impeccable (bộ tiêu chí, docs/tieu-chi.md): mọi luật "slop" chính là cứng (0 dấu hiệu UI do AI);
 * luật "quality" chỉ cứng khi đo thứ người dùng vấp thật (tương phản, chữ nhỏ, tràn, che chữ, lỗi script);
 * còn lại (độ dài dòng, nhịp tiêu đề, đệm…) là mềm.
 */
const IMP_HARD_QUALITY = new Set([
  "broken-image", "script-error", "content-hidden-at-rest", "text-occlusion", "first-viewport-column-overflow",
  "gray-on-color", "low-contrast", "body-text-viewport-edge", "tiny-text", "undersized-ui-text", "text-overflow",
]);
/**
 * Luật "slop" thuộc về khẩu vị (bảng màu), không phải công năng: hạ xuống mềm. A/B đợt 2 (09/11/2026):
 * chủ chấm mù chọn bản dashboard tiệm bánh nền kem mà luật cream-palette chặn cứng.
 */
const IMP_SOFT_SLOP = new Set(["cream-palette"]);
export function impGate(f: { antipattern: string; category?: string; severity?: string; advisory?: boolean }): Gate {
  if (f.advisory === true || f.severity === "advisory") return "soft";
  if (IMP_SOFT_SLOP.has(f.antipattern)) return "soft";
  if (f.category === "slop") return "hard";
  return IMP_HARD_QUALITY.has(f.antipattern) ? "hard" : "soft";
}

/** Trang nằm trong thư mục con: `check <thư mục>` không đo chúng, nên phải nói ra. Không vào node_modules, thư mục ẩn, liên kết. */
function pagesBelow(dir: string, depth = 0): string[] {
  if (depth > 5) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "node_modules" && !d.name.startsWith(".")).flatMap((d) => {
    const sub = join(dir, d.name);
    try {
      return [...readdirSync(sub).filter((f) => /\.html?$/i.test(f)).map((f) => join(sub, f)), ...pagesBelow(sub, depth + 1)];
    } catch {
      return []; // không có quyền đọc
    }
  });
}

function expandTargets(inputs: string[], cwd: string, left: string[] = []): string[] {
  const out: string[] = [];
  for (const t of inputs) {
    if (/^https?:\/\//i.test(t)) {
      out.push(t);
      continue;
    }
    const p = resolve(cwd, t);
    if (!existsSync(p)) fail(`not found: ${t}`, "VALIDATION_ERROR", ["Pass an .html file, a folder of .html files, or an http(s) URL"]);
    if (statSync(p).isDirectory()) {
      const files = readdirSync(p).filter((f) => extname(f).toLowerCase() === ".html").sort();
      const below = pagesBelow(p);
      const some = below.slice(0, 4).map((f) => relative(cwd, f).replace(/\\/g, "/")).join(", ");
      if (!files.length) fail(`no .html files in ${t}`, "VALIDATION_ERROR", below.length ? [`Pages in its sub-folders: ${some}${below.length > 4 ? ", …" : ""}. Name the files or those folders`] : undefined);
      out.push(...files.map((f) => join(p, f)));
      left.push(...below);
    } else out.push(p);
  }
  // Trang trong thư mục con đã được nêu tên riêng thì thôi.
  left.splice(0, left.length, ...[...new Set(left)].filter((f) => !out.includes(f)));
  return out;
}

function add(r: PageReport, gate: Gate, check: string, where: string, detail: string, render: string): void {
  const key = `${check}|${where}|${detail}`;
  const f = r.findings.get(key) ?? { gate, check, where, detail, renders: new Set<string>() };
  f.renders.add(render);
  r.findings.set(key, f);
}

/**
 * Tên thư mục ảnh của một trang. Giữ chữ của mọi ngôn ngữ, kể cả dấu rời (NFD): "bán" và "bàn" từng cùng ra "b_n" và ghi đè ảnh
 * của nhau (25/11/2026). Dài quá 240 byte (Linux giới hạn 255) thì cắt, nối băm để hai tên dài vẫn khác nhau.
 */
export function shotSlug(stem: string, q: string, state?: string): string {
  const full = `${stem}${q ? `-${q}` : ""}${state ? `--${state}` : ""}`.replace(/[\\/]+/g, "~").replace(/[^\p{L}\p{M}\p{N}_.~-]+/gu, "_");
  // Đầu tên không để dấu chấm (thư mục ẩn, "..") hay ~; bỏ rồi thì nối băm, không thì ../x/trang và x/trang cùng một thư mục.
  const cut = full.replace(/^[._~]+/, "");
  const slug = cut === full || !cut ? cut : `${cut}~${sha(full).slice(0, 8)}`;
  if (Buffer.byteLength(slug) <= 240) return slug;
  let head = "";
  for (const c of slug) {
    if (Buffer.byteLength(head + c) > 230) break;
    head += c;
  }
  return `${head}~${sha(slug).slice(0, 8)}`;
}

/** Báo cáo trang dạng JSON được (cho bộ đệm N7): Map, Set đổi thành mảng. */
interface CachedReport {
  findings: Array<Omit<Finding, "renders"> & { renders: string[] }>;
  notes: string[];
  shots: number;
  assumed: AssumedHit[];
  foldLines?: number;
  landed?: PageReport["landed"];
}
const saveReport = (r: PageReport): CachedReport => ({
  findings: [...r.findings.values()].map((f) => ({ ...f, renders: [...f.renders] })),
  notes: r.notes,
  shots: r.shots,
  assumed: r.assumed,
  ...(r.foldLines ? { foldLines: r.foldLines } : {}),
  ...(r.landed ? { landed: r.landed } : {}),
});
function restoreReport(r: PageReport, c: CachedReport): void {
  for (const f of c.findings) r.findings.set(`${f.check}|${f.where}|${f.detail}`, { ...f, renders: new Set(f.renders) });
  r.notes.push(...c.notes);
  r.shots = c.shots;
  r.assumed.push(...c.assumed);
  if (c.foldLines) r.foldLines = c.foldLines;
  if (c.landed) r.landed = c.landed;
  // Kết quả còn chỗ chưa đo không vào bộ đệm, nên mục đệm nào cũng là một trang đã đo.
  r.seen.add("cache");
}

/**
 * Băm mã của chính cổng: mọi tệp .js/.ts/.mjs/.json ở thư mục của module này và thư mục cha (dist/ khi chạy bản build,
 * src/ khi chạy test). Sửa probe hay luật thì mục đệm cũ hết hiệu lực dù chưa tăng phiên bản.
 */
function codeSha(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const files = [here, dirname(here)].flatMap((d) => readdirSync(d).filter((f) => /\.(js|ts|mjs|json)$/.test(f)).sort().map((f) => join(d, f)));
  return sha(files.map((f) => fileSha(f) ?? "").join(","));
}

function hits(r: PageReport, gate: Gate, check: string, list: ProbeHit[], what: string, render: string, max = 6): void {
  for (const h of list.slice(0, max)) add(r, gate, check, h.where, what ? `${what} ${h.value}` : h.value, render);
  if (list.length > max) add(r, gate, check, `+${list.length - max} more`, what || `more ${check} findings`, render);
}

/** Kết quả axe: vi phạm, và luật tự ném lỗi trên trang này (chưa đo được, không phải đạt). */
interface AxeResult {
  violations: Array<{ id: string; impact: string; help: string; wcag: boolean; nodes: string[] }>;
  crashed: Array<{ id: string; wcag: boolean; error: string }>;
}

/**
 * axe một lần cho cả WCAG và nhóm `best-practice` (thứ tự tiêu đề, một h1, vùng main…). `wcag`: luật có thẻ WCAG
 * (cứng theo mức nghiêm trọng như trước); luật chỉ thuộc best-practice thì chỉ là phát hiện mềm `axe-bp` (N6, 19/11/2026).
 *
 * Menu, listbox đang mở kiểu modal (Radix, shadcn): nó đặt aria-hidden lên phần còn lại của trang và giữ phím Tab. axe miễn cho hộp thoại
 * đang mở mà không miễn cho hai thứ này, nên trang đúng trượt cứng (22/12/2026). Tắt bốn luật nói về phần trang đang bị che, chỉ khi focus
 * thật sự nằm trong menu đó: trang quên gỡ aria-hidden sau khi đóng menu vẫn bị báo.
 *
 * Nút nằm dở dưới ô nhập của thanh dính: `target-size` tính phần còn hở ở đúng chỗ đang cuộn tới, nên trang nào có thanh đáy cũng có thể trượt
 * cứng tuỳ chiều cao màn (27/12/2026). Cuộn nút ra giữa, rồi ra các mép, và hỏi lại; bị đè ở mọi chỗ người dùng cuộn tới được thì vẫn báo.
 */
async function axeRun(page: Page, axeSource: string): Promise<AxeResult> {
  await loadAxe(page, axeSource);
  return page.evaluate(async (tags) => {
    interface Hit { target: unknown[]; element?: Element; any: Array<{ id: string; message: string; data?: { messageKey?: string } }>; none: Array<{ id: string; data?: { message?: string } }> }
    interface Rule { id: string; impact: string; help: string; tags: string[]; error?: { message?: string }; nodes: Hit[] }
    const w = window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Rule[]; incomplete: Rule[] }> } };
    let at: Element | null = document.activeElement;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
    const pop = at?.closest("[role=menu], [role=listbox]");
    const held = !!pop && Array.from(document.body.children).some((c) => c.getAttribute("aria-hidden") === "true" && !c.contains(pop));
    const off = held ? Object.fromEntries(["aria-hidden-focus", "landmark-one-main", "page-has-heading-one", "region"].map((id) => [id, { enabled: false }])) : {};
    const res = await w.axe.run(document, { runOnly: { type: "tag", values: [...tags, "best-practice"] }, rules: { "css-orientation-lock": { enabled: true }, ...off }, resultTypes: ["violations"], elementRef: true });
    const wcag = (v: Rule): boolean => v.tags.some((t) => tags.includes(t));
    const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host || null);
    const top = (x: number, y: number): Element | null => {
      let e = document.elementFromPoint(x, y);
      for (let d = e?.shadowRoot?.elementFromPoint(x, y); d && d !== e; d = d.shadowRoot?.elementFromPoint(x, y)) e = d;
      return e;
    };
    /** Hộp chỉ cuộn được bằng mã (`overflow: hidden`): ngón tay không kéo được nó. Của trang thì xét html, rồi tới body khi html để mặc định. */
    const stuck = (a: Element, axis: "overflowX" | "overflowY"): boolean => {
      const own = getComputedStyle(a)[axis];
      const v = a !== document.scrollingElement ? own : getComputedStyle(document.documentElement)[axis] === "visible" ? getComputedStyle(document.body)[axis] : getComputedStyle(document.documentElement)[axis];
      return v === "hidden" || v === "clip";
    };
    /** Các điểm của một vòng tròn 24 px (nút tròn, nút bo góc không có gì ở góc hộp). */
    const DISC = [[0, 0], [-11, 0], [11, 0], [0, -11], [0, 11], [-8, -8], [8, -8], [-8, 8], [8, 8]] as const;
    const EDGES = ["center", "start", "end"] as const;
    /** Có chỗ cuộn nào mà cả vòng 24 px giữa nút bấm trúng nút không: giữa màn trước, rồi các mép (cột dính, thẻ nổi đè đúng giữa màn). Trả mọi hộp cuộn về chỗ cũ. */
    const clears = (el: Element): boolean => {
      const was: Array<[Element, number, number]> = [];
      for (let a = up(el); a; a = up(a)) was.push([a, a.scrollLeft, a.scrollTop]);
      const spot = (): boolean => EDGES.some((block) => EDGES.some((inline) => {
        el.scrollIntoView({ block, inline, behavior: "instant" });
        // scrollIntoView kéo cả hộp khoá cuộn: trả chúng về trước khi nhìn, không thì nút không ai với tới cũng thành bấm được (27/12/2026).
        for (const [a, left, y] of was) a.scrollTo({ left: stuck(a, "overflowX") ? left : a.scrollLeft, top: stuck(a, "overflowY") ? y : a.scrollTop, behavior: "instant" });
        const b = el.getBoundingClientRect();
        return DISC.every(([dx, dy]) => {
          for (let a = top(b.left + b.width / 2 + dx, b.top + b.height / 2 + dy); a; a = up(a)) if (a === el) return true;
          return false;
        });
      }));
      let free = spot();
      if (!free) {
        // Đầu trang dính, thanh đáy và một thẻ nổi ở giữa che cả ba chỗ đó: hỏi nốt ở quãng giữa chúng.
        const style = el.getAttribute("style");
        (el as HTMLElement).style.scrollMargin = "25vh 25vw";
        free = spot();
        if (style === null) el.removeAttribute("style");
        else el.setAttribute("style", style);
      }
      for (const [a, left, y] of was) a.scrollTo({ left, top: y, behavior: "instant" });
      return free;
    };
    const target = res.violations.find((v) => v.id === "target-size");
    if (target) target.nodes = target.nodes.filter((n) => !(n.element && n.any.some((c) => c.data?.messageKey === "partiallyObscured") && clears(n.element)));
    // Luật ném lỗi giữa chừng: axe ghi vào `incomplete` kèm `error`, cạnh những chỗ nó chỉ không chắc.
    const failed = (v: Rule): string | undefined => v.error?.message ?? v.nodes.flatMap((n) => n.none).find((c) => c.id === "error-occurred")?.data?.message;
    return {
      violations: res.violations.filter((v) => v.nodes.length).map((v) => ({
        id: v.id,
        impact: v.impact ?? "minor",
        help: v.help,
        wcag: wcag(v),
        nodes: v.nodes.slice(0, 4).map((n) => `${JSON.stringify(n.target).slice(1, -1).replace(/"/g, "")}${n.any[0] ? `: ${n.any[0].message}` : ""}`),
      })),
      crashed: res.incomplete.flatMap((v) => {
        const error = failed(v);
        return error === undefined ? [] : [{ id: v.id, wcag: wcag(v), error: error.split("\n")[0]! }];
      }),
    };
  }, AXE_TAGS);
}

/** Phép đo motion đọc các hiệu ứng còn chạy sau ngần này kể từ lúc trang (hoặc thao tác cuối) đã yên. */
const MOTION_SETTLE_MS = 700;

/** Lượt máy chạm ở một khổ: những phép đo cần nó. */
interface TouchJob {
  size: Size;
  /** Thẻ meta viewport và hướng màn trong manifest: một lần mỗi tệp. */
  viewport: boolean;
  /** Đích chạm nhỏ nhất, 0: không đo. */
  touch: number;
  /** Tai thỏ, thanh home: chỉ ở khổ điện thoại, chỉ Chromium. */
  safe: boolean;
}

/** Những phép đo một lượt máy chạm nợ, kèm lần vẽ của mỗi phép. */
function touchOwed(t: TouchJob): Array<[CheckId, string]> {
  const at = `mobile/${t.size.w}`;
  return [
    ...(t.viewport ? ([["viewport", at], ["orientation", at]] as Array<[CheckId, string]>) : []),
    ...(t.touch ? ([["touch", `touch/${t.size.w}`]] as Array<[CheckId, string]>) : []),
    ...(t.safe ? ([["safe-inset", at]] as Array<[CheckId, string]>) : []),
  ];
}

/** Một lượt nạp phụ: nợ những phép đo nào, và cách chạy. */
interface Extra {
  owed: Array<[CheckId, string]>;
  run: () => Promise<void>;
}

/**
 * Mở trang như máy chạm thật rồi đo mọi thứ chỉ thấy ở đó: `viewport`, `touch`, `orientation` (manifest), `safe-inset`.
 *
 * - `isMobile`: trình duyệt đọc thẻ meta viewport. Các lượt render khác chỉ đặt bề rộng cửa sổ, nên trang thiếu thẻ vẫn dàn ở 390px và qua
 *   cổng, trong khi điện thoại dàn ở 980px rồi thu cả trang cho vừa màn (chữ 16px còn 6,4px). Thiếu thẻ này là nguyên nhân gốc đứng đầu
 *   ở trang do AI sinh (46%, WebCompat 2026, docs/nguon.md c38).
 * - `hasTouch`: `(any-pointer: coarse)` đúng như máy chạm. Chạy ở khổ điện thoại và khổ máy tính bảng có đo; cửa sổ rộng hơn 1024 không đo,
 *   laptop thường dùng chuột.
 *
 * Chạy cho mọi `--query` và mọi trạng thái (22/12/2026): nút đóng 28px trong ngăn kéo chỉ có sau một lần bấm. Một lần nạp cho cả bốn phép.
 * Thứ tự: thẻ viewport (trước thao tác), thao tác, đích chạm, manifest, rồi tai thỏ (xoay máy, nên cuối cùng).
 */
async function touchPass(browser: Browser, url: string, t: TouchJob, actions: StepAction[] | undefined, r: PageReport): Promise<void> {
  const { w: width, h: height } = t.size;
  const at = `mobile/${width}`;
  // Phép đo lượt này còn nợ: xong cái nào gạch cái đó; hỏng giữa chừng thì phần còn lại là chỗ chưa đo.
  const owed = new Map(touchOwed(t));
  const paid = (c: CheckId): void => {
    owed.delete(c);
    r.done.add(c);
  };
  try {
    await withPage(browser, url, { viewport: { width, height }, isMobile: true, hasTouch: true }, r.deps, async (x) => {
      const { ctx, page, errs } = x;
      try {
        const v = await page.evaluate(() => {
          const metas = Array.from(document.querySelectorAll('meta[name="viewport" i]'));
          const text = Array.from(document.querySelectorAll("p, li, td, dd, label, span")).find((e) => (e.textContent ?? "").trim().length > 20);
          return {
            layout: document.documentElement.clientWidth,
            meta: metas.length ? (metas[metas.length - 1]!.getAttribute("content") ?? "") : null,
            fontSize: parseFloat(getComputedStyle(text ?? document.body).fontSize),
          };
        });
        if (t.viewport) {
          if (v.layout > width + 1) {
            const shown = (v.fontSize * (width / v.layout)).toFixed(1);
            const why = v.meta === null ? 'no <meta name="viewport">' : `<meta name="viewport" content="${v.meta}">`;
            add(r, "hard", "viewport", "<head>",
              `${why}: on a phone the page lays out ${v.layout}px wide and is shrunk to fit ${width}px (${Math.round((width / v.layout) * 100)}%), so ${v.fontSize}px body text shows at ${shown}px. Use <meta name="viewport" content="width=device-width, initial-scale=1">`,
              at);
          }
          paid("viewport");
        }
        const err = actions && (await act(x, actions));
        if (err) throw new Error(`the steps failed on a touch screen: ${err}`);
        if (t.touch) {
          await page.evaluate(settleAnimations, ENTRANCE_MS);
          // Cả khung con: nút trong iframe nhúng cũng là thứ ngón tay phải trúng.
          const small = (await page.evaluate(probeTouch, t.touch)).small;
          for (const frame of page.frames().slice(1)) small.push(...((await frame.evaluate(probeTouch, t.touch).catch(() => undefined))?.small ?? []));
          hits(r, "soft", "touch", small.map((x) => ({ where: x.where, value: touchFinding(x, t.touch) })), "", `touch/${width}`);
          paid("touch");
        }
        if (t.viewport) {
          // Tải manifest ngoài trang: CSP `connect-src` của trang không chặn được.
          const href = await page.evaluate(manifestHref);
          const res = href && /^https?:/.test(href) ? await ctx.request.get(href, { timeout: 10_000 }).catch(() => undefined) : undefined;
          const body = res?.ok() ? await res.body() : undefined;
          // Yêu cầu ngoài trang không phát sự kiện "response": ghi tay vào sổ phụ thuộc, không thì sửa manifest vẫn trúng đệm (25/11/2026).
          if (href) addDep(r.deps, href, Promise.resolve(body ? sha(body) : res ? "missing" : "unreadable"));
          const locked = body ? lockedOrientation(body.toString("utf8")) : undefined;
          if (locked) add(r, "soft", "orientation", "manifest", `"orientation": "${locked}" locks the installed app to one direction (WCAG 1.3.4): drop it, or use "any"`, at);
          paid("orientation");
        }
        if (t.safe) {
          if (coversNotch(v.meta)) for (const h of await safeInsetPass(ctx, page, width, height)) add(r, "soft", "safe-inset", h.where, h.detail, h.at);
          paid("safe-inset");
        }
      } finally {
        onlyHere(r, errs, "on a touch phone", at);
      }
    });
  } catch (e) {
    // Lượt chính có nội dung mà máy chạm mở ra trang trắng: người dùng điện thoại gặp đúng như vậy.
    if (e instanceof BlankPageError) add(r, "hard", "render", "page", `nothing visible on a touch phone (${width}x${height}, isMobile), also ${LATE_MS / 1000} s after the network went idle`, at);
    gap(r, [...owed], (e as Error).message.split("\n")[0]!);
  }
}

/**
 * Lỗi script chưa bắt chỉ có ở một lần nạp phụ (giảm chuyển động, máy chạm): nhóm người dùng đó gặp thật mà lượt chính không thấy
 * (22/12/2026). Lỗi đã báo ở lượt chính thì thôi (so không kể con số); mất mạng giữa lượt không phải lỗi của trang.
 */
function onlyHere(r: PageReport, errs: string[], when: string, at: string): void {
  const plain = (e: string): string => e.slice(0, 200).replace(/\d+/g, "#");
  const known = new Set([...r.findings.values()].filter((f) => f.check === "errors").map((f) => plain(f.detail)));
  for (const e of new Set(errs)) {
    if (!e.startsWith("uncaught ") || known.has(plain(e)) || /failed to fetch|networkerror|load failed/i.test(e)) continue;
    add(r, "hard", "errors", "page", `${when}: ${e}`.slice(0, 200), at);
  }
}

/**
 * Tệp không tải được và lỗi script tới trước tới sau là do mạng nhanh chậm: in theo thứ tự tới thì cùng một trang cho hai bảng khác nhau (CI đỏ
 * 31/12/2026). Tệp hỏng đứng trước vì hay là nguyên nhân; lỗi script giữ thứ tự lúc ném, vì lỗi sau thường do lỗi đầu mà ra.
 */
function inOrder(errs: string[]): string[] {
  const all = [...new Set(errs)];
  const thrown = (e: string): boolean => e.startsWith("uncaught ");
  return [...all.filter((e) => !thrown(e)).sort(), ...all.filter(thrown)];
}

/** Ghi phát hiện mềm của các mô-đun đo phụ. */
function addSoft(r: PageReport, list: Array<{ check: string; where: string; detail: string }>, render: string): void {
  for (const f of list) add(r, "soft", f.check, f.where, f.detail, render);
}
const addResize = (r: PageReport, list: ResizeFinding[], render: string): void => addSoft(r, list, render);

/** Trang đăng ký service worker: mở một trang riêng rồi ngắt mạng (phép đo `offline`), để yêu cầu hỏng không lẫn vào sổ lỗi chính. */
function checkOffline(browser: Browser, url: string, size: Size, r: PageReport, render: string): Promise<void> {
  return withPage(browser, url, { viewport: { width: size.w, height: size.h } }, r.deps, async ({ page, docs }) => {
    // Phép đo này tự nạp lại trang.
    docs.hold();
    addSoft(r, await offlinePass(page), render);
  });
}

/** Ảnh đánh số (K9): khung và số của các phát hiện thấy được ở lượt render này, để sửa đúng chỗ mà không phải dò nhãn. */
async function markedShot(page: Page, r: PageReport, render: string, shotsDir: string | undefined): Promise<void> {
  if (!shotsDir) return;
  const list = [...r.findings.values()].filter((f) => f.renders.has(render)).map((f) => ({ f, label: labelOf(f) })).filter((x): x is { f: Finding; label: string } => !!x.label);
  if (!list.length) return;
  const places = await page.evaluate(locateLabels, [...new Set(list.map((x) => x.label))]);
  const marks = places.map((p, i) => ({ n: i + 1, x: p.x, y: p.y, w: p.w, h: p.h, hard: list.some((x) => x.label === p.label && x.f.gate === "hard") }));
  if (!marks.length) return;
  try {
    await page.evaluate(drawMarks, marks);
    const name = `marked-${render.replace("/", "-")}.png`;
    noteCut(r, await shootPage(page, join(shotsDir, name), name));
    r.shots++;
    const ids = places.map((p, i) => `${i + 1} ${[...new Set(list.filter((x) => x.label === p.label).map((x) => findingId({ page: r.target, check: x.f.check, where: x.f.where, detail: x.f.detail })))].join("+")}`);
    r.notes.push(`marked-${render.replace("/", "-")}.png: ${ids.slice(0, 20).join(", ")}${ids.length > 20 ? ", …" : ""}`);
  } finally {
    await page.evaluate(clearMarks);
  }
}

/**
 * Ghi phép đo chưa cho kết quả, mỗi phép kèm lần vẽ của nó (như cột `renders`), và một ghi chú nói vì sao. Bảng, dòng `status`, so với lượt
 * trước và `--recheck` đọc sổ này, nên chưa đo không bao giờ thành "ok" hay "fixed". `say`: cả câu ghi chú khi muốn viết khác mẫu.
 */
function gap(r: PageReport, list: Array<[CheckId, string]>, why: string, say?: string): void {
  if (!list.length) return;
  for (const [check, render] of list) r.gaps.push({ check, render });
  const note = say ?? `${[...new Set(list.map(([c]) => c))].join(", ")}: not measured (${why})`;
  if (!r.notes.includes(note)) r.notes.push(note);
}

const MANY_LINES = "too many lines of text cross each other to look at every one";

/**
 * Thao tác của một trạng thái: được phép mở trang khác; xong thì trang lại phải đứng yên. `still`: bỏ các hẹn giờ dài của trang (hold.ts).
 * `verdict`: cú bấm cuối có làm trang đổi gì không (answer.ts); chỉ hỏi ở lượt chính, các lượt phụ chạy lại đúng thao tác đã qua lượt đó.
 */
async function act(x: { page: Page; net: NetWatch; docs: DocWatch; held?: View }, actions: StepAction[], watch?: ActionWatch[], still = true, verdict?: ReturnType<typeof answerWatch>["verdict"]): Promise<string | undefined> {
  x.docs.hold();
  // `verdict` hỏi trước khi bỏ hẹn giờ của trang: trang chỉ trả lời sau một hẹn giờ dài thì không phải là không trả lời.
  const err = (await runActions(x.page, actions, x.net, watch)) ?? (await verdict?.(x.page, x.net));
  if (still) x.held = await holdState(x.page, x.net);
  x.docs.guard();
  return err;
}

/** Trang đã tự sang đâu. Trên máy nhanh, lỗi "context was destroyed" tới trước cả sự kiện chuyển trang (CI, 22/12/2026): đợi sự kiện một nhịp. */
async function movedTo(e: unknown, moved: () => Moved | undefined): Promise<Moved | undefined> {
  if (e && leftPage(e)) for (let i = 0; i < 20 && !moved(); i++) await new Promise((k) => setTimeout(k, 50));
  return moved();
}

/** Một phép đo phụ hỏng (CDP, trang tự điều hướng) thì ghi chỗ chưa đo, không làm hỏng cả lượt kiểm. `at`: lần vẽ, như cột `renders`. */
async function optional(r: PageReport, checks: CheckId | CheckId[], at: string | string[], fn: () => Promise<void>): Promise<void> {
  const list = [checks].flat();
  try {
    await fn();
    for (const c of list) r.done.add(c);
  } catch (e) {
    // Trang vừa tự chuyển đi: đo lại cả trang (runJob). Chuyển muộn thì phần đã đo vẫn là của trang này, chỉ phần còn lại chưa đo.
    if (r.moved && r.moved.after <= EARLY_MOVE_MS) throw e;
    gap(r, list.flatMap((c) => [at].flat().map((a): [CheckId, string] => [c, a])), r.moved ? `the page went to ${shortUrl(r.moved.to)} by itself` : (e as Error).message.split("\n")[0]!);
  }
}

/** Mỗi trang một ghi chú ảnh bị cắt là đủ: các khổ khác cắt vì cùng lý do. */
function noteCut(r: PageReport, note: string | undefined): void {
  if (note && !r.notes.some((n) => n.includes(" shows only the top left "))) r.notes.push(note);
}

/**
 * Ảnh cho người xem không phải phép đo: hỏng (hết bộ nhớ, đĩa đầy, hết giờ) thì nói ra, không đệm lượt này và giữ mọi kết quả đã đo. Trang vừa
 * chuyển đi hay trình duyệt đã đóng thì không phải lỗi của ảnh: ném tiếp cho chỗ xử lý chung.
 */
async function savedShot(page: Page, r: PageReport, dir: string, name: string, shoot: (path: string) => Promise<string | undefined | void>): Promise<void> {
  const path = join(dir, name);
  try {
    noteCut(r, (await shoot(path)) ?? undefined);
    r.shots++;
  } catch (e) {
    if (r.moved || leftPage(e) || page.isClosed() || !page.context().browser()?.isConnected()) throw e;
    r.noCache = true;
    r.notes.push(`${name} not taken (${(e as Error).message.split("\n")[0]})`);
    try {
      rmSync(path, { force: true }); // ảnh của lượt trước không được nằm lại như ảnh của lượt này
    } catch {
      /* chỗ đó không phải tệp */
    }
  }
}

/** Ảnh đánh số không phải phép đo: hỏng thì nói ra và không đệm lượt này (ảnh thiếu), không tính là chưa đo. */
async function numberedShot(page: Page, r: PageReport, render: string, shotsDir: string | undefined): Promise<void> {
  try {
    await markedShot(page, r, render, shotsDir);
  } catch (e) {
    r.noCache = true;
    r.notes.push(`numbered screenshot not taken (${(e as Error).message.split("\n")[0]})`);
  }
}

/** Đọc sổ tự phát tiếng và xin quyền ở mọi khung, muộn nhất có thể trước khi trang bị nạp lại. */
async function onloadPass(page: Page, r: PageReport, render: string): Promise<void> {
  for (const [i, frame] of page.frames().entries()) {
    // Khung con khác nguồn có thể từ chối; khung chính hỏng thì là chưa đo.
    const calls = i ? await frame.evaluate(readOnload).catch(() => []) : await frame.evaluate(readOnload);
    for (const c of calls) {
      const f = onloadFinding(c);
      add(r, "soft", f.check, f.where, f.detail, render);
    }
  }
}

interface PageOpts {
  /** Lần nạp kiểu điện thoại sẽ đo thật vùng tai thỏ (safe-inset): phép đoán safe-area của `css` không chạy. */
  safeMeasured?: boolean;
  /** Trạng thái sau thao tác: ở bề rộng `w`, ảnh mờ tính cho mật độ `dpr` từ srcset (không nạp lại trang). */
  densityState?: Array<{ w: number; dpr: number }>;
  viewports: number[];
  schemes: string[];
  shotsDir?: string;
  focusStops: number;
  axeSource: string;
  state?: StepState;
  standalone?: string;
  copy?: CopyRules;
  /** Nạp lại trang cho mỗi khổ và chế độ màu (cách cũ), không đổi tại chỗ. */
  fresh?: boolean;
  /** Chiều cao của từng bề rộng trong `viewports`. */
  heights: Record<number, number>;
  /** Cận dưới của khổ quét: khi --recheck chỉ đo khổ rộng nhất thì vẫn quét từ khổ hẹp nhất của lượt trước. */
  sweepFrom?: number;
  /** Khổ trung gian (--sweep): tràn ngang, chữ bị che, phần dính, và độ dài dòng ở màn rộng. */
  sweep?: Size[];
}
const vhOf = (opts: PageOpts, vw: number): number => opts.heights[vw] ?? heightFor(vw);

/** Trang không mở được (sai URL, máy chủ dev chưa chạy, HTTP ≥ 400): lỗi của riêng trang đó, không của cả lượt kiểm. */
export class PageLoadError extends Error {}

interface Loaded {
  ctx: BrowserContext;
  page: Page;
  net: NetWatch;
  docs: DocWatch;
  /** Lỗi script, script/stylesheet không tải được, tích luỹ suốt đời trang. */
  errs: string[];
  /** Hết LATE_MS mà trang vẫn không hiện gì. */
  blank: boolean;
  /** Màn được đo, khi trạng thái có hẹn giờ đáng lẽ chạy ngay sau đó (hold.ts). */
  held?: View;
}

/**
 * Mở một trang ở khổ và chế độ màu cho trước, đợi yên và đợi nội dung đến muộn. Ném PageLoadError nếu không mở được. `side`: lần nạp phụ, cho
 * người dùng đã bật giảm chuyển động hay để hẹn giờ của trang chạy.
 */
async function openPage(browser: Browser, url: string, label: string, vw: number, vh: number, scheme: string, r: PageReport, side?: "reduced" | "timers"): Promise<Loaded> {
  const ctx = await browser.newContext({
    viewport: { width: vw, height: vh },
    colorScheme: scheme as "light" | "dark",
    reducedMotion: side === "reduced" ? "reduce" : "no-preference",
  });
  try {
    const page = await ctx.newPage();
    const net = watchNetwork(page);
    // Lần nạp phụ tự ghi chỗ chưa đo của nó, không kéo theo cả trang.
    const docs = watchDocs(page, (m) => void (side || (r.moved ??= m)));
    watchDeps(page, r.deps);
    await page.addInitScript(installVitals);
    await installHold(page);
    await page.addInitScript(installSchemeWatch);
    await page.addInitScript(installOnload);
    // Lỗi người dùng gặp ngay khi mở: script ném lỗi, script/stylesheet không tải được (thường là nguyên nhân
    // của trang trắng). Bỏ ERR_ABORTED (yêu cầu bị huỷ khi trang tự điều hướng), bỏ console.error (favicon 404…).
    const errs: string[] = [];
    page.on("pageerror", (e) => errs.push(uncaught(e)));
    page.on("response", (s) => {
      const t = s.request().resourceType();
      // Trang nguồn của Vite trỏ thẳng vào mã TypeScript, JSX: trình duyệt từ chối chạy mà không có lỗi nào để đọc, trang chỉ trắng.
      if (t === "script" && s.ok() && /\/octet-stream/.test(s.headers()["content-type"] ?? "") && /\.(?:[cm]?tsx?|jsx|vue|svelte)$/i.test(new URL(s.url()).pathname)) {
        errs.push(`script is source code a browser cannot run: ${shortUrl(s.url())}. Check the built page (npm run build, then dist/index.html) or the dev server's URL`);
      }
      if ((t === "script" || t === "stylesheet") && s.status() >= 400) errs.push(`${t} failed to load: ${shortUrl(s.url())} (HTTP ${s.status()})`);
    });
    page.on("requestfailed", (q) => {
      const t = q.resourceType();
      const why = q.failure()?.errorText ?? "";
      if ((t === "script" || t === "stylesheet") && !/ERR_ABORTED/.test(why)) errs.push(`${t} failed to load: ${shortUrl(q.url())} (${why})`);
    });
    let resp;
    try {
      resp = await openUrl(page, url);
    } catch (e) {
      throw new PageLoadError(`${label}: ${(e as Error).message.split("\n")[0]}`);
    }
    if (resp && resp.status() >= 400) throw new PageLoadError(`${label}: HTTP ${resp.status()}`);
    // Font xong, không còn yêu cầu mạng dở, hai khung hình: thay cho networkidle (im đủ 500 ms) + 300 ms cố định,
    // vốn chiếm 0,8 s trong mỗi 1,05 s của một lượt render (đo 14/11/2026). Xem src/settle.ts.
    const { capped, late } = await landed(page, net, docs, url);
    const other = !sameAddress(docs.at(), url);
    if (other && !r.notes.some((n) => n.startsWith("the page went to"))) {
      r.notes.push(`the page went to ${shortUrl(docs.at())} by itself: that page was measured under this name`);
    }
    if (!side && !r.landed) {
      // Ứng dụng một trang chuyển người chưa đăng nhập bằng history.replaceState: không có tài liệu mới, chỉ địa chỉ đổi.
      const at = page.url();
      const signIn = signInInstead(url, at, await page.locator("input[type=password]:visible").count().then((n) => n > 0, () => false));
      if (other || signIn) r.landed = { to: shortUrl(signIn ? at : docs.at()), signIn };
    }
    if (capped && !r.notes.some((n) => n.startsWith("network still busy"))) {
      r.notes.push(`network still busy ${QUIET_CAP_MS / 1000} s after load (a stream or long polling?): measured anyway`);
    }
    if (late > 0 && !r.notes.some((n) => n.startsWith("content appeared"))) {
      r.notes.push(`content appeared ${late} ms after the network went idle: measured after it appeared`);
    }
    if (side !== "reduced" && late >= 0) await showScrolled(page, net);
    return { ctx, page, net, docs, errs, blank: late < 0 };
  } catch (e) {
    await ctx.close().catch(() => undefined);
    throw e;
  }
}

/** Đổi khổ và chế độ màu ngay trên trang đang mở (P7), về đầu trang, đợi bố cục mới. */
async function switchTo(L: Loaded, vw: number, vh: number, scheme: string): Promise<void> {
  await L.page.setViewportSize({ width: vw, height: vh });
  await L.page.emulateMedia({ colorScheme: scheme as "light" | "dark" });
  await L.page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
  await settleAfterChange(L.page, L.net);
  await showScrolled(L.page, L.net);
}

/** Mọi phép đo của một lượt render (một khổ, một chế độ màu) trên trang đã yên và đã tới trạng thái cần đo. */
async function measureRender(
  browser: Browser,
  L: Loaded,
  vw: number,
  scheme: string,
  opts: PageOpts,
  r: PageReport,
  at: { first: boolean; widest: boolean; actions: boolean },
): Promise<void> {
  const { page } = L;
  const render = `${scheme}/${vw}`;
  // Cỡ chữ tính cả hệ số co của transform: đo giữa hiệu ứng mở scale(.95) → 1 sẽ báo nhầm chữ nhỏ.
  // Chờ tới ENTRANCE_MS: trước kia 0,8 s chờ cố định cộng 600 ms ở đây cho hiệu ứng vào trang khoảng 1,4 s để
  // xong; bỏ chờ cố định mà giữ 600 ms thì hiệu ứng mở 1,1 s bị đo giữa chừng (fixture co-gian.html, 15/11/2026).
  // Trang không có hiệu ứng có hồi kết thì không mất thêm gì.
  await page.evaluate(settleAnimations, ENTRANCE_MS);
  const p = await page.evaluate(probePage);

  // Trang trắng: không có gì để trượt nên mọi phép đo khác "đạt". Phải là lỗi cứng.
  const vis = await page.evaluate(probeVisible);
  const undef = vis.undefinedTags.join(", ");
  const unreg = vis.unregisteredTags.join(", ");
  if (!vis.text && !vis.media) {
    const all = [...vis.undefinedTags, ...vis.unregisteredTags].join(", ");
    add(r, "hard", "render", "page", `nothing visible: no text, image or graphic, also ${LATE_MS / 1000} s after the network went idle${all ? `; custom elements never defined: ${all}` : ""}`, render);
  } else {
    if (undef) add(r, "soft", "render", "page", `custom element never defined (its script failed or has not loaded): ${undef}`, render);
    if (unreg && !r.notes.some((n) => n.startsWith("not registered"))) {
      r.notes.push(`not registered as custom elements (fine for app roots and styling tags; a missing host-app component otherwise): ${unreg}`);
    }
    r.seen.add(render);
  }
  // Có phần đo ở mọi lần vẽ, nên một phần khác của chúng hỏng (mật độ, dán, manifest) chỉ là thiếu một khổ.
  // Bốn phép đầu còn có ở lượt quét: quét bị bỏ thì chỉ thiếu khổ quét, không phải cả trang chưa đo.
  for (const c of ["overflow", "text-covered", "measure", ...(at.actions ? [] : ["sticky" as const]), "css", "orientation"] as const) r.done.add(c);
  for (const e of inOrder(L.errs)) add(r, "hard", "errors", "page", e.slice(0, 200), render);

  if (p.scrollW > p.clientW + 1) add(r, "hard", "overflow", `${vw}px`, `page is ${p.scrollW}px wide, viewport ${p.clientW}px`, render);
  // Mọi khổ đều đo đủ. Trước 15/11/2026 khổ 320 chỉ đo tràn ngang, nên khối hero hiện "Camer", "23/2" ở đó mà cổng
  // vẫn đạt; khổ hẹp nhất là nơi bố cục gãy trước tiên.
  if (p.shadowRoots && !r.notes.some((n) => n.startsWith("shadow"))) r.notes.push(`shadow roots measured: ${p.shadowRoots}`);
  hits(r, "hard", "text-min", p.textMin, "font-size", render);
  hits(r, "soft", "body-size", p.bodySmall, "body text", render);
  hits(r, "soft", "body-lh", p.bodyTight, "line-height", render);
  hits(r, "soft", "measure", p.measure, "line length", render, 3);
  hits(r, "soft", "font", p.fontFallback, "web font not loaded:", render, 3);
  hits(r, "soft", "inner-scroll", p.innerScroll, "horizontal scroll hides content:", render, 3);
  hits(r, "soft", "text-clip", p.textClip, "text cut off", render);
  hits(r, "soft", "word-break", p.wordBreak, "", render, 4);
  hits(r, "soft", "text-covered", await coveredHits(page), "text", render);
  hits(r, "hard", "text-covered", await clashHits(page, () => gap(r, [["text-covered", render]], MANY_LINES)), "", render);
  // Chỉ ở trạng thái đầu: menu vừa mở trong đầu trang dính cao hơn 30% màn là chuyện thường, người dùng đóng lại được
  // (dau-trang #menu bị báo nhầm, 24/11/2026).
  if (!at.actions) {
    const stuck = stickyFinding(await page.evaluate(probeSticky), vw, vhOf(opts, vw));
    if (stuck) add(r, "soft", "sticky", `${vw}x${vhOf(opts, vw)}`, stuck, render);
  }
  for (const h of await page.evaluate(probeCss, opts.safeMeasured ? ["safe-area"] : [])) add(r, "soft", "css", h.where, h.detail, render);
  // Bố cục không đổi theo chế độ màu nên một chế độ là đủ: màn 4K trở lên có phóng theo không, hộp thoại đang mở có vừa không.
  if (at.first) {
    const vh = vhOf(opts, vw);
    await screenScale(page, r, vw, vh, render);
    for (const d of await page.evaluate(probeDialogFit)) add(r, "soft", "dialog-fit", d.where, `${d.detail} (${vw}x${vh})`, render);
    for (const g of (await page.evaluate(probeLabelGap)).slice(0, 4)) add(r, "soft", "label-gap", g.where, g.detail, render);
    const many = primaryFinding(await page.evaluate(probePrimaries));
    if (many) add(r, "soft", "primary-count", "page", many, render);
    // Lựa chọn đã lưu và lựa chọn vừa bấm không phải mặc định: chỉ hỏi lúc trang vừa mở.
    if (at.widest && !at.actions) for (const c of await page.evaluate(probeConsent)) add(r, "soft", "consent-default", c.where, c.detail, render);
  }
  if (p.visibleFields > 12) add(r, "soft", "long-form", "page", `${p.visibleFields} fields on one screen: split into named steps or tuck advanced options away`, render);
  // Ô gõ chữ có chữ nhỏ: chỉ điện thoại phóng to khi chạm (iOS), nên chỉ đo ở khổ điện thoại.
  if (vw <= PHONE_MAX) {
    const zoom = p.typingFields.flatMap((f) => {
      const msg = inputZoomFinding(f);
      return msg ? [{ where: f.where, value: msg }] : [];
    });
    hits(r, "soft", "input-zoom", zoom, "", render);
  }
  hits(r, "soft", "guide", p.vagueNext, "button does not say where it goes, name the next step:", render, 3);
  hits(r, "soft", "guide", p.emptyDeadEnd, "empty state with no next action:", render, 3);
  // Tour mở bằng tay (bấm "Hướng dẫn") là được; chỉ tour tự bật lúc mở trang mới bị nhắc.
  if (!at.actions) hits(r, "soft", "guide", p.tour, "up-front tour, teach in context instead:", render, 1);
  if (p.vietnamese) {
    // Mềm từ 24/11/2026 (chủ quyết): thứ phải chặn là dấu bị cắt, `text-clip` đã đo đúng thứ đó.
    hits(r, "soft", "heading-lh", p.headingTight, "line-height", render);
    if (!/^vi\b/i.test(p.lang)) add(r, "hard", "lang", "<html>", `Vietnamese text but lang="${p.lang}"`, render);
  }
  // axe chạy ở mọi khổ và mọi chế độ: tương phản bản tối hay hỏng nhất.
  const axe = await axeRun(page, opts.axeSource);
  for (const c of axe.crashed) {
    r.gaps.push({ check: c.id === "css-orientation-lock" ? "orientation" : c.wcag ? "axe" : "axe-bp", render, where: c.id });
    const note = `axe rule ${c.id}: not measured, it crashed on this page (${c.error.slice(0, 120)})`;
    if (!r.notes.includes(note)) r.notes.push(note);
  }
  for (const v of axe.violations) {
    // Luật thử nghiệm của axe (K16, 24/11/2026): mềm, gộp vào `orientation` cùng phần manifest.
    if (v.id === "css-orientation-lock") {
      for (const n of v.nodes) add(r, "soft", "orientation", v.id, `CSS locks the page to one direction (WCAG 1.3.4): ${n}`.slice(0, 220), render);
      continue;
    }
    if (!v.wcag) {
      for (const n of v.nodes) add(r, "soft", "axe-bp", v.id, n.slice(0, 220), render);
      continue;
    }
    const gate: Gate = v.impact === "serious" || v.impact === "critical" ? "hard" : "soft";
    for (const n of v.nodes) add(r, gate, "axe", `${v.id}`, n.slice(0, 220), render);
  }
  // Kính (backdrop-filter): tính ca xấu nhất của nền nên không cần chụp, rẻ. Mọi khổ: thanh tab đáy chỉ có ở điện thoại.
  await optional(r, "glass", render, async () => {
    for (const g of (await glassPass(page)).slice(0, 4)) add(r, "soft", "glass", g.where, g.detail, render);
  });
  // Chữ trên ảnh, gradient, hoạ tiết: chỗ axe trả incomplete. Mỗi chế độ màu, khổ rộng nhất.
  if (at.widest) {
    await optional(r, "contrast-px", render, async () => {
      const left = (n: number, of: number): void => {
        r.notes.push(`contrast-px: ${n} of ${of} blocks of text over images or gradients not measured (${render}: at most ${PX_BLOCKS} blocks and ${PX_VIEWS} scroll stops)`);
      };
      addSoft(r, await pixelContrastPass(page, left), render);
    });
    if (!at.actions) await optional(r, "contrast-more", render, async () => addSoft(r, await contrastMorePass(page, opts.axeSource), render));
    if (at.first) await optional(r, "keyboard", render, async () => {
      for (const f of await keyboardPass(page)) add(r, f.sure ? "hard" : "soft", f.check, f.where, f.detail, render);
    });
  }
  // WCAG 2.2.2: chuyển động tự chạy quá 5 giây không có nút dừng. Một lần, ở trạng thái đầu (N4, 19/11/2026).
  if (at.first && at.widest && !at.actions) hits(r, "soft", "pause", await page.evaluate(probePause), "", render, 4);
  if (opts.shotsDir) {
    const name = `${scheme}-${vw}.png`;
    await savedShot(page, r, opts.shotsDir, name, (path) => shootPage(page, path, name));
  }
  // Vitals: một lần (chế độ đầu, khổ rộng nhất), ở lần nạp đầu, trước khi bấm phím nào.
  if (at.first && at.widest && !at.actions) {
    const v = await page.evaluate(() => (window as unknown as { __dk: { lcp: number; cls: number } }).__dk);
    if (v.lcp > 2500) add(r, "soft", "lcp", "page", `LCP ${Math.round(v.lcp)} ms > 2500`, render);
    if (v.cls > 0.1) add(r, "soft", "cls", "page", `CLS ${v.cls.toFixed(3)} > 0.1`, render);
    r.notes.push(`lab vitals: LCP ${Math.round(v.lcp)} ms, CLS ${v.cls.toFixed(3)} (local load; field p75 decides)`);
  }
  // Chữ trên trang và dữ kiện tự điền: một lần mỗi trang/trạng thái (chữ không đổi theo khổ hay chế độ màu).
  // Trạng thái sau thao tác cũng chấm, vì thông báo lỗi, hộp thoại mới hiện chữ ở đó.
  if (at.first && at.widest && opts.copy) {
    const c = await page.evaluate(probeCopy, opts.copy);
    hits(r, "soft", "copy", c.copy, "", render, 20);
    r.assumed.push(...c.assumed);
  }
  // Ngôn ngữ từng phần và chữ dựng sẵn: như trên, một lần mỗi trang và trạng thái.
  if (at.first && at.widest) {
    const lp = await page.evaluate(probeLangParts);
    hits(r, "soft", "nfc", lp.nfc, "letters typed as letter + combining mark (normalize to NFC):", render, 4);
    hits(r, "soft", "lang-part", lp.han, "", render, 4);
    hits(r, "soft", "lang-part", lp.english, "", render, 4);
    hits(r, "soft", "font-unit", (await page.evaluate(probeFontUnit)).map((h) => ({ ...h, value: `${fontUnitWhy(h.value)} ${h.value}` })), "", render, 4);
  }
  // Ảnh mờ ở trạng thái sau thao tác (hộp thoại xem ảnh, thẻ mở rộng): không nạp lại ở mật độ khác mà tính từ srcset tệp
  // trình duyệt sẽ chọn ở mật độ đó (13/12/2026).
  const ds = at.actions && at.first ? opts.densityState?.find((d) => d.w === vw) : undefined;
  if (ds) {
    await optional(r, "image-density", render, async () => {
      const d = await page.evaluate(probeImageDensity, ds.dpr);
      for (const h of d.hits.slice(0, 8)) add(r, "soft", "image-density", h.where, h.detail, render);
      if (unread(d)) gap(r, [["image-density", render]], unread(d));
    });
  }
  // Mở như pane của app Claude (data: URL, không máy chủ) rồi so với bản http vừa đo: một lần mỗi tệp.
  const file = opts.standalone;
  if (at.first && at.widest && !at.actions && file) {
    await optional(r, "standalone", render, async () => {
      const a = await page.evaluate(probeStandalone, STANDALONE_TOKENS);
      const res = await runStandalone(browser, file, a, vis.text > 0 || vis.media > 0, { width: vw, height: vhOf(opts, vw) }, scheme as "light" | "dark");
      for (const f of res.findings) add(r, "soft", "standalone", f.where, f.detail, render);
      r.notes.push(...res.notes);
    });
  }
}

/** Phép đo `screen-scale`: chỉ ở khổ từ 1,5 lần 2560×1440 (3840×2160). */
async function screenScale(page: Page, r: PageReport, w: number, h: number, render: string): Promise<void> {
  if (screenFactor(w, h) < SCALE_FROM) return;
  const msg = screenScaleFinding(await page.evaluate(probeReadingSize), w, h);
  if (msg) add(r, "soft", "screen-scale", "page", msg, render);
}

/**
 * Focus: bấm Tab tới `focusStops` lần. Chạy ở khổ rộng nhất VÀ khổ hẹp nhất có đo, chế độ màu đầu. Nút bị giấu ở
 * khổ hẹp mà vẫn nhận Tab (focus lạc vào chỗ không thấy) chỉ lộ ra ở khổ hẹp: bảng dữ liệu từng bị đúng lỗi này
 * (09/11/2026). Gọi trên trang chưa từng nhận Tab, vì Tab đi tiếp từ phần tử focus gần nhất.
 */
async function focusPass(page: Page, vw: number, scheme: string, focusStops: number, r: PageReport): Promise<void> {
  const render = `${scheme}/${vw}`;
  const seen = new Set<string>();
  // Ghi kiểu chưa focus để thấy chỉ báo bằng viền, nền, gạch chân (q5, 24/11/2026), không chỉ outline và bóng.
  await page.evaluate(rememberUnfocused);
  for (let i = 0; i < focusStops; i++) {
    await page.keyboard.press("Tab");
    await page.evaluate(settleAnimations, 600);
    const f = await page.evaluate(probeFocus);
    if (!f || seen.has(f.where)) continue;
    seen.add(f.where);
    // Mất hẳn chỉ báo trượt WCAG 2.4.7 (AA); có mà mỏng hơn 2px chỉ dưới mức 2.4.13 (AAA). Tách hai lời báo, cả hai còn mềm tới
    // khi phép so kiểu trước và sau focus (`changed`) qua hai đợt không báo oan.
    if (!f.indicator && f.thin) add(r, "soft", "focus", f.where, "focus ring thinner than 2px (WCAG 2.4.13)", render);
    else if (!f.indicator && !f.changed) add(r, "soft", "focus", f.where, "no visible focus ring (outline ≥ 2px or box-shadow), and nothing else about it changes", render);
    else if (f.shadowOnly) {
      // Vòng chỉ bằng box-shadow: đo thật trong chế độ màu ép buộc, ngay khi phần tử đang focus (focus và
      // :focus-visible giữ nguyên). Tailwind v4 `outline-hidden` chỉ thêm viền trong @media (forced-colors), nên
      // đọc CSS ở chế độ thường là báo nhầm.
      await page.emulateMedia({ forcedColors: "active" });
      const g = await page.evaluate(probeFocus);
      await page.emulateMedia({ forcedColors: null });
      if (g && g.where === f.where && !g.indicator) {
        add(r, "soft", "focus", f.where, "focus ring disappears in forced-colors mode (Windows High Contrast removes box-shadow): add outline: 2px solid transparent (Tailwind v4: outline-hidden)", render);
      }
    }
    if (!f.obscured) continue;
    // Bảng gợi ý đóng sau khi rời ô một nhịp (để bấm chuột vào mục còn kịp): cổng bấm Tab nhanh hơn người nhiều, nên nhìn lại sau 300 ms.
    await page.waitForTimeout(300);
    const again = await page.evaluate(probeFocus);
    if (again?.obscured && again.where === f.where) add(r, "soft", "focus", f.where, f.hidden ? "focus lands on an element nobody can see (hidden or clipped)" : "focused element is covered by other content", render);
  }
  r.notes.push(`focus stops inspected at ${vw}px: ${seen.size}`);
}

/**
 * Giảm chuyển động: một lần mỗi trang và trạng thái, trong ngữ cảnh mới mở từ ĐỊA CHỈ GỐC của trang, như một người đã bật cài đặt đó vào
 * lần đầu. Tới 22/12/2026 lượt này nạp lại trang đang mở (`page.reload`): trang đổi địa chỉ bằng `history.pushState` sau bước bấm thì nạp
 * lại nhầm chỗ, bước bấm hụt, và bảng vẫn ghi "ok" (issue 18). Ngữ cảnh mới cũng thay cho việc xoá kho (trang nhớ việc đã làm trong
 * localStorage, 13/12/2026).
 */
async function motionPass(browser: Browser, url: string, vw: number, scheme: string, actions: StepAction[] | undefined, opts: PageOpts, r: PageReport): Promise<void> {
  const at = `${scheme}/${vw}`;
  const lost = (why: string): void => {
    const left = (["motion", "reveal"] as const).filter((c) => !r.done.has(c));
    gap(r, left.map((c) => [c, at]), "", `${left.join(", ")}: not measured, ${why}`);
  };
  if (!r.seen.has(at)) return lost("the page shows nothing");
  let L: Loaded;
  try {
    L = await openPage(browser, url, "", vw, vhOf(opts, vw), scheme, r, "reduced");
  } catch (e) {
    // Máy chủ dev tắt giữa lượt: mọi phép đo khác của trang đã xong, đừng làm đổ cả lệnh (25/11/2026).
    return lost(`the page did not reload (${(e as Error).message.split("\n")[0]!.replace(/^: /, "")})`);
  }
  const { page } = L;
  try {
    if (L.blank) {
      add(r, "hard", "render", "page", `with prefers-reduced-motion: reduce the page shows nothing, also ${LATE_MS / 1000} s after the network went idle`, `reduced/${vw}`);
      return lost("the page shows nothing with reduced motion");
    }
    if (actions) {
      // Không tới được trạng thái: đo motion ở đó sẽ đo nhầm trạng thái, nên ghi là chưa đo.
      const err = await act(L, actions);
      if (err) return lost(`the steps failed with reduced motion (${err})`);
    }
    // Chỉ hiệu ứng còn chạy sau MOTION_SETTLE_MS mới tính (vòng xoay, chữ chạy, chuyển cảnh dài); hiệu ứng vào
    // trang ngắn hơn thì đã xong. Giữ đúng thời điểm đo cũ (khoảng 0,9 s sau khi nạp) để ngữ nghĩa phép đo không đổi.
    await page.waitForTimeout(MOTION_SETTLE_MS);
    const m = await page.evaluate(probeMotion);
    if (m.running) add(r, "hard", "motion", m.samples.join(", "), `${m.running} animation(s) still run with prefers-reduced-motion: reduce`, at);
    r.done.add("motion");
    // Chữ hiện dần khi cuộn mà không bao giờ hiện với người bật giảm chuyển động (N5, 19/11/2026).
    hits(r, "soft", "reveal", await revealPass(page), "", at, 4);
    r.done.add("reveal");
  } catch (e) {
    const m = await movedTo(e, L.docs.moved);
    // Máy nhanh đo xong trang trước khi nó tự chuyển đi, tới lượt này mới thấy nó chuyển: những gì đã đo là của trang trung gian (màn "đang đưa
    // bạn về…"). Đo lại từ đầu, đợi nó chuyển xong, để máy nhanh và máy chậm cho cùng kết quả (CI, 22/12/2026).
    if (m && !actions && m.after > 0 && m.after <= EARLY_MOVE_MS && !waitedForMove(url)) throw new PageMovedError(m);
    lost(m ? `the page went to ${shortUrl(m.to)} by itself with reduced motion` : `the page went away with reduced motion (${(e as Error).message.split("\n")[0]})`);
  } finally {
    onlyHere(r, L.errs, "with prefers-reduced-motion: reduce", `reduced/${vw}`);
    await L.ctx.close().catch(() => undefined);
  }
}

/**
 * Một lần nạp để hẹn giờ của trạng thái chạy thật; mọi lần nạp khác bỏ chúng (hold.ts). Báo lỗi chúng ném ra, và màn hay trang chỉ tới sau chúng nên
 * chưa ai đo. `held`: màn mà lượt chính đã đo.
 */
async function timersPass(browser: Browser, url: string, vw: number, scheme: string, actions: StepAction[], opts: PageOpts, r: PageReport, held: View): Promise<void> {
  const lost = (why: string): void => {
    r.noCache = true;
    r.notes.push(`the page's timers were not watched after these steps (${why.split("\n")[0]!.replace(/^: /, "")})`);
  };
  let L: Loaded;
  try {
    L = await openPage(browser, url, "", vw, vhOf(opts, vw), scheme, r, "timers");
  } catch (e) {
    return lost((e as Error).message);
  }
  let wait: number | undefined;
  let bad: Error | undefined;
  try {
    const err = await act(L, actions, [viewWatch], false);
    if (err) bad = new Error(err);
    else wait = await runTimers(L.page, L.net, held);
  } catch (e) {
    bad = e as Error;
  }
  const m = await movedTo(bad, L.docs.moved);
  if (m) r.notes.push(`a timer opened ${shortUrl(m.to)} soon after these steps, and that page was not measured: check it under its own address`);
  else if (bad) lost(bad.message);
  else if (wait) r.notes.push(`a timer changed the page soon after these steps, and the view after that was not measured: end the steps with {"wait":${wait}} if that is the one you mean`);
  onlyHere(r, L.errs, "after the steps, with the page's timers running", `${scheme}/${vw}`);
  await L.ctx.close().catch(() => undefined);
}

/**
 * Các phép đo đổi trang tạm thời, chạy sau mọi phép đo khác ở khổ rộng nhất, chế độ màu đầu, rồi tới lượt giảm chuyển động (ngữ
 * cảnh riêng). Thứ tự có ý: bấm Tab; màu ép buộc; giãn chữ; nội dung kéo dài; phóng chữ; dán; ảnh đánh số. Trạng thái sau thao tác chỉ còn ảnh đánh số và, cuối cùng, hộp thoại (bấm Esc, đóng hộp); phần trước lần Tab đầu ở beforeTabs.
 */
async function wideTail(browser: Browser, L: Loaded, url: string, vw: number, scheme: string, opts: PageOpts, r: PageReport, actions: boolean, entry?: DialogState | null): Promise<void> {
  const { page, net } = L;
  const at = `${scheme}/${vw}`;
  if (actions) {
    // Trước dialogFocusPass: phép đó đóng hộp thoại, ảnh phải còn hộp.
    await numberedShot(page, r, at, opts.shotsDir);
    await optional(r, "dialog-focus", at, async () => addSoft(r, await (entry === undefined ? dialogFocusPass(page) : dialogFocusFrom(page, entry)), at));
    return;
  }
  await optional(r, ["autoplay", "permission"], at, () => onloadPass(page, r, at));
  await optional(r, ["tab-trap", "skip-link"], at, async () => addSoft(r, await tabPass(page), at));
  await optional(r, "forced-colors", at, async () => addSoft(r, await forcedColorsPass(page), at));
  await optional(r, "text-spacing", at, async () => addResize(r, await spacingPass(page, net), at));
  await optional(r, "stress", at, async () => addSoft(r, await stressPass(page, net), at));
  await optional(r, ["text-zoom", "text-scale"], at, async () => addResize(r, await zoomPass(page, net), at));
  if (vw <= PHONE_MAX) await optional(r, "virtual-keyboard", at, async () => keyboardResult(r, await onscreenKeyboardPass(page, net), at));
  await optional(r, "css", at, async () => {
    for (const h of await page.evaluate(probePaste)) add(r, "soft", "css", h.where, h.detail, at);
  });
  // Sau mọi phép đo (mỗi phép đã trả trang về như cũ), để phát hiện của chính chúng cũng có số.
  await numberedShot(page, r, at, opts.shotsDir);
  if (await registersWorker(page).catch(() => false)) {
    r.noCache = true;
    await optional(r, "offline", at, () => checkOffline(browser, url, { w: vw, h: vhOf(opts, vw) }, r, at));
  }
}

/**
 * Trạng thái sau thao tác, khổ rộng nhất: phần phải xong TRƯỚC lần Tab đầu của cổng (22/12/2026). Menu đúng mẫu đóng lại khi bấm Tab, nên màu
 * ép buộc đo sau đó gặp trang không còn menu. Hộp thoại thì ngược lại: 15 lần Tab đưa focus đi chỗ khác, nên hỏi sau đó thì hộp quên nhận
 * focus lọt lưới, còn `<dialog>` đúng bị báo oan.
 */
async function beforeTabs(page: Page, at: string, r: PageReport): Promise<DialogState | null | undefined> {
  await optional(r, "forced-colors", at, async () => addSoft(r, await forcedColorsPass(page), at));
  return dialogEntry(page).catch(() => undefined);
}

/** Như trên ở khổ hẹp có đo focus: giãn chữ, nội dung kéo dài, và ở khổ điện thoại thêm phóng chữ, bàn phím ảo. */
async function narrowTail(L: Loaded, at: string, r: PageReport): Promise<void> {
  await optional(r, "text-spacing", at, async () => addResize(r, await spacingPass(L.page, L.net), at));
  await optional(r, "stress", at, async () => addSoft(r, await stressPass(L.page, L.net), at));
  const phone = (L.page.viewportSize()?.width ?? Infinity) <= PHONE_MAX;
  // Thanh tab, đầu trang gọn chỉ có ở khổ này: khổ rộng nhất không thấy chúng gãy khi chữ to.
  if (phone) await optional(r, "text-zoom", at, async () => addResize(r, await zoomPass(L.page, L.net, true), at));
  // Sau cùng: đổi chiều cao khung và cuộn trang (rồi trả lại).
  if (phone) await optional(r, "virtual-keyboard", at, async () => keyboardResult(r, await onscreenKeyboardPass(L.page, L.net), at));
}

function keyboardResult(r: PageReport, k: Awaited<ReturnType<typeof onscreenKeyboardPass>>, at: string): void {
  addSoft(r, k.findings, at);
  if (k.note && !r.notes.includes(k.note)) r.notes.push(k.note);
}

/** Khổ được đo focus: rộng nhất và khổ hẹp nhất ngoài 320 (mặc định 390). */
function focusWidths(widths: number[]): Set<number> {
  const measured = widths.filter((w) => w !== 320);
  return new Set([Math.max(...widths), ...(measured.length ? [Math.min(...measured)] : [])]);
}

/** Cách cũ (--fresh, và đường lùi của cách mới): mỗi khổ × chế độ màu một lần nạp mới. */
async function checkFresh(browser: Browser, url: string, label: string, widths: number[], opts: PageOpts, r: PageReport): Promise<void> {
  const actions = opts.state?.do;
  const focusAt = focusWidths(widths);
  const widestW = Math.max(...widths);
  for (const scheme of opts.schemes) {
    for (const vw of widths) {
      const L = await openPage(browser, url, label, vw, vhOf(opts, vw), scheme, r);
      try {
        if (actions) {
          // Không tới được trạng thái ⇒ chưa đo được ⇒ cứng: sửa trang (nút bị giấu ở khổ hẹp?) hoặc sửa tệp steps.
          const aria = ariaStateWatch();
          const answer = answerWatch(actions);
          const arrival = arrivalWatch(actions);
          const err = await act(L, actions, [aria.watch, focusLogWatch, answer.watch, arrival.watch], true, answer.verdict);
          addSoft(r, aria.findings, `${scheme}/${vw}`);
          if (err) {
            add(r, "hard", "steps", opts.state!.name, err, `${scheme}/${vw}`);
            continue;
          }
          // Trước mọi phép đo có cuộn trang: chỗ cuộn lúc này là của trang.
          await optional(r, "view-title", `${scheme}/${vw}`, async () => addSoft(r, await arrival.findings(L.page), `${scheme}/${vw}`));
        }
        const first = scheme === opts.schemes[0];
        const widest = vw === widestW;
        await measureRender(browser, L, vw, scheme, opts, r, { first, widest, actions: !!actions });
        const entry = first && widest && actions ? await beforeTabs(L.page, `${scheme}/${vw}`, r) : undefined;
        if (first && focusAt.has(vw)) await focusPass(L.page, vw, scheme, opts.focusStops, r);
        if (first && widest) await wideTail(browser, L, url, vw, scheme, opts, r, !!actions, entry);
        else if (first && !actions && focusAt.has(vw)) await narrowTail(L, `${scheme}/${vw}`, r);
        if (first && widest) await motionPass(browser, url, vw, scheme, actions, opts, r);
        if (first && widest && actions && L.held) await timersPass(browser, url, vw, scheme, actions, opts, r, L.held);
      } finally {
        await L.ctx.close().catch(() => undefined);
      }
    }
  }
}

/** Dấu vân của trang khi hiệu ứng có hồi kết đã xong. `why`: phần đang chạy hiệu ứng hình học quá lớn để so. */
async function fingerprint(L: Loaded): Promise<{ hash: string; why?: string }> {
  await L.page.evaluate(settleAnimations, ENTRANCE_MS);
  const f = await L.page.evaluate(probeFingerprint);
  return { hash: f.hash, ...(f.skipped > f.count ? { why: `${f.skipped} of ${f.skipped + f.count} elements move with a running animation, too many to verify` } : {}) };
}

/** Trang đang mở ở khổ `w` có giống một trang vừa nạp ở khổ đó không, so ngay lúc này. Đồng hồ trên hai trang sang số lệch nhau một nhịp: hỏi lại hai lần. */
async function likeFresh(browser: Browser, url: string, label: string, L: Loaded, w: number, opts: PageOpts, r: PageReport): Promise<boolean> {
  const F = await openPage(browser, url, label, w, vhOf(opts, w), opts.schemes[0]!, r);
  try {
    for (let i = 0; i < 3; i++) {
      const [a, b] = await Promise.all([fingerprint(F), fingerprint(L)]);
      if (!a.why && !b.why && a.hash === b.hash) return true;
    }
    return false;
  } finally {
    await F.ctx.close().catch(() => undefined);
  }
}

/** Trang quay lại khổ rộng nhất có về đúng như lúc mới nạp (`was`) không. Đồng hồ chạy trên trang cũng làm lệch: khi đó so với một trang vừa nạp. */
async function cameBack(browser: Browser, url: string, label: string, L: Loaded, w: number, was: string, opts: PageOpts, r: PageReport): Promise<boolean> {
  await switchTo(L, w, vhOf(opts, w), opts.schemes[0]!);
  return (await fingerprint(L)).hash === was || (await likeFresh(browser, url, label, L, w, opts, r));
}

/** Phép đo của lượt quét. Tràn ngang chỉ cần đổi khổ; bốn phép sau có cuộn trang. */
type SweepPart = "all" | "overflow" | "rest";
const SWEEP_REST = ["text-covered", "sticky", "measure", "screen-scale"] as const;

/**
 * Khổ trung gian (`--sweep`) trên trang `L` đang mở, chế độ màu đầu: tràn ngang, chữ bị che, phần dính, độ dài dòng ở màn rộng. Đợi hiệu ứng ở mỗi
 * khổ (bề rộng chuyển dần qua mốc).
 */
async function sweepPass(L: Loaded, widths: number[], opts: PageOpts, r: PageReport, part: SweepPart = "all"): Promise<void> {
  const { page } = L;
  const first = opts.schemes[0]!;
  let swept = opts.sweep ?? [];
  if (swept.length) {
    // Điểm gãy của chính trang: khổ chọn sẵn không trúng mốc riêng của từng trang (ReDeCheck gọi là lỗi dải hẹp, c40).
    const around = sweepAround(await page.evaluate(probeBreakpoints), opts.sweepFrom ?? Math.min(...widths), Math.max(...widths, ...swept.map((x) => x.w)), [...widths, ...swept.map((x) => x.w)]);
    swept = [...swept, ...around.map((w) => ({ w, h: heightFor(w) }))];
    if (around.length) r.notes.push(`swept ${around.length} more widths beside the page's own breakpoints: ${around.join(", ")}`);
  }
  for (const { w, h } of swept) {
    await switchTo(L, w, h, first);
    await page.evaluate(settleAnimations, ENTRANCE_MS);
    // Khổ quét ghi cả chiều cao: 320×256 cùng bề rộng với khổ 320 đã đo, --recheck phải biết đó là khổ quét.
    const at = `${first}/${w}x${h}`;
    if (part !== "rest") {
      const o = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
      if (o.s > o.c + 1) add(r, "hard", "overflow", `${w}px`, `page is ${o.s}px wide, viewport ${o.c}px`, at);
      if (part === "overflow") continue;
    }
    hits(r, "soft", "text-covered", await coveredHits(page), "text", at);
    hits(r, "hard", "text-covered", await clashHits(page, () => gap(r, [["text-covered", at]], MANY_LINES)), "", at);
    const stuck = stickyFinding(await page.evaluate(probeSticky), w, h);
    if (stuck) add(r, "soft", "sticky", `${w}x${h}`, stuck, at);
    if (w >= WIDE_FROM) hits(r, "soft", "measure", (await page.evaluate(probePage)).measure, "line length", at, 3);
    await screenScale(page, r, w, h, at);
    // Hai đầu dải (4K trở lên, màn thấp) không có trong khổ chụp thường: chụp khung nhìn để mắt soát được.
    if (opts.shotsDir && (screenFactor(w, h) >= SCALE_FROM || h < LOW_HEIGHT)) {
      await savedShot(page, r, opts.shotsDir, `${first}-${w}x${h}.png`, async (path) => void (await page.screenshot({ path })));
    }
  }
}

/**
 * Lượt quét của trang phải nạp mới từng khổ (checkReuse trả lý do). Số đo trên trang đã đổi khổ thì bỏ, nhưng chính việc đổi khổ thường vẫn đúng: giờ
 * trên trang sang phút giữa hai lần nạp (bieu-do, nha-minh), hay phép đo đã cuộn mất một thanh. Nên quét trên một trang vừa nạp, chưa phép đo nào đụng
 * tới. Quét xong mà ở khổ hẹp nhất nó không còn giống một trang nạp ở đó, hay về khổ rộng nhất không như cũ, thì trả lý do. Hỏi sau khi quét chứ không
 * trước: chính lượt quét cũng cuộn trang (27/12/2026).
 */
async function sweepAlone(browser: Browser, url: string, label: string, widths: number[], opts: PageOpts, r: PageReport, part: SweepPart): Promise<string | undefined> {
  const [narrowW, widestW] = [Math.min(...widths), Math.max(...widths)];
  const first = opts.schemes[0]!;
  const L = await openPage(browser, url, label, widestW, vhOf(opts, widestW), first, r);
  try {
    const was = await fingerprint(L);
    if (was.why) return was.why;
    await sweepPass(L, widths, opts, r, part);
    await switchTo(L, narrowW, vhOf(opts, narrowW), first);
    if (!(await likeFresh(browser, url, label, L, narrowW, opts, r))) return `layout at ${narrowW}px after resizing differs from a fresh load`;
    if (!(await cameBack(browser, url, label, L, widestW, was.hash, opts, r))) return `layout at ${widestW}px after visiting narrower widths differs from the first load`;
    return undefined;
  } finally {
    await L.ctx.close().catch(() => undefined);
  }
}

/**
 * Cách mới (P7): nạp một lần ở khổ rộng nhất, đổi khổ và chế độ màu ngay trên trang. Tự kiểm, lệch ở bước nào thì trả
 * lý do và trang đó được đo lại theo cách cũ:
 * - một lần nạp mới ở khổ HẸP NHẤT phải cho đúng dấu vân bố cục và màu như trang đã đổi khổ (trang đọc khổ màn bằng
 *   script lúc nạp); lỗi script của lần nạp đó cũng được báo (lỗi chỉ có ở khổ hẹp);
 * - khổ hẹp có đo focus (390) khác khổ hẹp nhất: trang kiểm đổi khổ lên đó, dấu vân phải trùng trang chính (hai đường
 *   đổi khổ khác nhau cho cùng kết quả), rồi đo focus trên trang kiểm (chưa từng nhận Tab);
 * - quay lại khổ rộng nhất, dấu vân phải trùng lần nạp đầu (trang giữ trạng thái từ khổ hẹp: menu bị ẩn không hiện lại);
 * - phần trang đang chạy hiệu ứng hình học quá lớn để so thì không tin dấu vân.
 * Lệch mà đi tìm cách giữ số đo thì lọt lỗi cứng: thanh chỉ có ở điện thoại, mất khi phép đo ở khổ rộng cuộn trang (doi-khi-cuon, 27/12/2026). Lệch là
 * đo lại; lượt quét thì còn một cửa riêng, xem sweepAlone.
 * Script đọc chế độ màu một lần lúc nạp thì mỗi chế độ màu nạp riêng. Số lần nạp mỗi trang từ 7 còn 3.
 */
async function checkReuse(browser: Browser, url: string, label: string, widths: number[], opts: PageOpts, r: PageReport): Promise<string | undefined> {
  if (opts.state) return checkStateInPlace(browser, url, label, widths, opts.state.do, opts, r);
  const desc = [...widths].sort((a, b) => b - a);
  const widestW = desc[0]!;
  const narrowW = desc[desc.length - 1]!;
  const first = opts.schemes[0]!;
  const focusAt = focusWidths(widths);
  const fpMain = new Map<number, string>();
  const main = await openPage(browser, url, label, widestW, vhOf(opts, widestW), first, r);
  try {
    const perScheme = opts.schemes.length > 1 && (await main.page.evaluate(schemeReadOnce));
    if (perScheme) r.notes.push("a script reads prefers-color-scheme once without listening for changes: each color scheme loaded fresh");
    for (const [si, scheme] of opts.schemes.entries()) {
      let L = main;
      if (si > 0 && perScheme) {
        L = await openPage(browser, url, label, widestW, vhOf(opts, widestW), scheme, r);
      }
      try {
        for (const [i, vw] of desc.entries()) {
          // Trang vừa nạp đã đúng khổ rộng nhất và đúng chế độ màu; mọi lượt khác đổi tại chỗ.
          if (!(i === 0 && (si === 0 || L !== main))) await switchTo(L, vw, vhOf(opts, vw), scheme);
          if (si === 0) {
            const f = await fingerprint(L);
            if (f.why) return f.why;
            fpMain.set(vw, f.hash);
          }
          await measureRender(browser, L, vw, scheme, opts, r, { first: si === 0, widest: i === 0, actions: false });
        }
      } finally {
        if (L !== main) await L.ctx.close().catch(() => undefined);
      }
    }
    if (desc.length > 1) {
      const F = await openPage(browser, url, label, narrowW, vhOf(opts, narrowW), first, r);
      try {
        if ((await fingerprint(F)).hash !== fpMain.get(narrowW)) return `layout at ${narrowW}px after resizing differs from a fresh load`;
        // Lỗi script chỉ xảy ra khi trang nạp ở khổ hẹp (khởi tạo menu điện thoại) không đổi bố cục vẫn phải báo.
        for (const e of inOrder(F.errs)) add(r, "hard", "errors", "page", e.slice(0, 200), `${first}/${narrowW}`);
        for (const w of [...focusAt].filter((x) => x !== widestW)) {
          if (w !== narrowW) {
            await switchTo(F, w, vhOf(opts, w), first);
            if ((await fingerprint(F)).hash !== fpMain.get(w)) return `layout at ${w}px differs between resizing down and resizing up`;
          }
          await focusPass(F.page, w, first, opts.focusStops, r);
          await narrowTail(F, `${first}/${w}`, r);
        }
      } finally {
        await F.ctx.close().catch(() => undefined);
      }
    }
    await sweepPass(main, widths, opts, r);
    // Đã đi qua các khổ hẹp (và chế độ màu khác): trang phải về đúng như lần nạp đầu, không thì bản tối và focus ở khổ
    // rộng đã đo trên một trang mang trạng thái từ khổ hẹp.
    if (!(await cameBack(browser, url, label, main, widestW, fpMain.get(widestW)!, opts, r))) return `layout at ${widestW}px after visiting narrower widths differs from the first load`;
    if (focusAt.has(widestW)) await focusPass(main.page, widestW, first, opts.focusStops, r);
    await wideTail(browser, main, url, widestW, first, opts, r, false);
    await motionPass(browser, url, widestW, first, undefined, opts, r);
    return undefined;
  } finally {
    await main.ctx.close().catch(() => undefined);
  }
}

/**
 * Trạng thái sau thao tác: mỗi khổ một lần nạp và chạy lại thao tác, chỉ đổi chế độ màu tại chỗ. Không đổi khổ trên
 * trang đã bấm: con trỏ chuột còn ở toạ độ của khổ cũ, đổi khổ thì nó rơi vào phần tử khác và `:hover` khác lần nạp mới
 * (thong-bao #loi, thanh-ben #ngan-keo; 19/11/2026). 4 lần nạp thay cho 7. Script đọc chế độ màu một lần lúc nạp
 * thì trả lý do để đo theo cách cũ.
 */
async function checkStateInPlace(browser: Browser, url: string, label: string, widths: number[], actions: StepAction[], opts: PageOpts, r: PageReport): Promise<string | undefined> {
  const desc = [...widths].sort((a, b) => b - a);
  const widestW = desc[0]!;
  const first = opts.schemes[0]!;
  const focusAt = focusWidths(widths);
  for (const vw of desc) {
    const L = await openPage(browser, url, label, vw, vhOf(opts, vw), first, r);
    try {
      const aria = ariaStateWatch();
      const answer = answerWatch(actions);
      const arrival = arrivalWatch(actions);
      const err = await act(L, actions, [aria.watch, focusLogWatch, answer.watch, arrival.watch], true, answer.verdict);
      addSoft(r, aria.findings, `${first}/${vw}`);
      if (err) {
        // Như cách cũ: mỗi lượt render của khổ này là một lần không tới được trạng thái.
        for (const scheme of opts.schemes) add(r, "hard", "steps", opts.state!.name, err, `${scheme}/${vw}`);
        continue;
      }
      // Trước mọi phép đo có cuộn trang: chỗ cuộn lúc này là của trang.
      await optional(r, "view-title", `${first}/${vw}`, async () => addSoft(r, await arrival.findings(L.page), `${first}/${vw}`));
      if (opts.schemes.length > 1 && (await L.page.evaluate(schemeReadOnce))) return "a script reads prefers-color-scheme once without listening for changes";
      for (const [si, scheme] of opts.schemes.entries()) {
        if (si > 0) {
          await L.page.emulateMedia({ colorScheme: scheme as "light" | "dark" });
          await settleAfterChange(L.page, L.net);
        }
        await measureRender(browser, L, vw, scheme, opts, r, { first: si === 0, widest: vw === widestW, actions: true });
      }
      let entry: DialogState | null | undefined;
      if (focusAt.has(vw)) {
        if (opts.schemes.length > 1) {
          await L.page.emulateMedia({ colorScheme: first as "light" | "dark" });
          await settleAfterChange(L.page, L.net);
        }
        if (vw === widestW) entry = await beforeTabs(L.page, `${first}/${vw}`, r);
        await focusPass(L.page, vw, first, opts.focusStops, r);
      }
      if (vw === widestW) {
        await wideTail(browser, L, url, vw, first, opts, r, true, entry);
        await motionPass(browser, url, vw, first, actions, opts, r);
        if (L.held) await timersPass(browser, url, vw, first, actions, opts, r, L.held);
      }
    } finally {
      await L.ctx.close().catch(() => undefined);
    }
  }
  return undefined;
}

async function checkPage(browser: Browser, url: string, label: string, opts: PageOpts, r: PageReport): Promise<void> {
  const only = opts.state?.viewports;
  const widths = only ? opts.viewports.filter((v) => only.includes(v)) : opts.viewports;
  if (!widths.length) {
    r.notes.push(`none of its viewports (${only!.join(",")}) is rendered in this run, so nothing was measured`);
    r.off = true;
    return;
  }
  if (opts.fresh) return checkFresh(browser, url, label, widths, opts, r);
  // Đo vào bản nháp: tự kiểm lệch (có lý do) thì bỏ nháp.
  const drafted = async (measure: (d: PageReport) => Promise<string | undefined>): Promise<string | undefined> => {
    const d = newReport(r.target);
    const why = await measure(d).catch((e: unknown) => {
      if (d.moved) r.moved = d.moved;
      throw e;
    });
    if (why === undefined) mergeReport(r, d);
    return why;
  };
  const why = await drafted((d) => checkReuse(browser, url, label, widths, opts, d));
  if (why === undefined) return;
  r.notes.push(`resize in place not used (${why}): every width loaded fresh`);
  await checkFresh(browser, url, label, widths, opts, r);
  if (!opts.sweep?.length || opts.state) return;
  // Đo bề rộng trang trước, khi chưa có gì cuộn nó: thanh mất ở lần cuộn đầu vẫn còn đó. Phát hiện cũ ở khổ quét chưa ai đo lại, không phải đã sửa.
  const wide = await drafted((d) => sweepAlone(browser, url, label, widths, opts, d, "overflow"));
  if (wide !== undefined) {
    r.notes.push(`--sweep skipped for this page (${wide})`);
    for (const check of ["overflow", ...SWEEP_REST] as const) r.gaps.push({ check, render: "sweep" });
    return;
  }
  const rest = await drafted((d) => sweepAlone(browser, url, label, widths, opts, d, "rest"));
  if (rest === undefined) return;
  r.notes.push(`--sweep: only overflow measured at the in-between sizes, scrolling changes this page (${rest})`);
  for (const check of SWEEP_REST) r.gaps.push({ check, render: "sweep" });
}

export async function checkCommand(args: string[], rt: Runtime): Promise<Record<string, unknown>> {
  const p = parseCommandArgs("check", args, FLAGS, { min: 1, max: Infinity, usage: "<file|dir|url>..." });
  const profileName = p.str("profile");
  const profile = profileName === undefined ? undefined : PROFILES[profileName];
  if (profileName !== undefined && !profile) fail(`--profile: unknown profile ${profileName}`, "VALIDATION_ERROR", [`Profiles: ${Object.keys(PROFILES).join(", ")}`]);
  if (profile && p.str("viewports") !== undefined) fail("--profile sets the sizes: drop --viewports", "VALIDATION_ERROR");
  const sizes = profile ? profile.sizes : (listFlag(p, "viewports") ?? ["320", "390", "1280"]).map(parseSize);
  if (sizes.some((v) => v === undefined)) fail(`--viewports: widths between ${MIN_WIDTH} and ${MAX_WIDTH}, or WxH like 1280x720`, "VALIDATION_ERROR");
  let given = sizes as Size[];
  if (new Set(given.map((v) => v.w)).size !== given.length) fail("--viewports: each width once (two heights at one width: run check twice)", "VALIDATION_ERROR");
  const touchMin = Number(p.str("touch") ?? TOUCH_MIN);
  if (!Number.isInteger(touchMin) || touchMin < 0 || touchMin > 200) fail("--touch must be a whole number of px from 0 to 200", "VALIDATION_ERROR");
  let schemes = listFlag(p, "schemes") ?? ["light", "dark"];
  if (schemes.some((s) => s !== "light" && s !== "dark")) fail("--schemes: light and/or dark", "VALIDATION_ERROR");
  // "?dk=dem" như chép từ thanh địa chỉ: để nguyên thì thành "??dk=dem", trang không nhận ra và lượt đo là trang mặc định.
  const queries = (listFlag(p, "query") ?? [""]).map((q) => q.replace(/^\?/, ""));
  const focusStops = Number(p.str("focus") ?? 15);
  if (!Number.isInteger(focusStops) || focusStops < 0) fail("--focus must be a whole number", "VALIDATION_ERROR");
  if (!/^(?:[1-9]|1[0-6])$/.test(p.str("jobs") ?? "3")) fail("--jobs must be 1 to 16", "VALIDATION_ERROR");
  const jobsN = Number(p.str("jobs") ?? 3);
  const limit = p.global.full ? Infinity : (p.global.limit ?? 25);
  const COLUMNS = ["gate", "page", "check", "where", "detail", "id", "renders"];
  if (p.global.fields?.some((f) => !COLUMNS.includes(f))) fail(`--fields: columns are ${COLUMNS.join(", ")}`, "VALIDATION_ERROR");
  const unchecked: string[] = [];
  const targets = expandTargets(p.positionals, rt.cwd, unchecked);
  // Lượt trước của đúng các trang này (K9): so "đã sửa, mới", và --recheck đo lại đúng chỗ theo mã.
  const runFile = join(rt.cwd, ".design-kit", "runs", `${sha([...targets.map((x) => relative(rt.cwd, x)), ...queries].join("\n")).slice(0, 12)}.json`);
  const prevRun = loadRun(runFile);
  const recheckIds = listFlag(p, "recheck");
  let plan: ReturnType<typeof recheckPlan> | undefined;
  const ignored: string[] = [];
  if (unchecked.length) {
    const n = unchecked.length;
    ignored.push(`not checked: ${n} more page${n > 1 ? "s" : ""} in sub-folders (${unchecked.slice(0, 4).map((f) => relative(rt.cwd, f).replace(/\\/g, "/")).join(", ")}${n > 4 ? ", …" : ""}); a folder means the .html files directly in it, name the others too`);
  }
  if (recheckIds) {
    if (!prevRun) fail("--recheck: no earlier run of these pages here", "VALIDATION_ERROR", ["Run the same `design-kit check` command without --recheck first"]);
    plan = recheckPlan(prevRun, recheckIds);
    if (!plan.items.length) fail(`--recheck: not in the last run: ${plan.unknown.join(", ")}`, "VALIDATION_ERROR", ["Ids are in the `id` column of the last run of the same pages"]);
    const want = new Set(plan.items.flatMap((i) => i.widths));
    const asked = given.map((v) => `${v.w}x${v.h}`);
    const others = asked.length !== prevRun.sizes.length || asked.some((s) => !prevRun.sizes.includes(s));
    given = prevRun.sizes.map((z) => parseSize(z)).filter((z): z is Size => !!z && want.has(z.w));
    // Chế độ màu lấy từ lượt trước, không từ --schemes: lỗi ở bản tối mà chỉ đo bản sáng thì vắng không phải là đã sửa (25/11/2026).
    const askedSchemes = schemes;
    schemes = prevRun.schemes.filter((x) => plan!.items.some((i) => i.schemes.includes(x)));
    if (!schemes.length) schemes = prevRun.schemes;
    if (p.str("schemes") !== undefined && (askedSchemes.length !== prevRun.schemes.length || askedSchemes.some((s) => !prevRun.schemes.includes(s)))) {
      ignored.push(`--schemes (${askedSchemes.join(", ")}) ignored: --recheck measures the color schemes of these findings in the last run (${schemes.join(", ")})`);
    }
    if (others && (profile || p.str("viewports") !== undefined)) {
      ignored.push(`${profile ? "--profile" : "--viewports"} (${asked.join(", ")}) ignored: --recheck measures the sizes of these findings in the last run (${given.map((v) => `${v.w}x${v.h}`).join(", ")}); to measure other sizes run without --recheck`);
    }
  }
  const viewports = given.map((v) => v.w);
  const heights: Record<number, number> = Object.fromEntries(given.map((v) => [v.w, v.h]));
  const shotsBase = p.bool("no-shots") ? undefined : resolve(rt.cwd, p.str("shots") ?? ".design-kit/shots");
  const waiversArg = p.str("waivers");
  const waivers = p.bool("no-waivers") ? [] : loadWaivers(resolve(rt.cwd, waiversArg ?? join(".design-kit", "waivers.json")), waiversArg ?? ".design-kit/waivers.json", waiversArg !== undefined);
  const stepsArg = p.str("steps");
  const explicitSteps = stepsArg !== undefined ? loadSteps(stepsArg, (f) => resolve(rt.cwd, f)) : undefined;
  /** Trạng thái của một trang: --steps, nếu không thì tệp <trang>.steps.json bên cạnh (trừ khi --no-steps). */
  const statesFor = (t: string): StepState[] => {
    if (explicitSteps) return explicitSteps;
    if (p.bool("no-steps") || /^https?:/i.test(t)) return [];
    const side = t.replace(/\.html?$/i, ".steps.json");
    return side !== t && existsSync(side) ? parseSteps(readFileSync(side, "utf8"), relative(rt.cwd, side).replace(/\\/g, "/")) : [];
  };

  const require = createRequire(import.meta.url);
  const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
  const impBin = p.bool("no-impeccable") ? undefined : findImpeccable(rt.env);
  const noEngine = !impBin && !p.bool("no-impeccable");
  const strayEngine = unpinnedEngine(impBin, rt.env);
  const copy = p.bool("no-copy") ? undefined : loadCopyRules();
  const engine = (p.str("engine") ?? "chromium") as Engine;
  if (engine !== "chromium" && engine !== "webkit") fail("--engine: chromium or webkit", "VALIDATION_ERROR");
  const wantSweep = plan ? plan.items.some((i) => i.sweep) : p.bool("sweep") || profile?.sweep === true;
  if (wantSweep && p.bool("fresh")) fail(`${profile?.sweep ? "--profile devices includes --sweep, which" : "--sweep"} needs resize in place: drop --fresh`, "VALIDATION_ERROR");
  const optsOf = (swept: boolean): string => `sweep ${swept ? "on" : "off"}, focus ${focusStops}, touch ${touchMin}, ${engine}${p.bool("fresh") ? ", fresh" : ""}${p.bool("no-density") ? ", no density" : ""}${strayEngine ? `, ${strayEngine}` : ""}`;
  if (plan) {
    // Đo ít hơn lượt trước (15 điểm dừng thay vì 30) thì "vắng" không phải là "đã sửa", engine cũ không thấy lỗi cũng vậy. Khổ quét thì tự bật theo mã.
    const rest = (o: string): string => o.replace(/^sweep \w+, /, "");
    if (rest(optsOf(false)) !== rest(prevRun!.opts)) fail(`--recheck: the last run used other flags (${rest(prevRun!.opts)} then, ${rest(optsOf(false))} now)`, "VALIDATION_ERROR", [
      "Use the same --focus, --touch, --engine, --fresh and --no-density as that run",
      ...(strayEngine ? [`This run would use ${strayEngine}: \`design-kit setup --download\` gets the pinned ${ENGINE_VERSION}`] : /Impeccable skill/.test(prevRun!.opts) ? ["That run used another Impeccable engine: run the same command without --recheck first"] : []),
    ]);
  }
  const { browser: main, via } = await launchBrowser(rt.env, engine);
  const another = async (): Promise<Browser> => {
    const more = await launchBrowser(rt.env, engine);
    if (more.via === via) return more.browser;
    // Lần đầu mở được Edge mà lần này rơi xuống Chromium: hai trình duyệt trong một lượt thì các trang không so được với nhau.
    await more.browser.close();
    throw new Error(`another browser: ${more.via}`);
  };
  const pool = browserPool(main, jobsN, another);
  // Engine Impeccable tự mở trình duyệt riêng: chưa ai chọn cho nó thì dùng trình duyệt của cổng (CI chỉ có Chromium của Playwright).
  const impEnv = impBin ? engineBrowserEnv(rt.env, await chromiumForTools(rt.env, via)) : undefined;
  const impBrowser = impEnv?.["IMPECCABLE_BROWSER"] ?? ENGINE_BROWSER_VARS.map((k) => rt.env[k]).find(Boolean) ?? "auto";
  // Trình duyệt thứ hai không con trỏ, không hover, đi bằng phím mũi tên (cờ dòng lệnh áp cho cả trình duyệt): chỉ cho hồ sơ TV.
  const wantTv = !!profile?.tv;
  const wantHover = !p.bool("no-hover") && engine === "chromium";
  const wantFold = !!profile?.fold && engine === "chromium";
  const tv = wantTv && engine === "chromium" ? lazyBrowser(async () => (await launchBrowser(rt.env, "chromium", TV_ARGS)).browser) : undefined;
  const tvBrowser = tv?.browser;
  const servers = new Map<string, { origin: string; close: () => void }>();
  // Bước 1: danh sách việc (máy chủ tĩnh dựng tuần tự). Bước 2: chạy song song có giới hạn, giữ thứ tự kết quả.
  interface Job {
    url: string;
    label: string;
    r: PageReport;
    shotsDir?: string;
    state?: StepState;
    standalone?: string;
    touch: TouchJob[];
    served?: { root: string; origin: string };
  }
  const jobs: Job[] = [];
  // Khổ điện thoại để mở trang như máy thật: rộng nhất trong các khổ ≤ 480 cầm dọc; không có khổ dọc nào thì khổ rộng nhất. Hồ sơ devices có
  // cả 480x320: lấy nó thì tai thỏ của máy cầm dọc bị đo trên màn nằm ngang (22/12/2026).
  const widest = (list: Size[]): Size | undefined => [...list].sort((a, b) => b.w - a.w)[0];
  const phones = given.filter((v) => v.w <= PHONE_MAX);
  const phone = widest(phones.filter((v) => v.h > v.w)) ?? widest(phones);
  // Đích chạm: khổ điện thoại đó, và khổ máy tính bảng lớn nhất (481–1024) nếu có đo.
  const tablet = widest(given.filter((v) => v.w > PHONE_MAX && v.w <= TABLET_MAX));
  const sweepFrom = Math.min(...(plan ? prevRun!.sizes.map((z) => parseSize(z)?.w ?? viewports[0]!) : viewports));
  // Khổ quét: không hẹp hơn khổ hẹp nhất đã chọn, và không trùng hẳn (cả bề rộng lẫn chiều cao) một khổ đã đo.
  const sweep = wantSweep ? SWEEP_SIZES.filter((s) => s.w >= sweepFrom && !(viewports.includes(s.w) && heights[s.w] === s.h)) : [];
  // Bộ đệm (N7). Dấu vân của lượt chạy: mọi thứ ngoài nội dung trang quyết định kết quả. --no-cache đo lại mọi trang
  // nhưng vẫn ghi mục mới, để lượt sau dùng được.
  const cacheDir: string | undefined = resolve(rt.cwd, ".design-kit", "cache");
  const readCache = !p.bool("no-cache");
  const runPrint = {
    v: VERSION, code: codeSha(), axe: sha(axeSource), imp: impBin ? [fileSha(impBin) ?? impBin, impBrowser] : null, browser: main.version(),
    engine, viewports, heights, schemes, focusStops, copy: copy ? sha(JSON.stringify(copy)) : null, sweep, touchMin, fresh: p.bool("fresh"), density: !p.bool("no-density"), tv: wantTv && !!tvBrowser, hover: wantHover, fold: wantFold,
  };
  let cachedN = 0;
  try {
    for (const t of targets) {
      let base = t;
      let served: { root: string; origin: string } | undefined;
      if (!/^https?:/i.test(t)) {
        const root = serveRoot(t);
        if (!servers.has(root)) {
          const s = await startServer(root);
          servers.set(root, { origin: s.origin, close: () => s.server.close() });
        }
        base = urlFor(servers.get(root)!.origin, root, t);
        served = { root, origin: servers.get(root)!.origin };
      }
      const states = statesFor(t);
      for (const q of queries) {
        // Chuỗi truy vấn đứng trước neo: "/#/cai-dat" thêm "dk=dem" ở cuối thì thành một phần của neo và trang không bao giờ thấy.
        const [head, hash] = [base.replace(/#.*$/, ""), /#.*$/.exec(base)?.[0] ?? ""];
        const url = q ? `${head}${head.includes("?") ? "&" : "?"}${q}${hash}` : base;
        // Trạng thái đầu (không thao tác) rồi từng trạng thái trong tệp steps: mỗi cái một dòng phán quyết.
        for (const state of [undefined, ...states]) {
          const pageLabel = `${/^https?:/i.test(t) ? t : relative(rt.cwd, t).replace(/\\/g, "/")}${q ? `?${q}` : ""}`;
          const label = `${pageLabel}${state ? ` #${state.name}` : ""}`;
          if (plan && !plan.items.some((i) => i.page === pageLabel && i.state === state?.name)) continue;
          const r = newReport(label);
          let shotsDir: string | undefined;
          if (shotsBase) {
            // Tên theo đường dẫn tương đối (không chỉ tên tệp): blocks/html/x.html và blocks/react/dist/x.html không ghi đè nhau.
            const stem = /^https?:/i.test(t) ? t.replace(/^https?:\/\//i, "") : relative(rt.cwd, t).replace(/\.html?$/i, "");
            shotsDir = join(shotsBase, shotSlug(stem, q, state?.name) || basename(t, extname(t)));
            mkdirSync(shotsDir, { recursive: true });
          }
          // Mở dạng data: URL không mang query, nên chỉ cần một lần mỗi tệp: trạng thái đầu của query đầu.
          const standalone = !p.bool("no-standalone") && !/^https?:/i.test(t) && !state && q === queries[0] ? t : undefined;
          // Thẻ meta viewport không đổi theo query hay trạng thái: báo một lần mỗi trang, ở trạng thái đầu của query đầu. Đích chạm và tai thỏ thì
          // có ở mọi query và mọi trạng thái, trừ khổ mà trạng thái không có.
          const meta = !state && q === queries[0];
          const has = (v: Size | undefined): v is Size => !!v && (!state?.viewports || state.viewports.includes(v.w));
          const touch: TouchJob[] = [
            ...(has(phone) ? [{ size: phone, viewport: meta, touch: touchMin, safe: engine === "chromium" }] : []),
            ...(has(tablet) ? [{ size: tablet, viewport: false, touch: touchMin, safe: false }] : []),
          ].filter((x) => x.viewport || x.touch > 0 || x.safe);
          jobs.push({ url, label, r, touch, ...(shotsDir ? { shotsDir } : {}), ...(state ? { state } : {}), ...(standalone ? { standalone } : {}), ...(served ? { served } : {}) });
        }
      }
    }
    // Trạng thái của mã không còn trong lượt này (tệp steps đã đổi, --no-steps): không có gì để đo, không được in "pass: 0 pages".
    if (plan && !jobs.length) {
      fail(`--recheck: not measured by this command: ${plan.items.map((i) => `${i.page}${i.state ? ` #${i.state}` : ""}`).join(", ")}`, "VALIDATION_ERROR", ["The state is gone from the steps file, or --no-steps / --steps hides it: run the same command without --recheck"]);
    }
    const runJob = async (job: Job, w: Watch, shared: Browser): Promise<void> => {
      const { url, label, r, shotsDir, state, standalone, touch, served } = job;
      const browser = w.over(shared);
      // Bộ đệm (N7): trang cục bộ không đổi kể từ lần đo trước thì dùng lại kết quả. Khoá gồm mọi thứ quyết định kết quả
      // trừ nội dung tệp; nội dung các tệp mà trang đã nạp được băm trong mục và phải còn nguyên.
      const key = cacheDir && served
        ? cacheKey({ fp: runPrint, label, root: served.root, state: state ?? null, standalone: !!standalone, touch, shots: shotsDir ?? null })
        : undefined;
      if (key && readCache) {
        const e = readEntry<CachedReport>(cacheDir!, key);
        if (e && entryValid(e)) {
          restoreReport(r, e.report);
          cachedN++;
          return;
        }
      }
      // Ảnh đánh số của lượt trước: trang đã hết phát hiện thì không được để ảnh cũ nằm lại.
      if (shotsDir) for (const f of readdirSync(shotsDir)) if (/^marked-.*\.png$/.test(f)) rmSync(join(shotsDir, f), { force: true });
      // Trạng thái sau thao tác: ảnh mờ tính từ srcset ở khổ điện thoại (mật độ 2) và khổ rộng nhất (1,25).
      // Trạng thái chỉ hiện ở vài khổ thì lấy trong các khổ đó: `"viewports": [320]` từng không được đo mà bảng vẫn ghi ok.
      const own = viewports.filter((w) => !state?.viewports || state.viewports.includes(w));
      const handset = phone && own.includes(phone.w) ? phone.w : Math.max(0, ...own.filter((w) => w <= PHONE_MAX));
      const broad = Math.max(0, ...own);
      const densityState = state && !p.bool("no-density") ? [...(handset ? [{ w: handset, dpr: 2 }] : []), ...(broad > PHONE_MAX ? [{ w: broad, dpr: 1.25 }] : [])] : [];
      // Impeccable tự mở trang theo URL, không phát lại được thao tác: chỉ chạy ở trạng thái đầu. Khổ rộng nhất, 390 và
      // 320 (khổ hẹp nhất là nơi bố cục gãy trước: ở 320 nó bắt được ô số tràn 39px của khối hero, 15/11/2026).
      // Mỗi bề rộng một lần, chiều cao chỉ theo bề rộng (`impViewports`): --recheck ở 390 quét đúng 390x844 như lượt đủ.
      // Màn trên 2560 thì Impeccable phải thấy đúng chiều cao, không thì luật phóng theo màn không chạy.
      const impWidths = impViewports(viewports, heights);
      const imp = impBin && !state
        ? Promise.all(impWidths.map(async (vp) => ({ vp, res: await runImpeccable(impBin, url, vp, impEnv, w.stop) })))
        : Promise.resolve([]);
      let lost: string | undefined;
      const pageOpts: PageOpts = { viewports, heights, schemes, focusStops, axeSource, fresh: p.bool("fresh"), safeMeasured: touch.some((x) => x.safe), ...(sweep.length ? { sweep, sweepFrom } : {}), ...(copy ? { copy } : {}), ...(shotsDir ? { shotsDir } : {}), ...(state ? { state } : {}), ...(densityState.length ? { densityState } : {}), ...(standalone ? { standalone } : {}) };
      for (let again = false; ; again = true) {
        try {
          await checkPage(browser, url, label, pageOpts, r);
        } catch (e) {
          // Một trang không mở được thì chỉ trang đó trượt; các trang khác vẫn đo. Lỗi nào cũng chờ Impeccable xong, để không
          // còn tiến trình con chạy sau khi trình duyệt đã đóng.
          await w.aside(imp);
          let moved = e instanceof PageMovedError ? e.moved : await movedTo(e, () => r.moved);
          // Không thấy sự kiện nào thì chính trang này vừa nạp lại.
          if (!moved && leftPage(e)) moved = { to: url, after: 1 };
          if (e instanceof PageLoadError) {
            loadFailed.set(job, e.message);
            add(r, "hard", "render", "page", `page did not load: ${e.message.slice(label.length + 2, label.length + 202)}`, "load");
            lost = "the page did not load";
          } else if (moved) {
            wipe(r);
            // Chuyển sớm: đo lại từ đầu một lần, lần này đợi nó chuyển xong rồi mới đo. Kết quả nhờ vậy không tuỳ máy nhanh hay chậm.
            if (!again && moved.after > 0 && moved.after <= EARLY_MOVE_MS) {
              waitForMove(url, moved);
              continue;
            }
            const how = sameAddress(moved.to, url) ? "reloaded" : `went to ${shortUrl(moved.to)}`;
            add(r, "hard", "render", "page", `the page ${how} by itself while it was being measured, so it was not checked: check the page it goes to, or give an address that stays (for a page that refreshes itself, a query that turns the refresh off)`, "load");
            lost = "the page did not stay";
          } else throw e;
        }
        break;
      }
      if (r.off) return;
      if (!lost && !r.seen.size) lost = [...r.findings.values()].some((f) => f.check === "steps") ? "its steps did not reach this state at any size" : "the page shows nothing";
      // Các lượt nạp phụ, mỗi lượt một ngữ cảnh riêng: nợ những phép đo nào ở lần vẽ nào, và cách chạy.
      const extra = (checks: CheckId[], at: string | string[], fn: () => Promise<void>): Extra => ({ owed: checks.flatMap((c) => [at].flat().map((a): [CheckId, string] => [c, a])), run: () => optional(r, checks, at, fn) });
      const extras: Extra[] = touch.map((t) => ({ owed: touchOwed(t), run: () => touchPass(browser, url, t, state?.do, r) }));
      if (!state && !p.bool("no-density")) {
        // Mật độ 2 và 1,25: mỗi mật độ một lần nạp; trạng thái sau thao tác thì tính từ srcset trong measureRender.
        for (const z of DENSITY_SIZES) {
          const at = `light/${z.w}x${z.h}@${z.dpr}x`;
          extras.push(extra(["image-density", "overflow"], at, async () => {
            const d = await densityPass(browser, url, z, r.deps);
            if (d.overflow) add(r, "hard", "overflow", `${z.w}px`, `${d.overflow} at ${z.dpr}x`, at);
            for (const h of d.hits) add(r, "soft", "image-density", h.where, h.detail, at);
            if (unread(d)) gap(r, [["image-density", at]], unread(d));
          }));
        }
      }
      // Máy gập mở nửa chừng (hồ sơ devices): mỗi khổ gập một lần nạp.
      if (!state && wantFold) {
        extras.push(extra(["fold"], FOLD_SIZES.map(foldAt), async () => {
          const f = await foldPass(browser, url, r.deps);
          for (const h of f.findings) add(r, "soft", "fold", h.where, h.detail, h.at);
          if (f.lines) r.foldLines = f.lines;
          if (!f.emulated) throw new Error("this browser did not take the fold emulation (viewport segments)");
        }));
      }
      if (!state && wantHover) {
        extras.push(extra(["hover-only"], "nohover/1280", async () => {
          const h = await hoverOnlyPass(browser, url, r.deps);
          for (const f of h.findings) add(r, "soft", "hover-only", f.where, f.detail, "nohover/1280");
          if (h.note) r.notes.push(h.note);
        }));
      }
      // TV: mỗi khổ một lần nạp trong trình duyệt TV; trạng thái sau thao tác thì không (như mật độ).
      if (!state && tvBrowser && wantTv) {
        const tvHere = w.over(tvBrowser);
        for (const z of given) {
          const at = `light/${z.w}x${z.h}`;
          extras.push(extra(["tv-text", "tv-safe", "tv-nav"], at, async () => {
            for (const h of await tvPass(tvHere, url, z, r.deps, (n) => void (r.notes.includes(n) || r.notes.push(n)))) add(r, "soft", h.check, h.where, h.detail, at);
          }));
        }
        const z = given.at(-1)!;
        const at = `light/${z.w}x${z.h}`;
        extras.push(extra(["tv-engine"], at, async () => {
          for (const h of await oldEnginePass(tvHere, url, z, r.deps)) add(r, "soft", "tv-engine", h.where, h.detail, at);
        }));
      }
      // Lượt chính không có gì để đo (trắng, không mở được): mỗi lượt phụ cũng sẽ đợi hết giờ trên cùng màn trắng đó. Ghi nợ rồi thôi.
      if (lost) gap(r, extras.flatMap((x) => x.owed), "", `nothing else was measured: ${lost}`);
      else {
        try {
          for (const x of extras) await x.run();
        } catch (e) {
          await w.aside(imp); // như ở trên: đo lại thì engine cũng chạy lại
          throw e;
        }
      }
      // Trang không đứng yên thì engine cũng đo một trang nào đó khác dưới tên này.
      const impRes = lost === "the page did not stay" ? [] : await w.aside(imp);
      if (lost === "the page did not stay" && impWidths.length && impBin && !state) r.gaps.push({ check: "impeccable" });
      // Lỗi ở mọi khổ: trang này chưa được Impeccable đo (đến 14/12/2026 bảng vẫn ghi "ok", trên CI chưa luật nào từng chạy).
      // Một ghi chú gộp cho cả lượt thay cho ghi chú từng khổ. Lỗi ở vài khổ: trang đã đo, nhưng khổ đó là chỗ hổng (phát
      // hiện cũ ở khổ đó không phải đã sửa) và mỗi khổ một ghi chú. Trang không mở được thì engine cũng không mở được: khỏi nói lại.
      const impBad = impRes.filter((x) => x.res.error);
      const impAll = impRes.length > 0 && impBad.length === impRes.length;
      if (impRes.length > impBad.length) r.done.add("impeccable");
      if (impAll && !lost) r.engineError = `${impRes[0]!.vp}: ${impRes[0]!.res.error}`;
      for (const x of impBad) r.gaps.push({ check: "impeccable", render: `light/${x.vp.split("x")[0]}` });
      for (const { vp, res } of impRes) {
        if (res.error && !impAll) r.notes.push(`impeccable ${vp}: ${res.error}`);
        for (const f of res.findings ?? []) {
          if (f.antipattern === "text-occlusion" && await acrossModal(browser, url, vp, f)) continue;
          add(r, impGate(f), "impeccable", f.antipattern, (f.snippet ?? f.name ?? "").slice(0, 200), `light/${vp.split("x")[0]}`);
        }
      }
      if (noEngine) r.notes.push("impeccable: engine not found, run `design-kit setup` (downloads the pinned engine) or set IMPECCABLE_BIN; --no-impeccable leaves it out on purpose");
      r.gaps = settleGaps(r.gaps, r.done);
      if (shotsDir) r.notes.push(`screenshots: ${relative(rt.cwd, shotsDir).replace(/\\/g, "/")} (${r.shots})`);
      // Không đệm khi kết quả có thể là tạm: Impeccable hỏng, mạng bận, phép đo phụ không chạy được, hay có lỗi cứng
      // `errors`/`render` (tài nguyên ngoài máy không tải được lúc này; trang tự sửa xong thì lần sau phải đo lại).
      const transient = w.stop.aborted || w.cut() || r.gaps.length > 0 || r.notes.some((n) => n.startsWith("network still busy"))
        || stepsTimedOut(r) || [...r.findings.values()].some((f) => f.gate === "hard" && (f.check === "errors" || f.check === "render"));
      if (key && served && !transient && !r.noCache) {
        // Mỗi URL một nội dung trong cả lượt đo: nhận hai nội dung khác nhau (tệp sửa giữa chừng) hay không đọc được thì
        // không đệm.
        const deps: Array<{ path: string; sha: string }> = [];
        let consistent = true;
        for (const [u, list] of r.deps) {
          // Mọi ngữ cảnh của trang đã đóng nên băm nào cũng phải xong rồi: cái còn treo là không đọc được.
          const got = new Set(await within(Promise.all(list), 2_000, ["unreadable"]));
          const path = depPath(u, served.origin, served.root);
          if (!path) continue;
          if (got.size !== 1 || got.has("unreadable")) consistent = false;
          deps.push({ path, sha: [...got][0]! });
        }
        const shots = shotsDir ? readdirSync(shotsDir).filter((f) => f.endsWith(".png")).map((f) => join(shotsDir, f)) : [];
        if (consistent) writeEntry(cacheDir!, key, deps, shots, saveReport(r));
      }
    };
    const loadFailed = new Map<Job, string>();
    let next = 0;
    // Lỗi bất ngờ ở một trang chỉ mất trang đó (22/12/2026: trước đây mất cả lượt, kể cả trang đã đo xong). Trang nào cũng hỏng thì là lỗi
    // của lệnh: ném lỗi đầu tiên.
    const crashed = new Map<Job, unknown>();
    /** Trang mất ngang giữa lúc đo (trình duyệt sập, đang tắt). */
    const severed = new Set<Job>();
    /** Trang thôi trả lời giữa chừng. */
    const silent = new Set<Job>();
    const measure = async (job: Job, browser: Browser): Promise<void> => {
      loadFailed.delete(job);
      crashed.delete(job);
      severed.delete(job);
      silent.delete(job);
      try {
        await untilSilent((w) => runJob(job, w, browser).finally(() => void (w.cut() && !w.stop.aborted && severed.add(job))));
      } catch (e) {
        if (e instanceof SilentError) {
          silent.add(job);
          loadFailed.delete(job);
          job.r = newReport(job.label); // lượt bỏ dở có thể còn ghi vào sổ cũ
          add(job.r, "hard", "render", "page", `the page gave ${e.message}, so it was not checked: look for a script that never ends`, "load");
          return;
        }
        crashed.set(job, e);
        wipe(job.r);
        add(job.r, "hard", "render", "page", `not checked, the gate failed on this page: ${(e as Error).message.split("\n")[0]!.slice(0, 200)}`, "load");
      }
    };
    const workers = Math.min(jobsN, jobs.length);
    const late = new Map<string, Job[]>();
    const orphans: Array<[Job, Browser]> = [];
    const mute: Job[] = [];
    await Promise.all(
      Array.from({ length: workers }, async (_, worker) => {
        while (next < jobs.length) {
          const job = jobs[next++]!;
          const browser = pool.of(worker);
          await measure(job, browser);
          if (silent.has(job)) mute.push(job);
          else if (severed.has(job) || crashed.has(job)) {
            orphans.push([job, browser]);
            // Đang tắt dở thì đợi nó tắt hẳn: lấy trang sau ngay thì trang đó cũng bị cắt.
            for (let i = 0; i < 30 && severed.has(job) && browser.isConnected(); i++) await new Promise((k) => setTimeout(k, 100));
          } else if (workers > 1 && stepsTimedOut(job.r)) late.set(lateKey(job.r, job.state?.name), [...(late.get(lateKey(job.r, job.state?.name)) ?? []), job]);
        }
      }),
    );
    // Trong một trình duyệt mới: cái cũ có thể đang tắt dở, mà lúc đó nó vẫn mở được thêm trang rồi mới cắt (27/12/2026). Máy hết bộ nhớ, không mở thêm được thì
    // dùng lại cái cũ.
    const alone = async (job: Job, why: string): Promise<void> => {
      wipe(job.r);
      const own = await another().catch(() => undefined);
      await measure(job, own ?? pool.of(0));
      await own?.close();
      job.r.notes.push(`${why} was measured again alone`);
    };
    // Mỗi trang một lần: chính trang làm sập trình duyệt thì sập lần nữa và giữ lỗi cứng. Lỗi khác mà lần hai vẫn đúng lời đó thì những trang cùng lời khỏi thử.
    /** Lời lỗi của cổng ở trang này, bỏ địa chỉ đi để so các trang với nhau. */
    const said = (job: Job): string | undefined => (crashed.get(job) as Error | undefined)?.message.split("\n")[0]!.replace(/https?:\S+/g, "");
    const sure = new Set<string | undefined>();
    for (const [job, browser] of orphans) {
      const [cut, first] = [severed.has(job), said(job)];
      if (!cut && sure.has(first)) continue;
      const why = !cut ? "the gate failed on this page" : browser.isConnected() ? "the page was cut off while it was open" : "the browser closed or crashed while this page was open";
      await alone(job, `${why}, so it`);
      if (!cut && said(job) === first) sure.add(first);
    }
    // Im có thể chỉ vì máy quá bận. Đo riêng mà vẫn im thì lỗi ở trang, và mỗi lần thử tốn vài phút: các địa chỉ khác của cùng tệp khỏi thử.
    const stuck = new Set<string>();
    let quiet = LATE_MAX;
    for (const job of workers > 1 ? mute : []) {
      const busy = `the page gave no answer while ${workers} pages were measured at once`;
      const file = job.url.replace(/[?#].*$/, "");
      const skip = stuck.has(file) ? "another address of the same file gave none on its own either" : quiet-- <= 0 ? `${LATE_MAX} pages were measured again alone` : undefined;
      if (skip) job.r.notes.push(`${busy}; ${skip}, so this one was not tried again: check it with --jobs 1`);
      else await alone(job, `${busy}, so it`);
      if (silent.has(job)) stuck.add(file);
    }
    // Thao tác hết giờ trong lúc nhiều trang cùng đo có thể chỉ là máy bận (26/12/2026: tro-chuyen #dong-y trượt một lần với 12 trang cùng lúc,
    // chạy riêng thì đạt 4/4): đo lại từng cái khi không còn gì khác chạy. Cùng một bước hỏng ở nhiều trang thì thử một trang trước, vẫn hỏng
    // là bộ chọn sai: mỗi lần đo lại một bước sai tốn hàng chục giây.
    let tries = LATE_MAX;
    for (const group of late.values()) {
      for (const job of group) {
        if (tries-- <= 0) {
          job.r.notes.push(`a step timed out while ${workers} pages were measured at once; ${LATE_MAX} states were measured again alone and this one was not: check it with --jobs 1`);
          continue;
        }
        await alone(job, `a step timed out while ${workers} pages were measured at once, so this state`);
        if (stepsTimedOut(job.r)) break;
      }
    }
    if (crashed.size === jobs.length) throw [...crashed.values()][0];
    // Không trang nào mở được (máy chủ dev chưa chạy, sai URL): lỗi của lệnh, không phải phán quyết về giao diện.
    if (loadFailed.size === jobs.length) fail([...loadFailed.values()][0]!, "LOAD_FAILED", ["Check the URL or that the dev server is running"]);
  } finally {
    await pool.close();
    await tv?.close();
    for (const s of servers.values()) s.close();
  }

  const reports = jobs.map((j) => j.r);
  // WebKit trên Windows không phải Safari iOS thật: chỉ trang trắng, lỗi script và trạng thái không tới được là cứng, còn lại hạ xuống mềm (NT-02).
  if (engine === "webkit") {
    for (const r of reports) for (const f of r.findings.values()) if (f.gate === "hard" && !["render", "errors", "steps"].includes(f.check)) f.gate = "soft";
  }
  const isSkipped = (id: string): boolean =>
    (id === "impeccable" && p.bool("no-impeccable")) || (id === "standalone" && !jobs.some((j) => j.standalone)) || (id === "copy" && !copy) || (id === "viewport" && !phone) ||
    (id === "input-zoom" && !viewports.some((w) => w <= PHONE_MAX)) || (id === "virtual-keyboard" && ![...focusWidths(viewports)].some((w) => w <= PHONE_MAX)) || (id === "touch" && !(touchMin && (phone || tablet))) || ((id === "text-zoom" || id === "text-scale") && engine === "webkit") ||
    (id === "screen-scale" && ![...given, ...sweep].some((v) => screenFactor(v.w, v.h) >= SCALE_FROM)) ||
    (id === "image-density" && p.bool("no-density")) ||
    (id.startsWith("tv-") && (!wantTv || !tvBrowser || !jobs.some((j) => !j.state))) ||
    (id === "hover-only" && (!wantHover || !jobs.some((j) => !j.state))) ||
    (id === "safe-inset" && (!phone || engine !== "chromium")) ||
    (id === "fold" && (!wantFold || !jobs.some((j) => !j.state)));
  // Không thấy engine mà cũng không ai tắt nó bằng cờ: chưa đo, không phải cố ý bỏ qua. Ghi nợ ở đây chứ không ở lúc đo, vì trang còn chỗ chưa đo thì
  // không vào bộ đệm, mà máy chưa có engine vẫn cần bộ đệm.
  if (noEngine) for (const j of jobs) if (!j.state && !j.r.off) j.r.gaps.push({ check: "impeccable" });
  const idOf = (r: PageReport, f: Finding): string => findingId({ page: r.target, check: f.check, where: f.where, detail: f.detail });
  // Trước khi gỡ miễn trừ: thêm hay bớt một dòng miễn trừ không phải là "đã sửa".
  const nowRun: Run = {
    v: 1,
    at: new Date().toISOString(),
    sizes: given.map((v) => `${v.w}x${v.h}`),
    schemes,
    opts: optsOf(sweep.length > 0),
    pages: reports.filter((r) => !r.off).map((r) => r.target),
    skipped: CHECKS.map(([id]) => id).filter(isSkipped),
    unmeasured: reports.flatMap((r) => [
      ...r.gaps,
      // Tràn chỉ thấy ở hai lượt mật độ: lượt này tắt chúng (--no-density) thì vắng không phải là đã sửa.
      ...(p.bool("no-density") ? DENSITY_SIZES.map((z) => ({ check: "overflow", render: `light/${z.w}x${z.h}@${z.dpr}x` })) : []),
    ].map((g) => ({ page: r.target, ...g }))),
    findings: reports.flatMap((r) => [...r.findings.values()].map((f) => ({ id: idOf(r, f), gate: f.gate, page: r.target, check: f.check, where: f.where, detail: f.detail, renders: [...f.renders] }))),
  };
  // Phép đo này phải cho kết quả ở những trang nào. Trang không có gì để đo (trắng, không mở được) không tính: dòng `render` đã nói.
  const dueOn = (id: CheckId, j: Job): boolean => {
    if (ONLY[id] === "first" ? !!j.state : ONLY[id] === "state" && !j.state) return false;
    if (id === "viewport") return j.touch.some((t) => t.viewport);
    if (id === "standalone") return !!j.standalone;
    if (id === "touch") return j.touch.some((t) => t.touch > 0);
    if (id === "safe-inset") return j.touch.some((t) => t.safe);
    return !j.r.off;
  };
  const gapCount = (id: CheckId): GapCount => {
    const seen = jobs.filter((j) => dueOn(id, j) && (j.r.seen.size > 0 || id === "render" || id === "errors" || id === "steps"));
    const whole = seen.filter((j) => j.r.gaps.some((g) => g.check === id && g.render === undefined)).length;
    const part = seen.filter((j) => j.r.gaps.some((g) => g.check === id && g.render !== undefined && g.where === undefined)).length;
    const rules = seen.filter((j) => j.r.gaps.some((g) => g.check === id && g.where !== undefined)).length;
    return { due: seen.length, whole, part, rules, blank: jobs.some((j) => dueOn(id, j)) && !seen.length };
  };
  // Miễn trừ có lý do: gỡ phát hiện mềm đã được xét trước khi đếm (N8).
  const wv = applyWaivers(reports, waivers);
  // ---- Tổng hợp TOON ----
  const count = (r: PageReport, g: Gate) => [...r.findings.values()].filter((f) => f.gate === g).length;
  const hardPages = reports.filter((r) => count(r, "hard") > 0).length;
  const stateJobs = jobs.filter((j) => j.state).length;
  // Trạng thái không có khổ nào trong lượt này chưa được đo: không đếm vào "pass".
  const off = reports.filter((r) => r.off).length;
  const measured = reports.length - off;
  const ofStates = stateJobs > off ? ` (${stateJobs - off} of them states after steps)` : "";
  // Bảng kiểm tra (trang đầu nếu một trang; gộp nếu nhiều).
  const rows = CHECKS.map(([id, gate]) => {
    const of = (g: Gate) => reports.reduce((s, r) => s + [...r.findings.values()].filter((f) => f.check === id && f.gate === g).length, 0);
    const gaps = isSkipped(id) ? { due: 0, whole: 0, part: 0, blank: false } : gapCount(id);
    const result = isSkipped(id) ? "skipped" : ONLY[id] === "state" && !stateJobs ? "none: no steps file" : resultCell(of("hard"), of("soft"), gaps);
    return { check: id, gate, result, gaps };
  });
  const impRow = rows.find((x) => x.check === "impeccable")!;
  // Phép đo cứng chưa cho kết quả thì chưa ai biết trang có đạt không: dòng đầu, cột verdict và mã thoát của --strict nói cùng một điều (tới
  // 31/12/2026 engine hỏng ở mọi trang mà vẫn "pass", thoát 0). Chỉ thiếu vài khổ thì vẫn là đã đo, bảng nói thiếu ở đâu.
  const open = statusGaps(rows);
  const hardIds = new Set<string>(CHECKS.filter(([, gate]) => gate === "hard").map(([id]) => id));
  // Hỏi một trang mà chỉ gặp cửa đăng nhập: số đo là của cửa đăng nhập. Trang đó có tệp steps (tự đăng nhập rồi đi tiếp) thì các trạng thái mới là thứ cần đo.
  const stepped = new Set(jobs.filter((j) => j.state && !j.r.off).map((j) => j.url));
  const firsts = new Set(jobs.filter((j) => !j.state && !j.r.off).map((j) => j.r));
  const shut = new Set(jobs.filter((j) => firsts.has(j.r) && j.r.landed?.signIn && !stepped.has(j.url)).map((j) => j.r));
  const elsewhere = [...firsts].filter((r) => r.landed && !shut.has(r)).length;
  const pageOpen = (r: PageReport): boolean => r.gaps.some((g) => hardIds.has(g.check) && !isSkipped(g.check) && (g.render === undefined || g.where !== undefined));
  const out: Record<string, unknown> = {
    status: `${hardPages ? `fail: ${hardPages} of ${measured} pages have hard failures${ofStates}` : `${open || shut.size ? "not fully measured" : "pass"}: ${measured} pages${ofStates}, 0 hard failures${open || shut.size ? " where measured" : ""}`}${open}${shut.size ? `; ${shut.size} not measured, only the sign-in page in front of ${shut.size > 1 ? "them" : "it"}` : ""}${elsewhere ? `; ${elsewhere} measured at another address, see pages` : ""}${off ? `; ${off} state${off > 1 ? "s" : ""} not rendered at these sizes` : ""}`,
    renders: `${schemes.join("+")} × ${given.map((v) => (v.h === heightFor(v.w) ? String(v.w) : `${v.w}x${v.h}`)).join("/")} px${sweep.length ? ` + ${sweep.length} swept sizes` : ""} via ${via}${p.bool("no-impeccable") ? "" : impRow.result === "not measured" ? ", impeccable not measured" : ", impeccable on"}${strayEngine ? ` (${strayEngine}, not the pinned ${ENGINE_VERSION})` : ""}`,
  };
  out["pages"] = reports.map((r) => ({
    page: r.target,
    verdict: (r.off ? "not measured" : count(r, "hard") ? "fail" : shut.has(r) ? "not measured" : pageOpen(r) ? "not fully measured" : "pass") + (r.landed && firsts.has(r) ? ` (on ${r.landed.to})` : ""),
    hard: count(r, "hard"),
    soft: count(r, "soft"),
  }));
  out["checks"] = rows.map(({ check, gate, result }) => ({ check, gate, result }));
  const all = reports.flatMap((r) =>
    [...r.findings.values()].map((f) => ({ ...f, page: r.target, id: idOf(r, f) })),
  ).sort((a, b) => (a.gate === b.gate ? 0 : a.gate === "hard" ? -1 : 1));
  const shown = all.slice(0, limit).map((f) => ({
    gate: f.gate,
    ...(reports.length > 1 ? { page: f.page } : {}),
    check: f.check,
    where: f.where,
    detail: f.detail,
    id: f.id,
    renders: [...f.renders].join(" "),
  }));
  const cols = p.global.fields;
  if (shown.length < all.length) out["count"] = `${shown.length} of ${all.length} total`;
  out["findings"] = shown.length ? (cols ? shown.map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => cols.includes(k)))) : shown) : "0 findings found";
  if (plan) {
    // Đo lại theo mã: mã nào không còn trong phát hiện là đã sửa. Không ghi đè lượt trước, vì lượt này chỉ đo một phần.
    const left = new Set(nowRun.findings.map((f) => f.id));
    // Trang trắng, không mở được hay không tới được trạng thái thì phát hiện nào cũng biến mất mà chưa ai sửa gì.
    const lost = lostPages(nowRun.findings);
    const ran = new Set(nowRun.pages);
    out["recheck"] = recheckIds!.map((raw) => {
      const id = raw.trim().toLowerCase().replace(/^#/, "");
      const was = prevRun!.findings.find((f) => f.id === id);
      const gone = !!was && inGap(nowRun.unmeasured ?? [], was);
      return { id, result: !was ? "unknown id" : left.has(id) ? "still there" : !ran.has(was.page) || lost.has(was.page) || nowRun.skipped.includes(was.check) || gone ? "not measured" : "fixed", page: was?.page ?? "", check: was?.check ?? "", where: was?.where ?? "" };
    });
  } else {
    if (prevRun) {
      const d = diffRuns(prevRun, nowRun);
      out["since_last"] = d.why ? `not compared: ${d.why}` : `${d.fixed.length} fixed, ${d.added.length} new, ${d.same} same on ${d.pages} page(s), last run ${prevRun.at.slice(0, 16).replace("T", " ")} UTC`;
      const brief = (l: typeof d.fixed) => l.slice(0, 8).map((f) => ({ id: f.id, page: f.page, check: f.check, where: f.where }));
      if (d.added.length) out["new_since_last"] = brief(d.added);
      if (d.fixed.length) out["fixed_since_last"] = brief(d.fixed);
    }
    try {
      saveRun(runFile, nowRun);
    } catch {
      /* thư mục chỉ đọc: không so được lần sau, không phải lỗi của trang */
    }
  }
  // Nhiều trang: bỏ số đo riêng của từng trang, gộp câu trùng nhau và nói rõ câu nào của trang nào.
  const notes = reports.length === 1
    ? reports[0]!.notes
    : mergeNotes(reports.map((r) => ({ page: r.target, notes: r.notes.filter((n) => !n.startsWith("lab vitals") && !n.startsWith("focus stops") && !n.startsWith("screenshots")) })));
  if (stateJobs) {
    const first = rows.filter((x) => ONLY[x.check] === "first" && x.result !== "skipped").map((x) => x.check);
    if (first.length) notes.push(`states (#name): these checks run on the initial state only: ${first.join(", ")}`);
  }
  const folded = reports.filter((r) => r.foldLines);
  if (folded.length) {
    const n = folded.length;
    const names = reports.length > 1 ? ` (${folded.slice(0, 4).map((r) => r.target).join(", ")}${n > 4 ? ", …" : ""})` : "";
    notes.push(`fold: ${n} page${n > 1 ? "s" : ""}${names} put ${folded.reduce((k, r) => k + r.foldLines!, 0)} lines of text across the fold of a half-folded foldable; fine when the device lies flat, harder to read folded like a book: keep the column on one side or split into two panes with @media (horizontal-viewport-segments: 2) and env(viewport-segment-*)`);
  }
  const failed = reports.filter((r) => r.engineError);
  if (failed.length) {
    const error = failed[0]!.engineError!;
    const which = reports.length > 1 ? ` (${failed.slice(0, 4).map((r) => r.target).join(", ")}${failed.length > 4 ? ", …" : ""})` : "";
    const noBrowser = /No Chrome|Browser was not found/i.test(error)
      ? ": set IMPECCABLE_BROWSER or DK_BROWSER to a Chromium executable, or run `npx playwright install chromium` (the gate hands that Chromium to the engine)"
      : "";
    notes.push(`impeccable: not measured on ${failed.length} of ${impRow.gaps.due} page${impRow.gaps.due > 1 ? "s" : ""}${which}, the engine failed at every size (${error})${noBrowser}`);
  }
  if (strayEngine) notes.push(`impeccable ran with ${strayEngine}, not the pinned ${ENGINE_VERSION}: it may miss what the pinned one reports, so its "ok" says less. Run \`design-kit setup --download\`, then the same command again`);
  if (notes.length || ignored.length) out["notes"] = [...ignored, ...notes];
  // Dữ kiện agent tự điền (data-assumed): không phải lỗi, nhưng chủ phải duyệt từng mục trước khi trang ra ngoài.
  // Một mục xuất hiện ở nhiều trạng thái, hay nhiều --query, của cùng trang chỉ ghi một lần.
  const seenAssumed = new Set<string>();
  const assumed = reports.flatMap((r) => {
    const page = pageOf(r.target);
    return r.assumed.flatMap((a) => {
      const k = `${page}|${a.where}|${a.text}`;
      if (seenAssumed.has(k)) return [];
      seenAssumed.add(k);
      return [{ ...(reports.length > 1 ? { page } : {}), where: a.where, text: a.text, note: a.note || "(no reason given)" }];
    });
  });
  if (assumed.length) out["assumed"] = assumed;
  if (cachedN) out["cache"] = `${cachedN} of ${jobs.length} pages unchanged since their last check: results reused (--no-cache measures again)`;
  if (wv.used.length) out["waived"] =wv.used.map((w) => ({ page: w.page, check: w.check, where: w.where, findings: w.count, reason: w.reason }));
  const waiverNotes = [
    ...wv.unused.map((w) => `waiver matches nothing (fixed? remove it): ${w.page} ${w.check} ${w.where}`),
    ...wv.refused.map((w) => `waiver not applied, a hard finding cannot be waived: ${w.page} ${w.check} ${w.where}`),
    ...wv.tooMany.map((pg) => `more than ${WAIVER_MAX_PER_PAGE} waivers for ${pg}: only the first ${WAIVER_MAX_PER_PAGE} apply; fix the page instead`),
  ];
  if (waiverNotes.length) out["notes"] = [...((out["notes"] as string[] | undefined) ?? []), ...waiverNotes];
  const help: string[] = [];
  if (assumed.length) help.push(`${assumed.length} fact(s) the agent filled in (data-assumed): list them for the owner to confirm or correct, then remove the attribute; a page with assumed facts is not ready to publish`);
  if (all.some((f) => f.check === "copy")) help.push("copy: rewrite flagged text with the owner's real details and words, or put data-copy-ok on the element when the wording is deliberate; lists in data/copy-tells.json");
  if (all.length && !plan) help.push("After a fix: design-kit check <same pages> --recheck <id,id> measures only those findings again");
  if (all.length > shown.length) help.push(`${all.length - shown.length} more findings: add --full`);
  if (all.some((f) => f.gate === "hard")) help.push("Fix hard failures, then rerun the same command; soft ones need a fix or a written reason");
  if (shut.size) {
    const [one] = shut;
    help.push(`${one!.target} sends people who are not signed in to ${one!.landed!.to}, so what was measured is the sign-in page: give steps that sign in and end on {"expect":…} (<page>.steps.json or --steps), or check that page under its own address`);
  }
  if (open) help.push(`Not a pass yet:${open} is unknown, not ok, and --strict exits 1 for it. The notes say why; fix that and run the same command again`);
  if (all.some((f) => f.check === "render" && f.gate === "hard" && /nothing visible|shows nothing/.test(f.detail))) {
    help.push("Blank page: read the `errors` rows, or open the page in a browser console. A component that needs a host app (Home Assistant card, widget) needs a test page that provides it: the host's custom elements, data and lang");
  }
  if (all.some((f) => f.check === "standalone" && f.where === "data: URL")) {
    help.push("standalone: a page opened in the Claude app's browser pane (a data: URL, no server) gets none of its linked CSS. Run `design-kit inline <page>` (CSS into the page, font links kept), or write why the page is only ever served over http and pass --no-standalone");
  }
  if (shotsBase) help.push(`Open the screenshots under ${relative(rt.cwd, shotsBase).replace(/\\/g, "/") || "."} and judge hierarchy before calling the page done`);
  // Nhắc dẫn đường mỗi lần chạy (chủ yêu cầu 09/11/2026): quy trình phức tạp đến mấy cũng phải dễ như phần hướng dẫn trong game.
  help.push("Guide like a game: your report names the task map (main tasks, where a first-time user hesitates) and the pattern covering each point: steps (trinh-tu), first-run checklist and just-in-time tips (bat-dau), empty state that teaches (trang-thai), Undo (thong-bao). Skill design-kit, section 2b");
  if (!stateJobs) help.push("Measure the states users reach by clicking (form errors, step 2, open dialog, first-run tips): add <page>.steps.json or pass ?state URLs with --query");
  out["help"] = help;
  if (p.bool("strict") && (hardPages || open || shut.size)) {
    process.exitCode = 1;
  }
  return out;
}
