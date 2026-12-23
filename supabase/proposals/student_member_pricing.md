# Loại thành viên, mức đóng sinh viên và khách theo trận

## Trạng thái

Chỉ chuẩn bị code và SQL, chưa thực thi thay đổi DB. SQL trong `student_member_pricing.sql` chưa phải migration đã áp dụng. Sau khi được duyệt, cần tạo migration bằng CLI theo quy trình dự án trước khi áp dụng.

## DB đích và phạm vi xin duyệt

- Project mà `.env.local` đang trỏ tới: `supabase-spice`, ref `ysosiwdwmwyqnhkgsjnh`. Chưa xác định nhãn môi trường development/staging/production; phải coi đây là DB đang được ứng dụng sử dụng.
- Chỉ thêm hai cột và một CHECK constraint trên `public.team_members`: `member_type` (`normal`/`student`, mặc định `normal`) và `fixed_match_fee` (VND nguyên, nullable).
- Kiểm tra chỉ đọc ngày 18/12/2026 thấy 15 bản ghi thành viên và 0 khách. Tất cả 15 thành viên hiện hữu nhận loại mặc định `normal` và mức cố định `null`; không tự suy đoán ai là sinh viên.
- Không cập nhật tên, vai trò trong đội, trạng thái, RLS, grants, hàm, trigger, dữ liệu tham gia hoặc khoản thu cũ. Không tự tính lại tiền trận cũ.
- Khách dùng các bảng đã có: `guest_players`, `match_participants`, `collection_items`. Code chỉ ghi vào những bảng này khi quản trị viên thực hiện thao tác thêm khách/lưu trận/chia tiền trên ứng dụng. Việc áp dụng SQL không tạo khách hay khoản thu thử nghiệm.

## Hành vi trong code

- Form tạo và sửa thành viên có loại Thường/Sinh viên. Sinh viên bắt buộc có mức đóng cố định riêng; chuyển về Thường xóa cấu hình mức cố định.
- Thành viên cũ được phân loại thủ công trong form sửa, từng người một.
- Sinh viên chỉ đóng mức cố định khi có mặt trong danh sách chia tiền. Phần tiền còn lại chia đều cho thành viên thường và khách, giữ cách làm tròn lên theo bước 1.000đ hiện có. Mức sinh viên không bị làm tròn.
- Khách chỉ cần tên, được gắn ID riêng theo trận; trùng tên không bị gộp. Khi sửa giữ ID khách đã lưu để không tạo lại khoản thu của cùng người.
- Chỉnh loại thành viên không tự sửa khoản thu lịch sử. Mức mới được dùng ở lần chia/tính lại tiếp theo.
- Báo lỗi trước khi ghi nếu tổng mức cố định lớn hơn tổng tiền hoặc còn tiền nhưng không có người thuộc nhóm chia đều. Cho phép trận chỉ có khách, hoặc chỉ có sinh viên nếu tổng mức cố định khớp tổng tiền.
- Không bỏ người đã có tiền thu khỏi danh sách chia tiền khi khoản thu chưa được xử lý; trả lỗi trước khi ghi để giữ lịch sử và tránh tính trùng.
- Các màn hình khoản thu và thống kê đếm cả khách và hiển thị số tiền thực tế từng người.

## Rủi ro thực tế

- ALTER TABLE cần khóa bảng ngắn. `lock_timeout = '3s'` khiến giao dịch thất bại nếu không lấy được khóa kịp; không tự retry. Chưa dự kiến cần ngừng ứng dụng với 15 bản ghi, nhưng thao tác ghi đồng thời có thể chờ trong lúc lấy/giữ khóa.
- Code đọc được cả schema hiện tại lẫn schema có hai cột mới. Khi DB thiếu đúng hai cột giá, truy vấn đọc tự dùng các cột cũ; lỗi quyền truy cập, mạng hay thiếu cột khác vẫn được báo lỗi. Các thao tác tạo/sửa thành viên thường tiếp tục dùng schema cũ, không tự ghi cột chưa có. Chọn sinh viên được từ chối trước khi ghi cho đến khi schema mới được phê duyệt và áp dụng.
- Cần người quản trị phân loại lại các sinh viên cũ và nhập mức đúng. Nếu chưa cập nhật, họ vẫn đóng theo nhóm thường.
- Các thao tác lưu trận/chia tiền hiện dùng nhiều request DB theo kiến trúc sẵn có, chưa là một giao dịch duy nhất. Nếu lỗi mạng giữa chừng có thể cần tải lại để kiểm tra trạng thái rồi lưu lại. ID khách và khoản thu hiện có được giữ nguyên khi tính lại.

## Backup và rollback

- Chưa có backup được kiểm chứng trong phiên này. Trước khi thực thi, xuất schema và dữ liệu `team_members` bằng cơ chế backup/export sẵn có rồi xác minh file đọc được; không coi quyền truy cập công cụ là backup.
- Nếu lỗi trước COMMIT, PostgreSQL rollback toàn bộ giao dịch thêm cột.
- Sau COMMIT, phương án ưu tiên là quay lại code cũ và giữ hai cột mới vì chúng tương thích với code cũ. Không cần xóa dữ liệu.
- Chỉ nếu được duyệt riêng mới DROP constraint/cột. Việc xóa cột sẽ mất mọi cấu hình sinh viên/mức đóng đã nhập sau đó; muốn phục hồi cần bản export có hai cột này, backup trước thay đổi không chứa cấu hình mới.
- Rollback schema/code không tự đảo các khoản thu đã được tính lại bằng ứng dụng sau khi tính năng hoạt động. Những khoản này phải được kiểm tra và xử lý riêng.

## Điều cần chấp nhận để tiếp tục

Áp dụng đúng SQL trên project nêu trên; chấp nhận khóa ngắn có timeout, phối hợp cập nhật code/schema, và bước thủ công phân loại sinh viên cũ. Xác nhận này không cho phép backfill sinh viên, tính lại trận cũ, tạo dữ liệu test, đổi RLS hay push Git. Kiểm chứng sau áp dụng chỉ dùng truy vấn đọc; mọi test ghi DB cần xác nhận riêng.
