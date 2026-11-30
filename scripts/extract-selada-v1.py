"""Extract Selada's overlapping leaves and their obscured attachment surfaces."""

from collections import deque
from dataclasses import dataclass
from hashlib import sha256
import json
from math import cos, radians, sin
from pathlib import Path
from shutil import copyfile
from struct import iter_unpack

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/assets/generated"
PACKAGE = ROOT / "public/assets/pets/selada/v1"
REVIEW = ROOT / ".artifacts/pet-animation/selada-v1"
SIZE = WIDTH, HEIGHT = 512, 468
GROUND = "#ecf1e0"
CROWN = (245, 357)
SOIL = (236, 402)
ROOT_CONTACTS = [(228, 370), (245, 373), (260, 372)]
RESERVE_PATCHES = {
    "foliage-center-rear": (302, 64), "foliage-left-rear": (102, 115), "foliage-right-rear": (367, 120),
    "leaf-left-outer": (108, 260), "leaf-right-outer": (431, 195),
}
PATCH_RADIUS = 12

Point = tuple[int, int]


@dataclass(frozen=True)
class Piece:
    id: str
    parent: str | None
    pivot: Point
    contour: Image.Image
    axis: tuple[Point, ...] = ()
    droop: float = 0
    tip_warmth: float | None = None
    reserve: Image.Image | None = None


def polygon(points):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask


def strip(axis, radii):
    mask = Image.new("L", SIZE)
    draw = ImageDraw.Draw(mask)
    for i, (x, y) in enumerate(axis):
        radius = radii[i]
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=255)
        if i == 0:
            continue
        x0, y0 = axis[i - 1]
        previous = radii[i - 1]
        length = ((x - x0)**2 + (y - y0)**2)**.5
        nx, ny = (y0 - y) / length, (x - x0) / length
        draw.polygon([(x0 + nx*previous, y0 + ny*previous), (x + nx*radius, y + ny*radius),
                      (x - nx*radius, y - ny*radius), (x0 - nx*previous, y0 - ny*previous)], fill=255)
    return mask


