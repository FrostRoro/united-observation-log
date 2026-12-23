from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "raw"
W, H = 1080, 1440
FONT_REGULAR = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"
FONT_LATIN = r"C:\Windows\Fonts\seguisb.ttf"
LOGO_MARK = ROOT.parent / "public" / "logo-mark.png"

CYAN = (103, 221, 243)
VIOLET = (139, 123, 244)
WHITE = (245, 250, 255)
MUTED = (169, 186, 207)


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def background(accent: tuple[int, int, int]) -> Image.Image:
    y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    top = np.array([5, 15, 27], dtype=np.float32)
    bottom = np.array([10, 27, 43], dtype=np.float32)
    base = top[None, None, :] * (1 - y[:, :, None]) + bottom[None, None, :] * y[:, :, None]
    img = Image.fromarray(np.repeat(base, W, axis=1).astype(np.uint8), "RGB").convert("RGBA")

    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-220, -260, 620, 620), fill=accent + (52,))
    gd.ellipse((600, 600, 1420, 1420), fill=VIOLET + (46,))
    gd.ellipse((760, -180, 1300, 360), fill=CYAN + (20,))
    glow = glow.filter(ImageFilter.GaussianBlur(100))
    return Image.alpha_composite(img, glow).convert("RGB")


def rounded_mask(size: tuple[int, int], radius: int) -> Image.Image:
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=255)
    return mask


def paste_screenshot(canvas: Image.Image, source: Path, top: int, accent: tuple[int, int, int]) -> None:
    card_w = 960
    card_h = 612
    screen = Image.open(source).convert("RGB")
    screen = screen.resize((card_w, card_h), Image.Resampling.LANCZOS)

    # shadow
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((60, top + 16, 1020, top + card_h + 24), radius=28, fill=(0, 0, 0, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(34))
    canvas_rgba = canvas.convert("RGBA")
    canvas_rgba = Image.alpha_composite(canvas_rgba, shadow)
    canvas.paste(canvas_rgba.convert("RGB"))

    # soft glow behind card
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).rounded_rectangle(
        (58, top - 3, 1022, top + card_h + 5), radius=32, outline=accent + (120,), width=14
    )
    glow = glow.filter(ImageFilter.GaussianBlur(18))
    canvas_rgba = Image.alpha_composite(canvas.convert("RGBA"), glow)
    canvas.paste(canvas_rgba.convert("RGB"))

    mask = rounded_mask((card_w, card_h), 26)
    canvas.paste(screen, (60, top), mask)
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((60, top, 1020, top + card_h), radius=26, outline=(130, 212, 236), width=2)


def draw_chip(draw: ImageDraw.ImageDraw, x: int, y: int, text: str, font_obj: ImageFont.FreeTypeFont) -> int:
    pad_x, pad_y = 22, 12
    bbox = draw.textbbox((0, 0), text, font=font_obj)
    width = bbox[2] - bbox[0] + pad_x * 2
    height = bbox[3] - bbox[1] + pad_y * 2
    draw.rounded_rectangle((x, y, x + width, y + height), radius=999, fill=(20, 43, 61), outline=(116, 198, 222), width=1)
    draw.text((x + pad_x, y + pad_y - 2), text, font=font_obj, fill=(205, 232, 244))
    return width


def make_poster(
    filename: str,
    screenshot: Path,
    headline: tuple[str, str],
    subtitle: str,
    chips: list[str],
    accent: tuple[int, int, int],
) -> None:
    canvas = background(accent)
    draw = ImageDraw.Draw(canvas)

    # brand mark and wordmark
    mark = Image.open(LOGO_MARK).convert("RGBA")
    white = Image.new("RGBA", mark.size, (255, 255, 255, 255))
    white.putalpha(mark.getchannel("A"))
    mark_h = 88
    mark_w = round(mark.width * mark_h / mark.height)
    white = white.resize((mark_w, mark_h), Image.Resampling.LANCZOS)
    canvas.paste(white, (64, 46), white)
    draw.text((64 + mark_w + 22, 44), "联合观测日志", font=font(FONT_BOLD, 46), fill=WHITE)
    draw.text((64 + mark_w + 24, 102), "UNITED OBSERVATION LOG", font=font(FONT_LATIN, 17), fill=(139, 205, 224))

    # headline
    title_font = font(FONT_BOLD, 78)
    draw.text((62, 194), headline[0], font=title_font, fill=WHITE)
    draw.text((62, 284), headline[1], font=title_font, fill=WHITE)

    # subtitle
    draw.text((65, 394), subtitle, font=font(FONT_REGULAR, 27), fill=MUTED)

    # screenshot
    paste_screenshot(canvas, screenshot, 462, accent)

    # chips
    chip_font = font(FONT_REGULAR, 23)
    x = 64
    y = 1122
    for chip in chips:
        x += draw_chip(draw, x, y, chip, chip_font) + 12

    # bottom line
    draw.line((64, 1228, 1016, 1228), fill=(60, 94, 121), width=1)
    draw.text((64, 1254), "log.unitedobs.com", font=font(FONT_LATIN, 34), fill=(127, 226, 246))
    draw.text((65, 1318), "神椿市联合观测站 · 非官方粉丝项目", font=font(FONT_REGULAR, 22), fill=(128, 151, 175))

    canvas.save(ROOT / filename, "PNG", optimize=True)
    print("wrote", ROOT / filename)


if __name__ == "__main__":
    make_poster(
        "01-map.png",
        RAW / "map.png",
        ("神椿活动", "装进一张地图"),
        "活动地图 · 线下场地 · 导航与打卡",
        ["活动地图", "多活动点位", "导航路线"],
        (61, 190, 224),
    )
    make_poster(
        "02-activities.png",
        RAW / "activities.png",
        ("下一场观测", "不再错过"),
        "活动日历 / 时间轴 · 官方 / 同人 / 线上 / 线下",
        ["日历与时间轴", "角色筛选", "发布活动"],
        (112, 98, 238),
    )
    make_poster(
        "03-hall.png",
        RAW / "hall.png",
        ("记录每一次", "难绷与感动"),
        "神人榜 · 现场事件 · 评分与评论",
        ["事件投稿", "多神人", "评分与表态"],
        (190, 88, 164),
    )
    make_poster(
        "04-news.png",
        RAW / "news.png",
        ("官方动态", "与社区资讯"),
        "官网资讯整理 · 社区投稿 · 角色标签",
        ["官方动态", "社区动态", "角色筛选"],
        (31, 164, 152),
    )
