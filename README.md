# HeroChessAdminWeb
Official Admin Web frontend for Hero Chess, built with React, TypeScript, and Vite. Provides administrative tools for managing game content, player accounts, and system operations through the Hero Chess Backend API.

## Môi trường API

- `npm run dev` đọc `.env.development`: `/api/v1` đi qua Vite proxy tới `http://localhost:5012`.
- `npm run build` đọc `.env.production`: asset phục vụ ở `/`; khi deploy Vercel, `vercel.json` chuyển `/api/v1/*` tới `https://herochessbe.eastasia.cloudapp.azure.com/api/v1/*`.
- Hai file trên chỉ chứa cấu hình công khai. Ghi đè riêng trên máy bằng `.env.local` hoặc bằng Environment Variables của Vercel.

## Tự deploy lên Vercel

Import repository `HeroChessAdminWeb`, chọn **Vite**, Build Command **`npm run build`**, Output Directory **`dist`**. Giữ `vercel.json` trong thư mục gốc của project.

Nếu muốn nhập Environment Variables trên Vercel, dùng các giá trị trong `.env.production`:

```dotenv
VITE_ADMIN_API_URL=/api/v1
VITE_ADMIN_BASE_PATH=/
```

Không đổi API thành URL Azure tuyệt đối trong trình duyệt: backend hiện không bật CORS. URL BE đích của production nằm trong `vercel.json`.

Nếu build để nhúng vào `HeroChess.Api/wwwroot/admin/`, đặt `VITE_ADMIN_BASE_PATH=/admin/` trước khi chạy `npm run build`.