def anatomy():
    left_stalk = ((235, 354), (225, 337), (215, 320), (206, 303), (197, 285))
    right_stalk = ((255, 354), (273, 326), (294, 292), (317, 261), (339, 233), (356, 211))
    left_blade = ((197, 285), (166, 262), (144, 251), (116, 243), (88, 244), (61, 247), (30, 250))
    right_blade = ((356, 211), (378, 199), (403, 193), (430, 195), (458, 201), (485, 211))
    rear_center = ((244, 354), (258, 299), (270, 239), (280, 185), (287, 127), (309, 84), (337, 34))
    rear_left = ((232, 354), (211, 306), (182, 260), (150, 209), (118, 155), (103, 118), (101, 86))
    rear_right = ((255, 354), (267, 308), (285, 259), (303, 213), (332, 168), (360, 127), (397, 96))
    inner = ((246, 354), (251, 325), (266, 291), (282, 251), (298, 212), (315, 168), (347, 150))
    center_rear_reserve = polygon([
        (149, 68), (231, 49), (288, 70), (342, 96), (327, 153), (314, 202), (295, 262),
        (270, 319), (255, 361), (233, 365), (220, 326), (198, 271), (175, 221), (151, 155),
    ])
    left_rear_reserve = ImageChops.lighter(strip(rear_left, (12, 12, 21, 28, 26, 21, 12)), polygon([
        (67, 200), (91, 198), (119, 202), (146, 211), (164, 230), (184, 252), (200, 274),
        (192, 293), (171, 280), (147, 261), (121, 244), (98, 238), (81, 234), (70, 224),
    ]))
    right_rear_reserve = strip(rear_right, (11, 12, 17, 22, 24, 26, 11))
    left_blade_reserve = polygon([
        (79, 228), (119, 227), (153, 233), (176, 237), (201, 247), (219, 270), (218, 294),
        (207, 313), (190, 306), (173, 287), (149, 272), (112, 263), (78, 250),
    ])
    right_blade_reserve = polygon([
        (337, 186), (383, 174), (433, 179), (445, 198), (430, 226), (395, 260), (353, 277),
        (326, 255), (322, 233),
    ])

    return (
        Piece("soil-root", None, SOIL, polygon([(0, 363), (511, 363), (511, 467), (0, 467)])),
        Piece("foliage-center-rear", "crown-base", rear_center[0], polygon([
            (111, 0), (390, 0), (382, 57), (372, 82), (355, 93), (338, 111), (328, 139),
            (321, 180), (304, 229), (279, 282), (255, 359), (235, 366), (219, 334), (196, 279),
            (173, 228), (152, 166), (136, 125), (110, 99),
        ]), rear_center, droop=.8, tip_warmth=.18, reserve=center_rear_reserve),
        Piece("foliage-left-rear", "crown-base", rear_left[0], polygon([
            (0, 71), (113, 68), (126, 78), (115, 94), (120, 102), (129, 103), (140, 110),
            (147, 122), (144, 134), (150, 147), (153, 174), (163, 195), (183, 225), (193, 257),
            (213, 300), (238, 345), (242, 362), (224, 367), (215, 351), (192, 306), (166, 264),
            (130, 233), (105, 221), (74, 222), (58, 205), (1, 205),
        ]), rear_left, droop=-2.0, tip_warmth=.40, reserve=left_rear_reserve),
        Piece("petiole-right-outer", "crown-base", right_stalk[0], strip(right_stalk, (9, 8, 8, 8, 8, 11)),
              right_stalk, droop=2.4, tip_warmth=.10),
        Piece("leaf-right-outer", "petiole-right-outer", right_blade[0], polygon([
            (349, 183), (372, 168), (399, 155), (414, 140), (424, 133), (428, 124), (433, 111), (478, 127),
            (505, 169), (511, 262), (484, 292), (433, 313), (395, 304), (363, 290), (346, 270),
            (337, 271), (324, 256), (322, 236), (333, 215),
        ]), right_blade, droop=5.0, tip_warmth=.82, reserve=right_blade_reserve),
        Piece("foliage-right-rear", "crown-base", rear_right[0], polygon([
            (313, 93), (325, 90), (341, 81), (390, 72), (432, 86), (425, 111), (423, 124),
            (420, 130), (413, 132), (408, 137), (408, 143), (396, 157), (384, 166), (373, 171),
            (359, 177), (349, 186),
            (332, 204), (312, 232), (292, 269), (276, 313), (266, 347), (261, 363), (243, 363),
            (249, 321), (262, 275), (272, 226), (282, 184), (289, 150), (299, 121),
        ]), rear_right, droop=2.1, tip_warmth=.42, reserve=right_rear_reserve),
        Piece("petiole-left-outer", "crown-base", left_stalk[0], strip(left_stalk, (9, 9, 9, 10, 11)),
              left_stalk, droop=-2.7, tip_warmth=.10),
        Piece("leaf-left-outer", "petiole-left-outer", left_blade[0], polygon([
            (0, 201), (53, 208), (64, 206), (80, 211), (95, 217), (106, 215), (120, 219),
            (131, 222), (142, 230), (157, 237), (167, 237), (183, 243), (194, 249),
            (207, 257), (221, 286), (221, 306), (212, 333), (190, 334), (167, 328),
            (147, 324), (108, 328), (50, 317), (11, 304), (0, 281),
        ]), left_blade, droop=-5.9, tip_warmth=1, reserve=left_blade_reserve),
        Piece("foliage-inner", "crown-base", inner[0], polygon([
            (54, 146), (65, 145), (73, 152), (79, 153), (84, 147), (90, 157), (97, 164),
            (104, 173), (115, 171), (125, 177), (136, 178), (143, 174), (139, 166), (131, 160),
            (129, 149), (135, 141), (141, 145), (148, 147), (151, 139), (145, 130),
            (151, 126), (149, 115), (142, 113), (140, 105), (145, 103), (147, 96), (139, 92),
            (147, 88), (147, 80), (153, 74), (146, 71), (148, 65), (161, 57), (171, 55),
            (180, 59), (191, 67), (198, 63), (204, 74), (217, 77), (227, 70), (234, 74),
            (240, 67), (246, 67), (247, 77), (256, 78), (261, 84), (270, 81), (280, 87),
            (288, 90), (290, 104), (303, 106), (307, 114), (317, 119), (322, 132),
            (330, 133), (336, 142), (346, 143), (357, 149), (360, 157), (352, 164), (342, 160),
            (335, 167), (332, 177), (328, 191), (322, 203), (313, 221), (322, 220), (328, 214),
            (336, 211), (339, 205), (347, 209), (352, 203), (348, 190), (351, 181),
            (356, 172), (364, 169), (372, 174), (382, 176), (384, 183), (379, 189), (381, 194),
            (390, 197), (393, 203), (392, 210), (398, 218), (397, 232), (394, 246), (388, 251),
            (380, 248), (373, 239), (366, 235), (361, 241), (360, 250), (355, 259), (348, 260),
            (344, 269), (353, 275), (350, 281), (360, 289), (370, 295), (369, 306), (336, 311),
            (316, 301), (305, 303), (311, 324), (286, 337), (274, 348), (264, 362), (252, 367),
            (229, 367), (216, 351), (204, 339), (201, 330), (196, 325), (187, 325), (177, 316),
            (180, 307), (185, 304), (180, 298), (168, 304), (162, 300), (157, 288), (163, 279),
            (172, 276), (183, 269), (192, 271), (197, 283), (198, 272), (194, 262), (184, 250),
            (178, 247), (170, 252), (160, 247), (152, 248), (146, 239), (140, 236), (140, 228),
            (132, 223), (128, 216), (119, 210), (114, 204), (107, 202), (103, 195), (94, 191),
            (86, 184), (81, 179), (75, 182), (68, 181), (60, 176), (52, 171), (50, 162),
        ]), inner, droop=-.45, tip_warmth=.28),
        Piece("crown-base", "soil-root", CROWN, polygon([
            (218, 346), (227, 351), (237, 350), (245, 354), (253, 349), (263, 349), (272, 343),
            (273, 352), (269, 364), (268, 373), (258, 378), (244, 379), (231, 376), (224, 374),
            (218, 365),
        ])),
    )


