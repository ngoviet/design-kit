/**
 * Bộ đọc XML giữ vị trí: mỗi phần tử biết nó nằm từ ký tự nào tới ký tự nào trong tệp, nên lệnh sửa vá đúng đoạn cần vá còn mọi thứ khác nguyên văn.
 * Tên phần tử và thuộc tính được quy về một tiền tố theo không gian tên (`w:p`, `a:t`, `s:c`), vì phần mềm khác có thể ghi `x:c` cho cùng một ô, và bản
 * OOXML "strict" dùng địa chỉ khác cho cùng một không gian tên.
 */
const TRANS = "http://schemas.openxmlformats.org/";
const STRICT = "http://purl.oclc.org/ooxml/";
const NS = new Map<string, string>([
  ...(
    [
      ["w", "wordprocessingml/2006/main", "wordprocessingml/main"],
      ["a", "drawingml/2006/main", "drawingml/main"],
      ["p", "presentationml/2006/main", "presentationml/main"],
      ["s", "spreadsheetml/2006/main", "spreadsheetml/main"],
      ["r", "officeDocument/2006/relationships", "officeDocument/relationships"],
      ["wp", "drawingml/2006/wordprocessingDrawing", "drawingml/wordprocessingDrawing"],
      ["pic", "drawingml/2006/picture", "drawingml/picture"],
      ["c", "drawingml/2006/chart", "drawingml/chart"],
      ["dgm", "drawingml/2006/diagram", "drawingml/diagram"],
      ["xdr", "drawingml/2006/spreadsheetDrawing", "drawingml/spreadsheetDrawing"],
    ] as const
  ).flatMap(([p, t, s]): Array<[string, string]> => [[TRANS + t, p], [STRICT + s, p]]),
  [TRANS + "markup-compatibility/2006", "mc"],
  [TRANS + "package/2006/relationships", "rel"],
  [TRANS + "package/2006/content-types", "ct"],
  [TRANS + "package/2006/metadata/core-properties", "cp"],
  ["http://purl.org/dc/elements/1.1/", "dc"],
  ["urn:schemas-microsoft-com:vml", "v"],
  ["urn:schemas-microsoft-com:office:office", "o"],
  ["http://schemas.microsoft.com/office/drawing/2017/decorative", "adec"],
  ["http://schemas.microsoft.com/office/word/2010/wordprocessingShape", "wps"],
]);

export class XmlError extends Error {}
/** Viết đúng nhưng vượt sức đọc của lệnh: tệp dựng để làm treo máy soát, hay bảng tính khổng lồ. */
export class XmlLimit extends XmlError {}
/** Lồng sâu hơn thì hàm đệ quy hết ngăn xếp (gần 5.000 tầng); tài liệu thật chưa tới trăm tầng. */
const DEEP = 1000;
/** Mỗi phần tử giữ chừng 235 byte: 16 triệu phần tử nằm gọn trong một phần 96 MB làm node hết bộ nhớ và mất cả lượt (30/12/2026). */
export const MANY = 5_000_000;

export interface XAttr {
  name: string;
  /** Tên như viết trong tệp. */
  raw: string;
  value: string;
  /** Vị trí của tên. */
  from: number;
  /** Vị trí của giá trị, không kể dấu nháy. */
  start: number;
  end: number;
}

type Scope = ReadonlyMap<string, string>;

