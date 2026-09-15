# Travel AI Planner — Kiến trúc & Kế hoạch triển khai (bản chốt)

## 1. Mục tiêu

Nền tảng du lịch thông minh cho phép người dùng lập kế hoạch, chỉnh sửa và quản lý
hành trình du lịch cá nhân hóa thông qua tương tác ngôn ngữ tự nhiên với AI, kết hợp
thao tác chỉnh sửa trực tiếp trên giao diện. LLM chỉ đảm nhiệm hiểu ngôn ngữ tự nhiên
và diễn giải kết quả; phần lõi thuật toán (xếp hạng, xếp lịch, kiểm tra ngân sách) do
nhóm tự xây dựng — giảm hallucination, dễ đo lường, dễ bảo vệ trước hội đồng.

## 2. Quyết định kiến trúc đã chốt

| Vấn đề | Đã cân nhắc | Quyết định cuối |
|---|---|---|
| Agent (LLM tự chọn tool) vs Pipeline cố định | Agent linh hoạt hơn nhưng khó kiểm soát, khó đo accuracy, tốn chi phí/độ trễ | **Pipeline cố định** — dễ kiểm soát, dễ đánh giá từng bước |
| LLM nào | Claude, GPT, Gemini | **Gemini API** (`gemini-2.5-flash`), dùng `responseSchema` cho structured output |
| Giá địa điểm: Google Places `priceRange` vs Gemini grounding | `priceRange` chính xác hơn nhưng thuộc field Enterprise SKU (~$35-40/1000 request), tốn phí ngay cả khi chỉ cần mỗi giá | **Không dùng `priceRange` của Google** (lý do chi phí, không phải hạn chế kỹ thuật) — dùng Gemini + Google Search grounding, có free tier rộng hơn cho Flash model. Đây là **hướng mở rộng sau này** nếu project có ngân sách vận hành, không phải việc cần làm ngay |
| Ground giá cho toàn bộ Top-K hay chỉ candidate đã chọn | Ground cả Top-K (20 candidate/loại) tốn quota vô ích vì chỉ 8-15 chỗ thực sự vào lịch trình | **Chỉ verify giá cho candidate đã lọt vào lịch trình sơ bộ** (Preliminary Planning), không ground toàn bộ Top-K — kể cả khi quét offline cả dataset cũng KHÔNG grounding (xem mục 4.3) |
| Auto-trim khi vượt ngân sách: theo score thấp nhất hay value-for-money | Chỉ theo score thấp nhất có thể bỏ nhầm hoạt động rẻ-điểm-thấp trước hoạt động đắt-điểm-cao-hơn-một-chút, trong khi bỏ hoạt động đắt mới thực sự giải quyết ngân sách | **Value-for-money = score / chi phí** — bỏ item có tỉ lệ này thấp nhất trước, bỏ qua item miễn phí (không giúp giảm chi phí) |
| Budget validation trước hay sau khi verify giá | Nếu áp budget trước khi verify, ngân sách tính trên giá cũ có thể sai lệch nhiều | **Verify giá TRƯỚC, budget validation SAU** — pipeline 2 lượt build (xem mục 4) |
| Database | PostgreSQL vs MongoDB | **PostgreSQL** — dữ liệu quan hệ rõ ràng (itinerary → days → items → places), hỗ trợ sẵn `pgvector` cho RAG giai đoạn 2 |
| Backend | Node.js vs Python | **Node.js + TypeScript + Express** — dùng chung ngôn ngữ với frontend Next.js, SDK Gemini hỗ trợ tốt |

## 3. Kiến trúc tổng thể

```
[Người dùng]
   -> [Frontend Next.js]
   -> [LLM #1 — Hiểu yêu cầu]              (Gemini, responseSchema JSON)
   -> [Session / Context Manager]           (lưu trạng thái hội thoại + lịch trình hiện tại)
   -> [Recommendation Engine] <-> [PostgreSQL]    (weighted scoring, chọn Top-K)
   -> [Preliminary Planning]                (chọn candidate thực sự dùng, CHƯA áp budget)
   -> [Price Verification]                  (CHỈ verify giá candidate đã chọn —
                                              Gemini + Google Search grounding)
   -> [Final Planning] <-> [PostgreSQL]     (tính lại chi phí + budget validation,
                                              tự cắt bớt hoạt động điểm thấp nếu vượt)
   -> [LLM #2 — Diễn giải & phản hồi]       (Gemini, chỉ diễn giải, không tự tính toán)
   -> hiển thị kết quả + tiếp tục hội thoại
```

### Chỉnh sửa lịch trình — 2 hình thức song song

- **UI-based**: sửa trực tiếp trên giao diện → cập nhật thẳng `ItineraryItem` → đồng bộ
  lại vào Session/Context Manager.
- **AI-based (NL)**: ra lệnh bằng ngôn ngữ tự nhiên → LLM #1 phân loại ý định
  (`ADD` / `REMOVE` / `REPLACE` / `REOPTIMIZE_ROUTE` / `ADJUST_BUDGET`) → route tới
  Recommendation Engine (nếu cần địa điểm mới) hoặc Planning Engine (nếu chỉ cần
  sắp xếp lại).

