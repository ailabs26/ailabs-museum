# Hướng dẫn tích hợp cho đối tác

Dành cho lập trình viên của đơn vị muốn đưa nội dung Aura Museum (phòng, hiện vật, thứ tự tour, mô hình 3D) vào hệ thống của mình. API chỉ đọc và chỉ trả nội dung **đã xuất bản**.

> Aura Museum là dự án học tập, nghiên cứu phi thương mại của nhóm ailabs26. Việc sử dụng nội dung theo [LICENSE](../../LICENSE) và giấy phép riêng của từng tư liệu (trường `rights`).

## 1. Bắt đầu

1. Xin khóa API từ quản trị viên bảo tàng và cho biết bạn cần dữ liệu nào.
2. Lưu khóa ở **máy chủ** của bạn, ví dụ trong biến môi trường. Khóa có dạng `ak_live_…` và chỉ hiện một lần lúc tạo.
3. Gọi thử:

```bash
export AURA_API="https://<tên-miền-bảo-tàng>/api/partner/v1"
export AURA_API_KEY="ak_live_..."

curl -s -H "X-API-Key: $AURA_API_KEY" "$AURA_API/rooms?lang=vi"
```

**Không gọi API này từ trình duyệt hoặc ứng dụng di động.** Khóa sẽ bị lộ, và trình duyệt cũng chặn vì máy chủ chỉ cho phép CORS từ trang của bảo tàng. Hãy gọi từ máy chủ rồi trả dữ liệu cho giao diện của bạn.

## 2. Các API

| API | Phạm vi cần có | Trả về |
| --- | --- | --- |
| `GET /rooms` | `rooms:read` | Danh sách phòng, số hiện vật, ảnh bìa |
| `GET /rooms/{slug}` | `exhibits:read` | Phòng và toàn bộ hiện vật |
| `GET /rooms/{slug}/tour` | `tour:embed` | Thứ tự tham quan, bản rút gọn |
| `GET /rooms/{slug}/exhibits/{exhibitId}/model` | `media:read` | Tệp mô hình 3D GLB |

- Phạm vi `public:read` dùng được cho cả bốn API trên.
- `analytics:read` có trong danh sách phạm vi nhưng hiện **chưa** có API nào dùng.
- Ba API đầu nhận `?lang=` với `vi`, `en`, `fr`, `zh`, `ko`, `ja`. Thiếu bản dịch thì trả tiếng Việt; trường `contentLocale` cho biết ngôn ngữ thật của nội dung.

Mọi phản hồi JSON có cùng dạng, dữ liệu nằm trong `data`:

```json
{ "success": true, "data": [], "message": null }
```

### Danh sách phòng

```json
{
  "id": "6bbbf6fa-d913-4d87-a31a-615b0bbde285",
  "slug": "gom-su-viet-nam",
  "name": "Gốm sứ Việt Nam",
  "description": "…",
  "i18n": { "vi": { "name": "Gốm sứ Việt Nam", "description": "…" }, "en": { "name": null, "description": null } },
  "exhibitCount": 5,
  "coverImageUrl": "https://<tên-miền-bảo-tàng>/media/…"
}
```

`i18n` luôn có đủ sáu ngôn ngữ; ví dụ trên rút gọn. `coverImageUrl` là `null` khi phòng chưa có ảnh.

### Chi tiết phòng

`data` gồm thông tin phòng và mảng `exhibits`. Các trường chính của một hiện vật:

| Trường | Ý nghĩa |
| --- | --- |
| `id`, `displayOrder` | Mã ổn định và thứ tự trưng bày |
| `name`, `description`, `transcript` | Nội dung theo `lang` |
| `i18n` | Nội dung của cả sáu ngôn ngữ, thiếu thì `null` |
| `image` | `url`, `altText`, `width`, `height`, `rights`; `null` nếu chưa có ảnh. Thêm `?w=<số trong variantWidths>` vào `url` để lấy ảnh nhỏ |
| `audio` | `vi` và `en`, mỗi bản có `audio`, `subtitle`, `transcript`; `null` nếu chưa có |
| `model` | `sizeBytes`, `checksumSha256`, `rights`; `null` nếu chưa có mô hình |
| `hotspots` | Điểm chú ý trên hiện vật |
| `rights` (trong `image`, `audio`, `model`) | `source`, `author`, `license`. **Phải hiển thị cùng tư liệu khi bạn dùng lại** |

