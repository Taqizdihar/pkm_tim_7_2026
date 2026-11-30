"""Extract rooted Kangkung textures and the matching wilted still from the catalog PNG."""

from hashlib import sha256
import json
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/assets/generated"
PACKAGE = ROOT / "public/assets/pets/kangkung/v1"
REVIEW = ROOT / ".artifacts/pet-animation/kangkung-v1"
GEOMETRY = ROOT / "scripts/kangkung-v1-layers.json"
SIZE = (512, 560)
RESAMPLE = Image.Resampling.LANCZOS
GROUND, INK = "#edf4e1", "#244135"

SOIL = (245, 474)
BEND = (287, 283)
SHOOTS = {
    "shoot-left-rear": (217, 449), "shoot-center": (244, 461),
    "shoot-right": (271, 452), "shoot-left-front": (229, 453),
}
LEAVES = {
    "leaf-top-left": ("shoot-left-front", (183, 115), (236, 17), [
        (170, 118), (168, 97), (178, 65), (192, 46), (212, 24), (228, 11), (237, 10), (242, 15),
        (227, 39), (227, 57), (224, 72), (219, 85), (214, 90), (202, 93), (202, 110), (194, 121),
    ]),
    "leaf-upper-right": ("shoot-right", (355, 125), (503, 176), [
        (342, 120), (355, 118), (367, 115), (382, 114), (399, 109), (429, 110), (452, 117),
        (474, 135), (498, 160), (508, 179), (495, 176), (476, 160), (461, 147), (432, 132),
        (408, 129), (388, 126), (370, 129), (355, 137), (343, 133),
    ]),
    "leaf-lower-left": ("shoot-left-rear", (175, 283), (48, 362), [
        (44, 368), (57, 340), (76, 315), (96, 287), (108, 279), (124, 271), (148, 267),
        (169, 268), (180, 272), (191, 281), (198, 291), (195, 300), (185, 300), (178, 290),
        (168, 288), (153, 291), (138, 297), (124, 305), (106, 323), (89, 335), (66, 351),
    ]),
    "leaf-wide-left": ("shoot-left-front", (148, 189), (4, 258), [
        (0, 265), (14, 235), (35, 214), (55, 193), (80, 176), (100, 171), (117, 173),
        (123, 168), (133, 168), (145, 174), (150, 178),
        (154, 183), (162, 182), (174, 203), (165, 205), (153, 200), (142, 213), (134, 243),
        (128, 241), (126, 224), (119, 213), (107, 202), (92, 201), (71, 206), (52, 218), (30, 239),
    ]),
    "leaf-top-center": ("shoot-center-upper", (311, 134), (236, 3), [
        (228, 0), (249, 0), (265, 10), (283, 26), (294, 42), (307, 56), (319, 73),
        (347, 45), (393, 43), (458, 47), (460, 71), (415, 72), (387, 82),
        (362, 88), (342, 96), (328, 98), (332, 107), (339, 126), (344, 141), (335, 145), (320, 134), (310, 143),
        (295, 152), (277, 158), (279, 134), (280, 113), (278, 90), (273, 70), (273, 49),
        (269, 35), (253, 21), (241, 11),
    ]),
    "leaf-lower-right": ("shoot-right", (349, 228), (495, 316), [
        (337, 222), (349, 210), (367, 199), (382, 199), (400, 199), (419, 203), (432, 215),
        (443, 224), (454, 240), (472, 258), (484, 280), (500, 322), (481, 312), (461, 287),
        (436, 268), (417, 255), (401, 246), (383, 241), (376, 245), (371, 260), (365, 277),
        (359, 273), (353, 253), (350, 240), (337, 235),
    ]),
}
WILTED = {
    "shoot-left-front": -2.2, "shoot-left-rear": -1.7, "shoot-center": 1, "shoot-right": 1.8,
    "shoot-center-upper": .65,
    "leaf-top-center": -9, "leaf-top-left": 11, "leaf-upper-right": 15, "leaf-lower-right": 14,
    "leaf-lower-left": -13, "leaf-wide-left": -12,
}


def polygon(points):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask


def left_of(points):
    return polygon([(0, 0), *points, (0, SIZE[1])])


def subtract(first, second):
    return ImageChops.multiply(first, ImageChops.invert(second))


def source_texture(source, mask):
    image = source.copy()
    image.putalpha(ImageChops.multiply(source.getchannel("A"), mask))
    return image


