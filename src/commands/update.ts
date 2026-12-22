import { existsSync } from "node:fs";
import { join } from "node:path";
import { type FlagSpec, parseCommandArgs } from "../args.js";
import { VERSION } from "../version.js";
import { kitRoot } from "./home.js";

const REPO = "https://github.com/ngoviet/design-kit";
/** Lệnh cài đúng một phiên bản từ tệp đính kèm bản phát hành trên GitHub (README và release.yml dùng cùng tên tệp). */
export const installCommand = (version: string): string => `npm install -g ${REPO}/releases/download/v${version}/design-kit-${version}.tgz`;

export const UPDATE_HELP = `usage: design-kit update
description: Print this version and the command that installs a release from GitHub. Installs nothing and asks no server: design-kit is not on the npm registry, so a package of that name there is not this tool
flags[1]:
  --check: the same output (nothing is ever installed)
`;

const FLAGS: Record<string, FlagSpec> = { check: { type: "boolean", hint: "--check" } };

/**
 * Đè lệnh `update` có sẵn của axi-sdk-js: lệnh đó hỏi npm registry rồi chạy `npm install -g design-kit@latest`. Tên đó chưa ai đăng ký
 * (22/12/2026), nên người lạ đăng ký là người dùng cài mã của họ.
 */
export async function updateCommand(args: string[]): Promise<Record<string, unknown>> {
  parseCommandArgs("update", args, FLAGS);
  const root = kitRoot();
  const cloned = existsSync(join(root, ".git"));
  return {
    installed: `${VERSION} (${cloned ? "a git clone" : "a package"} at ${root.replace(/\\/g, "/")})`,
    latest: `not looked up: see ${REPO}/releases/latest`,
    install: installCommand(VERSION),
    help: [
      `That command installs ${VERSION}: for a newer release put its number in both places`,
      ...(cloned ? ["Or, in the clone: `git pull`, `npm ci`, `npm install -g .`"] : []),
      "Run `design-kit setup` afterwards: a new version may pin another Impeccable engine",
      "Do not install or run a package named design-kit from the npm registry: it is not this tool",
    ],
  };
}