def expand_nearest(seeds, bounds):
    left, top, right, bottom = bounds
    result = [-1] * (WIDTH * HEIGHT)
    pending = deque(seeds)
    for seed in seeds:
        result[seed] = seed
    while pending:
        index = pending.popleft()
        x, y = index % WIDTH, index // WIDTH
        for neighbor in (index - 1 if x > left else -1, index + 1 if x < right - 1 else -1,
                         index - WIDTH if y > top else -1, index + WIDTH if y < bottom - 1 else -1):
            if neighbor >= 0 and result[neighbor] == -1:
                result[neighbor] = result[index]
                pending.append(neighbor)
    return result


def nearest_axis(x, y, axis):
    nearest = (float("inf"), x, y)
    for (x0, y0), (x1, y1) in zip(axis, axis[1:]):
        dx, dy = x1 - x0, y1 - y0
        along = max(0, min(1, ((x - x0)*dx + (y - y0)*dy) / (dx*dx + dy*dy)))
        px, py = x0 + along*dx, y0 + along*dy
        nearest = min(nearest, ((x-px)**2 + (y-py)**2, px, py))
    return nearest


def owners_of(pixels, pieces):
    owners = bytearray(WIDTH * HEIGHT)
    for i, piece in enumerate(pieces, 1):
        for index, value in enumerate(piece.contour.tobytes()):
            if value and pixels[index][3]:
                owners[index] = i
    nearest = expand_nearest([i for i, number in enumerate(owners) if number], (0, 0, WIDTH, HEIGHT))
    reassigned = 0
    for i, pixel in enumerate(pixels):
        if pixel[3] and not owners[i]:
            owners[i] = owners[nearest[i]]
            reassigned += pixel[3] >= 128
    return owners, reassigned


