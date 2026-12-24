"""Sinh icon/adaptive icon/splash cho app (MOB-E1-04) từ màu thương hiệu.

Chạy: python mobile/scripts/generate_brand_assets.py  (cần Pillow).
Kết quả ghi vào mobile/assets/. Khi có asset do designer cung cấp, thay file PNG và bỏ script này.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

NIGHT = (11, 9, 7, 255)  # #0B0907, `night.bg` — trùng backgroundColor trong app.config.ts
GOLD = (230, 181, 111, 255)  # #E6B56F, `night.gold`
CREAM = (246, 239, 226, 255)  # #F6EFE2, `night.ink`
ASSETS = Path(__file__).resolve().parent.parent / "assets"


def draw_museum(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: float, color) -> None:
    """Biểu tượng bảo tàng (mái tam giác, 4 cột, bậc thềm) nằm gọn trong ô vuông `size` tâm (cx, cy)."""
    half = size / 2
    left, right = cx - half, cx + half
    top, bottom = cy - half, cy + half
    roof_bottom = top + size * 0.30
    draw.polygon([(cx, top), (right, roof_bottom), (left, roof_bottom)], fill=color)
    beam_bottom = roof_bottom + size * 0.08
    draw.rectangle([left + size * 0.04, roof_bottom + size * 0.03, right - size * 0.04, beam_bottom], fill=color)
    step_top = bottom - size * 0.16
    col_w = size * 0.11
    span = (right - left) - size * 0.24
    for i in range(4):
        x = left + size * 0.12 + i * (span - col_w) / 3
        draw.rectangle([x, beam_bottom + size * 0.05, x + col_w, step_top - size * 0.04], fill=color)
    draw.rectangle([left + size * 0.04, step_top, right - size * 0.04, step_top + size * 0.07], fill=color)
    draw.rectangle([left, step_top + size * 0.09, right, bottom], fill=color)


def icon() -> None:
    img = Image.new("RGBA", (1024, 1024), NIGHT)
    draw_museum(ImageDraw.Draw(img), 512, 512, 560, GOLD)
    img.convert("RGB").save(ASSETS / "icon.png", optimize=True)


def adaptive_icon() -> None:
    # Foreground trong suốt; Android cắt mask ~66% giữa → giữ biểu tượng trong vùng an toàn.
    img = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    draw_museum(ImageDraw.Draw(img), 512, 512, 440, GOLD)
    img.save(ASSETS / "adaptive-icon.png", optimize=True)


def load_font(px: int):
    for name in ("georgia.ttf", "Georgia.ttf", "DejaVuSerif.ttf"):
        try:
            return ImageFont.truetype(name, px)
        except OSError:
            continue
    return ImageFont.load_default()


def splash() -> None:
    w, h = 1284, 2778
    img = Image.new("RGBA", (w, h), NIGHT)
    draw = ImageDraw.Draw(img)
    draw_museum(draw, w / 2, h / 2 - 120, 420, GOLD)
    text = "AURA MUSEUM"
    font = load_font(96)
    box = draw.textbbox((0, 0), text, font=font)
    draw.text(((w - (box[2] - box[0])) / 2, h / 2 + 170), text, font=font, fill=CREAM)
    img.convert("RGB").save(ASSETS / "splash.png", optimize=True)


if __name__ == "__main__":
    icon()
    adaptive_icon()
    splash()
    print(f"Đã ghi icon.png, adaptive-icon.png, splash.png vào {ASSETS}")
