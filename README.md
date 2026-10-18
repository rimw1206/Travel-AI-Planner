# Travel AI Planner

Nền tảng du lịch thông minh: lập kế hoạch, chỉnh sửa và quản lý hành trình cá nhân hóa
qua ngôn ngữ tự nhiên (Gemini) kết hợp chỉnh sửa trực tiếp trên UI. Lõi là **pipeline
Multi-Agent v10 gồm 6 bước cố định** (`backend/src/services/planner/`): LLM chỉ xuất
hiện ở 3 bước — hiểu yêu cầu (Intent), sinh lịch trình (Planner), rà soát ngữ nghĩa
(Critic, tuỳ chọn) — còn retrieval, kiểm tra/repair ràng buộc và tối ưu cung đường đều
là code tất định, kiểm chứng được. Không dùng agent tự chọn tool.

Chi tiết pipeline: xem mục "Kiến trúc — Pipeline v10" bên dưới. Các quyết định thiết
kế (nguồn giá, ngân sách, RAG...): `docs/architecture.md`.

## Kiến trúc — Pipeline v10 (Multi-Agent, 6 bước cố định)

Mọi request `POST /api/planner/generate` đi qua đúng một pipeline cố định, điều phối
tại `backend/src/services/planner/index.ts` (`generateTripPlan`). Các bước LLM trong
repo được đặt tên `*Agent` nhưng **không tự chọn tool, không tự quyết định luồng chạy**
— thứ tự và đầu vào/đầu ra của từng bước xác định sẵn, nên dễ kiểm soát, dễ đo lường
từng bước.

```
[NL request]
   ↓
① Intent Agent (LLM #1)           intentAgent.ts      → JSON intent có cấu trúc
   ↓
② Candidate Pool (PostgreSQL)     candidatePool.ts    → closed-world retrieval theo thành phố
   ↓                                 (pool rỗng → HTTP 422 CityDataUnavailableError)
③ Planner Agent (LLM #2)          plannerAgent.ts     → draft itinerary + Self-Review
   ↓
④ Critic Agent (LLM #3, tuỳ chọn) criticAgent.ts      → list issues ngữ nghĩa (không sửa)
   ↓
⑤ Repair + Hard Validator         repairEngine.ts     → sửa lỗi tất định, chốt chi phí,
   ↓                                                 constraints 4 trạng thái
⑥ Route Optimizer                 routeOptimizer.ts   → tối ưu thứ tự bằng Haversine
   ↓
Lưu Itinerary / ItineraryDay / ItineraryItem → trả `{ data, meta }`
```

| # | Bước | File | Dùng LLM? | Vai trò |
|---|---|---|---|---|
| 1 | Intent Extraction | `services/planner/intentAgent.ts` | ✅ `LLM #1` | Trích xuất intent có cấu trúc: thành phố, số ngày, số người, ngân sách, sở thích, must-visit, meal/spatial constraints. Giá trị user nhập trực tiếp luôn thắng LLM; tên thành phố chuẩn hoá theo alias. |
| 2 | Candidate Pool | `services/planner/candidatePool.ts` | ❌ | Query `Place` theo thành phố → pool hotels / mainDining / cafeAndSnacks / attractions kèm day template. Không có dữ liệu thành phố → dừng pipeline, trả HTTP 422. |
| 3 | Planner + Self-Review | `services/planner/plannerAgent.ts` | ✅ `LLM #2` | Sinh lịch trình draft **chỉ được dùng `placeId` có trong pool** (Closed-World RAG), mỗi placeId tối đa 1 lần, gán meal đúng slot, kèm thought process / self-review notes. |
| 4 | Critic (tuỳ chọn) | `services/planner/criticAgent.ts` | ✅ `LLM #3` | Rà soát ngữ nghĩa độc lập (bám đúng yêu cầu người dùng chưa), chỉ báo cáo issues — KHÔNG tự sửa, KHÔNG kiểm tra duplicate/hallucination (bước 5 lo). |
| 5 | Repair + Hard Validator | `services/planner/repairEngine.ts` | ❌ | Loại assignment bị Critic flag; bắt duplicate/hallucination/rule ngữ nghĩa; fallback thay thế hoặc ghi `UNMET`; tính `activitiesCost` / `hotelCost` / `totalCost` + `budgetStatus`; tổng hợp `constraintsSummary` với **4 trạng thái** `satisfied / unavailable / conflict / unverified`. |
| 6 | Route Optimizer | `services/planner/routeOptimizer.ts` | ❌ | Dùng lat/lng trong DB tính khoảng cách Haversine, sắp lại thứ tự hoạt động hoán đổi được trong ngày để giảm quãng đường, tính tổng km + thời gian di chuyển. Không đổi place assignment. |

