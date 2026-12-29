import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Dev: AdminWeb chạy ở port 5175 và proxy /api/v1 sang backend.
// Backend KHÔNG bật CORS, nên bắt buộc dùng proxy (không gọi cross-origin thẳng).
// loadEnv đọc cả HERO_CHESS_API_URL (không có tiền tố VITE_) từ file env theo mode.
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backend = env.HERO_CHESS_API_URL || 'http://localhost:5012';

  return {
    // Vercel phục vụ ở /; có thể ghi đè /admin/ khi build để nhúng vào ASP.NET.
    base: env.VITE_ADMIN_BASE_PATH || (command === 'build' ? '/admin/' : '/'),
    plugins: [react(), tailwindcss()],
    // BoardUI dùng đường dẫn @/...
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    build: { outDir: 'dist', emptyOutDir: true },
    server: {
      port: 5175,
      proxy: {
        '/api/v1': { target: backend, changeOrigin: true }
      }
    }
  };
});
