"""Build Nila's anatomical WebPs and review images from the original PNG."""

import hashlib
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
ORIGINALS = ROOT / "public/assets/generated"
TARGET = ROOT / "public/assets/pets/nila/v1"
REVIEW = ROOT / ".artifacts/pet-animation/nila-v1"
METADATA = ROOT / "scripts/nila-v1-layers.json"
SIZE = (512, 256)
RESAMPLE = Image.Resampling.LANCZOS
WATER = "#e5f1ee"
INK = "#204344"

MOUTH = (23, 149)
EYE = (77, 127)
TAIL_TIP = (497, 119)
PIVOTS = {
    "head": (122, 136),
    "jaw-lower": (51, 156),
    "mouth-interior": (51, 156),
    "gill-cover": (126, 103),
    "body": (118, 137),
    "pectoral-near": (149, 163),
    "pelvic-near": (154, 205),
    "tail-fin": (394, 134),
}
ANCHORS = [PIVOTS["body"], PIVOTS["pectoral-near"], (177, 144), (245, 139), (331, 138), PIVOTS["tail-fin"]]


def polygon(points, feather=0):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask.filter(ImageFilter.GaussianBlur(feather)) if feather else mask


def mask_union(*masks):
    result = masks[0]
    for mask in masks[1:]:
        result = ImageChops.lighter(result, mask)
    return result


def remove(mask, cutout):
    return ImageChops.multiply(mask, ImageChops.invert(cutout))


def cut(image, mask):
    result = image.copy()
    result.putalpha(ImageChops.multiply(result.getchannel("A"), mask))
    return result


def clone(source, source_box, target_box):
    left, top, right, bottom = target_box
    patch = Image.new("RGBA", SIZE)
    patch.paste(source.crop(source_box).resize((right - left, bottom - top), RESAMPLE), (left, top))
    return patch


def replace_texture(source, patch, mask):
    result = Image.composite(patch, source, mask)
    result.putalpha(source.getchannel("A"))
    return result


def restore_flank(source, pectoral):
    box = (136, 135, 265, 196)
    donor = source.crop((136, 77, 265, 138)).convert("RGB")
    flank = source.crop(box)
    mask = pectoral.crop(box)
    channels = []
    # Diffuse the boundary's color correction into the donor while keeping its scale detail.
    for target_channel, donor_channel in zip(flank.convert("RGB").split(), donor.split()):
        boundary = ImageChops.subtract(target_channel, donor_channel, offset=128)
        correction = Image.composite(Image.new("L", mask.size, 128), boundary, mask)
        for _ in range(150):
            correction = Image.composite(correction.filter(ImageFilter.BoxBlur(1)), boundary, mask)
        channels.append(ImageChops.add(donor_channel, correction, offset=-128))
    patch = source.copy()
    patch.paste(Image.merge("RGBA", (*channels, flank.getchannel("A"))), box[:2])
    return replace_texture(source, patch, pectoral)


