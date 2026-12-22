// design-kit · ngày, giờ, số, tiền viết theo lối Việt. Nạp bằng <script src="dinh-dang.js"></script>, dùng qua biến dinhDang.
// Vì sao có tệp này (đo 22/12/2026): dateStyle "short" cho năm hai chữ số ở trình duyệt mới, bốn ở bản cũ; notation "compact" cho "15 N", "2,5 T"
// mà người Việt không đọc ra. Giờ luôn theo Việt Nam, không theo máy chủ hay máy người xem.
const dinhDang = (() => {
  const TZ = "Asia/Ho_Chi_Minh";
  const f = (o) => new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, ...o });
  const ngay = f({ day: "2-digit", month: "2-digit", year: "numeric" });
  const thu = f({ weekday: "long", day: "2-digit", month: "2-digit" });
  const gio = f({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const so = new Intl.NumberFormat("vi-VN");
  const gon = new Intl.NumberFormat("vi-VN", { notation: "compact", compactDisplay: "long", maximumFractionDigits: 1 });
  const cach = new Intl.RelativeTimeFormat("vi", { numeric: "auto" });
  return {
    /** 22/12/2026 */ ngay: (d) => ngay.format(d),
    /** Thứ Ba, 22/12 */ thu: (d) => thu.format(d),
    /** 09:05 */ gio: (d) => gio.format(d),
    /** 1.290.000 */ so: (n) => so.format(n),
    /** 1.290.000 ₫, dấu cách không ngắt */ tien: (n) => `${so.format(n)}\u{a0}₫`,
    /** 1,3 triệu */ gon: (n) => gon.format(n),
    /** 5 phút trước, hôm qua */
    cachDay: (d, nay = new Date()) => {
      const s = (d - nay) / 1000;
      for (const [u, n] of [["day", 86400], ["hour", 3600], ["minute", 60]]) if (Math.abs(s) >= n) return cach.format(Math.round(s / n), u);
      return "vừa xong";
    },
    /** Ngày cách hôm nay n ngày: ngày mẫu trong khối không bị cũ. */ sauNgay: (n, tu = new Date()) => new Date(tu.getTime() + n * 86400000),
    /** Bỏ dấu và gạch nối để so khi tìm: "Wi‑Fi tầng" thành "wifi tang". */
    khongDau: (s) => s.normalize("NFD").replace(/[\p{M}\p{Pd}]/gu, "").replace(/[đĐ]/g, "d").toLowerCase().trim(),
  };
})();
