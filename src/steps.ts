import { existsSync, readFileSync } from "node:fs";
import type { Page } from "playwright-core";
import { fail } from "./errors.js";
import { type NetWatch, settleThrough } from "./settle.js";
import { MAX_WIDTH, MIN_WIDTH } from "./sizes.js";

/**
 * Trạng thái sau tương tác (lỗi form, bước 3 của trình tự, hộp thoại mở, mẹo lần đầu…).
 * Cổng chỉ đo lần render đầu, nên mỗi trạng thái là một lần nạp trang mới rồi chạy các thao tác của nó,
 * sau đó đo đầy đủ như trang thường. Trạng thái độc lập với nhau: muốn bước 3 thì ghi đủ thao tác đến bước 3.
 */
export interface StepAction {
  click?: string;
  fill?: [string, string];
  check?: string;
  select?: [string, string];
  press?: string | [string, string];
  hover?: string;
  wait?: number;
  /** Thứ phải thấy sau các thao tác trước nó: bộ chọn, hay bộ chọn kèm chữ. */
  expect?: string | [string, string];
}
export interface StepState {
  name: string;
  do: StepAction[];
  /** Chỉ đo ở các khổ này (nút Menu chỉ có ở khổ hẹp ⇒ "viewports":[320,390]). */
  viewports?: number[];
}

export const STEPS_FORMAT =
  'Format: [{"name":"loi","do":[{"click":"#gui"}]}], optional "viewports":[320,390] for controls that exist only at some widths. Actions: click <sel>, fill [sel,text], check <sel>, select [sel,value], press <key>|[sel,key], hover <sel>, wait <ms>, expect <sel>|[sel,text] (what must be on screen by then; not there within 5 s is a hard finding)';

/**
 * Nhãn báo cáo của một trạng thái: trang, rồi " #tên". Chỉ nhận tên mà parseSteps cho phép: tệp "bao cao #2.html" và địa chỉ
 * "/#/trang" không phải trạng thái (25/11/2026, --recheck và miễn trừ từng cắt nhầm tên tệp).
 */
export function splitState(label: string): { page: string; state?: string } {
  const m = /^(.*) #([\w-]{1,40})$/.exec(label);
  return m ? { page: m[1]!, state: m[2]! } : { page: label };
}

const KINDS = ["click", "fill", "check", "select", "press", "hover", "wait", "expect"] as const;
const isSel = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isPair = (v: unknown): v is [string, string] => Array.isArray(v) && v.length === 2 && isSel(v[0]) && typeof v[1] === "string";