def extract(source):
    left = left_of([(178, 0), (174, 136), (171, 198), (174, 227), (183, 246), (184, 270),
                    (194, 295), (199, 324), (202, 349), (208, 379), (212, 409), (213, 439),
                    (217, 468), (217, 560)])
    middle = left_of([(224, 0), (217, 105), (204, 150), (206, 185), (192, 217), (201, 237),
                      (206, 250), (221, 275), (232, 303), (236, 331), (241, 371), (240, 401),
                      (238, 436), (235, 474), (235, 560)])
    right = left_of([(342, 0), (337, 109), (340, 141), (331, 170), (322, 199), (328, 222),
                     (321, 240), (305, 264), (302, 299), (296, 322), (288, 351), (276, 382),
                     (269, 414), (261, 442), (260, 480), (260, 560)])
    roots = polygon([(0, 433), (193, 434), (205, 440), (213, 438), (215, 450), (222, 455),
                     (233, 449), (237, 465), (244, 470), (250, 464), (253, 455), (263, 449),
                     (268, 453), (275, 447), (281, 439), (293, 433), (512, 430), (512, 560), (0, 560)])
    central = subtract(right, middle)
    lower = polygon([(0, 284), (231, 285), (248, 281), (264, 284), BEND, (302, 290),
                     (512, 290), (512, 560), (0, 560)])
    components = [
        ("shoot-left-rear", "soil-root", SHOOTS["shoot-left-rear"], left),
        ("shoot-center", "soil-root", SHOOTS["shoot-center"], ImageChops.multiply(central, lower)),
        ("shoot-center-upper", "shoot-center", BEND, subtract(central, lower)),
        ("shoot-right", "soil-root", SHOOTS["shoot-right"], ImageChops.invert(right)),
        ("shoot-left-front", "soil-root", SHOOTS["shoot-left-front"], ImageChops.lighter(subtract(middle, left),
            polygon([(145, 183), (152, 185), (158, 189), (166, 196), (174, 205), (183, 221),
                     (178, 225), (168, 210), (158, 199), (147, 194)]))),
        *((name, parent, pivot, polygon(outline)) for name, (parent, pivot, _, outline) in LEAVES.items()),
        ("soil-root", None, SOIL, roots),
    ]

    # Reserve the opaque attachment overlaps behind their foreground anatomy.
    covered = Image.new("L", SIZE)
    opaque = source.getchannel("A").point(lambda value: 255 if value >= 210 else 0)
    textures = []
    for index, (name, parent, pivot, region) in reversed(list(enumerate(components))):
        visible = subtract(region, covered)
        overlap = ImageChops.multiply(visible.filter(ImageFilter.MaxFilter(13)), covered)
        overlap = ImageChops.multiply(overlap, opaque)
        matte = ImageChops.lighter(visible, overlap.filter(ImageFilter.GaussianBlur(.8)))
        textures.append((name, parent, pivot, index * 2, source_texture(source, matte)))
        covered = ImageChops.lighter(covered, region)
    return list(reversed(textures))


def wilted_texture(image, point, origin):
    texture = image.copy()
    pixels = texture.load()
    if point:
        point = point[0] - origin[0], point[1] - origin[1]
    for y in range(texture.height):
        for x in range(texture.width):
            red, green, blue, alpha = pixels[x, y]
            if not alpha:
                pixels[x, y] = (0, 0, 0, 0)
                continue
            near_tip = max(0, 1 - ((x - point[0]) ** 2 + (y - point[1]) ** 2) ** .5 / 67) if point else 0
            leaf = min(1, max(0, (green - blue - 11) / 30)) * min(1, max(0, (green - red + 14) / 24))
            warm = leaf * (1 + near_tip * .38)
            pixels[x, y] = (min(255, round(red + (green - red) * .39 * leaf + 10 * warm)),
                            max(0, round(green - 13 * warm)),
                            min(255, round(blue + 11 * leaf + near_tip * 3)), alpha)
    return texture


def webp(image, path):
    path = PACKAGE / path
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=89, method=6, exact=True)
    with Image.open(path) as output:
        return output.convert("RGBA")


def transformed(image, transforms):
    a, b, c, d, x, y = transforms
    return image.transform(SIZE, Image.Transform.AFFINE, (a, b, -a*x-b*y, c, d, -c*x-d*y),
                           resample=Image.Resampling.BICUBIC)


