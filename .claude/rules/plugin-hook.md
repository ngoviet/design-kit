---
paths:
  - "hooks/**"
  - "skills/**"
  - ".claude-plugin/**"
  - "test/goi.test.ts"
---

# Plugin Claude Code: skill và hook

- Đóng gói:
  - Plugin Claude Code: `.claude-plugin/` (plugin và marketplace), `skills/design-kit/SKILL.md` (mục Rules ở đầu; thân dưới 5 nghìn token, cách đo và cách giữ: mục "Độ dài của SKILL.md" dưới đây), `skills/design-kit/reference/traps.md` (toàn bộ bẫy, 11 nhóm), `reference/philosophies.md` (triết lý, 26/12/2026: con số nào không có nguồn thì đánh dấu †), `reference/documents.md` (Word, PowerPoint, Excel, PDF, 29/12/2026: cách trả lời `fix-doc` và cách làm đẹp mà không đổi nội dung), `reference/artwork.md` (quảng cáo, tệp thiết kế, 30/12/2026: cách khoanh vùng, cách góp ý khi chỉ còn tấm ảnh), `reference/video.md` (video, phụ đề, 31/12/2026), `reference/blocks.md` (khối nào cho thấy gì) và `reference/gate.md` (chi tiết của cổng, `check-image`, `check-mod`; cả hai tách từ SKILL.md ngày 01/01/2027), `hooks/`. Phần `description` giữ dưới 1.536 ký tự, dài hơn thì danh sách skill cắt mất đuôi.
  - Trên PC1 plugin cài từ marketplace thư mục `D:\code\design-kit` (`claude plugin marketplace add D:/code/design-kit`, `claude plugin install design-kit@design-kit`). Claude Code đọc thẳng repo, nên sửa skill hay hook là có hiệu lực ở phiên mới. Không còn junction trong `~/.claude/skills/`, đừng tạo lại, vì skill sẽ bị nạp hai lần.
- `hooks/nhac-giao-dien.mjs`: hook của plugin, không phụ thuộc gói nào.
  - PostToolUse: nhắc khi có sửa tệp giao diện, tối đa 15 phút một lần.
  - Stop: đọc transcript, chặn đúng một lần nếu sau lần sửa giao diện cuối chưa chạy `design-kit check`. Tệp không còn tồn tại thì bỏ qua.
  - Hình (svg, png, jpg, webp, avif, ico có tên tệp hay thư mục là logo, icon, favicon, brand, ký hiệu…): hai sự kiện trên đòi `design-kit check-image` trên tệp hay thư mục chứa nó. Mẫu nhận lần chạy cổng trang không được khớp `check-image`/`check-mod` (từng khớp, vì dấu gạch là ranh giới từ).
  - Mod Claude Code: tệp `.tsx`/`.jsx` trong `hooks/` của plugin gần nhất có `hooks/hooks.json` vẽ bằng `ui.render`, nên hai sự kiện trên đòi `claude plugin test` (hoặc `tools/check.sh` của repo) thay cho cổng. Phải xét "nằm trong `hooks/`", vì chính design-kit cũng là plugin có `hooks/hooks.json`: chỉ xét "thuộc plugin" thì `blocks/react/src/*.tsx` bị miễn kiểm nhầm.

## Độ dài của SKILL.md (01/01/2027)

- Sau khi nén ngữ cảnh, Claude Code chỉ giữ khoảng 5.000 token đầu của một skill, và mỗi lần gọi đều trả đủ giá của cả thân. Từ 0.5.0 tới 0.11.0 thân dài dần, mỗi bản thêm vài câu, tới khoảng 7 nghìn mà không ai thấy: `test/skill.test.ts` nay canh số ký tự.
- Đo bản đang sửa, không cần cài: `claude --plugin-dir D:/code/design-kit plugin details design-kit`, đọc cột `on-invoke`. Phải là máy đã đăng nhập: chạy với một `CLAUDE_CONFIG_DIR` trống thì nó lấy số ký tự chia bốn, ra 4,3 nghìn cho bản 7 nghìn.
- Thêm một điều vào skill thì hỏi trước: agent cần nó ở **mọi** lần gọi, hay chỉ khi gặp một loại việc? Loại sau ghi vào `reference/`, và mục Rules phải nói rõ lúc nào thì mở tệp đó. Tệp khác dẫn tới số mục (§1, §2, §2b, §2c, §3): đừng đổi số.
- **Bảng ở quy tắc 7 chỉ chứa tệp phải đọc trước khi dựng.** Agent đọc cả bảng trong một lệnh ngay đầu việc, không xét điều kiện từng hàng: khi `gate.md` và `blocks.md` còn nằm trong bảng, 8/8 lượt dựng trang mở cả hai trước lần kiểm đầu tiên. Dời ra thành câu "Two files are for later" thì còn 1/4 và 0/4 (đo 01/01/2027, mỗi đề một lượt), bớt khoảng 10 nghìn ký tự mỗi trang. Tệp chỉ cần về sau thì ghi vào câu đó.
- Câu "only those" ở quy tắc 7 còn làm vài lượt đọc `traps.md`, `philosophies.md` theo nhóm thay vì cả tệp, bớt thêm khoảng 6 nghìn ký tự. Bốn trang đo không thấy hỏng gì vì thế, nhưng bốn trang là ít: gặp trang dính một bẫy đã ghi trong `traps.md` thì xem lượt đó có đọc nhóm ấy không.

## Bẫy

- **Python trên Windows** mở tệp ở chế độ văn bản (`open(p, "w")`) sẽ ghi CRLF. Frontmatter của SKILL.md có CRLF thì harness không đọc được `description` (gặp 09/11/2026). Phải dùng `open(p, "w", newline="\n")` hoặc ghi ở chế độ nhị phân.
- **Hook Stop từng chỉ thấy Write/Edit**: tệp sửa qua Bash, PowerShell, MCP lọt hết. Nay thêm tệp git thấy đã đổi sau khi phiên bắt đầu (so mtime với lúc lệnh kiểm có kết quả), gồm cả tệp đã `git add` (26/12/2026: `git diff` không cờ chỉ thấy phần chưa đưa vào vùng chờ).
