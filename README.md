# Travel AI Planner — Trợ lý Lập Kế Hoạch Du Lịch Thông Minh

> **Đề tài Dự án Công nghệ Thông tin** · Trường Đại học Tôn Đức Thắng — Khoa Công nghệ Thông tin  
> **Nhóm thực hiện:** Dương Chí Chung (`52300011`) · Võ Đạt Hải (`52300021`)  
> **Giảng viên hướng dẫn:** ThS. Doãn Xuân Thanh

---

## 1. Giới thiệu

**Travel AI Planner** là nền tảng web lập kế hoạch và quản lý lịch trình du lịch cá nhân hóa bằng **tiếng Việt tự nhiên**. Hệ thống áp dụng kiến trúc **Neuro-Symbolic** kết hợp **Nguyên lý Thế giới đóng (Closed-World Assumption)** nhằm loại bỏ hiện tượng ảo giác địa điểm của LLM, đảm bảo mọi lịch trình đều gắn với địa điểm thật, giá cả minh bạch và cung đường di chuyển khả thi.

### Điểm nổi bật
- **NLU tiếng Việt tự nhiên:** Bóc tách điểm đến, thời lượng, số người, ngân sách (kể cả theo đầu người), sở thích, món ăn kiêng/dị ứng và tự động hỏi làm rõ khi thông tin mơ hồ.
- **Pipeline AI đa tầng (6 bước):**
  1. `Pre-Planner Intent Resolution` — phát hiện xung đột đa điểm đến/số ngày.
  2. `Intent Extraction Agent` — chuẩn hóa thông số có cấu trúc.
  3. `Candidate Pool & pgvector` — co giãn ứng viên theo ngày + tìm kiếm ngữ nghĩa Cosine Distance (768 chiều).
  4. `Parallel Day Planner` — phân vùng ứng viên tránh trùng lặp và lập lịch song song (chuyến đi ≥ 3 ngày).
  5. `Deterministic Repair Engine` — đối soát ID CSDL (0% ảo giác), lọc dị ứng, lấp đầy slot.
  6. `Route Optimizer & Schedule Validator` — tối ưu lộ trình Haversine + VietMap Routing API + kiểm tra giờ mở cửa.
- **Chỉnh sửa hội thoại 2 chiều (`AIChatSidebar`):** Hỗ trợ 10 hành động chỉnh sửa (đổi quán, đổi khách sạn toàn chuyến, thêm/xóa ngày, tối ưu lại lộ trình, điều chỉnh ngân sách...) kèm **Thẻ Đề Xuất (Proposal Card)** xác nhận an toàn.
- **Hệ sinh thái đầy đủ:** Bản đồ số tương tác Leaflet + VietMap, Khám phá địa điểm (tìm kiếm full-text có dấu/không dấu), Cộng đồng chia sẻ (Infinite Scroll / Load More, bình luận lồng nhau, thông báo), Quản lý tài khoản (OTP email, Quên/Đặt lại/Đổi mật khẩu, Claim Guest Trip) và Admin Dashboard.

---

## 2. Công nghệ sử dụng

| Tầng | Công nghệ |
|---|---|
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS 4, Leaflet |
| **Backend** | Node.js (>= 20 LTS), Express, TypeScript, Prisma ORM, Zod, Nodemailer, JWT |
| **Cơ sở dữ liệu** | PostgreSQL 16 + extension `pgvector` (13 models Prisma, 14 thành phố, 400+ POIs) |
| **AI & Bản đồ** | Qwen3-8B-AWQ qua vLLM + Cloudflare Tunnel, Gemini Embedding API, VietMap Routing API |

---

## 3. Cấu trúc thư mục

```text
travel-ai-planner/
├── backend/
│   ├── prisma/              # Schema Prisma (13 models) & Migrations
│   └── src/
│       ├── controllers/     # Auth, Planner, Trip, Place, Post, Review, Admin, Notification
│       ├── middleware/      # JWT Auth, Guest Token, Admin Guard, Rate Limiter
│       ├── routes/          # Express REST & SSE routes
│       ├── services/
│       │   ├── planner/     # Pipeline 6 bước (intentResolver, intentAgent, candidatePool, plannerAgent, repairEngine, routeOptimizer, scheduleValidator)
│       │   ├── itineraryEditor.ts
│       │   ├── llmService.ts
│       │   ├── embeddingService.ts
│       │   ├── vietmapService.ts
│       │   └── emailService.ts
│       └── scripts/         # Seed dữ liệu & embeddings
├── frontend/
│   ├── app/                 # Next.js App Router (/, /discover, /community, /my-trips, /profile, /login, /reset-password, /shared, /admin/*)
│   ├── components/          # ItineraryTimeline, MapView, AIChatSidebar, BudgetSummary, StreamProgress, CreateTripModal...
│   └── lib/                 # API client, Trip mapper, Route utils, Types
├── database/                # Tài nguyên/khởi tạo CSDL PostgreSQL + pgvector
├── docs/                    # Tài liệu kỹ thuật hệ thống
├── docker-compose.yml       # Khởi chạy PostgreSQL 16 + pgvector
├── README.md
└── README.txt
```

---

## 4. Hướng dẫn cài đặt & chạy dự án

### Yêu cầu môi trường
- **Node.js** `>= 20.x` và `npm`
- **Docker Desktop** (hoặc PostgreSQL 16 đã bật extension `pgvector`)

### Bước 1: Khởi chạy Cơ sở dữ liệu (PostgreSQL + pgvector)
```bash
docker-compose up -d
```

### Bước 2: Cài đặt & chạy Backend
```bash
cd backend
npm install
cp .env.example .env
```
Mở `backend/.env` và cấu hình các biến cần thiết:
- `DATABASE_URL` — chuỗi kết nối PostgreSQL
- `JWT_SECRET` — khóa bí mật JWT
- `COLAB_LLM_URL` — endpoint vLLM (hoặc dùng `GEMINI_API_KEY`)
- `GEMINI_API_KEY` — dùng cho Embedding `pgvector` (và fallback)
- `VIETMAP_API_KEY` — định tuyến đường bộ
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` — gửi email OTP / đặt lại mật khẩu

Sau đó tạo Prisma Client, đẩy schema, seed dữ liệu và khởi chạy backend:
```bash
npm run prisma:generate
npx prisma migrate deploy
npm run seed
npm run dev
```
Backend mặc định chạy tại `http://localhost:4000`.

### Bước 3: Cài đặt & chạy Frontend
```bash
cd frontend
npm install
npm run dev
```
Truy cập ứng dụng tại `http://localhost:3000`.

---

## 5. Tài khoản mẫu & Lưu ý bảo mật
- Tài khoản quản trị được khởi tạo qua `npm run seed` (chi tiết trong `backend/src/scripts/seed.ts`).
- Không đưa file `.env` chứa khóa API thật lên Git hoặc vào gói nén chia sẻ.
