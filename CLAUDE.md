# CLAUDE.md: design-kit

Chuẩn và cổng cho giao diện do agent làm.

- Phần chuẩn: token, sáu hướng DESIGN.md, hai mươi bộ màu, khối mẫu. Ba trục độc lập: hướng (`data-dk`: hình khối, chữ, chất liệu), bộ màu (`data-chu-de`: chỉ màu), điều kiện của người dùng (`data-theme`, `data-dk-xa`, `data-trong-suot`).
- Phần cổng: CLI `design-kit check`, TypeScript, chuẩn AXI, khuôn theo `D:\code\imp-axi`.
- Lý do và quyết định: `docs/quyet-dinh.md`. Ngưỡng: `docs/tieu-chi.md`. Nguồn: `docs/nguon.md`, sinh bằng `npm run nguon` từ kho research-hub, không sửa tay.
- Nhật ký các giai đoạn trước khi public: `docs/nhat-ky.md`.

## Bản đồ

- `tokens/`: `fonts.css` hoặc `fonts-local.css` (nạp đầu tiên), `core.css` (khoảng cách, thang chữ, chuyển động, token theo vai trò), sáu tệp hướng, `themes.css` (bộ màu người dùng chọn).
- `design/<huong>/DESIGN.md`: sinh từ token.
- `blocks/html/`: khối HTML/CSS thuần, kèm `<khoi>.steps.json` cho các trạng thái sau thao tác. `blocks/react/`: Vite, React, shadcn/ui trên cùng token.
- `src/`: CLI. Mỗi lệnh một tệp trong `commands/`; cổng ở `commands/check.ts`, phép đo trong trang ở `probe.ts`, danh sách phép đo ở `checks.ts`; `mod/` cho `check-mod`, `image/` cho `check-image`, `doc/` cho `check-doc` và `fix-doc`, `art/` cho `check-art`, `video/` cho `check-video`.
- `hooks/`, `skills/design-kit/`, `.claude-plugin/`: plugin Claude Code.
- `data/`: hạt giống bộ màu, số đo font, màu theme. `scripts/`: script sinh tệp và kiểm màu. `test/`: vitest, trang mẫu trong `test/fixtures/`.

## Đọc thêm khi nào

Rule trong `.claude/rules/` tự nạp khi Claude đọc hoặc sửa tệp khớp `paths`. Rule không tự nạp khi sửa bằng lệnh shell như `sed -i`, hoặc khi phiên mở ở checkout chính mà sửa tệp trong một worktree: lúc đó tự đọc tệp ở cột phải trước khi sửa.

| Đụng tới | Tệp |
|---|---|
| Phép đo của cổng: `src/*.ts`, `src/commands/check.ts`, `test/check*` | `.claude/rules/cong-check.md` |
| Bàn phím ảo, vùng an toàn, máy gập, TV, rê chuột, mật độ ảnh, phóng chữ, tự phát tiếng | `.claude/rules/phep-do-thiet-bi.md` |
| Trình duyệt, engine Impeccable, `standalone`, `inline` | `.claude/rules/cong-trinh-duyet.md` |
| `check-mod` | `.claude/rules/check-mod.md` |
| `check-image` | `.claude/rules/check-image.md` |
| `check-doc`, `fix-doc` (Word, PowerPoint, Excel, PDF) | `.claude/rules/check-doc.md` |
| `check-art` (ảnh quảng cáo, tờ rơi, PSD, AI, CDR), và phép đo màu chữ trong `src/doc/draw.ts` | `.claude/rules/check-art.md` |
| `check-video` (video, GIF, phụ đề) | `.claude/rules/check-video.md` |
| `blocks/`, tệp steps, shadcn | `.claude/rules/khoi-mau.md` |
| `tokens/`, `design/`, bộ màu, font, `scripts/` | `.claude/rules/token-mau-font.md` |
| `hooks/`, `skills/`, `.claude-plugin/` | `.claude/rules/plugin-hook.md` |
| CI, README, tăng phiên bản, đóng gói, cài đặt | `.claude/rules/ci-phat-hanh.md` |
| Test đỏ hay chập chờn, nhất là chỉ đỏ trên CI | `.claude/rules/bo-test.md` |

Các tệp sau không tự nạp, tự mở khi tới việc:

- `docs/cau-truc.md`: trước khi thêm phép đo hay lệnh, hoặc khi cần biết tệp nào trong `src/` giữ việc gì.
- `docs/tieu-chi-tai-lieu-va-hinh.md`: khi làm hay soát tệp Office, PDF, bản in, tem nhãn, biểu đồ, ảnh quảng cáo, video, thư, nội dung do AI tạo, và trước khi viết phép đo cho chúng. Word, PowerPoint, Excel, PDF có `check-doc`; ảnh quảng cáo, tờ rơi, tệp thiết kế có `check-art`; video, phụ đề có `check-video`; loại khác thì agent tự kiểm.
- `docs/bay/chay-cong-va-do.md`: khi cổng chập chờn hay chậm bất thường, khi so hai bản, khi kiểm thành phần sống trong app khác.
- `docs/bay/may-va-cong-cu.md`: khi ghi tệp có gạch chéo ngược từ shell, gỡ junction, đọc mã thoát của lệnh nối ống.

