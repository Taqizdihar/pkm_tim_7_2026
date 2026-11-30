"""Trace the illustrated Cabai plant and extract the production rig's RGBA textures."""

from collections import deque
from dataclasses import dataclass, replace
from hashlib import sha256
from math import atan2, cos, degrees, hypot, radians, sin
from pathlib import Path
from struct import iter_unpack
import json

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/assets/generated"
PACKAGE = ROOT / "public/assets/pets/cabai/v1"
REVIEW = ROOT / ".artifacts/pet-animation/cabai-v1"
SIZE = (512, 560)
WIDTH, HEIGHT = SIZE
BACKGROUNDS = ("#fff8f5", "#e8f4e9", "#232c26")
ROOT_CONTACTS = ((247, 455), (251, 459), (257, 455))
SOIL = (227, 471)


@dataclass(frozen=True)
class Piece:
    name: str
    parent: str | None
    pivot: tuple[int, int]
    mask: Image.Image
    axis: tuple[tuple[int, int], ...] = ()
    reserve: Image.Image | None = None
    droop: float = 0
    tint: bool = False


@dataclass(frozen=True)
class Fruit:
    name: str
    label: str
    parent: str
    stalk: tuple[tuple[int, int], ...]
    radii: tuple[float, ...]
    center: tuple[int, int]
    tip: tuple[int, int]
    outline: tuple[tuple[int, int], ...]
    curvature: str

    def piece(self):
        return Piece(self.name, self.parent, self.stalk[0],
                     union(strip(self.stalk, self.radii), polygon(self.outline)),
                     self.stalk, strip(self.stalk, tuple(max(2, r - 1) for r in self.radii)))


def polygon(points):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask


def strip(points, radii):
    mask = Image.new("L", SIZE)
    draw = ImageDraw.Draw(mask)
    for index, ((x, y), radius) in enumerate(zip(points, radii)):
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=255)
        if not index:
            continue
        x0, y0 = points[index - 1]
        previous = radii[index - 1]
        length = hypot(x - x0, y - y0)
        nx, ny = (y0 - y) / length, (x - x0) / length
        draw.polygon(((x0 + nx*previous, y0 + ny*previous), (x + nx*radius, y + ny*radius),
                      (x - nx*radius, y - ny*radius), (x0 - nx*previous, y0 - ny*previous)), fill=255)
    return mask


def union(*masks):
    result = Image.new("L", SIZE)
    for mask in masks:
        result = ImageChops.lighter(result, mask)
    return result


def stem(name, parent, axis, radii, droop=0, foliage=(), fork_strips=(), hidden=()):
    support = union(strip(axis, radii), *(strip(points, widths) for points, widths in fork_strips))
    return Piece(name, parent, axis[0], union(support, *(polygon(points) for points in foliage)),
                 axis, union(support, *(polygon(points) for points in hidden)), droop)


def blade(name, parent, axis, outline, droop, tint=True, hidden=()):
    base = strip(axis[:2], (3.2, 3.2))
    reserve = union(base, polygon(hidden)) if hidden else base
    return Piece(name, parent, axis[0], union(base, polygon(outline)), axis, reserve, droop, tint)


FRUITS = (
    Fruit("fruit-01", "Kiri atas", "branch-left-upper",
          ((140, 151), (135, 155), (134, 164), (136, 173)), (3.5, 3, 3.5, 7),
          (138, 193), (152, 231),
          ((127, 171), (145, 170), (146, 191), (148, 209), (157, 234), (148, 234),
           (134, 219), (128, 200)), "small arc toward the right"),
    Fruit("fruit-02", "Kiri tengah", "branch-left-upper",
          ((205, 217), (195, 209), (188, 211), (183, 220), (183, 241)), (4, 3.4, 3.3, 4.5, 10),
          (185, 274), (179, 333),
          ((170, 240), (193, 239), (199, 251), (199, 298), (195, 315), (184, 335),
           (174, 336), (180, 316), (178, 283), (173, 261)), "elongated, with a left-curled tip"),
    Fruit("fruit-03", "Kiri bawah", "branch-left-lower",
          ((151, 263), (144, 266), (139, 275), (137, 286)), (3.4, 3.3, 3.2, 8.5),
          (136, 316), (146, 362),
          ((124, 285), (147, 284), (147, 324), (145, 345), (152, 365), (144, 366),
           (133, 353), (126, 336), (125, 305)), "slight inward hook"),
    Fruit("fruit-04", "Kanan tengah", "branch-right-upper",
          ((302, 238), (298, 242), (297, 247), (300, 255), (300, 263)), (3.7, 3.1, 3.3, 4, 9),
          (300, 290), (281, 337),
          ((288, 262), (307, 261), (314, 267), (312, 290), (301, 315), (283, 339),
           (277, 342), (280, 324), (286, 309), (290, 286)), "shallow left arc"),
    Fruit("fruit-05", "Kanan atas", "branch-right-upper",
          ((353, 179), (360, 173), (366, 174), (372, 182), (375, 192), (376, 201)),
          (4.3, 3.3, 3.4, 3.5, 4.4, 10),
          (379, 229), (406, 275),
          ((364, 201), (387, 199), (389, 224), (394, 247), (401, 264), (409, 275),
           (406, 279), (392, 273), (379, 261), (370, 246), (365, 222)), "outward right arc"),
    Fruit("fruit-06", "Kanan bawah", "branch-right-lower",
          ((325, 291), (333, 292), (338, 299), (341, 309), (342, 325)),
          (3.5, 3.2, 3.7, 4, 9),
          (338, 352), (321, 408),
          ((331, 325), (351, 323), (354, 339), (351, 361), (342, 390), (326, 412),
           (317, 412), (326, 394), (330, 374), (332, 348)), "long arc ending toward the stem"),
)


