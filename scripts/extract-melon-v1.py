"""Trace the illustrated melon anatomy and build the fruit-bearing vine textures."""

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
PACKAGE = ROOT / "public/assets/pets/melon/v1"
REVIEW = ROOT / ".artifacts/pet-animation/melon-v1"
SIZE = (512, 341)
WIDTH, HEIGHT = SIZE
GROUND = "#e8f4e9"
SOIL = (220, 303)
ROOT_CONTACTS = [(224, 295), (232, 294)]
FRUIT = {"layer": "fruit-melon", "center": (336, 237),
         "attachment": (338, 173), "groundContact": (335, 304)}
PEDUNCLE = {"layer": "fruit-peduncle", "vineLayer": "fruit-support-region",
            "vineContact": (339, 154), "fruitContact": FRUIT["attachment"]}
FLOWERS = [{"layer": "flower-main", "point": (214, 153)},
           {"layer": "flower-left", "point": (81, 215)}]
TENDRILS = [{"layer": "tendril-upper", "base": (345, 150), "tip": (312, 143)},
            {"layer": "tendril-right", "base": (453, 160), "tip": (489, 178)},
            {"layer": "flower-left", "base": (79, 216), "tip": (30, 205)},
            {"layer": "vine-left-upper", "base": (195, 128), "tip": (186, 128)}]


@dataclass(frozen=True)
class Piece:
    name: str
    parent: str | None
    pivot: tuple[int, int]
    mask: Image.Image
    axis: tuple[tuple[int, int], ...] = ()
    reserves: Image.Image | None = None
    droop: float = 0
    tint: bool = False


def polygon(points):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask


def strip(points, radii):
    mask = Image.new("L", SIZE)
    draw = ImageDraw.Draw(mask)
    for index, ((x, y), radius) in enumerate(zip(points, radii)):
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=255)
        if index == 0:
            continue
        x0, y0 = points[index - 1]
        previous = radii[index - 1]
        length = ((x - x0)**2 + (y - y0)**2)**.5
        nx, ny = (y0 - y) / length, (x - x0) / length
        draw.polygon([(x0 + nx*previous, y0 + ny*previous), (x + nx*radius, y + ny*radius),
                      (x - nx*radius, y - ny*radius), (x0 - nx*previous, y0 - ny*previous)], fill=255)
    return mask


def union(*masks):
    result = Image.new("L", SIZE)
    for mask in masks:
        result = ImageChops.lighter(result, mask)
    return result


def blade(name, parent, spine, outline, droop, hidden=None):
    return Piece(name, parent, spine[0], polygon(outline), spine,
                 polygon(hidden) if hidden else None, droop, True)


