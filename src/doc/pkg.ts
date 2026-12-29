import { posix } from "node:path";
import { element, escapeXml, malformed, MANY, parseXml, Patch, type XNode, XmlError, XmlLimit } from "./xml.js";
import { inflate, readZip, writeZip, type ZipEntry, ZipError } from "./zip.js";

export type OfficeKind = "docx" | "pptx" | "xlsx";

export interface Rel {
  id: string;
  /** Chữ cuối của kiểu quan hệ: "image", "slideLayout", "header"… Bản transitional và strict chỉ khác phần đầu. */
  type: string;
  /** Đường dẫn phần trong gói, hoặc địa chỉ ngoài. */
  target: string;
  external: boolean;
}

/** Tệp không đọc được, với lý do người dùng hiểu và làm được gì đó. */
export class DocError extends Error {}

const KINDS: Array<[OfficeKind, RegExp]> = [
  ["docx", /wordprocessingml|ms-word/],
  ["pptx", /presentationml|ms-powerpoint/],
  ["xlsx", /spreadsheetml|ms-excel/],
];

const CORE = "http://schemas.openxmlformats.org/package/2006/metadata/core-properties";
const CORE_REL = "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties";
const CORE_TYPE = "application/vnd.openxmlformats-package.core-properties+xml";

