import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { prepareZXingModule, readBarcodes, type ReaderOptions, type ReadResult } from "zxing-wasm/reader";
import type { Bitmap } from "../image/pixels.js";

/**
 * Bộ đọc mã zxing-cpp, bản WebAssembly, chạy ngay trong Node. Tệp .wasm được chép vào dist/ lúc dựng (tsup.config.ts) nên người dùng không phải tải gì;
 * không đưa `wasmBinary` thì thư viện tự lên CDN lấy, nên thiếu tệp là báo lỗi chứ không để nó đi tiếp.
 */
export const WASM = "zxing_reader.wasm";
function binary(): ArrayBuffer {
  const here = dirname(fileURLToPath(import.meta.url));
  // Bản đã dựng nằm ở dist/ hoặc dist/bin/; chạy từ src/ thì lấy thẳng trong node_modules, đúng bản của phần mã.
  const packed = [here, dirname(here)].map((d) => join(d, WASM)).find((f) => existsSync(f));
  const b = readFileSync(packed ?? createRequire(import.meta.url).resolve(`zxing-wasm/reader/${WASM}`));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

let ready: Promise<unknown> | undefined;
export async function decode(bm: Bitmap, options: ReaderOptions): Promise<ReadResult[]> {
  await (ready ??= Promise.resolve().then(() => prepareZXingModule({ overrides: { wasmBinary: binary() }, fireImmediately: true })));
  return readBarcodes({ data: bm.data as Uint8ClampedArray<ArrayBuffer>, width: bm.w, height: bm.h, colorSpace: "srgb" } as ImageData, options);
}