def anatomy():
    # Source-space outlines use generous exterior clearance where the PNG alpha defines an edge.
    # At plant intersections, the dividing lines follow tissue and front-to-back occlusion.
    soil = polygon([(81, 307), (93, 301), (124, 296), (154, 277), (181, 274),
                    (201, 274), (213, 277), (235, 275), (255, 261), (274, 263), (313, 261),
                    (365, 265), (388, 277), (419, 284), (463, 299), (463, 340), (81, 340)])
    support_axis = ((228, 294), (227, 278), (226, 250), (224, 223), (227, 200), (241, 181),
                    (266, 160), (292, 146), (313, 148), (339, 154))
    support_stem = union(
        strip(support_axis, (9, 10, 9, 8, 8, 8, 8, 7, 6, 6)),
        strip(((227, 286), (244, 261), (254, 232), (262, 207)), (8, 8, 6, 4)),
        strip(((230, 281), (241, 265), (259, 254), (270, 245)), (9, 7, 7, 6)),
        strip(((253, 238), (260, 234), (267, 240)), (5, 5, 5)),
        polygon([(240, 267), (256, 258), (268, 264), (274, 278), (268, 283), (253, 282), (245, 274)]))
    support_reserve = union(strip(support_axis, (8, 8, 8, 7, 7, 7, 7, 6, 5, 5)),
        strip(((227, 286), (244, 261), (254, 232), (262, 207)), (8, 7, 5, 3)))

    fruit = polygon([(261, 243), (266, 216), (272, 198), (283, 185), (300, 175), (319, 170),
                     (337, 167), (353, 169), (369, 172), (385, 181), (396, 194), (403, 208),
                     (408, 227), (408, 246), (405, 260), (398, 276), (389, 285), (377, 293),
                     (363, 300), (350, 304), (334, 305), (319, 303), (302, 297), (288, 289),
                     (277, 278), (269, 263), (264, 248)])
    peduncle = polygon([(331, 150), (342, 147), (345, 151), (344, 163), (345, 170),
                        (342, 175), (335, 176), (329, 174), (331, 168), (331, 159)])

    left_axis = ((227, 280), (203, 270), (181, 262), (159, 267), (123, 260), (104, 235), (82, 215))
    left_outline = union(
        strip(left_axis, (9, 8, 7, 6, 7, 7, 6)),
        strip(((227, 282), (178, 280), (150, 284), (125, 285), (104, 279), (81, 269)),
              (8, 6, 5, 6, 6, 6)),
        strip(((123, 260), (102, 267), (89, 268)), (5, 6, 5)),
        strip(((81, 216), (78, 197), (72, 178), (72, 166)), (7, 5, 5, 6)),
        polygon([(164, 269), (167, 257), (178, 247), (184, 229), (198, 235), (190, 248),
                 (189, 263), (201, 268), (213, 267), (213, 275), (191, 279), (173, 272)]))
    left_reserve = union(strip(left_axis, (7, 5, 5, 5, 5, 5, 5)),
        strip(((226, 282), (197, 278), (172, 283), (148, 285), (127, 284)), (5, 5, 4, 4, 4)))

    left_upper_axis = ((224, 251), (228, 218), (223, 176), (213, 156), (201, 137),
                       (187, 124), (177, 102))
    left_upper = union(strip(left_upper_axis, (8, 6, 8, 7, 6, 6, 6)),
        polygon([(182, 130), (181, 123), (190, 121), (196, 123), (197, 117), (208, 120),
                 (211, 136), (219, 142), (217, 158), (208, 160), (201, 147), (190, 136)]),
        polygon([(203, 110), (211, 94), (224, 83), (237, 85), (255, 79), (274, 85), (289, 91),
                 (291, 116), (276, 124), (261, 127), (258, 139), (241, 140), (221, 131),
                 (215, 137), (210, 147), (204, 142), (206, 133), (201, 128)]))
    left_upper_reserve = union(strip(left_upper_axis, (6, 6, 6, 6, 4, 4, 4)),
        polygon([(215, 101), (257, 102), (263, 124), (252, 136), (218, 127)]))

    upper_axis = ((292, 146), (299, 132), (309, 115), (318, 99))
    right_axis = ((343, 154), (364, 165), (384, 182), (410, 192),
                  (429, 184), (444, 166), (453, 159))
    right_outline = union(
        strip(right_axis, (6, 5, 6, 7, 6, 5, 7)),
        strip(((408, 191), (419, 199), (435, 204), (444, 201)), (6, 4, 4, 6)),
        polygon([(371, 168), (382, 156), (398, 147), (413, 151), (431, 173),
                 (428, 182), (417, 183), (416, 193), (404, 197), (409, 184), (392, 179)]),
        polygon([(403, 147), (411, 128), (429, 119), (447, 118), (454, 123), (461, 114),
                 (478, 118), (492, 126), (503, 147), (495, 150), (473, 142), (466, 151),
                 (458, 159), (454, 168), (447, 165), (447, 151), (440, 147), (430, 141),
                 (410, 146)]))

    rear_leaf = blade("leaf-fruit-rear", "fruit-support-region",
        ((260, 207), (263, 187), (270, 171), (263, 151), (250, 138)),
        [(230, 160), (235, 147), (243, 140), (246, 133), (261, 130), (274, 137), (282, 134),
         (304, 143), (307, 154), (313, 164), (327, 168), (324, 181), (299, 188), (278, 204),
         (267, 216), (257, 214), (258, 193), (249, 177), (234, 166)],
        -.8, [(251, 159), (287, 149), (313, 157), (324, 166), (313, 186), (277, 211), (256, 213)])

    return (
        Piece("soil-root", None, SOIL, soil, reserves=ImageChops.subtract(soil, fruit.filter(ImageFilter.MinFilter(5)))),
        rear_leaf,
        Piece("fruit-melon", "soil-root", FRUIT["groundContact"], fruit,
              reserves=polygon([(325, 169), (357, 168), (374, 175), (391, 187), (392, 194), (338, 182)])),
        Piece("vine-left-upper", "fruit-support-region", left_upper_axis[0], left_upper,
              left_upper_axis, left_upper_reserve, -1.4),
        Piece("vine-left", "fruit-support-region", left_axis[0], left_outline,
              left_axis, left_reserve, -1.15),
        Piece("vine-upper", "fruit-support-region", upper_axis[0],
              strip(upper_axis, (6, 6, 6, 6)), upper_axis, strip(upper_axis, (5, 5, 5, 5)), 1.6),
        Piece("vine-right", "fruit-support-region", right_axis[0], right_outline,
              right_axis, strip(right_axis, (5, 5, 5, 5, 5, 4, 5)), 1.35),
        Piece("fruit-support-region", "soil-root", ROOT_CONTACTS[0], support_stem,
              support_axis, support_reserve),
        Piece("fruit-peduncle", "fruit-support-region", PEDUNCLE["vineContact"], peduncle,
              reserves=strip((PEDUNCLE["vineContact"], (338, 164), PEDUNCLE["fruitContact"]), (5, 5, 5))),
        Piece("tendril-upper", "fruit-support-region", TENDRILS[0]["base"],
              polygon([(310, 142), (320, 139), (326, 125), (335, 120), (352, 122), (361, 132),
                       (362, 145), (354, 151), (344, 153), (342, 148), (352, 146), (356, 140),
                       (352, 129), (340, 125), (332, 126), (329, 138), (325, 144), (318, 147), (309, 146)]),
              reserves=strip(((345, 150), (354, 148), (358, 142), (356, 135), (350, 127), (344, 124),
                              (335, 123), (329, 128), (325, 139), (319, 143), (312, 144)),
                             (2, 2, 2, 1.6, 1.6, 1.6, 2, 2, 2, 2, 2)), droop=.65),
        Piece("tendril-right", "vine-right", TENDRILS[1]["base"],
              polygon([(450, 156), (474, 153), (488, 157), (499, 167), (503, 178), (498, 187),
                       (490, 188), (482, 183), (482, 175), (489, 171), (496, 172), (484, 164),
                       (467, 160), (452, 164)]), reserves=strip(((453, 160), (464, 157)), (3, 2)), droop=1.1),
        blade("leaf-left-lower", "vine-left", ((81, 269), (62, 264), (48, 279), (35, 296)),
              [(18, 285), (24, 258), (36, 241), (55, 231), (76, 232), (83, 248), (95, 241),
               (103, 250), (103, 263), (98, 267), (85, 275), (79, 281), (76, 299), (61, 301),
               (53, 294), (43, 300), (33, 309), (22, 303)], -3.2),
        blade("leaf-left-side", "vine-left", ((72, 166), (67, 154), (56, 146), (48, 126)),
              [(12, 162), (20, 145), (31, 129), (45, 119), (79, 116), (100, 120), (103, 133),
               (98, 141), (104, 146), (108, 156), (103, 163), (88, 160), (80, 167), (73, 178),
               (64, 174), (52, 171), (36, 176), (16, 184)], -4.7),
        blade("leaf-left-upper", "vine-left-upper", ((177, 102), (176, 94), (173, 74), (168, 44)),
              [(89, 78), (101, 61), (112, 58), (125, 53), (146, 51), (164, 32), (187, 35),
               (200, 53), (206, 44), (228, 46), (235, 70), (234, 81), (222, 85), (205, 83),
               (194, 91), (184, 100), (182, 107), (170, 107), (160, 102), (135, 111), (125, 124),
               (117, 119), (113, 106), (114, 96), (121, 86), (107, 83), (92, 90)], -4.3),
        blade("leaf-upper", "vine-upper", ((318, 99), (326, 84), (340, 72), (329, 48), (321, 15)),
              [(251, 39), (259, 22), (273, 17), (291, 20), (313, 1), (344, 3), (363, 13),
               (373, 28), (365, 53), (347, 68), (348, 71), (364, 52), (377, 37), (401, 29),
               (425, 46), (444, 57), (445, 86), (440, 105), (426, 110), (411, 90), (396, 84),
               (392, 102), (379, 126), (368, 137), (349, 132), (342, 122), (331, 118), (321, 109),
               (315, 102), (308, 93), (297, 87), (284, 88), (282, 79), (276, 71), (282, 57),
               (287, 51), (270, 46), (258, 49)], 4.8),
        blade("leaf-right", "vine-right", ((444, 201), (454, 210), (465, 231), (469, 253)),
              [(433, 197), (439, 181), (451, 180), (463, 181), (479, 170), (491, 189), (497, 195),
               (494, 205), (501, 217), (501, 238), (491, 242), (479, 238), (474, 250), (469, 263),
               (455, 254), (445, 238), (435, 241), (426, 241), (424, 229), (428, 216)], 5.3),
        blade("leaf-foreground", "fruit-support-region",
              ((215, 244), (203, 227), (183, 205), (156, 199), (127, 189), (106, 185)),
              [(91, 187), (99, 171), (111, 155), (133, 148), (152, 148), (164, 129), (181, 132),
               (191, 138), (200, 145), (201, 157), (194, 164), (182, 169), (179, 178), (184, 189),
               (179, 201), (184, 204), (193, 194), (201, 182), (207, 175), (220, 172), (230, 173),
               (246, 178), (247, 188), (253, 198), (254, 209), (250, 219), (246, 226), (242, 230),
               (241, 235), (236, 241), (233, 246), (223, 249), (206, 243), (200, 245), (191, 241),
               (184, 240), (177, 251), (172, 262), (163, 272), (146, 282), (136, 282), (129, 271),
               (118, 261), (117, 249), (111, 238), (111, 232), (104, 232), (97, 228), (101, 213),
               (105, 206), (101, 194), (97, 192), (91, 192)],
              -5.6, hidden=[(208, 228), (235, 229), (235, 245), (225, 251), (208, 249)]),
        Piece("flower-main", "vine-left-upper", FLOWERS[0]["point"],
              union(polygon([(219, 117), (225, 107), (230, 109), (233, 100), (240, 99), (247, 104),
                             (249, 114), (256, 111), (262, 118), (261, 127), (259, 132), (260, 139),
                             (252, 144), (244, 139), (235, 136), (226, 138), (223, 130)]),
                    strip(((214, 153), (222, 141), (234, 128)), (5, 5, 5))),
              reserves=strip(((214, 153), (220, 142), (230, 133)), (4, 4, 4)), droop=.7),
        Piece("flower-left", "vine-left", FLOWERS[1]["point"],
              union(polygon([(12, 219), (17, 203), (28, 192), (41, 198), (43, 207),
                             (31, 214), (23, 208), (21, 219), (33, 225), (49, 227), (58, 224),
                             (65, 219), (74, 215), (80, 214), (85, 220), (75, 222), (66, 228),
                             (54, 233), (40, 232), (18, 225)]),
                    polygon([(43, 198), (48, 190), (56, 193), (57, 182), (61, 177), (65, 191),
                             (73, 200), (87, 210), (85, 216), (79, 218), (71, 211), (61, 208),
                             (53, 211), (43, 211)]),
                    polygon([(78, 215), (84, 199), (97, 193), (104, 193), (99, 206), (88, 216)])),
              reserves=strip(((81, 215), (74, 214), (68, 210)), (4, 3, 3)), droop=-1.1),
    )