### Tour

```json
{
  "room": { "id": "6bbbf6fa-…", "slug": "gom-su-viet-nam", "name": "Gốm sứ Việt Nam" },
  "stops": [{ "exhibitId": "c8a43701-…", "displayOrder": 0, "name": "Bình gốm", "i18n": {} }]
}
```

### Mô hình 3D

Trả tệp nhị phân `model/gltf-binary`, không bọc JSON. Có thể thêm `?version=<checksumSha256>` để chắc chắn nhận đúng phiên bản vừa đọc ở chi tiết phòng. Trả 404 khi hiện vật chưa có mô hình.

## 3. Ví dụ

### Node.js 18 trở lên

```js
const base = process.env.AURA_API;
const headers = { 'X-API-Key': process.env.AURA_API_KEY };

async function aura(path) {
  const response = await fetch(base + path, { headers });
  if (response.status === 429) {
    const seconds = Number(response.headers.get('retry-after') ?? 60);
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    return aura(path);
  }
  const body = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${body.message}`);
  return body.data;
}

const rooms = await aura('/rooms?lang=vi');
for (const room of rooms) {
  const { stops } = await aura(`/rooms/${encodeURIComponent(room.slug)}/tour?lang=vi`);
  console.log(room.name, stops.map((stop) => stop.name));
}
```

### Python 3

```python
import json, os, urllib.parse, urllib.request

def aura(path):
    request = urllib.request.Request(os.environ["AURA_API"] + path,
                                     headers={"X-API-Key": os.environ["AURA_API_KEY"]})
    with urllib.request.urlopen(request, timeout=15) as response:
        return json.load(response)["data"]

for room in aura("/rooms?lang=vi"):
    detail = aura(f"/rooms/{urllib.parse.quote(room['slug'])}?lang=vi")
    for exhibit in detail["exhibits"]:
        print(room["name"], "-", exhibit["name"])
```

### Tải mô hình 3D

```bash
curl -f -H "X-API-Key: $AURA_API_KEY" -o hien-vat.glb \
  "$AURA_API/rooms/<slug>/exhibits/<exhibitId>/model"
```

### Dẫn khách sang tour 3D của bảo tàng

Không cần khóa API, chỉ cần liên kết:

- Trang hiện vật: `https://<tên-miền-bảo-tàng>/e/<exhibitId>`
- Bộ sưu tập của phòng: `https://<tên-miền-bảo-tàng>/collection?room=<slug>`

## 4. Lỗi và giới hạn

| Mã | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| 400 | Tham số sai, ví dụ `lang` không hỗ trợ | Xem `errors` trong phản hồi |
| 401 | Thiếu khóa, khóa sai, bị thu hồi hoặc hết hạn | Kiểm tra header, liên hệ quản trị viên |
| 403 | Khóa thiếu phạm vi; `message` ghi rõ phạm vi cần thêm | Xin cấp khóa mới đúng phạm vi |
| 404 | Phòng, hiện vật hoặc mô hình không công khai | Đọc lại danh sách phòng |
| 429 | Vượt số request mỗi phút | Chờ số giây trong `Retry-After` |

```json
{ "success": false, "data": null, "message": "API key thiếu phạm vi \"exhibits:read\"" }
```

- Mặc định 60 request mỗi phút cho mỗi khóa. Header `X-RateLimit-Limit` và `X-RateLimit-Remaining` cho biết hạn mức còn lại.
- Nên lưu tạm dữ liệu vài phút ở phía bạn. Đừng giữ lâu dài: hiện vật bị gỡ khỏi bảo tàng cũng phải biến mất khỏi hệ thống của bạn.
- Khóa bị lộ thì báo quản trị viên thu hồi ngay và cấp khóa mới.

## 5. Dành cho quản trị viên bảo tàng

Cấp khóa trong CMS → **API Key đối tác** → **Tạo API Key** (cần quyền `apikey:manage`): nhập tên đối tác, chọn **ít phạm vi nhất** có thể, đặt ngày hết hạn và giới hạn request. Chép khóa ngay khi hiện ra rồi gửi qua kênh an toàn. Thu hồi có hiệu lực ở request kế tiếp.

Kỹ thuật bên trong: [be/11](../architecture/be/11-translations-and-partner-api.md). Đặc tả OpenAPI: [docs/api](../api/README.md), nhóm **Partner API v1**.
