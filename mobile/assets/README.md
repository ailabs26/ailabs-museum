# Assets

Sinh bằng `python mobile/scripts/generate_brand_assets.py` (Pillow), màu thương hiệu teal `#0F766E`
(trùng `backgroundColor` của splash/adaptive icon trong `app.config.ts`).

| File | Kích thước | Mục đích |
| --- | --- | --- |
| `icon.png` | 1024×1024, RGB (không alpha — App Store từ chối icon có alpha) | App icon |
| `adaptive-icon.png` | 1024×1024, RGBA trong suốt, biểu tượng trong vùng an toàn ~66% | Android adaptive icon foreground |
| `splash.png` | 1284×2778 | Splash screen (`resizeMode: contain`) |

Đây là bộ asset tạm theo màu thương hiệu, **cần designer/PO duyệt** trước khi submit store. Khi có asset
chính thức, thay PNG cùng tên và kích thước; kiểm tra icon/splash trên Android và iOS (MOB-E1-04).