def anatomy(source):
    pectoral = polygon([
        (143, 157), (158, 154), (175, 149), (198, 144), (228, 141), (247, 141),
        (258, 144), (247, 151), (234, 160), (219, 169), (205, 179), (197, 184),
        (182, 190), (169, 189), (157, 183), (144, 178), (142, 167),
    ], 1)
    pelvic = polygon([
        (137, 206), (147, 202), (165, 202), (182, 205), (207, 207), (230, 226),
        (241, 255), (173, 255), (140, 221),
    ], .8)
    jaw = polygon([
        (15, 147), (24, 148), (37, 153), (47, 151), (55, 154), (64, 160),
        (62, 165), (55, 173), (42, 174), (17, 171),
    ], .55)
    cavity = polygon([(19, 143), (25, 145), (34, 148), (45, 153), (49, 155), (38, 156), (19, 152)], .35)
    gill = polygon([
        (105, 97), (128, 102), (144, 113), (151, 126), (150, 137), (143, 153),
        (134, 168), (123, 178), (107, 186), (94, 187), (92, 181), (101, 169),
        (106, 152), (108, 130), (103, 109),
    ], 1.25)
    gill_hinge = polygon([(125, 112), (146, 118), (151, 129), (146, 148), (135, 164),
                          (120, 176), (113, 177), (132, 155), (138, 136), (131, 122)], 1.5)

    clean = restore_flank(source, pectoral)
    clean = cut(clean, ImageChops.invert(pelvic))
    belly = polygon([(135, 199), (155, 201), (175, 202), (201, 203),
                     (211, 205), (204, 208), (174, 207), (151, 207), (139, 205)], .65)
    belly_scales = clone(source, (133, 189, 213, 202), (133, 198, 213, 211))
    clean.alpha_composite(cut(belly_scales, belly))

    head_region = polygon([(0, 51), (128, 49), (145, 55), (155, 81), (156, 131),
                           (151, 158), (142, 185), (145, 223), (0, 223)], 2)
    head_texture = replace_texture(clean, clone(source, (110, 109, 136, 180), (112, 109, 154, 183)), gill_hinge)
    head = cut(head_texture, remove(head_region, mask_union(jaw, cavity)))
    throat = polygon([(41, 157), (52, 154), (66, 157), (75, 165), (67, 173), (48, 173), (38, 168)], 1)
    throat_texture = clone(source, (55, 157, 92, 173), (36, 153, 77, 175))
    head_underlay = cut(throat_texture, throat)
    head_underlay.alpha_composite(head)

    # The posterior dorsal lobe sits above the tail base and stays part of the body texture.
    caudal = polygon([(376, 103), (385, 100), (397, 92), (412, 82), (433, 66), (511, 36),
                      (511, 218), (447, 212), (418, 194), (396, 180), (383, 169), (376, 164)], 1.25)
    tail_joint = polygon([(384, 135), (392, 99), (511, 35), (511, 220), (393, 170)], 1)
    tail = ImageChops.multiply(caudal, tail_joint)
    peduncle = polygon([(368, 101), (387, 100), (400, 114), (415, 124),
                       (415, 143), (399, 153), (387, 167), (368, 169)], 1.75)
    body_region = polygon([(116, 0), (511, 0), (511, 255), (113, 255),
                           (113, 178), (125, 151), (135, 119), (136, 65), (116, 61)], 2)
    body = cut(clean, remove(body_region, remove(caudal, peduncle)))

    layers = {
        "body": (body, 10, "orientation-root"),
        "tail-fin": (cut(source, tail), 12, "spine-peduncle"),
        "pelvic-near": (cut(source, pelvic), 20, "spine-shoulder"),
        "mouth-interior": (cut(source, cavity), 30, "head"),
        "head": (head_underlay, 32, "orientation-root"),
        "gill-cover": (cut(clean, gill), 34, "head"),
        "jaw-lower": (cut(source, jaw), 36, "head"),
        "pectoral-near": (cut(source, pectoral), 40, "spine-shoulder"),
    }
    # The widened mouth reuses the dark upper-mouth colors beneath the original lips.
    variants = {}
    for name, top, depth in [("closed", 150, 155), ("half-open", 145, 158), ("open", 143, 163)]:
        outline = polygon([(22, top), (28, top + 1), (36, 149), (50, 153),
                           (53, 157), (43, 158), (29, depth), (22, depth - 2)], .65)
        mouth_texture = clone(source, (26, 146, 32, 151), (19, 141, 57, 167))
        variants[name] = cut(mouth_texture, outline)
    return layers, variants


def write_webp(image, relative):
    path = TARGET / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=90, method=6, exact=True)
    with Image.open(path) as decoded:
        return decoded.convert("RGBA")


def write_layers(visible, mouth_variants):
    records = []
    preview = Image.new("RGBA", SIZE)
    for identifier, (image, order, parent) in visible.items():
        alpha = image.getchannel("A")
        if identifier == "mouth-interior":
            alpha = mask_union(alpha, *(variant.getchannel("A") for variant in mouth_variants.values()))
        bounds = alpha.getbbox()
        left, top, right, bottom = bounds
        asset = f"layers/{identifier}.webp"
        preview.alpha_composite(write_webp(image.crop(bounds), asset), (left, top))
        layer = {
            "id": identifier, "asset": asset, "parent": parent,
            "bounds": [left, top, right - left, bottom - top],
            "pivot": PIVOTS[identifier], "zIndex": order,
        }
        if identifier == "mouth-interior":
            layer["variants"] = {}
            for name, variant in mouth_variants.items():
                path = f"variants/mouth-{name}.webp"
                write_webp(variant.crop(bounds), path)
                layer["variants"][name] = path
        records.append(layer)
    write_webp(preview, "preview.webp")
    return records, preview