def pose_matrices(layers):
    matrices = {None: (1, 0, 0, 1, 0, 0), "soil-root": (1, 0, 0, 1, 0, 0)}
    for name, parent, (x, y), _, _ in layers:
        angle = radians(WILTED.get(name, 0))
        cn, sn = cos(angle), sin(angle)
        tx, ty = x - cn*x + sn*y, y - sn*x - cn*y
        a, b, c, d, px, py = matrices[parent]
        matrices[name] = (a*cn+c*sn, b*cn+d*sn, c*cn-a*sn, d*cn-b*sn,
                          a*tx+c*ty+px, b*tx+d*ty+py)
    return matrices


def write_assets(layers):
    records = []
    neutral, wilted = Image.new("RGBA", SIZE), Image.new("RGBA", SIZE)
    transforms = pose_matrices(layers)
    for name, parent, pivot, order, source in layers:
        x, y, r, b = bounds = source.getbbox()
        record = {"id": name, "parent": parent, "pivot": pivot, "bounds": (x, y, r-x, b-y), "zIndex": order}
        asset = f"layers/{name}.webp"
        decoded = webp(source.crop(bounds), asset)
        records.append({**record, "asset": asset})
        neutral.alpha_composite(decoded, (x, y))
        flat = Image.new("RGBA", SIZE)
        flat.paste(decoded, (x, y))
        wilted.alpha_composite(transformed(flat, transforms[name]))
        if name in WILTED:
            _, _, tip, _ = LEAVES.get(name, (None, None, None, None))
            tint = wilted_texture(source.crop(bounds), tip, (x, y))
            variant = f"variants/{name}-wilted.webp"
            flat = Image.new("RGBA", SIZE)
            flat.paste(webp(tint, variant), (x, y))
            wilted.alpha_composite(transformed(flat, transforms[name]))
            records.append({**record, "id": f"{name}-wilted", "parent": name, "zIndex": order + 1,
                            "asset": variant, "defaults": {"opacity": 0}})
    webp(neutral, "preview.webp")
    webp(wilted, "wilted.webp")
    return records, neutral, wilted


def source_info(path):
    with Image.open(path) as image:
        alpha = image.convert("RGBA").getchannel("A")
        histogram = alpha.histogram()
        return {"dimensions": image.size, "mode": image.mode, "bytes": path.stat().st_size,
                "sha256": sha256(path.read_bytes()).hexdigest(), "alphaBounds": alpha.getbbox(),
                "alphaBoundsAt5": alpha.point(lambda value: 255 if value >= 5 else 0).getbbox(),
                "alphaPixelCounts": {"transparent": histogram[0], "translucent": sum(histogram[1:255]),
                                     "opaque": histogram[255]}}


def fidelity(source, neutral):
    result = {}
    for cutoff in (5, 128):
        a, b = (image.getchannel("A").point(lambda value: 255 if value >= cutoff else 0)
                for image in (source, neutral))
        overlap = ImageChops.darker(a, b).histogram()[255]
        union = ImageChops.lighter(a, b).histogram()[255]
        result[f"silhouetteIoUAt{cutoff}"] = round(overlap / union, 6)
    flat = [Image.alpha_composite(Image.new("RGBA", SIZE, GROUND), image).convert("RGB") for image in (source, neutral)]
    histogram = ImageChops.difference(*flat).histogram()
    result["meanAbsoluteRgbDifference"] = round(sum(i % 256 * n for i, n in enumerate(histogram)) / (SIZE[0]*SIZE[1]*3), 4)
    return result


