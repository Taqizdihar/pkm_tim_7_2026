"""Extract the approved Lele PNG into a normalized, layered side profile."""

import hashlib
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
ORIGINALS = ROOT / "public/assets/generated"
TARGET = ROOT / "public/assets/pets/lele/v1"
REVIEW = ROOT / ".artifacts/pet-animation/lele-v1"
METADATA = ROOT / "scripts/lele-v1-layers.json"
SIZE = (512, 171)
RESAMPLE = Image.Resampling.LANCZOS
INK = "#254850"
WATER = "#e4f6f3"

PIVOTS = {
    "head": (165, 86),
    "gill-cover": (166, 73),
    "jaw-lower": (96, 105),
    "mouth-interior": (96, 105),
    "body": (155, 86),
    "pectoral-near": (171, 101),
    "pelvic-near": (278, 105),
    "tail-fin": (456, 84),
    "barbel-upper": (68, 82),
    "barbel-upper-tip": (37, 65),
    "barbel-lower": (60, 92),
    "barbel-lower-tip": (29, 98),
    "barbels-chin": (63, 105),
}
BODY_ANCHORS = [(155, 86), (171, 101), (228, 86), (278, 105), (366, 82), (456, 84)]
CONTACT = (59, 98)


def polygon(points, feather=0):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask.filter(ImageFilter.GaussianBlur(feather)) if feather else mask


def strip(start, stop):
    return polygon([(start, 0), (stop, 0), (stop, SIZE[1] - 1), (start, SIZE[1] - 1)])


def strand(points, width=7):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).line(points, fill=255, width=width, joint="curve")
    return mask.filter(ImageFilter.GaussianBlur(.65))


def union(*masks):
    result = masks[0]
    for mask in masks[1:]:
        result = ImageChops.lighter(result, mask)
    return result


def subtract(mask, cutout):
    return ImageChops.multiply(mask, ImageChops.invert(cutout))


def cut(image, mask):
    piece = image.copy()
    piece.putalpha(ImageChops.multiply(piece.getchannel("A"), mask))
    return piece


def texture_patch(source, source_box, target_box, mask):
    x0, y0, x1, y1 = target_box
    patch = source.crop(source_box).resize((x1 - x0, y1 - y0), RESAMPLE)
    image = Image.new("RGBA", SIZE)
    image.paste(patch, (x0, y0))
    return cut(image, mask)


def save_texture(image, relative, lossless=False):
    path = TARGET / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=89, method=6, lossless=lossless, exact=True)


