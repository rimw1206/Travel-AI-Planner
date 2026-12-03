================================================================================
TRAVEL AI PLANNER - TRO LY LAP KE HOACH DU LICH THONG MINH
================================================================================
De tai: Du an Cong nghe Thong tin
Truong Dai hoc Ton Duc Thang - Khoa Cong nghe Thong tin
Nhom thuc hien: Duong Chi Chung (52300011) - Vo Dat Hai (52300021)
Giang vien huong dan: ThS. Doan Xuan Thanh

--------------------------------------------------------------------------------
1. GIOI THIEU HE THONG
--------------------------------------------------------------------------------
Travel AI Planner la nen tang web ho tro lap ke hoach va quan ly lich trinh
du lich ca nhan hoa bang tieng Viet tu nhien. He thong ket hop mo hinh ngon
ngu lon (Qwen3-8B-AWQ qua vLLM / Gemini fallback) voi Nguyen ly The gioi dong
(Closed-World Assumption) va CSDL PostgreSQL + pgvector nham loai bo ao giac
dia diem, dam bao gia ca minh bach va cung duong di chuyen hop ly.

Cac tinh nang chinh:
- Nhap yeu cau tu nhien tieng Viet, hoi lam ro thong tin thieu (Clarification).
- Pipeline AI 6 buoc + lap lich song song cho chuyen di >= 3 ngay (SSE Stream).
- Tim kiem ngu nghia pgvector + Toi uu lo trinh Haversine & VietMap Routing API.
- Tro ly AI tinh chinh lich trinh 2 chieu voi The De Xuat xac nhan 2 buoc.
- Keo tha lich trinh, tim kiem full-text dia diem/thanh pho, kiem soat ngan sach.
- Cong dong chia se bai viet (Load More), binh luan phan cap, thong bao, danh gia.
- Xac thuc JWT, OTP Email, Quen/Dat lai/Doi mat khau, Dong bo chuyen di khach.
- Trang quan tri Admin Dashboard (nguoi dung, dia diem, bai viet, danh gia, cau hinh).

--------------------------------------------------------------------------------
2. CONG NGHE SU DUNG
--------------------------------------------------------------------------------
- Frontend : Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS 4, Leaflet
- Backend  : Node.js (>= 20 LTS), Express, TypeScript, Prisma ORM, Zod, Nodemailer
- Database : PostgreSQL 16 + extension pgvector (13 models, 14 thanh pho, 400+ POIs)
- AI & Map : Qwen3-8B-AWQ (vLLM + Cloudflare Tunnel), Gemini Embedding, VietMap API

--------------------------------------------------------------------------------
3. HUONG DAN CAI DAT VA CHAY DU AN
--------------------------------------------------------------------------------
Yeu cau: Node.js >= 20, npm, Docker Desktop (hoac PostgreSQL 16 + pgvector).

Buoc 1: Khoi chay PostgreSQL + pgvector
  docker-compose up -d

Buoc 2: Cai dat va chay Backend
  cd backend
  npm install
  copy .env.example .env
  (Dien DATABASE_URL, JWT_SECRET, COLAB_LLM_URL / GEMINI_API_KEY, VIETMAP_API_KEY, SMTP_* trong .env)
  npm run prisma:generate
  npx prisma migrate deploy
  npm run seed
  npm run dev
  -> Backend chay tai: http://localhost:4000

Buoc 3: Cai dat va chay Frontend
  cd frontend
  npm install
  npm run dev
  -> Frontend chay tai: http://localhost:3000

--------------------------------------------------------------------------------
4. LUU Y
--------------------------------------------------------------------------------
- Khong commit hoac chia se file .env chua API key / mat khau SMTP that.
- Hay cau hinh day du .env tu file mau backend/.env.example truoc khi chay.
================================================================================
