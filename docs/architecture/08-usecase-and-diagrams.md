# 08 — Use-case tổng thể & các sơ đồ chính

## 8.1 Use-case toàn hệ thống

```mermaid
graph LR
    visitor((Visitor))
    editor((Editor))
    mod((Moderator))
    admin((Admin))

    %% Client
    visitor --- c1[Xem collection 2D]
    visitor --- c2[Xem chi tiết hiện vật]
    visitor --- c3[Tham quan 3D / VR]
    visitor --- c4[Nghe audio + transcript]
    visitor --- c5[Guided tour]
    visitor --- c6[Gửi báo cáo nội dung sai]
    visitor --- c7[Đọc bài viết, thả tim, bình luận]
    visitor --- c8[Đăng ký / hủy bản tin email]
    visitor --- c9[Hỏi trợ lý AI]

    %% Editor
    editor --- e1[Quản lý phòng]
    editor --- e2[Tạo/sửa hiện vật + revision]
    editor --- e3[Upload & gắn media]
    editor --- e4[Gửi duyệt]
    editor --- e5[Soạn bài viết]

    %% Moderator
    mod --- m1[Duyệt / từ chối revision]
    mod --- m2[So sánh phiên bản]
    mod --- m3[Tạm ẩn hiện vật]
    mod --- m4[Xử lý báo cáo]
    mod --- m5[Duyệt bài viết và bình luận]
    mod --- m6[Gửi bản tin ngay]

    %% Admin
    admin --- a1[Quản lý user/role/permission]
    admin --- a2[Xem audit log]
    admin --- a3[Xem dashboard]
    admin --- a4[Cấu hình trợ lý AI, xem thống kê]
    admin --- a5[Quản lý bản dịch và API key đối tác]
    admin -.có đủ quyền của.-> mod
    admin -.có đủ quyền của.-> editor
```

Mặc định kiểm duyệt viên **không** có quyền soạn nội dung của biên tập viên; người viết và người duyệt tách nhau.

## 8.2 Luồng xuất bản nội dung (Editor → Moderator → Client)

```mermaid
sequenceDiagram
    participant E as Editor (CMS)
    participant M as Moderator (CMS)
    participant API as NestJS API
    participant DB as DB
    participant V as Visitor (Client)

    E->>API: POST /admin/exhibits (bản nháp)
    API->>DB: lưu revision state=draft
    E->>API: POST /admin/exhibits/:id/submit-review
    API->>DB: state=in_review, thông báo cho người duyệt
    M->>API: GET /moderation/queue
    M->>API: GET /moderation/revisions/:id/diff
    M->>API: POST /revisions/:id/publish {version}
    API->>DB: transaction: state=approved,<br/>publishedRevisionId=:id, tăng version
    Note over V: request mới thấy ngay nội dung mới
    V->>API: GET /rooms/:slug
    API->>DB: chỉ đọc revision đã duyệt, hiện vật đang hiện
    API-->>V: phòng + hiện vật công khai
```

## 8.3 Luồng client đọc nội dung + fallback render

```mermaid
sequenceDiagram
    participant V as Visitor
    participant FE as React App
    participant API as Public API
    participant ST as Media Storage

    V->>FE: mở /tour/:slug
    FE->>API: GET /rooms/:slug
    API-->>FE: room + exhibits (published)
    FE->>FE: render 2D (Mantine) — luôn có nội dung
    FE->>FE: kiểm WebGL
    alt có WebGL
      FE->>ST: tải GLB/ảnh
      alt GLB lỗi
        FE->>FE: placeholder 3D (không crash)
      else ok
        FE->>FE: scene 3D + hotspot
      end
      FE->>FE: kiểm WebXR -> nút Enter VR
    else không WebGL
      FE->>FE: ở lại 2D + thông báo
    end
```

## 8.4 Luồng gửi & xử lý báo cáo vi phạm

```mermaid
sequenceDiagram
    participant V as Visitor
    participant FE as Report Modal
    participant API as ReportsController
    participant M as Moderator
    participant DB as DB

    V->>FE: mở form báo cáo trên 1 hiện vật
    FE->>API: POST /public/reports {exhibitId, category, message}
    API->>DB: lưu report status=open (gắn revision bị báo cáo)
    API-->>FE: 201 (thông báo đã nhận)
    M->>API: GET /reports?status=open
    M->>API: POST /reports/:id/resolve | dismiss (kèm lý do bắt buộc)
    API->>DB: cập nhật + audit
```

## 8.5 Luồng bản tin hiện vật mới

```mermaid
sequenceDiagram
    participant C as Cron 08:00 hoặc nút gửi tay
    participant S as NewsletterService
    participant DB as DB
    participant M as SMTP
    participant K as Người đăng ký

    C->>S: gửi bản tin
    S->>DB: tìm hiện vật công khai chưa thông báo
    S->>DB: đánh dấu đã thông báo (chống gửi trùng)
    loop từng lô 100 người
        S->>M: email danh sách hiện vật + link hủy
        M-->>K: bản tin
    end
    S-->>C: { exhibits, recipients, failed }
```

## 8.6 Luồng hỏi trợ lý AI

```mermaid
flowchart TD
    q[Khách đặt câu hỏi] --> on{Trợ lý đang bật?}
    on -- Không --> off[disabled]
    on -- Có --> emb[Embedding câu hỏi]
    emb --> find[Tìm đoạn nội dung công khai gần nhất]
    find --> enough{Đủ liên quan?}
    enough -- Không --> none[no_context<br/>không gọi LLM]
    enough -- Có --> quota{Còn hạn mức ngày?}
    quota -- Không --> lim[limited]
    quota -- Có --> llm[LLM viết câu trả lời]
    llm --> ans[answered<br/>kèm nguồn đã trích]
    emb -. lỗi .-> err[error]
    llm -. lỗi .-> err
```

## 8.7 Sơ đồ triển khai

```mermaid
graph TB
    user([Trình duyệt / app mobile]) -->|HTTPS| caddy
    subgraph vps[VPS]
      caddy[Caddy<br/>TLS] --> nginx[Nginx<br/>front-end tĩnh + proxy]
      nginx -->|/api, /media| node[NestJS API :3001<br/>kèm cron]
    end
    ghcr[(GHCR<br/>image theo digest)] -.->|deploy| vps
    node --> sup[(Supabase PostgreSQL)]
    node --> bucket[(Supabase Storage<br/>bucket private)]
    node --> smtp[[SMTP]]
    node --> ai[[Gemini + LLM]]
```

Hướng dẫn triển khai: [vps-deployment.md](../deployment/vps-deployment.md).

> Các sequence/flow phân hệ quản trị chi tiết: xem [07-admin-subsystem.md](07-admin-subsystem.md).
