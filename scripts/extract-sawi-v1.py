"""Extract source-matched rosette leaves and reconstruct occluded anatomy."""

from collections import deque
from dataclasses import dataclass
from hashlib import sha256
import json
from math import cos, radians, sin
from pathlib import Path
from struct import iter_unpack

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/assets/generated"
PACKAGE = ROOT / "public/assets/pets/sawi/v1"
REVIEW = ROOT / ".artifacts/pet-animation/sawi-v1"
SIZE = (512, 532)
WIDTH, HEIGHT = SIZE
GROUND, INK = "#edf4e1", "#244135"
SOIL = (247, 432)
CROWN = (251, 397)
# These overlap-edge slivers follow the nearer leaf and petiole when the rosette droops.
OCCLUSION_OWNERS = (
    ("inner-left", "leaf-left-outer", (143, 208, 156, 219)),
    ("petiole-right-rear", "petiole-right-outer", (297, 291, 307, 311)),
)


@dataclass(frozen=True)
class Piece:
    name: str
    parent: str | None
    pivot: tuple[int, int]
    mask: Image.Image
    axis: tuple[tuple[int, int], ...] = ()
    droop: float = 0
    tint: bool = False
    reserves: Image.Image | None = None


def polygon(points):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask


def strip(points, radii):
    mask = Image.new("L", SIZE)
    draw = ImageDraw.Draw(mask)
    for i, (x, y) in enumerate(points):
        radius = radii[i]
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=255)
        if i == 0:
            continue
        x0, y0 = points[i - 1]
        previous = radii[i - 1]
        length = ((x - x0)**2 + (y - y0)**2)**.5
        nx, ny = (y0 - y) / length, (x - x0) / length
        draw.polygon([(x0 + nx*previous, y0 + ny*previous), (x + nx*radius, y + ny*radius),
                      (x - nx*radius, y - ny*radius), (x0 - nx*previous, y0 - ny*previous)], fill=255)
    return mask


def articulated_pair(key, stalk, radii, midrib, outline, droop, tint_stalk=False, reserves=None):
    petiole = f"petiole-{key}"
    return (
        Piece(petiole, "crown-base", stalk[0], strip(stalk, radii), stalk, droop[0], tint_stalk),
        Piece(f"leaf-{key}", petiole, midrib[0], polygon(outline), midrib, droop[1], True,
              polygon(reserves) if reserves else None),
    )