def anatomy(source):
    upper = strand([(3, 53), (11, 50), (23, 55), (37, 65), (49, 73), (68, 82)])
    lower = strand([(3, 118), (8, 108), (17, 103), (29, 98), (43, 95), (60, 92)])
    chin = union(
        strand([(66, 105), (50, 117), (36, 127), (28, 138)]),
        strand([(68, 108), (60, 120), (54, 133), (51, 146)]),
        strand([(80, 110), (78, 123), (75, 138), (78, 153)]),
        strand([(89, 110), (89, 122), (93, 134), (96, 140)]),
        strand([(94, 107), (98, 118), (101, 132), (105, 147), (104, 155)]),
        strand([(107, 111), (116, 120), (131, 132), (149, 140)]),
    )
    # Keep the thin distal strands outside the cheek and move the jaw roots with the mouth.
    chin = subtract(chin, polygon([(69, 102), (153, 104), (163, 114), (113, 118), (88, 114)], .5))
    cavity = polygon([(54, 98), (61, 96), (76, 99), (91, 102), (105, 107), (101, 111), (84, 111), (67, 107), (57, 105)], .35)
    jaw = polygon([(55, 104), (69, 106), (87, 111), (102, 107), (110, 112), (101, 117), (77, 114), (63, 112), (57, 109)], .4)
    gill = polygon([(150, 65), (164, 65), (177, 75), (175, 94), (160, 111), (147, 113), (149, 103), (156, 92), (161, 82)], 1.5)
    pectoral = polygon([(159, 101), (173, 95), (184, 96), (204, 97), (214, 104), (221, 119), (224, 135), (204, 135), (181, 127), (156, 114)], .45)
    pelvic = polygon([(272, 104), (285, 101), (300, 105), (308, 115), (311, 126), (291, 125), (279, 118), (270, 111)], .45)
    tail = polygon([(449, 62), (480, 51), (511, 46), (511, 126), (477, 126), (450, 104)], 1.3)

    head_outline = polygon([(50, 90), (62, 81), (90, 66), (136, 51), (174, 44),
                            (174, 122), (135, 124), (99, 118), (63, 114), (50, 104)], .6)
    head_body = subtract(head_outline, union(upper, lower, chin, cavity, jaw, pectoral))
    cheek = polygon([(147, 66), (163, 67), (171, 78), (168, 96), (155, 110), (145, 112), (151, 99), (158, 88), (159, 78)], 1.6)
    head = cut(source, subtract(head_body, cheek))
    face_patch = texture_patch(source, (130, 64, 151, 111), (147, 64, 173, 112), cheek)
    face_patch.alpha_composite(head)

    trunk_outline = subtract(strip(153, 467), union(pectoral, pelvic))
    under_pectoral = ImageChops.multiply(
        pectoral, polygon([(160, 98), (224, 97), (224, 114), (189, 114), (164, 117), (159, 112)], 1.1))
    under_pelvic = ImageChops.multiply(
        pelvic, polygon([(268, 101), (306, 101), (306, 106), (286, 109), (270, 110)], 1))
    trunk = texture_patch(source, (221, 95, 268, 115), (157, 95, 225, 119), under_pectoral)
    trunk.alpha_composite(texture_patch(source, (250, 100, 272, 111), (270, 99, 309, 111), under_pelvic))
    trunk.alpha_composite(cut(source, trunk_outline))

    visible = {
        "body": (trunk, 10, "fish-root"),
        "tail-fin": (cut(source, tail), 12, "fish-root"),
        "barbel-upper": (cut(source, ImageChops.multiply(upper, strip(34, 71))), 18, "head"),
        "barbel-upper-tip": (cut(source, ImageChops.multiply(upper, strip(0, 39))), 19, "barbel-upper"),
        "barbel-lower": (cut(source, ImageChops.multiply(lower, strip(27, 66))), 20, "head"),
        "barbel-lower-tip": (cut(source, ImageChops.multiply(lower, strip(0, 31))), 21, "barbel-lower"),
        "pelvic-near": (cut(source, pelvic), 23, "fish-root"),
        "barbels-chin": (cut(source, chin), 27, "jaw-lower"),
        "mouth-interior": (cut(source, cavity), 31, "head"),
        "head": (face_patch, 33, "fish-root"),
        "gill-cover": (cut(source, gill), 34, "head"),
        "jaw-lower": (cut(source, jaw), 35, "head"),
        "pectoral-near": (cut(source, pectoral), 40, "fish-root"),
    }
    variants = {}
    for name, depth in [("half-open", 117), ("open", 122)]:
        mouth = polygon([(54, 98), (68, 96), (87, 101), (106, 107),
                         (101, 113), (79, depth), (63, depth - 3), (55, 108)], .55)
        interior = texture_patch(source, (63, 100, 87, 106), (52, 95, 108, depth + 2), mouth)
        variants[name] = interior
    return visible, variants


def write_layers(visible, mouth_variants):
    records = []
    preview = Image.new("RGBA", SIZE)
    for identifier, (image, order, parent) in visible.items():
        preview.alpha_composite(image)
        if identifier == "mouth-interior":
            left, top, right, bottom = ImageChops.lighter(
                image.getchannel("A"), union(*(variant.getchannel("A") for variant in mouth_variants.values()))
            ).getbbox()
        else:
            left, top, right, bottom = image.getbbox()
        bbox = (left, top, right, bottom)
        asset = f"layers/{identifier}.webp"
        save_texture(image.crop(bbox), asset)
        layer = {
            "id": identifier, "asset": asset, "parent": parent,
            "bounds": [left, top, right - left, bottom - top],
            "pivot": PIVOTS[identifier], "zIndex": order,
        }
        if identifier == "mouth-interior":
            layer["variants"] = {}
            for name, variant in mouth_variants.items():
                relative = f"variants/mouth-{name}.webp"
                save_texture(variant.crop(bbox), relative)
                layer["variants"][name] = relative
        records.append(layer)
    save_texture(preview, "preview.webp")
    return records, preview