def anatomy():
    soil = polygon(((110, 556), (113, 520), (148, 484), (179, 463), (201, 450),
                    (227, 443), (242, 442), (257, 445), (274, 444), (306, 452),
                    (354, 472), (385, 523), (390, 560), (108, 560)))
    # The small pale blade belongs with the left fork. The darker blade beneath it
    # connects to the trunk at y118 and continues under that foreground overlap.
    rear_leaf = ((224, 94), (230, 95), (238, 97), (245, 102), (250, 107),
                 (256, 114), (260, 119), (256, 123), (249, 118), (242, 115),
                 (236, 112), (234, 106), (230, 101))
    rear_leaf_reserve = ((211, 99), (224, 95), (234, 96), (248, 103), (259, 115),
                         (258, 120), (249, 116), (235, 110), (221, 111), (213, 107))
    trunk_blossom = ((227, 134), (239, 134), (245, 136), (253, 140), (254, 144), (246, 144),
                     (243, 141), (243, 148), (240, 154), (236, 154), (232, 150), (232, 145))
    trunk_joint = ((250, 117), (258, 116), (263, 123), (260, 131), (252, 131))
    left_front = ((182, 179), (179, 197), (171, 215), (164, 228), (159, 245), (158, 251),
                  (151, 246), (146, 237), (143, 229), (144, 212), (151, 196), (164, 182))
    pieces = (
        Piece("soil-root", None, SOIL, soil),
        stem("trunk-base", "soil-root", ((249, 454), (249, 435), (246, 414), (245, 394)),
             (9, 11, 11, 10)),
        stem("trunk-middle", "trunk-base",
             ((245, 394), (245, 375), (247, 352), (247, 332), (243, 310), (242, 290), (247, 272)),
             (10, 10, 12, 11, 10, 10, 9), -.45,
             foliage=(((250, 370), (276, 352), (295, 356), (311, 368), (310, 408), (297, 419),
                       (276, 402), (268, 377), (255, 393)),),
             fork_strips=((((247, 382), (262, 365), (273, 364)), (5.5, 3.2, 2.8)),
                          (((248, 359), (266, 344), (288, 336), (312, 331)), (5, 3.2, 3.2, 3)))),
        stem("trunk-upper", "trunk-middle",
             ((247, 272), (251, 246), (252, 211), (254, 180), (258, 159), (257, 139), (257, 118)),
             (8, 8, 7, 7.5, 8, 8, 6), 1.3,
             foliage=(((258, 164), (269, 136), (286, 111), (279, 82), (297, 78), (317, 87),
                       (323, 106), (320, 113), (336, 121), (342, 137), (315, 126), (299, 125),
                       (307, 141), (323, 145), (337, 156), (341, 171), (326, 166), (317, 158),
                       (305, 171), (277, 169)), rear_leaf, trunk_blossom, trunk_joint),
             fork_strips=((((254, 143), (249, 139), (244, 135), (239, 136), (236, 141)),
                           (3.2, 2.8, 2.4, 2.1, 2.2)),
                          (((259, 160), (277, 125), (292, 104)), (4, 3, 3))),
             hidden=(rear_leaf_reserve,)),
        stem("branch-left-upper", "trunk-middle",
             ((242, 281), (228, 250), (212, 227), (204, 217), (183, 183), (171, 157), (163, 125), (160, 93)),
             (5.5, 5, 6, 6, 6, 5.2, 5, 4), -1.65,
             foliage=(((66, 83), (107, 53), (139, 55), (153, 72), (167, 51), (180, 66), (197, 65),
                       (218, 74), (192, 79), (227, 82), (248, 102), (259, 119), (253, 127),
                       (235, 108), (238, 129), (219, 114), (206, 112), (199, 129), (219, 129),
                       (238, 145), (247, 161), (246, 182), (246, 212), (230, 213), (214, 219),
                       (201, 225), (194, 212), (185, 211), (175, 216), (172, 232), (159, 247),
                       (150, 252), (140, 231), (113, 225), (110, 217), (123, 213), (143, 212),
                       (145, 187), (152, 177), (147, 164), (132, 161), (103, 155), (111, 129),
                       (130, 125), (135, 111), (142, 100), (105, 105), (116, 93), (80, 94)), left_front),
             fork_strips=((((183, 181), (160, 167), (140, 151), (129, 146)), (5.5, 4.5, 4, 4.5)),
                          (((184, 182), (190, 156), (186, 130), (172, 105)), (4, 4, 3.3, 3)),
                          (((212, 228), (202, 214), (187, 208), (169, 201)), (5, 3, 3, 3))),
             hidden=(((222, 133), (229, 135), (235, 141), (239, 150), (239, 154),
                      (231, 153), (225, 144)),
                     ((134, 215), (145, 210), (153, 215), (158, 227), (150, 233), (140, 228)))),
        stem("branch-left-lower", "trunk-middle",
             ((239, 386), (228, 355), (211, 321), (199, 305), (175, 285), (151, 263), (125, 253)),
             (5, 5, 5, 4.5, 4.5, 4.5, 3), -1.1,
             foliage=(((85, 242), (107, 233), (130, 236), (139, 246), (145, 241), (155, 246),
                       (157, 232), (158, 222), (168, 214), (166, 236), (177, 244), (178, 260),
                       (184, 273), (206, 281), (227, 281), (237, 297), (239, 328), (224, 322),
                       (221, 311), (211, 327), (206, 315), (194, 319), (166, 310), (149, 322),
                       (121, 334), (95, 368), (96, 337), (102, 319), (118, 300), (130, 293),
                       (144, 289), (163, 283), (151, 273), (136, 261), (109, 256)),),
             fork_strips=((((158, 267), (164, 252), (157, 240)), (3, 3, 2.5)),
                          (((198, 305), (208, 305), (219, 298)), (3.5, 2.7, 2.7))),
             hidden=(((124, 299), (139, 289), (153, 294), (161, 300), (151, 309),
                      (139, 320), (124, 332)),
                     ((198, 285), (205, 280), (212, 282), (213, 290), (199, 292)))),
        stem("branch-right-upper", "trunk-upper",
             ((250, 262), (264, 239), (282, 220), (294, 213), (322, 203), (339, 191), (357, 172),
              (369, 146), (387, 130), (401, 115)),
             (4.3, 4.4, 4, 4, 5, 5.3, 4.8, 4.5, 3.8, 3.3), 1.25,
             foliage=(((297, 169), (324, 157), (327, 136), (339, 124), (339, 110), (360, 111),
                       (377, 104), (390, 115), (396, 93), (411, 107), (412, 114), (437, 111),
                       (457, 117), (480, 137), (489, 155), (454, 142), (429, 139), (408, 137),
                       (412, 147), (422, 161), (417, 186), (401, 165), (393, 156), (388, 159),
                       (397, 172), (390, 188), (382, 185), (378, 167), (366, 174), (376, 183),
                       (400, 189), (417, 200), (408, 216), (391, 213), (378, 204), (365, 206),
                       (351, 234), (359, 244), (371, 255), (345, 251), (331, 240), (317, 236),
                       (278, 235), (268, 229), (262, 214), (263, 196), (274, 181)),),
             fork_strips=((((255, 260), (266, 239), (280, 224), (285, 207)), (4, 4, 4, 3)),
                          (((337, 193), (346, 177), (354, 178)), (4.8, 3.8, 4.3)),
                          (((319, 206), (301, 235), (294, 252), (273, 277), (252, 304)), (5, 4.5, 4.3, 5, 7)),
                          (((346, 185), (358, 174), (368, 183)), (4, 4.5, 3)))),
        stem("branch-right-lower", "trunk-middle",
             ((248, 341), (269, 321), (292, 307), (325, 291), (338, 279), (356, 278)),
             (5.5, 4.7, 4.4, 3.8, 3.6, 3), 1.15,
             foliage=(((266, 276), (282, 268), (310, 254), (326, 254), (334, 251), (357, 255),
                       (375, 272), (367, 280), (368, 298), (362, 315), (378, 340), (382, 379),
                       (376, 390), (352, 365), (336, 360), (319, 351), (309, 336), (288, 343),
                       (273, 344), (254, 365), (250, 353), (260, 340), (279, 323), (290, 315),
                       (284, 311), (266, 303), (260, 289)),),
             fork_strips=((((252, 359), (272, 346), (291, 336), (304, 327), (322, 322)),
                           (4, 3.5, 3.8, 3.3, 3)),
                          (((336, 282), (339, 272), (341, 263)), (3.5, 3.2, 3)),
                          (((295, 307), (305, 300), (316, 297), (325, 291)), (4, 4, 4, 3.8))),
             hidden=(((292, 259), (308, 248), (321, 258), (316, 269), (298, 275)),
                     ((330, 311), (347, 307), (354, 322), (351, 344), (349, 363), (332, 360)),
                     ((280, 313), (295, 300), (306, 296), (309, 301), (298, 308), (283, 317)))),
        blade("leaf-crown", "trunk-upper", ((257, 118), (267, 87), (278, 57), (284, 28), (307, 7)),
              ((254, 122), (251, 116), (254, 108), (253, 99), (251, 86), (250, 79),
               (235, 64), (238, 55), (254, 54), (261, 65), (266, 63), (253, 46), (227, 45),
               (176, 65), (196, 35), (223, 19), (243, 21), (221, 7), (247, 0), (269, 5), (278, 18),
               (293, 6), (315, 0), (310, 19), (333, 19), (355, 35), (365, 56), (338, 47),
               (323, 46), (321, 51), (345, 55), (357, 72), (363, 97), (365, 133), (351, 124),
               (327, 102), (312, 83), (307, 59), (298, 63), (291, 61), (281, 61), (274, 78),
               (270, 100), (263, 114)), 2.25,
              hidden=((254, 108), (261, 104), (265, 110), (260, 122), (253, 122))),
        blade("leaf-left-wing", "branch-left-upper", ((129, 146), (112, 147), (82, 158), (60, 185), (46, 206)),
              ((129, 143), (117, 132), (104, 129), (83, 130), (67, 139), (56, 155), (43, 198),
               (42, 212), (54, 204), (77, 186), (93, 181), (110, 170), (117, 156), (122, 154),
               (121, 175), (126, 166), (127, 152), (133, 147)), -4.7,
              hidden=((116, 141), (130, 140), (134, 148), (123, 153))),
        blade("leaf-left-low", "branch-left-lower", ((157, 269), (142, 261), (124, 257), (98, 267), (53, 317)),
              ((151, 261), (132, 252), (106, 247), (89, 248), (76, 256), (65, 274), (58, 297),
               (48, 321), (57, 318), (80, 296), (96, 277), (112, 265), (128, 262), (142, 264),
               (155, 272)), -4.3, False,
              hidden=((124, 252), (151, 260), (158, 271), (148, 273), (131, 262))),
        blade("leaf-left-base", "trunk-middle", ((241, 352), (202, 339), (183, 345), (163, 371), (146, 404), (142, 443)),
              ((241, 348), (223, 339), (207, 334), (190, 337), (167, 341), (148, 349), (135, 363),
               (130, 379), (131, 402), (133, 425), (141, 450), (147, 446), (151, 428), (162, 418),
               (183, 410), (195, 392), (205, 368), (206, 351), (201, 342), (212, 342), (229, 350),
               (241, 357)), -5.15,
              hidden=((149, 349), (143, 348), (138, 360), (142, 366), (154, 358))),
        blade("leaf-center", "trunk-upper", ((250, 226), (231, 224), (219, 241), (208, 259), (204, 275), (202, 288)),
              ((252, 224), (241, 220), (234, 215), (219, 213), (206, 218), (197, 227), (195, 240),
               (196, 263), (199, 277), (200, 286), (202, 290), (205, 287), (207, 278), (211, 271),
               (224, 256), (238, 241), (243, 234),
               (253, 228)), -4.8, False,
              hidden=((234, 218), (245, 220), (252, 225), (244, 232), (232, 229))),
        blade("leaf-right-wing", "branch-right-upper",
              ((371, 191), (387, 197), (410, 213), (432, 237), (455, 285)),
              ((370, 185), (390, 187), (408, 195), (424, 203), (440, 212), (452, 226), (460, 248),
               (464, 287), (457, 293), (446, 265), (432, 259), (421, 249), (406, 231), (398, 218),
               (388, 213), (375, 205), (369, 198)), 5.55,
              hidden=((373, 190), (393, 196), (403, 208), (390, 214), (374, 206))),
        blade("leaf-right-low", "branch-right-lower",
              ((347, 279), (366, 285), (387, 308), (401, 332), (413, 374)),
              ((345, 274), (365, 277), (387, 282), (406, 295), (414, 308), (419, 326), (419, 369),
               (413, 379), (405, 352), (395, 340), (380, 326), (367, 312), (359, 294), (346, 285)),
              5.55, hidden=((344, 274), (360, 279), (360, 289), (345, 286))),
        *(fruit.piece() for fruit in FRUITS),
    )
    occluders = {
        "branch-left-upper": union(polygon(rear_leaf), polygon(trunk_blossom), polygon(trunk_joint)),
        "branch-left-lower": polygon(left_front),
    }
    return tuple(replace(piece, mask=ImageChops.subtract(piece.mask, occluders[piece.name]))
                 if piece.name in occluders else piece for piece in pieces)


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


