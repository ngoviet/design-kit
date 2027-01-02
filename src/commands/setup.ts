import { homedir } from "node:os";
import { type FlagSpec, parseCommandArgs } from "../args.js";
import { chromiumForTools, launchBrowser } from "../browser.js";
import { downloadPdfjs, findPdfjs, PDFJS_VERSION } from "../doc/pdfjs.js";
import { findSoffice } from "../doc/render.js";
import { fail } from "../errors.js";
import { downloadEngine, ENGINE_BROWSER_VARS, engineAsset, ENGINE_VERSION, findImpeccable } from "../impeccable.js";
import type { Runtime } from "../runtime.js";
import { tilde } from "./home.js";

export const SETUP_HELP = `usage: design-kit setup [--download] [--no-browser] [--docs]
description: Make the gate run fully on this machine: find a browser and the Impeccable engine; when the engine is missing, download the pinned version (${ENGINE_VERSION}, about 30 MB) from github.com/pbakaus/impeccable releases into ~/.design-kit (or DK_HOME) and verify its sha256 before installing it. Without the engine the gate still runs and marks Impeccable "skipped"
flags[3]:
  --download: download the pinned engine even when one is already found (into the design-kit cache)
  --no-browser: skip the browser check
  --docs: also get what \`check-doc\` needs to draw pages, and \`check-art\` to draw a PDF or .ai file: download the pinned pdf.js (${PDFJS_VERSION}, about 10 MB from registry.npmjs.org, sha512 verified) into ~/.design-kit, and look for LibreOffice
notes[4]:
  Engine search order: IMPECCABLE_BIN, ~/.impeccable/bin/<version>, ~/.design-kit/impeccable/<version> (the pinned version, sha256 checked), then the impeccable skill's bundled binary (whatever version the skill ships)
  LibreOffice is never downloaded: install it from libreoffice.org, or set DK_SOFFICE. pdf.js order: DK_PDFJS, then the downloaded copy
  Browser order: DK_BROWSER, Edge, Chrome, Playwright's Chromium (\`npx playwright install chromium\`)
  The engine opens its own Chromium: IMPECCABLE_BROWSER (or PUPPETEER_EXECUTABLE_PATH, CHROME_PATH), else Chrome, Chromium, Edge or Brave where installed; when the gate runs on DK_BROWSER or Playwright's Chromium, it hands that browser (the full Chromium, not the headless shell) to the engine
`;

const FLAGS: Record<string, FlagSpec> = {
  download: { type: "boolean", hint: "--download" },
  "no-browser": { type: "boolean", hint: "--no-browser" },
  docs: { type: "boolean", hint: "--docs" },
};

export async function setupCommand(args: string[], rt: Runtime): Promise<Record<string, unknown>> {
  const p = parseCommandArgs("setup", args, FLAGS);
  const out: Record<string, unknown> = {};
  // Tìm cả khi --download: IMPECCABLE_BIN trỏ sai thì tải xong cổng vẫn hỏng, đừng báo "ready".
  const found = findImpeccable(rt.env);
  let engine = p.bool("download") ? undefined : found;
  // Bản trong thư mục skill là bản skill mang theo, không phải bản đã ghim.
  const pinned = !!engine && (engine.includes(ENGINE_VERSION) || engine === rt.env["IMPECCABLE_BIN"]);
  if (engine) out["impeccable"] = `found: ${tilde(engine, homedir())}${pinned ? "" : ` (whatever version the skill ships; --download gets the pinned ${ENGINE_VERSION})`}`;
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
  let hint: string | undefined;
  if (!p.bool("no-browser")) {
    const { browser, via } = await launchBrowser(rt.env);
    await browser.close();
    out["browser"] = via;
    // Engine tự mở trình duyệt riêng. Tới 14/12/2026 setup báo "ready" trên CI trong khi engine không thấy trình duyệt nào.
    const own = ENGINE_BROWSER_VARS.find((k) => rt.env[k]);
    const e = engineBrowserLine(own && { name: own, value: tilde(rt.env[own]!, homedir()) }, own ? undefined : await chromiumForTools(rt.env, via), via);
    out["impeccable_browser"] = e.line;
    hint = e.hint;
  }
  const more: string[] = [];
  if (p.bool("docs")) {
    let pdfjs = findPdfjs(rt.env);
    if (pdfjs) out["pdfjs"] = `found: ${tilde(pdfjs, homedir())}`;
    else {
      try {
        const d = await downloadPdfjs(rt.env);
        pdfjs = d.path;
        out["pdfjs"] = `downloaded pdf.js ${PDFJS_VERSION} (${(d.bytes / 1048576).toFixed(1)} MB, sha512 verified) to ${tilde(d.path, homedir())}`;
      } catch (e) {
        fail(`pdf.js: ${(e as Error).message}`, "IO_ERROR", ["Check the network, or set DK_PDFJS to a pdfjs-dist folder", "`design-kit check-doc --no-render` reads the structure without it"]);
      }
    }
    const soffice = findSoffice(rt.env);
    out["libreoffice"] = soffice ? `found: ${tilde(soffice, homedir())}` : "not found: PDF files can be checked in full, Word, PowerPoint and Excel files without contrast";
    if (!soffice) more.push("Install LibreOffice (libreoffice.org) or set DK_SOFFICE, so check-doc can draw Office files; on Windows with Microsoft Office, `check-doc --office` draws with that");
  }
  return {
    // --no-browser: chưa ai thử mở trình duyệt, nên chưa biết.
    status: p.bool("no-browser") ? "engine ready; no browser was looked for (--no-browser), so whether the gate can run here is not known" : "ready: the gate can run every check on this machine",
    ...out,
    help: [...(hint ? [hint] : []), ...more, "Run `design-kit check <file|dir|url> --strict`", ...(p.bool("docs") ? ["Run `design-kit check-doc <file|dir> --strict` for Word, PowerPoint, Excel and PDF files, `design-kit check-art <file>` for ads, flyers and .ai files"] : [])],
  };
}

/**
 * Dòng `impeccable_browser` của setup: trình duyệt engine sẽ mở. Cổng không đưa được trình duyệt nào (không Edge/Chrome theo kênh,
 * không DK_BROWSER, chưa tải Chromium đầy đủ của Playwright) thì setup không biết chắc engine có tự tìm được Chromium hay Brave cài
 * ở chỗ chuẩn không: nói vậy, kèm cách sửa nếu check báo Impeccable "not measured".
 */
export function engineBrowserLine(own: { name: string; value: string } | undefined, handed: string | undefined, via: string): { line: string; hint?: string } {
  if (own) return { line: `${own.name}=${own.value}` };
  if (handed) return { line: `${tilde(handed, homedir())} (the gate hands it to the engine)` };
  if (via === "msedge" || via === "chrome") return { line: "the engine finds an installed Chrome, Chromium, Edge or Brave itself" };
  return {
    line: "not handed (Playwright's full Chromium is not downloaded): the engine looks for Chrome, Chromium, Edge or Brave where they are usually installed",
    hint: "If `design-kit check` says Impeccable was not measured, run `npx playwright install chromium` (the gate hands that Chromium to the engine) or set IMPECCABLE_BROWSER",
  };
}
