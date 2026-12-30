/** Tệp ảnh có tới đủ không, và có mấy khung hình. Trình duyệt vẽ cả ảnh cụt (phần thiếu để trong suốt) và chỉ khung đầu của ảnh động, không báo gì. */
export function wholePicture(b: Buffer, format: string): { cut: boolean; frames: number } {
  const all = { cut: false, frames: 1 };
  const cut = { cut: true, frames: 1 };
  if (format === "png") {
    let frames = 1;
    for (let at = 8; at + 12 <= b.length; ) {
      const [size, type] = [b.readUInt32BE(at), b.toString("latin1", at + 4, at + 8)];
      if (at + 12 + size > b.length) return cut;
      if (type === "acTL" && size >= 4) frames = b.readUInt32BE(at + 8);
      if (type === "IEND") return { cut: false, frames };
      at += 12 + size;
    }
    return cut;
  }
  // Trong dữ liệu ảnh, byte FF luôn có 00 đi kèm: gặp FFDA, FFD9 là gặp dấu mốc thật.
  if (format === "jpeg") return b.lastIndexOf(Buffer.from([0xff, 0xd9])) < b.lastIndexOf(Buffer.from([0xff, 0xda])) ? cut : all;
  if (format === "gif") {
    const table = (flags: number): number => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
    let at = 13 + table(b[10] ?? 0);
    let frames = 0;
    const blocks = (): void => {
      while (b[at]) at += b[at]! + 1;
      at++;
    };
    while (at < b.length) {
      if (b[at] === 0x3b) return { cut: false, frames: Math.max(1, frames) };
      if (b[at] === 0x21) at += 2;
      else if (b[at] === 0x2c) {
        frames++;
        at += 11 + table(b[at + 9] ?? 0);
      } else return { cut: false, frames: Math.max(1, frames) };
      blocks();
    }
    return { cut: true, frames };
  }
  if (format === "webp") {
    if (b.length < 12 || b.readUInt32LE(4) + 8 > b.length) return cut;
    let frames = 0;
    for (let at = 12; at + 8 <= b.length; at += 8 + b.readUInt32LE(at + 4) + (b.readUInt32LE(at + 4) % 2)) if (b.toString("latin1", at, at + 4) === "ANMF") frames++;
    return { cut: false, frames: Math.max(1, frames) };
  }
  if (format === "avif") {
    for (let at = 0; at + 8 <= b.length; ) {
      const size = b.readUInt32BE(at);
      if (size === 0) break;
      if (size === 1 ? at + 16 > b.length || b.readBigUInt64BE(at + 8) > BigInt(b.length - at) : at + size > b.length) return cut;
      at += Math.max(8, size === 1 ? Number(b.readBigUInt64BE(at + 8)) : size);
    }
    return { cut: false, frames: b.toString("latin1", 8, 12) === "avis" ? 2 : 1 };
  }
  if (format === "bmp") return b.length < 6 || b.readUInt32LE(2) > b.length ? cut : all;
  return all;
}