def joint_masks(pieces):
    masks = {piece.name: Image.new("L", SIZE) for piece in pieces}
    for piece in pieces:
        if piece.parent is None:
            continue
        x, y = piece.pivot
        for name in (piece.parent, piece.name):
            ImageDraw.Draw(masks[name]).ellipse((x-2.25, y-2.25, x+2.25, y+2.25), fill=255)
    return masks


def is_red(red, green, blue):
    return red > green * 1.27 and red > blue * 1.21


def fruit_guard(fruit, index, rgb):
    red, green, blue = rgb
    y = index // WIDTH
    calyx = fruit.stalk[-1][1]
    if is_red(red, green, blue):
        return y >= calyx - 3
    return y <= calyx + 3 and green >= red * .91 and green >= blue * 1.28


def preserve_right_blossom(pixels, owners, pieces):
    labels = {piece.name: label for label, piece in enumerate(pieces, 1)}
    crown, branch = labels["leaf-crown"], labels["branch-right-upper"]
    for y in range(114, 143):
        for x in range(347, 386):
            index = y * WIDTH + x
            r, g, b, _ = pixels[index]
            if owners[index] == crown and g > 120 and r >= g * .94 and b >= g * .70:
                owners[index] = branch


def texture_owners(source, pieces):
    pixels = list(iter_unpack("BBBB", source.tobytes()))
    owners = bytearray(WIDTH * HEIGHT)
    fruits = {fruit.name: fruit for fruit in FRUITS}
    fruit_labels = {label: fruits[piece.name] for label, piece in enumerate(pieces, 1) if piece.name in fruits}
    for label, piece in enumerate(pieces, 1):
        fruit = fruits.get(piece.name)
        left, top, right, bottom = bounds = piece.mask.getbbox()
        width = right - left
        for local, covered in enumerate(piece.mask.crop(bounds).tobytes()):
            if not covered:
                continue
            index = (top + local // width) * WIDTH + left + local % width
            red, green, blue, alpha = pixels[index]
            if not alpha:
                continue
            if fruit and not fruit_guard(fruit, index, (red, green, blue)):
                continue
            owners[index] = label
    unmatched = Image.new("L", SIZE)
    unmatched.putdata([alpha if not owner else 0 for (*_, alpha), owner in zip(pixels, owners)])
    nearest = nearest_pixels(index for index, owner in enumerate(owners) if owner)
    nearest_plant = nearest_pixels(index for index, owner in enumerate(owners) if owner and owner not in fruit_labels)
    for index, (red, green, blue, alpha) in enumerate(pixels):
        if alpha and not owners[index]:
            candidate = owners[nearest[index]]
            fruit = fruit_labels.get(candidate)
            use_plant = fruit and not fruit_guard(fruit, index, (red, green, blue))
            owners[index] = owners[nearest_plant[index]] if use_plant else candidate
    preserve_right_blossom(pixels, owners, pieces)
    return pixels, owners, unmatched


def extract(source, pieces):
    pixels, owners, unmatched = texture_owners(source, pieces)
    joints = joint_masks(pieces)
    textures, concealed = {}, {}
    by_owner = [[] for _ in range(len(pieces) + 1)]
    for index, owner in enumerate(owners):
        if owner:
            by_owner[owner].append(index)
    for number, piece in enumerate(pieces, 1):
        visible = by_owner[number]
        seeds = [index for index in visible if pixels[index][3] >= 120]
        reserve = piece.reserve if piece.reserve is not None else Image.new("L", SIZE)
        coverage = reserve.filter(ImageFilter.GaussianBlur(.6)).tobytes()
        joint = joints[piece.name].tobytes()
        left, top, right, bottom = union(reserve, joints[piece.name]).getbbox()
        bounds = (max(0, min(left - 1, min(i % WIDTH for i in seeds))),
                  max(0, min(top - 1, min(i // WIDTH for i in seeds))),
                  min(WIDTH, max(right + 1, max(i % WIDTH for i in seeds)+1)),
                  min(HEIGHT, max(bottom + 1, max(i // WIDTH for i in seeds)+1)))
        nearest = nearest_pixels(seeds, bounds)
        texture, hidden = Image.new("RGBA", SIZE), Image.new("L", SIZE)
        out, matte = texture.load(), hidden.load()
        for index in visible:
            out[index % WIDTH, index // WIDTH] = pixels[index]
        left, top, right, bottom = bounds
        for y in range(top, bottom):
            for x in range(left, right):
                index = y * WIDTH + x
                owner = owners[index]
                if owner == number:
                    continue
                # Source alpha constrains the neutral silhouette of each hidden reserve.
                alpha = min(pixels[index][3], max(coverage[index] if owner > number else 0, joint[index]))
                if alpha >= 16:
                    out[x, y] = (*pixels[nearest[index]][:3], alpha)
                    matte[x, y] = alpha
        textures[piece.name], concealed[piece.name] = texture, hidden
    return textures, concealed, owners, unmatched


def wilted_texture(texture):
    output = Image.new("RGBA", SIZE)
    output.putdata([(min(255, round(r + (g-r)*.48 + 9)), max(0, g-12), min(255, b+7), a)
                    if a and g > r and g > b * 1.2 else (r, g, b, a)
                    for r, g, b, a in iter_unpack("BBBB", texture.tobytes())])
    return output


def save_image(image, name):
    path = PACKAGE / name
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=90, method=4, exact=True)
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
                  "bounds": [left, top, right-left, bottom-top], "zIndex": order * 2}
        asset = f"layers/{piece.name}.webp"
        decoded = save_image(texture.crop(bounds), asset)
        layers.append({**record, "asset": asset})
        neutral.alpha_composite(decoded, (left, top))
        overlay = Image.new("RGBA", SIZE)
        overlay.paste(decoded, (left, top))
        if piece.tint:
            asset = f"variants/{piece.name}-wilted.webp"
            variant = save_image(wilted_texture(texture).crop(bounds), asset)
            overlay.alpha_composite(variant, (left, top))
            layers.append({**record, "id": f"{piece.name}-wilted", "parent": piece.name,
                           "zIndex": record["zIndex"]+1, "asset": asset, "defaults": {"opacity": 0}})
        wilted.alpha_composite(overlay.transform(SIZE, Image.Transform.AFFINE,
                                                 inverse_pose(piece, by_name, poses),
                                                 resample=Image.Resampling.BICUBIC))
    save_image(neutral, "preview.webp")
    save_image(wilted, "wilted.webp")
    return layers, neutral, wilted


def asset_info(path):
    with Image.open(path) as image:
        alpha = image.convert("RGBA").getchannel("A")
        histogram = alpha.histogram()
        return {"dimensions": image.size, "bytes": path.stat().st_size, "sha256": sha256(path.read_bytes()).hexdigest(),
                "alphaBoundsAt5": alpha.point(lambda value: 255 if value >= 5 else 0).getbbox(),
                "alphaHistogram": {f"{lo}-{hi}": sum(histogram[lo:hi+1])
                                   for lo, hi in ((0, 0), (1, 4), (5, 63), (64, 127),
                                                  (128, 253), (254, 254), (255, 255))}}


def flat(art, color):
    return Image.alpha_composite(Image.new("RGBA", art.size, color), art).convert("RGB")


def fidelity(source, neutral):
    result = {}
    for cutoff in (5, 128):
        a, b = (image.getchannel("A").point(lambda value: 255 if value >= cutoff else 0)
                for image in (source, neutral))
        result[f"silhouetteIoUAt{cutoff}"] = round(ImageChops.darker(a, b).histogram()[255] /
                                                 ImageChops.lighter(a, b).histogram()[255], 6)
    histogram = ImageChops.difference(flat(source, BACKGROUNDS[1]), flat(neutral, BACKGROUNDS[1])).histogram()
    result["meanAbsoluteRgbDifference"] = round(sum(i % 256 * n for i, n in enumerate(histogram)) /
                                                (WIDTH * HEIGHT * 3), 4)
    return result


def contact_records(pieces, textures):
    records = []
    for piece in pieces:
        if piece.parent is None:
            continue
        x, y = piece.pivot
        coverage = [max(textures[name].getchannel("A").crop((x-2, y-2, x+3, y+3)).tobytes())
                    for name in (piece.parent, piece.name)]
        if min(coverage) < 128:
            raise ValueError(f"Joint without overlap: {piece.parent}, {piece.name}, {piece.pivot}: {coverage}")
        records.append({"parentLayer": piece.parent, "childLayer": piece.name, "parentContact": piece.pivot,
                        "childContact": piece.pivot, "maximumGapPx": .1, "sampleRadiusPx": 2})
    return records


def fruit_records(textures, concealed):
    records = []
    for fruit in FRUITS:
        pivot, calyx = fruit.stalk[0], fruit.stalk[-1]
        vx, vy = fruit.tip[0]-calyx[0], fruit.tip[1]-calyx[1]
        records.append({"id": fruit.name, "label": fruit.label, "fruitLayer": fruit.name,
                        "supportLayer": fruit.parent, "supportContact": pivot, "fruitAttachment": calyx,
                        "stalkSpine": fruit.stalk, "center": fruit.center, "tip": fruit.tip,
                        "localLength": round(hypot(vx, vy), 1), "orientationFromVertical": round(degrees(atan2(vx, vy)), 1),
                        "curvature": fruit.curvature, "alphaBounds": textures[fruit.name].getchannel("A").getbbox(),
                        "reconstructedBounds": concealed[fruit.name].getbbox(), "maxLocalSwingDegrees": 8})
    return records


def sheet(name, panels, columns=2, tile=(270, 300), background=BACKGROUNDS[1]):
    w, h = tile
    output = Image.new("RGBA", (columns*w, ((len(panels)+columns-1)//columns)*h), background)
    font = ImageFont.load_default(size=14)
    draw = ImageDraw.Draw(output)
    for index, (label, illustration) in enumerate(panels):
        x, y = index % columns*w, index // columns*h
        thumb = illustration.convert("RGBA")
        thumb.thumbnail((w-12, h-26), Image.Resampling.LANCZOS)
        output.alpha_composite(thumb, (x+(w-thumb.width)//2, y+24))
        draw.text((x+7, y+5), label, font=font, fill="#244135")
    output.convert("RGB").save(REVIEW/name)


def edge_audit(original, webp):
    def tone_bands(image):
        histogram = [0] * 256
        for r, g, b, a in iter_unpack("BBBB", image.tobytes()):
            if g > 155 and g - r > 80 and g - b > 80:
                histogram[a] += 1
        return {f"{lo}-{hi}": sum(histogram[lo:hi+1]) for lo, hi in ((0, 0), (1, 4), (5, 63), (64, 127), (128, 255))}

    return {"brightGreenPixelsByAlpha": {"normalizedPng": tone_bands(original), "catalogWebp": tone_bands(webp)},
            "normalization": "Premultiplied Lanczos resize; trim alpha below 5 in derived textures only."}


def review_files(original, webp, source, neutral, wilted, pieces, textures, masks, owners, unmatched, geometry):
    palette = ("#6d4c41", "#cc877d", "#ffc299", "#a3a3fc", "#4990c4", "#d948ac", "#7964b9",
               "#c18834", "#33a2ad", "#df7ac1", "#4c45c1", "#ae7850", "#6c9958", "#b7aa44",
               "#65d899", "#e0a876", "#339f87", "#e96444", "#ffd641", "#b54869", "#aaedcd")
    indexed = Image.frombytes("P", SIZE, bytes(owners))
    indexed.putpalette([0, 0, 0] + [int(color[i:i+2], 16) for color in palette for i in (1, 3, 5)])
    segmented = indexed.convert("RGBA")
    segmented.putalpha(source.getchannel("A"))
    segmented.save(REVIEW/"texture-ownership.png")
    sheet("complete-layer-contact-sheet.png", [(p.name, textures[p.name]) for p in pieces], columns=4)
    sheet("alpha-mask-contact-sheet.png", [(p.name, textures[p.name].getchannel("A")) for p in pieces], columns=4)
    fruit_panels = [(fruit.name, textures[fruit.name].crop(textures[fruit.name].getchannel("A").getbbox()))
                    for fruit in FRUITS]
    sheet("fruit-texture-contact-sheet.png", fruit_panels, columns=6, tile=(92, 165))
    concealed = []
    for piece in pieces:
        overlay = source.copy()
        highlight = Image.new("RGBA", SIZE, "#e000b1")
        highlight.putalpha(masks[piece.name])
        overlay.alpha_composite(highlight)
        concealed.append((piece.name, overlay))
    sheet("occluded-surface-map.png", concealed, columns=4)
    sheet("source-versus-neutral.png", [("PNG sumber", source), ("Pose netral", neutral)], tile=(528, 588))
    sheet("normal-versus-wilted.png", [("Normal", neutral), ("Layu", wilted)], tile=(528, 588))
    overview = [(f"{kind} · {color}", flat(illustration, color)) for color in BACKGROUNDS
                for kind, illustration in (("PNG", original), ("WebP", webp))]
    sheet("source-alpha-backgrounds.png", overview)
    unmatched.save(REVIEW/"untraced-source-alpha.png")
    for label, illustration in (("source", original), ("catalog-webp", webp)):
        illustration.save(REVIEW/f"{label}.png")
        illustration.getchannel("A").save(REVIEW/f"{label}-alpha.png")
    pivots = neutral.copy()
    draw = ImageDraw.Draw(pivots)
    for piece, color in zip(pieces, palette):
        if piece.axis:
            draw.line(piece.axis, fill=color, width=2)
        x, y = piece.pivot
        draw.ellipse((x-3, y-3, x+3, y+3), fill=color, outline="#163330")
    pivots.save(REVIEW/"trunk-branches-and-pivots.png")
    anchors = neutral.copy()
    draw = ImageDraw.Draw(anchors)
    for index, item in enumerate(geometry["fruits"], 1):
        draw.line(item["stalkSpine"], fill="#ffffff", width=2)
        for x, y in (item["supportContact"], item["fruitAttachment"], item["tip"]):
            draw.ellipse((x-3, y-3, x+3, y+3), outline="#ffffff", width=2)
        x, y = item["center"]
        draw.text((x-3, y-6), str(index), fill="#fff", stroke_width=1, stroke_fill="#351610")
    for x, y in (*ROOT_CONTACTS, SOIL):
        draw.ellipse((x-3, y-3, x+3, y+3), outline="#fbf8d5", width=2)
    anchors.save(REVIEW/"stalk-calyx-and-root-contacts.png")
    (REVIEW/"anatomy.json").write_text(json.dumps(geometry, indent=2)+"\n", encoding="utf-8")


def main():
    REVIEW.mkdir(parents=True, exist_ok=True)
    with Image.open(SOURCE/"cabai.png") as opened:
        original = opened.convert("RGBA").resize(SIZE, Image.Resampling.LANCZOS)
    with Image.open(SOURCE/"cabai.webp") as opened:
        webp = opened.convert("RGBA")
    source = original.copy()
    source.putalpha(source.getchannel("A").point(lambda value: value if value >= 5 else 0))
    pieces = anatomy()
    textures, masks, owners, unmatched = extract(source, pieces)
    layers, normal, wilted = write_assets(pieces, textures)
    blades = [piece for piece in pieces if piece.name.startswith("leaf-")]
    geometry = {
        "sourceDimensions": SIZE,
        "sourceFiles": {name: asset_info(SOURCE/name) for name in ("cabai.png", "cabai.webp")},
        "edgeAudit": edge_audit(original, webp),
        "rootContacts": ROOT_CONTACTS,
        "soilTarget": SOIL,
        "stationaryLayers": ["soil-root", "trunk-base"],
        "stemChains": [
            {"label": "Batang utama", "layers": ["soil-root", "trunk-base", "trunk-middle", "trunk-upper", "leaf-crown"]},
            {"label": "Cabang kiri atas", "layers": ["trunk-middle", "branch-left-upper", "leaf-left-wing"]},
            {"label": "Cabang kiri bawah", "layers": ["trunk-middle", "branch-left-lower", "leaf-left-low"]},
            {"label": "Cabang kanan atas", "layers": ["trunk-upper", "branch-right-upper", "leaf-right-wing"]},
            {"label": "Cabang kanan bawah", "layers": ["trunk-middle", "branch-right-lower", "leaf-right-low"]},
        ],
        "vineSpines": [{"layer": piece.name, "points": piece.axis} for piece in pieces
                       if piece.name.startswith(("trunk-", "branch-"))],
        "branchingNodes": [{"label": label, "layer": layer, "point": point} for label, layer, point in (
            ("Pangkal batang", "trunk-base", (249, 454)),
            ("Simpang kiri bawah", "trunk-middle", (239, 386)),
            ("Simpang kiri atas", "trunk-middle", (242, 281)),
            ("Simpang kanan bawah", "trunk-middle", (248, 341)),
            ("Simpang kanan atas", "trunk-upper", (250, 262)),
        )],
        "pivots": {piece.name: piece.pivot for piece in pieces},
        "leafTips": [{"layer": piece.name, "point": piece.axis[-1]} for piece in blades],
        "leafSpines": [{"layer": piece.name, "points": piece.axis} for piece in blades],
        "flowers": [{"layer": layer, "point": point} for layer, point in (
            ("leaf-crown", (300, 54)), ("branch-left-upper", (158, 97)), ("trunk-upper", (238, 138)),
            ("branch-right-upper", (366, 138)), ("branch-right-upper", (280, 214)),
            ("branch-right-lower", (335, 276)),
        )],
        "fruits": fruit_records(textures, masks),
        "junctions": contact_records(pieces, textures),
        "wiltedLayers": [f"{piece.name}-wilted" for piece in pieces if piece.tint],
        "wiltedPose": {piece.name: piece.droop for piece in pieces if piece.droop},
        "neutralMetrics": fidelity(source, normal),
        "reconstructedPixels": {name: sum(value >= 128 for value in mask.tobytes()) for name, mask in masks.items()},
        "layers": layers,
    }
    (ROOT/"scripts/cabai-v1-layers.json").write_text(json.dumps(geometry, indent=2)+"\n", encoding="utf-8")
    review_files(original, webp, source, normal, wilted, pieces, textures, masks, owners, unmatched, geometry)


if __name__ == "__main__":
    main()
