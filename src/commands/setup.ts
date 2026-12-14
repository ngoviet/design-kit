import { homedir } from "node:os";
import { type FlagSpec, parseCommandArgs } from "../args.js";
import { chromiumForTools, launchBrowser } from "../browser.js";
import { fail } from "../errors.js";
import { downloadEngine, ENGINE_BROWSER_VARS, engineAsset, ENGINE_VERSION, findImpeccable } from "../impeccable.js";
import type { Runtime } from "../runtime.js";
import { tilde } from "./home.js";

export const SETUP_HELP = `usage: design-kit setup [--download] [--no-browser]
description: Make the gate run fully on this machine: find a browser and the Impeccable engine; when the engine is missing, download the pinned version (${ENGINE_VERSION}, about 20 MB) from github.com/pbakaus/impeccable releases into ~/.design-kit (or DK_HOME) and verify its sha256 before installing it. Without the engine the gate still runs and marks Impeccable "skipped"
flags[2]:
  --download: download the pinned engine even when one is already found (into the design-kit cache)
  --no-browser: skip the browser check
notes[3]:
  Engine search order: IMPECCABLE_BIN, ~/.impeccable/bin/<version>, ~/.design-kit/impeccable/<version> (the pinned version, sha256 checked), then the impeccable skill's bundled binary (whatever version the skill ships)
  Browser order: DK_BROWSER, Edge, Chrome, Playwright's Chromium (\`npx playwright install chromium\`)
  The engine opens its own Chromium: IMPECCABLE_BROWSER (or PUPPETEER_EXECUTABLE_PATH, CHROME_PATH), else Chrome, Chromium, Edge or Brave where installed; when the gate runs on DK_BROWSER or Playwright's Chromium, it hands that browser (the full Chromium, not the headless shell) to the engine
`;

const FLAGS: Record<string, FlagSpec> = {
  download: { type: "boolean", hint: "--download" },
  "no-browser": { type: "boolean", hint: "--no-browser" },
};

export async function setupCommand(args: string[], rt: Runtime): Promise<Record<string, unknown>> {
  const p = parseCommandArgs("setup", args, FLAGS);
  const out: Record<string, unknown> = {};
  // Tìm cả khi --download: IMPECCABLE_BIN trỏ sai thì tải xong cổng vẫn hỏng, đừng báo "ready".
  const found = findImpeccable(rt.env);
  let engine = p.bool("download") ? undefined : found;
  if (engine) out["impeccable"] = `found: ${tilde(engine, homedir())}`;
  else {
    try {
      const d = await downloadEngine(rt.env);
      engine = d.path;
      out["impeccable"] = `downloaded ${engineAsset()} ${ENGINE_VERSION} (${(d.bytes / 1048576).toFixed(1)} MB, sha256 verified) to ${tilde(d.path, homedir())}`;
    } catch (e) {
      fail(`impeccable: ${(e as Error).message}`, "IO_ERROR", [
        "Check the network, or set IMPECCABLE_BIN to an engine binary",
        "The gate still runs without it: Impeccable is reported as skipped",
      ]);
    }
  }
  let engineBlind = false;
  if (!p.bool("no-browser")) {
    const { browser, via } = await launchBrowser(rt.env);
    await browser.close();
    out["browser"] = via;
    // Engine tự mở trình duyệt riêng. Tới 14/12/2026 setup báo "ready" trên CI trong khi engine không thấy trình duyệt nào.
    const own = ENGINE_BROWSER_VARS.find((k) => rt.env[k]);
    const handed = own ? undefined : await chromiumForTools(rt.env, via);
    engineBlind = !own && !handed && via !== "msedge" && via !== "chrome";
    out["impeccable_browser"] = own
      ? `${own}=${tilde(rt.env[own]!, homedir())}`
      : handed
        ? `${tilde(handed, homedir())} (the gate hands it to the engine)`
        : engineBlind
          ? "none: the engine looks for Chrome, Chromium, Edge or Brave, and Playwright's full Chromium is not downloaded"
          : "the engine finds an installed Chrome, Chromium, Edge or Brave itself";
  }
  return {
    status: engineBlind ? "partly ready: every check runs except Impeccable, which has no browser" : "ready: the gate can run every check on this machine",
    ...out,
    help: [
      ...(engineBlind ? ["Run `npx playwright install chromium` (the full Chromium, handed to the engine), or set IMPECCABLE_BROWSER to a Chromium executable"] : []),
      "Run `design-kit check <file|dir|url> --strict`",
    ],
  };
}
