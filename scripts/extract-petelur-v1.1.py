"""Prepare the complementary neck cuts and two floor-level vessels with Pillow."""

from math import sin
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter


PACKAGE = Path(__file__).resolve().parents[1] / "public/assets/pets/petelur"
BASELINE = PACKAGE / "v1"
TARGET = PACKAGE / "v1.1"
NECK_ORIGIN = (369, 49)
PROP_SIZE = (156, 73)


def save(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=92, method=6, exact=True)


def split_neck():
    source = Image.open(BASELINE / "layers/neck-upright.webp").convert("RGBA")
    core, mantle = Image.new("L", source.size), Image.new("L", source.size)
    for y in range(source.height):
        scene_y = y + NECK_ORIGIN[1]
        # The folded dorsal edge follows the same feather grain and both existing attachments.
        contour = 447 + 0.0016 * (scene_y - 145) ** 2
        for x in range(source.width):
            scene_x = x + NECK_ORIGIN[0]
            if scene_x > 551 and scene_y < 148:
                continue
            alpha = source.getpixel((x, y))[3] / 255
            keep = min(1, max(0, (scene_x - contour) / 2))
            inner = alpha * keep
            outer = (alpha - inner) / (1 - inner) if inner < 1 else 0
            core.putpixel((x, y), round(255 * inner))
            mantle.putpixel((x, y), round(255 * outer))
    for name, mask in [("neck-core", core), ("neck-mantle", mantle)]:
        layer = source.copy()
        layer.putalpha(mask)
        save(layer, TARGET / f"layers/{name}.webp")


def trim_thigh(side, origin, hip, hock, start_widths, end_widths):
    source = Image.open(BASELINE / f"layers/thigh-{side}.webp").convert("RGBA")
    mask = Image.new("L", source.size)
    for y in range(source.height):
        progress = max(0, min(1, (y + origin[1] - hip[1]) / (hock[1] - hip[1])))
        center = hip[0] + (hock[0] - hip[0]) * progress
        left, right = (
            start + (end - start) * progress for start, end in zip(start_widths, end_widths)
        )
        # Soften the feathers exposed below the belly as the hock folds.
        edge_detail = 0.8 * sin(y * 0.79) + 0.6 * sin(y * 1.49)
        for x in range(source.width):
            dx = x + origin[0] - center
            edge = min(left + dx, right - dx) + edge_detail
            mask.putpixel((x, y), round(255 * min(1, max(0, edge / 4))))
    source.putalpha(ImageChops.multiply(source.getchannel("A"), mask))
    save(source, TARGET / f"layers/thigh-{side}.webp")


def make_vessel(water=False):
    scale = 3
    size = tuple(value * scale for value in PROP_SIZE)
    image = Image.new("RGBA", size)
    rim = 23 if water else 39

    def ellipse(box, fill, outline=None, width=1):
        coordinates = tuple(value * scale for value in box)
        draw.ellipse(coordinates, fill=fill, outline=outline, width=width * scale)

    def polygon(points, fill):
        draw.polygon([(x * scale, y * scale) for x, y in points], fill=fill)

    draw = ImageDraw.Draw(image)
    ellipse((9, 55, 147, 68), "#49302364")
    image = image.filter(ImageFilter.GaussianBlur(4 * scale))
    draw = ImageDraw.Draw(image)

    edge, wall, light, rim_light = (
        ("#2b3734", "#465c55", "#657c6c", "#a8b2a0") if water
        else ("#654122", "#9b633b", "#a96e3e", "#dfad72")
    )
    polygon([(11, rim), (145, rim), (134, 53), (118, 62), (42, 64), (24, 58)], edge)
    polygon([(14, rim), (143, rim), (131, 52), (114, 58), (43, 61), (28, 56)], wall)
    polygon([(18, rim + 1), (138, rim + 1), (131, 49), (108, 53), (39, 54), (25, 51)], light)
    ellipse((10, rim - 16, 146, rim + 15), edge)
    ellipse((12, rim - 16, 144, rim + 11), rim_light)
    ellipse((19, rim - 12, 137, rim + 7), "#466762" if water else "#604423")
    if water:
        ellipse((22, rim - 8, 133, rim + 6), "#72958c")
        ellipse((30, rim - 6, 120, rim + 5), "#86a69c")
        draw.arc((34 * scale, (rim - 6) * scale, 125 * scale, (rim + 4) * scale),
                 15, 167, "#c4d7c5", width=scale)
    else:
        ellipse((22, rim - 9, 135, rim + 7), "#8c6a35")
        for i in range(67):
            x = 23 + (i * 37) % 111
            y = rim - 8 + (i * 11) % 15
            if ((x - 78) / 57) ** 2 + ((y - rim) / 8) ** 2 < 1:
                ellipse((x, y, x + 2 + i % 3, y + 1.3), ("#d7ac58", "#c89648", "#e4bd71")[i % 3])
    return image.resize(PROP_SIZE, Image.Resampling.LANCZOS)


if __name__ == "__main__":
    split_neck()
    trim_thigh("near", (216, 474), (261, 485), (262, 535), (36, 42), (17, 19))
    trim_thigh("far", (308, 470), (355, 487), (350, 537), (32, 32), (17, 19))
    save(make_vessel(), TARGET / "props/feed-tray.webp")
    save(make_vessel(water=True), TARGET / "props/water-bowl.webp")
