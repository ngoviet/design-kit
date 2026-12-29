import { homedir } from "node:os";
import { join } from "node:path";

/** Môi trường chạy (test thay bằng bản giả). */
export interface Runtime {
  env: Record<string, string | undefined>;
  home: string;
  cwd: string;
}

/**
 * Chương trình đi kèm Windows, gọi bằng đường dẫn đầy đủ. Gọi bằng tên trần thì Windows tìm trong thư mục đang đứng trước: giải nén tệp của người lạ rồi chạy lệnh
 * ngay ở đó là chạy `powershell.exe` mà họ để sẵn (đo 30/12/2026).
 */
export const windowsTool = (name: "taskkill.exe" | "WindowsPowerShell\\v1.0\\powershell.exe"): string => join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", name);

export function defaultRuntime(): Runtime {
  return { env: process.env, home: homedir(), cwd: process.cwd() };
}