def nearest_pixels(seeds, bounds=(0, 0, WIDTH, HEIGHT)):
    left, top, right, bottom = bounds
    nearest = [-1] * (WIDTH * HEIGHT)
    queue = deque(seeds)
    for index in queue:
        nearest[index] = index
    while queue:
        index = queue.popleft()
        x, y = index % WIDTH, index // WIDTH
        for nx, ny in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)):
            if left <= nx < right and top <= ny < bottom:
                adjacent = ny*WIDTH + nx
                if nearest[adjacent] < 0:
                    nearest[adjacent] = nearest[index]
                    queue.append(adjacent)
    return nearest


def reflected_sample(x, y, axis):
    def projection(start, end):
        x0, y0 = start
        dx, dy = end[0] - x0, end[1] - y0
        t = min(1, max(0, ((x-x0)*dx + (y-y0)*dy)/(dx*dx+dy*dy)))
        px, py = x0 + t*dx, y0 + t*dy
        return (x-px)**2 + (y-py)**2, px, py

    _, px, py = min(projection(start, end) for start, end in zip(axis, axis[1:]))
    return min(WIDTH-1, max(0, round(2*px-x))), min(HEIGHT-1, max(0, round(2*py-y)))


def contact_points(pieces):
    contacts = [(piece.parent, piece.name, piece.pivot) for piece in pieces if piece.parent]
    contacts.append(("fruit-melon", "fruit-peduncle", PEDUNCLE["fruitContact"]))
    return contacts


