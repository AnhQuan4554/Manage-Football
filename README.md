# Pinkstorm FC Manage

Base PWA quản lý đội bóng sân 7 Pinkstorm FC, dựng theo brief kỹ thuật:
Next.js App Router, TypeScript, Ant Design, Supabase, PWA, mobile-first.

## Chạy local

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local
```

Điền hai biến bắt buộc trong `.env.local` từ Supabase Dashboard → Project Settings → API Keys / Connect:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-or-publishable-key>
SUPABASE_FETCH_TIMEOUT_MS=10000
NEXT_PUBLIC_APP_URL=http://localhost:3001
PWA_PUSH_ENABLED=false
```

Code hiện đọc tên `NEXT_PUBLIC_SUPABASE_ANON_KEY`; giá trị có thể là anon key hiện có hoặc publishable key. Không dùng service-role/secret key cho biến này.

Các màn thông thường không cần `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, VAPID hoặc Cron secret. Giữ các khóa đó trống và `PWA_PUSH_ENABLED=false` khi chạy local. Cấu hình Push riêng theo [hướng dẫn thông báo](docs/pwa-notifications.md).

Chạy ứng dụng:

```bash
pnpm dev
```

Mở http://localhost:3001. Nếu vừa thay đổi env khi dev server đang chạy, dừng rồi chạy lại `pnpm dev` để nạp cấu hình mới.

`.env.local` đã được Git bỏ qua; chỉ commit `.env.example` với giá trị mẫu, không commit khóa thật. Các lệnh trên không tự chạy migration hoặc seed database.

## Cấu trúc chính

- `src/app`: routes App Router, gồm auth và protected app.
- `src/components`: shared layout/common components.
- `src/features`: feature modules theo Clean Architecture vừa phải.
- `src/lib/supabase`: browser/server/middleware Supabase clients.
- `src/lib/response.ts`: response helper `ok/fail`.
- `supabase/migrations`: schema SQL khởi đầu.
- `.codex/skills/pinkstorm-next-base`: skill cho AI agent tiếp tục phát triển đúng brief.

## Scope phase đầu

- Login/register/pending approval prototype.
- Mobile bottom navigation và desktop sidebar.
- Dashboard trả lời nhanh: trận tiếp theo, ai đã xác nhận và các trận chưa đóng đủ tiền sân.
- Match list/detail/create/edit và UX bình chọn Zalo trung thực.
- Lineup Builder sân 7 với sơ đồ 2-3-1, 3-2-1, 2-2-2.
- Members list/detail/add/edit, role-aware theo đội trưởng/thủ quỹ/thành viên.
- Chia tiền và thu tiền sân theo trận; thống kê công nợ tại mục Thống kê → Tài chính.
- Media gallery và team public/profile page.

## Deploy

Deploy Next.js bằng Vercel, Supabase dùng cloud free tier. Workflow mong muốn:
push GitHub main -> Vercel tự build production.
