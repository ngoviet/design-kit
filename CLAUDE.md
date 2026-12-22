# CLAUDE.md: design-kit

Chuẩn và cổng cho giao diện do agent làm.

- Phần chuẩn: token, sáu hướng DESIGN.md, hai mươi bộ màu, khối mẫu. Ba trục độc lập: hướng (`data-dk`: hình khối, chữ, chất liệu), bộ màu (`data-chu-de`: chỉ màu), điều kiện của người dùng (`data-theme`, `data-dk-xa`, `data-trong-suot`).
- Phần cổng: CLI `design-kit check`, TypeScript, chuẩn AXI, khuôn theo `D:\code\imp-axi`.
- Đóng gói:
  - Plugin Claude Code: `.claude-plugin/` (plugin và marketplace), `skills/design-kit/SKILL.md` (mục Rules ở đầu, giữ quanh 5 nghìn token vì sau khi nén ngữ cảnh Claude Code chỉ giữ 5.000 token đầu; đo bằng `claude plugin details design-kit@design-kit`), `skills/design-kit/reference/traps.md` (toàn bộ bẫy, 11 nhóm), `hooks/`.
  - CLI: clone, `npm ci` (prepare build `dist/`), `npm install -g .`. Trường `files` quyết định gói npm gồm những gì (cài từ tarball).
  - Trên PC1 plugin cài từ marketplace thư mục `D:\code\design-kit` (`claude plugin marketplace add D:/code/design-kit`, `claude plugin install design-kit@design-kit`). Claude Code đọc thẳng repo, nên sửa skill hay hook là có hiệu lực ở phiên mới. Không còn junction trong `~/.claude/skills/`, đừng tạo lại, vì skill sẽ bị nạp hai lần.
