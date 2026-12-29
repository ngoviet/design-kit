import { describe, expect, it } from "vitest";
import { gridFaults } from "../src/doc/sums.js";

/** Phép tính trong bảng gõ tay: báo đúng hàng lệch, và im ở những bảng đúng trông gần giống. */
const HEAD = ["STT", "Tên hàng", "SL", "Đơn giá", "Thành tiền"];
const ITEMS = [
  ["1", "Nồi cơm điện 3 lít", "2", "1.250.000", "2.500.000"],
  ["2", "Lòng nồi", "3", "320.000", "960.000"],
  ["3", "Dây nguồn", "1", "3.150.000", "3.150.000"],
  ["4", "Xửng hấp", "10", "45.000", "450.000"],
];
const total = (v: string, label = "Cộng"): string[] => ["", label, "", "", v];
const with_ = (i: number, c: number, v: string, rows = ITEMS): string[][] => rows.map((r, k) => (k === i ? r.map((x, j) => (j === c ? v : x)) : r));
const RIGHT = "7.060.000";

describe("số lượng × đơn giá", () => {
  it("bảng đúng thì im", () => expect(gridFaults([HEAD, ...ITEMS, total(RIGHT)])).toEqual([]));

  it("một hàng lệch: nói rõ hàng nào, và dòng cộng đứng về phía nào", () => {
    const rows = with_(2, 4, "3.510.000");
    expect(gridFaults([HEAD, ...rows, total(RIGHT)])).toEqual(['row 4 ("Dây nguồn"): 1 × 3.150.000 is 3.150.000, but "Thành tiền" says 3.510.000. "Cộng" agrees with 3.150.000']);
    // Dòng cộng đã cộng theo số sai: chỉ báo phép nhân.
    expect(gridFaults([HEAD, ...rows, total("7.420.000")])).toEqual(['row 4 ("Dây nguồn"): 1 × 3.150.000 is 3.150.000, but "Thành tiền" says 3.510.000']);
  });

  it("đọc được cả số có đơn vị, số lẻ, số viết 02, lối Anh, ký hiệu tiền", () => {
    const rows = [["Gạo", "2,5 kg", "20.000 đ", "50.000 đ"], ["Muối", "02 gói", "7.000 đ", "14.000 đ"], ["Đường", "4 kg", "25.000 đ", "110.000 đ"]];
    expect(gridFaults([["Hàng", "Số lượng", "Đơn giá", "Thành tiền"], ...rows])).toEqual([expect.stringMatching(/^row 4 \("Đường"\): 4 kg × 25\.000 đ is 100\.000, but "Thành tiền" says 110\.000 đ$/)]);
    expect(gridFaults([["Item", "Qty", "Unit price", "Amount"], ["Pot", "3", "$1,250.50", "$3,751.50"], ["Lid", "4", "$12.00", "$50.00"], ["Cord", "2", "$8.25", "$16.50"]])).toEqual([expect.stringMatching(/^row 3 \("Lid"\): 4 × \$12\.00 is 48, but "Amount" says \$50\.00$/)]);
  });

  it("làm tròn tới trăm, tới nghìn thì không phải sai; lệch hơn thế thì có", () => {
    const rows = (last: string): string[][] => [["Giấy", "3", "333.333", "1.000.000"], ["Bút", "7", "14.286", "100.000"], ["Sổ", "2", "45.500", last]];
    expect(gridFaults([["Hàng", "SL", "Đơn giá", "Thành tiền"], ...rows("91.000")])).toEqual([]);
    expect(gridFaults([["Hàng", "SL", "Đơn giá", "Thành tiền"], ...rows("92.000")])).toHaveLength(1);
  });

  it("có cột chiết khấu thì hàng có chiết khấu không phải sai", () => {
    const head = ["Hàng", "SL", "Đơn giá", "Chiết khấu", "Thành tiền"];
    const rows = (cut: string): string[][] => [["Nồi", "2", "1.000.000", "", "2.000.000"], ["Lòng nồi", "3", "300.000", "", "900.000"], ["Xửng", "4", "50.000", cut, "180.000"]];
    expect(gridFaults([head, ...rows("10%")])).toEqual([]);
    expect(gridFaults([head, ...rows("")])).toEqual([expect.stringContaining('row 4 ("Xửng")')]);
  });

  it("các cột không nhân với nhau thì không đoán", () => {
    expect(gridFaults([["Dòng máy", "Dung tích", "Công suất", "Bảo hành"], ["Nhỏ", "1", "300", "24"], ["Vừa", "2", "500", "24"], ["Lớn", "3", "700", "36"]])).toEqual([]);
    // 1 × giá = giá ở mọi hàng: chưa đủ để nói cột cuối là phép nhân.
    expect(gridFaults([["Hàng", "SL", "Giá", "Giá bán lẻ"], ["A", "1", "200.000", "200.000"], ["B", "1", "300.000", "300.000"], ["C", "1", "400.000", "450.000"]])).toEqual([]);
    // Hàng nào cũng 2, 3, 6: khớp tình cờ. Có hai kết quả khác nhau thì mới là bằng chứng.
    const same = (last: string): string[][] => [["Đội A", "2", "3", "6"], ["Đội B", "2", "3", "6"], ["Đội C", "2", "3", last]];
    expect(gridFaults([["Đội", "Thắng", "Hoà", "Bàn thua"], ...same("9")])).toEqual([]);
    expect(gridFaults([["Đội", "SL", "Đơn giá", "Thành tiền"], ["Đội D", "4", "3", "12"], ...same("9")])).toHaveLength(1);
    // Bảng đã rút gọn: không phán.
    expect(gridFaults([HEAD, ...with_(2, 4, "3.510.000"), ["…", "…", "…", "…", "…"], total(RIGHT)])).toEqual([]);
  });
});