### Phân định vai trò AI

| Thành phần | Vai trò | Độ khó | Có dùng LLM? |
|---|---|---|---|
| LLM #1 | Hiểu yêu cầu, phân loại ý định chỉnh sửa | Thấp | Có |
| LLM #2 | Diễn giải kết quả bằng ngôn ngữ tự nhiên | Thấp | Có |
| Price Verification | Tra cứu giá thực tế cho candidate đã chọn | Thấp | Có (Gemini + Search grounding) |
| Recommendation Engine | Chấm điểm/xếp hạng có trọng số (weighted scoring) | Thấp – trung bình | Không |
| Planning Engine | Xếp lịch, gom cụm địa lý, heuristic giảm quãng đường, budget validation | Trung bình | Không |
| Session/Context Manager | Quản lý trạng thái hội thoại và lịch trình hiện tại | Thấp | Không |

## 4. Xử lý ngân sách (budget) — chi tiết

### 4.1. Vì sao không thể tính đơn giản

`priceLevel` (1-4, kiểu ký hiệu $-$$$$) chỉ cho biết mức giá tương đối, không phải số
tiền cụ thể — không thể trả lời "lịch trình này có vừa 5 triệu không". Cần giá thực tế
(VNĐ) để tính đúng.

### 4.2. Model dữ liệu

```prisma
model Place {
  ...
  priceLevel     Int?          // 1-4, dùng lọc thô ban đầu / fallback
  avgPriceVnd    Int?          // giá thực tế: vé/bữa ăn theo lượt (ATTRACTION/RESTAURANT/
                                // ACTIVITY), giá phòng/đêm (HOTEL)
  priceSource    PriceSource?  // GOOGLE_PLACES | GROUNDED_SEARCH | ESTIMATED_LLM | MANUAL
  priceUpdatedAt DateTime?
}
```

### 4.3. Recommendation Engine — chấm điểm theo ngân sách

Ngân sách tổng được phân bổ theo tỉ lệ kinh nghiệm cho từng hạng mục, không chia đều:

```
Lưu trú (HOTEL)     ~40%
Ăn uống (RESTAURANT) ~30%
Tham quan (ATTRACTION) ~15%
Hoạt động (ACTIVITY)   ~15%
```

Từ đó suy ra "mức giá hợp lý cho 1 lượt" của từng loại để chấm điểm ứng viên — nếu có
`avgPriceVnd` thì so giá thật, nếu chưa có thì fallback so `priceLevel`.

### 4.4. Planning Engine — tính tổng chi phí thật

```
tổng chi phí = Σ(giá vé × số người) + Σ(giá bữa ăn × số người) + (giá phòng/đêm × số đêm)
```

Số đêm = `days - 1` (tính đúng kiểu "3 ngày 2 đêm", không lấy `days` như hotel).

### 4.5. Pipeline 2 lượt build (quan trọng)

```
Lượt 1 — Preliminary Planning (budget = undefined, bỏ qua trim)
   CHỈ dùng: ranking score, category, geographic clustering, ràng buộc thời gian
   KHÔNG dùng avgPriceVnd để loại candidate
   ↓
extractSelectedPlaceIds() → chỉ lấy ID candidate THỰC SỰ lọt vào lịch trình
   ↓
verifySelectedPlaces() → verify giá CHỈ cho candidate đã chọn (Gemini + Search grounding)
   ↓
Lượt 2 — Final Planning (budget thật, áp trim theo value-for-money nếu cần)
```

Vì `clusterByDay` chỉ dựa vào thứ hạng có sẵn từ Recommendation Engine (không đọc
`avgPriceVnd`), tập candidate ở Preliminary Planning được **giữ nguyên không đổi**
cho tới khi verify giá xong — 2 lượt build chọn cùng một tập candidate ban đầu. Sau
Final Planning mới có thể loại bớt candidate vì lý do ngân sách (xem mục 4.6).

### 4.6. Tự động cắt bớt khi vượt ngân sách — theo "value for money"

Nếu chỉ cắt theo score thấp nhất, có thể bỏ nhầm 1 hoạt động rẻ (giá 100k, score 70)
trước 1 hoạt động đắt hơn 20 lần (giá 2 triệu, score 65) chỉ vì điểm nhỉnh hơn — trong
khi bỏ hoạt động đắt mới thực sự giải quyết được ngân sách. Vì vậy dùng:

```
valueForMoney = weightedScore / estimatedCostVnd   (thấp hơn → bỏ trước)
```

Nếu tổng chi phí (đã verify) vượt ngân sách: hệ thống lần lượt bỏ hoạt động/địa điểm
tham quan có `valueForMoney` **thấp nhất** — giữ nguyên khách sạn, bữa ăn (nhu cầu
thiết yếu), item miễn phí (loại chúng không giúp giảm chi phí nên bị bỏ qua khỏi danh
sách xét), và tối thiểu 1 hoạt động/ngày — cho đến khi vừa ngân sách.

### 4.7. Kết quả trả về

