"""Draw the shared botanical care props and their measured outlet landmarks."""

import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public/assets/pets/sorgum/v1/props"
REVIEW = ROOT / ".artifacts/pet-animation/botanical-common"
SCALE = 3
PROPS = {
    "watering-can": {"size": [160, 112], "pivot": [68, 68], "outlet": [149, 30]},
    "water-stream": {"size": [96, 164], "origin": [5, 5], "target": [89, 154], "targetOffset": [-7, 1]},
    "fertilizer-container": {"size": [98, 108], "pivot": [53, 65], "outlet": [22, 18]},
    "fertilizer-particles": {"size": [86, 122], "origin": [78, 5], "target": [7, 114], "targetOffset": [8, -1]},
    "sunlight-effect": {"size": [332, 310]},
}


def points(coordinates):
    return [(round(x * SCALE), round(y * SCALE)) for x, y in coordinates]


def bezier(a, b, c, d, steps=24):
    return [tuple((1 - t) ** 3 * start + 3 * (1 - t) ** 2 * t * mid_a +
                  3 * (1 - t) * t ** 2 * mid_b + t ** 3 * end
                  for start, mid_a, mid_b, end in zip(a, b, c, d))
            for t in (i / steps for i in range(steps + 1))]


def canvas(name):
    return Image.new("RGBA", tuple(v * SCALE for v in PROPS[name]["size"]))


def line(draw, path, color, width):
    draw.line(points(path), fill=color, width=round(width * SCALE), joint="curve")


def ellipse(draw, box, color, outline=None, width=1):
    draw.ellipse(tuple(round(v * SCALE) for v in box), fill=color, outline=outline, width=round(width * SCALE))


def fill_gradient(image, silhouette, colors, y_start, y_end):
    mask = Image.new("L", image.size)
    ImageDraw.Draw(mask).polygon(points(silhouette), fill=255)
    gradient = Image.new("RGBA", image.size)
    draw = ImageDraw.Draw(gradient)
    for y in range(image.height):
        t = min(1, max(0, (y / SCALE - y_start) / (y_end - y_start))) * (len(colors) - 1)
        index = min(len(colors) - 2, int(t))
        a, b = map(ImageColor.getrgb, colors[index:index + 2])
        draw.line((0, y, image.width, y), fill=tuple(round(a[i] + (b[i] - a[i]) * (t - index)) for i in range(3)))
    gradient.putalpha(mask)
    image.alpha_composite(gradient)
    line(ImageDraw.Draw(image), [*silhouette, silhouette[0]], colors[-1], 1.15)


def watering_can():
    image = canvas("watering-can")
    draw = ImageDraw.Draw(image)
    handle = bezier((33, 54), (12, 39), (4, 58), (12, 76)) + bezier((12, 76), (14, 89), (24, 96), (39, 92))
    line(draw, handle, "#254b3d", 10)
    line(draw, handle, "#54856b", 6)
    grip = bezier((42, 48), (43, 3), (96, 4), (103, 52))
    line(draw, grip, "#2a5543", 9)
    line(draw, grip, "#709e7e", 5)
    spout = [(94, 61), (136, 24), (145, 36), (111, 76)]
    fill_gradient(image, spout, ["#72a087", "#539375", "#2d6553"], 29, 70)
    spout_edge = bezier((99, 61), (113, 49), (127, 36), (138, 31))
    line(draw, spout_edge, "#a3c1a1", 1.6)
    head = [(131, 26), (143, 17), (155, 29), (144, 43), (138, 41)]
    fill_gradient(image, head, ["#a0b69a", "#658d74", "#3d6854"], 20, 43)
    face = [(143, 19), (155, 29), (145, 40), (140, 35), (139, 28)]
    draw.polygon(points(face), fill="#3d5d50")
    for x, y in [(143.7, 26), (147.7, 27.5), (146, 31.5), (149.7, 31), (144, 34.5)]:
        ellipse(draw, (x - .8, y - .65, x + .8, y + .65), "#9db5a3")
    body = (bezier((34, 51), (44, 44), (91, 43), (104, 51)) +
            bezier((104, 51), (113, 61), (115, 81), (105, 95)) +
            bezier((105, 95), (97, 106), (50, 106), (35, 99)) +
            bezier((35, 99), (24, 92), (23, 62), (34, 51)))
    fill_gradient(image, body, ["#84ad84", "#629b79", "#448568", "#2e6754"], 46, 104)
    ellipse(draw, (42, 42, 95, 56), "#658f72", "#3e7059", 1.3)
    ellipse(draw, (48, 46, 87, 52), "#315848")
    line(draw, bezier((34, 63), (38, 54), (46, 58), (57, 59)), "#a9c5a0", 1.3)
    line(draw, bezier((35, 95), (52, 101), (94, 101), (106, 92)), "#356c58", 1.8)
    return image