def correct_crossings(owners, pixels, pieces):
    numbers = {piece.name: index for index, piece in enumerate(pieces, 1)}
    corrections = (
        # Rind and darkened soil belong to the stationary fruit and ground respectively.
        ("vine-left", "soil-root", (149, 260, 220, 295), lambda r, g, b: r > g*1.13),
        # The main blossom overlaps a green leaf. Preserve their distinct source colors.
        ("vine-left-upper", "flower-main", (217, 99, 263, 146), lambda r, g, b: r > g*1.12 and r >= 125),
        ("flower-main", "vine-left-upper", (217, 99, 263, 140), lambda r, g, b: r < g*1.01),
        # Curled tendril and vein cross right beneath the upper blade.
        ("leaf-upper", "tendril-upper", (342, 122, 357, 133), lambda r, g, b: True),
        ("leaf-foreground", "vine-left-upper", (196, 140, 203, 149), lambda r, g, b: True),
        ("leaf-foreground", "fruit-support-region", (242, 221, 254, 231), lambda r, g, b: True),
    )
    for source, destination, (left, top, right, bottom), color_match in corrections:
        for y in range(top, bottom):
            for x in range(left, right):
                index = y*WIDTH+x
                red, green, blue, _ = pixels[index]
                if owners[index] == numbers[source] and color_match(red, green, blue):
                    owners[index] = numbers[destination]


