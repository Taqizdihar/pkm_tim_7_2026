"""Extract the original Ikan Mas illustration into the V1 layered textures."""

import hashlib
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
ORIGINALS = ROOT / "public/assets/generated"
PACKAGE = ROOT / "public/assets/pets/mas/v1"
REVIEW = ROOT / ".artifacts/pet-animation/mas-v1"
GEOMETRY = ROOT / "scripts/mas-v1-layers.json"
SIZE = (512, 256)
RESAMPLE = Image.Resampling.LANCZOS
WATER = "#e5f1ee"
INK = "#204344"

MOUTH = (17, 163)
EYE = (69, 136)
TAIL_LOBES = {"upper": (503, 59), "lower": (498, 204), "fork": (465, 129)}
PIVOTS = {
    "body": (133, 131),
    "tail-fin": (416, 132),
    "pelvic-near": (219, 199),
    "mouth-interior": (46, 173),
    "head": (135, 138),
    "gill-cover": (110, 103),
    "barbel-far": (23, 176),
    "jaw-lower": (46, 173),
    "barbel-near": (41, 170),
    "pectoral-near": (142, 163),
}
ANCHORS = [PIVOTS["body"], PIVOTS["pectoral-near"], PIVOTS["pelvic-near"],
           (285, 126), (359, 132), PIVOTS["tail-fin"]]


def polygon(points, feather=0):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask.filter(ImageFilter.GaussianBlur(feather)) if feather else mask


def cut(image, mask):
    result = image.copy()
    result.putalpha(ImageChops.multiply(result.getchannel("A"), mask))
    return result


def remove(mask, cutout):
    return ImageChops.multiply(mask, ImageChops.invert(cutout))


def clone(source, source_box, target_box):
    left, top, right, bottom = target_box
    patch = Image.new("RGBA", SIZE)
    patch.paste(source.crop(source_box).resize((right - left, bottom - top), RESAMPLE), (left, top))
    return patch


def restore_scales(source, fin_mask):
    box = (132, 151, 216, 207)
    flank = source.crop(box)
    donor = source.crop((222, 132, 306, 188)).convert("RGB")
    mask = fin_mask.crop(box)
    channels = []
    # Match the color at the cut without stretching the adjacent rows of scales.
    for original, texture in zip(flank.convert("RGB").split(), donor.split()):
        boundary = ImageChops.subtract(original, texture, offset=128)
        correction = Image.composite(Image.new("L", mask.size, 128), boundary, mask)
        for _ in range(115):
            correction = Image.composite(correction.filter(ImageFilter.BoxBlur(1)), boundary, mask)
        channels.append(ImageChops.add(texture, correction, offset=-128))
    patch = source.copy()
    patch.paste(Image.merge("RGBA", (*channels, flank.getchannel("A"))), box[:2])
    return Image.composite(patch, source, fin_mask)


