# Plan — Trợ lý AI hỏi đáp về hiện vật & bài viết (RAG)

Ngày: 2026-12-21 · Nhánh: `feat/ai-assistant` · PR vào `dev`

## Mục tiêu

- Khách hỏi bằng ngôn ngữ tự nhiên về bảo tàng, hiện vật, bài viết; trợ lý trả lời **chỉ dựa trên nội dung
  đã công khai** và kèm link nguồn. Không có nội dung liên quan → nói "chưa có thông tin", không bịa.
- Quản trị viên tự chọn nhà cung cấp LLM: Google AI Studio, OpenRouter, OpenAI, Groq, DeepSeek, Ollama
  hoặc tùy chỉnh (base URL + API key + model). Không phụ thuộc một hãng.
- Đo lưu lượng: số câu hỏi, trạng thái, token, độ trễ, theo ngày/nhà cung cấp; xem lịch sử; **xuất CSV**.

## Kiến trúc

```
Khách ──POST /public/ai/ask──▶ AiAssistantService
                                 │ 1. kiểm tra bật/tắt + trần câu hỏi/ngày + rate limit IP (bucket `ai`)
                                 │ 2. embed câu hỏi (Gemini gemini-embedding-001, 768 chiều)
                                 │ 3. cosine top-k trên ai_content_chunks (cache trong RAM)
                                 │ 4. điểm cao nhất < ngưỡng → `no_context` (không gọi LLM, không tốn tiền)
                                 │ 5. gọi LLM qua adapter OpenAI-compatible của nhà cung cấp đang bật
                                 │ 6. ghi ai_questions (token, độ trễ, trạng thái, nguồn) — không lưu IP
                                 ▼
                              { answer, sources[], status }
```

- **Một adapter cho mọi nhà cung cấp**: tất cả đều có endpoint `POST {baseUrl}/chat/completions` kiểu OpenAI
  (Google: `https://generativelanguage.googleapis.com/v1beta/openai`). Preset chỉ điền sẵn base URL.
- **Embedding** dùng khóa Gemini trong `.env` (`AI_EMBEDDING_API_KEY`) — tách khỏi LLM trả lời để đổi
  nhà cung cấp LLM không phải lập lại chỉ mục.
- **Vector lưu `real[]`**, so cosine trong RAM: nội dung nhỏ (vài trăm đoạn), không cần pgvector
  (Supabase có, nhưng DB test local thì không). Khi > ~20k đoạn mới cần chuyển pgvector.
- **Lập chỉ mục**: hiện vật công khai (tên + mô tả + transcript, đa ngôn ngữ) và bài viết đã đăng
  (tiêu đề + đoạn trích + nội dung). Cắt đoạn ~1200 ký tự, băm SHA-256 → chỉ embed đoạn đổi.
  Chạy bằng nút trong admin và cron 04:00 hằng ngày.

## Dữ liệu (migration `1794800000000-CreateAiAssistant`)

| Bảng | Nội dung |
|---|---|
| `ai_providers` | tên, loại preset, base URL, model, API key **mã hóa AES-256-GCM** (`sealSecret`) + 4 ký tự cuối, temperature, max tokens, `is_active` (tối đa 1 bản ghi bật — unique index một phần) |
| `ai_settings` | một dòng (`id = 1`): bật/tắt, trần câu hỏi/ngày, top-k, ngưỡng điểm, lời dặn hệ thống thêm |
| `ai_content_chunks` | nguồn (exhibit/post), id nguồn, thứ tự đoạn, tiêu đề, URL, nội dung, `embedding real[]`, hash |
| `ai_questions` | câu hỏi, trả lời, nguồn (jsonb), trạng thái `answered/no_context/error/limited/disabled`, nhà cung cấp, model, token vào/ra, độ trễ, ngôn ngữ, phạm vi trang |

## API

