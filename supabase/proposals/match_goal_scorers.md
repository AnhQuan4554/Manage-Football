# Bảng cầu thủ ghi bàn

[SQL ghi bàn](match_goal_scorers.sql) đã chạy thủ công ngày 26/12/2026 trên `ysosiwdwmwyqnhkgsjnh` sau khi được duyệt. Không chạy lại trên DB này. Theo yêu cầu của chủ dự án, lưu SQL ngoài thư mục migrations và không ghi thêm lịch sử migration. DB mới cần được duyệt riêng trước khi áp dụng tệp này sau các migration nền.

## Đích và phạm vi

- Supabase project `supabase-spice`, ref `ysosiwdwmwyqnhkgsjnh`, hiện được cấu hình trong `.env.local`.
- Đã xác nhận đích qua mã dự án. Không giả định đây là môi trường thử nghiệm.
- Trước và sau khi chạy, số lượng giữ nguyên ở 19 trận, 251 lượt tham gia, 18 đợt thu và 165 khoản đóng.
- Tạo bảng `public.match_goal_scorers`, khóa chính `(match_id, participant_id)`, lưu số bàn nguyên dương cho mỗi cầu thủ trong mỗi trận. Ban đầu có **0 bản ghi**; không suy diễn/backfill ghi bàn lịch sử.
- Tạo index tra cứu cầu thủ, khóa ngoại tới trận/người tham gia, RLS và quyền giống mô hình hiện tại: mọi người xem, chỉ tài khoản admin active được ghi.
- Tạo hàm `public.set_match_goal_scorers(uuid, uuid, jsonb)`, SECURITY INVOKER, chỉ authenticated được gọi và kiểm tra admin trong hàm. Hàm thay thế danh sách ghi bàn của đúng một trận trong một transaction; kiểm tra đội, trạng thái, cầu thủ, trùng lặp, số nguyên dương và tổng số bàn không vượt tỉ số đội mình.
- Dữ liệu ghi bàn chỉ thay đổi khi admin lưu từ popup. Bỏ qua/đóng popup không ghi dữ liệu. Sửa ghi bàn không gọi API cập nhật trận, chia tiền hay thu tiền.
- Không UPDATE/DELETE dữ liệu hiện có và không đổi schema/policy của bảng tài chính, trận hoặc người tham gia. Ràng buộc FK sẽ đọc/khóa ngắn bảng được tham chiếu khi tạo. Khi xóa thật trận/người tham gia, các dòng ghi bàn liên quan cũng bị xóa theo cascade.

## Rủi ro và giới hạn

- Sau khi thêm bảng ghi bàn, PostgREST có nhiều đường liên kết giữa `matches` và `match_participants`. Truy vấn cũ dùng `match_participants(...)` trả về HTTP 300 (`PGRST201`). Bản sửa trong `matchResults.ts` và `recentGoals.ts` dùng `match_participants!match_participants_match_id_fkey(...)`, đã kiểm tra đọc thành công. Khi triển khai ứng dụng, cần đưa cả hai thay đổi này lên để trang thống kê đọc được kết quả và người tham gia. Không chạy lại SQL.

- DDL/FK có thể chờ khóa ngắn trên `matches` và `match_participants`; script giới hạn chờ khóa 3 giây, statement 30 giây và dùng transaction. Không dự kiến gián đoạn; nếu timeout/lỗi, dừng, kiểm tra lại trước khi thử phương án khác.
- Sau khi kích hoạt, dữ liệu ghi bàn được xem công khai như kết quả và danh sách tham gia hiện tại. Chỉ active global admin được ghi, giống quyền quản trị hiện có.
- Ghi bàn được thay thế khi lưu lại, không có lịch sử phiên bản. Hai admin lưu cùng trận sẽ được tuần tự hóa; lượt lưu sau thay thế danh sách của lượt trước.
- Đổi người tham gia/chia tiền không tự xóa ghi bàn cũ. Người đã có ghi bàn tiếp tục được giữ để sửa; nếu tỉ số mới nhỏ hơn tổng bàn đã gán, chi tiết trận hiển thị cảnh báo để admin điều chỉnh thủ công.
- Đã kiểm tra chỉ đọc sau khi chạy. Bảng mới có 0 dòng, 2 khóa ngoại, 2 chỉ mục và 4 policy. RLS đã bật. Khách có quyền đọc, không có quyền ghi hoặc gọi hàm. Hàm chạy theo quyền người gọi và kiểm tra admin. Không nhập dữ liệu ghi bàn thử vào DB thật.

## Backup và rollback

- **Chưa có backup được kiểm chứng.** Thay đổi chỉ thêm đối tượng mới và tạo 0 bản ghi ban đầu, không có kế hoạch xuất dữ liệu hiện có để thực hiện thay đổi này.
- Nếu lỗi trước COMMIT, transaction rollback toàn bộ các đối tượng mới.
- Nếu cần hoàn tác sau COMMIT: trước tiên ngừng phần UI ghi bàn; nếu bảng đã có dữ liệu, phải xuất và kiểm tra bản sao trước khi đề xuất DROP. Xóa hàm và bảng mới (không dùng CASCADE) chỉ sau một xác nhận riêng.
- Xóa bảng sẽ mất toàn bộ dữ liệu ghi bàn đã nhập; không thể khôi phục nếu không có bản xuất hợp lệ. Bảng tài chính hiện có không thuộc phạm vi rollback.

Tham chiếu: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase RPC](https://supabase.com/docs/reference/javascript/rpc).