def extract(source):
    pectoral = polygon([(137, 159), (145, 158), (160, 161), (177, 163), (194, 167),
                        (205, 172), (211, 181), (206, 189), (196, 196), (181, 202),
                        (165, 200), (151, 193), (143, 185), (139, 175)], .8)
    pelvic = polygon([(215, 196), (222, 193), (241, 192), (262, 193), (273, 201),
                      (280, 218), (279, 245), (261, 247), (239, 227), (222, 208)], .8)
    gill = polygon([(101, 99), (120, 102), (132, 113), (140, 127), (141, 141),
                    (137, 154), (129, 169), (117, 179), (105, 183), (90, 183),
                    (95, 173), (100, 154), (102, 128)], 1.3)
    gill_hinge = polygon([(119, 106), (135, 117), (143, 133), (143, 147), (134, 164),
                          (121, 178), (108, 184), (102, 182), (121, 168), (131, 149),
                          (134, 134), (128, 119)], 1.1)

    jaw = polygon([(16, 164), (25, 167), (29, 170), (35, 168), (44, 169), (51, 170),
                   (55, 174), (51, 180), (43, 181), (33, 179), (24, 177), (16, 176)], .55)
    cavity = polygon([(15, 158), (20, 156), (27, 159), (34, 163), (41, 168),
                      (41, 173), (34, 172), (27, 169), (20, 167)], .5)
    near_barbel = polygon([(38, 169), (42, 165), (45, 168), (45, 173), (44, 181),
                           (44, 186), (48, 195), (43, 196), (39, 188), (38, 181)], .55)
    far_barbel = polygon([(21, 175), (25, 173), (28, 176), (25, 180), (22, 184),
                          (23, 191), (20, 192), (18, 188), (18, 183)], .55)
    barbels = ImageChops.lighter(near_barbel, far_barbel)

    flank = restore_scales(source, pectoral)
    flank = cut(flank, ImageChops.invert(pelvic))
    belly = polygon([(211, 194), (231, 190), (253, 190), (271, 193), (268, 197),
                     (257, 199), (241, 200), (227, 201), (216, 201)], .7)
    flank.alpha_composite(cut(clone(source, (209, 181, 274, 194), (209, 188, 274, 201)), belly))

    head_region = polygon([(0, 57), (145, 56), (150, 87), (147, 127), (145, 152),
                           (132, 177), (130, 197), (0, 201)], 1.5)
    cheek = clone(source, (107, 109, 129, 181), (107, 106, 145, 185))
    head_texture = Image.composite(cheek, flank, gill_hinge)
    face_cutout = ImageChops.lighter(ImageChops.lighter(jaw, cavity), barbels)
    head = cut(head_texture, remove(head_region, face_cutout))
    throat = polygon([(34, 169), (46, 167), (55, 170), (62, 174), (60, 179),
                       (48, 180), (39, 178), (34, 174)], .7)
    head_underlay = cut(clone(source, (49, 164, 78, 178), (33, 166, 62, 180)), throat)
    head_underlay.alpha_composite(head)
    lower_lip = clone(source, (31, 171, 39, 178), (38, 169, 47, 181))
    jaw_texture = Image.composite(lower_lip, source, near_barbel)

    # The semicircular overlap limits the change at the peduncle as the fork rotates.
    caudal = polygon([(387, 92), (402, 99), (414, 111), (418, 132), (412, 151),
                      (399, 163), (385, 174), (383, 218), (511, 218), (511, 44), (425, 45)], 1)
    tail_cut = polygon([(412, 94), (423, 103), (432, 117), (435, 132), (432, 148),
                        (421, 162), (406, 172), (395, 219), (511, 219), (511, 43), (438, 46)], 1)
    body_region = polygon([(135, 0), (511, 0), (511, 255), (101, 255), (103, 192),
                           (120, 181), (135, 161), (140, 134), (139, 98), (127, 80)], 2)
    body = cut(flank, remove(body_region, tail_cut))

    layers = {
        "body": (body, 10, "orientation-root"),
        "tail-fin": (cut(source, caudal), 12, "spine-peduncle"),
        "pelvic-near": (cut(source, pelvic), 20, "spine-anterior"),
        "mouth-interior": (cut(source, cavity), 29, "head"),
        "head": (head_underlay, 31, "orientation-root"),
        "gill-cover": (cut(flank, gill), 33, "head"),
        "barbel-far": (cut(source, far_barbel), 34, "jaw-lower"),
        "jaw-lower": (cut(jaw_texture, remove(jaw, far_barbel)), 35, "head"),
        "barbel-near": (cut(source, near_barbel), 36, "head"),
        "pectoral-near": (cut(source, pectoral), 40, "spine-shoulder"),
    }
    interior = clone(source, (21, 161, 33, 167), (13, 151, 50, 185))
    mouth_variants = {}
    for name, depth in [("closed", 169), ("half-open", 176), ("open", 180)]:
        # The cavity overlaps the fixed upper lip and stays in contact with the moving lower lip.
        outline = polygon([(14, 158), (17, 153), (23, 154), (31, 158), (39, 162),
                           (47, 170), (44, 175), (33, depth - 1), (24, depth),
                           (19, depth - 3)], .6)
        mouth_variants[name] = cut(interior, outline)
    return layers, mouth_variants


def write_webp(image, relative):
    path = PACKAGE / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=90, method=6, exact=True)
    with Image.open(path) as result:
        return result.convert("RGBA")


def write_layers(layers, mouth_variants):
    records = []
    neutral = Image.new("RGBA", SIZE)
    for identifier, (image, order, parent) in layers.items():
        alpha = image.getchannel("A")
        if identifier == "mouth-interior":
            for variant in mouth_variants.values():
                alpha = ImageChops.lighter(alpha, variant.getchannel("A"))
        bounds = alpha.getbbox()
        left, top, right, bottom = bounds
        asset = f"layers/{identifier}.webp"
        neutral.alpha_composite(write_webp(image.crop(bounds), asset), (left, top))
        layer = {"id": identifier, "asset": asset, "parent": parent, "bounds": [left, top, right - left, bottom - top],
                 "pivot": PIVOTS[identifier], "zIndex": order}
        if identifier == "mouth-interior":
            layer["variants"] = {}
            for name, variant in mouth_variants.items():
                path = f"variants/mouth-{name}.webp"
                write_webp(variant.crop(bounds), path)
                layer["variants"][name] = path
        records.append(layer)
    write_webp(neutral, "preview.webp")
    return records, neutral


