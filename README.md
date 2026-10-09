# Travel AI Planner

Nền tảng du lịch thông minh: lập kế hoạch, chỉnh sửa và quản lý hành trình cá nhân hóa
qua ngôn ngữ tự nhiên (Gemini) kết hợp chỉnh sửa trực tiếp trên UI. LLM chỉ đảm nhiệm
hiểu ngôn ngữ tự nhiên / diễn giải; phần lõi thuật toán (ranking, scheduling, budget) do
team tự xây dựng (pipeline cố định, không dùng agent).

Chi tiết kiến trúc & quyết định thiết kế: xem `docs/architecture.md`.

## Stack

| Thành phần | Công nghệ |
|---|---|
| Backend | Node.js + TypeScript + Express |
| ORM / DB | Prisma + PostgreSQL (+ pgvector dự phòng RAG giai đoạn 2) |
| Frontend | Next.js (React + TypeScript) |
| LLM | Gemini API (`gemini-2.5-flash`) qua `@google/genai` |
| Metadata địa điểm | Google Places API (Legacy Text Search) |

## Yêu cầu

- Node.js >= 20
- Docker (chạy PostgreSQL local)
- Gemini API key: https://aistudio.google.com/app/apikey
- (Tùy chọn) Google Places API key nếu dùng `import:google`
- `JWT_SECRET`: **bắt buộc khi `NODE_ENV=production`** — server sẽ thoát ngay lúc khởi
  động nếu thiếu (xem `backend/src/config/env.ts`). Ở môi trường dev có giá trị dự
  phòng, nhưng **không dùng giá trị đó cho production**.

## Setup nhanh

```bash
# 1. Khởi động Postgres (+ pgvector)
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env       # điền GEMINI_API_KEY, DATABASE_URL, ...
npm install
npx prisma migrate dev --name init
npm run dev                # http://localhost:4000

# 3. Nạp dữ liệu mẫu (Place/User/Review/Post/Comment) — hoặc import CSV
npm run seed                         # reset dữ liệu demo về đúng state seed
npm run import:places -- ../database/places-template.csv   # chỉ nạp địa điểm từ CSV

# 4. Frontend (terminal khác)
cd ../frontend
npm install
npm run dev                # http://localhost:3000
```

## Scripts backend đáng chú ý

| Script | Việc gì |
|---|---|
| `npm run dev` | Chạy Express server với hot reload |
| `npm run build` / `npm start` | Build & chạy production |
| `npm run seed` | Seed dữ liệu demo (user, địa điểm, review, post, comment) |
| `npm run prisma:migrate` / `npm run prisma:generate` | Chạy migration / sinh Prisma client |
| `npm run import:places -- <file.csv>` | Nạp địa điểm từ CSV thủ công |
| `npm run import:google -- "<từ khóa>" "<thành phố>" <CATEGORY>` | Nạp địa điểm từ Google Places (Legacy Text Search, không lấy `priceRange`) |
| `npm run estimate:prices` | Ước lượng giá offline bằng Gemini, KHÔNG grounding — chỉ baseline (`priceSource=ESTIMATED_LLM`) |
| `npx prisma studio` | Xem/sửa dữ liệu qua GUI |

## Xác thực & bảo vệ

- JWT (HS256), hạn 7 ngày, ký bằng `JWT_SECRET`. Middleware ở
  `backend/src/middleware/auth.ts`: `requireAuth` (401 nếu thiếu/sai token),
  `requireAdmin` (thêm 403 nếu không phải `ADMIN`), `optionalAuth` (gắn user nếu có).
- Rate limit cho `POST /api/auth/login` và `POST /api/auth/register`
  (`backend/src/middleware/rateLimit.ts`, in-memory theo IP). Vượt hạn mức → HTTP 429.
- Tương tác tính theo user, không đếm trùng: mỗi user chỉ like một Post một lần
  (`PostLike`), vote "hữu ích" một Review một lần (`ReviewHelpful`), và chỉ gửi
  **một review cho mỗi địa điểm** (`Review` unique `[placeId, userId]`). Vi phạm → HTTP 409.
- Ghi dữ liệu địa điểm (`POST/PUT/DELETE /api/destinations`) và toàn bộ `/api/admin/*`
  đều yêu cầu `requireAdmin`.

## Endpoint chính

| Nhóm | Endpoint | Ghi chú |
|---|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | trả `{ data: { token, user } }` |
| Planner | `POST /api/planner/generate`, `POST /api/planner/chat`, `GET /api/planner/presets` | pipeline Closed-World RAG |
| Địa điểm | `GET /api/destinations` (`?category&city&minRating&maxPrice&tags&search&sort&page&limit`), `GET /api/destinations/:idOrSlug`, `POST/PUT/DELETE` (admin) | `{ data, pagination }` |
| Chuyến đi | `GET /api/trips`, `GET /api/trips/:id`, `POST/PUT/PATCH/DELETE /api/trips/:id` | chủ sở hữu hoặc admin |
| Review | `GET/POST /api/places/:placeId/reviews`, `POST /api/reviews/:id/helpful` | review mới ở trạng thái `PENDING` |
| Cộng đồng | `GET/POST /api/posts`, `POST /api/posts/:id/like`, `GET/POST /api/posts/:id/comments` | like/comment cần đăng nhập |
| Admin | `GET /api/admin/stats`, `GET /api/admin/trips`, `GET /api/admin/reviews`, `PATCH /api/admin/reviews/:id/status`, `GET /api/admin/users`, `PATCH /api/admin/users/:id` | tất cả `requireAdmin` |

## Trang còn thiếu API

- `/admin/settings`: schema Prisma **không có model `Setting`** và chưa có endpoint lưu
  cấu hình, nên form này chỉ sửa state trong trình duyệt (đã ghi rõ trên UI). Trọng số
  scoring thật là preset ở `GET /api/planner/presets`.

## Git workflow

- `main` — ổn định, dùng để demo
- `dev` — nhánh tích hợp chung
- `feature/<tên>` — mỗi module một nhánh, merge vào `dev` qua PR

Commit message: `feat:`, `fix:`, `docs:`, `chore:`.

### Nhánh thử nghiệm (không ảnh hưởng pipeline chính)

- `feature/maps-grounding-poc` — thử nghiệm Gemini "Grounding with Google Maps" (tool
  mới, tách biệt với `googleSearch` grounding đang dùng cho Price Verification) cho
  việc tính khoảng cách/thời gian di chuyển thực tế trong Planning Engine. Chỉ merge
  vào `dev` nếu chứng minh được lợi ích rõ ràng so với heuristic tọa độ hiện tại — xem
  ghi chú trong `docs/architecture.md` mục "Hướng mở rộng".

## Cấu trúc project

```
travel-ai-planner/
├── backend/
│   ├── prisma/schema.prisma
│   └── src/
│       ├── config/          # đọc biến môi trường
│       ├── db/               # Prisma client dùng chung
│       ├── llm/               # requestExtractor, intentClassifier, responseExplainer, priceVerifier, priceEstimator
│       ├── services/          # recommendationEngine, planningEngine, priceVerificationService
│       ├── session/           # contextManager
│       ├── controllers/ + routes/
│       └── scripts/           # importPlacesFromCsv, importPlacesFromGoogle, estimatePricesWithGemini
├── frontend/                  # Next.js App Router, gọi API qua lib/api.ts
├── database/                  # seed.ts, places-template.csv
├── docs/architecture.md
├── docker-compose.yml
└── README.md
```