/** Chữ của một phần XML theo bảng mã nó khai. Office luôn ghi UTF-8, nhưng phần mềm khác thì chưa chắc, và đọc sai bảng mã là đọc ra chữ khác. */
function decode(name: string, b: Buffer): string {
  const mark = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : undefined;
  const label = mark ?? /^\s*<\?xml[^>]*\sencoding\s*=\s*["']([\w.:-]+)["']/.exec(b.toString("latin1", 0, 200))?.[1] ?? "utf-8";
  if (/^(utf-?8|us-ascii)$/i.test(label)) return b.toString("utf8");
  try {
    return new TextDecoder(label).decode(b);
  } catch {
    throw new DocError(`${name} is stored in ${label}, which this command does not read`);
  }
}

/** Một tệp Word, PowerPoint hay Excel đang mở. Sửa bằng `patch`, rồi `save` cho ra byte của tệp mới; tệp gốc không bị đụng. */
export class OfficeFile {
  readonly kind: OfficeKind;
  /** Phần chính: word/document.xml, ppt/presentation.xml, xl/workbook.xml. */
  readonly main: string;
  private readonly entries: ZipEntry[];
  /** Tên phần không phân biệt hoa thường (OPC). */
  private readonly byName = new Map<string, ZipEntry>();
  private readonly trees = new Map<string, { src: string; root: XNode } | undefined>();
  private readonly relsOf = new Map<string, Rel[]>();
  private readonly patches = new Map<string, Patch>();
  private readonly added: Array<{ name: string; data: Buffer }> = [];

  /** `room`: số phần tử còn được đọc, tính chung mọi phần. */
  constructor(bytes: Buffer, private readonly room: { left: number } = { left: MANY }) {
    if (bytes.length >= 8 && bytes.readUInt32BE(0) === 0xd0cf11e0) {
      throw new DocError("an old .doc/.xls/.ppt file or one locked with a password: open it in Office and save it as .docx, .xlsx or .pptx without a password");
    }
    try {
      this.entries = readZip(bytes);
    } catch (e) {
      throw e instanceof ZipError ? new DocError(e.message) : e;
    }
    for (const e of this.entries) this.byName.set(e.name.toLowerCase(), e);
    const main = this.rels("").find((r) => r.type === "officeDocument");
    if (!main) throw new DocError("a zip package, but not a Word, PowerPoint or Excel file");
    this.main = main.target;
    const type = this.contentType(this.main) ?? "";
    const kind = KINDS.find(([, re]) => re.test(type))?.[0];
    if (!kind) throw new DocError("a zip package, but not a Word, PowerPoint or Excel file");
    if (/binary/i.test(type)) throw new DocError("a binary workbook (.xlsb): save it as .xlsx first");
    this.kind = kind;
  }

  get names(): string[] {
    return this.entries.map((e) => e.name);
  }

  /** Tên phần bị dùng hai lần: gói như vậy thì mỗi phần mềm đọc một bản, nên không biết bản nào mới là tệp mà người dùng thấy. */
  get twice(): string | undefined {
    const all = this.names.map((n) => n.toLowerCase());
    return this.names.find((_, i) => all.indexOf(all[i]!) !== i);
  }

  has(name: string): boolean {
    return this.byName.has(name.toLowerCase());
  }

  /** Byte đã giải nén của một phần. */
  bytes(name: string): Buffer | undefined {
    const e = this.byName.get(name.toLowerCase());
    if (!e) return undefined;
    try {
      return inflate(e);
    } catch (err) {
      throw err instanceof ZipError ? new DocError(err.message) : err;
    }
  }

  /** Byte nén như trong gói: hai tệp có cùng byte nén thì phần đó không ai đụng tới. */
  packed(name: string): Buffer | undefined {
    return this.byName.get(name.toLowerCase())?.raw;
  }

  private tree(name: string): { src: string; root: XNode } | undefined {
    const key = name.toLowerCase();
    if (this.trees.has(key)) return this.trees.get(key);
    const b = this.bytes(name);
    let t: { src: string; root: XNode } | undefined;
    if (b) {
      const src = decode(name, b);
      try {
        t = { src, root: parseXml(src, this.room) };
      } catch (e) {
        if (e instanceof XmlLimit) throw new DocError(`${name} ${e.message}`);
        throw e instanceof XmlError ? new DocError(`${name} is not well-formed XML (${e.message}): the file is damaged`) : e;
      }
    }
    this.trees.set(key, t);
    return t;
  }

  /** Gốc cây XML của một phần; undefined khi gói không có phần đó. */
  xml(name: string | undefined): XNode | undefined {
    return name === undefined ? undefined : this.tree(name)?.root;
  }

  contentType(name: string): string | undefined {
    const root = this.xml("[Content_Types].xml");
    const want = `/${name}`.toLowerCase();
    const own = root?.each("ct:Override").find((o) => o.attr("PartName")?.toLowerCase() === want);
    if (own) return own.attr("ContentType");
    const ext = posix.extname(name).slice(1).toLowerCase();
    return root?.each("ct:Default").find((d) => d.attr("Extension")?.toLowerCase() === ext)?.attr("ContentType");
  }

  /** Quan hệ của một phần; "" là quan hệ của cả gói. */
  rels(part: string): Rel[] {
    const seen = this.relsOf.get(part);
    if (seen) return seen;
    const dir = part ? posix.dirname(part) : "";
    const root = this.xml(posix.join(dir, "_rels", `${part ? posix.basename(part) : ""}.rels`));
    const out = (root?.each("rel:Relationship") ?? []).map((r): Rel => {
      const target = r.attr("Target") ?? "";
      const external = r.attr("TargetMode") === "External";
      const inside = (t: string): string => (t.startsWith("/") ? posix.normalize(t).slice(1) : posix.join(dir, t));
      let path = external ? target : inside(target);
      // Tên có chữ ngoài ASCII: gói này ghi cả tên phần bằng mã phần trăm, gói khác chỉ mã hoá ở quan hệ. Tên nào có thật trong gói thì lấy tên đó.
      if (!external && !this.has(path)) {
        try {
          path = inside(decodeURIComponent(target));
        } catch {
          /* "100%.png": không phải mã phần trăm, đọc nguyên văn */
        }
      }
      return { id: r.attr("Id") ?? "", type: (r.attr("Type") ?? "").split("/").at(-1)!, target: path, external };
    });
    this.relsOf.set(part, out);
    return out;
  }

  /** Phần mà một quan hệ trỏ tới, theo mã hoặc theo kiểu. */
  target(part: string, by: { id: string | undefined } | { type: string }): string | undefined {
    const r = this.rels(part).find((x) => ("id" in by ? x.id === by.id : x.type === by.type));
    return r && !r.external ? r.target : undefined;
  }

  /** Thứ nằm ngoài tệp mà phần mềm có thể tự lấy về ngay lúc mở: ảnh liên kết, khuôn mẫu đặt xa, vật nhúng liên kết. Liên kết để bấm thì không tính. */
  get outside(): Rel[] {
    return this.names.flatMap((n) => {
      const m = /^((?:.*\/)?)_rels\/([^/]*)\.rels$/i.exec(n);
      return m ? this.rels(m[1]! + m[2]!).filter((r) => r.external && r.type !== "hyperlink") : [];
    });
  }

  /** Tệp HTML, RTF hay Word khác nằm nguyên trong gói, phần mềm nhập vào lúc mở (`w:altChunk`). */
  get chunks(): string[] {
    return this.names.filter((n) => /\.rels$/i.test(n)).flatMap((n) => this.xml(n)!.each("rel:Relationship").filter((r) => /\/aFChunk$/i.test(r.attr("Type") ?? "")).map((r) => r.attr("Target") ?? ""));
  }

  /** Phần siêu dữ liệu (tiêu đề, tác giả). */
  get corePart(): string | undefined {
    return this.target("", { type: "core-properties" });
  }

  get title(): string {
    return this.xml(this.corePart)?.at("dc:title")?.text.trim() ?? "";
  }

  /** Tệp đã ký số: sửa một byte là chữ ký hỏng. */
  get signed(): boolean {
    return this.rels("").some((r) => r.type === "origin") || this.names.some((n) => n.startsWith("_xmlsignatures/"));
  }

  /** Chỗ vá của một phần. Mọi vị trí tính theo cây mà `xml` trả về, tức theo tệp gốc. */
  patch(name: string): Patch {
    let p = this.patches.get(name);
    if (!p) {
      const t = this.tree(name);
      if (!t) throw new Error(`no part ${name}`);
      p = new Patch(t.src);
      this.patches.set(name, p);
    }
    return p;
  }

  /** Phần nào đã có chỗ vá, hay vừa được thêm. */
  get touched(): string[] {
    return [...[...this.patches].filter(([, p]) => p.size > 0).map(([n]) => n), ...this.added.map((a) => a.name)];
  }

  /** Byte của tệp mới. Phần không vá được chép nguyên byte nén. */
  save(): Buffer {
    const changed = new Map<string, Buffer>();
    for (const [name, p] of this.patches) {
      if (!p.size) continue;
      // Phần được vá sẽ ghi lại bằng UTF-8: gốc viết bằng bảng mã khác, hay chính nó đã sai chuẩn, thì ghi lại là hỏng thêm.
      const again = "open the file in Office, save it again, then run fix-doc on that copy";
      if (!Buffer.from(p.src, "utf8").equals(this.bytes(name)!)) throw new DocError(`${name} is not stored as UTF-8: ${again}`);
      const was = malformed(p.src);
      if (was) throw new DocError(`${name} is not well-formed XML (${was}): ${again}`);
      changed.set(this.byName.get(name.toLowerCase())!.name, Buffer.from(p.apply(), "utf8"));
    }
    for (const [name, data] of [...changed, ...this.added.map((a) => [a.name, a.data] as const)]) {
      const bad = malformed(data.toString("utf8"));
      if (bad) throw new Error(`the edit would leave ${name} malformed (${bad}). Nothing was written; please report this to design-kit`);
    }
    return writeZip(this.entries, changed, this.added);
  }

  /** Đặt tiêu đề tài liệu trong siêu dữ liệu. Tệp chưa có phần đó (nhiều script không ghi) thì thêm phần mới, khai ở hai chỗ mà gói bắt buộc. */
  setTitle(title: string): void {
    const el = `<dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">${escapeXml(title)}</dc:title>`;
    const part = this.corePart;
    const root = this.xml(part);
    if (part && root) {
      const p = this.patch(part);
      const old = root.at("dc:title");
      if (old?.selfClosed) p.replace(old.open - 2, old.open, `>${escapeXml(title)}</${old.raw}>`);
      else if (old) p.replace(old.open, old.close, escapeXml(title));
      else p.insert(root, el, "dc:title", []);
      return;
    }
    let name = part ?? "docProps/core.xml";
    for (let i = 2; this.has(name); i++) name = `docProps/core${i}.xml`;
    const append = (to: string, tag: string, attrs: Record<string, string>): void => {
      const list = this.xml(to)!;
      this.patch(to).replace(list.close, list.close, element(list.prefix + tag, attrs));
    };
    if (this.contentType(name) !== CORE_TYPE) append("[Content_Types].xml", "Override", { PartName: `/${name}`, ContentType: CORE_TYPE });
    if (!part) {
      const ids = this.rels("").map((r) => r.id);
      let n = ids.length + 1;
      while (ids.includes(`rId${n}`)) n++;
      append("_rels/.rels", "Relationship", { Id: `rId${n}`, Type: CORE_REL, Target: name });
    }
    this.added.push({ name, data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="${CORE}">${el}</cp:coreProperties>`) });
  }
}