/** Tên chỉ bắt đầu ở đầu một từ: thử từ mọi chữ cái thì một thẻ có 200.000 chữ liền nhau mất 37 giây (30/12/2026). */
const ATTR = /(?<![^\s=/>"'])([^\s=/>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENTITY = /&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi;
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const unescapeXml = (s: string): string =>
  s.includes("&")
    ? s.replace(ENTITY, (_, hex: string | undefined, dec: string | undefined, name: string | undefined) => (name ? NAMED[name.toLowerCase()]! : String.fromCodePoint(Math.min(0x10ffff, hex ? parseInt(hex, 16) : Number(dec)))))
    : s;
/** Dùng được cho cả chữ lẫn giá trị thuộc tính trong nháy kép. */
export const escapeXml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Ký tự mà XML 1.0 cấm: ký tự điều khiển, nửa cặp thay thế đứng lẻ. Một ký tự như vậy là cả tệp không mở được. */
export function strayChar(s: string): string | undefined {
  for (let i = 0; i < s.length; i++) {
    let n = s.charCodeAt(i);
    if (n > 31 && n < 0xd800) continue;
    if (n >= 0xd800 && n < 0xdc00 && s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) < 0xe000) n = s.codePointAt(i++)!;
    if (!allowedChar(n)) return `U+${n.toString(16).toUpperCase().padStart(4, "0")}`;
  }
  return undefined;
}
const allowedChar = (n: number): boolean => n === 9 || n === 10 || n === 13 || (n > 31 && n < 0xd800) || (n > 0xdfff && n < 0xfffe) || (n > 0xffff && n < 0x110000);

export class XNode {
  readonly kids: XNode[] = [];
  /** Vị trí của "</" đóng thẻ; bằng `open` khi thẻ tự đóng. */
  close = 0;
  end = 0;
  private list: XAttr[] | undefined;
  constructor(
    /** Tên quy chuẩn. */
    readonly name: string,
    /** Tên như viết trong tệp, để chèn phần tử cùng tiền tố. */
    readonly raw: string,
    readonly start: number,
    /** Ngay sau ">" của thẻ mở. */
    readonly open: number,
    readonly parent: XNode | undefined,
    private readonly src: string,
    private readonly scope: Scope,
  ) {}

  get attrs(): XAttr[] {
    if (this.list) return this.list;
    this.list = [];
    const from = this.start + 1 + this.raw.length;
    for (const m of this.src.slice(from, this.open).matchAll(ATTR)) {
      const value = m[2] ?? m[3] ?? "";
      const end = from + m.index + m[0].length - 1;
      this.list.push({ name: canonical(m[1]!, this.scope, true), raw: m[1]!, value: unescapeXml(value), from: from + m.index, start: end - value.length, end });
    }
    return this.list;
  }

  /** Giá trị thuộc tính theo tên quy chuẩn (`w:val`, `r:id`; thuộc tính không tiền tố giữ nguyên tên). */
  attr(name: string): string | undefined {
    return this.attrs.find((a) => a.name === name)?.value;
  }

  /** Con trực tiếp đầu tiên theo đường tên. */
  at(first: string, ...rest: string[]): XNode | undefined {
    return rest.reduce<XNode | undefined>((n, name) => n?.at(name), this.kids.find((k) => k.name === first));
  }

  /** Mọi con trực tiếp mang tên này. */
  each(name: string): XNode[] {
    return this.kids.filter((k) => k.name === name);
  }

  /** Mọi hậu duệ mang một trong các tên, theo thứ tự trong tệp. Bỏ `mc:Fallback`: bản vẽ lại cho phần mềm cũ, đếm vào là đếm hai lần. */
  all(...names: string[]): XNode[] {
    const out: XNode[] = [];
    const go = (n: XNode): void => {
      for (const k of n.kids) {
        if (k.name === "mc:Fallback") continue;
        if (names.includes(k.name)) out.push(k);
        go(k);
      }
    };
    go(this);
    return out;
  }

  /** Tổ tiên gần nhất mang tên này. */
  up(name: string): XNode | undefined {
    let n = this.parent;
    while (n && n.name !== name) n = n.parent;
    return n;
  }

  get text(): string {
    const s = this.src.slice(this.open, this.close);
    return s.includes("<![CDATA[") ? s.split(/(<!\[CDATA\[[\s\S]*?\]\]>)/).map((x) => (x.startsWith("<![CDATA[") ? x.slice(9, -3) : unescapeXml(x))).join("") : unescapeXml(s);
  }

  get selfClosed(): boolean {
    return this.end === this.open;
  }

  /** Tiền tố đang viết trong tệp, kể cả dấu hai chấm. */
  get prefix(): string {
    return this.raw.slice(0, this.raw.indexOf(":") + 1);
  }

  /** Tiền tố để viết thuộc tính cùng không gian tên: thuộc tính viết trần không thuộc không gian nào, nên khi phần tử viết trần phải tìm một tiền tố khai ở trên. */
  get attrPrefix(): string | undefined {
    if (this.prefix) return this.prefix;
    const uri = this.scope.get("");
    const p = [...this.scope].find(([k, v]) => k && v === uri)?.[0];
    return p === undefined ? undefined : `${p}:`;
  }

  /** Cách viết một phần tử DrawingML đặt trong nút này: tiền tố đang khai, hay tiền tố kèm khai báo khi chỗ này chưa khai. */
  get drawing(): { prefix: string; decl: string } {
    for (const [p, uri] of this.scope) if (NS.get(uri) === "a") return { prefix: p ? `${p}:` : "", decl: "" };
    const strict = [...this.scope.values()].some((u) => u.startsWith(STRICT));
    return { prefix: "a:", decl: ` xmlns:a="${strict ? `${STRICT}drawingml/main` : `${TRANS}drawingml/2006/main`}"` };
  }

  /** Nguyên văn trong tệp. */
  get outer(): string {
    return this.src.slice(this.start, this.end);
  }

  /** Bản chép với vài thuộc tính đổi; undefined là bỏ thuộc tính đó. */
  clone(over: Record<string, string | undefined>): string {
    const own = new Set(this.attrs.map((a) => a.name));
    const all = [...this.attrs.map((a) => [a.raw, a.name in over ? over[a.name] : a.value] as const), ...Object.entries(over).filter(([k]) => !own.has(k))];
    const head = `<${this.raw}${all.map(([k, v]) => (v === undefined ? "" : ` ${k}="${escapeXml(v)}"`)).join("")}`;
    return this.selfClosed ? `${head}/>` : `${head}>${this.src.slice(this.open, this.close)}</${this.raw}>`;
  }
}

/** Viết một phần tử; tên đã gồm tiền tố. */
export function element(tag: string, attrs: Record<string, string> = {}, inner = ""): string {
  const head = `<${tag}${Object.entries(attrs).map(([k, v]) => ` ${k}="${escapeXml(v)}"`).join("")}`;
  return inner ? `${head}>${inner}</${tag}>` : `${head}/>`;
}

function canonical(raw: string, scope: Scope, attribute = false): string {
  const c = raw.indexOf(":");
  if (c < 0 && attribute) return raw;
  const prefix = c < 0 ? "" : raw.slice(0, c);
  const short = NS.get(scope.get(prefix) ?? "");
  return short ? `${short}:${raw.slice(c + 1)}` : raw;
}

/** Đọc một phần XML thành cây. Có DTD thì từ chối: OOXML cấm, và thực thể tự khai là đường cho tệp bẫy. */
export function parseXml(src: string, room: { left: number } = { left: MANY }): XNode {
  let root: XNode | undefined;
  let top: XNode | undefined;
  const scopes: Scope[] = [new Map()];
  let i = 0;
  for (;;) {
    const lt = src.indexOf("<", i);
    if (lt < 0) break;
    const next = src.charCodeAt(lt + 1);
    if (next === 33 || next === 63) {
      const close = src.startsWith("<!--", lt) ? "-->" : src.startsWith("<![CDATA[", lt) ? "]]>" : next === 63 ? "?>" : "";
      if (!close) throw new XmlError("a DTD, which Office files never carry");
      const e = src.indexOf(close, lt);
      if (e < 0) throw new XmlError("cut short");
      i = e + close.length;
      continue;
    }
    // Dấu ">" trong giá trị thuộc tính không đóng thẻ.
    let gt = lt + 1;
    for (let quote = 0; ; gt++) {
      const c = src.charCodeAt(gt);
      if (Number.isNaN(c)) throw new XmlError("cut short");
      if (quote) {
        if (c === quote) quote = 0;
      } else if (c === 34 || c === 39) quote = c;
      else if (c === 62) break;
    }
    i = gt + 1;
    if (next === 47) {
      const raw = src.slice(lt + 2, gt).trim();
      if (!top || top.raw !== raw) throw new XmlError(`</${raw}> closes nothing`);
      top.close = lt;
      top.end = i;
      top = top.parent;
      scopes.pop();
      continue;
    }
    const selfClosed = src.charCodeAt(gt - 1) === 47;
    let e = lt + 1;
    while (e < gt && !/[\s/>]/.test(src[e]!)) e++;
    const raw = src.slice(lt + 1, e);
    let scope = scopes.at(-1)!;
    const head = src.slice(e, gt);
    if (head.includes("xmlns")) {
      const more = new Map(scope);
      for (const m of head.matchAll(ATTR)) {
        if (m[1] === "xmlns") more.set("", m[2] ?? m[3] ?? "");
        else if (m[1]!.startsWith("xmlns:")) more.set(m[1]!.slice(6), m[2] ?? m[3] ?? "");
      }
      scope = more;
    }
    if (--room.left < 0) throw new XmlLimit(`takes the file past ${MANY / 1e6} million elements, the most this command reads`);
    if (scopes.length > DEEP) throw new XmlLimit(`is nested over ${DEEP} levels deep, which no Office program writes`);
    const node = new XNode(canonical(raw, scope), raw, lt, i, top, src, scope);
    if (top) top.kids.push(node);
    else if (root) throw new XmlError("two root elements");
    else root = node;
    if (selfClosed) node.close = node.end = i;
    else {
      top = node;
      scopes.push(scope);
    }
  }
  if (!root || top) throw new XmlError("cut short");
  return root;
}

const NAME = "[A-Za-z_\\x80-\\u{10ffff}][\\w.\\x80-\\u{10ffff}-]*(?::[\\w.\\x80-\\u{10ffff}-]+)?";
const OPEN_TAG = new RegExp(`<(${NAME})((?:\\s+${NAME}\\s*=\\s*(?:"[^<"]*"|'[^<']*'))*)\\s*(/?)>`, "uy");
const CLOSE_TAG = new RegExp(`</(${NAME})\\s*>`, "uy");
const ONE_ATTR = new RegExp(`(${NAME})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "gu");
/** Dấu "&" không mở đầu một tham chiếu hợp lệ, hay tham chiếu tới ký tự bị cấm. */
function badEntity(s: string): boolean {
  if (!s.includes("&")) return false;
  return [...s.matchAll(/&([^;&\s]*)(;?)/g)].some(([, name, end]) => {
    const hex = /^#x([0-9a-f]+)$/i.exec(name!)?.[1];
    const dec = /^#(\d+)$/.exec(name!)?.[1];
    return !end || (hex || dec ? !allowedChar(hex ? parseInt(hex, 16) : Number(dec)) : !(name! in NAMED));
  });
}
/**
 * Chỗ đầu tiên viết sai chuẩn XML; undefined khi đúng. `parseXml` dễ tính để đọc được tệp của mọi phần mềm, nên nó nhận cả thứ mà Office từ chối mở: hai
 * thuộc tính trùng tên, ký tự điều khiển, dấu nháy lạc, tiền tố chưa khai. Phần nào vừa vá cũng phải qua bước này rồi mới được ghi ra.
 */
export function malformed(src: string): string | undefined {
  const stray = strayChar(src);
  if (stray) return `the character ${stray}`;
  const start = src.charCodeAt(0) === 0xfeff ? 1 : 0;
  const open: Array<{ raw: string; known: ReadonlySet<string> }> = [];
  let roots = 0;
  for (let i = start; i < src.length; ) {
    const lt = src.indexOf("<", i);
    const text = src.slice(i, lt < 0 ? undefined : lt);
    if (!open.length && text.trim()) return "text outside the root element";
    if (text.includes("]]>") || badEntity(text)) return `a stray "${text.includes("]]>") ? "]]>" : "&"}"`;
    if (lt < 0) break;
    i = lt;
    if (src.startsWith("<!--", i)) {
      const e = src.indexOf("--", i + 4);
      if (e < 0 || src[e + 2] !== ">") return "a comment that does not close";
      i = e + 3;
    } else if (src.startsWith("<![CDATA[", i)) {
      const e = src.indexOf("]]>", i);
      if (e < 0 || !open.length) return "a CDATA section out of place";
      i = e + 3;
    } else if (src.startsWith("<?", i)) {
      const e = src.indexOf("?>", i);
      if (e < 0 || (/^<\?xml\s/i.test(src.slice(i, i + 6)) && i !== start)) return "a processing instruction out of place";
      i = e + 2;
    } else if (src[i + 1] === "/") {
      CLOSE_TAG.lastIndex = i;
      const m = CLOSE_TAG.exec(src);
      const top = open.pop();
      if (!m || m[1] !== top?.raw) return `${src.slice(i, src.indexOf(">", i) + 1 || i + 24)} closes nothing`;
      i = CLOSE_TAG.lastIndex;
    } else {
      OPEN_TAG.lastIndex = i;
      const m = OPEN_TAG.exec(src);
      if (!m) return `a broken tag, ${src.slice(i, i + 40)}`;
      const [, raw, head, closed] = m as unknown as [string, string, string, string];
      if (!open.length && ++roots > 1) return "two root elements";
      const attrs = [...head.matchAll(ONE_ATTR)];
      const names = attrs.map((a) => a[1]!);
      const twice = names.find((n, k) => names.indexOf(n) !== k);
      if (twice) return `<${raw}> has two ${twice} attributes`;
      if (attrs.some((a) => badEntity(a[2] ?? a[3] ?? ""))) return `a stray "&" in <${raw}>`;
      const fresh = names.filter((n) => n.startsWith("xmlns:")).map((n) => n.slice(6));
      const known = fresh.length ? new Set([...(open.at(-1)?.known ?? ["xml", "xmlns"]), ...fresh]) : (open.at(-1)?.known ?? new Set(["xml", "xmlns"]));
      const lost = [raw, ...names].find((n) => n.includes(":") && !known.has(n.slice(0, n.indexOf(":"))));
      if (lost) return `the prefix of ${lost} is not declared`;
      if (!closed) open.push({ raw, known });
      i = OPEN_TAG.lastIndex;
    }
  }
  return open.length ? `<${open.at(-1)!.raw}> does not close` : roots ? undefined : "no root element";
}

/** Các chỗ vá của một phần XML. Vá xong thì đoạn không đụng tới còn nguyên từng ký tự. */
export class Patch {
  private readonly cuts: Array<{ from: number; to: number; put: string; n: number; rank: number }> = [];
  /** Phần tử tự đóng đang được mở ra, cùng các con đã nhận. */
  private readonly opened = new Map<XNode, { cut: { put: string }; kids: Array<{ xml: string; rank: number }> }>();
  /** Thuộc tính đã đặt trong lượt vá này: đặt lần nữa thì lần sau thắng, không thành hai thuộc tính trùng tên. */
  private readonly sets = new Map<XNode, Map<string, { put: string }>>();
  constructor(readonly src: string) {}
  get size(): number {
    return this.cuts.length;
  }
  /** Nhiều đoạn chèn vào cùng một chỗ thì xếp theo `rank`, rồi theo thứ tự gọi. */
  replace(from: number, to: number, put: string, rank = 0): { put: string } {
    const cut = { from, to, put, n: this.cuts.length, rank };
    this.cuts.push(cut);
    return cut;
  }
  remove(n: XNode): void {
    this.replace(n.start, n.end, "");
  }
  /** Đặt giá trị một thuộc tính, thêm nếu chưa có. `raw` là tên viết trong tệp khi phải thêm. */
  setAttr(n: XNode, name: string, value: string, raw = name): void {
    const a = n.attrs.find((x) => x.name === name);
    // Xuống dòng, tab viết trần trong giá trị thì phần mềm đọc thành dấu cách; tệp dùng nháy đơn thì dấu nháy đơn trong chữ cũng phải viết thành mã.
    const text = escapeXml(value).replace(/[\t\n\r]/g, (c) => `&#${c.charCodeAt(0)};`).replace(/'/g, a && this.src[a.start - 1] === "'" ? "&apos;" : "'");
    const put = a ? text : ` ${raw}="${text}"`;
    const mine = this.sets.get(n) ?? new Map<string, { put: string }>();
    this.sets.set(n, mine);
    const old = mine.get(name);
    if (old) old.put = put;
    else mine.set(name, a ? this.replace(a.start, a.end, put) : this.replace(n.start + 1 + n.raw.length, n.start + 1 + n.raw.length, put));
  }
  /** Bỏ một thuộc tính, cả dấu cách đứng trước nó. */
  dropAttr(n: XNode, name: string): void {
    const a = n.attrs.find((x) => x.name === name);
    if (a) this.replace(a.from - 1, a.end + 1, "");
  }
  /**
   * Chèn một phần tử con vào đúng chỗ theo thứ tự của lược đồ: Office coi con đứng sai thứ tự là tệp hỏng. Chỗ đúng là ngay sau con cuối cùng phải
   * đứng trước nó; con lạ (phần mở rộng) không nằm trong `order` nên không được làm mốc.
   */
  insert(parent: XNode, xml: string, name: string, order: readonly string[]): void {
    const mine = order.indexOf(name);
    if (parent.selfClosed) {
      // <w:pPr/> mở ra thành <w:pPr>…</w:pPr>
      const open = this.opened.get(parent) ?? { cut: this.replace(parent.open - 2, parent.open, ""), kids: [] };
      this.opened.set(parent, open);
      open.kids.push({ xml, rank: mine });
      open.cut.put = `>${open.kids.sort((a, b) => a.rank - b.rank).map((k) => k.xml).join("")}</${parent.raw}>`;
      return;
    }
    const before = parent.kids.filter((k) => order.includes(k.name) && order.indexOf(k.name) < mine).at(-1);
    const at = before ? before.end : parent.open;
    this.replace(at, at, xml, mine);
  }
  apply(): string {
    const cuts = [...this.cuts].sort((a, b) => a.from - b.from || a.to - b.to || a.rank - b.rank || a.n - b.n);
    let out = "";
    let at = 0;
    for (const c of cuts) {
      if (c.from < at) throw new Error("two edits overlap");
      out += this.src.slice(at, c.from) + c.put;
      at = c.to;
    }
    return out + this.src.slice(at);
  }
}
