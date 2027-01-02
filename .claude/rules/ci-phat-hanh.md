---
paths:
  - ".github/workflows/**"
  - "package.json"
  - "package-lock.json"
  - ".claude-plugin/**"
  - "src/version.ts"
  - "CHANGELOG.md"
  - "README.md"
  - "README.vi.md"
---

# CI, README, phát hành, đóng gói

- CI: `.github/workflows/ci.yml` (GitHub Actions, container Playwright, Linux sạch). Đây cũng là phép thử chạy độc lập. Repo **public** từ 10/11/2026 nên không dùng Woodpecker nữa (đã tắt, đã gỡ `.woodpecker/`); đừng bật lại. CI cài Claude Code ghim bản (`CLAUDE_CODE_VERSION`, cùng bản với `data/claude-themes.json`) và đặt `DK_REQUIRE_CLAUDE=1` cho test check-mod; `claude plugin validate/test` không cần đăng nhập. Nâng bản: đổi biến đó và chạy lại `node scripts/claude-themes.mjs`.
- README theo chuẩn readme-axi (`ngoviet/readme-axi`): `README.md` tiếng Anh, `README.vi.md` tiếng Việt, cùng số mục và thứ tự. Sửa một bản thì sửa bản kia trong cùng commit; `.github/workflows/readme.yml` kiểm khung và độ lệch. Kiểm tại chỗ: tải `readme_axi.py` từ `ngoviet/readme-axi` rồi `python readme_axi.py check .`.
- Trước khi phát hành, xem Impeccable có engine mới chưa (`gh release list -R pbakaus/impeccable`, dòng `engine-v…`) so với `ENGINE_VERSION`: việc nâng từng bị bỏ sót qua bảy bản (0.8.0 tới 0.12.0).
- Phát hành: tăng `version` ở `package.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `src/version.ts`; thêm mục vào `CHANGELOG.md`; đổi đường dẫn tarball trong README (cả hai bản) theo phiên bản; commit; đẩy tag `v<ver>`. `.github/workflows/release.yml` kiểm tag khớp bốn tệp, `npm pack` ra `design-kit-<ver>.tgz` kèm `.sha256`, cài thử gói, rồi tạo release đính hai tệp đó (README cài từ tệp `.tgz` này). Ghi chú tự sinh; muốn tự viết thì `gh release edit`.
- Đóng gói:
  - CLI: clone, `npm ci` (prepare build `dist/`), `npm install -g .`. Trường `files` quyết định gói npm gồm những gì (cài từ tarball).

Bẫy của Chromium Playwright và engine Impeccable trên CI: `.claude/rules/cong-trinh-duyet.md`. Test chỉ đỏ trên CI: `.claude/rules/bo-test.md`.

## Bẫy khi đóng gói (09/11/2026)

- **`npm pack` bỏ những gì `.gitignore` liệt kê**, kể cả `dist/` vừa build ở bước `prepare`. Cài từ git mà không có trường `files` thì gói không có lệnh `design-kit`. Đã thêm `files`.
- **`npm pack` chạy `prepare` (tsup) và in lẫn vào stdout.** Muốn đọc `--json` thì thêm `--ignore-scripts`.
- **npm mới chặn install script mặc định** (cảnh báo `allow-scripts`). Cài từ tarball thì không sao. Cài từ git cần `prepare` để build: nếu bị chặn, thêm `--allow-scripts=design-kit`.
- **`npm install -g github:…` (hay `git+file://`) không build được gói có `prepare`**: lệnh `npm install` mà npm chạy bên trong bản clone thừa hưởng chế độ global, nên cài chính bản clone ra thư mục toàn cục thay vì cài devDependencies, và báo `tsup is not recognized`. Cách cài: clone, `npm ci`, `npm install -g .`.