Bẫy mới: ghi vào rule của phần mã đó. Không gắn với phần mã nào thì ghi vào `docs/bay/`. Chỉ thêm vào tệp này khi phiên nào cũng gặp hoặc nó làm hỏng bản phát hành.

## Lệnh hay dùng

- CLI: `npm run check` (tsc, eslint, vitest; test chạy Edge thật), sau đó `npx tsup`. Lệnh toàn cục đi qua `npm link`.
- Plugin: `claude plugin validate .`. Kiểm gói npm: `npm pack --dry-run --json --ignore-scripts`. Thêm thư mục mới mà gói cần thì phải ghi vào `files`.
- Cổng cho một trang: `design-kit check <trang.html> --strict`. Cho mọi khối (dựng `blocks/react` trước): `design-kit check blocks/html blocks/react/dist --query dk=dem,dk=giay,dk=dam,dk=kinh,dk=net,dk=vui --strict --jobs 6`.
- Sửa token (kể cả `core.css`): `node scripts/sinh-tuong-phan.mjs`, `node scripts/kiem-cap-mau.mjs`, `node scripts/tao-design-md.mjs`, `npm run lint:design`. Sửa `data/themes.json`: `node scripts/sinh-themes.mjs`.
- Mod và hình: `design-kit check-mod <thư mục mod> --strict`, `design-kit check-image <tệp|thư mục> --strict`. Tài liệu: `design-kit check-doc <tệp|thư mục> --strict` (cần `design-kit setup --docs`), sửa ra tệp mới bằng `design-kit fix-doc <tệp> --ra <tệp mới>`. Quảng cáo, tờ rơi: `design-kit check-art <tệp> --strict`. Video, phụ đề: `design-kit check-video <tệp> --strict`. Màu theo thương hiệu: `design-kit doi-mau`, `design-kit kiem-mau`.

## Bẫy phiên nào cũng gặp

- Tệp do script sinh thì sửa nguồn rồi chạy lại script, không sửa tay: `design/*/DESIGN.md`, `tokens/themes.css`, khối tương phản cao và khối font dự phòng ở cuối tệp token, `data/claude-themes.json`. CI so lại, lệch là đỏ.
- Thiếu tệp steps thì cổng chỉ đo lần vẽ đầu; trạng thái mở bằng thao tác phải có trong `<trang>.steps.json` hoặc mở được bằng URL.
- Cổng báo đạt chưa phải là đẹp: luôn mở ảnh chụp các trạng thái vừa sửa.
- Đo thời gian hay so phát hiện giữa hai bản thì thêm `--no-cache`.
- `lệnh | tail` nuốt mã thoát: dùng `set -o pipefail`, hoặc ghi ra tệp rồi đọc mã thoát.
- Sau mỗi lần `shadcn add`: grep `from "cn"`, sửa về `@/lib/utils`, rồi `npm uninstall cn`.
- Plugin trên PC1 đọc thẳng `D:\code\design-kit`: sửa `skills/` hay `hooks/` ở checkout đó là đổi luôn phiên mới của mọi dự án. Không tạo junction trong `~/.claude/skills/`, skill sẽ bị nạp hai lần.
- `SKILL.md` giữ dưới 5 nghìn token (`test/skill.test.ts` canh số ký tự; phần tra cứu để ở `reference/`) và ghi xuống dòng LF; có CRLF thì Claude Code không đọc được `description`.

## Bẫy làm hỏng bản phát hành

- Tăng phiên bản phải sửa đủ bốn tệp (`package.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `src/version.ts`), thêm mục `CHANGELOG.md` và đổi đường dẫn tarball trong cả hai README. Bốn tệp không cùng một số thì `release.yml` dừng.
- Thư mục mới mà gói cần thì ghi vào `files`; ghi chú nội bộ đặt trong `docs/` thì loại ra bằng `docs/.npmignore`.
- `README.md` và `README.vi.md` sửa trong cùng commit, cùng số mục và thứ tự; `readme.yml` kiểm độ lệch.
- `main` đòi việc CI tên `check`: đừng đổi tên. Repo public chạy GitHub Actions, đừng bật lại Woodpecker.
- Không đưa engine Impeccable vào git: chỉ ghim phiên bản và sha256 trong `src/impeccable.ts`.

## Quy tắc

- Không ghi công Claude trong commit hay tài liệu.
- Khối mới chỉ được thêm khi đã qua cổng ở cả 6 hướng × sáng/tối, và đã xem ảnh chụp.
