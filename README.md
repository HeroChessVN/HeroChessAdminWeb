# HeroChessAdminWeb
Official Admin Web frontend for Hero Chess, built with React, TypeScript, and Vite. Provides administrative tools for managing game content, player accounts, and system operations through the Hero Chess Backend API.

## Môi trường API

- `npm run dev` đọc `.env.development`: `/api/v1` đi qua Vite proxy tới `http://localhost:5012`.
- `npm run build` đọc `.env.production`: asset phục vụ ở `/`; khi deploy Vercel, `vercel.json` chuyển `/api/v1/*` tới `https://herochessbe.eastasia.cloudapp.azure.com/api/v1/*`.
- Các file `.env`, `.env.development`, `.env.production` và `.env.local` chỉ giữ trên máy, không theo dõi trong Git. Repository chỉ giữ `.env.example` làm mẫu.
- Khi tải source về máy mới, chép `.env.example` thành `.env.development`; tạo `.env.production` riêng nếu cần build production trên máy.

## Tự deploy lên Vercel

Import repository `HeroChessAdminWeb`, chọn **Vite**, Build Command **`npm run build`**, Output Directory **`dist`**. Giữ `vercel.json` trong thư mục gốc của project.

Trên Vercel, vào **Settings → Environment Variables**, thêm hai biến sau cho **Production** (và **Preview** nếu dùng bản xem trước), rồi deploy/redeploy. Vercel không nhận các file env riêng từ Git:

```dotenv
VITE_ADMIN_API_URL=/api/v1
VITE_ADMIN_BASE_PATH=/
```

Không đổi API thành URL Azure tuyệt đối trong trình duyệt: backend hiện không bật CORS. URL BE đích của production nằm trong `vercel.json`.

Các biến `VITE_*` được nhúng vào JavaScript phía trình duyệt dù không commit file env. Chỉ dùng chúng cho cấu hình công khai; secret/token phải được giữ ở phía server.

Nếu build để nhúng vào `HeroChess.Api/wwwroot/admin/`, đặt `VITE_ADMIN_BASE_PATH=/admin/` trước khi chạy `npm run build`.
