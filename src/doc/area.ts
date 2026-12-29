import type { OfficeFile } from "./pkg.js";
import { Book, colWidths, inRange, rangesOf, type Sheet } from "./sheet.js";

/** Ô có chữ, người mở bảng tính thấy được, mà nằm ngoài vùng in: không có trên trang vẽ ra. */
export function offPaper(b: Book): Array<{ sheet: Sheet; cells: string[] }> {
  return b.sheets.flatMap((sheet) => {
    const area = rangesOf(b.names.get(`_xlnm.Print_Area#${sheet.index}`) ?? "");
    if (sheet.hidden || !area.length) return [];
    const shut = new Set((sheet.root.at("s:sheetData")?.each("s:row") ?? []).filter((r) => /^(1|true)$/.test(r.attr("hidden") ?? "0")).map((r) => Number(r.attr("r"))));
    const wide = colWidths(sheet);
    const cells = sheet.cells.filter((c) => (c.text?.trim() || c.num !== undefined || c.formula !== undefined) && !shut.has(c.row) && wide(c.col) && !area.some((r) => inRange(r, c))).map((c) => c.ref);
    return cells.length ? [{ sheet, cells }] : [];
  });
}

/** Bản sao đã bỏ vùng in, chỉ để đo màu chữ. Bỏ luôn khổ giấy và tỉ lệ in: bản ép vào một trang làm chữ nhỏ lại, mà mức phải đạt tính theo cỡ chữ. */
export function withoutAreas(f: OfficeFile, sheets: Sheet[]): Buffer {
  const names = (f.xml(f.main)!.at("s:definedNames")?.each("s:definedName") ?? []).filter((n) => n.attr("name") === "_xlnm.Print_Area");
  for (const n of names) f.patch(f.main).remove(n);
  for (const s of sheets) for (const n of [s.root.at("s:pageSetup"), s.root.at("s:sheetPr", "s:pageSetUpPr")]) if (n) f.patch(s.part).remove(n);
  return f.save();
}
