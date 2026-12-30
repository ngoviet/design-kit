/**
 * Quy định của nơi đăng, đọc ngày 29 và 30/12/2026. Nguồn từng dòng: docs/tieu-chi-tai-lieu-va-hinh.md, mục 6. Chỉ ghi điều trang của họ viết ra; nơi nào
 * bắt tải tệp mẫu về xem (TikTok) thì không có ở đây.
 */
export interface Place {
  name: string;
  /** Bắt buộc đúng cỡ này. */
  exact?: [number, number];
  min?: [number, number];
  /** Nên có, không bắt buộc. */
  best?: [number, number];
  /** Tỉ lệ ngang trên dọc. */
  ratio?: { from: number; to: number; say: string };
  /** Phần cạnh bị nút bấm, tên trang che mất, tính theo chiều cao hay chiều rộng. */
  covered?: { top?: number; right?: number; bottom?: number; left?: number };
  /** Chữ chiếm tối đa ngần này diện tích. */
  textShare?: number;
  noText?: true;
  /** Chỉ nhận JPEG, hoặc PNG không trong suốt. */
  opaque?: true;
}

const same = (w: number, h: number): { from: number; to: number; say: string } => ({ from: (w / h) * 0.985, to: (w / h) * 1.015, say: `${w}:${h}` });

export const PLACES: Record<string, Place> = {
  reels: { name: "a Reels ad", ratio: same(9, 16), covered: { bottom: 0.35 } },
  instagram: { name: "an Instagram post", ratio: { from: 0.795, to: 1.92, say: "between 4:5 and 1.91:1" } },
  link: { name: "a link preview (Open Graph)", min: [600, 315], best: [1080, 0] },
  youtube: { name: "a YouTube thumbnail", min: [640, 0], best: [3840, 2160] },
  "youtube-banner": { name: "a YouTube channel banner", min: [2048, 1152], ratio: same(16, 9), covered: { left: (1 - 1235 / 2048) / 2, right: (1 - 1235 / 2048) / 2, top: (1 - 338 / 1152) / 2, bottom: (1 - 338 / 1152) / 2 } },
  zalo: { name: "a Zalo ad", min: [1024, 533], ratio: same(1024, 533), textShare: 0.5 },
  "google-play": { name: "a Google Play feature graphic", exact: [1024, 500], opaque: true },
  merchant: { name: "a Google Merchant product picture", min: [500, 500], noText: true },
};