- Lý do và quyết định: `docs/quyet-dinh.md`. Ngưỡng: `docs/tieu-chi.md`. Nguồn: `docs/nguon.md`, sinh bằng `npm run nguon` từ kho research-hub, không sửa tay.
- CI: `.github/workflows/ci.yml` (GitHub Actions, container Playwright, Linux sạch). Đây cũng là phép thử chạy độc lập. Repo **public** từ 10/11/2026 nên không dùng Woodpecker nữa (đã tắt, đã gỡ `.woodpecker/`); đừng bật lại. CI cài Claude Code ghim bản (`CLAUDE_CODE_VERSION`, cùng bản với `data/claude-themes.json`) và đặt `DK_REQUIRE_CLAUDE=1` cho test check-mod; `claude plugin validate/test` không cần đăng nhập. Nâng bản: đổi biến đó và chạy lại `node scripts/claude-themes.mjs`.
- README theo chuẩn readme-axi (`ngoviet/.github`): `README.md` tiếng Anh, `README.vi.md` tiếng Việt, cùng số mục và thứ tự. Sửa một bản thì sửa bản kia trong cùng commit; `.github/workflows/readme.yml` kiểm khung và độ lệch. Kiểm tại chỗ: tải `readme_axi.py` từ `ngoviet/readme-axi` rồi `python readme_axi.py check .`.
- Phát hành: tăng `version` ở `package.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `src/version.ts`; thêm mục vào `CHANGELOG.md`; đổi đường dẫn tarball trong README (cả hai bản) theo phiên bản; commit; đẩy tag `v<ver>`. `.github/workflows/release.yml` kiểm tag khớp bốn tệp, `npm pack` ra `design-kit-<ver>.tgz` kèm `.sha256`, cài thử gói, rồi tạo release đính hai tệp đó (README cài từ tệp `.tgz` này). Ghi chú tự sinh; muốn tự viết thì `gh release edit`.
- Nhật ký các giai đoạn trước khi public: `docs/nhat-ky.md`.

## Cấu trúc

- `tokens/`
  - `fonts.css` (Google Fonts) hoặc `fonts-local.css` + `fonts/` (tự host, sinh bằng `npm run fonts`): nạp font, **luôn nạp đầu tiên**. Khối mẫu và fixture dùng bản tự host.
  - Cuối cả hai tệp là khối font dự phòng chỉnh cỡ (họ `"<font> Fallback"`: Arial/Liberation/Arimo, Times New Roman/Liberation Serif/Tinos, Consolas với `size-adjust`, `ascent/descent/line-gap-override`), token đặt ngay sau font web. Số đo ở `data/font-du-phong.json`, đo bằng `node scripts/do-font-du-phong.mjs` (`--ghi` cập nhật tệp; trang đo `scripts/do-font-du-phong.html` chạy được bằng Chrome Linux `--dump-dom`), ghi khối bằng `node scripts/sinh-font-du-phong.mjs` (`--kiem` chỉ kiểm). `tai-font.mjs` giữ nguyên khối. Đổi font hay độ đậm thì đo lại: test so bộ độ đậm của mặt dự phòng với `fonts-local.css`.
  - `core.css`: khoảng cách, thang chữ, chuyển động, cỡ chữ gốc trên màn lớn hơn 2560×1440 và thu gọn ở màn thấp (mọi độ dài tính bằng rem); khối "Chất liệu" ở `:root, [data-dk]` đặt mặc định cho token theo vai trò (`--card-*`, `--pop-*`, `--bar-*`, `--btn-*`, `--r-btn`, `--bw`, `--row-pad`, `--ease-spring`). Khối chỉ gọi token vai trò, không biết tên hướng.
  - `dem`, `giay`, `dam`, `kinh`, `net`, `vui` `.css`: màu, font, hình khối của một hướng, có sáng, tối và khối tương phản cao ở cuối (sinh bằng `node scripts/sinh-tuong-phan.mjs`, đừng sửa tay). Hai khối tối phải giống hệt nhau (`test/huong.test.ts`). Thêm hướng: tệp token, mục trong `HUONG` của `scripts/tao-design-md.mjs`, dòng `<link>` trong khối và `index.css`, bảng trong skill, README; danh sách hướng trong mã đọc từ thư mục.
- `design/<huong>/DESIGN.md`: **sinh** bằng `node scripts/tao-design-md.mjs`, không sửa tay.
- `blocks/html/*.html`: khối HTML/CSS thuần. Chọn hướng bằng `?dk=dem|giay|dam|kinh|net|vui` và `&theme=light|dark`.
  - `<khoi>.steps.json` cạnh khối: các trạng thái sau thao tác (lỗi form, menu mở, sắp xếp…), cổng tự nhận.
  - Dùng chung: `_base.css` (lớp `.surface`, `.bar`, `.pop`, `.btn`, `.input`…), `_lui.js` (lối lùi cho popover, command, closedby), `dinh-dang.js` (ngày, số, tiền, bỏ dấu). Mức sàn là Chromium 111: không đặt hàm CSS mới trong biến ngoài `@supports`, không CSS lồng nhau (`test/san-css.test.ts` bắt).
- `blocks/react/`: Vite + React + shadcn/ui trên cùng token. Build ra `dist/` rồi mới kiểm. Tệp steps của React nằm trong `public/`, Vite chép sang `dist/`.
- `src/`: CLI. Các tệp chính:
  - `commands/check.ts`: cổng.
  - `commands/home.ts`: màn không đối số, in danh sách nhắc `workflow` (dẫn đường như game).
  - `probe.ts`: đo trong trang, đi xuyên shadow DOM. Có cả phép đo `guide` và focus lạc.
  - `checks.ts`: danh sách phép đo và lời nói về phép đo chưa cho kết quả (`Gap`). Thêm phép đo thì thêm ở đây, trong hai README (có test đếm), `docs/tieu-chi.md`, skill.
  - `load.ts`: đường duy nhất để nạp trang (`withPage` cho lượt phụ): đợi nội dung muộn, ghi sổ phụ thuộc cho bộ đệm, canh trang tự chuyển hay tự nạp lại (chỉ trang đó trượt).
  - `reveal.ts` (22/12/2026): chữ hiện dần khi cuộn: đưa trang về trạng thái người đọc thấy sau khi cuộn trước mọi phép đo. `scroll.ts`: cuộn tức thì, bất kể `scroll-behavior: smooth` (PC1 tắt hiệu ứng cuộn nên lỗi này không hiện tại chỗ).
  - `glass.ts` (22/12/2026): `glass`, tính tương phản của chữ trên `backdrop-filter` khi phía sau trắng tinh và đen tuyền, bằng công thức chứ không chụp ảnh.
  - `steps.ts`: đọc tệp steps, chạy thao tác trước khi đo.
  - `browser.ts`: Edge, rồi Chrome, rồi Chromium của Playwright (đường lùi cho CI). Kèm máy chủ tĩnh.
  - `impeccable.ts`: engine Impeccable. Phiên bản và sha256 được ghim; `design-kit setup` tải engine khi thiếu. Engine tự mở trình duyệt riêng; `engineBrowserEnv` + `chromiumForTools` (`browser.ts`) đưa nó `DK_BROWSER` hay Chromium đầy đủ của Playwright khi người dùng chưa đặt `IMPECCABLE_BROWSER`.
  - `commands/mau.ts`: `doi-mau` và `kiem-mau`. Hai lệnh nạp `scripts/doi-mau-lib.mjs` lúc chạy (không bundle), nên chỉ có một nguồn thuật toán.
  - `commands/setup.ts`: kiểm trình duyệt, tải engine.
  - `standalone.ts`: phép đo `standalone`, mở tệp dạng `data:` URL như pane của app Claude rồi so với bản http.
  - `sizes.ts` (khổ có chiều cao, hồ sơ `devices`, khổ quét tới 8K, phần dính, khoá hướng, `screen-scale`, `dialog-fit`), `onload.ts` (tự phát tiếng, tự xin quyền), `touch.ts`, `textresize.ts` (phóng chữ 200%, giãn chữ, đơn vị cỡ chữ), `langparts.ts` (NFC, ngôn ngữ từng phần): phép đo mềm thêm 24/11/2026, mỗi tệp một nhóm, hàm trong trang tự chứa.
  - `vkeyboard.ts` (13/12/2026): `virtual-keyboard`, chỉ trang có `interactive-widget=resizes-content` (mặc định bàn phím chỉ phủ lên trang, không thu khung; Chrome 108+, Firefox Android 133, Safari 27.3 nhận giá trị này): hạ khung còn 420 px rồi cầm ngang còn 150 px, focus từng ô gõ chữ, chỉ báo thanh `fixed`/`sticky` che hay ô ngoài khung. Chạy cuối `narrowTail` (hoặc `wideTail` khi khổ rộng nhất là điện thoại) vì đổi khung và cuộn trang.
  - `safearea.ts` (13/12/2026): `safe-inset`, trong `checkViewport` (lần nạp kiểu điện thoại) khi trang có `viewport-fit=cover`: CDP `Emulation.setSafeAreaInsetsOverride` cầm dọc rồi cầm ngang, đo bằng `probeEdges` của `tv.ts`. Khi phép đo chạy (`PageOpts.safeMeasured`), `probeCss` bỏ luật đoán safe-area.
  - `fold.ts` (13/12/2026): `fold`, chỉ `--profile devices` (`PROFILES.devices.fold`), mỗi trang không trạng thái hai ngữ cảnh mới 750×832 nếp dọc và 832×750 nếp ngang. Giả lập bằng `Emulation.setDeviceMetricsOverride` kèm `displayFeature` + `devicePosture` (lỗi thời mà còn chạy); `setDevicePostureOverride` mất khi tải lại, `setDisplayFeaturesOverride` không ăn sau khi Playwright đặt khung nhìn. Chụp ảnh khi đang giả lập phải gọi CDP `Page.captureScreenshot`: `page.screenshot` đặt lại khung nhìn và xoá nếp. Chữ sr-only (hộp 1 px) có hộp dòng rộng như chưa cắt: bỏ qua theo cỡ hộp cha.
  - `hover.ts` (13/12/2026, đổi 22/12/2026): `hover-only`, một lần nạp 1280×800 mỗi trang trong trình duyệt thường: liệt kê điều khiển ẩn khi trang tưởng là máy chạm, rồi chuyển sang chuột và rê lên tổ tiên gần nhất đang hiện (Tailwind v4 chỉ có luật rê trong `@media (hover: hover)`). Chờ hiệu ứng bằng `getAnimations().finish()`, không chờ cố định.
  - `tv.ts` (13/12/2026): `--profile tv` (960×540, 1280×720, 1920×1080), `tv-text`, `tv-safe`, `tv-nav`. Mở trình duyệt thứ hai với `TV_ARGS` (`--blink-settings` không con trỏ, không hover, vì `setEmulatedMedia` nhận mà không đổi pointer/hover; `--enable-spatial-navigation`). Bẫy: `focus()` lên phần tử đang có focus không cuộn lại tới nó (bỏ focus trước); phím mũi tên chỉ cuộn khi ứng viên ngoài màn, và có thể dừng ở `label` có hành vi bấm, nên bấm tiếp tới khi không gì đổi. Token `data-dk-xa` ở cuối `tokens/core.css`.
  - `density.ts` (13/12/2026): `image-density`, hai lần nạp riêng ở mật độ 2 (390×844) và 1,25 (1536×864), gọi trong `runJob` cạnh `checkTouch`. Kích thước tệp đọc lại bằng `new Image()` từ `currentSrc`: `naturalWidth` của ảnh có srcset đã chia cho mật độ khai báo. Trạng thái sau thao tác: `measureRender` gọi `probeImageDensity(dpr)` theo `PageOpts.densityState` (khổ điện thoại mật độ 2, khổ rộng nhất 1,25), chọn ứng viên srcset như trình duyệt; với ứng viên `w`, `naturalWidth` chính là `sizes` đã tính.
  - Đợt hai 24/11/2026: `stress.ts`, `breakpoints.ts`, `pixelcontrast.ts`, `keyboard.ts`, `emulate.ts`, `csscheck.ts` (phép đo mềm), `report.ts` (mã phát hiện, so với lượt trước `.design-kit/runs/`, `--recheck`, ảnh đánh số). Thứ tự chạy ở khổ rộng nhất nằm trong `wideTail` của `check.ts`, có ý: phép nào đổi trang thì chạy sau.
  - `commands/inline.ts`: lệnh `inline`, gộp stylesheet liên kết tương đối vào trang, giữ link font.
  - `commands/check-mod.ts` + `mod/`: lệnh `check-mod`, cổng cho mod Claude Code (vẽ bằng `ui.render`, không có trang).
    - `mod/collect.ts`: đọc `claude plugin validate`, chép mod sang thư mục tạm, gắn lớp chặn, chạy `claude plugin test` mỗi ngôn ngữ một lượt.
    - `mod/shim.ts`: mã lớp chặn (bọc `$.ui.mount`, in `DKTREE {...}`) và test chung.
    - `mod/terminal.ts`: cây → Ink `renderToString` → lưới chữ, đo, ảnh ANSI → HTML. `mod/desktop.ts`: cây → trang HTML (theo lô).
    - `mod/rules.ts`: luật engine. `mod/colors.ts`: màu khoá theme (`data/claude-themes.json`, sinh bằng `node scripts/claude-themes.mjs`).
  - `test/fixtures/mods/xau/`: mod cố ý mắc mỗi lỗi một lần cho test check-mod; nằm ngoài tsc, eslint, vitest.
  - `commands/check-image.ts` + `image/`: lệnh `check-image`, chấm logo, icon, minh hoạ 0–100.
    - `image/render.ts`: trình duyệt giải mã và vẽ ảnh ra canvas (trả RGBA base64), đọc SVG bằng `DOMParser`.
    - `image/shape.ts`: tách hình khỏi nền (`alpha`, `tile`, `plain`, `full`), biến đổi khoảng cách Euclid, chi tiết mất khi thu nhỏ, độ dày, lề, độ phức tạp chu vi, lưới điểm. Hàm thuần.
    - `image/color.ts`: bảng màu OKLab, chuyển sắc, tương phản trên dải viền, phép thử thang xám. `image/sharp.ts`: bề rộng cạnh, tỉ số nén.
    - `image/score.ts`: đường cong điểm, trọng số theo loại, phát hiện cứng/mềm, so bộ icon, đoán loại. `image/sheet.ts`: tờ soát.
  - `test/fixtures/hinh/`: hình mẫu cho check-image (logo tốt/xấu, icon nét mảnh, SVG có script, bộ `icons/`, minh hoạ sắc/mờ, maskable).
- `hooks/nhac-giao-dien.mjs`: hook của plugin, không phụ thuộc gói nào.
  - PostToolUse: nhắc khi có sửa tệp giao diện, tối đa 15 phút một lần.
  - Stop: đọc transcript, chặn đúng một lần nếu sau lần sửa giao diện cuối chưa chạy `design-kit check`. Tệp không còn tồn tại thì bỏ qua.
  - Hình (svg, png, jpg, webp, avif, ico có tên tệp hay thư mục là logo, icon, favicon, brand, ký hiệu…): hai sự kiện trên đòi `design-kit check-image` trên tệp hay thư mục chứa nó. Mẫu nhận lần chạy cổng trang không được khớp `check-image`/`check-mod` (từng khớp, vì dấu gạch là ranh giới từ).
  - Mod Claude Code: tệp `.tsx`/`.jsx` trong `hooks/` của plugin gần nhất có `hooks/hooks.json` vẽ bằng `ui.render`, nên hai sự kiện trên đòi `claude plugin test` (hoặc `tools/check.sh` của repo) thay cho cổng. Phải xét "nằm trong `hooks/`", vì chính design-kit cũng là plugin có `hooks/hooks.json`: chỉ xét "thuộc plugin" thì `blocks/react/src/*.tsx` bị miễn kiểm nhầm.

## Lệnh

- Đổi màu: sửa `tokens/<huong>.css`, rồi chạy `node scripts/sinh-tuong-phan.mjs`, `node scripts/kiem-cap-mau.mjs` (63 cặp mỗi hướng: 21 cặp × sáng, tối, tối theo máy; mọi cặp phải đạt) và `node scripts/tao-design-md.mjs`. Lint bằng `npm run lint:design`. Sửa `tokens/core.css` (bán kính, khoảng cách, cỡ chữ) cũng phải chạy lại `tao-design-md.mjs`: CI sinh lại ba DESIGN.md rồi so băm, lệch là đỏ (PR #19).
- Bộ màu cho người dùng chọn: sửa `data/themes.json`, chạy `node scripts/sinh-themes.mjs` (ghi `tokens/themes.css`; `--kiem` chỉ kiểm). Thêm bộ thì thêm thẻ trong `blocks/html/chon-mau.html` và thông báo bản quyền trong `tokens/NOTICE-themes.txt`; `test/themes.test.ts` so cả ba. Kiểm mọi bộ: `design-kit check blocks/html/chon-mau.html --query "chu-de=neon,chu-de=flexoki,…" --strict`.
- CLI: `npm run check` (tsc, eslint, vitest; test chạy Edge thật), sau đó `npx tsup`. Lệnh toàn cục đi qua `npm link`.
- Plugin: `claude plugin validate .`. Kiểm gói npm: `npm pack --dry-run --json --ignore-scripts`. Thêm thư mục mới mà gói cần thì phải ghi vào `files`.
- Cổng cho mọi khối:
  - `design-kit check blocks/html blocks/react/dist --query dk=dem,dk=giay,dk=dam,dk=kinh,dk=net,dk=vui --strict --jobs 6`: gồm cả trạng thái trong các tệp `.steps.json`. CI chia ba cặp hướng chạy song song, 4–8 phút mỗi việc (22/12/2026). Trước đó: 117 trang và trạng thái, khoảng 3 phút trên PC1 (25/11/2026; nạp một lần rồi đổi khổ tại chỗ, `--fresh` nạp mới mọi lượt; còn 23 phát hiện mềm có lý do: 18 `standalone` vì khối liên kết token theo đường dẫn, 5 straggler của Impeccable). Mốc hiện hành (CI 22/12/2026, sáu hướng): 666 trang và trạng thái, 0 cứng; mềm còn `standalone` ở cả 25 trang (vẫn vì khối liên kết token, nhiều hơn vì thêm bảy khối), 6 `flat-type-hierarchy` của Impeccable 0.1.55 (`nha-minh`, `thanh-ben` ở 390 và 320: màn app, tên màn nằm trong thanh nên cố ý không to), 1 straggler (`bai-viet` hướng Đêm ở 390).
  - Trạng thái mở bằng URL: `design-kit check blocks/html/hop-thoai.html blocks/html/thong-bao.html --no-steps --query "dk=dem&mo=1,dk=giay&mo=1,dk=dam&mo=1"`. Làm tương tự với `bat-dau` (`lan-dau=1`) và `trinh-tu` (`buoc=2..5`).

- Đổi màu nhấn theo thương hiệu: `design-kit doi-mau --huong dem --nhan 45 --trung-tinh 60 --ra <tệp>`. Lệnh giữ cấu trúc, chỉ đổi sắc rồi dò lại độ sáng để 63 cặp vẫn đạt. Muốn kiểm riêng một tệp: `design-kit kiem-mau <tệp> --huong <hướng>`. Các script trong `scripts/` vẫn chạy tay được.

- Mod Claude Code: `design-kit check-mod <thư mục mod> --strict` (cần `claude`, hoặc `CLAUDE_BIN`). `DK_MOD_DUMP=<tệp.json>` ghi mọi cây vẽ ra tệp để soi.

- Logo, icon, ký hiệu, minh hoạ: `design-kit check-image <tệp|thư mục>... [--kind logo|icon|illustration] [--display px] --strict`. Tờ soát ở `.design-kit/shots/images/`. Đổi ngưỡng thì chạy lại trên bộ Lucide (`blocks/react/node_modules/lucide-react`, xuất SVG ra scratchpad): Lucide phải giữ trung bình 100, độ đồng bộ ≥ 95.

- Bộ đệm của cổng: `.design-kit/cache/`, bật mặc định, khoá gồm cả băm mã trong `dist/` (hay `src/` khi chạy test), nên sửa probe là hết hiệu lực. Đo thời gian hay so phát hiện giữa hai bản thì luôn thêm `--no-cache`. Miễn trừ: `.design-kit/waivers.json`.

## Bẫy đã gặp

- **Đổi khổ tại chỗ (P7, 19/11/2026):**
  - Hiệu ứng vô hạn (khung xương `animate-pulse`, vòng xoay) làm dấu vân lệch giữa hai thời điểm đo: dấu vân bỏ qua phần tử đang chạy hiệu ứng và con của nó.
  - Trạng thái sau thao tác không được đổi khổ: con trỏ chuột còn ở toạ độ của khổ cũ nên `:hover` rơi vào phần tử khác (thong-bao `#loi`, thanh-ben `#ngan-keo`). Trạng thái dùng mỗi khổ một lần nạp, chỉ đổi chế độ màu tại chỗ.
  - Trang đọc `prefers-color-scheme` một lần lúc nạp mà không nghe `change` thì không đổi màu khi `emulateMedia`: `installSchemeWatch` phát hiện, mỗi chế độ màu nạp riêng (fixture `doc-mau.html`). Trang đọc khổ màn một lần: tự kiểm bắt, đo lại kiểu cũ (`doc-kho.html`).
  - Ghi chú về một trang cụ thể phải kèm tên trang, vì ghi chú của nhiều trang bị gộp và khử trùng lặp.
- **Hook `bash-backslash-guard` chặn cả heredoc Python** có dấu gạch ngược kép: sửa tệp bằng Edit.

- **check-mod (18/11/2026):**
  - `$` của bộ test engine bị đóng băng: Proxy bọc thẳng `$` ném "non-configurable and non-writable property". Bọc `{}` rồi chuyển tiếp từng thuộc tính.
  - Bảng phần tử terminal cũng có `Svg`, vẽ thành hộp rỗng (mất hình lẫn `alt`), nên `'Svg' in ui` đúng cả trên terminal và ký hiệu dự phòng không bao giờ hiện (session-band dính lỗi này). Phép kiểm `svg-terminal` so cây desktop với cây terminal.
  - `document.getAnimations()` của Chromium không trả hoạt ảnh trong shadow root: gọi `getAnimations()` của từng shadow root (`probeMotionDeep`).
  - Mỗi cây desktop một trang thì agents-panel mất 6,5 phút (768 trang, mỗi trang một lần axe). Gộp theo lô component × bề rộng × chế độ màu: 33 giây.
  - Ink: một hộp `flexShrink: 0` đứng một mình thì chữ xuống dòng chứ không tràn; tràn khi nhiều phần cố định cộng lại quá số cột.
  - Ink 7 và 8 cần Node 22, nên giữ ink 6.x (engines `node >=20`). chalk đọc `FORCE_COLOR` lúc import: đặt trước khi import động ink, không thì không có mã màu.
  - Icon SVG (≤ 32px): app vẽ Svg không tương tác thành ảnh; trang đo cũng vẽ thành `<img>`, nên chữ "$" trong đồng xu không bị tính là chữ nhỏ.
  - colorjs.io APCA: màu gọi hàm là nền (`bg.contrast(fg, "APCA")`).

- **check-image (18/11/2026):**
  - SVG thiếu viewBox trong `<img>` của Chrome vẫn co đúng; chỉ bị cắt khi nhúng thẳng `<svg>` rồi đặt cỡ bằng CSS. Đã thử, đừng viết ngược lại.
  - Đo chi tiết mất theo diện tích bỏ sót nét mảnh dài (hai vòng nét 0,6 biến mất hẳn mà chỉ là 7%): đo theo đường viền. Đo theo viền thì mép hình tròn bị "bào" một lớp do rời rạc hoá (Lucide báo 17%): bỏ mảnh mỏng hơn 2 điểm tham chiếu. Mũi nhọn (cánh sao) chỉ bị tròn đi: bỏ mảnh có diện tích / (cạnh nối)² < 2.
  - Vẽ tham chiếu theo cạnh dài 512 làm nét mảnh của logo dài 3:1 còn dưới 1 điểm và lọt khỏi mặt nạ: vẽ theo cạnh ngắn 512 (cạnh dài tối đa 2048).
  - Nhận chuyển sắc bằng "điểm cách 8 khác điểm kề": cả vòng điểm cách mép đúng 8 bị tính nhầm (so với điểm khử răng cưa), đục lỗ vùng màu và làm logo tốt tụt 95 → 70. Chỉ so điểm "trong vùng" và đòi điểm cách 4 nằm giữa.
  - Nhiễu JPEG đục lỗ vùng màu thành "khe hẹp" giả: gán điểm chưa thuộc màu nào về vùng gần nhất, và chỉ đo vùng màu bên trong khi các màu thật sự chạm nhau.
  - Icon dạng ô gạch (Home Assistant brands, icon ứng dụng): đọc cả ô là hình thì báo "chạm mép" và bản một màu thành ô đen. Chế độ `tile` khớp mặt phẳng màu trên dải vòng trong.
  - Dải đỏ → vàng trong sRGB có quãng gần như phẳng theo cảm nhận (kênh lục nhỏ), nên test chuyển sắc dùng dải xám.
  - Tên tờ soát giữ đuôi tệp (`icon.svg` và `icon.png` cùng thư mục từng ghi đè nhau); bộ icon tính theo thư mục.
- **`ch` đo sai với chữ Việt.** Với Be Vietnam Pro, 68ch chứa khoảng 93 ký tự. Độ dài dòng dùng `em`. Probe đo độ dài dòng theo bề rộng trung bình của chính chữ trong đoạn.
- **`@import url(...)` nằm trong tệp token** bị bundler đẩy xuống giữa tệp và bỏ đi, nên mất font. Vì vậy mới tách ra `fonts.css`.
- **Engine Impeccable tới 0.1.34 bỏ sót lỗi trong shadow DOM** (bản ghim hiện là 0.1.55, thấy được). Đã tái hiện bằng `test/fixtures/loi.html`, và tái hiện lại với skill 4.8.1. Probe và axe thì bắt được. Bản nháp báo lỗi ở `docs/bao-loi-impeccable-shadow-dom.md`, chỉ gửi khi chủ duyệt.
- **Chữ SVG co theo viewBox.** Probe tính cỡ chữ đã hiển thị.
- **Chữ HTML co bằng `transform: scale()`, `scale` hay `zoom`** vẫn có font-size tính toán như cũ (sơ đồ lan-topo-card co 0,55 làm nhãn 12px hiện còn 6,6px mà vẫn đạt, 10/11/2026). Probe nhân dồn ma trận của mọi tổ tiên theo cây phẳng (`assignedSlot`, shadow host) và bỏ qua hộp inline. Không đo bằng `rect / offsetHeight`, vì offsetHeight bị làm tròn và phép xoay làm phình hộp bao, nên sẽ báo nhầm. Trước khi đo phải `settleAnimations`, nếu không thì hiệu ứng mở `scale(.5) → 1` bị báo thành chữ nhỏ. Fixture: `test/fixtures/co-gian.html`.
- **`palette-axi analyze`** gộp sáng với tối trong cùng tệp và coi nền nhạt của màu trạng thái là trung tính, nên báo nhầm tint/band. Tiêu chí quyết định là `kiem-cap-mau.mjs`.
- **`shadcn add`** đã ghi `import { cn } from "cn"` và cài gói npm lạ `cn`. Sau mỗi lần add: grep, sửa về `@/lib/utils`, rồi `npm uninstall cn`.
- **`npx @google/design.md lint`** không làm gì mà vẫn thoát 0. Phải dùng `npx -p @google/design.md designmd lint`.
- **Playwright Python** có Chromium lệch phiên bản. CLI dùng `channel: msedge`, không tải trình duyệt riêng.
- **Heredoc Git Bash** làm mất `\\`. Tệp có backslash thì viết bằng Write/Edit.

- **Python trên Windows** mở tệp ở chế độ văn bản (`open(p, "w")`) sẽ ghi CRLF. Frontmatter của SKILL.md có CRLF thì harness không đọc được `description` (gặp 09/11/2026). Phải dùng `open(p, "w", newline="\n")` hoặc ghi ở chế độ nhị phân.
- **`shadcn add`** lần nào cũng cài lại gói `cn` (đã lặp 3 lần). Sau mỗi lần add: grep `from "cn"`, rồi `npm uninstall cn`.
- **Thiếu tệp steps thì `design-kit check` chỉ đo lần render đầu.** Trạng thái tương tác phải mở được bằng URL (`?mo=1`, `?trang-thai=loi`) rồi truyền qua `--query`, hoặc ghi thao tác vào `<trang>.steps.json`.
- **Nút chỉ có ở một khổ** (Menu, ngăn kéo) làm bước bấm hỏng ở khổ khác. Giới hạn trạng thái đó bằng `"viewports":[320,390]`.
- **Phần tử bị giấu kiểu sr-only vẫn nhận Tab.** `bang-du-lieu` từng giấu `thead` như vậy ở khổ hẹp, làm mất cả nút sắp xếp. Đã chuyển sang `display:none` và thêm ô chọn "Sắp xếp". Vì thế cổng giờ kiểm focus ở cả khổ 390.
- **Phép đo focus từng báo nhầm** ở công tắc tuỳ biến (input trong suốt) và ở mẹo đang chạy hiệu ứng mở (opacity 0 đúng lúc đo). Đã sửa: probe nhìn vào phần tử thay thế (span bên cạnh hoặc nhãn), và đợi hiệu ứng xong. Có test chặn báo nhầm trong `test/fixtures/buoc.html`.
- **Máy đo đạt chưa phải là đẹp.** Vòng 09/11 máy báo 0 lỗi, nhưng ảnh chụp vẫn lộ bảng "A → Z" mà không xếp, tiêu đề bị bóp, mẹo lệch chỗ. Luôn mở ảnh chụp các trạng thái vừa sửa.
- **Hook `bash-backslash-guard`** chặn lệnh Bash có `\\`. Sửa tệp bằng Edit/Write.
- **Trang trắng từng qua cổng** (10/11/2026, kiểm lan-topo-card ngoài HA): card đợi 3 s rồi mới tải Lit từ CDN, cổng đo lúc mạng rảnh nên gặp màn trống, mọi phép đo "đạt", 0 phát hiện. Đã thêm `render` (cứng, đợi nội dung tối đa 5 s) và `errors` (cứng). Fixture: `test/fixtures/trong.html`, `cham.html`.
- **Chữ bị cắt cũng từng qua cổng** (10/11/2026, lan-topo-card "… 5 phía s…" ở 1280). Đã thêm `text-clip` (mềm). Ba bẫy khi đo:
  - `scrollHeight` chỉ tính hộp dòng, không tính mực chữ. `line-height: 1` cộng `overflow: hidden` cắt mất dấu ("Ổn định" thành "Ön đinh") mà cuộn không tràn. Probe đo mực bằng canvas `actualBoundingBox` so với `fontBoundingBox`, nên chữ không dấu, không chân như "CRS310 ON" trong cùng kiểu hộp không bị báo.
  - Dấu chồng của Be Vietnam Pro ("Ổ", "Ẩ") cao hơn ascent của font 0,25em (đo ở 16px: mực 20px, ascent 16px), nên `line-height: 1,5` vẫn gọt móc dấu hỏi. Cách sửa đã kiểm trên ảnh: `padding-block: 0.25em`, hoặc chỉ cắt trục ngang (`overflow-x: clip; overflow-y: visible`, dấu "…" vẫn hiện).
  - Phần tử absolute/fixed thoát các hộp cắt nằm giữa nó và khối chứa của nó (tooltip, menu thả xuống). Đi ngược lên mà không bỏ qua các tầng đó thì báo nhầm.
  - Chữ nằm hẳn ngoài hộp là giấu có chủ ý (ngăn kéo đóng, `text-indent` âm). Chỉ báo chữ còn hiện một phần. Fixture: `test/fixtures/cat-chu.html`.
- **Trang mất CSS khi mở trong trình duyệt của app Claude** (10/11/2026, trang báo cáo hướng Giấy): pane đổi `file:///…/trang.html` thành `data:text/html;charset=utf-8,…` (percent-encoding, đọc từ `location.href`), nên mọi `<link>` tương đối không nạp, trang toàn chữ Times, `--accent` rỗng, còn cổng chạy qua http vẫn đạt. Đã thêm `standalone` (mềm) và lệnh `inline`. Pane chỉ mở tệp tối đa 512 KiB, tính theo byte tệp (đo 11/11/2026: 524 288 byte mở được, 524 289 byte báo "couldn't open"; tệp 300 KB nhiều chữ Việt, URL 753 nghìn ký tự, vẫn mở). Muốn thử bằng `mcp__Claude_Browser__*` thì đặt tệp **trong** thư mục dự án của phiên (vd `.design-kit/`): tệp ngoài thư mục đó mở thành "static snapshot", công cụ báo "page tools can't act on it".
- **Font dự phòng thiếu chữ Việt**: Georgia không có ắ, ế, ữ, nên trình duyệt mượn từng chữ của Times New Roman ("Ngắ n"). Hướng Giấy đã đổi sang `"Times New Roman", "Noto Serif"`. Kiểm bằng CDP `CSS.getPlatformFontsForNode`: hàm này tính cả chữ của thẻ con (`<code>` ra Consolas), nên probe tách chữ có dấu vào thẻ `dk-vi` riêng rồi mới so.
- **Impeccable chưa từng chạy trên CI** (tới 14/12/2026): engine (Rust, kiểu Puppeteer) tự mở trình duyệt, chỉ tìm `IMPECCABLE_BROWSER`, `PUPPETEER_EXECUTABLE_PATH`, `CHROME_PATH` rồi Chrome/Chromium/Edge/Brave ở chỗ cài chuẩn, nên trong image Playwright nó báo "No Chrome… installation found" ở mọi trang mà bảng vẫn ghi `impeccable,hard,ok`. Nay cổng đưa engine Chromium **đầy đủ** của Playwright (`chromium.executablePath()`), không phải headless shell: engine mở nó với `--headless=new` và tự thêm `--no-sandbox` khi chạy root, đo trên image CI khớp Edge tới 0,04% (392 đoạn chữ Việt), còn shell lệch tới 5,7% mà engine không nhận cờ thêm. Engine lỗi ở mọi khổ thì bảng ghi `not measured`, lỗi ở vài khổ thì `some sizes not measured` (lượt ghi `unmeasured` theo trang và render, nên phát hiện cũ ở chỗ chưa đo không bị gọi fixed); bước gate của CI trượt khi dòng `impeccable` có "not measured" hay "skipped". Trên CI giờ ra đúng 5 straggler mềm như Edge. Kiểm cờ engine truyền: đặt `IMPECCABLE_BROWSER` là script bọc ghi `"$@"` rồi `exec` trình duyệt.
- **Headless shell của Playwright (CI) làm tròn bề rộng chữ** (hinting full, 13/12/2026): cùng mặt font dự phòng, tỉ lệ so font web lệch tới 4,3%, còn Chrome thật, `channel: "chromium"` (headless mới) hay `--font-render-hinting=none` chỉ 0,6% (đo trên image CI). Trên 18 trang khối × 3 hướng × 4 khổ so với Edge: mặc định 30/4.680 phần tử chữ đổi số dòng, 17/216 lượt vẽ đổi chiều cao trang; có cờ thì 1 và 0. Vì vậy đường lùi của `launchBrowser` mở với `FALLBACK_LAUNCH` (`--font-render-hinting=none`), `test/browser.test.ts` giữ điều đó. `slight` giống `none`, `medium` gần như mặc định; headless mới chậm hơn khoảng 35% nên không dùng. Image CI cũng không có Consolas (mặt có mọi `local()` đều thiếu làm `document.fonts.load` từ chối với NetworkError) và `monospace` ở đó là WenQuanYi Zen Hei Mono (0,5em, thiếu chữ Việt).
- **`measureText().actualBoundingBox` là số nguyên theo cách máy vẽ chữ** (13/12/2026): "Ổ" Be Vietnam Pro 400 16px có viền glyph cao 18,75px (đo ở cỡ ×64), Edge trên Windows trả 20 (nắn dọc), Chromium Linux không nắn trả 19, headless shell 21. Dấu vượt hộp dòng dưới khoảng 1px thì báo hay không tuỳ máy (Edge gọt hai hàng điểm ảnh, Linux một hàng mờ); fixture `#vua-khit` vì thế dùng 24px. Đừng phóng cỡ chữ để đo mực chính xác hơn: font có trục `opsz` (Bricolage, Literata) đổi hình theo cỡ, Bricolage 800 rộng hơn 2,3% ở cỡ thật so với cỡ ×4 trở lên.
- **Khổ 320 từng chỉ đo tràn ngang** (đến 15/11/2026): khối hero hiện "Camer", "23/2" ở 320–360px mà cổng vẫn đạt. Nguyên nhân: `<figure>` giữ lề mặc định 40px mỗi bên. Nay mọi khổ đo đủ, có phép đo `text-covered` (hit-test 9 điểm mỗi dòng chữ bằng `elementFromPoint` của chính cây chứa chữ). Cuộn trang để hit-test thì phải đổi hộp dòng sang toạ độ tài liệu **trước** khi cuộn: bản thử đầu dùng toạ độ cũ và báo 20 lỗi giả trên một trang.
- **Thiếu meta viewport vẫn qua cổng** vì Playwright chỉ đọc thẻ này khi context bật `isMobile`. Phép đo `viewport` mở trang thêm một lần như điện thoại.
- **Vòng focus chỉ bằng box-shadow mất ở Windows High Contrast**, và shadcn (`outline-none` + `ring-[3px]`) dính đúng lỗi này. Đừng phán bằng CSS ở chế độ thường: Tailwind v4 `outline-hidden` chỉ thêm viền trong `@media (forced-colors: active)`. Phép đo bật `forcedColors: active` ngay khi phần tử đang focus rồi đọc lại (focus và `:focus-visible` giữ nguyên).
- **Hook Stop từng chỉ thấy Write/Edit**: tệp sửa qua Bash, PowerShell, MCP lọt hết. Nay thêm tệp git thấy đã đổi sau khi phiên bắt đầu (so mtime với lúc lệnh kiểm có kết quả).
- **Bỏ chờ cố định làm lộ hai chỗ dựa vào thời gian**: hiệu ứng vào trang 1,1 s bị đo giữa chừng (nay chờ hiệu ứng có hồi kết tới 1,5 s trước khi đo chữ), và CDP hỏi font của nút vừa chèn trước khi trình duyệt dàn trang (nay ép dàn trang). Đổi cách chờ thì chạy toàn bộ test vài lượt.
- **Kiểm thành phần sống trong app chủ** (card HA, widget) cần trang chứa giả đủ thứ app chủ cấp: `ha-card` là khối (`display:block`, thiếu thì mất nền), `ha-icon` chiếm `--mdc-icon-size` (rỗng thì nút co lại, axe báo target-size nhầm), `lang`, bề rộng co theo khổ. Lỗi do trang chứa thì ghi riêng, không tính cho thành phần.

- **Phép đo mới (24/11/2026):**
  - `page.evaluate` của Playwright chạy kèm userGesture: `navigator.userActivation.hasBeenActive` thành true ngay ở câu hỏi đầu tiên. Muốn biết người dùng đã chạm chưa thì tự nghe sự kiện `isTrusted` (`onload.ts`).
  - Trình duyệt headless chặn tự phát tiếng: đọc `paused` sau vài giây thì trang sai và trang đúng giống nhau. Đo ý định (bọc `play()`, `start()`).
  - Người dùng chọn chữ to: CDP `Page.setFontSizes` đúng hơn `html{font-size:200%}` (media query theo em đổi theo; `html{font-size:16px}` lộ ra). Phải chờ hiệu ứng: `transition: all` chạy cả font-size.
  - `outline: auto` (vòng mặc định) có computed width 1px mà vẽ dày hơn; chỉ tính là vòng khi chính phần tử là thứ người dùng thấy.
  - `net::ERR_ADDRESS_IN_USE` ở một trạng thái là Windows hết cổng tạm, không phải lỗi trang: chạy lại (bản cũ cũng trượt chập chờn một lượt trên hai).
  - Ảnh `fullPage` của trang cao hơn màn làm mất `any-pointer: coarse` và màu ép buộc: kéo khung nhìn cao bằng trang rồi chụp thường.
  - Đừng so thời gian của hai lượt đo cách xa nhau: máy bận làm cùng một bản từ 139 s thành 205 s. Chạy xen kẽ cũ, mới, cũ, mới.
  - `lệnh | tail` nuốt mã thoát: đã commit khi còn một test đỏ. Dùng `set -o pipefail` hoặc ghi ra tệp rồi đọc mã thoát.

- **Đợt 4 (22/12/2026):**
  - Hơn mười nhánh có trình duyệt chạy cùng lúc làm Windows tạo tiến trình chậm gấp 20 lần (`cmd /c exit` 0,35 s thay vì 0,02 s) trong khi CPU chỉ 25%: test đỏ giả, cổng một trang mất ba phút. Đo bằng chính phép này trước khi kết luận cổng treo; dùng CI Linux làm máy kiểm.
  - Font mới phải có cả ₫ lẫn dấu chồng, và không nằm trong danh sách `overused-font` của Impeccable (roboto, open sans, lato, montserrat, fraunces, instrument, geist, mona sans, plus jakarta sans, space grotesk, recoleta).
  - Khối tương phản cao dùng lại đúng bộ chọn của khối thường: script đọc token phải bỏ `@media (prefers-contrast: more)` trước (`boTuongPhan`), không thì màu của nó đè lên khi đọc.
  - `body` thấp hơn màn thì `background-image` của trang lặp lại thành vệt cắt: `_base.css` đặt `min-height: 100dvh`.
  - `corner-shape: squircle` với bán kính 999px ra hình méo: nút viên thuốc dùng `--corner-btn: round`.
  - Token mà hướng ghi đè (`--r-*`, `--lh-body`, `--font-ui`, lò xo) phải khai mặc định ở `:root, [data-dk]`, không chỉ `:root`: vùng con mang hướng khác thừa hưởng giá trị đã giải của trang bọc ngoài. `test/huong.test.ts` so 36 cặp hướng lồng nhau.
  - `inset` của phần tử giả tính từ mép trong của viền: nới vùng bấm thì cộng `--bw-ctl` (Vui viền 2px, thiếu nó còn 42px).
  - Phép đo có hai thời điểm (nhớ ở chế độ thường, so ở chế độ ép buộc) phải hỏi lại trạng thái ở lần so: mục lục đổi `aria-current` theo vị trí cuộn làm `forced-colors` báo oan.
  - Test chỉ đỏ trên CI, ba kiểu đã gặp: `<dialog>` phát `close` theo khung hình nên đồng hồ giả chạy xong trước; `pressSequentially` không đợi ô hiện ra như `fill`; transition 0,01 ms của máy giảm chuyển động làm giá trị mới có ở khung sau. Kiểu thứ tư là lỗi thật mà máy nhanh che đi (Enter lấy mục của danh sách cũ trong `tim-chon`): tìm nguyên nhân rồi mới thêm chờ.
  - Test chập chờn mà lời báo là lỗi script của trang (`errs` khác rỗng) thì coi là lỗi thật cho tới khi loại được: `@view-transition { navigation: auto }` trong `_base.css` của 0.6.0 chỉ ném lỗi khi quay lại trang đã gọi `history.replaceState` và không được đệm. Đổi từng điều kiện một (bấm, `no-store`, có mã nghe) mới ra.
  - CLS lúc báo lúc không trên CI là HTML về từng đợt. Dựng lại bằng máy chủ gửi 60% rồi chờ 300 ms (`test/khoi-tai-cham.test.ts`).

## Quy tắc

- Không ghi công Claude trong commit hay tài liệu.
- Khối mới chỉ được thêm khi đã qua cổng ở cả 6 hướng × sáng/tối, và đã xem ảnh chụp.

## Bẫy khi đóng gói (09/11/2026)

- **`npm pack` bỏ những gì `.gitignore` liệt kê**, kể cả `dist/` vừa build ở bước `prepare`. Cài từ git mà không có trường `files` thì gói không có lệnh `design-kit`. Đã thêm `files`.
- **`npm pack` chạy `prepare` (tsup) và in lẫn vào stdout.** Muốn đọc `--json` thì thêm `--ignore-scripts`.
- **npm mới chặn install script mặc định** (cảnh báo `allow-scripts`). Cài từ tarball thì không sao. Cài từ git cần `prepare` để build: nếu bị chặn, thêm `--allow-scripts=design-kit`.
- **Công cụ PowerShell chặn `cmd /c rmdir`**, vì hiểu `/c` là đường dẫn hệ thống. Gỡ junction bằng `(Get-Item $j -Force).Delete()`: lệnh này chỉ gỡ liên kết, không xoá thư mục đích.
- **Không gộp engine Impeccable vào git.** Mỗi bản ~20 MB, và mỗi lần nâng cấp lại đẩy thêm 20 MB vào lịch sử. Ghim phiên bản và sha256 trong `src/impeccable.ts`, tải khi cần. Khi nâng: chép dòng mới từ `engine-checksums.txt` của Impeccable.
- **`npm install -g github:…` (hay `git+file://`) không build được gói có `prepare`**: lệnh `npm install` mà npm chạy bên trong bản clone thừa hưởng chế độ global, nên cài chính bản clone ra thư mục toàn cục thay vì cài devDependencies, và báo `tsup is not recognized`. Cách cài: clone, `npm ci`, `npm install -g .`.
