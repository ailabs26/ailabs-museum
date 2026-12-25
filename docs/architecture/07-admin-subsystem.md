# 07 — Phân hệ Quản trị hệ thống (dựng trước)

> Đây là phần nhóm **dựng khung trước tiên**. Bao gồm xác thực, quản lý người dùng, vai trò,
> phân quyền (RBAC) và nhật ký hệ thống — nền tảng cho mọi module CMS khác.

## 7.1 Phạm vi

| Module BE | Màn hình CMS (FE) | Người phụ trách (theo plan) |
|---|---|---|
| `auth` | `LoginPage`, `SettingsPage` (cài đặt cá nhân) | Thắng (task #2) |
| `users` | `UsersPage` (accounts.html) | Thắng (task #3) |
| `roles` + `permissions` | `RolesPage`, `PermissionsPage`, `PermissionMatrixPage` | Thắng (task #4) |
| RBAC guard | (áp cho toàn bộ Admin API) | Thắng (task #5) |
| `audit` | `AuditPage` (audit.html) | Quang (task #24) |
| `dashboard` | `DashboardPage` (admin.html) | Quang (task #21) |

## 7.2 Sơ đồ thành phần phân hệ quản trị

```mermaid
graph TB
    subgraph fe[FE — Admin CMS]
      login[LoginPage]
      shell[AdminLayout<br/>AppShell: sidebar+topbar]
      dash[DashboardPage]
      users[UsersPage]
      roles[RolesPage]
      perms[PermissionMatrixPage]
      audit[AuditPage]
      guard[RequireAuth + RequirePermission]
    end
    subgraph be[BE — NestJS]
      authm[AuthModule<br/>login/refresh/logout/me]
      usersm[UsersModule]
      rolesm[RolesModule + Permissions]
      auditm[AuditModule]
      jwtg[JwtAuthGuard]
      permg[PermissionsGuard]
      auditi[AuditInterceptor]
    end
    db[(PostgreSQL)]

    login --> authm
    shell --> guard
    users --> usersm
    roles --> rolesm
    perms --> rolesm
    audit --> auditm
    authm --> jwtg
    usersm --> permg
    rolesm --> permg
    auditm --> permg
    permg --> auditi
    authm --> db
    usersm --> db
    rolesm --> db
    auditm --> db
```

## 7.3 Use-case phân hệ quản trị

```mermaid
graph LR
    admin((Admin))
    mod((Moderator))

    admin --- uc1[Đăng nhập / đăng xuất]
    admin --- uc2[Quản lý tài khoản<br/>tạo/sửa/khóa user]
    admin --- uc3[Gán vai trò cho user]
    admin --- uc4[Quản lý vai trò & quyền<br/>ma trận RBAC]
    admin --- uc5[Xem nhật ký hệ thống]
    admin --- uc6[Xem dashboard tổng quan]
    mod --- uc1
    mod --- uc5
    mod --- uc6
```

## 7.4 Luồng tạo user & gán role (sequence)

```mermaid
sequenceDiagram
    participant A as Admin (UsersPage)
    participant API as UsersController
    participant G as PermissionsGuard
    participant S as UsersService
    participant R as UsersRepository
    participant AU as AuditService
    participant DB as DB

    A->>API: POST /users {email, name, roleIds}
    API->>G: cần 'user:create'
    G-->>API: ok
    API->>S: createUser(dto)
    S->>R: exists(email)?
    R->>DB: SELECT
    DB-->>R: none
    S->>R: save(user) + gán UserRole (transaction)
    R->>DB: INSERT user, user_role
    S->>AU: log('user.create', after=user)
    AU->>DB: INSERT audit (append-only)
    S-->>API: UserResponseDto (ẩn passwordHash)
    API-->>A: 201 { success, data }
```

## 7.5 Màn hình & component (FE, dùng `shared`)

| Màn hình | Thành phần chính |
|---|---|
| **LoginPage** | `FormTextField` (email), password, `Button`; xử lý 401; focus-trap; a11y |
| **DashboardPage** | `StatCard` ×4 (phòng, hiện vật, báo cáo mở, chờ duyệt), `@mantine/charts`, trạng thái hệ thống |
| **UsersPage** | `DataTable` (list user, trạng thái, role) có chọn nhiều + `BulkActionBar` xóa hàng loạt (tài khoản Admin không chọn được), `ConfirmModal` khóa/xóa, drawer tạo/sửa + `FormSelect` role |
| **RolesPage** | `DataTable` role + mô tả có chọn nhiều + xóa hàng loạt (vai trò Admin không chọn được), tạo/sửa role |
| **SettingsPage** (`/admin/settings/:tab`) | menu tài khoản → Cài đặt; `Tabs` theo URL: **Hồ sơ** (sửa tên hiển thị, xem email/vai trò/quyền), **Mật khẩu** (đổi mật khẩu), **Phiên đăng nhập** (thiết bị đang đăng nhập, đăng xuất từng thiết bị / các thiết bị khác / tất cả), **Giao diện** (Sáng/Tối/Theo hệ thống). Link cũ `/admin/change-password`, `/admin/sessions` chuyển tới tab tương ứng |
| **PermissionMatrixPage** | `PermissionTree`/bảng checkbox role×permission, lưu `PUT /roles/:id/permissions` |
| **AuditPage** | `DataTable` nhật ký + filter (actor/action/khoảng thời gian), xem chi tiết before/after |

## 7.6 AuditInterceptor (ghi vết tự động)

- Bọc các route ghi/sửa của admin có `@Audit(action, resourceType)`; sau khi service thành công → tạo `AuditLog`
  (`actorId`, `action`, `resourceType`, `resourceId`, `reason` lấy từ body `reason/resolution`, `requestId`, `ip`, `userAgent`).
  Không lưu ảnh chụp dữ liệu trước/sau.
- Sự kiện đăng nhập/đăng xuất ghi trực tiếp qua `AuditService.recordSafely` ở `AuthController` (xem [06 — API](06-api-contract.md)).
- Append-only: chỉ INSERT. Không cho sửa/xóa bản ghi audit.
- Các hành động nhạy cảm cũng ghi khi **thất bại quyền** (403) để truy vết truy cập trái phép.

## 7.7 Màn hình CMS bổ sung

| Màn hình | Route | Quyền xem | Thao tác chính |
|---|---|---|---|
| Bài viết | `/admin/posts` | `post:read` | Tab theo trạng thái, tìm kiếm, **Viết bài mới** |
| Soạn bài | `/admin/posts/:id` | `post:read` | Lưu, xem trước, gửi duyệt, xuất bản, trả về, gỡ, xóa; nút hiện theo quyền |
| Bình luận | `/admin/post-comments` | `comment:moderate` | Duyệt, từ chối, xóa hẳn |
| Trợ lý AI | `/admin/ai-assistant` | `apikey:read` | Tổng quan, Nhà cung cấp, Cài đặt & chỉ mục, Lịch sử câu hỏi |
| Thẻ Bản tin email | `/admin` (Dashboard) | `revision:publish` | Số người nhận, số hiện vật mới, **Gửi bản tin ngay** |
| Bản dịch đa ngôn ngữ | `/admin/translations` | `translation:read` | Sửa chuỗi giao diện, xem tiến độ dịch |
| API Key đối tác | `/admin/api-keys` | `apikey:read` | Tạo, thu hồi, xóa |

```mermaid
sequenceDiagram
    participant E as Biên tập viên
    participant M as Kiểm duyệt viên
    participant API as PostsController
    participant K as Khách

    E->>API: POST /posts (bản nháp)
    E->>API: POST /posts/:id/submit
    M->>API: GET /posts?state=in_review
    alt Đạt
        M->>API: POST /posts/:id/publish
        K->>API: GET /public/posts/:slug
    else Cần sửa
        M->>API: POST /posts/:id/reject {note}
        E->>API: PATCH /posts/:id rồi gửi lại
    end
```

## 7.8 Thứ tự dựng khung (gợi ý trong 1–2 PR đầu)

1. BE `core` (BaseRepository, ApiResponse, filter, interceptor, guards) + `common` (enums, dto).
2. Entities + migration: `User, Role, Permission, UserRole, RolePermission, AuditLog`.
3. `AuthModule` (login/refresh/me) + `JwtAuthGuard` + seed admin đầu tiên.
4. `UsersModule`, `RolesModule` (+ permissions), `AuditModule` + `PermissionsGuard` + `AuditInterceptor`.
5. FE: `core/api`, `core/auth`, `shared/components` (form + DataTable), `AdminLayout`,
   `LoginPage`, `DashboardPage`, `UsersPage`, `RolesPage`, `PermissionMatrixPage`, `AuditPage`.

> Khung skeleton (code mẫu biên dịch được) sẽ nằm trong các PR tiếp theo, mỗi PR một mảng rõ ràng.
