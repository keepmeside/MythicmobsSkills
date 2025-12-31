## MythicMobs Generator – Frontend (`client/`)

Next.js `app/` router UI cho MythicMobs Generator, kết nối với backend trong thư mục `server/`.

### Chạy frontend

```bash
cd client
npm install
npm run dev
```

Mặc định chạy ở `http://localhost:3000`.

### Kết nối với backend (`server/`)

Frontend gọi API server qua biến môi trường:

- **Biến env**: `NEXT_PUBLIC_API_BASE_URL`
  - Nếu không set, mặc định: `http://localhost:5000`
  - Ví dụ `.env.local` trong thư mục `client/`:

    ```env
    NEXT_PUBLIC_API_BASE_URL=http://localhost:5000
    ```

- Backend (`server/`) đọc PORT từ `.env` trong `server/`:
  - Ví dụ:

    ```env
    PORT=5000
    REDIS_URL=redis://127.0.0.1:6379
    ```

  - Khi deploy, đảm bảo:
    - Server chạy ở host/port đúng.
    - `NEXT_PUBLIC_API_BASE_URL` trỏ tới URL public của backend (ví dụ `https://api.yourdomain.com`).

### Cấu trúc chính

- `app/page.js` – Trang Generator chính, sử dụng hook `useGenerator`.
- `app/generator/useGenerator.js` – Quản lý state + logic (gọi API, queue job, history, assumptions…).
- `app/components/*` – Các components UI (InputPanel, OutputPanel, HistoryPanel, v.v.).
- `lib/config.js` – Config API base URL.
- `lib/api/*` – Client cho các endpoint backend (mythic, jobs, system).
- `lib/hooks/*` – Hooks chung (job progress, system status).
- `lib/types.js` – Typedefs JSDoc cho payload/result.