def sheet(filename, panels, columns=2, tile=(296, 330), spaced=False):
    w, h = tile
    canvas = Image.new("RGBA", (w*columns, h*((len(panels)+columns-1)//columns)), GROUND)
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default(size=16)
    for index, (label, picture) in enumerate(panels):
        left, top = index % columns*w, index // columns*h
        draw.text((left + 10, top + 7), label, fill=INK, font=font)
        if spaced:
            draw.rounded_rectangle((left + 6, top + 27, left + w - 6, top + h - 6), radius=7, outline="#bbcbaa")
        picture = picture.copy()
        picture.thumbnail((w-24, h-33), RESAMPLE)
        canvas.alpha_composite(picture, (left + (w-picture.width)//2, top + 28))
    canvas.convert("RGB").save(REVIEW / filename)


def write_review(source, layers, preview, wilted, geometry):
    REVIEW.mkdir(parents=True, exist_ok=True)
    with Image.open(SOURCE / "kangkung.webp") as catalog:
        sheet("source-reference.png", [("PNG dalam ruang 512 × 560", source), ("WebP katalog", catalog.convert("RGBA"))])
    sheet("neutral-comparison.png", [("PNG asli", source), ("Rig WebP", preview)])
    sheet("normal-vs-wilted.png", [("Normal", preview), ("Perlu dirawat", wilted)])
    layer_tiles = [(name, image.crop(image.getbbox())) for name, _, _, _, image in layers]
    sheet("layer-contact-sheet.png", layer_tiles, columns=4)
    sheet("alpha-mask-contact-sheet.png", [(name, image.getchannel("A").convert("RGBA")) for name, image in layer_tiles], columns=4)
    sheet("exploded-layers.png", [(name, image) for name, _, _, _, image in layers], columns=4, spaced=True)
    segmentation = source.copy()
    colors = ["#2483a9", "#864385", "#997098", "#e98b1d", "#bd4d22", "#469a84", "#af517d", "#5e70bc", "#986a25",
              "#e3b325", "#a73c4e", "#69563d"]
    legend = []
    for color, (name, _, _, _, image) in zip(colors, layers):
        mask = Image.new("RGBA", SIZE, color)
        mask.putalpha(image.getchannel("A").point(lambda value: value * 55 // 100))
        segmentation.alpha_composite(mask)
        legend.append((name, Image.new("RGBA", (130, 7), color)))
    sheet("segmentation-map.png", [("Segmentasi Kangkung", segmentation)], columns=1, tile=(550, 610))
    sheet("segmentation-key.png", legend, columns=3, tile=(174, 49))
    for filename, anchors in [("pivot-map.png", geometry["pivots"]), ("root-anchor-map.png", {**SHOOTS, "soil-target": SOIL})]:
        canvas = Image.new("RGBA", (780, 595), GROUND)
        canvas.alpha_composite(source, (130, 18))
        draw = ImageDraw.Draw(canvas)
        font = ImageFont.load_default(size=14)
        for i, (label, (x, y)) in enumerate(anchors.items()):
            tx = 8 if i % 2 == 0 else 579
            ty = 22+i*46 if len(anchors) > 6 else 340+i*37
            x += 130
            y += 18
            draw.line((x, y, tx + (149 if tx == 8 else 0), ty + 7), fill="#655639", width=1)
            draw.ellipse((x-4, y-4, x+4, y+4), fill="#bd4d22", outline="white")
            draw.text((tx, ty), f"{label} {x-130},{y-18}", fill=INK, font=font, stroke_width=1, stroke_fill=GROUND)
        canvas.convert("RGB").save(REVIEW / filename)
    (REVIEW / "anatomy.json").write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf8")


def main():
    with Image.open(SOURCE / "kangkung.png") as original:
        source = original.convert("RGBA").resize(SIZE, RESAMPLE)
    source.putalpha(source.getchannel("A").point(lambda value: value if value >= 5 else 0))
    layers = extract(source)
    records, neutral, wilted = write_assets(layers)
    leaf_tips = [{"layer": name, "point": tip} for name, (_, _, tip, _) in LEAVES.items()]
    geometry = {
        "sourceDimensions": SIZE, "normalizedAlphaBounds": source.getbbox(),
        "sourceFiles": {name: source_info(SOURCE / name) for name in ("kangkung.png", "kangkung.webp")},
        "rootContacts": list(SHOOTS.values()), "soilTarget": SOIL,
        "stemChains": [{"label": label, "layers": (["shoot-center"] if parent == "shoot-center-upper" else []) + [parent, leaf]}
                        for label, (leaf, (parent, _, _, _)) in zip(
            ("Kiri atas", "Kanan atas", "Kiri bawah", "Kiri depan", "Tengah atas", "Kanan bawah"), LEAVES.items())],
        "pivots": {name: pivot for name, _, pivot, _, _ in layers},
        "leafTips": leaf_tips, "canopy": leaf_tips[:2] + leaf_tips[4:5],
        "layers": records, "wiltedLayers": [f"{name}-wilted" for name in WILTED], "wiltedPose": WILTED,
        "neutralMetrics": fidelity(source, neutral),
    }
    GEOMETRY.write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf8")
    write_review(source, layers, neutral, wilted, geometry)


if __name__ == "__main__":
    main()
