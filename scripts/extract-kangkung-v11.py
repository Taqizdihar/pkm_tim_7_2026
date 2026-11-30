"""Author complete blades and rooted shoots using the original Kangkung PNG."""

import json
from collections import deque
from math import cos, hypot, radians, sin
from pathlib import Path
import runpy

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/assets/generated"
PACKAGE = ROOT / "public/assets/pets/kangkung/v1.1"
REVIEW = ROOT / ".artifacts/pet-animation/kangkung-v1.1"
SIZE = (512, 560)
SOIL = (245, 474)
ROOT_CONTACTS = {"shoot-core": (244, 461), "shoot-left": (217, 449), "shoot-right": (271, 450)}

# Reuse only source measurement, file encoding and pose comparison utilities.
UTILS = runpy.run_path(str(ROOT / "scripts/extract-kangkung-v1.py"))

SOIL_OUTLINE = [
    (0, 433), (193, 434), (205, 440), (213, 438), (215, 450), (222, 455),
    (233, 449), (237, 465), (244, 470), (250, 464), (253, 455), (263, 449),
    (268, 453), (275, 447), (281, 439), (293, 433), (512, 430), (512, 560), (0, 560),
]

# Blade outlines follow one main vein from the insertion to the tip. For the
# rear-right leaf the visible outline ends at the occluding central blade.
BLADES = {
    "leaf-rear-right": ("shoot-core", (304, 114), [
        (304, 88), (319, 73), (337, 66), (358, 59), (380, 54), (409, 51),
        (433, 55), (448, 56), (445, 60), (426, 62), (406, 69), (382, 78),
        (359, 85), (340, 91), (323, 99), (314, 113), (304, 116),
    ], [(308, 108), (325, 86), (357, 75), (390, 65), (435, 58)]),
    "leaf-top-left": ("shoot-core", (184, 116), [
        (176, 120), (173, 110), (173, 97), (177, 81), (185, 63), (196, 48),
        (213, 29), (230, 12), (239, 12), (238, 20), (227, 36), (222, 51),
        (219, 76), (212, 92), (202, 100), (199, 105), (200, 110), (192, 116), (190, 122),
    ], [(185, 110), (188, 97), (195, 71), (207, 50), (219, 34), (233, 18)]),
    "leaf-lower-left": ("shoot-left", (179, 285), [
        (45, 366), (55, 347), (69, 325), (81, 307), (97, 286), (112, 277),
        (134, 271), (156, 271), (172, 267), (179, 269), (182, 276), (188, 284),
        (185, 293), (175, 290), (163, 290), (150, 296), (136, 303), (119, 312),
        (106, 324), (91, 335), (69, 352),
    ], [(178, 284), (158, 286), (137, 293), (113, 305), (84, 328), (51, 359)]),
    "leaf-top-center": ("shoot-core", (313, 133), [
        (229, 0), (248, 0), (267, 8), (285, 24), (298, 39), (312, 55), (321, 73),
        (325, 86), (336, 103), (338, 113), (346, 119), (352, 125), (352, 135),
        (343, 134), (330, 132), (320, 129), (314, 137), (298, 147), (286, 156),
        (280, 156), (282, 144), (281, 127), (279, 110), (277, 94), (274, 78),
        (273, 63), (270, 48), (265, 35), (253, 23), (241, 15),
    ], [(313, 131), (306, 110), (299, 90), (290, 64), (282, 48), (260, 24), (239, 8)]),
    "leaf-upper-right": ("shoot-core", (355, 133), [
        (347, 131), (354, 122), (368, 115), (385, 114), (405, 112), (425, 111),
        (445, 114), (464, 123), (484, 143), (499, 159), (511, 179), (504, 181),
        (491, 173), (477, 161), (461, 148), (438, 137), (418, 131),
        (392, 128), (376, 130), (362, 135), (354, 140),
    ], [(356, 132), (376, 125), (404, 122), (433, 125), (461, 139), (493, 163)]),
    "leaf-wide-left": ("shoot-core", (147, 193), [
        (0, 267), (13, 231), (32, 209), (51, 191), (77, 173), (97, 170), (100, 170),
        (118, 173), (126, 171), (135, 176), (146, 181), (152, 190), (156, 183),
        (164, 186), (175, 201), (170, 205), (154, 201), (148, 207), (139, 221),
        (130, 239), (126, 235), (125, 223), (118, 214), (107, 206),
        (93, 205), (75, 211), (53, 222), (30, 241),
    ], [(145, 193), (120, 190), (99, 187), (74, 195), (50, 211), (21, 240), (7, 253)]),
    "leaf-lower-right": ("shoot-right", (356, 226), [
        (341, 225), (346, 216), (353, 208), (370, 198), (387, 198), (401, 196),
        (420, 202), (436, 214), (452, 236), (474, 258), (486, 283), (499, 322),
        (490, 318), (478, 306), (461, 287), (437, 269), (416, 254),
        (396, 244), (381, 243), (374, 247), (369, 266), (364, 278),
        (358, 273), (352, 252), (350, 238), (342, 235),
    ], [(356, 226), (376, 224), (399, 226), (426, 239), (453, 263), (485, 302)]),
}