def source_metadata():
    fields = {}
    for name in ("nila.png", "nila.webp"):
        path = ORIGINALS / name
        with Image.open(path) as original:
            alpha = original.convert("RGBA").getchannel("A")
            histogram = alpha.histogram()
            fields[name] = {
                "dimensions": original.size,
                "mode": original.mode,
                "bytes": path.stat().st_size,
                "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                "alphaBounds": alpha.getbbox(),
                "alphaBoundsAt5": alpha.point(lambda value: 255 if value >= 5 else 0).getbbox(),
                "alphaPixelCounts": {"transparent": histogram[0], "translucent": sum(histogram[1:255]),
                                     "opaque": histogram[255]},
            }
    return fields


def measure_neutral(source, neutral):
    results = {}
    for threshold in (5, 128):
        source_mask = source.getchannel("A").point(lambda value: 255 if value >= threshold else 0)
        neutral_mask = neutral.getchannel("A").point(lambda value: 255 if value >= threshold else 0)
        intersection = ImageChops.darker(source_mask, neutral_mask).histogram()[255]
        union = ImageChops.lighter(source_mask, neutral_mask).histogram()[255]
        results[f"silhouetteIoUAt{threshold}"] = round(intersection / union, 6)
    original_flat = Image.alpha_composite(Image.new("RGBA", SIZE, WATER), source).convert("RGB")
    neutral_flat = Image.alpha_composite(Image.new("RGBA", SIZE, WATER), neutral).convert("RGB")
    histogram = ImageChops.difference(original_flat, neutral_flat).histogram()
    results["meanAbsoluteRgbDifferenceOnWater"] = round(
        sum((index % 256) * count for index, count in enumerate(histogram)) / (SIZE[0] * SIZE[1] * 3), 4
    )
    return results