def extract(source, pieces):
    pixels = list(iter_unpack("BBBB", source.tobytes()))
    owners = bytearray(WIDTH*HEIGHT)
    for number, piece in enumerate(pieces, 1):
        for index, covered in enumerate(piece.mask.tobytes()):
            if covered and pixels[index][3]:
                owners[index] = number
    unmatched = Image.new("L", SIZE)
    unmatched.putdata([alpha if owner == 0 else 0 for (_, _, _, alpha), owner in zip(pixels, owners)])
    nearest = nearest_pixels(index for index, owner in enumerate(owners) if owner)
    for index, (_, _, _, alpha) in enumerate(pixels):
        if alpha and not owners[index]:
            owners[index] = owners[nearest[index]]
    correct_crossings(owners, pixels, pieces)

    contact_masks = {piece.name: Image.new("L", SIZE) for piece in pieces}
    for parent, child, (x, y) in contact_points(pieces):
        for name in (parent, child):
            ImageDraw.Draw(contact_masks[name]).ellipse((x-2, y-2, x+2, y+2), fill=255)

    textures, concealed = {}, {}
    for number, piece in enumerate(pieces, 1):
        visible = [index for index, owner in enumerate(owners) if owner == number]
        seeds = [index for index in visible if pixels[index][3] >= 175]
        if not seeds:
            raise ValueError(f"No dense source texture for {piece.name}")
        reserves = piece.reserves if piece.reserves is not None else Image.new("L", SIZE)
        # Keep a narrow overlap through crossed anatomy and the full authored hidden continuation.
        overlap = union(reserves, piece.mask.filter(ImageFilter.MinFilter(3)))
        joint = contact_masks[piece.name]
        left, top, right, bottom = union(overlap, joint).getbbox()
        bounds = (min(left, min(i % WIDTH for i in seeds)), min(top, min(i // WIDTH for i in seeds)),
                  max(right, max(i % WIDTH for i in seeds)+1), max(bottom, max(i // WIDTH for i in seeds)+1))
        nearest = nearest_pixels(seeds, bounds)
        texture = Image.new("RGBA", SIZE)
        matte = Image.new("L", SIZE)
        out, hidden_mask = texture.load(), matte.load()
        for index in visible:
            out[index % WIDTH, index // WIDTH] = pixels[index]
        coverage = overlap.filter(ImageFilter.GaussianBlur(.55)).tobytes()
        contact = joint.tobytes()
        for index, owner in enumerate(owners):
            if owner == number or nearest[index] < 0 or pixels[index][3] < 128:
                continue
            alpha = max(coverage[index] if owner > number else 0, contact[index])
            if alpha < 16:
                continue
            x, y = index % WIDTH, index // WIDTH
            adjacent = pixels[nearest[index]]
            rgb = adjacent[:3]
            if piece.tint:
                rx, ry = reflected_sample(x, y, piece.axis)
                reflected = ry*WIDTH+rx
                if owners[reflected] == number and pixels[reflected][3] >= 175:
                    rgb = tuple(round((2*adjacent[channel]+pixels[reflected][channel])/3) for channel in range(3))
            out[x, y] = (*rgb, alpha)
            hidden_mask[x, y] = alpha
        textures[piece.name], concealed[piece.name] = texture, matte
    return textures, concealed, owners, unmatched


def wilted_texture(texture, tip):
    tx, ty = tip
    result = Image.new("RGBA", SIZE)
    pixels = []
    for index, (r, g, b, alpha) in enumerate(iter_unpack("BBBB", texture.tobytes())):
        if alpha == 0:
            pixels.append((0, 0, 0, 0))
            continue
        distance = ((index % WIDTH-tx)**2+(index // WIDTH-ty)**2)**.5
        warmth = max(0, 1-distance/65)
        pixels.append((min(255, round(r+(g-r)*.39+7+8*warmth)),
                       max(0, round(g-10-6*warmth)), min(255, b+6), alpha))
    result.putdata(pixels)
    return result


def save_webp(texture, name):
    path = PACKAGE / name
    path.parent.mkdir(parents=True, exist_ok=True)
    texture.save(path, "WEBP", quality=89, method=4, exact=True)
    with Image.open(path) as decoded:
        return decoded.convert("RGBA")


def inverse_pose(piece, pieces, poses):
    if piece.name not in poses:
        a, b, c, d, e, f = inverse_pose(pieces[piece.parent], pieces, poses) if piece.parent else (1, 0, 0, 0, 1, 0)
        x, y = piece.pivot
        angle = radians(piece.droop)
        cn, sn = cos(angle), sin(angle)
        tx, ty = x-cn*x-sn*y, y+sn*x-cn*y
        poses[piece.name] = (cn*a+sn*d, cn*b+sn*e, cn*c+sn*f+tx,
                             -sn*a+cn*d, -sn*b+cn*e, -sn*c+cn*f+ty)
    return poses[piece.name]


def write_assets(pieces, textures):
    neutral, wilted = Image.new("RGBA", SIZE), Image.new("RGBA", SIZE)
    poses, layers = {}, []
    by_name = {piece.name: piece for piece in pieces}
    for order, piece in enumerate(pieces):
        texture = textures[piece.name]
        left, top, right, bottom = bounds = texture.getchannel("A").getbbox()
        record = {"id": piece.name, "parent": piece.parent, "pivot": piece.pivot,
                  "bounds": [left, top, right-left, bottom-top], "zIndex": order*2}
        asset = f"layers/{piece.name}.webp"
        decoded = save_webp(texture.crop(bounds), asset)
        layers.append({**record, "asset": asset})
        neutral.alpha_composite(decoded, (left, top))
        overlay = Image.new("RGBA", SIZE)
        overlay.paste(decoded, (left, top))
        if piece.tint:
            asset = f"variants/{piece.name}-wilted.webp"
            variant = save_webp(wilted_texture(texture, piece.axis[-1]).crop(bounds), asset)
            overlay.alpha_composite(variant, (left, top))
            layers.append({**record, "id": f"{piece.name}-wilted", "parent": piece.name,
                           "zIndex": record["zIndex"]+1, "asset": asset, "defaults": {"opacity": 0}})
        pose = inverse_pose(piece, by_name, poses)
        wilted.alpha_composite(overlay.transform(SIZE, Image.Transform.AFFINE, pose, resample=Image.Resampling.BICUBIC))
    save_webp(neutral, "preview.webp")
    save_webp(wilted, "wilted.webp")
    return layers, neutral, wilted


def asset_info(path):
    with Image.open(path) as image:
        alpha = image.convert("RGBA").getchannel("A")
        histogram = alpha.histogram()
        return {"dimensions": image.size, "bytes": path.stat().st_size, "sha256": sha256(path.read_bytes()).hexdigest(),
                "alphaBoundsAt5": alpha.point(lambda value: 255 if value >= 5 else 0).getbbox(),
                "alphaHistogram": {f"{low}-{high}": sum(histogram[low:high+1])
                                   for low, high in [(0, 0), (1, 4), (5, 63), (64, 127), (128, 253), (254, 254), (255, 255)]}}


def fidelity(source, neutral):
    result = {}
    for cutoff in (5, 128):
        a, b = (image.getchannel("A").point(lambda value: 255 if value >= cutoff else 0) for image in (source, neutral))
        result[f"silhouetteIoUAt{cutoff}"] = round(ImageChops.darker(a, b).histogram()[255] /
                                                 ImageChops.lighter(a, b).histogram()[255], 6)
    flat = [Image.alpha_composite(Image.new("RGBA", SIZE, GROUND), image).convert("RGB") for image in (source, neutral)]
    histogram = ImageChops.difference(*flat).histogram()
    result["meanAbsoluteRgbDifference"] = round(sum(i % 256*n for i, n in enumerate(histogram))/(WIDTH*HEIGHT*3), 4)
    return result


def contact_records(pieces, textures):
    records = []
    for parent, child, point in contact_points(pieces):
        x, y = point
        coverage = [max(textures[name].getchannel("A").crop((x-2, y-2, x+3, y+3)).tobytes())
                    for name in (parent, child)]
        if min(coverage) < 128:
            raise ValueError(f"Joint without overlap: {parent}, {child}, {point}, alpha {coverage}")
        records.append({"parentLayer": parent, "childLayer": child, "parentContact": point, "childContact": point,
                        "maximumGapPx": .1, "sampleRadiusPx": 2})
    return records


def sheet(name, panels, columns=2, tile=(286, 207)):
    w, h = tile
    output = Image.new("RGBA", (columns*w, ((len(panels)+columns-1)//columns)*h), GROUND)
    font = ImageFont.load_default(size=14)
    draw = ImageDraw.Draw(output)
    for index, (label, illustration) in enumerate(panels):
        x, y = index % columns*w, index // columns*h
        thumb = illustration.convert("RGBA")
        thumb.thumbnail((w-12, h-26), Image.Resampling.LANCZOS)
        output.alpha_composite(thumb, (x+(w-thumb.width)//2, y+24))
        draw.text((x+7, y+5), label, font=font, fill="#244135")
    output.convert("RGB").save(REVIEW / name)


def review_files(source, neutral, wilted, pieces, textures, masks, owners, unmatched, geometry):
    palette = ["#6d4c41", "#ed7645", "#ffc299", "#a3a3fc", "#4990c4", "#d948ac", "#7964b9",
               "#c18834", "#33a2ad", "#df7ac1", "#4c45c1", "#ae7850", "#6c9958", "#b7aa44",
               "#65d899", "#e0a876", "#339f87", "#e96444", "#ffd641"]
    indexed = Image.frombytes("P", SIZE, bytes(owners))
    indexed.putpalette([0, 0, 0] + [int(color[i:i+2], 16) for color in palette for i in (1, 3, 5)])
    segmented = indexed.convert("RGBA")
    segmented.putalpha(source.getchannel("A"))
    segmented.save(REVIEW/"texture-ownership.png")
    legend = []
    for piece, color in zip(pieces, palette):
        item = Image.new("RGBA", SIZE, color)
        item.putalpha(textures[piece.name].getchannel("A"))
        legend.append((piece.name, item))
    sheet("segmentation-legend.png", legend, columns=4)
    sheet("complete-layer-contact-sheet.png", [(piece.name, textures[piece.name]) for piece in pieces], columns=4)
    sheet("alpha-mask-contact-sheet.png", [(piece.name, textures[piece.name].getchannel("A")) for piece in pieces], columns=4)
    concealed = []
    for piece in pieces:
        overlay = source.copy()
        highlight = Image.new("RGBA", SIZE, "#c23c71")
        highlight.putalpha(masks[piece.name])
        overlay.alpha_composite(highlight)
        concealed.append((piece.name, overlay))
    sheet("occluded-surface-map.png", concealed, columns=4)
    sheet("source-versus-neutral.png", [("PNG sumber", source), ("Pose netral", neutral)], tile=(528, 372))
    sheet("normal-versus-wilted.png", [("Normal", neutral), ("Layu", wilted)], tile=(528, 372))
    uncovered = Image.new("RGBA", SIZE, "#f000bd")
    uncovered.putalpha(unmatched)
    source.alpha_composite(uncovered)
    source.save(REVIEW / "outline-coverage.png")
    with Image.open(SOURCE/"melon.png") as original:
        original.convert("RGBA").resize(SIZE, Image.Resampling.LANCZOS).save(REVIEW/"source.png")
    with Image.open(SOURCE/"melon.webp") as static:
        static.convert("RGBA").save(REVIEW/"catalog-webp.png")
    for label, image in [("png", Image.open(REVIEW/"source.png")), ("webp", Image.open(REVIEW/"catalog-webp.png"))]:
        image.getchannel("A").save(REVIEW/f"{label}-alpha.png")
    pivots = neutral.copy()
    draw = ImageDraw.Draw(pivots)
    for piece, color in zip(pieces, palette):
        if piece.axis:
            draw.line(piece.axis, fill=color, width=2)
        x, y = piece.pivot
        draw.ellipse((x-3, y-3, x+3, y+3), fill=color, outline="#163330")
    pivots.save(REVIEW/"vine-branches-and-pivots.png")
    anchors = neutral.copy()
    draw = ImageDraw.Draw(anchors)
    for x, y in [*ROOT_CONTACTS, SOIL, FRUIT["groundContact"], FRUIT["center"],
                 PEDUNCLE["vineContact"], PEDUNCLE["fruitContact"]]:
        draw.ellipse((x-4, y-4, x+4, y+4), outline="#ffffff", width=2)
    draw.line([PEDUNCLE["vineContact"], PEDUNCLE["fruitContact"]], fill="#e24134", width=2)
    for flower in FLOWERS:
        x, y = flower["point"]
        draw.ellipse((x-3, y-3, x+3, y+3), outline="#ffe641", width=2)
    for tendril in TENDRILS:
        for x, y in (tendril["base"], tendril["tip"]):
            draw.ellipse((x-3, y-3, x+3, y+3), outline="#cc58d8", width=2)
    anchors.save(REVIEW/"root-fruit-flower-tendril-contacts.png")
    sheet("stationary-environment-inspection.png",
          [("Potongan sumber", neutral), ("Lapisan tanah tetap", textures["soil-root"]),
           ("Alfa sumber", Image.open(REVIEW/"png-alpha.png")), ("Lapisan tunjang buah tetap", textures["fruit-support-region"])],
          tile=(528, 372))
    (REVIEW/"anatomy.json").write_text(json.dumps(geometry, indent=2)+"\n", encoding="utf-8")


def main():
    REVIEW.mkdir(parents=True, exist_ok=True)
    with Image.open(SOURCE/"melon.png") as original:
        source = original.convert("RGBA").resize(SIZE, Image.Resampling.LANCZOS)
    alpha = source.getchannel("A").point(lambda value: 0 if value < 5 else value)
    source.putalpha(alpha)
    pieces = anatomy()
    textures, masks, owners, unmatched = extract(source, pieces)
    layers, neutral, wilted = write_assets(pieces, textures)
    contacts = contact_records(pieces, textures)
    blades = [piece for piece in pieces if piece.name.startswith("leaf-")]
    geometry = {
        "sourceDimensions": SIZE,
        "sourceFiles": {name: asset_info(SOURCE/name) for name in ("melon.png", "melon.webp")},
        "rootContacts": ROOT_CONTACTS,
        "soilTarget": SOIL,
        "stemChains": [
            {"label": "Sulur utama", "layers": ["soil-root", "fruit-support-region", "vine-upper", "leaf-upper"]},
            {"label": "Sulur kiri", "layers": ["fruit-support-region", "vine-left", "leaf-left-side"]},
            {"label": "Cabang kiri atas", "layers": ["fruit-support-region", "vine-left-upper", "leaf-left-upper"]},
            {"label": "Sulur kanan", "layers": ["fruit-support-region", "fruit-peduncle", "vine-right", "leaf-right"]},
        ],
        "vineSpines": [{"layer": piece.name, "points": piece.axis} for piece in pieces
                       if piece.axis and not piece.name.startswith("leaf-")],
        "branchingNodes": [{"label": label, "layer": layer, "point": point} for label, layer, point in [
            ("Pangkal sulur", "fruit-support-region", (227, 280)),
            ("Simpang sulur kiri", "vine-left", (123, 260)),
            ("Simpang sulur atas", "fruit-support-region", (292, 146)),
            ("Simpang sulur kanan", "vine-right", (410, 192)),
        ]],
        "pivots": {piece.name: piece.pivot for piece in pieces},
        "leafTips": [{"layer": piece.name, "point": piece.axis[-1]} for piece in blades],
        "leafSpines": [{"layer": piece.name, "points": piece.axis} for piece in blades],
        "fruit": FRUIT,
        "peduncle": PEDUNCLE,
        "flowers": FLOWERS,
        "tendrils": TENDRILS,
        "junctions": contacts,
        "wiltedLayers": [f"{piece.name}-wilted" for piece in pieces if piece.tint],
        "wiltedPose": {piece.name: piece.droop for piece in pieces if piece.droop},
        "neutralMetrics": fidelity(source, neutral),
        "reconstructedPixels": {name: sum(value >= 128 for value in mask.tobytes()) for name, mask in masks.items()},
        "layers": layers,
    }
    (ROOT/"scripts/melon-v1-layers.json").write_text(json.dumps(geometry, indent=2)+"\n", encoding="utf-8")
    review_files(source, neutral, wilted, pieces, textures, masks, owners, unmatched, geometry)


if __name__ == "__main__":
    main()