def write_props():
    def prop(name, size, painter):
        zoom = 3
        picture = Image.new("RGBA", tuple(dimension * zoom for dimension in size))
        painter(ImageDraw.Draw(picture), zoom)
        save_texture(picture.resize(size, RESAMPLE), f"props/{name}.webp", lossless=True)

    def pellet(draw, scale):
        draw.ellipse((scale, scale, 10 * scale, 10 * scale), fill=(107, 78, 53, 255))
        draw.ellipse((2 * scale, scale, 8 * scale, 6 * scale), fill=(158, 118, 82, 245))
        draw.ellipse((3 * scale, 2 * scale, 5 * scale, 3 * scale), fill=(201, 155, 108, 245))

    def bubbles(draw, scale):
        for x, y, radius in [(8, 24, 5), (19, 12, 4), (11, 4, 2)]:
            draw.ellipse(tuple(bound * scale for bound in (x - radius, y - radius, x + radius, y + radius)),
                         fill=(184, 232, 221, 47), outline=(79, 159, 152, 176), width=scale)
            draw.point(((x - 1) * scale, (y - 1) * scale), fill=(255, 255, 255, 245))

    def flow(draw, scale):
        routes = [
            [(3, 9), (38, 6), (79, 12), (115, 17), (155, 10), (181, 10)],
            [(8, 23), (52, 20), (91, 26), (129, 28), (171, 23)],
        ]
        for index, route in enumerate(routes):
            points = [(x * scale, y * scale) for x, y in route]
            draw.line(points, fill=(46, 141, 144, 172 - index * 30), width=scale * 3, joint="curve")

    def cleanup(draw, scale):
        draw.arc((2 * scale, 3 * scale, 124 * scale, 35 * scale), 13, 161,
                 fill=(72, 152, 143, 158), width=scale * 3)
        draw.arc((21 * scale, 2 * scale, 105 * scale, 29 * scale), 16, 155,
                 fill=(78, 140, 131, 110), width=scale * 2)
        for x, y in [(47, 16), (77, 15), (94, 10)]:
            draw.ellipse(tuple(bound * scale for bound in (x - 1, y - 1, x + 1, y + 1)),
                         fill=(61, 134, 122, 113))

    prop("pellet", (12, 12), pellet)
    prop("bubbles", (27, 34), bubbles)
    prop("water-flow", (186, 34), flow)
    prop("cleanup", (130, 40), cleanup)


def source_metadata():
    fields = {}
    for name in ["lele.png", "lele.webp"]:
        path = ORIGINALS / name
        with Image.open(path) as original:
            rgba = original.convert("RGBA")
            alpha = rgba.getchannel("A")
            histogram = alpha.histogram()
            fields[name] = {
                "dimensions": list(rgba.size),
                "mode": original.mode,
                "bytes": path.stat().st_size,
                "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                "alphaBounds": alpha.getbbox(),
                "alphaPixelCounts": {"transparent": histogram[0], "translucent": sum(histogram[1:255]),
                                     "opaque": histogram[255]},
            }
    return fields


