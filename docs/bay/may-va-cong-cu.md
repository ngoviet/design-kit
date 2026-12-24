# Bẫy của máy Windows và công cụ dòng lệnh

Đọc khi ghi tệp có gạch chéo ngược từ shell, khi gỡ junction, và khi đọc mã thoát của lệnh nối ống.

- **Hook `bash-backslash-guard` chặn cả heredoc Python** có dấu gạch ngược kép: sửa tệp bằng Edit.
- **Heredoc Git Bash** làm mất `\\`. Tệp có backslash thì viết bằng Write/Edit.
- **Hook `bash-backslash-guard`** chặn lệnh Bash có `\\`. Sửa tệp bằng Edit/Write.
- `lệnh | tail` nuốt mã thoát: đã commit khi còn một test đỏ. Dùng `set -o pipefail` hoặc ghi ra tệp rồi đọc mã thoát.
- **Công cụ PowerShell chặn `cmd /c rmdir`**, vì hiểu `/c` là đường dẫn hệ thống. Gỡ junction bằng `(Get-Item $j -Force).Delete()`: lệnh này chỉ gỡ liên kết, không xoá thư mục đích.
