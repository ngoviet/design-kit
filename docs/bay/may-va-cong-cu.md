# Bẫy của máy Windows và công cụ dòng lệnh

Đọc khi ghi tệp có gạch chéo ngược từ shell, khi gỡ junction, và khi đọc mã thoát của lệnh nối ống.

- **Hook `bash-backslash-guard`** chặn lệnh Bash có `\\`, kể cả heredoc Python: sửa tệp bằng Edit/Write.
- **Heredoc Git Bash** làm mất `\\`. Tệp có backslash thì viết bằng Write/Edit.
- `lệnh | tail` nuốt mã thoát: đã commit khi còn một test đỏ. Dùng `set -o pipefail` hoặc ghi ra tệp rồi đọc mã thoát.
- `echo "$(( $(date +%s) - t0 ))s exit=$?"` luôn ghi `exit=0`: `$?` lúc đó là của `date`, và một lượt cổng trượt đã được ghi là đạt (27/12/2026). Lưu `e=$?` ngay sau lệnh, và đọc cả dòng `status:`.
- **Tiến trình vừa bị giết còn giữ tệp của nó** (28/12/2026): Windows coi nó đã hết, mà thư mục nó dùng xoá không được thêm từ 6 tới hơn 36 giây. Nhờ nó tự đóng thì xoá được ngay. `fs.rm` với `maxRetries` thử lại ở từng tầng thư mục, gặp tệp bị giữ thì mất nhiều phút: tự thử lại ở ngoài.
- **Tiến trình con mở `detached` sống tiếp khi lệnh của phiên bị dừng**, con thường thì chết theo. Đếm tiến trình còn sót thì đếm cả loại này.
- **Giết riêng tiến trình node của cổng thì trang đang kẹt sống mãi** (28/12/2026): `taskkill /F` thiếu `/T`, `timeout` của Git Bash, End task. Trình duyệt tự tắt theo, nhưng tiến trình vẽ trang mắc trong script chạy mãi thì không, và ăn trọn một lõi: hai cái như vậy đã chạy tám tiếng ngay lúc đo tốc độ. Giết cả cây (`taskkill /T /F`). Tìm cái sót: tiến trình có `playwright_chromiumdev_profile` trong dòng lệnh mà tiến trình cha không còn.
- **`Win32_Processor.LoadPercentage` không tin được** (28/12/2026): báo 95% lúc máy chỉ bận 14%. Đọc `Win32_PerfFormattedData_PerfOS_Processor`.
- Tên tệp `con`, `nul`, `aux` (kèm đuôi gì cũng vậy, như `con.ps1`) là tên thiết bị của Windows: ghi không ra tệp.
- **Công cụ PowerShell chặn `cmd /c rmdir`**, vì hiểu `/c` là đường dẫn hệ thống. Gỡ junction bằng `(Get-Item $j -Force).Delete()`: lệnh này chỉ gỡ liên kết, không xoá thư mục đích.
