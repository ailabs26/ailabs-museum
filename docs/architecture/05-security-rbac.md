# 05 — Bảo mật & RBAC

## 5.1 Xác thực (Authentication) — JWT access + refresh

- **Access token** (JWT, ngắn hạn ~15 phút): mang `sub` (userId), `roles`, `permissions` và `sid`
  (id **phiên** = `family_id` của refresh token đã phát hành nó).
- **Refresh token** (dài hạn ~7 ngày, bảng `refresh_sessions`, chỉ lưu SHA-256): xoay vòng mỗi lần refresh,
  phát hiện token cũ bị tái dùng → thu hồi cả chuỗi (family). Lưu qua **httpOnly cookie** `SameSite=Lax`.
- **Phiên (session) = một family** = một thiết bị/trình duyệt. Một tài khoản đăng nhập được nhiều thiết bị.
- Endpoint: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`,
  `POST /auth/change-password`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`,
  `POST /auth/sessions/revoke-others`, `POST /auth/logout-all` (chi tiết: [06 — API](06-api-contract.md)).
- Nhiều tab refresh đồng thời: khóa mềm (single-flight) ở FE `http-client` để tránh đăng xuất nhầm.
- **Client native (app mobile):** gửi header `X-Client: mobile` → `login`, `login/2fa`, `refresh` trả `refreshToken`
  trong body (không set cookie); `refresh`/`logout` nhận `{ refreshToken }` trong body và bỏ qua cookie. App lưu token
  bằng secure storage của thiết bị. Thiếu header thì body bị bỏ qua, trình duyệt luôn đi đường cookie. CORS chỉ cho
  origin front-end (không chặn riêng header này vì không đặt `allowedHeaders`); nhánh native không đọc cookie nên
  không đổi được refresh cookie HttpOnly lấy token trong body; xoay vòng, reuse-detection,
  rate limit và audit giữ nguyên như web.

```mermaid
sequenceDiagram
    participant U as Admin UI
    participant A as AuthController
    participant S as AuthService
    participant DB as DB (users, refresh_sessions)

    U->>A: POST /auth/login (email, password)
    A->>S: validate
    S->>DB: tìm user + so khớp passwordHash (argon2/bcrypt)
    DB-->>S: user + roles + permissions
    S-->>A: accessToken(sid) + refreshToken(rotate)
    A-->>U: 200 { accessToken } + set httpOnly cookie(refresh)
    Note over U,A: access hết hạn
    U->>A: POST /auth/refresh (cookie)
    A->>S: verify + xoay vòng token
    S->>DB: revoke token cũ, lưu token mới
    S-->>U: accessToken mới
```

### 5.1.1 Thu hồi phiên có hiệu lực ngay — `ActiveSessionGuard`

Access JWT không tra DB, nên nếu chỉ thu hồi refresh token thì thiết bị cũ vẫn dùng được tới hết TTL.
`ActiveSessionGuard` (APP_GUARD, chạy sau `JwtAuthGuard`) kiểm family `sid` còn token chưa thu hồi và chưa hết hạn
(1 truy vấn `EXISTS` theo index partial `IDX_refresh_sessions_family_live`). Hết sống hoặc token không có `sid` → **401**;
FE thử refresh, thất bại thì về trang đăng nhập.

Các sự kiện thu hồi **mọi phiên** của một tài khoản (trong cùng transaction, khóa advisory theo user để token đang
xoay vòng song song cũng bị thu hồi):

| Sự kiện | Phiên bị thu hồi |
|---|---|
| Admin đặt lại mật khẩu / khóa / xóa (mềm) tài khoản | tất cả |
| Người dùng tự đổi mật khẩu | tất cả **trừ** phiên hiện tại |
| "Đăng xuất các thiết bị khác" | tất cả trừ phiên hiện tại |
| "Đăng xuất tất cả" | tất cả |
| Đăng xuất / đăng xuất 1 thiết bị | family đó |