def fertilizer_container():
    image = canvas("fertilizer-container")
    draw = ImageDraw.Draw(image)
    cuff = [(15, 14), (24, 9), (50, 16), (54, 25), (25, 30), (18, 24)]
    fill_gradient(image, cuff, ["#e2c794", "#ba9468", "#745638"], 10, 30)
    ellipse(draw, (17, 12, 30, 23), "#5f4834", "#d1ac7c", 1.6)
    bag = (bezier((27, 27), (37, 24), (51, 19), (59, 24)) +
           bezier((59, 24), (68, 39), (88, 62), (86, 90)) +
           bezier((86, 90), (84, 105), (31, 106), (19, 96)) +
           bezier((19, 96), (11, 85), (17, 52), (27, 27)))
    fill_gradient(image, bag, ["#edd6ac", "#d7bb90", "#be986e", "#a27a56"], 22, 102)
    line(draw, bezier((27, 30), (32, 33), (46, 30), (58, 25)), "#7a5f43", 1.1)
    line(draw, bezier((24, 87), (22, 75), (24, 63), (28, 54)), "#e8d1aa", 1.4)
    line(draw, bezier((73, 54), (74, 67), (79, 75), (77, 86)), "#b08d67", 1.4)
    label = [(38, 52), (65, 50), (72, 77), (39, 81)]
    draw.polygon(points(label), fill="#c4cda6")
    line(draw, [(55, 74), (55, 62)], "#57765a", 1.35)
    draw.polygon(points([(55, 66), (48, 66), (45, 59), (52, 59), (56, 64)]), fill="#668662")
    draw.polygon(points([(55, 69), (61, 68), (65, 60), (59, 61)]), fill="#57765a")
    return image


def water_stream(phase):
    image = canvas("water-stream")
    path = bezier((5, 5), (35, 13), (61, 56), (89, 154), 120)
    draw = ImageDraw.Draw(image)
    line(draw, path, (53, 129, 142, 155), 3.5)
    line(draw, [(x - .5, y) for x, y in path], (171, 229, 227, 205), 1.25)
    for i in range(11):
        x, y = path[min(119, i * 10 + phase * 3 + 4)]
        shift = math.sin(i * 1.8 + phase) * (2.5 + i * .45)
        w = 1.4 + (i % 3) * .4
        ellipse(draw, (x + shift - w, y - 1.6, x + shift + w, y + 2.5), (82, 171, 184, 180))
    line(draw, bezier((82, 153), (86, 151), (90, 151), (94, 153)), (80, 169, 162, 125), 1.4)
    ellipse(draw, (83, 156, 87, 158), (100, 177, 172, 130))
    return image


def fertilizer_particles(phase):
    image = canvas("fertilizer-particles")
    path = bezier((78, 5), (55, 19), (27, 51), (7, 114), 120)
    draw = ImageDraw.Draw(image)
    colors = ["#a57946", "#805b3d", "#b78f60", "#746045"]
    for i in range(13):
        x, y = path[min(120, 4 + i * 9 + phase * 3)]
        jitter = math.sin(i * 1.83 + phase * 1.8) * (2 + .3 * i)
        width = [1.6, 2.5, 1.9][i % 3]
        ellipse(draw, (x + jitter - width, y - width * .8, x + jitter + width, y + width), colors[i % 4])
    return image


def sunlight_effect():
    image = canvas("sunlight-effect")
    width, height = image.size

    def feather(length):
        return [round(255 * min(1, min(i, length - i - 1) / (22 * SCALE))) for i in range(length)]

    horizontal = Image.new("L", (width, 1))
    vertical = Image.new("L", (1, height))
    horizontal.putdata(feather(width))
    vertical.putdata(feather(height))
    edges = ImageChops.multiply(horizontal.resize(image.size), vertical.resize(image.size))

    def wash(mask, blur, color):
        layer = Image.new("RGBA", image.size, color)
        layer.putalpha(ImageChops.multiply(mask.filter(ImageFilter.GaussianBlur(blur * SCALE)), edges))
        image.alpha_composite(layer)

    glow_mask = Image.new("L", image.size)
    ellipse(ImageDraw.Draw(glow_mask), (177, 2, 312, 149), 130)
    wash(glow_mask, 27, "#ffcf78")
    beam_mask = Image.new("L", image.size)
    beam_draw = ImageDraw.Draw(beam_mask)
    for polygon, opacity in [([(255, 42), (271, 46), (115, 232), (71, 243)], 92),
                             ([(276, 44), (289, 52), (202, 288), (164, 286)], 94),
                             ([(242, 39), (251, 40), (41, 178), (17, 162)], 70)]:
        beam_draw.polygon(points(polygon), fill=opacity)
    wash(beam_mask, 8, "#ffe6a9")
    return image


def write(name, image, filename=None):
    final = image.resize(PROPS[name]["size"], Image.Resampling.LANCZOS)
    final.save(OUTPUT / f"{filename or name}.webp", quality=91, method=6)
    return final


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    REVIEW.mkdir(parents=True, exist_ok=True)
    props = {"watering-can": watering_can(), "water-stream": water_stream(0),
             "fertilizer-container": fertilizer_container(), "fertilizer-particles": fertilizer_particles(0),
             "sunlight-effect": sunlight_effect()}
    tiles = {name: write(name, artwork) for name, artwork in props.items()}
    for phase, suffix in enumerate(("b", "c"), start=1):
        write("water-stream", water_stream(phase), f"water-stream-{suffix}")
        write("fertilizer-particles", fertilizer_particles(phase), f"fertilizer-particles-{suffix}")
    (ROOT / "scripts/plant-care-props.json").write_text(json.dumps(PROPS, indent=2) + "\n", encoding="utf-8")
    sheet = Image.new("RGBA", (1020, 374), "#e8f4e9")
    draw = ImageDraw.Draw(sheet)
    for name, (x, y) in zip(props, [(24, 45), (207, 45), (348, 45), (524, 45), (670, 45)]):
        draw.text((x, y - 24), name, fill="#2b1704")
        sheet.alpha_composite(tiles[name], (x, y))
        for key in ("outlet", "origin", "target"):
            if key in PROPS[name]:
                px, py = PROPS[name][key]
                draw.ellipse((px + x - 2, py + y - 2, px + x + 2, py + y + 2), outline="#8c4330", width=1)
    sheet.save(REVIEW / "care-props-and-outlets.png")


if __name__ == "__main__":
    main()
