# Bẫy của máy Windows và công cụ dòng lệnh

Đọc khi ghi tệp có gạch chéo ngược từ shell, khi gỡ junction, và khi đọc mã thoát của lệnh nối ống.

- **Hook `bash-backslash-guard`** chặn lệnh Bash có `\\`, kể cả heredoc Python: sửa tệp bằng Edit/Write.
- **Heredoc Git Bash** làm mất `\\`. Tệp có backslash thì viết bằng Write/Edit.
- `lệnh | tail` nuốt mã thoát: đã commit khi còn một test đỏ. Dùng `set -o pipefail` hoặc ghi ra tệp rồi đọc mã thoát.
- `echo "$(( $(date +%s) - t0 ))s exit=$?"` luôn ghi `exit=0`: `$?` lúc đó là của `date`, và một lượt cổng trượt đã được ghi là đạt (27/12/2026). Lưu `e=$?` ngay sau lệnh, và đọc cả dòng `status:`.
- **Công cụ PowerShell chặn `cmd /c rmdir`**, vì hiểu `/c` là đường dẫn hệ thống. Gỡ junction bằng `(Get-Item $j -Force).Delete()`: lệnh này chỉ gỡ liên kết, không xoá thư mục đích.