def save_card(name, panels, columns=1, tile=(544, 292)):
    width, height = tile
    rows = (len(panels) + columns - 1) // columns
    sheet = Image.new("RGBA", (columns * width, rows * height), WATER)
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=16)
    for index, (label, picture) in enumerate(panels):
        left = index % columns * width + 12
        top = index // columns * height + 8
        draw.text((left, top), label, fill=INK, font=font)
        picture = picture.copy()
        picture.thumbnail((width - 24, height - 35), RESAMPLE)
        sheet.alpha_composite(picture, (left + (width - 24 - picture.width) // 2, top + 24))
    sheet.convert("RGB").save(REVIEW / name)


def write_map(source, layers):
    colors = ["#16a7a5", "#3b7cdd", "#a574d6", "#a1395d", "#ecab42", "#cee558", "#d95e56", "#ed8866"]
    segmentation = source.copy()
    for (picture, _, _), color in zip(layers.values(), colors):
        wash = Image.new("RGBA", SIZE, color)
        wash.putalpha(picture.getchannel("A").point(lambda value: value * 37 // 100))
        segmentation.alpha_composite(wash)
    legends = []
    for name, color in zip(layers, colors):
        chip = Image.new("RGBA", (96, 7), color)
        legends.append((name, chip))
    save_card("segmentation-map.png", [("Source-space anatomical segmentation", segmentation)], tile=(1056, 550))
    save_card("segmentation-key.png", legends, columns=4, tile=(175, 48))

    scale = 2
    map_size = (SIZE[0] * scale, SIZE[1] * scale + 32)
    for name, landmarks in [
        ("deformation-anchors.png", [(f"A{i + 1}", position, (0, 15)) for i, position in enumerate(ANCHORS)]),
        ("pivot-map.png", [
            ("Mouth", MOUTH, (-10, -46)), ("Eye", EYE, (-22, -48)),
            ("Jaw", PIVOTS["jaw-lower"], (-25, 37)), ("Head", PIVOTS["head"], (-50, -42)),
            ("Gill", PIVOTS["gill-cover"], (12, -35)), ("Pectoral", PIVOTS["pectoral-near"], (36, 26)),
            ("Pelvic", PIVOTS["pelvic-near"], (-51, 13)), ("Caudal base", PIVOTS["tail-fin"], (-68, -45)),
            ("Tail tip", TAIL_TIP, (-117, 44)),
        ]),
    ]:
        picture = Image.new("RGBA", map_size, WATER)
        picture.alpha_composite(source.resize((map_size[0], SIZE[1] * scale), RESAMPLE), (0, 30))
        draw = ImageDraw.Draw(picture)
        font = ImageFont.load_default(size=15)
        draw.text((12, 8), "Nila V1.0 · coordinates in 512 x 256 source space", fill=INK, font=font)
        if name == "deformation-anchors.png":
            draw.line([(x * scale, y * scale + 30) for x, y in ANCHORS], fill="#ffe482", width=2)
        for label, (x, y), (dx, dy) in landmarks:
            px, py = x * scale, y * scale + 30
            lx, ly = px + dx, py + dy
            draw.line((px, py, lx + 6, ly + 6), fill="#ffe482", width=2)
            draw.ellipse((px - 4, py - 4, px + 4, py + 4), fill="#b24c24", outline="white")
            draw.text((lx, ly), f"{label} {x},{y}", fill=INK, font=font, stroke_fill=WATER, stroke_width=2)
        picture.convert("RGB").save(REVIEW / name)


def write_review(source, visible, variants, neutral, metadata):
    REVIEW.mkdir(parents=True, exist_ok=True)
    with Image.open(ORIGINALS / "nila.webp") as catalog:
        save_card("source-reference.png", [("PNG normalized to 512 x 256", source),
                                           ("Catalog WebP 512 x 256", catalog.convert("RGBA"))], columns=2)
    save_card("neutral-comparison.png", [("Normalized PNG", source), ("Decoded layers in neutral pose", neutral)], columns=2)
    write_map(source, visible)
    panels = [(name, picture) for name, (picture, _, _) in visible.items()]
    panels.extend((f"Mouth · {name}", picture) for name, picture in variants.items())
    save_card("layer-contact-sheet.png", panels, columns=2, tile=(430, 227))
    masks = []
    for name, picture in panels:
        mask = picture.getchannel("A")
        grayscale = Image.merge("RGBA", (mask, mask, mask, Image.new("L", SIZE, 255)))
        masks.append((name, grayscale))
    save_card("alpha-mask-contact-sheet.png", masks, columns=2, tile=(430, 227))

    exploded = Image.new("RGBA", (1000, 480), WATER)
    draw = ImageDraw.Draw(exploded)
    font = ImageFont.load_default(size=16)
    draw.text((16, 14), "Nila V1.0 · anatomical layers", fill=INK, font=font)
    positions = {
        "body": (254, 46), "tail-fin": (794, 111), "head": (31, 107), "gill-cover": (179, 323),
        "jaw-lower": (26, 347), "mouth-interior": (27, 424), "pectoral-near": (520, 364), "pelvic-near": (326, 348),
    }
    for name, (piece, _, _) in visible.items():
        crop = piece.crop(piece.getbbox())
        crop = crop.resize((round(crop.width * 1.3), round(crop.height * 1.3)), RESAMPLE)
        left, top = positions[name]
        exploded.alpha_composite(crop, (left, top))
        draw.text((left, top + crop.height + 5), name, fill=INK, font=font)
    exploded.convert("RGB").save(REVIEW / "exploded-layers.png")
    (REVIEW / "anatomy.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf8")


def main():
    with Image.open(ORIGINALS / "nila.png") as original:
        normalized = original.convert("RGBA").resize(SIZE, RESAMPLE)
    normalized.putalpha(normalized.getchannel("A").point(lambda value: value if value >= 5 else 0))
    visible, variants = anatomy(normalized)
    layers, neutral = write_layers(visible, variants)
    metadata = {
        "sourceDimensions": SIZE,
        "normalizedAlphaBounds": normalized.getchannel("A").getbbox(),
        "sourceFiles": source_metadata(),
        "mouthContact": MOUTH,
        "tailTip": TAIL_TIP,
        "eyeCenter": EYE,
        "bodyAnchors": ANCHORS,
        "pivots": PIVOTS,
        "layers": layers,
        "neutralMetrics": measure_neutral(normalized, neutral),
    }
    METADATA.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf8")
    write_review(normalized, visible, variants, neutral, metadata)


if __name__ == "__main__":
    main()
