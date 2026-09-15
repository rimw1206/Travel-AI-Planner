# PoC: Gemini "Grounding with Google Maps" (nhánh phụ, chưa merge vào pipeline chính)

## Bối cảnh

Gemini có tool grounding riêng biệt với `googleSearch` grounding đang dùng cho
Price Verification: `Grounding with Google Maps`. Tool này lấy dữ liệu địa lý/vị trí
thực tế từ Google Maps (không phải giá cả) — có thể dùng kết hợp với Search grounding
cho các use case phức tạp hơn, và được hỗ trợ trên các model Gemini 3.x trở lên.

## Vì sao KHÔNG đưa vào pipeline chính ngay

- Kiến trúc hiện tại (`docs/architecture.md` mục 2, 4.5) đã chốt: giá lấy qua Gemini +
  `googleSearch` grounding, chỉ verify candidate đã chọn — thay đổi nguồn dữ liệu ở giai
  đoạn cuối đồ án là rủi ro không cần thiết.
- Maps grounding không phải nguồn giá — giá trị tiềm năng nằm ở dữ liệu vị trí/khoảng
  cách, tức là hướng cải thiện cho **Planning Engine** (geographic clustering,
  `clusterByDay`), không phải Price Verification.
- Cần đo thử: độ trễ, chi phí gọi thêm 1 tool, và Maps grounding có đang ở diện free
  tier hay không cho model đang dùng (`gemini-2.5-flash`) trước khi cân nhắc.

## Việc cần làm nếu muốn thử (nhánh `feature/maps-grounding-poc`)

1. Viết 1 hàm thử nghiệm riêng trong `backend/src/llm/mapsGroundingPoc.ts` (KHÔNG sửa
   `priceVerifier.ts`), gọi Gemini với `tools: [{ googleMaps: {} }]` (kiểm tra tên field
   chính xác theo SDK `@google/genai` phiên bản đang dùng — có thể khác theo thời điểm).
2. Input: danh sách địa điểm đã chọn trong `Preliminary Planning` (không phải toàn bộ
   Top-K).
3. So sánh: thời gian di chuyển ước lượng từ Maps grounding vs. heuristic tọa độ
   (haversine) hiện tại trong `planningEngine.ts`.
4. Chỉ merge vào `dev` nếu: (a) độ trễ/chi phí chấp nhận được, (b) cải thiện rõ ràng độ
   chính xác của `clusterByDay` so với heuristic hiện tại.
