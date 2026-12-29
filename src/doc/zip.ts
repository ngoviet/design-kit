import { deflateRawSync, inflateRawSync } from "node:zlib";

/**
 * Gói zip của tệp Office, đọc và ghi bằng zlib của node. Ghi lại thì phần không đổi được chép nguyên byte nén: biểu đồ, macro, phông nhúng đi
 * qua lệnh sửa mà không ai đụng tới.
 */
export interface ZipEntry {
  name: string;
  /** Byte của tên và cờ "tên viết bằng UTF-8", đúng như trong gói gốc: tên viết bằng bảng mã khác thì chép lại chứ không dịch. */
  id: Buffer;
  utf8: boolean;
  method: number;
  crc: number;
  size: number;
  /** Byte nén, đúng như trong gói gốc. */
  raw: Buffer;
  /** Giờ và ngày kiểu DOS, 4 byte liền nhau. */
  stamp: number;
}

/** Gói hỏng, bị khoá, hoặc nén kiểu lạ: lời lỗi nói cho người dùng, không phải lỗi của kit. */
export class ZipError extends Error {}

/** Trần của một phần sau khi giải nén: chặn gói nén bẫy, và giữ bộ nhớ trước bảng tính khổng lồ. */
export const MAX_PART = 96 * 1024 * 1024;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
/** zlib.crc32 chỉ có từ node 22.2, mà gói nhận node 22.0. */
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]!) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const END = 0x06054b50;
const END64 = 0x06064b50;
const FIND64 = 0x07064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

/** Danh sách phần theo thư mục trung tâm ở cuối gói: đầu mục tại chỗ có thể để trống kích thước. */
export function readZip(buf: Buffer): ZipEntry[] {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === END) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ZipError("not a zip package, or the file is cut short");
  try {
    let count = buf.readUInt16LE(end + 10);
    let at = buf.readUInt32LE(end + 16);
    if ((count === 0xffff || at === 0xffffffff) && end >= 20 && buf.readUInt32LE(end - 20) === FIND64) {
      const far = Number(buf.readBigUInt64LE(end - 20 + 8));
      if (buf.readUInt32LE(far) !== END64) throw new ZipError("damaged zip directory");
      count = Number(buf.readBigUInt64LE(far + 32));
      at = Number(buf.readBigUInt64LE(far + 48));
    }
    const out: ZipEntry[] = [];
    for (let n = 0; n < count; n++) {
      if (buf.readUInt32LE(at) !== CENTRAL) throw new ZipError("damaged zip directory");
      const flags = buf.readUInt16LE(at + 8);
      const method = buf.readUInt16LE(at + 10);
      const stamp = buf.readUInt32LE(at + 12);
      const crc = buf.readUInt32LE(at + 16);
      let packed = buf.readUInt32LE(at + 20);
      let size = buf.readUInt32LE(at + 24);
      const nameLen = buf.readUInt16LE(at + 28);
      const extraLen = buf.readUInt16LE(at + 30);
      let local = buf.readUInt32LE(at + 42);
      const id = buf.subarray(at + 46, at + 46 + nameLen);
      const name = id.toString("utf8");
      // Zip64: số nào tràn 32 bit thì nằm trong trường phụ 1, theo thứ tự kích thước, kích thước nén, chỗ đứng.
      for (let x = at + 46 + nameLen, stop = x + extraLen; x + 4 <= stop; x += 4 + buf.readUInt16LE(x + 2)) {
        if (buf.readUInt16LE(x) !== 1) continue;
        let q = x + 4;
        const next = (): number => Number(buf.readBigUInt64LE((q += 8) - 8));
        if (size === 0xffffffff) size = next();
        if (packed === 0xffffffff) packed = next();
        if (local === 0xffffffff) local = next();
      }
      at += 46 + nameLen + extraLen + buf.readUInt16LE(at + 32);
      if (name.endsWith("/")) continue;
      if (flags & 1) throw new ZipError("the package is encrypted");
      if (buf.readUInt32LE(local) !== LOCAL) throw new ZipError("damaged zip directory");
      const from = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      if (from + packed > buf.length) throw new ZipError("the file is cut short");
      out.push({ name, id, utf8: (flags & 0x800) !== 0, method, crc, size, stamp, raw: buf.subarray(from, from + packed) });
    }
    return out;
  } catch (e) {
    if (e instanceof RangeError) throw new ZipError("damaged zip directory");
    throw e;
  }
}

export function inflate(e: ZipEntry): Buffer {
  if (e.size > MAX_PART) throw new ZipError(`${e.name} is ${Math.round(e.size / 1048576)} MB unpacked, over the ${MAX_PART / 1048576} MB limit`);
  let out: Buffer;
  try {
    if (e.method === 0) out = e.raw;
    else if (e.method === 8) out = inflateRawSync(e.raw, { maxOutputLength: MAX_PART });
    else throw new ZipError(`${e.name} uses zip method ${e.method}, which Office does not write`);
  } catch (err) {
    throw err instanceof ZipError ? err : new ZipError(`${e.name} does not unpack: the file is damaged`);
  }
  if (out.length !== e.size || crc32(out) !== e.crc) throw new ZipError(`${e.name} fails its checksum: the file is damaged`);
  return out;
}

/** Ghi gói theo đúng thứ tự cũ; `changed` là nội dung mới của vài phần, `added` là phần thêm vào cuối. */
export function writeZip(entries: ZipEntry[], changed: ReadonlyMap<string, Buffer> = new Map(), added: ReadonlyArray<{ name: string; data: Buffer }> = []): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let at = 0;
  type Packed = Pick<ZipEntry, "method" | "crc" | "size" | "raw" | "stamp">;
  const put = (id: Buffer, utf8: boolean, e: Packed): void => {
    const head = Buffer.alloc(30);
    head.writeUInt32LE(LOCAL, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(utf8 ? 0x800 : 0, 6);
    head.writeUInt16LE(e.method, 8);
    head.writeUInt32LE(e.stamp, 10);
    head.writeUInt32LE(e.crc, 14);
    head.writeUInt32LE(e.raw.length, 18);
    head.writeUInt32LE(e.size, 22);
    head.writeUInt16LE(id.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(CENTRAL, 0);
    dir.writeUInt16LE(20, 4);
    head.copy(dir, 6, 4, 28); // phiên bản tới độ dài tên: hai đầu mục xếp giống nhau, lệch hai byte
    dir.writeUInt32LE(at, 42);
    parts.push(head, id, e.raw);
    directory.push(dir, id);
    at += 30 + id.length + e.raw.length;
  };
  const pack = (data: Buffer, stamp: number): Packed => ({ method: 8, crc: crc32(data), size: data.length, raw: deflateRawSync(data), stamp });
  for (const e of entries) {
    const data = changed.get(e.name);
    put(e.id, e.utf8, data ? pack(data, e.stamp) : e);
  }
  // 01/01/1980 00:00, ngày nhỏ nhất của kiểu DOS: gói sinh hai lần giống hệt nhau từng byte.
  for (const a of added) {
    const id = Buffer.from(a.name, "utf8");
    put(id, id.length > a.name.length, pack(a.data, 0x00210000));
  }
  const dir = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(entries.length + added.length, 8);
  end.writeUInt16LE(entries.length + added.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