describe("dòng cộng, thuế", () => {
  it("tổng gõ sai", () => {
    expect(gridFaults([HEAD, ...ITEMS, total("7.600.000", "Tổng cộng")])).toEqual(['row 6: "Tổng cộng" says 7.600.000, but the rows above add up to 7.060.000']);
    // Bảng chỉ có tên và tiền, không có phép nhân nào.
    const cost = (sum: string): string[] => gridFaults([["Khoản chi", "Số tiền"], ["Điện", "1.200.000"], ["Nước", "300.000"], ["Tổng", sum]]);
    expect([cost("1.500.000"), cost("1.600.000")]).toEqual([[], [expect.stringContaining("add up to 1.500.000")]]);
  });

  it("một số viết lối Anh giữa bảng viết lối Việt: số nào tự nói được thì vẫn cộng", () => {
    const mixed = with_(1, 4, "960,000").map((r, i) => (i === 0 ? r.map((v, j) => (j === 4 ? "2,500,000" : v)) : r));
    expect(gridFaults([HEAD, ...mixed, total(RIGHT)])).toEqual([]);
    expect(gridFaults([HEAD, ...mixed, total("7.600.000")])).toEqual([expect.stringContaining("add up to 7.060.000")]);
    // Tên cột không nói là tiền thì "1.500" cạnh "2,500.5" không biết là bao nhiêu.
    expect(gridFaults([["Mẫu", "Lần 1"], ["A", "1.500"], ["B", "2,500.5"], ["C", "1.234,5"], ["Tổng", "9.999.999"]])).toEqual([]);
  });

  it("bảng một món: tin khi hàng đó tự cho thấy phép nhân", () => {
    const one = (qty: string, sum: string): string[] => gridFaults([HEAD, ["1", "Nồi cơm điện 3 lít", qty, "1.250.000", qty === "2" ? "2.500.000" : "1.250.000"], total(sum)]);
    expect(one("2", "2.500.000")).toEqual([]);
    expect(one("2", "5.200.000")).toEqual([expect.stringContaining('"Cộng" says 5.200.000, but the rows above add up to 2.500.000')]);
    // 1 × giá = giá: chưa phải bằng chứng, có thể bảng còn phần ở trang trước.
    expect(one("1", "5.200.000")).toEqual([]);
  });

  it("thuế theo mức ghi trên dòng, rồi tổng sau thuế", () => {
    const tail = (tax: string, all: string): string[] => gridFaults([HEAD, ...ITEMS, total(RIGHT, "Cộng tiền hàng"), total(tax, "Thuế GTGT 8%"), total(all, "Tổng thanh toán")]);
    expect(tail("564.800", "7.624.800")).toEqual([]);
    expect(tail("706.000", "7.766.000")).toEqual(['row 7: "Thuế GTGT 8%" says 706.000, but 8% of 7.060.000 is 564.800']);
    expect(tail("564.800", "7.642.800")).toEqual(['row 8: "Tổng thanh toán" says 7.642.800, but "Cộng tiền hàng" and the rows after it come to 7.624.800']);
  });

  it("giảm giá sau dòng cộng là trừ đi", () => {
    const tail = (all: string): string[] => gridFaults([HEAD, ...ITEMS, total(RIGHT), total("60.000", "Giảm giá"), total(all, "Tổng cộng")]);
    expect([tail("7.000.000"), tail("7.120.000")]).toEqual([[], [expect.stringContaining("come to 7.000.000")]]);
  });

  it("tổng đã gồm thuế: có mức thì nhân vào, không có mức thì không phán", () => {
    const one = (label: string, v: string): string[] => gridFaults([HEAD, ...ITEMS, total(v, label)]);
    expect(one("Tổng cộng (đã gồm VAT 8%)", "7.624.800")).toEqual([]);
    expect(one("Tổng cộng (đã gồm VAT 8%)", "7.900.000")).toHaveLength(1);
    expect(one("Tổng cộng đã gồm VAT", "7.624.800")).toEqual([]);
    expect(one("Tổng trước thuế", "7.624.800")).toHaveLength(1);
  });

  it("bảng chia phần, hàng phần mang tổng của nó; ô \"Liên hệ\"; tổng lợi nhuận", () => {
    const parts = (sum: string): string[] => gridFaults([HEAD, ["A", "Phần bếp", "", "", "3.460.000"], ...ITEMS.slice(0, 2), ["B", "Phụ kiện", "", "", "3.600.000"], ...ITEMS.slice(2), total(sum)]);
    expect([parts(RIGHT), parts("7.600.000")]).toEqual([[], [expect.stringContaining("row 8")]]);
    expect(gridFaults([HEAD, ...with_(1, 4, "Liên hệ"), total("9.999.000")])).toEqual([]);
    expect(gridFaults([["Khoản", "Số tiền"], ["Doanh thu", "900.000"], ["Chi phí", "600.000"], ["Tổng lợi nhuận", "300.000"]])).toEqual([]);
  });

  it("cột số dư, tồn, lũy kế không cộng dọc; hàng đầu kỳ, \"trong đó\" không phải món cộng thêm; phụ cấp, tạm ứng làm lệch phép nhân", () => {
    const run = (head: string): string[] => gridFaults([["Ngày", "Thu", head], ["01/11", "1.000.000", "3.000.000"], ["02/11", "2.500.000", "5.500.000"], ["Cộng", "3.500.000", "5.500.000"]]);
    for (const h of ["Số dư (tiền)", "Doanh thu lũy kế", "Số lượng tồn", "Tiền còn lại"]) expect([h, run(h)]).toEqual([h, []]);
    expect(run("Tiền chi")).toHaveLength(1);
    const list = (a: string, sum: string): string[] => gridFaults([["Khoản", "Số tiền"], [a, "500.000"], ["Bán lẻ", "900.000"], ["Bán sỉ", "600.000"], ["Tổng", sum]]);
    expect([list("Tồn đầu kỳ", "1.500.000"), list("Trong đó: khách mới", "1.500.000"), list("Bán qua mạng", "2.000.000")]).toEqual([[], [], []]);
    expect(list("Bán qua mạng", "1.500.000")).toHaveLength(1);
    const pay = (extra: string): string[] => gridFaults([["Người", "Ngày công", "Đơn giá", extra, "Thành tiền"], ["An", "20", "300.000", "0", "6.000.000"], ["Bình", "22", "300.000", "0", "6.600.000"], ["Chi", "25", "300.000", "500.000", "8.000.000"]]);
    expect([pay("Phụ cấp"), pay("Tạm ứng")]).toEqual([[], []]);
    expect(pay("Mã thẻ")).toHaveLength(1);
  });

  it("tên hàng bắt đầu bằng Tổng không phải dòng cộng", () => {
    const rows = [["Tổng đài 8 máy lẻ", "2", "1.000.000", "2.000.000"], ["Điện thoại bàn", "8", "250.000", "2.000.000"], ["Dây mạng", "3", "100.000", "300.000"]];
    const head = ["Hàng", "SL", "Đơn giá", "Thành tiền"];
    expect(gridFaults([head, ...rows, ["Tổng", "", "", "4.300.000"]])).toEqual([]);
    expect(gridFaults([head, ["Điện thoại bàn", "8", "250.000", "2.000.000"], ["Dây mạng", "3", "100.000", "300.000"], ["Tổng đài 8 máy lẻ", "2", "1.000.000", "2.100.000"], ["Tủ", "2", "10.000", "20.000"]])).toEqual([expect.stringContaining('row 4 ("Tổng đài 8 máy lẻ")')]);
  });
});
