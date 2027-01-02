import type { Browser, BrowserContext, BrowserContextOptions, Page, Request, Response } from "playwright-core";
import { sha } from "./cache.js";
import { installHold } from "./hold.js";
import { installVitals, probeVisible } from "./probe.js";
import { fontsReady, LATE_MS, leftPage, MOVES_MAX, type NetWatch, settlePage, watchNetwork } from "./settle.js";
import { within } from "./silent.js";

/**
 * Nạp trang. Mọi lần mở trang có đo đều đi qua đây hay `openPage` của check.ts, để không lần nào quên ba điều từng làm cổng nói sai:
 * ghi sổ phụ thuộc của bộ đệm, đợi nội dung đến muộn, và trang trắng thì không phải "đạt".
 */

/**
 * Sổ phụ thuộc của bộ đệm (N7): mỗi URL trên máy chủ cục bộ mà trang nhận, kèm băm của đúng thân phản hồi trang đã nhận ("missing"
 * khi ≥ 400, "unreadable" khi hỏng). Băm lúc nhận chứ không lúc job xong: tệp sửa giữa lượt đo không được đệm sai.
 */
export type DepBook = Map<string, Array<Promise<string>>>;

/** Ghi một tài nguyên của máy chủ cục bộ vào sổ. */
export function addDep(book: DepBook, u: string, h: Promise<string>): void {
  if (/^http:\/\/127\.0\.0\.1:\d+\//.test(u)) book.set(u, [...(book.get(u) ?? []), h]);
}

/**
 * Ghi mọi tài nguyên trang nhận. Gắn trước goto, ở MỌI lần mở trang có đo: CSS chỉ nạp trên màn chạm từng nằm ngoài sổ (25/11/2026),
 * rồi ảnh 2x chỉ nạp ở lượt mật độ (22/12/2026): sửa nó vẫn trúng đệm cũ. Trả hàm đợi mọi băm của trang này xong: phải gọi trước khi
 * đóng ngữ cảnh, không thì thân phản hồi chưa kịp đọc thành "unreadable" và cả trang mất bộ đệm.
 */
export function watchDeps(page: Page, book: DepBook): () => Promise<void> {
  const mine: Array<Promise<string>> = [];
  const note = (u: string, h: Promise<string>): void => {
    mine.push(h);
    addDep(book, u, h);
  };
  page.on("response", (s) => note(s.url(), s.status() >= 400 ? Promise.resolve("missing") : s.body().then((b) => sha(b), () => "unreadable")));
  page.on("requestfailed", (q) => note(q.url(), Promise.resolve("unreadable")));
  return async () => void (await Promise.all(mine));
}

/**
 * Nội dung có thể đến sau khi mạng đã rảnh: card đợi thư viện rồi mới vẽ, trang dựng bằng setTimeout. Đo ngay
 * thì gặp trang trắng và mọi phép đo đều "đạt". Đợi tới khi có chữ hoặc đồ hoạ, tối đa LATE_MS.
 * Trả về số ms tính từ lúc mạng rảnh tới khi nội dung hiện, 0 nếu có sẵn, -1 nếu hết giờ vẫn trắng.
 */
export async function waitForContent(page: Page, idleAt: number): Promise<number> {
  const start = Date.now();
  const seen = async () => {
    const v = await page.evaluate(probeVisible);
    return v.text > 0 || v.media > 0;
  };
  if (await seen()) return 0;
  while (Date.now() - start < LATE_MS) {
    await page.waitForTimeout(250);
    if (await seen()) {
      const at = Date.now() - idleAt;
      // Nội dung vừa tới thường kéo theo font và ảnh: chờ font xong và một nhịp ngắn cho bố cục ổn định.
      await fontsReady(page);
      await page.waitForTimeout(500);
      return at;
    }
  }
  return -1;
}

/** Trang tự rời tài liệu cổng đang đo: tới đâu, và bao lâu sau khi cổng bắt đầu đo (0: chưa kịp đứng yên lần nào). */
export interface Moved {
  to: string;
  after: number;
}

/** Trang không chịu đứng yên ở một tài liệu (tự nạp lại mãi, chuyển vòng quanh). */
export class PageMovedError extends Error {
  constructor(readonly moved: Moved) {
    super(`the page keeps going to ${moved.to} by itself`);
  }
}

export interface DocWatch {
  /** Số tài liệu khung chính đã mở; `history.pushState` và neo không tính. */
  count(): number;
  /** Địa chỉ của tài liệu mới nhất, sau mọi chuyển hướng của máy chủ. */
  at(): string;
  /** Từ đây trang phải đứng yên: nó sang tài liệu khác thì đóng luôn, để không phép đo nào đo nhầm trang đích dưới tên trang này. */
  guard(): void;
  /** Cho phép chuyển trang: thao tác của một trạng thái, lượt ngoại tuyến tự nạp lại. */
  hold(): void;
  moved(): Moved | undefined;
}

/** Theo dõi tài liệu của khung chính. Gắn trước goto. */
export function watchDocs(page: Page, onMoved?: (m: Moved) => void): DocWatch {
  let count = 0;
  let at = "";
  let since = 0;
  /** Yêu cầu chuyển trang đang chờ. Nhớ đích danh: trang chuyển đi lúc còn tải dở thì tin nó bị huỷ tới sau tin hỏi trang mới. */
  let asked: Request | undefined;
  /** Yêu cầu đã có trả lời. Trang đổi địa chỉ (history) trong lúc đợi thì vẫn là tài liệu cũ, còn tài liệu mới luôn tới sau trả lời của nó. */
  let answered: Request | undefined;
  let moved: Moved | undefined;
  const mine = (q: Request): boolean => {
    try {
      return q.isNavigationRequest() && q.frame() === page.mainFrame();
    } catch {
      return false; // yêu cầu của service worker không có khung
    }
  };
  page.on("request", (q) => void (mine(q) && (asked = q)));
  page.on("response", (r) => void (asked && r.request() === asked && (answered = asked)));
  // Tải tệp xuống, HTTP 204: trang ở nguyên.
  page.on("requestfailed", (q) => void (q === asked && (asked = undefined)));
  page.on("framenavigated", (f) => {
    if (f !== page.mainFrame() || !asked || answered !== asked) return;
    asked = undefined;
    count++;
    at = f.url();
    if (!since || moved) return;
    moved = { to: at, after: Date.now() - since };
    onMoved?.(moved);
    void page.close().catch(() => undefined);
  });
  return { count: () => count, at: () => at, guard: () => void (since = Date.now()), hold: () => void (since = 0), moved: () => moved };
}

/** Trang nào từng tự chuyển sau khi cổng đã bắt đầu đo, và phải đợi thêm bao lâu để nó chuyển xong: mọi lần nạp sau của địa chỉ đó đợi trước. */
const PATIENCE = new Map<string, number>();
/** Trang chuyển trong ngần này thì đo lại từ đầu, đợi nó chuyển xong; chuyển muộn hơn là việc của trang (đếm ngược, làm mới định kỳ). */
export const EARLY_MOVE_MS = 2_000;
export const waitForMove = (url: string, m: Moved): void => void PATIENCE.set(url, m.after + 500);
/** Đã đo lại trang này một lần, có đợi nó chuyển: lần chuyển nữa không phải do cổng đo quá nhanh. */
export const waitedForMove = (url: string): boolean => PATIENCE.has(url);

/**
 * Đợi trang vừa mở đứng yên: `load`, font, mạng, nội dung đến muộn. Trang tự chuyển hay tự nạp lại trong lúc đó (chưa đăng nhập thì về
 * trang đăng nhập, có bản mới thì nạp lại một lần) thì đợi tài liệu mới; tới 22/12/2026 nó làm đổ cả lượt, mất luôn kết quả trang lành.
 * Xong thì canh: từ đó trang phải ở yên. `late` như waitForContent.
 */
export async function landed(page: Page, net: NetWatch, docs: DocWatch, url: string): Promise<{ capped: boolean; late: number }> {
  let more = PATIENCE.get(url) ?? 0;
  for (let i = 0; i <= MOVES_MAX; i++) {
    const n = docs.count();
    try {
      await page.waitForLoadState("load", { timeout: 45_000 });
      const { capped } = await settlePage(page, net);
      const late = await waitForContent(page, Date.now());
      if (more) await page.waitForTimeout(more);
      more = 0;
      if (docs.count() === n) {
        docs.guard();
        return { capped, late };
      }
    } catch (e) {
      if (!leftPage(e)) throw e;
    }
  }
  throw new PageMovedError({ to: docs.at(), after: 0 });
}

/** Mở địa chỉ. Trang chuyển đi trước cả `load` thì goto báo bị cắt ngang: không phải lỗi, `landed` đợi tiếp. */
export async function openUrl(page: Page, url: string): Promise<Response | null> {
  try {
    return await page.goto(url, { waitUntil: "load", timeout: 45_000 });
  } catch (e) {
    if (leftPage(e)) return null;
    throw e;
  }
}

/** Cùng một trang: bỏ `?`, `#`, và những khác biệt máy chủ hay tự sửa (`www.`, https, `/` cuối, `index.html`, `.html`). */
export function sameAddress(a: string, b: string): boolean {
  const plain = (u: string): string => {
    try {
      const x = new URL(u);
      return x.host.replace(/^www\./, "") + decodeURIComponent(x.pathname).replace(/(?:\/index)?(?:\.html?)?\/?$/i, "");
    } catch {
      return u.replace(/[?#].*$/, "");
    }
  };
  return plain(a) === plain(b);
}

/**
 * Trang mở ra có phải chỗ xin đăng nhập, thay cho địa chỉ được hỏi không. `password`: màn đang hiện một ô mật khẩu.
 * Địa chỉ được hỏi vốn là trang đăng nhập, hay chỉ thêm mã ngôn ngữ (`/gia` sang `/vi/gia`), thì không phải.
 */
export function signInInstead(asked: string, got: string, password: boolean): boolean {
  const SIGN_IN = /(?:^|[/_.#-])(?:log[-_]?in|log[-_]?on|sign[-_]?in|dang[-_]?nhap|sso|oauth2?|auth|authorize|authenticate)(?=$|[/_.?-])/i;
  const HOST = /^(?:login|signin|accounts?|auth|sso|id)\./i;
  try {
    const [a, b] = [new URL(asked), new URL(got)];
    // Ứng dụng đi bằng neo để đường dẫn sau dấu #: "#/dang-nhap".
    const path = (u: URL): string => decodeURIComponent(u.pathname + (u.hash.startsWith("#/") ? u.hash : "")).replace(/(?:\/index)?(?:\.html?)?\/?$/i, "");
    const [from, to] = [path(a), path(b)];
    // Trang được hỏi thì xét đoạn cuối, trang tới thì xét phần khác: "/auth/kho" sang "/auth/login" vẫn là gặp cửa.
    const [there, here] = [to.split("/"), from.split("/")];
    const split = there.findIndex((s, i) => s !== here[i]);
    if (SIGN_IN.test(here.at(-1)!) || HOST.test(a.host)) return false;
    if (SIGN_IN.test(there.slice(split < 0 ? there.length : split).join("/")) || (a.host !== b.host && HOST.test(b.host))) return true;
    return password && from !== "" && !to.endsWith(from);
  } catch {
    return false;
  }
}

/** Địa chỉ viết gọn: bỏ tên máy chủ tĩnh của cổng. */
export const shortUrl = (u: string): string => u.replace(/^https?:\/\/127\.0\.0\.1:\d+/, "");

export interface ExtraLoad {
  ctx: BrowserContext;
  page: Page;
  net: NetWatch;
  docs: DocWatch;
  /** Lỗi script chưa bắt của lần nạp này, tích luỹ tới khi đóng. */
  errs: string[];
}

/** Trang không hiện gì ở một lần nạp phụ, dù lần nạp chính có nội dung. */
export class BlankPageError extends Error {}

/**
 * Một lần nạp phụ (điện thoại, mật độ điểm, máy gập, không hover, TV) trong ngữ cảnh riêng: ghi sổ phụ thuộc, đợi yên, đợi nội dung
 * đến muộn, chạy `measure`, rồi đóng. `prepare` chạy trước khi mở trang. Trang trắng ở lần nạp này thì ném lỗi: đo trên màn trống thì phép nào cũng "đạt".
 */
export async function withPage<T>(browser: Browser, url: string, options: BrowserContextOptions, deps: DepBook, measure: (x: ExtraLoad) => Promise<T>, prepare?: (page: Page) => Promise<unknown>): Promise<T> {
  const ctx = await browser.newContext(options);
  let hashed = async (): Promise<void> => undefined;
  let docs: DocWatch | undefined;
  try {
    const page = await ctx.newPage();
    const net = watchNetwork(page);
    docs = watchDocs(page);
    const bodies = watchDeps(page, deps);
    // Còn yêu cầu mở (luồng sự kiện) thì thân của nó không bao giờ xong: khỏi đợi, trang đó vốn không đệm được.
    hashed = async () => {
      if (!net.inflight()) await within(bodies(), 2_000, undefined);
    };
    const errs: string[] = [];
    page.on("pageerror", (e) => errs.push(uncaught(e)));
    // Ghi các host của shadow root đóng: thiếu nó thì trang vẽ trong đó bị coi là trắng.
    await page.addInitScript(installVitals);
    await installHold(page);
    await prepare?.(page);
    const res = await openUrl(page, url);
    if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()} in this load`);
    if ((await landed(page, net, docs, url)).late < 0) throw new BlankPageError("the page shows nothing in this load");
    return await measure({ ctx, page, net, docs, errs });
  } catch (e) {
    const m = docs?.moved();
    throw m ? new Error(`the page went to ${shortUrl(m.to)} by itself in this load`) : e;
  } finally {
    await hashed();
    await ctx.close().catch(() => undefined);
  }
}

/** Lời ghi một lỗi script chưa bắt: cùng dạng ở mọi lần nạp, để so được lỗi nào chỉ có ở một lần. */
export const uncaught = (e: Error): string => `uncaught ${e.name}: ${e.message.split("\n")[0]}`;