def source_info():
    data = {}
    for name in ("ikan-mas.png", "ikan-mas.webp"):
        path = ORIGINALS / name
        with Image.open(path) as original:
            alpha = original.convert("RGBA").getchannel("A")
            histogram = alpha.histogram()
            data[name] = {"dimensions": original.size, "mode": original.mode, "bytes": path.stat().st_size,
                          "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "alphaBounds": alpha.getbbox(),
                          "alphaBoundsAt5": threshold_mask(alpha, 5).getbbox(),
                          "alphaPixelCounts": {"transparent": histogram[0], "translucent": sum(histogram[1:255]),
                                               "opaque": histogram[255]}}
    return data


def threshold_mask(alpha, threshold):
    return alpha.point(lambda value: 255 if value >= threshold else 0)


def measure_neutral(source, neutral):
    result = {}
    for threshold in (5, 128):
        a = threshold_mask(source.getchannel("A"), threshold)
        b = threshold_mask(neutral.getchannel("A"), threshold)
        intersection = ImageChops.darker(a, b).histogram()[255]
        union = ImageChops.lighter(a, b).histogram()[255]
        result[f"silhouetteIoUAt{threshold}"] = round(intersection / union, 6)
    background = Image.new("RGBA", SIZE, WATER)
    a = Image.alpha_composite(background, source).convert("RGB")
    b = Image.alpha_composite(background, neutral).convert("RGB")
    histogram = ImageChops.difference(a, b).histogram()
    result["meanAbsoluteRgbDifferenceOnWater"] = round(sum(i % 256 * n for i, n in enumerate(histogram)) /
                                                      (SIZE[0] * SIZE[1] * 3), 4)
    return result


