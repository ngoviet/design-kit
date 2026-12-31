/** Các phép đo của check-video. Ngưỡng và nguồn: docs/tieu-chi-tai-lieu-va-hinh.md, mục 6 và 7. */
export interface VideoCheck {
  id: string;
  gate: "hard" | "soft";
  what: string;
  /** Loại tệp có phép đo. */
  only: Array<"video" | "captions">;
  /** Chỉ đo khi nơi đăng (--for) có quy định đó. */
  with?: "place" | "front" | "bars";
}
export const VIDEO_CHECKS: VideoCheck[] = [
  { id: "file", gate: "hard", only: ["video"], what: "the file is whole and every picture in it decodes" },
  { id: "flash", gate: "hard", only: ["video"], what: "nothing flashes more than three times in one second on over a quarter of the central field of view, seen full screen (WCAG 2.3.1), counting red flashes too" },
  { id: "code", gate: "hard", only: ["video"], what: "QR codes and barcodes on the pictures taken read, have their empty margin, and hold real content" },
  { id: "captions", gate: "hard", only: ["captions"], what: "every caption can be shown: UTF-8, times that players read, none that ends before it starts or starts after the video has ended" },
  { id: "placeholder", gate: "hard", only: ["captions"], what: "no lorem ipsum, TODO, [insert …] left in the captions" },
  { id: "place", gate: "hard", only: ["video"], with: "place", what: "shape, size, length, weight and format the place asks for" },
  { id: "code-print", gate: "soft", only: ["video"], what: "codes dark on light, with error correction left, readable at the size they are shown" },
  { id: "reading", gate: "soft", only: ["captions"], what: "captions of at most 2 lines of 42 characters, 17 characters a second, 0.83 to 7 s on screen, one at a time" },
  { id: "bars", gate: "soft", only: ["video"], with: "bars", what: "no black bars built into the picture" },
  { id: "start", gate: "soft", only: ["video"], with: "front", what: "the index (moov) is at the front of the file, so it plays before it has all arrived" },
];

/** Quy định của nơi đăng cho video, đọc ngày 31/12/2026. */
export interface VideoPlace {
  name: string;
  /** Các khổ được nhận, kèm cỡ nhỏ nhất; "tall" là vuông hay dọc đều được. */
  shapes?: Array<{ w: number; h: number; least?: true }>;
  tall?: true;
  seconds?: number;
  bytes?: number;
  /** Bit mỗi giây, tối thiểu. */
  rate?: number;
  formats?: string[];
  front?: true;
  bars?: true;
  /** Tên nơi đăng tương ứng của check-art. */
  art?: string;
}
export const VIDEO_PLACES: Record<string, VideoPlace> = {
  reels: { name: "a Reels ad", shapes: [{ w: 9, h: 16 }], art: "reels" },
  shorts: { name: "YouTube Shorts", tall: true, seconds: 180, bars: true },
  tiktok: { name: "a TikTok in-feed ad", shapes: [{ w: 540, h: 960, least: true }, { w: 960, h: 540, least: true }, { w: 640, h: 640, least: true }], seconds: 600, bytes: 500 * 1024 * 1024, rate: 516_000, formats: ["MP4", "MOV"] },
  youtube: { name: "YouTube", front: true, bars: true },
  web: { name: "a web page", front: true },
};