def hidden_petiole_sample(piece, child_number, pixels, owners):
    tip = piece.axis[-1]
    opaque_blade = [j for j, owner in enumerate(owners) if owner == child_number and pixels[j][3] >= 214]
    # A concealed outer petiole has no source pixels of its own. Match the adjoining blade,
    # retaining its lighting direction across the narrow stem rather than borrowing another leaf.
    seed = min(opaque_blade, key=lambda j: (j % WIDTH-tip[0])**2 + (j // WIDTH-tip[1])**2)
    red, green, blue = pixels[seed][:3]
    base = ((red + 2*green)//3, min(255, green+12), blue+11)

    def color(x, y):
        _, center_x, _ = nearest_axis(x, y, piece.axis)
        light = max(-18, min(18, round((x-center_x) * 2)))
        return tuple(max(0, min(255, channel + light)) for channel in base)

    return color


def reflected_tile(coordinate):
    period = 4 * PATCH_RADIUS
    phase = coordinate % period
    return min(phase, period - phase) - PATCH_RADIUS


def reserve_color(x, y, patch, boundary, rgb, pixels):
    sample_x = patch[0] + reflected_tile(x + round(y*.47))
    sample_y = patch[1] + reflected_tile(y - round(x*.29))
    sample = pixels[sample_y*WIDTH + sample_x][:3]
    distance = ((x - boundary % WIDTH)**2 + (y - boundary // WIDTH)**2)**.5
    amount = min(.92, max(0, (distance - 4) / 23))
    return tuple(round(start + (end-start)*amount) for start, end in zip(rgb, sample))


def extract(source, pieces):
    pixels = list(iter_unpack("BBBB", source.tobytes()))
    owners, reassigned = owners_of(pixels, pieces)
    textures, reserves = {}, {}
    for i, piece in enumerate(pieces, 1):
        # Authored contours determine visible ownership. The extended masks contribute only below an occluder.
        coverage = ImageChops.lighter(piece.contour, piece.reserve) if piece.reserve is not None else piece.contour
        coverage = coverage.filter(ImageFilter.GaussianBlur(.72))
        claimed = [j for j, owner in enumerate(owners) if owner == i]
        left, top, right, bottom = coverage.getbbox()
        patch = RESERVE_PATCHES.get(piece.id)
        if patch:
            donor = [y*WIDTH+x for y in range(patch[1]-PATCH_RADIUS, patch[1]+PATCH_RADIUS+1)
                     for x in range(patch[0]-PATCH_RADIUS, patch[0]+PATCH_RADIUS+1)]
            if any(owners[index] != i or pixels[index][3] < 214 for index in donor):
                raise ValueError(f"Reserve sample for {piece.id} touches another anatomy")
        petiole_color = None
        if claimed:
            left = min(left, min(j % WIDTH for j in claimed))
            top = min(top, min(j // WIDTH for j in claimed))
            right = max(right, max(j % WIDTH for j in claimed) + 1)
            bottom = max(bottom, max(j // WIDTH for j in claimed) + 1)
            seeds = [j for j in claimed if pixels[j][3] >= 180]
            nearest = expand_nearest(seeds, (left, top, right, bottom))
        else:
            child_number = next(j for j, child in enumerate(pieces, 1) if child.parent == piece.id)
            petiole_color = hidden_petiole_sample(piece, child_number, pixels, owners)
        layer = Image.new("RGBA", SIZE)
        reserve = Image.new("L", SIZE)
        rgba, hidden = layer.load(), reserve.load()
        for j, alpha in enumerate(coverage.tobytes()):
            owner = owners[j]
            x, y = j % WIDTH, j // WIDTH
            if owner == i:
                rgba[x, y] = pixels[j]
            elif owner > i and alpha >= 16 and pixels[j][3] >= 214:
                if petiole_color:
                    rgb = petiole_color(x, y)
                else:
                    _, axis_x, axis_y = nearest_axis(x, y, piece.axis)
                    rx, ry = round(2*axis_x-x), round(2*axis_y-y)
                    if not (left <= rx < right and top <= ry < bottom):
                        rx, ry = x, y
                    reflected = ry * WIDTH + rx
                    adjacent = pixels[nearest[j]]
                    sample = pixels[nearest[reflected]]
                    if owners[reflected] == i and pixels[reflected][3] >= 214:
                        rgb = sample[:3]
                    else:
                        rgb = tuple(round((3*a + b) / 4) for a, b in zip(adjacent[:3], sample[:3]))
                    if patch:
                        rgb = reserve_color(x, y, patch, nearest[j], rgb, pixels)
                rgba[x, y] = (*rgb, alpha)
                hidden[x, y] = alpha
        textures[piece.id], reserves[piece.id] = layer, reserve
    return textures, reserves, owners, reassigned


def wilted_texture(texture, piece, bounds):
    tip = piece.axis[-1]
    left, top, right, bottom = bounds
    width = right - left
    tinted = []
    for index, (red, green, blue, alpha) in enumerate(iter_unpack("BBBB", texture.crop(bounds).tobytes())):
        distance = ((left + index % width - tip[0])**2 + (top + index // width - tip[1])**2)**.5
        tip_weight = piece.tip_warmth * max(0, 1 - distance / 76)
        red = min(255, round(red + (green-red)*.56 + 10 + 7*tip_weight))
        green = max(0, round(green - 14 - 10*tip_weight))
        blue = min(255, round(blue + 9 - 7*tip_weight))
        tinted.append((red, green, blue, alpha))
    output = Image.new("RGBA", (width, bottom - top))
    output.putdata(tinted)
    return output


def save_webp(image, name):
    path = PACKAGE / name
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=88, method=4, exact=True)
    with Image.open(path) as encoded:
        return encoded.convert("RGBA")


def inverse_transform(piece, parent):
    a, b, c, d, e, f = parent
    x, y = piece.pivot
    cn, sn = cos(radians(piece.droop)), sin(radians(piece.droop))
    return (cn*a + sn*d, cn*b + sn*e, cn*c + sn*f + x - cn*x - sn*y,
            -sn*a + cn*d, -sn*b + cn*e, -sn*c + cn*f + y + sn*x - cn*y)


def write_assets(pieces, textures):
    neutral, wilted = Image.new("RGBA", SIZE), Image.new("RGBA", SIZE)
    identity = (1, 0, 0, 0, 1, 0)
    poses = {None: identity, "crown-base": identity}
    layers, variants = [], []
    for order, piece in enumerate(pieces):
        texture = textures[piece.id]
        left, top, right, bottom = bounds = texture.getchannel("A").getbbox()
        layer = {"id": piece.id, "parent": piece.parent, "pivot": piece.pivot,
                 "bounds": [left, top, right-left, bottom-top], "zIndex": (order+1)*2,
                 "asset": f"layers/{piece.id}.webp"}
        decoded = save_webp(texture.crop(bounds), layer["asset"])
        layers.append(layer)
        neutral.alpha_composite(decoded, (left, top))
        full = Image.new("RGBA", SIZE)
        full.paste(decoded, (left, top))
        if piece.tip_warmth is not None:
            variant_id = f"{piece.id}-wilted"
            variants.append(variant_id)
            variant = {**layer, "id": variant_id, "parent": piece.id, "zIndex": layer["zIndex"] + 1,
                       "asset": f"variants/{variant_id}.webp", "defaults": {"opacity": 0}}
            decoded = save_webp(wilted_texture(texture, piece, bounds), variant["asset"])
            layers.append(variant)
            full.alpha_composite(decoded, (left, top))
        poses[piece.id] = inverse_transform(piece, poses[piece.parent])
        wilted.alpha_composite(full.transform(SIZE, Image.Transform.AFFINE, poses[piece.id],
                                               resample=Image.Resampling.BICUBIC))
    save_webp(neutral, "preview.webp")
    save_webp(wilted, "wilted.webp")
    return layers, variants, neutral, wilted


def file_info(path):
    with Image.open(path) as image:
        alpha = image.convert("RGBA").getchannel("A")
        histogram = alpha.histogram()
        return {"dimensions": image.size, "bytes": path.stat().st_size, "sha256": sha256(path.read_bytes()).hexdigest(),
                "alphaBoundsAt5": alpha.point(lambda value: 255 if value >= 5 else 0).getbbox(),
                "alphaHistogram": {"0": histogram[0], "1-4": sum(histogram[1:5]), "5-127": sum(histogram[5:128]),
                                   "128-254": sum(histogram[128:255]), "255": histogram[255]}}


def fidelity(source, neutral):
    results = {}
    for threshold in (5, 128):
        a, b = [image.getchannel("A").point(lambda x: 255 if x >= threshold else 0) for image in (source, neutral)]
        results[f"silhouetteIoUAt{threshold}"] = round(ImageChops.darker(a, b).histogram()[255] /
                                                       ImageChops.lighter(a, b).histogram()[255], 6)
    flat = [Image.alpha_composite(Image.new("RGBA", SIZE, GROUND), image).convert("RGB") for image in (source, neutral)]
    histogram = ImageChops.difference(*flat).histogram()
    results["meanAbsoluteRgbDifference"] = round(sum(i % 256*n for i, n in enumerate(histogram)) / (WIDTH*HEIGHT*3), 4)
    return results


def make_junction(parent, child, point, textures):
    local_alpha = [textures[layer].getpixel(point)[3] for layer in (parent, child)]
    if min(local_alpha) < 128:
        raise ValueError(f"Attachment {parent} to {child} at {point} has alpha {local_alpha}")
    return {"parentLayer": parent, "childLayer": child, "parentContact": point, "childContact": point,
            "maximumGapPx": .1, "sampleRadiusPx": 2}


def panel(name, images, columns=2, tile=(288, 275)):
    width, height = tile
    output = Image.new("RGBA", (columns*width, ((len(images)+columns-1)//columns)*height), GROUND)
    font = ImageFont.load_default(size=15)
    draw = ImageDraw.Draw(output)
    for index, (label, image) in enumerate(images):
        x, y = index % columns*width, index // columns*height
        thumb = image.convert("RGBA")
        thumb.thumbnail((width-16, height-28), Image.Resampling.LANCZOS)
        output.alpha_composite(thumb, (x+(width-thumb.width)//2, y+25))
        draw.text((x+9, y+6), label, font=font, fill="#203829")
    output.convert("RGB").save(REVIEW / name)


def review(source, neutral, wilted, pieces, textures, reserves, owners, metadata):
    palette = ["#735748", "#875691", "#3e9b87", "#f1b74a", "#d67660", "#6096bc", "#f5a1b2", "#617d4d",
               "#9f7b61", "#453f66"]
    labels = Image.frombytes("L", SIZE, bytes(owners))
    indexed = labels.copy()
    indexed.putpalette([0, 0, 0] + [int(color[i:i+2], 16) for color in palette for i in (1, 3, 5)])
    owner_image = indexed.convert("RGBA")
    owner_image.putalpha(source.getchannel("A"))
    panel("texture-ownership.png", [(piece.id, Image.composite(owner_image, Image.new("RGBA", SIZE),
                         labels.point(lambda value: 255 if value == i else 0)))
                         for i, piece in enumerate(pieces, 1)], columns=4)
    panel("segmentation-map.png", [("Pemilik piksel tampak", owner_image), ("Sumber", source)])
    panel("texture-source-versus-neutral.png", [("PNG sumber", source), ("Rekonstruksi netral", neutral)])
    panel("texture-normal-versus-wilted.png", [("Normal", neutral), ("Layu", wilted)])
    panels = [(piece.id, textures[piece.id].crop(textures[piece.id].getbbox())) for piece in pieces]
    panel("layer-contact-sheet.png", panels, columns=4)
    panel("alpha-contact-sheet.png", [(name, texture.getchannel("A")) for name, texture in panels], columns=4)
    masks = []
    for piece in pieces:
        mask = Image.new("RGBA", SIZE, "#c23c71")
        mask.putalpha(reserves[piece.id])
        masks.append((piece.id, mask))
    panel("occlusion-map.png", masks, columns=4)

    marks = source.copy()
    draw = ImageDraw.Draw(marks)
    for i, piece in enumerate(pieces):
        if piece.axis:
            draw.line(piece.axis, fill=palette[i], width=2)
            for x, y in piece.axis:
                draw.ellipse((x-3, y-3, x+3, y+3), fill=palette[i], outline="white")
    panel("measured-pivots.png", [("Pangkal tangkai, titik sambung dan tulang daun", marks)], columns=1, tile=(532, 495))

    roots = source.copy()
    draw = ImageDraw.Draw(roots)
    for x, y in ROOT_CONTACTS:
        draw.ellipse((x-3, y-3, x+3, y+3), fill="#845bb5", outline="white")
    for point, label in [(CROWN, "Mahkota basal"), (SOIL, "Sasaran media tanam")]:
        x, y = point
        draw.ellipse((x-4, y-4, x+4, y+4), fill="#b93e53", outline="white")
        draw.text((x+11, y-7), label, fill="white", stroke_width=1, stroke_fill="#203829")
    panel("root-anchor-map.png", [("Pangkal, kontak akar dan sasaran perawatan", roots)], columns=1, tile=(532, 495))

    (REVIEW / "anatomy.json").write_text(json.dumps(metadata, indent=2)+"\n", encoding="utf-8")
    for extension in ("png", "webp"):
        copyfile(SOURCE / f"selada.{extension}", REVIEW / f"original.{extension}")
    (REVIEW / "source-assets.json").write_text(json.dumps(metadata["sourceFiles"], indent=2)+"\n", encoding="utf-8")


def main():
    REVIEW.mkdir(parents=True, exist_ok=True)
    with Image.open(SOURCE / "selada.png") as original:
        source = original.convert("RGBA").resize(SIZE, Image.Resampling.LANCZOS)
    pieces = anatomy()
    textures, reserves, owners, reassigned = extract(source, pieces)
    related = [(piece.parent, piece.id, piece.pivot) for piece in pieces if piece.axis]
    related.append(("soil-root", "crown-base", ROOT_CONTACTS[1]))
    junctions = [make_junction(*attachment, textures) for attachment in related]
    layers, variants, neutral, wilted = write_assets(pieces, textures)
    foliage = [
        {"layer": "foliage-center-rear", "point": (334, 48), "label": "Tajuk belakang"},
        {"layer": "foliage-left-rear", "point": (103, 116), "label": "Daun belakang kiri"},
        {"layer": "foliage-right-rear", "point": (385, 116), "label": "Daun belakang kanan"},
        {"layer": "foliage-inner", "point": (285, 195), "label": "Daun rapat di depan"},
        {"layer": "leaf-left-outer", "point": (94, 252), "label": "Daun luar kiri"},
        {"layer": "leaf-right-outer", "point": (457, 214), "label": "Daun luar kanan"},
    ]
    blades = [piece for piece in pieces if piece.id.startswith(("leaf-", "foliage-"))]
    geometry = {
        "sourceDimensions": SIZE,
        "sourceFiles": {f"selada.{extension}": file_info(SOURCE/f"selada.{extension}") for extension in ("png", "webp")},
        "basalCrown": {"layer": "crown-base", "point": CROWN},
        "rootContacts": ROOT_CONTACTS,
        "soilTarget": SOIL,
        "stemChains": [{"label": label, "layers": [f"petiole-{name}", f"leaf-{name}"]}
                       for name, label in (("left-outer", "Kiri luar"), ("right-outer", "Kanan luar"))],
        "pivots": {piece.id: piece.pivot for piece in pieces},
        "leafTips": [{"layer": piece.id, "point": piece.axis[-1]} for piece in blades],
        "leafSpines": [{"layer": piece.id, "points": piece.axis} for piece in blades],
        "foliage": foliage,
        "junctions": junctions,
        "wiltedLayers": variants,
        "wiltedPose": {piece.id: piece.droop for piece in pieces if piece.droop},
        "neutralMetrics": fidelity(source, neutral),
        "untracedOpaqueEdgePixels": reassigned,
        "reconstructedPixels": {name: sum(value >= 128 for value in mask.tobytes()) for name, mask in reserves.items()},
        "layers": layers,
    }
    (ROOT / "scripts/selada-v1-layers.json").write_text(json.dumps(geometry, ensure_ascii=False, indent=2)+"\n",
                                                      encoding="utf-8")
    review(source, neutral, wilted, pieces, textures, reserves, owners, geometry)


if __name__ == "__main__":
    main()
