"""Extract Sorghum V1 textures, measured pivots, and local review images."""

import hashlib
import json
from collections import deque
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
ORIGINALS = ROOT / "public/assets/generated"
PACKAGE = ROOT / "public/assets/pets/sorgum/v1"
REVIEW = ROOT / ".artifacts/pet-animation/sorgum-v1"
GEOMETRY = ROOT / "scripts/sorgum-v1-layers.json"
SIZE = (512, 768)
RESAMPLE = Image.Resampling.LANCZOS
BACKDROP = "#e4f0e7"
INK = "#214439"

ROOT_POINT = (248, 669)
SOIL_TARGET = (248, 706)
ROOT_CONTACTS = [ROOT_POINT, (167, 718), (343, 720)]
STEMS = [
    ("stem-base", ROOT_POINT),
    ("stem-lower", (246, 591)),
    ("stem-middle", (248, 495)),
    ("stem-upper", (250, 400)),
    ("stem-top", (251, 287)),
]
PANICLE_PIVOT = (251, 232)
PANICLE_TIP = (254, 10)
LEAF_TIP_JOINT = (139, 282)

# These polygons trace the gaps between overlapping leaves and meet inside the stem.
LEAVES = [
    ("leaf-upper-left", "stem-top", (248, 286), (85, 258), -29,
     [(72, 176), (176, 172), (196, 192), (222, 200), (237, 220), (244, 239),
      (249, 258), (252, 292), (242, 298), (224, 280), (210, 258), (178, 224),
      (110, 227), (78, 274)]),
    ("leaf-upper-right", "stem-top", (251, 288), (395, 228), 28,
     [(250, 293), (247, 240), (259, 217), (279, 207), (303, 184), (314, 167),
      (406, 165), (413, 239), (370, 242), (328, 234), (293, 252), (272, 282), (261, 297)]),
    ("leaf-middle-left", "stem-upper", (246, 395), (66, 431), -22,
     [(247, 403), (232, 400), (222, 384), (207, 373), (184, 366), (159, 315),
      (144, 307), (106, 331), (89, 365), (72, 434), (57, 440), (49, 335),
      (80, 285), (143, 268), (166, 250), (198, 251), (218, 277), (233, 308),
      (247, 353), (252, 391)]),
    ("leaf-middle-right", "stem-upper", (254, 352), (462, 363), 29,
     [(251, 351), (251, 326), (261, 309), (281, 294), (292, 272), (324, 250),
      (369, 241), (446, 248), (474, 298), (469, 375), (452, 379), (426, 292),
      (374, 285), (333, 306), (306, 332), (275, 351), (260, 363)]),
    ("leaf-lower-middle-left", "stem-middle", (247, 493), (77, 529), -26,
     [(248, 498), (229, 483), (209, 454), (188, 430), (168, 405), (151, 406),
      (109, 427), (82, 475), (85, 537), (59, 549), (54, 463), (69, 413),
      (102, 375), (175, 372), (211, 375), (231, 397), (238, 440), (249, 466)]),
    ("leaf-lower-middle-right", "stem-middle", (252, 455), (409, 516), 29,
     [(248, 457), (248, 415), (270, 398), (286, 368), (306, 344), (358, 327),
      (408, 355), (426, 393), (438, 493), (424, 527), (399, 519), (405, 464),
      (377, 408), (350, 403), (322, 384), (309, 407), (290, 429), (263, 449), (260, 465)]),
    ("leaf-lower-left", "stem-lower", (246, 585), (108, 570), -25,
     [(250, 588), (241, 591), (227, 571), (211, 541), (188, 526), (154, 514), (126, 554),
      (113, 580), (99, 580), (100, 522), (125, 489), (166, 475), (193, 478),
      (217, 490), (231, 507), (244, 535), (251, 561)]),
    ("leaf-lower-right", "stem-lower", (253, 538), (355, 535), 25,
     [(252, 547), (247, 527), (256, 495), (271, 476), (293, 455), (324, 448),
      (358, 468), (371, 514), (359, 550), (348, 547), (325, 498), (307, 491),
      (284, 504), (272, 532), (260, 544)]),
]


def polygon(points, feather=0):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask.filter(ImageFilter.GaussianBlur(feather)) if feather else mask


