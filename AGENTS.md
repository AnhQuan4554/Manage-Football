# Quy tắc làm việc trong repository

Áp dụng cho toàn bộ repository Manage-Football.

## Thay đổi database phải được xác nhận trước

- Không tự ý thực thi bất kỳ thao tác nào làm thay đổi DB, kể cả DB local, development, staging hoặc production. Bao gồm sửa dữ liệu, schema, migration, seed, reset, backfill, hàm, trigger, quyền truy cập và RLS/policy.
- Quy tắc áp dụng với mọi đường thực thi: SQL, Supabase MCP/CLI/dashboard, script, API, giao diện ứng dụng hoặc test có ghi vào DB. Không dùng đường khác để bỏ qua bước xác nhận.
- Có thể điều tra chỉ đọc và chuẩn bị bản SQL/migration hoặc thay đổi code trong repo theo yêu cầu; việc chuẩn bị không cho phép thực thi lên DB. Kiểm tra tác dụng phụ trước khi chạy lệnh hoặc gọi hàm tưởng là chỉ đọc.
- Khi cần sửa DB, chuẩn bị phương án cụ thể và trình bày cho người dùng trước khi thực thi:
  - Môi trường/DB đích, bảng hoặc đối tượng bị tác động, nội dung thay đổi và phạm vi bản ghi dự kiến; nêu rõ phần chưa xác định.
  - Rủi ro thực tế liên quan, chẳng hạn mất/sai dữ liệu, ảnh hưởng quyền truy cập, khóa bảng, gián đoạn hoặc tác động tới luồng đang chạy.
  - Phương án backup, rollback/khôi phục và giới hạn của chúng; nói rõ nếu chưa có backup được kiểm chứng hoặc không thể hoàn tác đầy đủ.
  - Những điều người dùng phải chấp nhận để tiếp tục, chẳng hạn thời gian gián đoạn, dữ liệu không thể khôi phục hoặc bước xử lý thủ công còn lại.
- Sau khi trình bày, hỏi xác nhận rõ ràng và chờ câu trả lời trước khi thực thi. Yêu cầu chung như “sửa lỗi”, “hoàn thành tính năng” hoặc “tích hợp Supabase” không thay thế xác nhận cho thao tác DB cụ thể. Quyền truy cập công cụ cũng không phải sự đồng ý sửa DB.
- Chỉ thực thi đúng phạm vi đã được xác nhận. Nếu đổi môi trường, phạm vi, phương án hoặc phát sinh rủi ro mới, dừng và xin xác nhận lại. Không tự chạy thao tác khắc phục làm thay đổi DB ngoài phạm vi đã duyệt.
- Sau khi thực thi, báo cáo thay đổi thực tế, kết quả kiểm tra và rủi ro hoặc công việc còn lại. Nếu phát hiện đã sửa DB ngoài phạm vi được duyệt, dừng các thao tác ghi tiếp theo và thông báo ngay tác động đã biết cùng phương án xử lý đề xuất.

## Không tự ý push Git

- Không chạy `git push`, force push, push tag hoặc thao tác tương đương qua công cụ/API nếu người dùng chưa yêu cầu hoặc cho phép rõ ràng việc push đó.
- Yêu cầu sửa code, kiểm tra, tạo commit hoặc hoàn thành công việc không mặc nhiên cho phép push. Không tự push để kích hoạt CI/deploy hay để hoàn tất quy trình của một skill.
- Khi chưa được phép push, hoàn tất phần việc local được yêu cầu và báo trạng thái cho người dùng. Nếu cần xin phép push, nêu remote, branch/tag đích và các commit sẽ được đẩy.
- Khi đã được phép, chỉ push đúng phạm vi được duyệt; không suy rộng thành quyền force push, đẩy branch/tag khác hoặc những lần push trong tương lai.