/** Đọc trạng thái từ JSON (chuỗi hoặc tệp). Sai định dạng ⇒ VALIDATION_ERROR (exit 2) kèm mẫu. */
export function parseSteps(raw: string, from: string): StepState[] {
  let data: unknown;
  try {
    // BOM: PowerShell 5.1 và Notepad ghi vào đầu tệp UTF-8, JSON.parse không nhận (25/11/2026).
    data = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch (e) {
    fail(`${from}: not valid JSON (${(e as Error).message.split("\n")[0]})`, "VALIDATION_ERROR", [STEPS_FORMAT]);
  }
  if (!Array.isArray(data) || data.length === 0) fail(`${from}: expected a non-empty array of states`, "VALIDATION_ERROR", [STEPS_FORMAT]);
  const names = new Set<string>();
  return data.map((s: unknown, i) => {
    const st = s as { name?: unknown; do?: unknown; viewports?: unknown };
    if (typeof st !== "object" || st === null || typeof st.name !== "string" || !/^[\w-]{1,40}$/.test(st.name)) {
      fail(`${from}: state ${i + 1} needs "name" made of letters, digits, - or _ (no accents)`, "VALIDATION_ERROR", [STEPS_FORMAT]);
    }
    if (names.has(st.name)) fail(`${from}: state name "${st.name}" is used twice`, "VALIDATION_ERROR");
    names.add(st.name);
    if (!Array.isArray(st.do) || st.do.length === 0) fail(`${from}: state "${st.name}" needs a non-empty "do" list`, "VALIDATION_ERROR", [STEPS_FORMAT]);
    const actions = st.do.map((a: unknown, j) => {
      const keys = typeof a === "object" && a !== null ? Object.keys(a) : [];
      const kind = keys[0] as (typeof KINDS)[number] | undefined;
      const v = kind ? (a as Record<string, unknown>)[kind] : undefined;
      const ok =
        keys.length === 1 &&
        kind !== undefined &&
        KINDS.includes(kind) &&
        (kind === "fill" || kind === "select"
          ? isPair(v)
          : kind === "press"
            ? isSel(v) || isPair(v)
            : kind === "expect"
              ? isSel(v) || (isPair(v) && isSel(v[1]))
              : kind === "wait"
                ? typeof v === "number" && v >= 0 && v <= 10_000
                : isSel(v));
      if (!ok) fail(`${from}: state "${st.name}" action ${j + 1} is not valid: ${JSON.stringify(a).slice(0, 80)}`, "VALIDATION_ERROR", [STEPS_FORMAT]);
      return a as StepAction;
    });
    if (st.viewports === undefined) return { name: st.name, do: actions };
    const vps = st.viewports;
    if (!Array.isArray(vps) || !vps.length || !vps.every((v) => Number.isInteger(v) && v >= MIN_WIDTH && v <= MAX_WIDTH)) {
      fail(`${from}: state "${st.name}" "viewports" must list widths between ${MIN_WIDTH} and ${MAX_WIDTH}`, "VALIDATION_ERROR", [STEPS_FORMAT]);
    }
    return { name: st.name, do: actions, viewports: vps as number[] };
  });
}

/** `--steps` nhận đường dẫn tệp hoặc JSON viết thẳng (bắt đầu bằng `[`). */
export function loadSteps(arg: string, resolvePath: (p: string) => string): StepState[] {
  if (arg.trim().startsWith("[")) return parseSteps(arg, "--steps");
  const p = resolvePath(arg);
  if (!existsSync(p)) fail(`--steps: not found: ${arg}`, "VALIDATION_ERROR", [STEPS_FORMAT]);
  return parseSteps(readFileSync(p, "utf8"), arg);
}

export function describeAction(a: StepAction): string {
  const [k, v] = Object.entries(a)[0] as [string, unknown];
  return `${k} ${Array.isArray(v) ? v.join(" → ") : String(v)}`;
}

/** Cú bấm hay phím cuối mà sau nó chỉ còn `wait`, `expect`: trạng thái là thứ trang bày ra sau đúng thao tác đó. */
export function lastPress(actions: StepAction[]): StepAction | undefined {
  const last = actions.findLastIndex((a) => a.click !== undefined || a.press !== undefined);
  return last < 0 || actions.slice(last + 1).some((a) => a.wait === undefined && a.expect === undefined) ? undefined : actions[last];
}

/**
 * Móc quan sát quanh các thao tác (aria-state, sổ focus của dialog-focus): phép đo cần thấy trang ngay trước và ngay sau một
 * lần bấm, mà runActions chỉ trả trang sau thao tác cuối. Móc hỏng thì bỏ qua: phép đo mềm không được làm hỏng trạng thái.
 * Móc `after` được phép chờ, nên chỉ chờ khi thật cần: trạng thái theo hẹn giờ của trang ("đang gửi" 900 ms) trôi qua trong lúc đó.
 */
export interface ActionWatch {
  /** Một lần, trước thao tác đầu. */
  start?(page: Page): Promise<void>;
  before?(page: Page, action: StepAction): Promise<void>;
  /** Chỉ gọi khi thao tác làm được. */
  after?(page: Page, action: StepAction): Promise<void>;
}

/** Đợi một thứ phải thấy tối đa ngần này, bằng hạn của một cú bấm. */
const EXPECT_MS = 5000;

/** Chữ để so: ghép dấu, gộp khoảng trắng (`\s` gồm cả khoảng trắng không ngắt), không kể hoa thường vì CSS có thể viết hoa cả dòng. */
const plain = (s: string): string => s.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("vi");

/** Trả câu nói vì sao chưa thấy, hay undefined khi đã thấy. Phần tử nào khớp bộ chọn, đang hiện và có chữ đó cũng được. */
async function awaitSeen(page: Page, want: string | [string, string]): Promise<string | undefined> {
  const [sel, text] = Array.isArray(want) ? want : [want, undefined];
  const until = Date.now() + EXPECT_MS;
  for (;;) {
    let why = "no element matches";
    try {
      const all = await page.$$(sel);
      if (all.length) why = all.length > 1 ? `none of the ${all.length} elements that match is visible` : "the element that matches is not visible";
      for (const e of all.slice(0, 50)) {
        if (!(await e.isVisible())) continue;
        if (text === undefined) return undefined;
        const says = await e.evaluate((x) => (x instanceof HTMLInputElement || x instanceof HTMLTextAreaElement ? x.value : ((x as HTMLElement).innerText ?? x.textContent ?? "")));
        if (plain(says).includes(plain(text))) return undefined;
        why = `it says "${says.replace(/\s+/g, " ").trim().slice(0, 80)}"`;
      }
    } catch (e) {
      const all = (e as Error).message;
      why = all.split("\n")[0]!.replace(/^[\w.$]+:\s*/, "").slice(0, 140);
      // Bộ chọn viết sai thì đợi cũng vô ích. Trang đang chuyển thì hỏi lại ở trang mới.
      if (/selector|while parsing|Unknown engine/i.test(all)) return why;
    }
    if (Date.now() >= until) return `not seen after ${EXPECT_MS / 1000} s, ${why}`;
    await page.waitForTimeout(100);
  }
}

/**
 * Chạy thao tác trên trang (bộ chọn của Playwright: CSS đi xuyên open shadow root, `text=…`, `role=button[name="…"]`).
 * Trả về mô tả lỗi của thao tác hỏng đầu tiên, hoặc undefined nếu chạy hết.
 */
export async function runActions(page: Page, actions: StepAction[], net: NetWatch, watch: ActionWatch[] = []): Promise<string | undefined> {
  /** Trả true khi một móc đã đợi hết hạn mà không thấy phần tử. */
  const tell = async (at: "start" | "before" | "after", action?: StepAction): Promise<boolean> => {
    let late = false;
    for (const w of watch) {
      try {
        if (at === "start") await w.start?.(page);
        else await w[at]?.(page, action!);
      } catch (e) {
        // Trang vừa chuyển, phần tử vừa bị gỡ: bỏ qua lần quan sát này.
        late ||= (e as Error).name === "TimeoutError";
      }
    }
    return late;
  };
  await tell("start");
  for (const a of actions) {
    // Móc đã đợi trọn 5 giây mà nút chưa hiện: thao tác chỉ thử thêm một giây, không đợi lại từ đầu.
    const timeout = (await tell("before", a)) ? 1000 : 5000;
    try {
      if (a.click !== undefined) await page.click(a.click, { timeout });
      else if (a.fill) await page.fill(a.fill[0], a.fill[1], { timeout });
      else if (a.check !== undefined) await page.check(a.check, { timeout });
      else if (a.select) await page.selectOption(a.select[0], a.select[1], { timeout });
      else if (Array.isArray(a.press)) await page.press(a.press[0], a.press[1], { timeout });
      else if (a.press !== undefined) await page.keyboard.press(a.press);
      else if (a.hover !== undefined) await page.hover(a.hover, { timeout });
      else if (a.wait !== undefined) await page.waitForTimeout(a.wait);
      else if (a.expect !== undefined) {
        const why = await awaitSeen(page, a.expect);
        if (why) return `${describeAction(a)} failed: ${why}`;
      }
    } catch (e) {
      const msg = (e as Error).message.split("\n")[0]!.replace(/^\w+\.\w+:\s*/, "");
      return `${describeAction(a)} failed: ${msg.slice(0, 140)}`;
    }
    await tell("after", a);
  }
  // Thao tác có thể gọi mạng (gửi form, tải thêm hàng): đợi mạng im và hai khung hình, không chờ cố định.
  // Trạng thái chỉ hiện sau một hẹn giờ của trang (giả lập "đang gửi" 900 ms) thì tệp steps phải ghi `wait`.
  // Thao tác mở trang khác (gửi form, bấm liên kết) là trạng thái cần đo: đợi trang đó, không phải lỗi.
  await settleThrough(page, net);
  return undefined;
}