def band(top, bottom):
    return polygon([(0, top), (SIZE[0] - 1, top), (SIZE[0] - 1, bottom), (0, bottom)])


def cut(image, mask):
    result = image.copy()
    result.putalpha(ImageChops.multiply(result.getchannel("A"), mask))
    return result


def add_masks(masks):
    combined = Image.new("L", SIZE)
    for mask in masks:
        combined = ImageChops.lighter(combined, mask)
    return combined


def tint_from_reference(image, healthy, wilted):
    healthy_sample = palette(healthy, [(96, 206), (173, 290), (342, 368), (195, 430), (295, 483)])
    wilted_sample = palette(wilted, [(138, 245), (180, 329), (338, 378), (171, 439), (293, 500)])
    # Retain fine surface contrast while shifting the underlying green toward the wilted artwork.
    rgb = image.convert("RGB")
    channels = []
    for channel, normal, dry in zip(rgb.split(), healthy_sample, wilted_sample):
        shift = (dry - normal) * .62
        channels.append(channel.point(lambda value: max(0, min(255, round(value + shift)))))
    return Image.merge("RGBA", (*channels, image.getchannel("A")))


def palette(image, points):
    samples = [image.getpixel((x + dx, y + dy))[:3] for x, y in points
               for dx in range(-3, 4) for dy in range(-3, 4) if image.getpixel((x + dx, y + dy))[3] >= 200]
    return tuple(sorted(channel)[len(samples) // 2] for channel in zip(*samples))


def finish_masks(healthy, masks, reserved):
    """Keep any cut-edge remnants on the closest connected leaf or panicle."""
    width, height = SIZE
    alpha = healthy.getchannel("A").tobytes()
    owners = bytearray(len(alpha))
    for identifier, mask in enumerate(masks, 1):
        pixels = mask.tobytes()
        for pixel, value in enumerate(pixels):
            if value and alpha[pixel] and owners[pixel] == 0:
                owners[pixel] = identifier

    remaining = {p for p, value in enumerate(alpha) if value and not reserved.getpixel((p % width, p // width)) and not owners[p]}
    search = deque()

    def neighbors(pixel):
        x, y = pixel % width, pixel // width
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if (dx or dy) and 0 <= x + dx < width and 0 <= y + dy < height:
                    yield pixel + dx + dy * width

    for pixel in sorted(remaining):
        owner = next((owners[near] for near in neighbors(pixel) if owners[near]), 0)
        if owner:
            search.append((pixel, owner))
    while search:
        pixel, owner = search.popleft()
        if pixel not in remaining:
            continue
        remaining.remove(pixel)
        owners[pixel] = owner
        search.extend((near, owner) for near in neighbors(pixel) if near in remaining)
    for pixel in sorted(remaining):
        x, y = pixel % width, pixel // width
        candidates = [(abs(y - row) + abs(x - col), owners[row * width + col])
                      for row in range(max(0, y - 8), min(height, y + 9))
                      for col in range(max(0, x - 8), min(width, x + 9)) if owners[row * width + col]]
        if candidates:
            owners[pixel] = min(candidates)[1]

    result = []
    for identifier in range(1, len(masks) + 1):
        values = bytes(255 if owner == identifier else 0 for owner in owners)
        result.append(Image.frombytes("L", SIZE, values))
    return result


def extract(healthy, wilted):
    layers = []
    wilted_layers = []
    wilted_pose = {"stem-lower": -1, "stem-middle": 1.25, "stem-upper": -1.5, "stem-top": 2, "panicle": -1}

    def layer(identifier, parent, pivot, order, image=None, overlay=False):
        asset = f"{'variants' if overlay else 'layers'}/{identifier}.webp"
        entry = {"id": identifier, "parent": parent, "pivot": pivot, "zIndex": order}
        if image is not None:
            bounds = image.getbbox()
            x, y, right, bottom = bounds
            entry.update(asset=asset, bounds=(x, y, right - x, bottom - y))
        if overlay:
            entry["defaults"] = {"opacity": 0}
            wilted_layers.append(identifier)
        layers.append((entry, image))

    layer("soil-root", None, ROOT_POINT, 56, cut(healthy, band(666, 767)))

    panicle_mask = polygon([(0, 0), (511, 0), (511, 166), (312, 166), (286, 185),
                           (272, 201), (263, 219), (258, 241), (244, 241), (239, 207),
                           (218, 196), (195, 189), (183, 175), (0, 172)])
    stem_cover = polygon([(243, 220), (257, 220), (258, 286), (260, 351), (259, 399),
                         (261, 457), (261, 495), (260, 537), (260, 591), (261, 633),
                         (264, 672), (231, 672), (233, 633), (235, 591), (230, 538),
                         (237, 495), (236, 457), (241, 399), (242, 351), (241, 287)])
    basal = polygon([(0, 581), (117, 579), (132, 554), (158, 536), (192, 535),
                     (218, 550), (236, 584), (259, 584), (263, 552), (299, 539),
                     (511, 543), (511, 675), (0, 675)])
    reserved = add_masks([basal, stem_cover, band(666, 767)])
    masks = [panicle_mask]
    for identifier, _, pivot, _, _, outline in LEAVES:
        x, y = pivot
        joint = Image.new("L", SIZE)
        ImageDraw.Draw(joint).ellipse((x - 11, y - 15, x + 11, y + 10), fill=255)
        if identifier == "leaf-lower-left":
            joint = polygon([(223, 523), (235, 532), (240, 550), (245, 565), (249, 580),
                             (249, 590), (239, 593), (232, 572), (229, 550)])
        allowed = ImageChops.lighter(ImageChops.invert(stem_cover), joint)
        masks.append(ImageChops.multiply(polygon(outline), allowed))
    masks = finish_masks(healthy, masks, reserved)
    layer("panicle", "stem-top", PANICLE_PIVOT, 51, cut(healthy, masks[0]))
    used = add_masks(masks)
    keep_stem = []
    for index, ((identifier, parent, pivot, _, angle, _), mask) in enumerate(zip(LEAVES, masks[1:])):
        keep_stem.append(ImageChops.multiply(mask, stem_cover))
        branch = cut(healthy, mask)
        wilted_pose[identifier] = angle
        order = 12 + index * 4
        if identifier == "leaf-middle-left":
            distal = cut(branch, polygon([(0, 0), (148, 0), (148, 267), (154, 281),
                                         (149, 299), (146, 768), (0, 768)]))
            base = cut(branch, polygon([(134, 0), (511, 0), (511, 768), (129, 768),
                                       (136, 300), (141, 282), (135, 267)]))
            layer(identifier + "-tip", identifier, LEAF_TIP_JOINT, order, distal)
            layer(identifier + "-tip-wilted", identifier + "-tip", LEAF_TIP_JOINT, order + 1,
                  tint_from_reference(distal, healthy, wilted), True)
            wilted_pose[identifier + "-tip"] = -8
            branch = base
            order += 2
        layer(identifier, parent, pivot, order, branch)
        layer(identifier + "-wilted", identifier, pivot, order + 1,
              tint_from_reference(branch, healthy, wilted), True)

    stem = cut(healthy, ImageChops.lighter(ImageChops.invert(used), add_masks(keep_stem)))
    # The shaded basal leaf sprays inherit the trunk below the last measured node.
    parent = "soil-root"
    for index, (identifier, pivot) in enumerate(STEMS):
        upper = STEMS[index + 1][1][1] if index + 1 < len(STEMS) else PANICLE_PIVOT[1]
        if index == 0:
            mask = ImageChops.lighter(band(upper - 7, pivot[1] + 6), basal)
        else:
            mask = band(upper - 8, pivot[1] + 8)
            mask = ImageChops.multiply(mask, ImageChops.invert(ImageChops.multiply(basal, ImageChops.invert(stem_cover))))
        section = cut(stem, mask)
        order = 2 * (5 - index)
        layer(identifier, parent, pivot, order, section)
        if index == 0:
            base_leaves = cut(section, ImageChops.multiply(basal, ImageChops.invert(stem_cover)))
            layer(identifier + "-wilted", identifier, pivot, order + 1,
                  tint_from_reference(base_leaves, healthy, wilted), True)
        parent = identifier
    return layers, wilted_layers, wilted_pose


def read_source(name, normalized=False):
    with Image.open(ORIGINALS / name) as original:
        image = original.convert("RGBA")
    if normalized:
        image = image.resize(SIZE, RESAMPLE)
        image.putalpha(image.getchannel("A").point(lambda value: value if value >= 5 else 0))
    return image


def source_metadata():
    files = {}
    for name in ("sorgum.png", "sorgum.webp", "sorgum-wilted.png", "sorgum-wilted.webp"):
        path = ORIGINALS / name
        image = read_source(name)
        alpha = image.getchannel("A")
        files[name] = {"dimensions": image.size, "mode": image.mode, "bytes": path.stat().st_size,
                       "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "alphaBounds": alpha.getbbox(),
                       "alphaBoundsAt5": alpha.point(lambda value: 255 if value >= 5 else 0).getbbox()}
    return files


def compose(layers, rotations=None, wilted=False):
    entries = {entry["id"]: entry for entry, _ in layers}
    matrices = {}
    rotations = rotations or {}

    def world(identifier):
        if identifier not in matrices:
            entry = entries[identifier]
            theta = radians(rotations.get(identifier, 0))
            x, y = entry["pivot"]
            c, s = cos(theta), sin(theta)
            u, v = x - c * x + s * y, y - s * x - c * y
            if entry["parent"]:
                a, b, p, q = world(entry["parent"])
                matrices[identifier] = (a * c - b * s, b * c + a * s, a * u - b * v + p, b * u + a * v + q)
            else:
                matrices[identifier] = (c, s, u, v)
        return matrices[identifier]

    result = Image.new("RGBA", SIZE)
    for entry, image in sorted(layers, key=lambda item: item[0]["zIndex"]):
        if image is None or (entry["id"].endswith("-wilted") and not wilted):
            continue
        c, s, u, v = world(entry["id"])
        inverse = (c, s, -c * u - s * v, -s, c, s * u - c * v)
        sprite = image.transform(SIZE, Image.Transform.AFFINE, inverse, Image.Resampling.BICUBIC) if rotations else image
        result.alpha_composite(sprite)
    return result


def save_layers(layers):
    PACKAGE.mkdir(parents=True, exist_ok=True)
    decoded = []
    for entry, image in layers:
        if image is not None:
            path = PACKAGE / entry["asset"]
            path.parent.mkdir(parents=True, exist_ok=True)
            bounds = image.getbbox()
            image.crop(bounds).save(path, "WEBP", quality=89, method=4)
            with Image.open(path) as texture:
                image = Image.new("RGBA", SIZE)
                image.paste(texture.convert("RGBA"), bounds[:2])
        decoded.append((entry, image))
    return decoded


def compare(healthy, neutral):
    result = {}
    for threshold in (5, 128):
        a, b = (image.getchannel("A").point(lambda value: 255 if value >= threshold else 0)
                for image in (healthy, neutral))
        intersection = ImageChops.darker(a, b).histogram()[255]
        union = ImageChops.lighter(a, b).histogram()[255]
        result[f"silhouetteIoUAt{threshold}"] = round(intersection / union, 6)
    histogram = ImageChops.difference(flat(healthy), flat(neutral)).histogram()
    result["meanAbsoluteRgbDifferenceOnBackdrop"] = round(sum(i % 256 * n for i, n in enumerate(histogram)) /
                                                         (SIZE[0] * SIZE[1] * 3), 4)
    return result


def flat(image):
    return Image.alpha_composite(Image.new("RGBA", image.size, BACKDROP), image).convert("RGB")


def sheet(name, panels, columns=2, card=(380, 570), remove_margins=False):
    width, height = card
    result = Image.new("RGB", (columns * width, ((len(panels) + columns - 1) // columns) * height), BACKDROP)
    draw = ImageDraw.Draw(result)
    font = ImageFont.load_default(size=14)
    for index, (label, picture) in enumerate(panels):
        x, y = index % columns * width, index // columns * height
        if remove_margins:
            picture = picture.crop(picture.getbbox())
        tile = flat(picture)
        tile.thumbnail((width - 14, height - 36), RESAMPLE)
        result.paste(tile, (x + (width - tile.width) // 2, y + 28))
        draw.text((x + 8, y + 7), label, font=font, fill=INK)
    result.save(REVIEW / name)


def write_review(healthy, wilted, neutral, dry, layers, geometry):
    REVIEW.mkdir(parents=True, exist_ok=True)
    sheet("source-reference.png", [("PNG sehat", healthy), ("WebP sehat", read_source("sorgum.webp", True)),
                                   ("PNG layu", wilted), ("WebP layu", read_source("sorgum-wilted.webp", True))],
          columns=4, card=(285, 450))
    sheet("neutral-comparison.png", [("Sumber sehat", healthy), ("Susunan tekstur netral", neutral)])
    sheet("normal-vs-wilted.png", [("Pose netral", neutral), ("Pose layu berlapis", dry),
                                   ("Referensi layu katalog", wilted)], columns=3)
    visible = [(entry["id"], image) for entry, image in layers if image is not None and not entry["id"].endswith("-wilted")]
    sheet("layer-contact-sheet.png", visible, columns=5, card=(190, 220), remove_margins=True)
    sheet("exploded-layers.png", visible, columns=4, card=(235, 245), remove_margins=True)
    segment = Image.new("RGBA", SIZE)
    colors = ["#95134c", "#336fca", "#027f84", "#cf891d", "#9923cd", "#ab342e", "#78981a"]
    for index, (_, image) in enumerate(visible):
        color = Image.new("RGBA", SIZE, colors[index % len(colors)])
        color.putalpha(image.getchannel("A").point(lambda value: value * 150 // 255))
        segment.alpha_composite(color)
    flat(Image.alpha_composite(healthy, segment)).save(REVIEW / "segmentation-map.png")

    pivots = flat(healthy)
    draw = ImageDraw.Draw(pivots)
    font = ImageFont.load_default(size=12)
    def landmark(point, label, color):
        x, y = point
        draw.ellipse((x - 3, y - 3, x + 3, y + 3), fill=color, outline="#ffffff", width=1)
        draw.text((x + 6, y - 7), label, font=font, fill=INK, stroke_width=2, stroke_fill=BACKDROP)

    draw.line([point for _, point in STEMS] + [PANICLE_PIVOT], fill="#e7df44", width=2)
    for identifier, point in STEMS:
        landmark(point, identifier, "#7016b6")
    for identifier, _, pivot, tip, _, _ in LEAVES:
        landmark(pivot, "pangkal", "#0879c3")
        landmark(tip, "ujung daun", "#a83c1b")
    landmark(LEAF_TIP_JOINT, "sendi daun", "#0879c3")
    landmark(PANICLE_PIVOT, "pangkal malai", "#7016b6")
    landmark(PANICLE_TIP, "malai", "#a83c1b")
    pivots.save(REVIEW / "pivot-map.png")
    for index, point in enumerate(ROOT_CONTACTS):
        landmark(point, f"akar {index + 1}", "#0879c3")
    landmark(SOIL_TARGET, "media tanam", "#a83c1b")
    pivots.crop((108, 569, 387, 767)).save(REVIEW / "root-anchor-map.png")
    (REVIEW / "anatomy.json").write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf8")


def main():
    healthy = read_source("sorgum.png", True)
    wilted = read_source("sorgum-wilted.png", True)
    layers, wilted_layers, wilted_pose = extract(healthy, wilted)
    decoded = save_layers(layers)
    neutral = compose(decoded)
    dry = compose(decoded, wilted_pose, True)
    neutral.save(PACKAGE / "preview.webp", "WEBP", quality=89, method=4)
    geometry = {"sourceDimensions": SIZE, "sources": source_metadata(), "rootContacts": ROOT_CONTACTS,
                "soilTarget": SOIL_TARGET, "stemChains": [{"label": "Batang dan malai",
                                                           "layers": [identifier for identifier, _ in STEMS] + ["panicle"]}],
                "leafTips": [{"layer": identifier if identifier != "leaf-middle-left" else identifier + "-tip", "point": tip}
                             for identifier, _, _, tip, _, _ in LEAVES],
                "panicle": {"layer": "panicle", "point": PANICLE_TIP}, "wiltedLayers": wilted_layers,
                "wiltedPose": wilted_pose, "layers": [entry for entry, _ in layers], "neutralMetrics": compare(healthy, neutral)}
    GEOMETRY.write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf8")
    write_review(healthy, wilted, neutral, dry, decoded, geometry)


if __name__ == "__main__":
    main()
