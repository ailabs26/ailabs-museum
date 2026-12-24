# 03 — Kiến trúc Frontend (React + Vite + Mantine v7)

> Mục 3.1–3.6 là **thiết kế gốc**. Cấu trúc và màn hình đang chạy nằm ở [mục 3.7](#37-trạng-thái-triển-khai-hiện-tại).

## 3.1 Triết lý

Hai ứng dụng trong **một codebase** (monorepo FE, chia bằng route + layout):

- **Client (public):** trang chủ, collection 2D, chi tiết hiện vật, tour 3D/XR, audio, báo cáo.
- **Admin CMS:** dashboard, rooms, exhibits/revision, media, moderation, reports, audit, users/roles/permissions.

Nền tảng **progressive enhancement**: lớp 2D (Mantine + DOM) luôn chạy; 3D (R3F) và XR (WebXR) là
lớp phủ thêm, hỏng/không hỗ trợ thì **thoái lui êm** về 2D mà không mất nội dung.

**Chuẩn hóa từ bản Angular tham khảo sang Mantine + React:** ý tưởng `core/material/*-custom` (bộ
input/select/date/number/table/file dùng chung) và `services/common` được **viết lại** thành component
Mantine + hook React, không bê theme Metronic cũ.

## 3.2 Cấu trúc thư mục đích

```
front-end/src/
├── main.tsx · App.tsx · AppProviders.tsx
├── app/
│   ├── router.tsx                 # react-router: public routes + /admin routes (lazy)
│   ├── theme.ts                   # Mantine theme (token màu, sáng/tối, font)
│   └── providers/                 # MantineProvider, QueryClient, Auth, Notifications, Modals
│
├── core/                          # hạ tầng FE dùng chung (không nghiệp vụ)
│   ├── api/
│   │   ├── http-client.ts         # axios instance: baseURL, interceptor gắn token, refresh 401
│   │   ├── api-response.ts        # type ApiResponse<T> (khớp BE)
│   │   └── query-client.ts        # @tanstack/react-query config
│   ├── auth/
│   │   ├── auth.context.tsx       # user, token, login/logout
│   │   ├── use-auth.ts
│   │   ├── require-auth.tsx        # route guard (redirect /login)
│   │   └── require-permission.tsx  # ẩn/chặn theo permission (khớp RBAC BE)
│   └── config/env.ts              # đọc import.meta.env
│
├── shared/                        # BỘ UI DÙNG CHUNG — "custom component" chuẩn hóa trên Mantine
│   ├── components/
│   │   ├── form/                  # FormTextField, FormSelect, FormNumber, FormDate,
│   │   │                          # FormTextarea, FormFileUpload, FormSwitch  (bọc @mantine/form)
│   │   ├── data/                  # DataTable (mantine-react-table), Pagination, EmptyState, StatCard
│   │   ├── feedback/              # ConfirmModal, Toast helper, LoadingOverlay, ErrorBoundary
│   │   ├── layout/                # PageHeader, Section, Toolbar, SplitPane
│   │   └── a11y/                  # VisuallyHidden, SkipLink, FocusTrap wrapper
│   ├── hooks/                     # useDisclosure wrappers, useDebounce, usePagination, useMediaQuery
│   └── utils/                     # format (date/number), converts, validators (zod), constants
│
├── services/                      # GỌI API theo domain (thin, trả type đã map)
│   ├── auth.service.ts  users.service.ts  roles.service.ts  permissions.service.ts
│   ├── rooms.service.ts exhibits.service.ts media.service.ts
│   ├── moderation.service.ts reports.service.ts audit.service.ts
│   └── public-museum.service.ts   # nội dung published cho client
│
├── features/                      # mỗi nghiệp vụ: hook + component riêng của nó
│   ├── admin/
│   │   ├── dashboard/  users/  roles/  permissions/
│   │   ├── rooms/  exhibits/  media/  moderation/  reports/  audit/
│   ├── client/
│   │   ├── home/  collection/  exhibit-detail/  report-modal/
│   │   └── audio-player/
│   └── scene/                     # 3D/XR
│       ├── Canvas3D.tsx  Room3D.tsx  ExhibitModel.tsx  Hotspot.tsx
│       ├── controls/ (DesktopControls, TouchControls, XRControls)
│       ├── xr/ (XRSession, XRFallback)
│       └── fallback/ (WebGLGuard, ModelPlaceholder)
│
├── layouts/
│   ├── PublicLayout.tsx            # header/footer client
│   └── AdminLayout.tsx             # sidebar + topbar CMS (Mantine AppShell)
│
└── pages/                         # lắp feature vào route (mỏng)
    ├── client/ (HomePage, CollectionPage, ExhibitDetailPage, TourPage)
    └── admin/  (LoginPage, DashboardPage, UsersPage, RolesPage, PermissionsPage,
                 RoomsPage, ExhibitsPage, MediaPage, ModerationPage, ReportsPage, AuditPage)
```

### Ánh xạ component Angular → Mantine (chuẩn hóa)

| Angular `core/material/*-custom` | Bản React + Mantine (`shared/components`) |
|---|---|
| `input-custom`, `number-custom` | `FormTextField`, `FormNumber` (bọc `TextInput`/`NumberInput` + `@mantine/form`) |
| `select-custom`, `ng-select-custom`, `select-multiple-custom` | `FormSelect`, `FormMultiSelect` (`Select`/`MultiSelect`) |
| `date-custom` | `FormDate` (`@mantine/dates` DatePickerInput) |
| `checkbox-custom`, `radio-custom` | `FormSwitch`/`FormCheckbox`, `FormRadioGroup` |
| `file-custom` | `FormFileUpload` (`@mantine/dropzone` + validate MIME/size) |
| `grid-custom`, `*-table` | `DataTable` (mantine-react-table: sort/filter/paginate/row-action) |
| `ckeditor/quill-custom` | `RichTextEditor` (`@mantine/tiptap`) — dùng cho mô tả hiện vật |
| `tree-row-custom` | `PermissionTree` (Mantine `Tree`/custom) cho ma trận quyền |

## 3.3 Ba tầng render & progressive fallback

```mermaid
flowchart TD
    start([Vào trang hiện vật]) --> data[Tải nội dung qua API<br/>react-query]
    data --> twod[Render 2D<br/>Mantine + DOM<br/>LUÔN hiển thị đầy đủ]
    twod --> webgl{WebGL khả dụng?}
    webgl -- Không --> stay2d[Ở lại 2D<br/>+ thông báo nhẹ]
    webgl -- Có --> three[Khởi tạo R3F Canvas<br/>tải GLB + hotspot]
    three --> glbfail{GLB lỗi/hỏng?}
    glbfail -- Có --> ph[Hiện placeholder 3D<br/>không crash scene]
    glbfail -- Không --> scene[Scene 3D đầy đủ]
    scene --> xrcap{WebXR immersive-vr hỗ trợ?}
    xrcap -- Không --> scene
    xrcap -- Có --> xrbtn[Hiện nút 'Enter VR']
    xrbtn --> xrsession{Vào session OK?}
    xrsession -- Thất bại/thoát --> scene
    xrsession -- OK --> vr[Trải nghiệm VR<br/>teleport + chọn hotspot]
    vr -. context lost .-> recover[Bắt sự kiện<br/>khôi phục về scene 3D]
```

**Quy tắc vàng:** mọi dữ liệu hiện vật (tên, mô tả, transcript, audio) phải đọc & hiển thị được ở
tầng 2D trước. 3D/XR chỉ *thêm* trải nghiệm, không *giữ* nội dung.

## 3.4 Quản lý state

| Loại state | Công cụ |
|---|---|
| Server state (dữ liệu API) | **@tanstack/react-query** — cache, retry, invalidate sau mutation |
| Auth/session | `AuthContext` + token lưu memory (refresh qua httpOnly cookie hoặc storage có cân nhắc XSS) |
| Form | **@mantine/form** + schema **zod** |
| UI cục bộ (modal/tab/filter) | `useState`/`@mantine/hooks` `useDisclosure` |
| Scene 3D | state cục bộ trong `features/scene` (zustand nếu cần chia sẻ camera/selection) |

## 3.5 HTTP client & gắn RBAC vào UI

- `http-client.ts`: gắn `Authorization: Bearer`, tự refresh khi 401, unwrap `ApiResponse` → trả `data`,
  ném lỗi chuẩn hóa để react-query/Toast xử lý.
- `RequirePermission`: ẩn nút/route khi user thiếu quyền — **khớp đúng** `@Permissions` của BE
  (UI chỉ để trải nghiệm; chặn thật nằm ở BE guard).

## 3.6 Accessibility (WCAG 2.2 AA) — nền sẵn trong `shared`

- Điều hướng 100% bàn phím (Tab/Enter/Space/Esc), `SkipLink`, focus trap cho mọi modal (Mantine `Modal`
  có sẵn, bổ sung test).
- `VisuallyHidden`, nhãn ARIA cho control, tương phản màu đạt AA (định nghĩa trong `theme.ts`).
- Audio player: phím tắt play/pause/seek, transcript đồng bộ, dừng audio khi đổi hiện vật/đóng popup.
- Kiểm thử NVDA/VoiceOver + Playwright a11y (task phase 2).

## 3.7 Trạng thái triển khai hiện tại

### Thư mục `front-end/src/`

| Thư mục | Nội dung |
|---|---|
| `app/` | `router.tsx`, theme, provider |
| `core/` | HTTP client, auth, `RequireAuth`/`RequirePermission`, cấu hình env |
| `services/`, `apis/` | Gọi API theo domain |
| `shared/` | Component dùng chung: bảng, form, phản hồi, layout |
| `components/` | Component trang khách, trong đó `components/museum/` là phòng 3D |
| `pages/` | `admin/` và `client/` |
| `layouts/` | Khung trang khách, khung CMS, nút `AskAssistant` |
| `hooks/`, `contexts/`, `reducers/`, `helpers/`, `utils/`, `validations/`, `interfaces/`, `styles/` | Logic và kiểu dùng chung |

So với thiết kế gốc: không có `features/`; màn hình nằm thẳng trong `pages/`, cảnh 3D nằm trong `components/`.

### Route công khai

| Route | Màn hình |
|---|---|
| `/` | Trang chủ, form đăng ký bản tin ở cuối trang |
| `/collection`, `/collection/:roomSlug/exhibits/:exhibitId` | Bộ sưu tập và chi tiết hiện vật |
| `/e/:exhibitId` | Liên kết cố định trên mã QR |
| `/tour` (cả `/tour.html`) | Phòng 3D, chuyển sang 2D khi không có WebGL |
| `/posts`, `/posts/:slug` | Danh sách và nội dung bài viết |
| `/newsletter/confirm`, `/newsletter/unsubscribe` | Xác nhận và hủy bản tin |

### Route CMS (`/admin`)

| Nhóm menu | Màn hình |
|---|---|
| Tổng quan | Dashboard |
| Nội dung | Phòng trưng bày, Hiện vật, Media, Bản dịch đa ngôn ngữ, Bài viết, Bình luận, Kiểm duyệt, Báo cáo vi phạm |
| Quản trị hệ thống | Tài khoản, Vai trò, Danh sách quyền, Ma trận phân quyền, Trợ lý AI, API Key đối tác, Nhật ký hệ thống |
| Tài khoản cá nhân | `/admin/settings/:tab`: hồ sơ, mật khẩu, phiên, 2FA, giao diện |

Menu và route đều lọc theo quyền; route thiếu quyền hiện trang "Không có quyền truy cập".

### Phần đáng chú ý

- **Trình soạn bài** dùng TipTap, lưu JSON. Front-end dựng bài từ JSON, không chèn HTML thô.
- **Trợ lý AI** chỉ hiện khi `GET /public/ai/status` trả `enabled: true`, và ẩn trong tour 3D.
- **Phòng 3D**: bảng điều khiển đầy đủ ở [fe/museum-experience.md](fe/museum-experience.md).
