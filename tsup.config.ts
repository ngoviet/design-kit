import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineConfig } from "tsup";

const find = createRequire(import.meta.url).resolve;
/** Thư mục gốc của một gói, tính từ một tệp gói đó có công bố. */
const rootOf = (pkg: string, file = "package.json"): string => {
  const at = find(`${pkg}/${file}`).split("\\").join("/");
  return at.slice(0, at.lastIndexOf(`/node_modules/${pkg}/`) + `/node_modules/${pkg}`.length);
};

export default defineConfig({
  // "bin/design-kit" ⇒ dist/bin/design-kit.js (khớp "bin" trong package.json).
  entry: { "bin/design-kit": "src/bin.ts" },
  format: ["esm"],
  platform: "node",
  target: "node22",
  splitting: true,
  clean: true,
  sourcemap: false,
  dts: false,
  // playwright-core và axe-core giữ ngoài bundle (đọc tệp của chính gói lúc chạy).
  external: ["playwright-core", "axe-core"],
  // Bộ đọc mã QR đi kèm trong dist/: phần mã được gộp như mọi devDependency, còn tệp .wasm và giấy phép thì chép sang đây.
  onSuccess: async () => {
    const wasm = find("zxing-wasm/reader/zxing_reader.wasm");
    copyFileSync(wasm, join("dist", "zxing_reader.wasm"));
    const mit = readFileSync(join(rootOf("zxing-wasm", "reader/zxing_reader.wasm"), "LICENSE"), "utf8").trim();
    // Toàn văn Apache-2.0 lấy từ một gói có sẵn; phần dẫn sau "END OF TERMS" là của riêng gói đó nên bỏ.
    const apache = readFileSync(join(dirname(find("playwright-core/package.json")), "LICENSE"), "utf8").split("END OF TERMS AND CONDITIONS")[0]!.trimEnd();
    writeFileSync(join("dist", "THIRD-PARTY-LICENSES.txt"), `dist/ contains two third-party works, unchanged.

1. zxing-wasm (https://github.com/Sec-ant/zxing-wasm), MIT:

${mit}

2. zxing-cpp (https://github.com/zxing-cpp/zxing-cpp), compiled into zxing_reader.wasm, Apache License 2.0:

${apache}

   END OF TERMS AND CONDITIONS
`);
  },
});