def save_cards(name, panels, columns=2, tile=(544, 292)):
    width, height = tile
    rows = (len(panels) + columns - 1) // columns
    sheet = Image.new("RGBA", (columns * width, rows * height), WATER)
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=16)
    for index, (label, picture) in enumerate(panels):
        left, top = index % columns * width + 12, index // columns * height + 8
        draw.text((left, top), label, fill=INK, font=font)
        picture = picture.copy()
        picture.thumbnail((width - 24, height - 35), RESAMPLE)
        sheet.alpha_composite(picture, (left + (width - 24 - picture.width) // 2, top + 25))
    sheet.convert("RGB").save(REVIEW / name)


def write_map(source, name, markers, chain=False):
    canvas = Image.new("RGBA", (1024, 548), WATER)
    canvas.alpha_composite(source.resize((1024, 512), RESAMPLE), (0, 32))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default(size=15)
    draw.text((12, 8), "Ikan Mas V1.0 | koordinat sumber 512 x 256", fill=INK, font=font)
    if chain:
        draw.line([(x * 2, y * 2 + 32) for x, y in ANCHORS], fill="#ffe482", width=2)
    for label, (x, y), (dx, dy) in markers:
        px, py = x * 2, y * 2 + 32
        lx, ly = px + dx, py + dy
        draw.line((px, py, lx + 6, ly + 6), fill="#ffe482", width=2)
        draw.ellipse((px - 4, py - 4, px + 4, py + 4), fill="#a24f2c", outline="white")
        draw.text((lx, ly), f"{label} {x},{y}", fill=INK, font=font, stroke_fill=WATER, stroke_width=2)
    canvas.convert("RGB").save(REVIEW / name)


def write_review(source, layers, variants, neutral, metadata):
    REVIEW.mkdir(parents=True, exist_ok=True)
    with Image.open(ORIGINALS / "ikan-mas.webp") as catalog:
        save_cards("source-reference.png", [("PNG asli dalam ruang 512 x 256", source),
                                             ("WebP katalog 512 x 256", catalog.convert("RGBA"))])
    save_cards("neutral-comparison.png", [("PNG dinormalkan", source), ("Pose netral WebP", neutral)])
    palettes = ["#1fa79e", "#4b7cdd", "#996bd4", "#a5395d", "#ecc64b", "#98c73d", "#8c4631",
                "#de6557", "#ba83ce", "#ed8866"]
    segmentation = source.copy()
    legend = []
    for (name, (picture, _, _)), color in zip(layers.items(), palettes):
        wash = Image.new("RGBA", SIZE, color)
        wash.putalpha(picture.getchannel("A").point(lambda value: value * 40 // 100))
        segmentation.alpha_composite(wash)
        legend.append((name, Image.new("RGBA", (108, 7), color)))
    save_cards("segmentation-map.png", [("Segmentasi anatomi", segmentation)], columns=1)
    save_cards("segmentation-key.png", legend, columns=4, tile=(176, 46))
    panels = [(name, picture.crop(picture.getbbox())) for name, (picture, _, _) in layers.items()]
    panels.extend((f"Mulut {name}", texture.crop(texture.getbbox())) for name, texture in variants.items())
    save_cards("layer-contact-sheet.png", panels, columns=3, tile=(392, 206))
    masks = [(name, picture.getchannel("A").convert("RGBA")) for name, picture in panels]
    save_cards("alpha-mask-contact-sheet.png", masks, columns=3, tile=(392, 206))
    write_map(source, "deformation-anchors.png", [(f"A{i + 1}", anchor, (0, 15)) for i, anchor in enumerate(ANCHORS)],
              chain=True)
    write_map(source, "pivot-map.png", [
        ("Mulut", MOUTH, (1, -57)), ("Mata", EYE, (0, -38)), ("Rahang", PIVOTS["jaw-lower"], (20, 32)),
        ("Kepala", PIVOTS["head"], (16, -40)), ("Insang", PIVOTS["gill-cover"], (-37, -28)),
        ("Sungut dekat", PIVOTS["barbel-near"], (7, 84)), ("Sungut jauh", PIVOTS["barbel-far"], (-36, 45)),
        ("Sirip dada", PIVOTS["pectoral-near"], (37, 13)), ("Sirip perut", PIVOTS["pelvic-near"], (-38, 49)),
        ("Pangkal ekor", PIVOTS["tail-fin"], (-77, -49)), ("Belahan", TAIL_LOBES["fork"], (-38, 36)),
        ("Ujung atas", TAIL_LOBES["upper"], (-133, -39)), ("Ujung bawah", TAIL_LOBES["lower"], (-147, 38)),
    ])
    exploded = Image.new("RGBA", (1060, 557), WATER)
    draw = ImageDraw.Draw(exploded)
    font = ImageFont.load_default(size=16)
    draw.text((14, 12), "Lapisan anatomi Ikan Mas V1.0", fill=INK, font=font)
    positions = {"body": (256, 43), "tail-fin": (789, 128), "head": (35, 79), "gill-cover": (207, 327),
                 "jaw-lower": (28, 376), "mouth-interior": (28, 318), "pectoral-near": (515, 378),
                 "pelvic-near": (346, 394), "barbel-far": (33, 435), "barbel-near": (93, 434)}
    for name, (texture, _, _) in layers.items():
        crop = texture.crop(texture.getbbox())
        crop = crop.resize((round(crop.width * 1.3), round(crop.height * 1.3)), RESAMPLE)
        left, top = positions[name]
        exploded.alpha_composite(crop, (left, top))
        draw.text((left, top + crop.height + 4), name, fill=INK, font=font)
    exploded.convert("RGB").save(REVIEW / "exploded-layers.png")
    (REVIEW / "anatomy.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf8")


def main():
    with Image.open(ORIGINALS / "ikan-mas.png") as original:
        source = original.convert("RGBA").resize(SIZE, RESAMPLE)
    source.putalpha(source.getchannel("A").point(lambda value: value if value >= 5 else 0))
    layers, variants = extract(source)
    records, neutral = write_layers(layers, variants)
    geometry = {
        "sourceDimensions": SIZE,
        "normalizedAlphaBounds": source.getchannel("A").getbbox(),
        "sourceFiles": source_info(),
        "mouthContact": MOUTH,
        "tailTip": TAIL_LOBES["upper"],
        "tailLobes": TAIL_LOBES,
        "eyeCenter": EYE,
        "bodyAnchors": ANCHORS,
        "pivots": PIVOTS,
        "layers": records,
        "neutralMetrics": measure_neutral(source, neutral),
    }
    GEOMETRY.write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf8")
    write_review(source, layers, variants, neutral, geometry)


if __name__ == "__main__":
    main()