LEFT_AXIS = [(216, 459, 7), (215, 423, 6), (211, 390, 6), (207, 370, 7),
             (200, 344, 7), (193, 324, 6), (186, 307, 5), (177, 288, 3.5), (174, 280, 2)]
RIGHT_AXIS = [(271, 460, 8), (271, 435, 7.5), (275, 414, 9), (281, 390, 10),
              (286, 373, 9), (294, 347, 10), (301, 324, 10), (313, 291, 7),
              (326, 265, 5), (340, 244, 3.7), (354, 227, 2.5), (358, 224, 2)]
RIGHT_PETIOLES = [
    [(295, 346, 4.8), (317, 324, 4.6), (336, 309, 4.1), (355, 296, 3.6), (366, 287, 2.5)],
    [(287, 372, 4.4), (310, 349, 4), (340, 332, 3.3), (359, 329, 2.7), (371, 332, 1.3)],
]
RIGHT_SMALL_BLADES = [
    [(312, 308), (330, 299), (346, 287), (365, 280), (392, 275), (411, 286), (425, 301), (435, 318),
     (418, 307), (400, 301), (384, 296), (365, 295), (363, 302), (364, 319), (355, 334),
     (348, 331), (339, 311), (332, 312), (324, 321), (310, 324)],
    [(338, 349), (347, 335), (359, 325), (377, 327), (396, 336), (410, 355), (407, 358),
     (395, 351), (382, 347), (365, 337), (357, 347), (341, 357), (337, 356)],
]

# Paths beneath the former seams use cross-sections from that stem or blade.
# Widths are half widths in normalized source pixels.
CORE_JUNCTIONS = [
    ([(244, 451, 5), (244, 462, 5), (244, 475, 4.5)], (239, 249, 454)),
    ([(222, 442, 4.5), (219, 450, 4.5), (216, 455, 4)], (214, 221, 434)),
    ([(261, 443, 4), (266, 449, 4), (271, 455, 4)], (264, 275, 435)),
    ([(188, 160, 4), (187, 143, 4), (186, 126, 3.6), (184, 115, 3)], (185, 192, 150)),
    ([(307, 162, 6), (309, 147, 6), (311, 136, 5), (313, 130, 4)], (302, 313, 186)),
    ([(291, 155, 3), (299, 134, 3), (305, 114, 2)], (285, 291, 160)),
    ([(337, 157, 4), (346, 140, 3.6), (356, 131, 3)], (331, 337, 169)),
    ([(168, 217, 5.5), (156, 202, 4.4), (147, 193, 3.6)], (166, 176, 218)),
    ([(387, 181, 2), (388, 198, 2), (390, 215, 1.8)], (386, 390, 177)),
    ([(139, 162, 7), (138, 176, 6.5), (135, 192, 4.5)], (130, 145, 163)),
    ([(108, 230, 6), (124, 223, 10), (142, 221, 9), (155, 223, 6), (169, 230, 4), (186, 243, 2)],
     (100, 113, 231)),
    ([(388, 196, 2), (396, 202, 3), (405, 204, 6), (415, 200, 10), (430, 201, 10)], (418, 427, 194)),
    ([(378, 109, 7), (382, 120, 6), (392, 135, 4), (400, 153, 2)], (378, 389, 108)),
    ([(344, 238, 4), (338, 252, 4), (332, 267, 3)], (327, 333, 266)),
    ([(379, 235, 4), (375, 251, 3), (370, 266, 2)], (368, 372, 251)),
    ([(194, 371, 3), (207, 368, 2.6), (222, 365, 2.2)], (184, 194, 371)),
]
WILTED = {
    "shoot-core": 1.7, "shoot-left": -2.0, "shoot-right": 2.5, "leaf-rear-right": 11,
    "leaf-top-left": 9, "leaf-lower-left": -12, "leaf-top-center": -9, "leaf-upper-right": 12,
    "leaf-wide-left": -12, "leaf-lower-right": 12,
}


