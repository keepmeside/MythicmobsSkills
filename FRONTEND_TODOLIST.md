## Frontend Redesign TODO (client/)

### 1. Kiến trúc & Logic

- [x] **T1 – API Config & Client Layer**
  - [x] Tạo `client/lib/config.(js|ts)` với `NEXT_PUBLIC_API_BASE_URL`.
  - [x] Tạo `client/lib/api/mythic.(js|ts)`:
    - [x] `generateMythic(payload, { asyncPreferred })`
    - [x] `reviewMythic({ skillName, userFeedback, query, generatedYaml, score })`
    - [x] `getDictionary()`.
  - [x] Tạo `client/lib/api/jobs.(js|ts)`:
    - [x] `getJobStatus(jobId)`.
  - [x] Tạo `client/lib/api/system.(js|ts)`:
    - [x] `getHealth()`, `getMcpStats()`.
  - [x] Thay tất cả `fetch('http://localhost:5000/…')` trong `app/` sang dùng các hàm trên.

- [x] **T2 – Async Job & Progress Thật**
  - [x] Update `handleGenerate` trong `app/page.js`:
    - [x] Gửi request với `asyncPreferred = true`.
    - [x] Nếu backend trả `202` + `jobId`, lưu `currentJobId`.
    - [x] Nếu backend trả `200`, xử lý sync như hiện tại.
  - [x] Tạo hook `useJobProgress(jobId)` trong `client/lib/hooks`:
    - [x] Poll `GET /api/jobs/:id` với interval (1–2s).
    - [x] Trả về `{ percent, step, state, result, error }`.
  - [x] Kết nối `ProgressLoader` với progress thật:
    - [x] Thay prop `inputData` bằng `{ progress, step }`.
    - [x] Giảm/loại bỏ heuristic thời gian cố định.

- [x] **T3 – Tách Logic Generator thành Hook**
  - [x] Tạo `client/app/generator/useGenerator.(js|ts)`:
    - [x] Quản lý `formData`, `outputs`, `diagnostics`, `assumptions`, `history`, `isLoading`, `error`, `currentJobId`.
    - [x] Wrap logic `handleGenerate`, `handleHistoryRestore`, assumption lock/value update.
  - [x] Refactor `app/page.js`:
    - [x] Sử dụng `useGenerator()` thay vì tự giữ toàn bộ state.
    - [x] Chỉ render layout + truyền props xuống `InputPanel`, `OutputPanel`, `HistoryPanel`, `AssumptionPanel`.

- [x] **T4 – Types / Models (tối thiểu bằng JSDoc)**
  - [x] Tạo `client/lib/types.(js|ts)` với typedef:
    - [x] `GenerationPayload`, `GenerationResult`, `Diagnostics`, `Assumption`, `HistoryItem`.
  - [x] Áp dụng JSDoc/TypeScript nhẹ cho:
    - [x] `lib/api/*`.
    - [x] `useGenerator`.

### 2. UI / UX Giao Diện

- [x] **U1 – Trang chính (Generator)**
  - [x] Tách rõ layout 3 vùng:
    - [x] Bên trái: Template + History + Input.
    - [x] Bên phải: Output + Assumptions + Diagnostics.
    - [x] Phía trên: Header (logo, trạng thái server).
  - [x] Thêm badge trạng thái backend:
    - [x] `Server: OK/Down` (dùng `/api/system/health`).
    - [x] `Queue: enabled/disabled`.
    - [x] `MCP: memory on/off`.
  - [x] Cải thiện hiển thị lỗi:
    - [x] Banner error gọn gàng với message + gợi ý retry / kiểm tra trạng thái server/queue/MCP.

- [x] **U2 – Progress & Trạng Thái Job**
  - [x] Giao diện `ProgressLoader`:
    - [x] Thể hiện phần trăm thực `percent` + bước `step` (vd: planner, rag_lookup, refiner, mob_generation…).
    - [x] Animations nhẹ nhưng không gây rối.
  - [x] Nếu job fail:
    - [x] Hiển thị thông báo cụ thể (vd `state: failed`, `failedReason`).

- [x] **U3 – History & Guide**
  - [x] Đồng bộ `HistoryPanel` với mô hình `HistoryItem` rõ ràng.
  - [x] Trang `/history`:
    - [x] Hiển thị danh sách history từ `localStorage`.
    - [x] Cho phép restore vào trang chính (deep-link hoặc context chung).
  - [x] Trang `/guide`:
    - [x] Cập nhật nội dung theo pipeline mới (async jobs, assumptions, autofix, diagnostics).

- [x] **U4 – Output Workspace**
  - [x] Tab bar:
    - [x] `Skill YAML`, `Mob YAML`, `Diff`, `Diagnostics`, `Internals`.
  - [x] Nút hành động:
    - [x] `Copy` / `Download` cho từng YAML.
    - [x] `Export Pack` (đã có) – xác nhận UI/UX.
    - [x] `Refine (Dạy AI)` – hiển thị modal review rõ ràng hơn (chính tả, label nút, giải thích rõ hành vi).

### 3. Tích Hợp & Dọn Dẹp

- [x] **C1 – Đảm bảo cấu hình nhất quán giữa client/server**
  - [x] Document trong `client/README.md`:
    - [x] Cách set `NEXT_PUBLIC_API_BASE_URL`.
    - [x] Liên hệ với `.env` của `server/` (PORT, host).

- [x] **C2 – Dọn CSS & Style**
  - [x] Gom các style “inline” quan trọng thành class trong `globals.css` hoặc module css:
    - [x] Badge trạng thái backend, header layout, error banner.
  - [x] Đảm bảo responsive cơ bản (desktop/laptop trước, mobile sau) cho layout chính.

- [x] **C3 – Kiểm tra sau refactor**
  - [x] Chạy `npm run lint` trong `client/` (còn một số lỗi/lint cũ cần xử lý sau).
  - [ ] Smoke test:
    - [ ] Load dictionary.
    - [ ] Generate skill with async mode.
    - [ ] Xem progress, YAML, diagnostics, assumptions.
    - [ ] Gửi review, kiểm tra không lỗi trên console.