def anatomy():
    # Outlines keep visible blade edges, then continue through measured occlusion boundaries.
    # Fully obscured continuations are reserves, admitted only behind a visible later sheet.
    rear_center = articulated_pair("center-rear", ((245, 393), (243, 351), (244, 304), (246, 250),
        (249, 206), (252, 171)), (9, 9, 7, 6, 5, 6),
        ((252, 171), (251, 146), (252, 111), (253, 77), (255, 43), (269, 12)),
        [(249, 0), (301, 3), (329, 39), (331, 76), (311, 88), (318, 107), (312, 121),
         (300, 124), (294, 141), (278, 150), (269, 164), (255, 177), (247, 176), (229, 169),
         (211, 162), (195, 155), (178, 146), (172, 123), (170, 93), (179, 75), (197, 51), (192, 39)],
        (-.6, -3), reserves=[(190, 124), (283, 130), (281, 159), (269, 177), (251, 186), (224, 175), (199, 160)])

    rear_left = articulated_pair("left-rear", ((241, 394), (234, 365), (228, 335), (220, 310), (214, 285),
        (206, 257), (193, 236), (175, 200), (156, 171), (139, 145)), (8, 6, 6, 7, 6, 6, 6, 5, 4, 6),
        ((139, 145), (129, 124), (116, 104), (93, 88), (73, 73), (68, 60)),
        [(42, 68), (58, 47), (91, 48), (114, 48), (149, 56), (162, 75), (170, 99),
         (177, 119), (161, 136), (160, 152), (147, 174), (130, 200), (120, 200), (113, 183),
         (100, 170), (76, 169), (58, 162), (47, 137), (41, 111), (48, 98)],
        (-1.5, -6.5), reserves=[(125, 102), (164, 111), (166, 160), (158, 179), (137, 172), (117, 164)])

    rear_right = articulated_pair("right-rear", ((256, 395), (267, 359), (279, 326), (287, 303),
        (296, 280), (317, 243), (338, 213), (355, 188)), (9, 9, 8, 6, 7, 8, 7, 9),
        ((355, 188), (379, 173), (402, 140), (425, 111), (451, 93), (472, 77)),
        [(353, 146), (358, 129), (357, 96), (369, 81), (383, 77), (401, 65), (427, 57),
         (453, 55), (478, 64), (499, 86), (508, 112), (509, 169), (492, 184), (460, 197),
         (429, 205), (399, 216), (380, 230), (357, 235), (341, 226), (329, 219), (337, 202), (347, 190)],
        (1.4, 6.2), reserves=[(346, 161), (390, 188), (371, 221), (347, 235), (324, 233), (333, 211)])

    front_left = articulated_pair("left-outer", ((237, 395), (220, 374), (206, 347), (198, 316),
        (182, 281), (170, 250), (153, 224)), (9, 10, 11, 10, 9, 9, 10),
        ((153, 224), (130, 210), (99, 205), (67, 181), (33, 178), (17, 202)),
        [(0, 205), (8, 178), (34, 162), (57, 161), (85, 169), (102, 173), (119, 187), (133, 205),
         (146, 210), (170, 223), (186, 232), (194, 251), (184, 271), (173, 281), (155, 283),
         (145, 269), (131, 260), (119, 258), (105, 262), (89, 271), (67, 299), (48, 313),
         (30, 305), (19, 278), (9, 271), (1, 246)], (-3.2, -10), tint_stalk=True)

    front_right = articulated_pair("right-outer", ((266, 394), (282, 370), (296, 347), (308, 321),
        (326, 296), (344, 281)), (8, 9, 9, 8, 8, 10),
        ((344, 281), (368, 268), (393, 266), (419, 277), (444, 301), (474, 341)),
        [(313, 305), (314, 292), (330, 278), (347, 260), (377, 241), (395, 236), (407, 229), (423, 216),
         (438, 217), (451, 235), (475, 241), (492, 253), (493, 273), (509, 300), (511, 334),
         (500, 352), (483, 370), (463, 382), (446, 379), (426, 364), (415, 350), (403, 342),
         (380, 331), (363, 324), (349, 310), (334, 302), (323, 308)], (3.3, 11), tint_stalk=True)

    front_center = articulated_pair("center-front", ((252, 395), (253, 366), (255, 331), (259, 294),
        (263, 265), (267, 237)), (14, 13, 13, 12, 10, 10),
        ((267, 237), (272, 214), (283, 196), (296, 173), (306, 151), (314, 137)),
        [(254, 149), (270, 151), (282, 134), (294, 137), (306, 138), (314, 130), (324, 131),
         (328, 145), (324, 154), (326, 170), (323, 183), (316, 195), (314, 204), (307, 212),
         (304, 224), (298, 229), (296, 240), (291, 250), (286, 250), (281, 264), (272, 262),
         (262, 258), (252, 251), (244, 239), (236, 233), (231, 221), (221, 213), (218, 205),
         (224, 194), (222, 187), (231, 181), (234, 175), (244, 175), (250, 164)], (.75, 3.5))

    posterior = ImageChops.lighter(polygon([(306, 89), (325, 91), (348, 99), (358, 110), (349, 132),
         (355, 147), (372, 155), (371, 173), (365, 205), (352, 227), (335, 247), (304, 264),
         (283, 275), (283, 235), (294, 197), (294, 153)]),
        strip(((252, 398), (269, 350), (283, 307), (300, 269), (319, 233), (320, 196)), (7, 7, 7, 8, 10, 12)))
    inner_left = ImageChops.lighter(polygon([(120, 130), (133, 120), (152, 123), (169, 139), (181, 151),
         (197, 154), (212, 151), (225, 155), (238, 170), (235, 190), (227, 209), (233, 246),
         (228, 276), (217, 307), (202, 326), (187, 339), (151, 349), (119, 333), (122, 306),
         (137, 284), (151, 281), (170, 279), (173, 244), (158, 222), (135, 200), (143, 184), (140, 163),
         (124, 161), (116, 150)]), strip(((236, 394), (224, 350), (212, 305), (199, 260),
         (182, 213), (163, 180), (148, 154)), (8, 9, 7, 8, 7, 8, 9)))
    return (
        Piece("soil-root", None, SOIL, polygon([(0, 397), (511, 397), (511, 531), (0, 531)])),
        *rear_center,
        Piece("inner-right", "petiole-center-rear", (319, 233), posterior, ((270, 351), (307, 230), (329, 111)), tint=True),
        *rear_left,
        Piece("inner-left", "petiole-left-rear", (163, 180), inner_left, ((226, 353), (190, 230), (137, 143)), tint=True),
        *rear_right,
        *front_left,
        *front_right,
        *front_center,
        Piece("crown-base", "soil-root", CROWN,
              polygon([(223, 388), (232, 389), (241, 390), (252, 388), (264, 389), (278, 387),
                       (282, 396), (278, 407), (274, 421), (253, 425), (230, 421), (224, 403)])),
    )