def mask(outline, scale=1):
    surface = Image.new("L", tuple(dimension * scale for dimension in SIZE))
    ImageDraw.Draw(surface).polygon([(round(x * scale), round(y * scale)) for x, y in outline], fill=255)
    return surface if scale == 1 else surface.resize(SIZE, Image.Resampling.LANCZOS)


def tube_outline(axis):
    left, right = [], []
    for index, (x, y, width) in enumerate(axis):
        before, after = axis[max(0, index - 1)], axis[min(len(axis) - 1, index + 1)]
        dx, dy = after[0] - before[0], after[1] - before[1]
        length = hypot(dx, dy)
        nx, ny = abs(dy) / length, -dx * (1 if dy >= 0 else -1) / length
        left.append((x - width * nx, y - width * ny))
        right.append((x + width * nx, y + width * ny))
    return left + list(reversed(right))


def union(*regions):
    merged = Image.new("L", SIZE)
    for region in regions:
        merged = ImageChops.lighter(merged, region)
    return merged


def subtract(first, second):
    return ImageChops.multiply(first, ImageChops.invert(second))


def wrap_texture(source, alpha):
    image = source.copy()
    image.putalpha(alpha)
    return image


def stroke_texture(source, axis, donor):
    """Continue fibers under an occlusion using a visible RGB cross-section."""
    x0, x1, source_y = donor
    colors = [source.getpixel((x, source_y))[:3] for x in range(x0, x1 + 1)
              if source.getpixel((x, source_y))[3] >= 210]
    if not colors:
        raise ValueError(f"Transparent donor section: {donor}")
    alpha = mask(tube_outline(axis), scale=3)
    texture = Image.new("RGBA", SIZE)
    out = texture.load()
    x0, y0, x1, y1 = alpha.getbbox()
    for y in range(y0, y1):
        for x in range(x0, x1):
            coverage = alpha.getpixel((x, y))
            if coverage < 5:
                continue
            distance, lateral = float("inf"), 0.
            for (ax, ay, aw), (bx, by, bw) in zip(axis, axis[1:]):
                dx, dy = bx - ax, by - ay
                length = hypot(dx, dy)
                fraction = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / length ** 2))
                rx, ry = x - ax - fraction * dx, y - ay - fraction * dy
                if hypot(rx, ry) < distance:
                    distance = hypot(rx, ry)
                    side = (rx * dy - ry * dx) / length * (1 if dy >= 0 else -1)
                    lateral = side / (aw + (bw - aw) * fraction)
            sample = max(0, min(len(colors) - 1, round((lateral + 1) * .5 * (len(colors) - 1))))
            out[x, y] = (*colors[sample], coverage)
    return texture