```json
{
  "hotel": { "name": "...", "nights": 2, "estimatedCostVnd": 1600000 },
  "days": [ { "dayIndex": 1, "items": [...], "estimatedCostVnd": 850000 } ],
  "budgetSummary": {
    "totalBudgetVnd": 5000000,
    "estimatedTotalCostVnd": 4820000,
    "isOverBudget": false,
    "overBudgetByVnd": 0
  }
}
```

LLM #2 diễn giải rõ nếu vượt ngân sách, vượt bao nhiêu, và gợi ý bớt hoạt động hoặc
tăng ngân sách.

## 5. Nạp dữ liệu địa điểm

Ba cách, có thể kết hợp:

1. **CSV thủ công** (`database/places-template.csv`) — tự thu thập/khảo sát, khớp cột
   với model `Place`. Chạy `npm run import:places -- ../database/places-template.csv`.
2. **Google Places API (Legacy Text Search)** — lấy metadata + `price_level` (không lấy
   `priceRange` vì thuộc SKU Enterprise, tốn phí). Chạy `npm run import:google -- "<từ khóa>" "<thành phố>" <CATEGORY>`.
3. **Ước lượng giá ban đầu bằng Gemini (offline, KHÔNG grounding)** — thay cho nhập
   tay, dùng để quét nhanh cả dataset lớn làm baseline cho Recommendation Engine
   lọc/xếp hạng. Chạy `npm run estimate:prices`. Ghi `priceSource = ESTIMATED_LLM`.

   **Quan trọng — tách biệt rõ 2 tầng, không nhầm lẫn:**
   - **Offline** (`llm/priceEstimator.ts`, dùng bởi `estimate:prices`): Gemini chỉ
     đoán từ kiến thức có sẵn, **không bật Google Search grounding** — rẻ, nhanh,
     quét được cả dataset. Kết quả chỉ là baseline, không đủ tin cậy để tính ngân sách.
   - **Runtime** (`llm/priceVerifier.ts`, dùng bởi `priceVerificationService`): CHỈ
     chạy cho candidate **đã thực sự lọt vào lịch trình sơ bộ** (Preliminary
     Planning) — có bật Google Search grounding để lấy giá thực tế, ghi
     `priceSource = GROUNDED_SEARCH`. Nếu candidate đó trước đó chỉ có
     `ESTIMATED_LLM`, sẽ được verify lại và nâng cấp lên `GROUNDED_SEARCH`.

   Không bao giờ chạy grounding cho toàn bộ dataset — kiến trúc đã chốt là chỉ ground
   candidate thực sự cần dùng cho 1 lịch trình cụ thể.

## 6. Stack

| Thành phần | Công nghệ |
|---|---|
| Backend | Node.js + TypeScript + Express |
| ORM / DB | Prisma + PostgreSQL (+ pgvector dự phòng RAG giai đoạn 2) |
| Frontend | Next.js (React + TypeScript) |
| LLM | Gemini API (`gemini-2.5-flash`) qua `@google/genai`, `responseSchema` cho structured output, tool `googleSearch` cho grounding |
| Metadata địa điểm | Google Places API (Legacy Text Search — chỉ lấy field rẻ) |

## 7. Cấu trúc project & Git

```
travel-ai-planner/
├── backend/
│   ├── prisma/schema.prisma        # User, Place, Itinerary, ItineraryDay, ItineraryItem, Review, Post
│   └── src/
│       ├── config/                 # đọc biến môi trường
│       ├── db/prismaClient.ts      # Prisma client dùng chung
│       ├── llm/                    # requestExtractor, intentClassifier, responseExplainer, priceVerifier
│       ├── services/               # recommendationEngine, planningEngine, priceVerificationService
│       ├── session/contextManager.ts
│       ├── controllers/ + routes/
│       └── scripts/                # importPlacesFromCsv, importPlacesFromGoogle, estimatePricesWithGemini
├── frontend/                       # Next.js App Router, gọi API qua lib/api.ts
├── database/                       # seed.ts, places-template.csv
├── docs/architecture.md
├── docker-compose.yml              # PostgreSQL + pgvector
└── README.md
```

**Git**: `main` (ổn định, demo) / `dev` (tích hợp chung) / `feature/<tên>` (mỗi module 1
nhánh). Commit message theo `feat:` / `fix:` / `docs:` / `chore:`.

## 8. Hướng mở rộng (sau đồ án)

- Tích hợp RAG với dữ liệu cộng đồng (bài viết, đánh giá) — dùng `pgvector` đã có sẵn.
- Cache/freshness cho `priceUpdatedAt` (ví dụ verify lại nếu quá 30 ngày).
- Nếu project có ngân sách vận hành: cân nhắc bật `priceRange` của Google Places (New)
  có chọn lọc cho nhà hàng — nơi Google có dữ liệu tốt nhất.
- Tích hợp API đặt vé máy bay, khách sạn, tour thực tế từ đối tác thứ ba.
- Đa ngôn ngữ, mở rộng dữ liệu ra nhiều tỉnh/thành, quốc gia khác.
