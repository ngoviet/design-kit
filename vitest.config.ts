import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";

// Mỗi tệp check-*.test.ts chạy cả lệnh `check`: ít nhất hai trình duyệt, 6–10 tiến trình mỗi cái. Mặc định của vitest (số nhân − 1 tệp) mở hơn
// 400 tiến trình trên máy 20 nhân và làm trượt các hẹn giờ 5 s của cổng (22/12/2026). DK_TEST_WORKERS: đổi trần khi cần.
const workers = Number(process.env["DK_TEST_WORKERS"]) || Math.min(6, Math.max(2, Math.ceil(availableParallelism() / 3)));

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    exclude: ["test/fixtures/**", "node_modules/**"],
    testTimeout: 120000,
    hookTimeout: 60000,
    maxWorkers: workers,
  },
});