def rear_blade_texture(source):
    # Paint grain from this same blade along the covered continuation. The
    # portion at x333 is kept underneath its original visible pixels.
    outline = [(301, 116), (300, 106), (305, 96), (314, 87), (326, 77), (342, 69),
               (342, 88), (327, 94), (315, 105), (307, 113), (304, 117)]
    alpha = mask(outline, scale=3)
    painted = Image.new("RGBA", SIZE)
    x0, y0, x1, y1 = alpha.getbbox()
    for y in range(y0, y1):
        for x in range(x0, x1):
            if alpha.getpixel((x, y)) < 5:
                continue
            shift = max(0, 338 - x)
            donor_x = 336 + (x % 10)
            donor_y = max(72, min(84, round(y - shift * .79)))
            painted.putpixel((x, y), (*source.getpixel((donor_x, donor_y))[:3], alpha.getpixel((x, y))))
    return painted


def connected_coverage(alpha):
    """Reject stray edge samples outside the connected anatomical texture."""
    width, height = alpha.size
    unset = bytearray(value >= 64 for value in alpha.tobytes())
    longest = []
    for start, present in enumerate(unset):
        if not present:
            continue
        pending = deque([start])
        unset[start] = 0
        component = []
        while pending:
            pixel = pending.popleft()
            component.append(pixel)
            x, y = pixel % width, pixel // width
            for other in (pixel - 1 if x else -1, pixel + 1 if x + 1 < width else -1,
                          pixel - width if y else -1, pixel + width if y + 1 < height else -1):
                if other >= 0 and unset[other]:
                    unset[other] = 0
                    pending.append(other)
        if len(component) > len(longest):
            longest = component
    selected = bytearray(width * height)
    for pixel in longest:
        selected[pixel] = 255
    # Keep the original anti-aliased outline around the accepted component.
    return ImageChops.multiply(alpha, Image.frombytes("L", alpha.size, bytes(selected)).filter(ImageFilter.MaxFilter(3)))


def extract(source):
    branch_left = mask(tube_outline(LEFT_AXIS))
    branch_right = union(mask(tube_outline(RIGHT_AXIS)), *(mask(tube_outline(path)) for path in RIGHT_PETIOLES),
                         *(mask(outline) for outline in RIGHT_SMALL_BLADES))
    priority = [
        ("shoot-core", "soil-root", ROOT_CONTACTS["shoot-core"], Image.new("L", SIZE, 255)),
        ("shoot-left", "shoot-core", ROOT_CONTACTS["shoot-left"], branch_left),
        ("shoot-right", "shoot-core", ROOT_CONTACTS["shoot-right"], branch_right),
        *((name, parent, pivot, mask(outline)) for name, (parent, pivot, outline, _) in BLADES.items()),
        ("soil-root", None, SOIL, mask(SOIL_OUTLINE)),
    ]
    covered = Image.new("L", SIZE)
    source_alpha = source.getchannel("A")
    layers, reconstruction = [], {}
    for order, (name, parent, pivot, region) in reversed(list(enumerate(priority))):
        visible = subtract(region, covered)
        authored = Image.new("RGBA", SIZE)
        if name == "shoot-core":
            for path, donor in CORE_JUNCTIONS:
                authored.alpha_composite(stroke_texture(source, path, donor))
        elif name == "shoot-left":
            authored = stroke_texture(source, LEFT_AXIS, (201, 215, 380))
        elif name == "shoot-right":
            authored = stroke_texture(source, RIGHT_AXIS, (270, 287, 401))
            for axis in RIGHT_PETIOLES:
                authored.alpha_composite(stroke_texture(source, axis, (270, 287, 401)))
        elif name == "leaf-rear-right":
            authored = rear_blade_texture(source)
        alpha = ImageChops.multiply(source_alpha, visible)
        if name == "shoot-core" or name == "leaf-rear-right":
            # Only reveal inferred tissue under actual overlap in the source.
            occluded = ImageChops.multiply(covered, source_alpha)
            authored.putalpha(ImageChops.multiply(authored.getchannel("A"), occluded))
        reconstruction[name] = subtract(authored.getchannel("A"), alpha)
        authored.alpha_composite(wrap_texture(source, alpha))
        if name != "soil-root":
            authored.putalpha(connected_coverage(authored.getchannel("A")))
        layers.append((name, parent, pivot, order * 2, authored))
        covered = ImageChops.lighter(covered, region)
    return list(reversed(layers)), reconstruction