Đăng nhập phát hành refresh dưới khóa user (shared) và đọc lại user: nếu Admin vừa đổi mật khẩu/khóa trong lúc so
bcrypt thì không cấp phiên bằng mật khẩu cũ.

### 5.1.2 Chống dò mật khẩu (NFR-57)

`AuthRateLimiter` (cửa sổ trượt trong bộ nhớ, module auth) → **429** + `Retry-After`:

| Endpoint | Giới hạn | Mục đích |
|---|---|---|
| `POST /auth/login` | **20 request/phút/IP** + **5 lần sai/15 phút/email** (tính cả sai mật khẩu hiện tại khi tự đổi mật khẩu) | chống dò mật khẩu |
| `POST /auth/refresh` (mọi request) | **300/phút/IP** (`REFRESH_RATE_LIMIT_PER_IP`) | trần chống flood, kiểm trước khi chạm DB |
| `POST /auth/refresh` có cookie khớp phiên | **30/phút/phiên** (`REFRESH_RATE_LIMIT_PER_SESSION`) | đếm theo family refresh token |
| `POST /auth/refresh` không có / sai cookie | **20/phút/IP** (`REFRESH_RATE_LIMIT_INVALID_PER_IP`) | chống dò refresh token |

Refresh **tách khỏi login** (issue #126): front-end giữ access token trong bộ nhớ nên mỗi lần tải lại trang tốn một
refresh; nếu chung bộ đếm IP với login, nhân viên ngồi chung IP văn phòng sẽ bị văng phiên. Bị chặn ghi audit
`auth.login_blocked` / `auth.refresh_blocked` một lần mỗi cửa sổ cho mỗi khóa.
Refresh bằng token **đã xoay vòng** (reuse-detection) thu hồi cả family và ghi `auth.refresh_reuse_detected`; token chỉ
bị thu hồi (đăng xuất, đăng xuất từ xa) hoặc hết hạn thì trả 401 như nhau nhưng không ghi, để tránh báo động giả.
Ân hạn 10 giây (issue #141): token vừa xoay vòng bị gửi lại trong 10 giây sau `used_at` trả 401 nhưng **không** thu hồi
family, không ghi audit và không xóa cookie (cookie trình duyệt lúc đó là token mới của tab khác). Không cấp token nào nên
kẻ gian replay trong khoảng này cũng không vào được; quá 10 giây thì reuse-detection như cũ. Front-end gửi refresh trong
Web Lock `aura-auth-refresh` để các tab xếp hàng, nên bình thường không chạm tới ân hạn.
Front-end (issue #128) chỉ kết thúc phiên khi refresh trả **401**; 429 / 5xx / mất mạng giữ phiên (refresh cookie còn) —
đang dùng thì request báo lỗi và lần sau refresh lại; khi tải lại trang thì hiện "Chưa khôi phục được phiên" kèm số giây
chờ (`Retry-After`, đã mở qua CORS `exposedHeaders`) và nút Thử lại / Đăng nhập lại.
Một instance là đủ; scale ngang cần store dùng chung (Redis). Sau reverse proxy phải đặt `TRUST_PROXY` (mục 5.5).

### 5.1.2b Xác thực 2 lớp (2FA, TOTP) — tùy chọn

Chuẩn **TOTP (RFC 6238)**: SHA1, 6 số, chu kỳ 30 giây. Dùng được với Google Authenticator, Microsoft Authenticator,
Authy, 1Password… Mỗi người tự bật trong **Cài đặt → Xác thực 2 lớp**; không ép buộc ai.

- **Bật:** `POST /auth/2fa/setup` tạo secret mới (lưu dạng *chờ*), trả QR + khóa nhập tay. `POST /auth/2fa/enable { code }`
  xác nhận bằng mã đầu tiên → bật, trả **10 mã khôi phục** dùng một lần (chỉ hiện lúc này), đăng xuất thiết bị khác.
- **Đăng nhập 2 bước:**
  - `POST /auth/login` đúng mật khẩu mà tài khoản đã bật 2FA thì **chưa cấp phiên**, chỉ trả `{ mfaRequired, mfaToken }`.
    `mfaToken` là JWT 5 phút, `purpose: 'mfa'`, mang dấu vân tay `passwordHash` nên đổi mật khẩu giữa chừng thì token mất
    hiệu lực.
  - `POST /auth/login/2fa { mfaToken, code | recoveryCode }` mới cấp phiên.
- **Chống dò / dùng lại:**
  - Sai mã 5 lần / 15 phút / tài khoản → 429.
  - Mỗi bước 30 giây chỉ dùng được một lần: UPDATE có điều kiện `totp_last_step < step`, đúng cả khi hai request song song.
  - Cho lệch ±1 bước (±30 giây) vì đồng hồ điện thoại.
  - Mã khôi phục chỉ lưu SHA-256, dùng xong đánh dấu `used_at`.
- **Lưu trữ:** secret mã hóa **AES-256-GCM** bằng `TOTP_ENCRYPTION_KEY` (bắt buộc ở production, ≥ 32 ký tự, không dùng khóa
  mẫu). Các cột `totp_secret_enc`, `totp_pending_enc`, `totp_last_step` để `select: false`. **Đổi khóa thì mọi người phải
  bật lại 2FA.**
- **Tắt** (`POST /auth/2fa/disable`: mật khẩu + mã) và **tạo lại mã khôi phục** (`POST /auth/2fa/recovery-codes`). Bật/tắt
  đều đăng xuất thiết bị khác.
- **Mất điện thoại:** đăng nhập bằng một mã khôi phục, hoặc Admin (`user:update`) tắt hộ qua `POST /users/:id/2fa/reset`
  (audit `user.2fa_reset`, thu hồi mọi phiên của người đó).

### 5.1.3 API key cho đối tác (cổng `/partner/v1`)

Đối tác không đăng nhập; họ gọi `/api/partner/v1/*` kèm header `X-API-Key`. Route đối tác là `@Public()` (bỏ qua
guard JWT của admin), chốt chặn là `PartnerApiKeyGuard`, chạy theo thứ tự:

1. **Xác thực:** băm SHA-256 khóa (`ak_live_…`) rồi tra `key_hash`; chỉ nhận key `active`, chưa xóa, chưa hết hạn → sai/thu hồi/hết hạn/xóa: **401** (hiệu lực ngay).
2. **Rate limit theo key:** `rate_limit_per_minute` (mặc định 60, 1–10000), cửa sổ trượt trong bộ nhớ → **429** + `Retry-After`; mọi response có `X-RateLimit-Limit`, `X-RateLimit-Remaining`.
3. **Scope của route** (`@PartnerScope`): thiếu → **403**. `public:read` bao trùm `rooms:read`, `exhibits:read`, `media:read`, `tour:embed` (không gồm `analytics:read`).
4. Cập nhật `last_used_at` (tối đa mỗi phút một lần/key).

Khóa thô chỉ hiện một lần khi tạo; DB chỉ lưu hash. Quản lý key (tạo/thu hồi/xóa mềm) cần `apikey:read`/`apikey:manage`.
Một instance là đủ cho bộ đếm; scale ngang cần store dùng chung (Redis).

## 5.2 Phân quyền (Authorization) — RBAC theo action

**Permission = `resource:action`.** Role gom nhiều permission. User gán nhiều role.
Guard đọc `@Permissions(...)` trên route và đối chiếu với quyền của user.

> **Không có phân quyền theo phòng (scope phòng).** `requirements.md` chỉ yêu cầu RBAC theo permission (FR-99, NFR-55);
> mọi permission áp dụng cho **tất cả** phòng — vd Editor có `exhibit:update` sửa được hiện vật ở mọi phòng.
> Giới hạn quyền theo từng phòng nằm ngoài phạm vi MVP.

```ts
@Post(':id/publish')
@Permissions('revision:publish')
publish(@Param('id') id: string, @CurrentUser() user: AuthUser) { ... }
```

### Danh mục role mặc định

Role là **xóa mềm** (`is_deleted`). Không xóa được vai trò `admin` và vai trò đang gán cho tài khoản chưa xóa;
editor/moderator chỉ là vai trò có sẵn, xóa được khi không ai dùng. Mã vai trò chỉ duy nhất trong các vai trò chưa xóa.
Vai trò đã xóa **không cấp quyền nào** (kể cả qua liên kết cũ của tài khoản đã xóa); khôi phục tài khoản bỏ các liên kết đó,
khôi phục vai trò bị chặn khi mã đã thuộc vai trò khác.
Tài khoản có vai trò `admin` không xóa được (phải bỏ vai trò trước); không khóa/bỏ vai trò Admin hoạt động cuối cùng.

| Role | Quyền chính |
|---|---|
| **admin** | đủ 39 quyền; riêng admin mới có `user:*`, `role:*`, `translation:*`, `apikey:*`, `post:delete` |
| **moderator** | `room:read`, `exhibit:read`, `revision:publish/reject/hide`, `report:read/resolve`, `audit:read`, `permission:read`, `post:read/publish/reject`, `comment:moderate` |
| **editor** | `room:*`, `exhibit:read/create/update`, `revision:create/submit`, `media:upload/attach`, `post:read/create/update/submit` |

### Ma trận phân quyền (trích)

| Permission \ Role | admin | moderator | editor |
|---|:---:|:---:|:---:|
| `user:create` / `user:update` / `role:assign` | ✅ | ❌ | ❌ |
| `permission:read` | ✅ | ✅ | ❌ |
| `room:create` / `room:update` / `room:delete` | ✅ | ❌ | ✅ |
| `exhibit:create` / `exhibit:update` | ✅ | ❌ | ✅ |
| `revision:submit` | ✅ | ❌ | ✅ |
| `revision:publish` / `revision:reject` / `revision:hide` | ✅ | ✅ | ❌ |
| `media:upload` / `media:attach` | ✅ | ❌ | ✅ |
| `report:read` / `report:resolve` | ✅ | ✅ | ❌ |
| `audit:read` | ✅ | ✅(ro) | ❌ |
| `post:read` | ✅ | ✅ | ✅ |
| `post:create` / `post:update` / `post:submit` | ✅ | ❌ | ✅ |
| `post:publish` / `post:reject` | ✅ | ✅ | ❌ |
| `post:delete` | ✅ | ❌ | ❌ |
| `comment:moderate` | ✅ | ✅ | ❌ |
| `translation:read` / `translation:manage` | ✅ | ❌ | ❌ |
| `apikey:read` / `apikey:manage` (cả Trợ lý AI) | ✅ | ❌ | ❌ |

> UI dùng `RequirePermission` để ẩn nút; **BE guard mới là chốt chặn thật** (UI chỉ hỗ trợ UX).

## 5.3 Luồng kiểm quyền trên 1 endpoint

Thiếu quyền RBAC được biểu diễn bằng `PermissionDeniedException`. Filter toàn cục ghi
`access.denied` vào `audit_logs` với actor, request ID và JSON trong `reason` gồm method,
route pattern, quyền yêu cầu/quyền thiếu. `resourceType=access`; `resourceId` là UUID của
sự kiện, không đại diện một bản ghi nội dung. Không lưu token/cookie/body/query.
Nếu ghi audit thất bại, ghi cảnh báo theo request ID và vẫn trả 403. Lỗi 401 hoặc
403 do Origin của refresh/logout không thuộc loại sự kiện này.

Thứ tự `APP_GUARD`: **JwtAuthGuard → ActiveSessionGuard → PermissionsGuard** (route `@Public()` bỏ qua cả ba).

```mermaid
flowchart LR
    req[Request + Bearer] --> jwt{JwtAuthGuard<br/>token hợp lệ?}
    jwt -- Không --> e401[401 Unauthorized]
    jwt -- Có --> sess{ActiveSessionGuard<br/>phiên sid còn sống?}
    sess -- Không --> e401
    sess -- Có --> perm{PermissionsGuard<br/>có 'resource:action'?}
    perm -- Không --> e403[403 Forbidden + audit]
    perm -- Có --> ok[Controller xử lý]
```

## 5.4 Bảo mật upload (media pipeline)

| Rủi ro | Biện pháp |
|---|---|
| MIME giả mạo | kiểm **magic bytes** thực tế, không tin `Content-Type` |
| SVG XSS | **cấm SVG** cho media hiện vật, hoặc sanitize; ưu tiên PNG/JPEG/WebP |
| GLB chứa script độc | parse/validate cấu trúc GLB, giới hạn kích thước, tải trong sandbox FE |
| File quá lớn | giới hạn: GLB 10 MB, ảnh 2 MB, audio MP3 10 MB, phụ đề VTT 1 MB |
| Lọt file độc | **quarantine** → chỉ `ready` mới được gắn/hiển thị |

## 5.5 Bảo mật chung

- Header bảo mật: `helmet` cho mọi response của API, kể cả lỗi và Swagger (`common/security/security-headers.ts`). CORP đặt
  `cross-origin` vì front-end và API có thể khác site; file media tự đặt CSP/CORP chặt hơn ở `MediaDeliveryController`.
- Mật khẩu: hash **bcrypt** (`BCRYPT_ROUNDS`, mặc định 12), không log plaintext.
- Chính sách độ mạnh (`common/security/password-policy.ts`, theo hướng NIST SP 800-63B), áp dụng khi **đặt** mật khẩu
  (Admin tạo hoặc đặt lại, người dùng tự đổi). Mật khẩu cũ yếu vẫn đăng nhập được. Seed không qua chính sách.
  - Tối thiểu **10 ký tự**, tối đa **72 byte UTF-8**: bcrypt bỏ qua phần sau 72 byte, nên dài hơn thì từ chối thay vì cắt âm thầm.
  - Có cả chữ và số. **Không** ép ký tự đặc biệt, **không** bắt đổi định kỳ.
  - Không phổ biến: phần chữ còn lại sau khi bỏ số/ký tự (vd "Password2024!" → "password") không được nằm trong danh sách
    từ gốc phổ biến, không phải chuỗi bàn phím/dãy quen thuộc, và không chỉ là một ký tự lặp lại.
  - Không chứa phần trước `@` của email hay một từ trong tên hiển thị (bỏ dấu, chỉ xét từ ≥ 3 ký tự).
  - Vi phạm → 400 với `errors[].code` thuộc `password_too_short`, `password_too_long`, `password_needs_letter_and_digit`,
    `password_common`, `password_personal`. FE (`helpers/passwordPolicy.ts` + `PasswordStrength`) báo ngay khi gõ, trừ
    danh sách mật khẩu phổ biến (phần này chỉ kiểm ở BE).
- Rate limit: login/refresh/đổi mật khẩu qua `AuthRateLimiter` (mục 5.1.2); báo cáo public qua `@nestjs/throttler` (5 lần/phút).
- Rate limit API công khai (khách tham quan): `PublicRateLimitGuard` + `PublicRateLimiter` (`common/rate-limit`), đếm theo IP trong cửa sổ cố định 1 phút, 4 nhóm: **api** (`/rooms*`, `/public/exhibits/:id/location`, `/public/translations`, `/public/sitemap.xml`, `/public/posts*`; `PUBLIC_API_RATE_LIMIT`, mặc định 600) và **media** (tệp media công khai, GLB `/rooms/:slug/exhibits/:id/model`; `PUBLIC_MEDIA_RATE_LIMIT`, mặc định 3000), **newsletter** (đăng ký bản tin; `PUBLIC_NEWSLETTER_RATE_LIMIT`, mặc định 5) và **ai** (hỏi trợ lý; `PUBLIC_AI_RATE_LIMIT`, mặc định 10). Hai nhóm đầu có ngưỡng rộng vì cả đoàn khách chung một IP Wi-Fi bảo tàng; mục tiêu là chặn bot cào/dội request. Vượt → **429** + `Retry-After`; mọi response có `X-RateLimit-Limit`, `X-RateLimit-Remaining`. `/health` không giới hạn. Bộ nhớ trong tiến trình — nhiều instance cần store chung (Redis).
- CORS giới hạn `FRONTEND_ORIGIN`; Helmet headers.
- Validate mọi input bằng `class-validator`; chống SQLi nhờ TypeORM parameterized.
- Secret qua env, không commit `.env` (đã trong `.gitignore`). Khi `NODE_ENV=production`, `validateEnvironment`
  **từ chối khởi động** nếu `JWT_ACCESS_SECRET` hoặc `MEDIA_URL_SIGNING_SECRET` không được đặt (rơi về khóa dev trong
  mã nguồn), trùng khóa mẫu của `.env.example` hoặc ngắn hơn 32 ký tự; lỗi chỉ nêu tên biến, không in giá trị.
- **IP client sau reverse proxy** (`TRUST_PROXY`, áp bằng `app.set('trust proxy', …)` trong `main.ts`): mặc định `false`
  → `req.ip` là IP kết nối trực tiếp. Sau proxy phải đặt **số hop** (vd `1`) hoặc danh sách IP/subnet của proxy
  (`loopback`, `10.0.0.0/8`) để rate limit đăng nhập, phiên và audit thấy IP thật thay vì IP proxy (không thì mọi người
  dùng chung một bộ đếm 20 request/phút). Không đặt `true`/số hop khi API nhận request trực tiếp: client tự giả được
  `X-Forwarded-For`.
- Audit append-only cho mọi hành động admin nhạy cảm.

## 5.6 Bài viết, bản tin và trợ lý AI

| Rủi ro | Biện pháp |
|---|---|
| XSS qua nội dung bài viết | Lưu JSON TipTap, `sanitizePostContent` chỉ giữ node và liên kết trong danh sách cho phép; front-end không chèn HTML thô |
| Spam bình luận | Mọi bình luận chờ duyệt; tối đa 30 lần ghi/phút/IP cho thích, xem, bình luận |
| Dò email đã đăng ký bản tin | Phản hồi đăng ký luôn giống nhau |
| Đăng ký hộ người khác | Xác nhận hai bước; token chỉ lưu SHA-256, dùng một lần, hạn 48 giờ |
| Lộ API key của LLM | Mã hóa AES-256-GCM (`AI_SECRET_KEY`), API chỉ trả 4 ký tự cuối, đổi máy chủ phải nhập lại khóa |
| Prompt injection | Ngữ cảnh và câu hỏi được khai là dữ liệu; LLM không có công cụ và không truy cập DB. Biện pháp này **giảm** chứ không loại bỏ rủi ro |
| Lộ nội dung nháp qua trợ lý | Chỉ lập chỉ mục nội dung công khai, kiểm lại nguồn ngay trước khi trả lời |
| Chi phí LLM tăng vọt | 10 câu/phút/IP và hạn mức mỗi ngày, giữ chỗ nguyên tử trước khi gọi |
| SSRF qua `baseUrl` | Chỉ người có `apikey:manage` đặt được; cho phép địa chỉ nội bộ để dùng Ollama nên không chặn IP riêng |

**Dữ liệu ra ngoài hệ thống:** câu hỏi của khách và đoạn nội dung công khai được gửi tới Google và nhà cung cấp LLM. Chi tiết: [be/17 §8](be/17-ai-assistant.md#8-quyền-riêng-tư-và-bảo-mật).

**Thời hạn lưu:** lịch sử câu hỏi (`ai_questions`) bị xóa sau `AI_QUESTION_RETENTION_DAYS` ngày, mặc định 365.