def nearest_pixels(seeds, box=(0, 0, WIDTH, HEIGHT)):
    left, top, right, bottom = box
    nearest = [-1] * (WIDTH * HEIGHT)
    queue = deque(seeds)
    for index in seeds:
        nearest[index] = index
    while queue:
        index = queue.popleft()
        x, y = index % WIDTH, index // WIDTH
        candidates = (index - 1 if x > left else -1, index + 1 if x < right - 1 else -1,
                      index - WIDTH if y > top else -1, index + WIDTH if y < bottom - 1 else -1)
        for neighbor in candidates:
            if neighbor >= 0 and nearest[neighbor] == -1:
                nearest[neighbor] = nearest[index]
                queue.append(neighbor)
    return nearest


def mirror_across_midrib(x, y, axis):
    closest = None
    for (x0, y0), (x1, y1) in zip(axis, axis[1:]):
        dx, dy = x1 - x0, y1 - y0
        distance = ((x - x0)*dx + (y - y0)*dy) / (dx*dx + dy*dy)
        t = min(1, max(0, distance))
        px, py = x0 + t*dx, y0 + t*dy
        error = (x-px)**2 + (y-py)**2
        if closest is None or error < closest[0]:
            closest = error, px, py
    if closest is None:
        return x, y
    _, px, py = closest
    return min(WIDTH-1, max(0, round(2*px-x))), min(HEIGHT-1, max(0, round(2*py-y)))


