import type { DrawnDoc, Ink } from "./draw.js";
import { altProblem, count, type DocFinding, type DocReport, isLegacyFont, mostlyVietnamese, placeholderIn, places, quote, titleProblem } from "./text.js";

/** Phát hiện tương phản của mọi loại tệp. Cùng một cặp màu ở nhiều trang là một dòng: sửa một chỗ trong kiểu là hết. */
export function contrastFindings(d: DrawnDoc, pageName: (n: number) => string, fix: DocFinding["fix"]): DocFinding[] {
  const by = new Map<string, { ink: Ink; pages: number[]; n: number }>();
  for (const p of d.pages) for (const ink of p.low) {
    const key = `${ink.fg} ${ink.bg} ${ink.need}`;
    const seen = by.get(key);
    if (!seen) by.set(key, { ink, pages: [p.n], n: ink.n });
    else {
      seen.n += ink.n;
      if (!seen.pages.includes(p.n)) seen.pages.push(p.n);
      if (ink.ratio < seen.ink.ratio) seen.ink = ink;
    }
  }
  return [...by.values()].sort((a, b) => a.ink.ratio - b.ink.ratio).map(({ ink, pages, n }) => {
    const more = `${n > 1 ? ` and ${n - 1} more` : ""}${pages.length > 1 ? `, also on ${places(pages.slice(1).map(pageName))}` : ""}`;
    return {
      gate: "hard", check: "contrast", where: pageName(pages[0]!), fix,
      detail: ink.fg === "none"
        ? `${quote(ink.text)}${more} cannot be seen: it has the colour of what is behind it, or something covers it`
        : `${(Math.floor(ink.ratio * 100) / 100).toFixed(2)}:1, needs ${ink.need}:1: ${ink.fg} on ${ink.bg}, ${+ink.pt.toFixed(1)} pt${ink.bold ? " bold" : ""}, ${quote(ink.text)}${more}`,
    };
  });
}

export function checkPdf(d: DrawnDoc): DocReport {
  const out: DocFinding[] = [];
  const add = (gate: DocFinding["gate"], check: string, where: string, detail: string): void => void out.push({ gate, check, where, detail, fix: "source" });
  const page = (n: number): string => `page ${n}`;

  // ---- Lớp chữ ----
  const flat = d.pages.filter((p) => !p.letters && (p.pictures > 0.05 || p.paths));
  const scans = flat.filter((p) => p.pictures > 0.05);
  const drawn = flat.filter((p) => p.pictures <= 0.05);
  if (scans.length) add("hard", "text-layer", page(scans[0]!.n), `${count(scans.length, "page is", "pages are")} only a picture (${places(scans.map((p) => String(p.n)), 6)}): nothing to search, copy or read aloud. Export from the source file, or run text recognition`);
  if (drawn.length) add("soft", "text-layer", page(drawn[0]!.n), `${count(drawn.length, "page has", "pages have")} drawings but no text (${places(drawn.map((p) => String(p.n)), 6)}): text turned to outlines cannot be searched or read aloud`);
  const rubbish = d.pages.filter((p) => p.garbled > 2 && p.garbled > p.letters * 0.02);
  if (rubbish.length) add("hard", "text-layer", page(rubbish[0]!.n), `text copies out as unreadable characters on ${count(rubbish.length, "page")}: the font has no Unicode map`);
  const fonts = new Map<string, { embedded: boolean; n: number }>();
  for (const p of d.pages) for (const f of p.fonts) if (!fonts.has(f.name)) fonts.set(f.name, { embedded: f.embedded, n: p.n });
  const old = [...fonts].filter(([name]) => isLegacyFont(name));
  if (old.length) add("hard", "text-layer", page(old[0]![1].n), `text set in ${old.map(([n]) => n).join(", ")}, a pre-Unicode Vietnamese font: search and screen readers get the wrong letters`);

  // ---- Thẻ, tiêu đề, ngôn ngữ ----
  const loose = d.pages.filter((p) => p.untagged);
  if (!d.tagged) add("hard", "tags", "document", "the file is not tagged: screen readers get no headings, no reading order, no table structure. Export again with tags on (Word: Options, Document structure tags for accessibility)");
  else if (loose.length) add("hard", "tags", page(loose[0]!.n), `text outside the tags on ${count(loose.length, "page")}: screen readers skip it`);
  const title = titleProblem(d.title);
  if (title) add("hard", "doc-title", "properties", title);
  else if (!d.showsTitle) add("hard", "doc-title", "properties", `it has the title ${quote(d.title)} but tells readers to show the file name instead (DisplayDocTitle is off)`);
  if (!d.lang.trim()) add("hard", "language", "document", "no language is declared, so screen readers guess the voice");
  else if (!/^vi\b/i.test(d.lang.trim()) && mostlyVietnamese(d.pages.map((p) => p.text).join("\n"))) add("hard", "language", "document", `the text is Vietnamese but the file declares ${d.lang.trim()}: screen readers read it with the wrong voice. Set the proofing language to Vietnamese in the source file, then export again`);

  // ---- Phông, hình ----
  const loose2 = [...fonts].filter(([, f]) => !f.embedded);
  if (loose2.length) add("hard", "fonts-embedded", page(loose2[0]![1].n), `${count(loose2.length, "font")} not embedded (${places(loose2.map(([n]) => n))}): another machine swaps in a different one and lines move`);
  for (const p of d.pages) {
    const bad = p.figures.filter((f) => altProblem(f.alt));
    if (bad.length) add("hard", "alt", page(p.n), `${count(bad.length, "figure")}: ${altProblem(bad[0]!.alt)}`);
    const left = placeholderIn(p.text);
    if (left) add("hard", "placeholder", page(p.n), `placeholder text ${quote(left)} is still there`);
  }
  if (d.tagged && !d.pages.some((p) => p.figures.length) && d.pages.some((p) => p.pictures > 0.05)) add("hard", "alt", page(d.pages.find((p) => p.pictures > 0.05)!.n), "pictures are on the page but not tagged as figures, so they carry no alt text");
  out.push(...contrastFindings(d, page, "source"));
  const first = d.pages[0];
  return {
    size: `${count(d.total, "page")}${first ? `, ${Math.round(first.w / 72 * 25.4)} × ${Math.round(first.h / 72 * 25.4)} mm` : ""}`,
    findings: out,
    notes: [`fonts: ${[...fonts.keys()].slice(0, 6).join(", ") || "none"}`, ...(d.producer ? [`made with ${d.producer}`] : [])],
  };
}