**Hai chế độ chạy:**

- **2-LLM (mặc định)** — Intent + Planner; Planner tự kiểm duyệt qua Self-Review, bỏ qua Critic.
- **3-LLM** — gửi `enableCritic: true` trong body `POST /api/planner/generate` để bật thêm bước ④.

**Kết quả & quan sát được:** response gồm `data` (intent, pool, itinerary kèm
`budgetStatus`, `constraintsSummary`, `unmetRequirements`, `stats`) và `meta`
(`validationErrors`, `hallucinationsDetected`, `metadata.durationMs` đo thời gian từng
bước). Chạy test pipeline: `cd backend && npx tsx src/scripts/test-planner.ts`.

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
| Planner | `POST /api/planner/generate` (nhận `enableCritic` trong body), `GET /api/planner/status`, `POST /api/planner/chat`, `POST /api/planner/recommend`, `GET /api/planner/presets`, `POST /api/planner/compare-weights` | pipeline v10 6 bước — xem mục "Kiến trúc — Pipeline v10" |
| Địa điểm | `GET /api/destinations` (`?category&city&minRating&maxPrice&tags&search&sort&page&limit`), `GET /api/destinations/:idOrSlug`, `POST/PUT/DELETE` (admin) | `{ data, pagination }` |
| Chuyến đi | `GET /api/trips`, `GET /api/trips/:id`, `POST/PUT/PATCH/DELETE /api/trips/:id` | chủ sở hữu hoặc admin |
| Review | `GET/POST /api/places/:placeId/reviews`, `POST /api/reviews/:id/helpful` | review mới ở trạng thái `PENDING` |
| Cộng đồng | `GET/POST /api/posts`, `POST /api/posts/:id/like`, `GET/POST /api/posts/:id/comments` | like/comment cần đăng nhập |
| Admin | `GET /api/admin/stats`, `GET /api/admin/trips`, `GET /api/admin/reviews`, `PATCH /api/admin/reviews/:id/status`, `GET /api/admin/users`, `PATCH /api/admin/users/:id`, `GET/PUT /api/admin/settings` | tất cả `requireAdmin` |

## Cấu hình hệ thống (Admin Settings)

- `/admin/settings`: Đã kết nối model `SystemSetting` trong Prisma và endpoint `GET/PUT /api/admin/settings`. Cấu hình phân bổ ngân sách (`budgetSplit`), trọng số xếp hạng (`weights`), các tham số mặc định và thời hạn xác minh giá được lưu vĩnh viễn trong PostgreSQL.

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
│       ├── config/              # đọc biến môi trường
│       ├── db/                  # Prisma client dùng chung
│       ├── llm/                 # geminiClient — wrapper gọi Gemini API
│       ├── services/
│       │   ├── planner/         # ★ Pipeline v10 (xem mục "Kiến trúc — Pipeline v10")
│       │   │   ├── index.ts           # orchestrator — điều phối 6 bước
│       │   │   ├── types.ts           # shared types, PipelineStats, ConstraintStatus
│       │   │   ├── intentAgent.ts     # ① Intent Extraction (LLM #1)
│       │   │   ├── candidatePool.ts   # ② Candidate Pool (PostgreSQL, closed-world)
│       │   │   ├── plannerAgent.ts    # ③ Planner + Self-Review (LLM #2)
│       │   │   ├── criticAgent.ts     # ④ Critic (LLM #3, tuỳ chọn)
│       │   │   ├── repairEngine.ts    # ⑤ Repair + Hard Validator
│       │   │   └── routeOptimizer.ts  # ⑥ Route Optimizer (Haversine)
│       │   ├── plannerService.ts      # re-export tương thích ngược cho controllers
│       │   ├── llmService.ts          # callLLM / callLLMForJSON (JSON mode)
│       │   ├── recommendationEngine.ts # chấm điểm có trọng số (POST /planner/recommend)
│       │   ├── geminiService.ts
│       │   └── vietmapService.ts
│       ├── session/              # contextManager
│       ├── controllers/ + routes/
│       └── scripts/              # seed, importPlacesFromCsv/Google, test-planner, ...
├── frontend/                  # Next.js App Router, gọi API qua lib/api.ts
├── database/                  # seed.ts, places-template.csv
├── docs/architecture.md
├── docker-compose.yml
└── README.md
```