def write_review(source, visible, reconstructed, metadata):
    REVIEW.mkdir(parents=True, exist_ok=True)
    font = ImageFont.load_default(size=15)

    comparison = Image.new("RGB", (544, 434), WATER)
    draw = ImageDraw.Draw(comparison)
    for index, (label, piece) in enumerate([
        ("Original PNG normalized to 512 x 171", source),
        ("Reconstructed neutral pose", reconstructed),
    ]):
        y = index * 218
        draw.text((16, y + 13), label, font=font, fill=INK)
        comparison.paste(piece, (16, y + 33), piece.getchannel("A"))
    comparison.save(REVIEW / "neutral-comparison.png")

    map_image = Image.new("RGB", (1024, 382), WATER)
    fish = source.resize((1024, 342), RESAMPLE)
    map_image.paste(fish, (0, 35), fish.getchannel("A"))
    draw = ImageDraw.Draw(map_image)
    draw.text((14, 8), "Lele source pivots and bend anchors (2x normalized coordinates)", font=font, fill=INK)
    draw.line([(x * 2, y * 2 + 35) for x, y in BODY_ANCHORS], fill="#006b63", width=2)
    for index, (x, y) in enumerate(BODY_ANCHORS):
        px, py = x * 2, y * 2 + 35
        draw.ellipse((px - 5, py - 5, px + 5, py + 5), fill="#0b766d", outline="white", width=2)
        draw.text((px - 14, py - 22), f"A{index + 1}", font=font, fill="white", stroke_fill=INK, stroke_width=1)
    annotations = [
        ("Mouth contact", CONTACT, (13, 268)),
        ("Jaw hinge", PIVOTS["jaw-lower"], (148, 280)),
        ("Head", PIVOTS["head"], (252, 141)),
        ("Gill cover", PIVOTS["gill-cover"], (385, 112)),
        ("Pectoral", PIVOTS["pectoral-near"], (378, 268)),
        ("Pelvic", PIVOTS["pelvic-near"], (519, 277)),
        ("Caudal joint", PIVOTS["tail-fin"], (867, 263)),
        ("Upper barbel root", PIVOTS["barbel-upper"], (39, 121)),
        ("Upper tip joint", PIVOTS["barbel-upper-tip"], (16, 158)),
        ("Lower tip joint", PIVOTS["barbel-lower-tip"], (13, 217)),
    ]
    for label, (x, y), label_at in annotations:
        point = (x * 2, y * 2 + 35)
        draw.line([point, (label_at[0] + 12, label_at[1] + 8)], fill="#d58c3d", width=2)
        draw.ellipse((point[0] - 4, point[1] - 4, point[0] + 4, point[1] + 4), fill="#d58c3d", outline="white")
        draw.text(label_at, label, font=font, fill=INK, stroke_width=1, stroke_fill=WATER)
    map_image.save(REVIEW / "pivot-map.png")

    segmentation = Image.new("RGBA", (1024, 425), WATER)
    segmentation.alpha_composite(fish, (0, 44))
    key = [
        (("head",), "#eab669", "Head"),
        (("body",), "#64beb6", "Continuous trunk, dorsal and anal fins"),
        (("tail-fin",), "#84aaef", "Caudal fin"),
        (("pectoral-near",), "#eba288", "Pectoral fin"),
        (("pelvic-near",), "#af95cf", "Pelvic fin"),
        (("jaw-lower", "barbel-upper", "barbel-upper-tip", "barbel-lower", "barbel-lower-tip", "barbels-chin"),
         "#e68489", "Jaw and barbels"),
    ]
    for pieces, color, _ in key:
        mask = union(*(visible[part][0].getchannel("A") for part in pieces))
        color_layer = Image.new("RGBA", fish.size, color)
        color_layer.putalpha(mask.resize(fish.size, RESAMPLE).point(lambda alpha: alpha * 38 // 100))
        segmentation.alpha_composite(color_layer, (0, 44))
    draw = ImageDraw.Draw(segmentation)
    draw.text((16, 12), "Original Lele artwork and extracted anatomical regions", font=font, fill=INK)
    for x, (_, color, label) in zip((16, 118, 424, 547, 673, 793), key):
        draw.rectangle((x, 387, x + 13, 400), fill=color)
        draw.text((x + 21, 386), label, font=font, fill=INK)
    segmentation.convert("RGB").save(REVIEW / "segmentation-map.png")

    contact = Image.new("RGB", (1068, 1088), WATER)
    draw = ImageDraw.Draw(contact)
    for index, (name, (piece, _, _)) in enumerate(visible.items()):
        col, row = index % 2, index // 2
        x, y = col * 534 + 9, row * 154 + 4
        draw.rectangle((x, y, x + 520, y + 148), outline="#81a8a3")
        draw.text((x + 7, y + 6), name, font=font, fill=INK)
        display = piece.resize((387, 129), RESAMPLE)
        contact.paste(display, (x + 67, y + 18), display.getchannel("A"))
    contact.save(REVIEW / "layer-contact-sheet.png")

    exploded = Image.new("RGB", (1000, 530), WATER)
    draw = ImageDraw.Draw(exploded)
    draw.text((16, 15), "Lele V1.0 exploded layers", font=font, fill=INK)
    positions = {
        "body": (300, 113), "tail-fin": (827, 158), "head": (119, 154), "gill-cover": (161, 104),
        "mouth-interior": (56, 234), "jaw-lower": (145, 247), "pectoral-near": (347, 323),
        "pelvic-near": (568, 304), "barbel-upper": (53, 68), "barbel-upper-tip": (17, 126),
        "barbel-lower": (43, 198), "barbel-lower-tip": (13, 261), "barbels-chin": (95, 355),
    }
    for identifier, (piece, _, _) in visible.items():
        left, top, right, bottom = piece.getbbox()
        extract = piece.crop((left, top, right, bottom))
        zoom = 1.7 if identifier == "body" else 2
        extract = extract.resize((int(extract.width * zoom), int(extract.height * zoom)), RESAMPLE)
        x, y = positions[identifier]
        exploded.paste(extract, (x, y), extract.getchannel("A"))
        draw.text((x, y + extract.height + 4), identifier, font=font, fill=INK)
    exploded.save(REVIEW / "exploded-layers.png")
    (REVIEW / "anatomy.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf8")


def main():
    with Image.open(ORIGINALS / "lele.png") as original:
        source = original.convert("RGBA").resize(SIZE, RESAMPLE)
    source.putalpha(source.getchannel("A").point(lambda alpha: alpha if alpha >= 5 else 0))
    visible, mouth_variants = anatomy(source)
    layers, reconstructed = write_layers(visible, mouth_variants)
    write_props()
    metadata = {
        "sourceDimensions": SIZE,
        "sourceFiles": source_metadata(),
        "mouthContact": CONTACT,
        "bodyAnchors": BODY_ANCHORS,
        "pivots": PIVOTS,
        "layers": layers,
    }
    METADATA.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf8")
    write_review(source, visible, reconstructed, metadata)


if __name__ == "__main__":
    main()
