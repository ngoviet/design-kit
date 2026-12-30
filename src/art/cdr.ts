import { parseXml, type XNode, XmlError } from "../doc/xml.js";
import { inflate, readZip, ZipError } from "../doc/zip.js";

/**
 * Tệp CorelDRAW từ bản X4 là một gói zip. Kit chỉ đọc bảng kê mà Corel tự ghi (phông, khổ trang, ảnh liên kết) và phần chữ, không vẽ lại hình: thử
 * 30/12/2026, LibreOffice vẽ tệp thật duy nhất có trong tay ra chữ chồng, chữ rơi khỏi hình, nên đo trên bản vẽ đó là đo sai tệp.
 */
export interface CdrFile {
  made: string;
  size: string;
  pages: number;
  fonts: string[];
  /** Ảnh nằm ngoài tệp, người nhận không có thì mất hình. */
  links: string[];
  texts: string[];
  /** Ảnh xem trước nhỏ của trang đầu. */
  preview?: Buffer;
}
export class CdrError extends Error {}

const local = (n: XNode): string => n.raw.replace(/^.*:/, "");
function* walk(n: XNode): Generator<XNode> {
  yield n;
  for (const k of n.kids) yield* walk(k);
}

/** Bản X3 trở về trước: khối RIFF, ruột là mã riêng của Corel. */
export const isOldCdr = (b: Buffer): boolean => b.toString("latin1", 0, 4) === "RIFF" && /^(CDR|cdr|CDT)/.test(b.toString("latin1", 8, 12));

export function readCdr(b: Buffer): CdrFile {
  try {
    const parts = new Map(readZip(b).map((e) => [e.name.toLowerCase(), e]));
    const get = (name: string): Buffer | undefined => {
      const e = parts.get(name);
      return e && inflate(e);
    };
    if (!/^application\/x-vnd\.corel\./.test(get("mimetype")?.toString("latin1") ?? "")) throw new CdrError("a zip package, but not a CorelDRAW file");
    const read = (name: string): XNode[] => {
      const src = get(name)?.toString("utf8");
      return src ? [...walk(parseXml(src))] : [];
    };
    const all = read("meta-inf/metadata.xml");
    const one = (tag: string): string => all.find((x) => local(x) === tag)?.text.trim() ?? "";
    const list = (tag: string): string[] => {
      const n = all.find((x) => local(x) === tag);
      return n ? [...walk(n)].filter((x) => local(x) === "li").map((x) => x.text.trim()).filter(Boolean) : [];
    };
    const texts = read("meta-inf/textinfo.xml").filter((n) => local(n) === "TextStream").map((n) => n.kids.filter((k) => local(k) === "TextRun").map((k) => k.text).join(" ").trim()).filter(Boolean);
    const preview = get("previews/page1.png") ?? get("previews/thumbnail.png");
    return { made: one("ProductName") || "CorelDRAW", size: one("PageDimensions"), pages: Number(one("NumPages")) || 1, fonts: list("FontsUsed"), links: list("LinkPaths"), texts, ...(preview ? { preview } : {}) };
  } catch (e) {
    if (e instanceof ZipError || e instanceof XmlError) throw new CdrError(e.message);
    throw e;
  }
}

