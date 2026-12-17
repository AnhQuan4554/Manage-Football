# Đề xuất bảng cầu thủ ghi bàn — chờ xác nhận thực thi

SQL chuẩn bị tại [match_goal_scorers.sql](match_goal_scorers.sql). Chưa chạy lên bất kỳ DB nào.

## Đích và phạm vi

- Supabase project `supabase-spice`, ref `ysosiwdwmwyqnhkgsjnh`, hiện được cấu hình trong `.env.local`.
- Chưa có thông tin xác nhận đây là production hay development; coi là DB đang phục vụ ứng dụng. Cần người dùng xác nhận đúng đích trước khi chạy.
- Kiểm tra chỉ đọc ngày 17/12/2026: có 18 trận, đều ở trạng thái `completed`; chưa có `match_goal_scorers`.
- Tạo bảng `public.match_goal_scorers`, khóa chính `(match_id, participant_id)`, lưu số bàn nguyên dương cho mỗi cầu thủ trong mỗi trận. Ban đầu có **0 bản ghi**; không suy diễn/backfill ghi bàn lịch sử.
- Tạo index tra cứu cầu thủ, khóa ngoại tới trận/người tham gia, RLS và quyền giống mô hình hiện tại: mọi người xem, chỉ tài khoản admin active được ghi.
- Tạo hàm `public.set_match_goal_scorers(uuid, uuid, jsonb)`, SECURITY INVOKER, chỉ authenticated được gọi và kiểm tra admin trong hàm. Hàm thay thế danh sách ghi bàn của đúng một trận trong một transaction; kiểm tra đội, trạng thái, cầu thủ, trùng lặp, số nguyên dương và tổng số bàn không vượt tỉ số đội mình.
- Dữ liệu ghi bàn chỉ thay đổi khi admin lưu từ popup. Bỏ qua/đóng popup không ghi dữ liệu. Sửa ghi bàn không gọi API cập nhật trận, chia tiền hay thu tiền.
- Không UPDATE/DELETE dữ liệu hiện có và không đổi schema/policy của bảng tài chính, trận hoặc người tham gia. Ràng buộc FK sẽ đọc/khóa ngắn bảng được tham chiếu khi tạo. Khi xóa thật trận/người tham gia, các dòng ghi bàn liên quan cũng bị xóa theo cascade.

## Rủi ro và giới hạn

- DDL/FK có thể chờ khóa ngắn trên `matches` và `match_participants`; script giới hạn chờ khóa 3 giây, statement 30 giây và dùng transaction. Không dự kiến gián đoạn; nếu timeout/lỗi, dừng, kiểm tra lại trước khi thử phương án khác.
- Sau khi kích hoạt, dữ liệu ghi bàn được xem công khai như kết quả và danh sách tham gia hiện tại. Chỉ active global admin được ghi, giống quyền quản trị hiện có.
- Ghi bàn được thay thế khi lưu lại, không có lịch sử phiên bản. Hai admin lưu cùng trận sẽ được tuần tự hóa; lượt lưu sau thay thế danh sách của lượt trước.
- Đổi người tham gia/chia tiền không tự xóa ghi bàn cũ. Người đã có ghi bàn tiếp tục được giữ để sửa; nếu tỉ số mới nhỏ hơn tổng bàn đã gán, chi tiết trận hiển thị cảnh báo để admin điều chỉnh thủ công.
- Chưa thực thi hoặc kiểm thử SQL trên DB vì chưa có xác nhận. Các test code dùng HTTP/DB giả lập, không ghi DB thật. Trước khi có bảng/hàm, popup báo chờ thiết lập và vẫn cho bỏ qua.

## Backup và rollback

- **Chưa có backup được kiểm chứng.** Thay đổi chỉ thêm đối tượng mới và tạo 0 bản ghi ban đầu, không có kế hoạch xuất dữ liệu hiện có để thực hiện thay đổi này.
- Nếu lỗi trước COMMIT, transaction rollback toàn bộ các đối tượng mới.
- Nếu cần hoàn tác sau COMMIT: trước tiên ngừng phần UI ghi bàn; nếu bảng đã có dữ liệu, phải xuất và kiểm tra bản sao trước khi đề xuất DROP. Xóa hàm và bảng mới (không dùng CASCADE) chỉ sau một xác nhận riêng.
- Xóa bảng sẽ mất toàn bộ dữ liệu ghi bàn đã nhập; không thể khôi phục nếu không có bản xuất hợp lệ. Bảng tài chính hiện có không thuộc phạm vi rollback.

## Kiểm tra sau khi được duyệt

1. Tạo migration bằng Supabase CLI khi công cụ sẵn sàng và đưa đúng SQL đã duyệt vào migration; áp dụng đúng project nêu trên.
2. Kiểm tra chỉ đọc schema, index, RLS, grants và số bản ghi khởi tạo. Đối chiếu số bản ghi các bảng hiện có, xác nhận không backfill dữ liệu.
3. Không tự nhập ghi bàn thử vào DB thật. Kiểm thử ghi dữ liệu thực chỉ thực hiện với phạm vi trận/cầu thủ/số bàn được người dùng phê duyệt riêng, hoặc người dùng tự thao tác.

Phần người dùng cần chấp nhận: đúng DB đích nêu trên, khả năng chờ khóa ngắn, quyền xem công khai theo mô hình hiện tại, chưa có backup được kiểm chứng, và nhập ghi bàn lịch sử thủ công nếu cần.

Tham chiếu: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase RPC](https://supabase.com/docs/reference/javascript/rpc).