def matrices(layers):
    identity = (1, 0, 0, 1, 0, 0)
    transforms = {None: identity, "soil-root": identity}
    for name, parent, (x, y), _, _ in layers:
        angle = radians(WILTED.get(name, 0))
        cn, sn = cos(angle), sin(angle)
        tx, ty = x - cn * x + sn * y, y - sn * x - cn * y
        a, b, c, d, px, py = transforms[parent]
        transforms[name] = (a * cn + c * sn, b * cn + d * sn, c * cn - a * sn, d * cn - b * sn,
                            a * tx + c * ty + px, b * tx + d * ty + py)
    return transforms


def save_webp(image, location):
    path = PACKAGE / location
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=90, method=6, exact=True)
    with Image.open(path) as decoded:
        return decoded.convert("RGBA")


def export_layers(layers):
    neutral = Image.new("RGBA", SIZE)
    wilted = Image.new("RGBA", SIZE)
    transforms = matrices(layers)
    records = []
    for name, parent, pivot, order, image in layers:
        x, y, right, bottom = bounds = image.getchannel("A").getbbox()
        cropped = image.crop(bounds)
        record = {"id": name, "parent": parent, "pivot": pivot, "bounds": [x, y, right - x, bottom - y], "zIndex": order}
        asset = f"layers/{name}.webp"
        healthy = save_webp(cropped, asset)
        records.append({**record, "asset": asset})
        neutral.alpha_composite(healthy, (x, y))
        wilted_layer = healthy
        if name in WILTED:
            tip = BLADES[name][3][-1] if name in BLADES else None
            tinted = UTILS["wilted_texture"](cropped, tip, (x, y))
            variant = f"variants/{name}-wilted.webp"
            wilted_layer = save_webp(tinted, variant)
            records.append({**record, "id": f"{name}-wilted", "parent": name, "zIndex": order + 1,
                            "asset": variant, "defaults": {"opacity": 0}})
        full = Image.new("RGBA", SIZE)
        full.paste(wilted_layer, (x, y))
        wilted.alpha_composite(UTILS["transformed"](full, transforms[name]))
    save_webp(neutral, "preview.webp")
    save_webp(wilted, "wilted.webp")
    return records, neutral, wilted


