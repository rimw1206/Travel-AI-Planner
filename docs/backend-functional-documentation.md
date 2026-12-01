# Tài liệu chức năng và luồng hoạt động Backend

> Phạm vi: toàn bộ mã nguồn và cấu hình có chủ đích trong `backend/` tại thời điểm viết tài liệu. Không mô tả `node_modules/`, file bytecode Python, `package-lock.json` và các báo cáo `coordinate-audit*.json` vì chúng là dependency/đầu ra sinh tự động.

## 1. Tổng quan kiến trúc

Backend là Express + TypeScript, dùng Prisma kết nối PostgreSQL (có extension `vector`). API phục vụ bốn miền chính: quản lý địa điểm/lịch trình, lập lịch AI, bản đồ, và cộng đồng–quản trị. Luồng HTTP chung là:

```text
Client → Express app → Router → (auth/rate limit) → Controller
       → Service/Prisma/VietMap/Gemini/LLM → JSON hoặc SSE → Client
```

Luồng tạo lịch AI chi tiết hơn:

```text
Tin nhắn người dùng
  → Intent Agent (LLM + heuristic dự phòng)
  → Candidate Pool (PostgreSQL + semantic embedding)
  → Planner Agent (LLM tạo bản nháp)
  → Critic Agent (tùy chọn)
  → Repair Engine + kiểm tra giờ mở cửa/lịch
  → Route Optimizer (khoảng cách, thời gian)
  → Controller lưu Itinerary/Day/Item bằng Prisma
  → JSON hoặc SSE progress/done
```

