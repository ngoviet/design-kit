/** Các phép đo của check-art. Ngưỡng và nguồn: docs/tieu-chi-tai-lieu-va-hinh.md, mục 4 và 6. */
export interface ArtCheck {
  id: string;
  gate: "hard" | "soft";
  what: string;
  /** Chỉ đo khi có cờ này. */
  with?: "for" | "print";
  /** Loại tệp có phép đo; thiếu là mọi loại. */
  only?: ArtKind[];
}
export type ArtKind = "picture" | "psd" | "pdf" | "cdr";

export const ART_CHECKS: ArtCheck[] = [
  { id: "contrast", gate: "hard", what: "text at 4.5:1 or more against what is right behind the letters, large text (24 px, or 18.7 px bold, at the size it is shown) 3:1" },
  { id: "placeholder", gate: "hard", what: "no lorem ipsum, TODO, [insert …] left in the text" },
  { id: "text-size", gate: "soft", what: "text at 12 px or more when the picture is shown 360 px wide (--display), or 8 pt in print (--print)" },
  { id: "edge", gate: "soft", what: "text keeps at least 3% of the short side away from the edge" },
  { id: "fonts", gate: "soft", only: ["psd", "pdf", "cdr"], what: "at most two font families, none of the pre-Unicode Vietnamese ones (.Vn…, VNI-…)" },
  { id: "sharpness", gate: "soft", only: ["picture"], what: "the picture was not enlarged from a smaller one" },
  { id: "links", gate: "soft", only: ["cdr"], what: "pictures travel inside the file instead of being linked from the author's disk" },
  { id: "place", gate: "hard", with: "for", what: "size, shape and format the place asks for" },
  { id: "safe-zone", gate: "hard", with: "for", what: "text and main items stay out of the part that buttons and names cover" },
  { id: "resolution", gate: "hard", with: "print", what: "pictures at 150 ppi or more at the printed size (soft under 225; from A2 up, soft under 100)" },
];
