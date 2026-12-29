/** Cỡ điểm ảnh của ảnh nhúng, đọc từ đầu tệp. undefined: định dạng véc-tơ (EMF, WMF, SVG) hoặc không nhận ra. */
export function pixelSize(b: Buffer): { w: number; h: number } | undefined {
  try {
    if (b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b.toString("latin1", 0, 3) === "GIF") return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
    if (b.toString("latin1", 0, 2) === "BM") return { w: b.readInt32LE(18), h: Math.abs(b.readInt32LE(22)) };
    if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
      const kind = b.toString("latin1", 12, 16);
      if (kind === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
      if (kind === "VP8L") return { w: 1 + (b.readUInt32LE(21) & 0x3fff), h: 1 + ((b.readUInt32LE(21) >>> 14) & 0x3fff) };
      return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    }
    if (b.readUInt16BE(0) === 0xffd8) {
      for (let i = 2; i + 9 < b.length; ) {
        if (b[i] !== 0xff) return undefined;
        const mark = b[i + 1]!;
        // SOF0–SOF15 trừ DHT, JPG, DAC mang cỡ ảnh.
        if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
        i += mark === 0xff ? 1 : 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch {
    /* tệp cụt */
  }
  return undefined;
}