Các biến môi trường cốt lõi: `DATABASE_URL`, `JWT_SECRET`, `PORT`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GOOGLE_PLACES_API_KEY`, `VIETMAP_API_KEY`; một số service LLM/Colab còn đọc URL cấu hình riêng. Thiếu `DATABASE_URL` làm tiến trình dừng khi nạp `env`; production bắt buộc có `JWT_SECRET`.

## 2. Điểm vào, cấu hình và hạ tầng

| File | Chức năng | Luồng hoạt động |
|---|---|---|
| `backend/package.json` | Khai báo dependency và lệnh vận hành. | `dev` chạy `tsx watch`; `build` biên dịch TypeScript; `start` chạy mã biên dịch. Các lệnh còn lại seed/import/benchmark/audit dữ liệu. |
| `backend/tsconfig.json` | Cấu hình TypeScript cho backend. | `tsc -p tsconfig.json` chuyển `src` sang `dist`, nơi `server.js` là entry production. |
| `backend/src/config/env.ts` | Nạp `.env`, ép kiểu cổng, kiểm tra secret bắt buộc và xuất object `env`. | Mọi module cần cấu hình import object này. `JWT_SECRET` dev có fallback kèm cảnh báo; production throw lỗi nếu thiếu. |
| `backend/src/server.ts` | Entry runtime. | Import `app`, lấy `env.port`, gọi `app.listen`; không chứa nghiệp vụ. |
| `backend/src/app.ts` | Lắp ráp Express. | Bật CORS, parser JSON/urlencoded 50 MB, mount `/health`, các router `/api/*`, static `/uploads`; middleware cuối đổi lỗi body quá lớn thành 413, các lỗi khác thành JSON 500/`err.status`. |
| `backend/src/db/prismaClient.ts` | PrismaClient singleton. | Tái sử dụng `global.__prisma` khi hot-reload để tránh mở nhiều pool kết nối; mọi controller/service truy cập DB qua `prisma`. |
| `backend/src/llm/geminiClient.ts` | Khởi tạo Google GenAI client mới và hằng model. | Đọc `env.gemini`, là client nền cho phần LLM dùng SDK `@google/genai`. |
| `backend/src/types/index.ts` | Kiểu dùng chung API/domain. | Định nghĩa cấu trúc địa điểm, itinerary và request/response được chia sẻ trong backend. |
| `backend/check.ts` | Tiện ích kiểm tra nhỏ ở thư mục gốc backend. | Script thủ công, không được server import. |
| `backend/sample.json` | Dữ liệu mẫu. | Dùng để minh họa/kiểm thử thủ công, không tham gia request runtime. |
| `backend/public/uploads/.gitkeep` | Giữ thư mục upload trong Git. | File upload thật được Multer ghi cạnh file này và được `app.ts` công khai qua `/uploads`. |

## 3. Bảo mật và middleware

| File | Chức năng và luồng |
|---|---|
| `src/middleware/auth.ts` | `signToken` cấp JWT đăng nhập 7 ngày; `signVerificationToken` cấp token xác thực email 24 giờ. `userFromRequest` đọc `Authorization: Bearer`, verify JWT và dựng `req.user`. `requireAuth`, `optionalAuth`, `requireVerifiedEmail`, `requireAdmin` lần lượt chặn/đính user theo chính sách; `requireVerifiedEmail` đọc lại DB để chống token cũ. `signGuestTripToken`/`verifyGuestTripToken` bảo vệ quyền sửa lịch guest trong 30 ngày qua header/body/query. |
| `src/middleware/rateLimit.ts` | Factory rate limit fixed-window trong bộ nhớ, key gồm prefix + IP + suffix tùy chọn (email). Vượt ngưỡng trả 429 và `Retry-After`; timer dọn bucket hết hạn. Phù hợp một instance, chưa chia sẻ trạng thái giữa nhiều server. |

## 4. Router và hợp đồng API

Router chỉ ánh xạ URL, middleware và controller; không thực hiện nghiệp vụ.

| File | Endpoint → handler | Bảo vệ |
|---|---|---|
| `routes/authRoutes.ts` | `POST register/login`; `GET me`; xác thực email OTP/link; quên/reset/đổi mật khẩu. | Login giới hạn 50/IP và 10/email/15 phút; register 10/IP; forgot 5/IP. `me`, gửi OTP, đổi mật khẩu cần đăng nhập. |
| `routes/userRoutes.ts` | `GET/PUT profile`, `PUT preferences`. | JWT bắt buộc. |
| `routes/destinationRoutes.ts` | `GET /`, `/nearby`, `/cities`, `/:idOrSlug`; `POST`, `PUT`, `DELETE` địa điểm. | Đọc công khai; ghi chỉ ADMIN. |
| `routes/mapRoutes.ts` | directions, geocode, reverse-geocode, autocomplete, distance/time matrix, travel-cost. | Công khai; controller proxy/tính toán từ VietMap. |
| `routes/plannerRoutes.ts` | `generate`, `stream`, `extract`, `status`, `chat`, `recommend`, `presets`, `compare-weights`. | Generate/stream/chat nhận user nếu có; các endpoint còn lại công khai. |
| `routes/tripRoutes.ts` | Danh sách, lấy/tạo/sửa/xóa lịch, claim guest, share, weights, status; `/shared/:slug` phải đứng trước `/:id`. | Đọc/tạo/sửa hỗ trợ guest có token; các thay đổi ownership/share/status/xóa cần JWT. |
| `routes/reviewRoutes.ts` | Đọc/tạo review địa điểm, vote hữu ích. | Đọc optional auth; tạo review cần email đã verify; vote cần JWT. |
| `routes/postRoutes.ts` | Feed, chi tiết, CRUD post, like, comment/reply và like comment. | Đọc optional auth; post/like cần JWT; viết comment cần email verify. Có hai URL tương thích cho like/xóa comment. |
| `routes/notificationRoutes.ts` | Liệt kê, đọc một/cả thông báo. | JWT bắt buộc. |
| `routes/uploadRoutes.ts` | Upload 1 ảnh `image` hoặc tối đa 8 `images`. | JWT trước Multer. |
| `routes/adminRoutes.ts` | Thống kê/trips, moderation review, quản lý user, system settings. | Tất cả qua `requireAdmin`. |

## 5. Controller theo từng file

| File | Chức năng, đầu vào và luồng xử lý |
|---|---|
| `controllers/authController.ts` | `register`: validate email/password, kiểm tra trùng, bcrypt hash, tạo User, ký JWT. `login`: tìm user, từ chối bị khóa/chưa có password/sai hash, trả token. `me` lấy hồ sơ từ DB. `sendVerifyOtp` tạo OTP có hạn và gọi email service; `verifyEmail` chấp nhận OTP hoặc signed link token, cập nhật cờ verify rồi trả JWT mới. `forgotPassword` trả phản hồi an toàn, phát token/link nếu email tồn tại; `resetPassword` verify token và hash mật khẩu mới; `changePassword` kiểm tra mật khẩu cũ rồi thay mới. Lỗi chuyển về error middleware. |
| `controllers/userController.ts` | `getProfile` truy vấn user, preference và thống kê liên quan. `updateProfile` chỉ sửa trường hồ sơ cho chính chủ. `updatePreferences` validate/ghép cấu hình trọng số, pace, interests vào JSON `User.preferences`; planner sẽ dùng các preference này làm default. |
| `controllers/placeController.ts` | Có `slugify`, `generateUniqueSlug`, `normalizeImages` để chuẩn hóa dữ liệu. `listPlaces` lọc/phân trang/sắp xếp theo query; `findNearbyPlaces` tính/lọc theo tọa độ; `getAvailableCities` distinct city; `getPlace` nhận id hoặc slug. Create/update dùng Zod, chuẩn hóa JSON/tags/images và slug; delete xóa địa điểm. |
| `controllers/mapController.ts` | Kiểm tra body/query rồi gọi VietMap cho directions, geocode, reverse, autocomplete, matrix. `travelTimeMatrix` dùng ma trận/ước lượng route; `travelCost` tính giá di chuyển theo phương tiện. Tách controller khỏi SDK để API map nhất quán. |
| `controllers/plannerController.ts` | `generate` kiểm tra message/city/days, đọc SystemSetting và User.preferences, gọi pipeline, tạo `Itinerary → ItineraryDay → ItineraryItem`, trả guest token nếu chưa login. `generateStream` làm cùng logic nhưng trả SSE: event progress, clarification, error, done. `extract` gọi Colab extractor. `status` kiểm tra LLM và đếm Place. `chat` kiểm quyền lịch, phân loại edit intent, preview → chờ xác nhận → apply edit; nếu không phải chỉnh sửa thì chat có context. `recommend`, `presets`, `compareWeights` phục vụ engine ranking. |
| `controllers/tripController.ts` | Hỗ trợ chủ sở hữu user và guest. `listTrips` trả public hoặc lịch của user; `getTrip` kiểm quyền; `createTrip` tạo lịch + ngày + item; `updateTrip` kiểm quyền bằng user/guest token rồi đồng bộ cấu trúc nested. Các handler weights/status/delete/share/claim thực hiện cập nhật hẹp, tạo slug share và chuyển guest trip sang user khi hợp lệ. |
| `controllers/reviewController.ts` | Chuyển Prisma row thành DTO có `votedByMe`. List chỉ review APPROVED; create validate rating/comment và tạo PENDING. Vote helpful dùng bảng unique `ReviewHelpful` để toggle/chống trùng và đồng bộ counter. Admin list theo trạng thái; admin đổi trạng thái rồi `syncPlaceRating` tính lại rating Place từ review được duyệt. |
| `controllers/postController.ts` | DTO/include tính `likedByMe`; list/get post công khai. Create post gắn user. Like post và comment dùng bảng unique để toggle, cập nhật counter, tạo Notification cho chủ bài/tác giả liên quan (trừ self-action). Comment hỗ trợ parent/reply, kiểm parent cùng post. Delete kiểm quyền chủ nội dung hoặc admin. |
| `controllers/notificationController.ts` | Lấy thông báo của `req.user`, include actor/post/comment, phân trang và đếm chưa đọc; đánh dấu một notification chỉ khi thuộc user; đánh dấu tất cả theo userId. |
| `controllers/uploadController.ts` | Cấu hình Multer disk storage trong `public/uploads`, đặt tên UUID, filter MIME ảnh và giới hạn file. `uploadImage`/`uploadImages` trả URL public; các lỗi Multer tiếp tục qua middleware lỗi chung. |
| `controllers/adminStatsController.ts` | Tổng hợp count User/Place/Trip/Review/Post và số liệu dashboard; `listTrips` lọc/phân trang toàn bộ lịch kèm chủ sở hữu/ngày/item. |
| `controllers/adminUserController.ts` | Chuẩn hóa DTO không lộ `passwordHash`; `listUsers` search/phân trang; `updateUser` đổi role hoặc khóa/mở khóa với validate đầu vào. |
| `controllers/adminSettingsController.ts` | `getSettings` lấy hoặc khởi tạo default; `updateSettings` validate các trường public/AI/ranking rồi lưu qua settings service. |

## 6. Service dùng ngoài và service nghiệp vụ

| File | Chức năng và luồng |
|---|---|
| `services/settingsService.ts` | Khai báo `DEFAULT_SETTINGS`; `getSystemSettings` đọc JSON `SystemSetting` và merge default để tương thích dữ liệu cũ; `saveSystemSettings` merge, validate mức cơ bản và upsert key setting. |
| `services/emailService.ts` | Tạo Nodemailer transporter khi đủ SMTP config. `sendVerificationEmail` gửi cả OTP và link có JWT; `sendResetPasswordEmail` gửi link reset. Nếu chưa cấu hình, các hàm xử lý theo trạng thái email service thay vì tự gửi. |
| `services/embeddingService.ts` | Khởi tạo Gemini embedding client khi có key; `formatPlaceForEmbedding` ghép trường mô tả Place; `generateEmbedding` retry/backoff và trả `null` nếu thất bại; batch tạo lần lượt có delay để tránh quota. |
| `services/llmService.ts` | Lớp gateway LLM: chuẩn hóa URL Colab, lọc prompt, nhận biết vLLM, lấy model, gọi endpoint vLLM/Gradio hoặc Gemini. `callLLM` chọn backend và fallback theo cấu hình; `callLLMForJSON` bóc code fence/repair JSON; `checkLLMStatus` báo liveness/cấu hình. Đây là lớp được Intent/Planner/Critic dùng, không phải HTTP route. |
| `services/colabExtractor.ts` | Gọi Gradio/Colab `/chat` để trích city/days/people/budget; parse/repair JSON và kiểm schema. Khi unavailable/JSON lỗi ném lỗi phân loại; khi không có model khả dụng dùng `heuristicExtract` để trả `is_complete`/câu hỏi làm rõ. |
| `services/vietmapService.ts` | Axios client VietMap. `getDirections` chuẩn hóa units/time và geometry; geocode có gọi detail nếu search thiếu tọa độ; reverse/autocomplete chuyển payload VietMap về DTO nội bộ; `distanceMatrix` lặp các cặp route có fallback null; `estimateTravelCost` dùng bảng giá/km. |
| `services/recommendationEngine.ts` | Engine không gọi LLM. Chuẩn hóa weights cost/food/shopping/entertainment, tính điểm Place theo giá, rating, category/tags, trả danh sách theo destination/restaurant/hotel và explanation/score. Được controller recommend/compare-weights gọi. |
| `services/plannerService.ts` | Adapter mỏng giữ interface planner cũ, chuyển request sang `generateTripPlan`; giúp phần gọi cũ không phụ thuộc trực tiếp các agent. |
| `services/geminiService.ts` | Client Gemini legacy độc lập: sinh itinerary/recommendation/chat/optimize qua prompt JSON, bóc markdown fence rồi parse JSON. Kiểm tra API key trong constructor; các API planner chính hiện đi qua `llmService` + pipeline thay vì class này. |
| `services/itineraryEditor.ts` | Module lớn cho chat chỉnh lịch. Parse search criteria; `retrievePlaces` kết hợp filter, semantic retrieval và sort; `classifyEditIntent` dùng LLM/heuristic xác định ADD/REMOVE/REPLACE/REOPTIMIZE_ROUTE/ADJUST_BUDGET; `formatItinerarySnapshot` làm context. `previewItineraryEdit` mô phỏng thay đổi, chọn địa điểm và cảnh báo; `applyItineraryEdit` kiểm mục tiêu, transaction sửa item/ngày/budget, reindex và tính lại cost. |

## 7. Pipeline Planner AI (`services/planner/`)

| File | Chức năng chi tiết |
|---|---|
| `planner/types.ts` | Hợp đồng toàn pipeline: `TripRequest`, `ExtractedIntent`, Place/Pool, slot/day template, activity, critic issue, result/stats; helper `textOf` trích text Place và `shuffle` tạo thứ tự không thiên lệch. |
| `planner/index.ts` | Public façade. `generateTripPlan` gọi orchestrator progress không callback. `chatWithContext` lấy tối đa 6 lượt chat/session, truy vấn itinerary và Place liên quan, xử lý câu hỏi giá/địa điểm, retrieval có criteria; nếu là query xếp hạng rõ ràng trả trực tiếp dữ liệu DB, còn lại prompt LLM với guardrail rồi lưu session history. `CityDataUnavailableError` báo city chưa có Place. |
| `planner/generateWithProgress.ts` | Orchestrator 6 bước: extract intent → build pool → run planner → optional critic → validate/repair → optimize route + schedule validation; đo thời gian từng bước và phát `ProgressStep`. Kết quả gom intent/pool/itinerary/metadata; callback lỗi không làm hỏng pipeline. |
| `planner/intentAgent.ts` | Intent extractor chủ lực. Thử LLM lấy basic intent, sau đó alias city, regex ngày/người/ngân sách/sở thích/bữa ăn/ràng buộc không gian, evidence và ambiguity. `validateAndHarmonizeIntent` đối chiếu bằng chứng trong message để tránh model bịa; `extractIntentFallback` dùng heuristic khi LLM lỗi/degraded. |
| `planner/intentResolver.ts` | Resolver tư vấn trước khi lập lịch: trích tất cả city/day/people, hợp nhất input cũ-mới, phát hiện nhiều lựa chọn/mâu thuẫn và tạo câu tư vấn/câu hỏi làm rõ. |
| `planner/cityProfiles.ts` | Kho tri thức nhịp điệu/đặc điểm thành phố, city alias và khung giờ; `normalizeCityKey`, `getCityProfile`, `formatCityRhythmForPrompt` giúp planner tránh lịch không hợp địa phương. |
| `planner/candidatePool.ts` | `buildPlacePool` truy vấn Place theo city/category/budget/preferences, có semantic search embedding, giải quyết anchor/must-visit, chia hotels/main dining/cafe/attractions; thêm score và hạn mức candidate. `buildDayTemplates` tạo slot sáng/trưa/chiều/tối theo số ngày/ý định. |
| `planner/poiEnricher.ts` | Suy luận feature Place từ name/tag/category và danh sách landmark đã xác minh; chuẩn hóa thành thông tin prompt để phân biệt trải nghiệm, giờ phù hợp, phù hợp slot. |
| `planner/plannerAgent.ts` | Đóng gói candidate đã partition cùng template/intent/city rhythm thành prompt; gọi LLM để tạo assignment các slot, yêu cầu chỉ chọn candidate có ID và có tự review JSON. |
| `planner/criticAgent.ts` | Khi bật `enableCritic`, gửi intent/pool/draft cho LLM review các lỗi như sai loại địa điểm, lặp, ngân sách/nhịp độ; parse danh sách issue có thể repair. |
| `planner/repairEngine.ts` | Hàng rào quyết định cuối không tin tuyệt đối LLM. Resolve ID/name candidate, kiểm semantic/slot/preference, thay mục sai bằng candidate phù hợp, lấp slot còn thiếu, sanitize note, tính chi phí và `unmetRequirements`; tổng hợp `stats/errors/constraintsSummary`. |
| `planner/scheduleValidator.ts` | Parse các dạng opening hours, đổi time ↔ phút, suy ra duration, kiểm mỗi activity có mở cửa/đủ thời gian/tính được travel buffer. Trả lỗi feasibility để metadata/UI hiển thị. |
| `planner/routeOptimizer.ts` | Haversine × road-circuity, ước tính phút, lập từng leg/day route và ma trận thời gian. Sắp thứ tự activity gần nhau nhưng giữ tương thích slot; `optimizeRoute` gắn tổng km/phút/cost route vào ngày. |

## 8. Session và dữ liệu

| File | Chức năng |
|---|---|
| `session/contextManager.ts` | Lưu session chat trong memory map: tạo/lấy session, patch state, append history và giới hạn lịch sử. Mất khi process restart, không thay thế persistence đa instance. |
| `prisma/schema.prisma` | Khai báo PostgreSQL: `User`, `Place`, `Itinerary/Day/Item`, `Review` + helpful vote, `Post` + like/comment/comment like, `Notification`, `SystemSetting`; enum category, role, moderation, edit intent, notification. Quan hệ cascade cho nội dung phụ thuộc; unique constraints chống like/vote trùng. |
| `prisma/migrations/migration_lock.toml` | Khóa provider migration Prisma. |
| `prisma/migrations/20261003141243_init/migration.sql` | Schema ban đầu: user/place/itinerary và dữ liệu lõi. |
| `prisma/migrations/20261008113000_auth_user/migration.sql` | Bổ sung trường xác thực người dùng. |
| `prisma/migrations/20261008114500_auth_community/migration.sql` | Thêm mô hình cộng đồng/auth liên quan. |
| `prisma/migrations/20261008140000_unique_interactions/migration.sql` | Unique constraints cho tương tác để toggle không trùng. |
| `prisma/migrations/20261017000000_itinerary_item_ui_fields/migration.sql` | Thêm title/description/category và field UI cho item. |
| `prisma/migrations/20261017120000_itinerary_share/migration.sql` | Thêm `isPublic`, `shareSlug` phục vụ link chia sẻ. |
| `prisma/migrations/20261029000000_post_images_system_setting/migration.sql` | Thêm ảnh post và bảng system settings. |
| `prisma/migrations/20261118212500_review_multiple_and_comment_likes/migration.sql` | Cho nhiều review/user/place và thêm like comment. |
| `prisma/migrations/20261123120000_add_place_embedding/migration.sql` | Thêm vector embedding cho Place/semantic retrieval. |
| `prisma/migrations/20261125090000_itinerary_item_coordinates/migration.sql` | Thêm latitude/longitude riêng cho item chỉnh tay. |

## 9. Scripts vận hành, dữ liệu seed và test

Các script chạy độc lập bằng `tsx` hoặc Python, không được request server tự gọi.

| File | Chức năng và luồng |
|---|---|
| `scripts/seed.ts` | Điều phối seed: dọn dữ liệu theo thứ tự quan hệ, tạo users, curated places, đọc CSV địa điểm, tạo trips và community; mapping category/tag/slug trước khi Prisma create. |
| `scripts/upsertPlaces.ts` | Phiên bản đồng bộ không phá hủy: upsert curated/CSV theo slug, phù hợp cập nhật kho địa điểm đang có. |
| `scripts/importPlacesFromCsv.ts` | Parse CSV và insert/upsert Place sau chuẩn hóa trường/city/category. |
| `scripts/importPlacesFromGoogle.ts` | Gọi Google Places text search cho query định sẵn, map kết quả vào schema Place để nạp dữ liệu. |
| `scripts/fetch_vietmap_places.py` | Crawler/ETL lớn cho VietMap theo city: search/detail/phân trang, retry, chuẩn hóa và xuất dữ liệu đầu vào seed. |
| `scripts/seedEmbeddings.ts` | Chọn Place chưa có embedding, format text, gọi embedding service rồi cập nhật vector PostgreSQL. |
| `scripts/auditPlaceCoordinates.ts` | Kiểm định tọa độ: search/detail VietMap, score tên/địa chỉ/city, so khoảng cách, retry rate-limit và ghi báo cáo JSON; không tự sửa DB. |
| `scripts/benchmarkLlm.ts` | Gửi request LLM lặp lại, đo latency/kết quả để so sánh backend model. |
| `scripts/delete-user.ts` | Tìm/xóa tài khoản theo input với thứ tự xử lý quan hệ cần thiết; là thao tác phá hủy, chỉ chạy chủ động. |
| `scripts/clear.ts` | Xóa dữ liệu dev theo thứ tự phụ thuộc để reset môi trường; là script phá hủy. |
| `scripts/check.ts`, `scripts/testDatabase.ts` | Smoke test kết nối Prisma/database. |
| `scripts/debug-planner-output.ts` | Chạy request planner và in output để debug cấu trúc. |
| `scripts/debug_vietmap_fields.py` | In/khảo sát field payload VietMap để cập nhật mapper. |
| `scripts/check_coords.py`, `scripts/check_one_place.py` | Kiểm tra thủ công tọa độ một/nhiều địa điểm bằng API/dữ liệu map. |
| `scripts/test-llm.ts`, `scripts/test-colab.ts` | Smoke test gateway LLM và extractor Colab. |
| `scripts/test-planner.ts` | Chạy end-to-end planner với case mẫu, in intent/pool/lịch. |
| `scripts/test-intent-benchmark.ts` | Benchmark nhiều câu intent so với expectation. |
| `scripts/test-clarification.ts` | Xác nhận behavior hỏi lại khi thiếu/mâu thuẫn thông tin. |
| `scripts/test-feature-reasoning.ts` | Test suy luận feature/semantic preference của POI. |
| `scripts/test-issues-verification.ts` | Test các lỗi planner đã từng phát hiện để chống regression. |
| `scripts/test-ab-comparison.ts` | Chạy các scenario A/B với cấu hình/prompt khác, so output/chỉ số. |
| `scripts/test-route-optimizer.ts` | Assertion cho Haversine, thứ tự route, matrix và ước lượng thời gian. |
| `scripts/test-schedule-validator.ts` | Assertion parse giờ mở cửa, time/duration và feasibility. |
| `scripts/test-settings.ts` | Test default/merge/upsert SystemSetting. |
| `scripts/test-user-prompt.ts`, `scripts/test-user-prompt-fixes.ts` | Regression test các câu người dùng thật và các bản sửa prompt/intent. |
| `scripts/seed/usersData.ts` | Fixture user seed. |
| `scripts/seed/placesData.ts` | Fixture địa điểm curated. |
| `scripts/seed/newCitiesPlacesData.ts` | Fixture địa điểm cho các thành phố mở rộng. |
| `scripts/seed/tripsData.ts` | Fixture itinerary/day/item. |
| `scripts/seed/communityData.ts` | Fixture post, review, comment và tương tác cộng đồng. |

## 10. Các luồng nghiệp vụ quan trọng

### 10.1 Đăng ký và xác thực email

```text
POST /api/auth/register
→ rate limit → hash password → User(isEmailVerified=false) → JWT
→ client gọi send-verify-otp
→ lưu OTP + expiry, gửi OTP/link email
→ POST/GET verify-email → verify OTP hoặc signed token
→ User.isEmailVerified=true → JWT mới
```

Review và comment đi qua `requireVerifiedEmail`; post/like chỉ cần `requireAuth`.

### 10.2 Tạo và chỉnh lịch guest

```text
POST /api/planner/generate (không JWT)
→ resolveOwner dùng user guest kỹ thuật
→ lưu itinerary → cấp x-guest-token gắn itineraryId
→ PUT /trips/:id hoặc chat edit gửi guest token
→ verifyGuestTripToken mới cho phép sửa
→ login + POST /trips/:id/claim chuyển owner sang User thật
```

### 10.3 Chỉnh lịch bằng chat an toàn

```text
POST /planner/chat (itineraryId, message)
→ kiểm quyền owner/admin/guest token
→ classifyEditIntent
→ previewItineraryEdit trả pendingAction + requiresConfirmation
→ client gửi confirmed=true
→ applyItineraryEdit transaction, reindex item/cost
→ trả itinerary mới
```

Không có `confirmed=true`, chatbot chỉ tư vấn hoặc trả preview; không tự ghi DB.

### 10.4 Community và notification

```text
Like/comment/reply → transaction tạo/toggle interaction unique
→ cập nhật counter → nếu actor ≠ owner tạo Notification
→ GET /notifications → PATCH read/read-all
```

### 10.5 AI Chat: bộ công cụ chỉnh sửa lịch và bản chất triển khai

AI Chat có một **bộ nhãn lệnh có cấu trúc** được mô tả trong prompt của `classifyEditIntent` tại `services/itineraryEditor.ts`:

| Nhãn `tool` | `action` backend tương ứng | Mục đích |
|---|---|---|
| `general_chat` | `NONE` | Tư vấn, giải thích hoặc tra cứu; không thay đổi dữ liệu. Có thể kèm `searchCriteria` để tìm Place. |
| `propose_add` | `ADD` | Đề xuất thêm địa điểm/hoạt động vào ngày hoặc khung giờ. |
| `propose_remove` | `REMOVE` | Đề xuất xóa item khỏi lịch. |
| `propose_replace` | `REPLACE` | Đề xuất thay item hiện có bằng Place phù hợp hơn. |
| `propose_reoptimize_route` | `REOPTIMIZE_ROUTE` | Đề xuất sắp lại các item để giảm di chuyển. |
| `propose_adjust_time` | `ADJUST_TIME` | Đề xuất đổi giờ/khung giờ của hoạt động. |
| `propose_adjust_budget` | `ADJUST_BUDGET` | Đề xuất đổi hạn mức ngân sách khi người dùng nêu rõ số mới. |
| `propose_adjust_people` | `ADJUST_PEOPLE` | Đề xuất đổi số người tham gia. |
| `propose_change_duration` | `ADJUST_DAYS` | Đề xuất tăng/giảm số ngày. |
| `propose_adjust_trip` | `ADJUST_PEOPLE_AND_DAYS` | Điều chỉnh đồng thời số người và số ngày. |

Đây **không phải native tool calling/function calling** của OpenAI, Gemini hay một agent framework. Model chỉ nhận prompt yêu cầu xuất JSON có field `tool`, `action`, target và `searchCriteria`; `callLLMForJSON` bóc/repair JSON rồi `classifyEditIntent` kiểm tra và map sang object `EditIntent` nội bộ.

Việc dùng tool diễn ra theo flow sau, với backend giữ quyền quyết định cuối:

```text
Tin nhắn → LLM trả JSON “tool” (prompt-based)
→ classifyEditIntent kiểm tra/chuẩn hóa
→ retrievePlaces + dữ liệu itinerary thực tế
→ previewItineraryEdit tạo pendingAction, chưa ghi DB
→ người dùng gửi confirmed=true
→ applyItineraryEdit thực thi nghiệp vụ deterministic bằng Prisma
```

Vì vậy LLM không trực tiếp gọi hàm, không có quyền DB và không tự sửa lịch. Các nhãn trên có thể được xem là **tool protocol tự xây dựng bằng prompt**. Nếu cần chuyển sang tool calling thật, cần khai báo JSON Schema/function declarations cho provider, để provider trả `tool_calls`/function call; server vẫn nên giữ bước preview, xác nhận và kiểm quyền như hiện tại.

## 11. Ghi chú vận hành

- Cần chạy `prisma generate` và migration trước khi server truy cập DB.
- Rate limit và session chat là in-memory: production nhiều instance cần Redis/shared store.
- Route/map và AI phụ thuộc API key/dịch vụ ngoài; endpoint status chỉ phản ánh khả năng kiểm tra tại thời điểm gọi.
- File upload được public trực tiếp; cần reverse proxy/object storage, quét file và chính sách retention nếu triển khai production.
