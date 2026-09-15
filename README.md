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

# 3. Nạp dữ liệu địa điểm mẫu
npm run import:places -- ../database/places-template.csv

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
| `npm run import:places -- <file.csv>` | Nạp địa điểm từ CSV thủ công |
| `npm run import:google -- "<từ khóa>" "<thành phố>" <CATEGORY>` | Nạp địa điểm từ Google Places (Legacy Text Search, không lấy `priceRange`) |
| `npm run estimate:prices` | Ước lượng giá offline bằng Gemini, KHÔNG grounding — chỉ baseline (`priceSource=ESTIMATED_LLM`) |
| `npx prisma studio` | Xem/sửa dữ liệu qua GUI |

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