def sheet(filename, panels, columns=2, tile=(296, 330)):
    width, height = tile
    rows = (len(panels) + columns - 1) // columns
    canvas = Image.new("RGBA", (columns * width, rows * height), "#edf4e1")
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default(size=16)
    for index, (label, picture) in enumerate(panels):
        left, top = (index % columns) * width, (index // columns) * height
        draw.text((left + 10, top + 7), label, fill="#244135", font=font)
        picture = picture.copy()
        picture.thumbnail((width - 24, height - 33), Image.Resampling.LANCZOS)
        canvas.alpha_composite(picture, (left + (width - picture.width) // 2, top + 28))
    canvas.convert("RGB").save(REVIEW / filename)


def write_review(source, neutral, wilted, layers, reconstruction, geometry):
    REVIEW.mkdir(parents=True, exist_ok=True)
    sheet("source-reference.png", [("Sumber PNG", source), ("Rekonstruksi V1.1", neutral)])
    sheet("normal-vs-wilted.png", [("Normal", neutral), ("Layu", wilted)])
    tiles = [(name, image.crop(image.getchannel("A").getbbox())) for name, _, _, _, image in layers]
    sheet("layer-contact-sheet.png", tiles, columns=4)
    sheet("alpha-mask-contact-sheet.png", [(name, image.getchannel("A").convert("RGBA")) for name, image in tiles], columns=4)
    segmentation = source.copy()
    repaired = source.copy()
    anchored = neutral.copy()
    draw = ImageDraw.Draw(anchored)
    palette = ["#546fad", "#a55fa9", "#ba962e", "#8e75bd", "#4a9cb4", "#55a78c",
               "#d98fad", "#a9634e", "#66a76f", "#218290", "#8a614c"]
    for color, (name, _, pivot, _, image) in zip(palette, layers):
        tint = Image.new("RGBA", SIZE, color)
        tint.putalpha(image.getchannel("A").point(lambda value: value // 3))
        segmentation.alpha_composite(tint)
        ink = Image.new("RGBA", SIZE, "#f09329")
        ink.putalpha(reconstruction[name].point(lambda value: value * 4 // 5))
        repaired.alpha_composite(ink)
        x, y = pivot
        draw.ellipse((x - 3, y - 3, x + 3, y + 3), fill="#f09329", outline="white")
        draw.text((x + 6, y - 3), name, fill="#143929", stroke_width=1, stroke_fill="white")
    sheet("segmentation-and-occlusion.png", [("Kepemilikan tekstur", segmentation), ("Anatomi tersembunyi", repaired)],
          tile=(550, 610))
    sheet("pivot-map.png", [("Titik putar dan pangkal", anchored)], columns=1, tile=(550, 610))
    (REVIEW / "anatomy.json").write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf8")


def main():
    with Image.open(SOURCE / "kangkung.png") as original:
        source = original.convert("RGBA").resize(SIZE, Image.Resampling.LANCZOS)
    source.putalpha(source.getchannel("A").point(lambda value: value if value >= 5 else 0))
    layers, reconstruction = extract(source)
    records, neutral, wilted = export_layers(layers)
    tips = [{"layer": name, "point": spine[-1]} for name, (_, _, _, spine) in BLADES.items()]
    contacts = {
        "shoot-core": ((244, 471), 2), "shoot-left": ((217, 449), 1),
        "shoot-right": ((271, 450), 1),
    }
    geometry = {
        "sourceDimensions": SIZE, "normalizedAlphaBounds": source.getbbox(), "soilTarget": SOIL,
        "sourceFiles": {name: UTILS["source_info"](SOURCE / name) for name in ("kangkung.png", "kangkung.webp")},
        "rootContacts": list(ROOT_CONTACTS.values()),
        "stemChains": [{"label": label, "layers": ["shoot-core"] + ([parent] if parent != "shoot-core" else []) + [name]}
                       for label, (name, (parent, _, _, _)) in zip(
                           ("Daun belakang", "Kiri atas", "Kiri bawah", "Tengah atas", "Kanan atas", "Kiri depan", "Kanan bawah"),
                           BLADES.items())],
        "pivots": {name: pivot for name, _, pivot, _, _ in layers}, "leafTips": tips,
        "canopy": [item for item in tips if item["layer"] in ("leaf-top-left", "leaf-top-center", "leaf-upper-right")],
        "layers": records, "wiltedLayers": [f"{name}-wilted" for name in WILTED], "wiltedPose": WILTED,
        "junctions": [{"parentLayer": parent, "childLayer": name, "parentContact": contact, "childContact": contact,
                       "maximumGapPx": gap, "sampleRadiusPx": 6}
                      for name, parent, pivot, _, _ in layers if parent
                      for contact, gap in [contacts.get(name, (pivot, 1))]],
        "leafSpines": [{"layer": name, "points": spine} for name, (_, _, _, spine) in BLADES.items()],
        "reconstructedAlphaPixelsAt128": {name: sum(alpha.histogram()[128:]) for name, alpha in reconstruction.items()
                                         if alpha.getbbox()},
        "neutralMetrics": UTILS["fidelity"](source, neutral),
    }
    (ROOT / "scripts/kangkung-v1.1-layers.json").write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf8")
    write_review(source, neutral, wilted, layers, reconstruction, geometry)


if __name__ == "__main__":
    main()