def extract(source, pieces):
    pixels = list(iter_unpack("BBBB", source.tobytes()))
    owners = bytearray(WIDTH * HEIGHT)
    for number, piece in enumerate(pieces, 1):
        for index, value in enumerate(piece.mask.tobytes()):
            if value and pixels[index][3]:
                owners[index] = number
    nearest = nearest_pixels([i for i, owner in enumerate(owners) if owner])
    for i, pixel in enumerate(pixels):
        if pixel[3] and not owners[i]:
            owners[i] = owners[nearest[i]]

    numbers = {piece.name: number for number, piece in enumerate(pieces, 1)}
    removed = {}
    for donor, receiver, (left, top, right, bottom) in OCCLUSION_OWNERS:
        cutout = Image.new("L", SIZE)
        ImageDraw.Draw(cutout).rectangle((left, top, right-1, bottom-1), fill=255)
        removed[donor] = cutout
        for y in range(top, bottom):
            for x in range(left, right):
                index = y*WIDTH + x
                if owners[index] == numbers[donor]:
                    owners[index] = numbers[receiver]

    textures, hidden_masks = {}, {}
    for number, piece in enumerate(pieces, 1):
        visible = [i for i, owner in enumerate(owners) if owner == number]
        seeds = [i for i in visible if pixels[i][3] >= 128]
        if not seeds:
            raise ValueError(f"No opaque source sample for {piece.name}")
        full_mask = ImageChops.lighter(piece.mask, piece.reserves) if piece.reserves is not None else piece.mask
        if piece.name in removed:
            full_mask = ImageChops.subtract(full_mask, removed[piece.name])
        left, top, right, bottom = full_mask.getbbox()
        left = max(0, min(left-2, min(i % WIDTH for i in seeds)))
        top = max(0, min(top-2, min(i // WIDTH for i in seeds)))
        right = min(WIDTH, max(right+2, max(i % WIDTH for i in seeds)+1))
        bottom = min(HEIGHT, max(bottom+2, max(i // WIDTH for i in seeds)+1))
        nearest = nearest_pixels(seeds, (left, top, right, bottom))
        coverage = full_mask.filter(ImageFilter.GaussianBlur(.55)).tobytes()
        texture = Image.new("RGBA", SIZE)
        matte = Image.new("L", SIZE)
        out, hidden = texture.load(), matte.load()
        for index, (owner, alpha) in enumerate(zip(owners, coverage)):
            x, y = index % WIDTH, index // WIDTH
            original = pixels[index]
            if owner == number:
                out[x, y] = original
            elif owner > number and alpha >= 20 and original[3] >= 210 and left <= x < right and top <= y < bottom:
                rx, ry = mirror_across_midrib(x, y, piece.axis)
                rx, ry = min(right-1, max(left, rx)), min(bottom-1, max(top, ry))
                sample = ry*WIDTH + rx
                if owners[sample] == number and pixels[sample][3] >= 128:
                    rgb = pixels[sample][:3]
                else:
                    # Sample reflected and adjacent material. The adjacent sample wins distant reflections.
                    reflected, adjacent = pixels[nearest[sample]], pixels[nearest[index]]
                    rgb = tuple(round((2*adjacent[channel] + reflected[channel])/3) for channel in range(3))
                out[x, y] = (*rgb, alpha)
                hidden[x, y] = alpha
        textures[piece.name], hidden_masks[piece.name] = texture, matte
    return textures, hidden_masks, owners


def wilted_texture(texture, tip):
    def color(x, y, red, green, blue, alpha):
        if alpha == 0:
            return (0, 0, 0, 0)
        distance = ((x-tip[0])**2+(y-tip[1])**2)**.5 if tip else 58
        warm = max(0, 1-distance/58)
        return (min(255, round(red + (green-red)*.43 + 7 + 8*warm)),
                max(0, round(green - 13 - 6*warm)), min(255, round(blue + 8 - 3*warm)), alpha)

    tinted = Image.new("RGBA", SIZE)
    pixels = iter_unpack("BBBB", texture.tobytes())
    tinted.putdata([color(i % WIDTH, i // WIDTH, *pixel) for i, pixel in enumerate(pixels)])
    return tinted


def save_webp(texture, name):
    path = PACKAGE / name
    path.parent.mkdir(parents=True, exist_ok=True)
    texture.save(path, "WEBP", quality=89, method=4, exact=True)
    with Image.open(path) as decoded:
        return decoded.convert("RGBA")


def inverse_pose(piece, poses):
    a, b, c, d, e, f = poses[piece.parent]
    x, y = piece.pivot
    angle = radians(piece.droop)
    cn, sn = cos(angle), sin(angle)
    tx, ty = x - cn*x - sn*y, y + sn*x - cn*y
    return (cn*a + sn*d, cn*b + sn*e, cn*c + sn*f + tx,
            -sn*a + cn*d, -sn*b + cn*e, -sn*c + cn*f + ty)


def write_assets(pieces, textures):
    neutral, wilted = Image.new("RGBA", SIZE), Image.new("RGBA", SIZE)
    poses = {None: (1, 0, 0, 0, 1, 0), "crown-base": (1, 0, 0, 0, 1, 0)}
    layers = []
    for order, piece in enumerate(pieces):
        texture = textures[piece.name]
        left, top, right, bottom = box = texture.getchannel("A").getbbox()
        record = {"id": piece.name, "parent": piece.parent, "pivot": piece.pivot,
                  "bounds": [left, top, right-left, bottom-top], "zIndex": order*2}
        asset = f"layers/{piece.name}.webp"
        decoded = save_webp(texture.crop(box), asset)
        layers.append({**record, "asset": asset})
        neutral.alpha_composite(decoded, (left, top))
        poses[piece.name] = inverse_pose(piece, poses)
        layer_texture = Image.new("RGBA", SIZE)
        layer_texture.paste(decoded, (left, top))
        if piece.tint:
            asset = f"variants/{piece.name}-wilted.webp"
            tip = piece.axis[-1] if piece.name.startswith("leaf-") else None
            variant = save_webp(wilted_texture(texture, tip).crop(box), asset)
            layer_texture.alpha_composite(variant, (left, top))
            layers.append({**record, "id": f"{piece.name}-wilted", "parent": piece.name,
                           "zIndex": record["zIndex"] + 1, "asset": asset, "defaults": {"opacity": 0}})
        wilted.alpha_composite(layer_texture.transform(SIZE, Image.Transform.AFFINE, poses[piece.name],
                                                      resample=Image.Resampling.BICUBIC))
    save_webp(neutral, "preview.webp")
    save_webp(wilted, "wilted.webp")
    return layers, neutral, wilted


def info(path):
    with Image.open(path) as image:
        alpha = image.convert("RGBA").getchannel("A")
        return {"dimensions": image.size, "bytes": path.stat().st_size, "sha256": sha256(path.read_bytes()).hexdigest(),
                "alphaBoundsAt5": alpha.point(lambda value: 255 if value >= 5 else 0).getbbox()}


def fidelity(source, neutral):
    result = {}
    for cutoff in (5, 128):
        a, b = (image.getchannel("A").point(lambda value: 255 if value >= cutoff else 0) for image in (source, neutral))
        result[f"silhouetteIoUAt{cutoff}"] = round(ImageChops.darker(a, b).histogram()[255] /
                                                 ImageChops.lighter(a, b).histogram()[255], 6)
    flat = [Image.alpha_composite(Image.new("RGBA", SIZE, GROUND), image).convert("RGB") for image in (source, neutral)]
    histogram = ImageChops.difference(*flat).histogram()
    result["meanAbsoluteRgbDifference"] = round(sum(i % 256*n for i, n in enumerate(histogram)) / (WIDTH*HEIGHT*3), 4)
    return result


def junction(parent, child, point, textures):
    alpha = [textures[layer].getpixel(point)[3] for layer in (parent, child)]
    if min(alpha) < 128:
        raise ValueError(f"Junction {parent} → {child} is not covered by both physical textures at {point}: {alpha}")
    return {"parentLayer": parent, "childLayer": child, "parentContact": point, "childContact": point,
            "maximumGapPx": .1, "sampleRadiusPx": 2}


def plot(name, panels, columns=2, tile=(286, 296)):
    w, h = tile
    output = Image.new("RGBA", (columns*w, ((len(panels)+columns-1)//columns)*h), GROUND)
    font = ImageFont.load_default(size=15)
    draw = ImageDraw.Draw(output)
    for index, (label, image) in enumerate(panels):
        x, y = index % columns*w, index // columns*h
        thumb = image.convert("RGBA")
        thumb.thumbnail((w-16, h-28), Image.Resampling.LANCZOS)
        output.alpha_composite(thumb, (x+(w-thumb.width)//2, y+25))
        draw.text((x+9, y+6), label, font=font, fill=INK)
    output.convert("RGB").save(REVIEW / name)


def review_files(source, neutral, wilted, pieces, textures, masks, owners, metadata):
    palette = ["#6d4c41", "#f7b267", "#e17745", "#9c89b8", "#81977a", "#60a876", "#b76bb9", "#4f93af",
               "#83bccc", "#c15e60", "#f2a0a1", "#6a7950", "#9cb06c", "#69358c", "#af9cc8", "#ebb483"]
    indexed = Image.frombytes("L", SIZE, bytes(owners))
    indexed.putpalette([0, 0, 0] + [int(color[i:i+2], 16) for color in palette for i in (1, 3, 5)])
    segmentation = indexed.convert("RGBA")
    segmentation.putalpha(source.getchannel("A"))
    plot("source-versus-neutral.png", [("PNG sumber", source), ("Rekonstruksi netral", neutral)])
    plot("normal-versus-wilted.png", [("Normal", neutral), ("Layu", wilted)])
    plot("segmentation-map.png", [("Pemilik piksel sumber", segmentation), ("Sumber", source)])
    plot("complete-layer-contact-sheet.png", [(piece.name, textures[piece.name]) for piece in pieces], columns=4)
    reserves = []
    for piece in pieces:
        area = Image.new("RGBA", SIZE, "#c23c71")
        area.putalpha(masks[piece.name])
        reserves.append((piece.name, area))
    plot("occluded-surface-map.png", reserves, columns=4)
    anatomy_map = source.copy()
    draw = ImageDraw.Draw(anatomy_map)
    colors = ("#f1413b", "#f4961a", "#46ddbd", "#79cbff", "#d1a3ff", "#ffe12a")
    for index, chain in enumerate(metadata["stemChains"]):
        lookup = {piece.name: piece for piece in pieces}
        stalk, leaf = (lookup[name] for name in chain["layers"])
        for part in [stalk, leaf]:
            draw.line(part.axis, fill=colors[index], width=2)
            x, y = part.pivot
            draw.ellipse((x-3, y-3, x+3, y+3), fill=colors[index], outline=INK)
    for x, y in [CROWN, SOIL]:
        draw.ellipse((x-4, y-4, x+4, y+4), outline="white", width=2)
    plot("basal-crown-petiole-map.png", [("Pangkal, tulang daun, dan sasaran tanah", anatomy_map)], columns=1, tile=(532, 561))
    (REVIEW / "anatomy.json").write_text(json.dumps(metadata, indent=2)+"\n", encoding="utf-8")


def main():
    REVIEW.mkdir(parents=True, exist_ok=True)
    with Image.open(SOURCE / "sawi.png") as original:
        source = original.convert("RGBA").resize(SIZE, Image.Resampling.LANCZOS)
    pieces = anatomy()
    textures, hidden, owners = extract(source, pieces)
    layers, neutral, wilted = write_assets(pieces, textures)
    blades = [piece for piece in pieces if piece.name.startswith("leaf-")]
    stalks = [piece for piece in pieces if piece.name.startswith("petiole-")]
    chains = {"center-rear": "Tengah belakang", "left-rear": "Kiri belakang", "right-rear": "Kanan belakang",
              "left-outer": "Kiri luar", "right-outer": "Kanan luar", "center-front": "Tengah depan"}
    junctions = [junction("soil-root", "crown-base", (252, 410), textures)]
    junctions += [junction("crown-base", stalk.name, stalk.pivot, textures) for stalk in stalks]
    junctions += [junction(blade.parent, blade.name, blade.pivot, textures) for blade in blades]
    geometry = {
        "sourceDimensions": SIZE,
        "sourceFiles": {name: info(SOURCE/name) for name in ("sawi.png", "sawi.webp")},
        "basalCrown": {"layer": "crown-base", "point": CROWN},
        "rootContacts": [(252, 410), (232, 415), (271, 416)],
        "soilTarget": SOIL,
        "stemChains": [{"label": label, "layers": [f"petiole-{key}", f"leaf-{key}"]} for key, label in chains.items()],
        "pivots": {piece.name: piece.pivot for piece in pieces},
        "leafTips": [{"layer": piece.name, "point": piece.axis[-1]} for piece in blades],
        "leafSpines": [{"layer": piece.name, "points": piece.axis} for piece in blades],
        "foliage": [{"layer": "inner-left", "point": (149, 144), "label": "Daun sela kiri"},
                    {"layer": "inner-right", "point": (329, 123), "label": "Daun belakang"},
                    {"layer": "leaf-center-front", "point": (280, 190), "label": "Daun depan"}],
        "junctions": junctions,
        "wiltedLayers": [f"{piece.name}-wilted" for piece in pieces if piece.tint],
        "wiltedPose": {piece.name: piece.droop for piece in pieces if piece.droop},
        "neutralMetrics": fidelity(source, neutral),
        "reconstructedPixels": {name: sum(value >= 128 for value in mask.tobytes()) for name, mask in hidden.items()},
        "layers": layers,
    }
    (ROOT/"scripts/sawi-v1-layers.json").write_text(json.dumps(geometry, indent=2)+"\n", encoding="utf-8")
    review_files(source, neutral, wilted, pieces, textures, hidden, owners, geometry)


if __name__ == "__main__":
    main()