- Công khai: `POST /public/ai/ask` `{ question ≤ 500 ký tự, locale, scope? {type, id} }`, `GET /public/ai/status`.
- Quản trị (quyền `apikey:read` để xem, `apikey:manage` để sửa — dùng lại quyền tích hợp/khóa API,
  không cần chạy seed RBAC trên DB chung):
  - `GET/POST/PATCH/DELETE /ai/providers`, `POST /ai/providers/:id/activate`, `POST /ai/providers/:id/test`
  - `GET/PATCH /ai/settings`, `GET /ai/index`, `POST /ai/index/rebuild`
  - `GET /ai/stats?days=30`, `GET /ai/questions` (phân trang, lọc trạng thái)
  - `GET /ai/questions/export.csv`, `GET /ai/stats/export.csv`
- API key không bao giờ trả về; chỉ `hasApiKey` + `apiKeyLast4`.

## Front-end

- Nút nổi "Hỏi trợ lý" ở trang khách → drawer chat; tự gắn phạm vi khi đang ở trang hiện vật/bài viết.
  Chuỗi giao diện `ui.ai.*` đủ 6 ngôn ngữ (seed).
- Trang admin **Trợ lý AI** (`/admin/ai-assistant`): Tổng quan (số liệu + biểu đồ theo ngày), Nhà cung cấp,
  Cài đặt & chỉ mục, Lịch sử câu hỏi; nút xuất CSV.

## Bảo mật & chi phí

- Rate limit IP bucket `ai` (mặc định 10/phút) + trần câu hỏi/ngày toàn hệ thống (mặc định 500).
- Câu hỏi giới hạn 500 ký tự, câu trả lời `max_tokens`; timeout 30s khi gọi nhà cung cấp.
- Prompt hệ thống ép trả lời chỉ từ ngữ cảnh, coi nội dung ngữ cảnh/câu hỏi là dữ liệu.
- Không lưu IP/định danh khách trong log câu hỏi. CSV chặn công thức (`guardFormula`).
- Base URL chỉ nhận http/https, do quản trị viên nhập.

## Kiểm thử

- Unit: chunking, cosine/top-k, prompt, adapter (fetch giả), service ask (no_context, limited, error).
- HTTP: validate DTO, quyền, CSV.
- Tích hợp: migration chạy/revert trên Postgres docker local; reindex + ask với client giả.
- E2E trình duyệt: hỏi từ trang khách, trang admin.

## Kết quả (2026-12-21)

- Back-end: module `modules/ai-assistant/` (4 bảng, migration `1794800000000`), 48 test (unit + HTTP + tích hợp
  Postgres local); migration chạy/revert/chạy lại sạch, không lệch schema.
- Front-end: nút "Hỏi trợ lý" + khung hỏi đáp (trích nguồn [n] bấm được), trang `/admin/ai-assistant` 4 tab,
  23 chuỗi `ui.ai.*` × 6 ngôn ngữ; 508 test vitest, lint/typecheck/build sạch.
- Chạy thật với Google AI Studio (`gemini-flash-lite-latest` + `gemini-embedding-001`): thử kết nối ~1.2s,
  lập chỉ mục 6 nguồn ~1s (lần 2 embed 0), trả lời ~0.9s/câu (~700 token), câu ngoài lề → `no_context`
  không gọi LLM, câu chèn lệnh bị từ chối và không kèm nguồn.
- E2E trình duyệt 14/14: trang khách (hỏi, nguồn, Esc, bấm nguồn, tiếng Anh, ẩn ở tour 3D, mobile) và admin
  (số liệu, nhà cung cấp + thử kết nối, preset, lập chỉ mục, chi tiết câu hỏi, tải CSV).
- Chỉnh sau E2E: chỉ trả nguồn được trích và đánh số lại; Esc đóng khung kể cả khi focus rời khung;
  biểu đồ dùng cùng đơn vị (câu hỏi / câu trả lời được).

## Việc còn lại sau merge

- Chạy migration `CreateAiAssistant` + `seed:translations` trên Supabase (cần người dùng đồng ý), đặt
  `AI_EMBEDDING_API_KEY` (và nên đặt `AI_SECRET_KEY` riêng) trên máy chủ, rồi vào CMS → Trợ lý AI: thêm nhà
  cung cấp → Lập chỉ mục ngay → bật trợ lý.
- Turnstile chống bot nếu bị lạm dụng; streaming câu trả lời.
