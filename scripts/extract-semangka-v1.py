"""Build Semangka textures from traced source anatomy and source-local repairs."""

from collections import deque
from dataclasses import dataclass
from hashlib import sha256
import json
from math import cos, hypot, radians, sin
from pathlib import Path
from struct import iter_unpack

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/assets/generated"
PACKAGE = ROOT / "public/assets/pets/semangka/v1"
REVIEW = ROOT / ".artifacts/pet-animation/semangka-v1"
SIZE = WIDTH, HEIGHT = (512, 256)
GROUND = "#e8f4e9"
SOIL_TARGET = (203, 226)
ROOT_CONTACTS = [(40, 227), (208, 218)]
FRUIT = {"layer": "fruit-watermelon", "center": (322, 166),
         "attachment": (329, 111), "groundContact": (322, 225)}
PEDUNCLE = {"layer": "fruit-peduncle", "vineLayer": "fruit-support-region",
            "vineContact": (302, 94), "fruitContact": FRUIT["attachment"]}
FLOWERS = [{"layer": "flower-main", "point": (124, 201)},
           {"layer": "flower-left", "point": (165, 181)}]
TENDRILS = [{"layer": "tendril-upper", "base": (261, 103), "tip": (315, 34)},
            {"layer": "tendril-right", "base": (447, 169), "tip": (473, 183)},
            {"layer": "fruit-support-region", "base": (385, 127), "tip": (412, 137)},
            {"layer": "vine-left", "base": (48, 204), "tip": (24, 199)},
            {"layer": "flower-main", "base": (112, 115), "tip": (86, 89)}]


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


def polygon(points):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask


def strip(points, radii):
    mask = Image.new("L", SIZE)
    draw = ImageDraw.Draw(mask)
    for (x, y), radius in zip(points, radii):
        draw.ellipse((x-radius, y-radius, x+radius, y+radius), fill=255)
    for (x0, y0), (x1, y1), r0, r1 in zip(points, points[1:], radii, radii[1:]):
        length = hypot(x1-x0, y1-y0)
        nx, ny = (y0-y1)/length, (x1-x0)/length
        draw.polygon([(x0+nx*r0, y0+ny*r0), (x1+nx*r1, y1+ny*r1),
                      (x1-nx*r1, y1-ny*r1), (x0-nx*r0, y0-ny*r0)], fill=255)
    return mask


def union(*masks):
    result = Image.new("L", SIZE)
    for mask in masks:
        result = ImageChops.lighter(result, mask)
    return result


def blade(name, parent, spine, outline, droop, hidden=None, tint=True):
    return Piece(name, parent, spine[0], polygon(outline), spine,
                 polygon(hidden) if hidden else None, droop, tint)


def anatomy():
    soil = polygon([(6, 234), (30, 219), (53, 211), (76, 199), (112, 195),
                    (160, 195), (187, 203), (209, 196), (234, 196), (252, 187),
                    (354, 183), (391, 198), (433, 201), (470, 211), (505, 220),
                    (507, 249), (6, 249)])
    ground_axis = ((40, 227), (59, 213), (82, 207), (119, 198), (158, 204),
                   (183, 211), (208, 216), (225, 210), (240, 205), (270, 205))
    ground_radii = (3, 6, 6, 6, 5, 5, 6, 6, 6, 5)
    support_axis = ((240, 205), (235, 195), (225, 174), (244, 154), (260, 132),
                    (270, 121), (285, 106), PEDUNCLE["vineContact"])
    support_radii = (7, 6, 6, 5, 5, 5, 5, 5)
    rear_leaf = polygon([(177, 161), (179, 148), (182, 139), (188, 135), (195, 131), (204, 131),
                         (209, 136), (208, 143), (200, 151), (198, 158), (205, 164), (195, 171)])
    support_back = polygon([(185, 174), (190, 164), (186, 153), (186, 142),
                            (204, 132), (227, 140), (237, 141), (246, 130), (255, 129),
                            (263, 144), (254, 180), (261, 193), (250, 207), (241, 199),
                            (223, 191), (214, 196), (207, 204), (191, 206), (190, 199),
                            (183, 193), (190, 183)])
    support = union(
        support_back, rear_leaf, strip(support_axis, support_radii),
        strip(((188, 175), (209, 174), (225, 174)), (6, 5, 5)),
        strip(((230, 188), (239, 184), (246, 168), (257, 155)), (8, 6, 6, 5)),
        strip(((225, 172), (222, 161), (224, 151), (219, 144), (212, 142), (205, 145)),
              (4, 2, 2, 2, 2, 2)),
        polygon([(274, 94), (284, 85), (287, 78), (308, 75), (323, 77), (320, 83),
                 (311, 90), (303, 94), (299, 101), (278, 110), (261, 115), (264, 105)]),
        polygon([(364, 112), (380, 117), (389, 126), (394, 136), (403, 144),
                 (412, 144), (415, 137), (411, 135), (406, 143), (416, 147),
                 (422, 155), (422, 161), (415, 164), (415, 157), (414, 152),
                 (407, 149), (399, 149), (392, 147), (383, 140), (376, 133)]),
        strip(((382, 131), (388, 125), (392, 122), (395, 125), (394, 130)), (3, 2, 2, 2, 2)))
    left_axis = ((59, 213), (66, 204), (71, 188), (72, 173), (67, 154))
    left_radii = (5, 5, 4, 4, 4)
    left_branch = union(strip(left_axis, left_radii),
        strip(((59, 213), (49, 207), (41, 198), (38, 186)), (5, 5, 4, 2)),
        polygon([(34, 177), (38, 176), (43, 183), (42, 190), (38, 194), (32, 190), (32, 183)]),
        strip(((43, 200), (34, 197), (28, 195), (22, 197), (18, 201), (20, 205), (24, 204), (24, 200)),
              (2, 2, 2, 2, 2, 2, 2, 2)))
    left_upper_axis = ((189, 175), (182, 169), (181, 154), (180, 137), (178, 122), (172, 105))
    left_upper_radii = (6, 5, 5, 4, 4, 4)
    left_upper_branch = union(strip(left_upper_axis, left_upper_radii),
        strip(((190, 176), (180, 186), (164, 197), (151, 201)), (5, 5, 5, 4)),
        strip(((180, 138), (186, 125), (196, 121)), (4, 4, 4)),
        polygon([(178, 117), (187, 102), (199, 105), (207, 101), (220, 101), (230, 104),
                 (230, 109), (234, 114), (238, 117), (240, 125), (241, 135), (238, 142),
                 (235, 146), (230, 146), (226, 141), (221, 138), (217, 132),
                 (209, 129), (201, 130), (195, 125), (183, 132)]),
        polygon([(159, 173), (164, 164), (172, 158), (177, 151), (181, 152), (181, 163),
                 (178, 172), (183, 176), (185, 179), (178, 182)]))
    up_axis = ((260, 118), (259, 107), (255, 91), (249, 75))
    up_radii = (5, 5, 5, 4)
    upper_branch = union(strip(up_axis, up_radii),
        polygon([(229, 106), (236, 99), (248, 97), (258, 100), (265, 106), (261, 114),
                 (254, 118), (248, 114), (244, 107), (235, 106)]))
    right_axis = ((378, 204), (389, 185), (398, 177), (417, 188), (433, 179),
                  (447, 169), (452, 157), (454, 148))
    right_radii = (6, 4, 5, 5, 4, 4, 4, 5)
    right_branch = union(strip(right_axis, right_radii),
        strip(((378, 204), (389, 198), (402, 192), (418, 195)), (6, 5, 4, 4)))
    fruit_mask = polygon([(250, 161), (255, 145), (261, 132), (271, 122), (282, 114),
                          (296, 108), (309, 106), (322, 103), (337, 104), (351, 106),
                          (369, 114), (380, 125), (387, 136), (391, 149), (392, 161),
                          (391, 173), (388, 185), (385, 195), (379, 204), (369, 213),
                          (357, 220), (346, 224), (328, 226), (313, 227), (300, 224),
                          (285, 220), (274, 214), (264, 206), (257, 197), (253, 185), (250, 173)])
    soil_reserve = ImageChops.subtract(soil, fruit_mask.filter(ImageFilter.MinFilter(5)))
    peduncle_axis = (PEDUNCLE["vineContact"], (309, 94), (317, 95), (323, 99),
                     (327, 104), PEDUNCLE["fruitContact"])
    peduncle_radii = (4, 4, 4, 4, 4, 5)
    tendril_upper_axis = ((261, 103), (273, 92), (282, 80), (285, 66), (291, 51),
                          (297, 35), (303, 26), (309, 23), (315, 24), (320, 28),
                          (320, 33), (317, 36), (314, 36), TENDRILS[0]["tip"])
    tendril_upper = union(strip(tendril_upper_axis, (4, 4, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2)),
                          strip(((297, 35), (291, 30), (286, 29), (284, 32), (286, 35),
                                 (290, 34), (291, 30), (287, 25)), (2, 2, 2, 2, 2, 2, 2, 2)))
    tendril_right_axis = ((447, 169), (454, 167), (460, 167), (468, 170), (473, 176),
                          (476, 178), (478, 184), (475, 188), (473, 187), (475, 180),
                          (471, 177), (468, 179), (468, 182), TENDRILS[1]["tip"])
    main_flower_axis = ((124, 201), (119, 174), (118, 151), (115, 136), (111, 123),
                        (115, 106), (122, 92))
    main_flower = union(strip(main_flower_axis[2:], (4, 4, 4, 4, 4)),
        polygon([(99, 89), (106, 81), (109, 74), (122, 77), (126, 80), (139, 76),
                 (146, 84), (143, 91), (135, 95), (129, 103), (118, 105), (113, 95)]),
        strip(((111, 126), (105, 117), (101, 108)), (4, 4, 4)),
        polygon([(94, 102), (97, 101), (102, 103), (106, 112), (102, 119), (96, 113)]),
        strip(((112, 115), (107, 107), (101, 101), (94, 97), (85, 97), (79, 98),
               (74, 94), (74, 88), (78, 83), (84, 83), (89, 86), (89, 91),
               (86, 93), (82, 90), (83, 84), (88, 83), (94, 86), (94, 91), (90, 93)),
              (2,)*19))
    second_flower_axis = ((165, 181), (159, 175), (157, 164), (155, 151))
    second_flower = union(strip(second_flower_axis, (4, 4, 4, 4)),
        polygon([(141, 144), (144, 137), (152, 135), (158, 135), (164, 138), (171, 137),
                 (176, 142), (175, 150), (172, 157), (162, 156), (157, 159), (151, 154), (141, 150)]),
        strip(((159, 175), (163, 167), (168, 165)), (3, 3, 4)),
        polygon([(119, 152), (126, 147), (131, 143), (138, 144), (142, 147), (147, 148),
                 (153, 152), (156, 159), (154, 164), (148, 160), (142, 157), (132, 157), (124, 155)]))

    return (
        Piece("soil-root", None, SOIL_TARGET, soil, reserve=soil_reserve),
        Piece("vine-base", "soil-root", ROOT_CONTACTS[1],
              union(strip(ground_axis, ground_radii), strip(((370, 205), (378, 204), (385, 206)), (4, 5, 4))),
              ground_axis, union(strip(ground_axis, (3, 4, 4, 5, 5, 4, 5, 4, 4, 4)),
                                strip(((370, 205), (378, 204), (385, 206)), (3, 4, 3)))),
        Piece("fruit-support-region", "vine-base", (240, 205), support, support_axis,
              union(rear_leaf, strip(support_axis, (5, 4, 4, 4, 4, 4, 4, 4)),
                    strip(((188, 175), (209, 174), (225, 174)), (4, 4, 4)))),
        Piece("vine-left", "vine-base", left_axis[0], left_branch, left_axis,
              strip(left_axis, (4, 3, 3, 3, 3)), -1.1),
        Piece("vine-left-upper", "fruit-support-region", left_upper_axis[0], left_upper_branch,
              left_upper_axis, union(strip(left_upper_axis, (4, 4, 4, 3, 3, 3)),
               strip(((190, 176), (180, 186), (164, 197), (151, 201)), (4, 4, 4, 3))), -1.7),
        Piece("vine-upper", "fruit-support-region", up_axis[0], upper_branch, up_axis,
              strip(up_axis, (4, 4, 4, 3)), -.8),
        Piece("vine-right", "vine-base", right_axis[0], right_branch, right_axis,
              union(strip(right_axis, (5, 3, 4, 4, 3, 3, 3, 4)),
                    strip(((378, 204), (389, 198), (402, 192), (418, 195)), (4, 4, 3, 3))), 1.25),
        Piece("fruit-watermelon", "soil-root", FRUIT["groundContact"], fruit_mask,
              reserve=union(polygon([(320, 104), (333, 103), (334, 113), (319, 114)]),
                            polygon([(371, 146), (390, 147), (392, 163), (391, 173), (380, 176), (370, 165)]))),
        Piece("fruit-peduncle", "fruit-support-region", PEDUNCLE["vineContact"],
              strip(peduncle_axis, peduncle_radii), peduncle_axis,
              strip(peduncle_axis, (3, 3, 3, 3, 3, 4))),
        Piece("tendril-upper", "vine-upper", TENDRILS[0]["base"], tendril_upper,
              tendril_upper_axis, strip(tendril_upper_axis[:7], (3, 3, 2, 2, 1.5, 1.5, 1.5)), .8),
        Piece("flower-main", "vine-base", FLOWERS[0]["point"], main_flower, main_flower_axis,
              strip(main_flower_axis, (3, 3, 3, 3, 3, 3, 3)), -1.1),
        Piece("flower-left", "vine-left-upper", FLOWERS[1]["point"], second_flower, second_flower_axis,
              strip(second_flower_axis, (3, 3, 3, 3)), .55),
        blade("leaf-left", "vine-left", ((67, 154), (62, 148), (47, 134), (27, 125)),
              [(3, 131), (18, 119), (27, 112), (48, 111), (58, 118), (61, 115), (66, 111),
               (73, 117), (73, 128), (67, 137), (71, 140), (78, 133), (82, 126), (96, 125),
               (111, 132), (111, 144), (100, 148), (89, 160), (79, 159), (74, 153),
               (68, 158), (68, 163), (68, 170), (64, 183), (56, 185), (41, 178), (35, 171),
               (38, 160), (46, 153), (47, 149), (35, 158), (22, 163), (14, 158), (16, 149),
               (31, 140), (35, 139), (27, 135), (12, 135)], -4.2,
              hidden=[(63, 152), (69, 152), (71, 159), (64, 162)], tint=False),
        blade("leaf-left-upper", "vine-left-upper", ((172, 105), (166, 94), (160, 76), (157, 52)),
              [(118, 113), (130, 102), (144, 98), (157, 97), (156, 91), (140, 90), (133, 86),
               (134, 74), (137, 62), (146, 53), (152, 52), (154, 43), (165, 41), (176, 40),
               (178, 51), (171, 58), (168, 63), (176, 62), (187, 61), (191, 70), (183, 73),
               (176, 78), (176, 82), (186, 78), (196, 74), (207, 76), (211, 82), (207, 90),
               (199, 96), (191, 97), (181, 104), (176, 109), (164, 114), (157, 112),
               (149, 117), (134, 121), (124, 132), (119, 127)], -4.5,
              hidden=[(163, 102), (166, 98), (179, 96), (187, 87), (199, 77), (207, 75),
                      (212, 80), (207, 87), (196, 93), (185, 97), (178, 108), (174, 112), (165, 111)]),
        blade("leaf-upper", "vine-upper", ((249, 75), (239, 64), (226, 41), (209, 9)),
              [(235, 17), (241, 15), (254, 17), (260, 26), (261, 34), (255, 43), (252, 50),
               (258, 48), (267, 41), (279, 40), (283, 45), (291, 44), (297, 50), (289, 56),
               (282, 59), (280, 63), (285, 70), (280, 77), (277, 89), (270, 89), (258, 81),
               (249, 77), (243, 87), (235, 93), (224, 97), (216, 93), (206, 86), (201, 86),
               (193, 80), (203, 72), (215, 68), (228, 67), (224, 63), (216, 57), (205, 60),
               (196, 58), (187, 51), (188, 45), (199, 40), (207, 40), (219, 46), (220, 42),
               (209, 34), (202, 30), (201, 23), (204, 17), (203, 13), (205, 4), (220, 4),
               (228, 8), (234, 9)], -5.7,
              hidden=[(240, 71), (251, 69), (254, 79), (246, 84)]),
        blade("leaf-upper-right", "fruit-support-region",
              ((307, 94), (326, 92), (345, 83), (374, 69), (421, 45)),
              [(297, 64), (301, 57), (315, 50), (322, 51), (329, 47), (339, 51), (344, 56),
               (342, 50), (333, 44), (332, 39), (342, 35), (354, 34), (363, 42), (364, 52),
               (369, 57), (369, 49), (366, 43), (368, 36), (375, 31), (387, 30), (392, 37),
               (389, 47), (394, 48), (398, 38), (407, 35), (420, 37), (432, 43), (425, 53),
               (423, 59), (412, 63), (399, 61), (395, 67), (399, 69), (412, 65), (425, 68),
               (433, 74), (435, 84), (437, 95), (428, 91), (415, 89), (410, 93), (401, 90),
               (393, 83), (384, 80), (377, 80), (388, 85), (401, 89), (407, 99), (405, 111),
               (406, 124), (400, 122), (387, 112), (380, 110), (374, 106), (369, 96),
               (365, 90), (361, 97), (352, 104), (343, 107), (336, 103), (330, 101),
               (319, 101), (307, 99), (305, 92), (318, 89), (326, 81), (329, 74), (326, 70),
               (318, 67), (311, 64)], 5.0,
              hidden=[(305, 91), (321, 87), (342, 78), (350, 80), (348, 91), (325, 100), (307, 99)]),
        blade("leaf-right", "vine-right", ((454, 148), (467, 140), (485, 127), (501, 117)),
              [(422, 158), (426, 147), (432, 137), (439, 133), (434, 129), (423, 125),
               (424, 115), (431, 111), (443, 111), (450, 114), (449, 105), (454, 106),
               (464, 108), (470, 115), (469, 122), (474, 114), (479, 107), (487, 106),
               (497, 109), (508, 111), (506, 121), (501, 132), (492, 133), (485, 134),
               (483, 140), (492, 137), (501, 142), (504, 152), (501, 162), (489, 154),
               (483, 153), (479, 159), (469, 162), (463, 152), (455, 152), (451, 153),
               (445, 156), (437, 159)], 4.4,
              hidden=[(447, 145), (458, 143), (460, 153), (451, 156)]),
        blade("leaf-foreground", "vine-base", ((126, 197), (127, 191), (117, 207), (107, 223), (97, 237)),
              [(74, 191), (77, 181), (85, 169), (96, 164), (104, 165), (98, 155),
               (105, 151), (117, 153), (123, 158), (128, 165), (132, 172), (129, 180),
               (133, 188), (138, 185), (143, 177), (154, 176), (157, 181), (164, 184),
               (168, 194), (170, 199), (166, 209), (165, 220), (160, 222), (151, 213),
               (142, 212), (140, 204), (133, 201), (128, 205), (132, 218), (131, 228),
               (119, 228), (114, 234), (106, 236), (95, 242), (89, 232), (90, 222),
               (88, 216), (89, 208), (82, 205), (87, 196), (94, 192), (101, 188),
               (93, 185), (81, 188)], -4.2,
              hidden=[(124, 187), (141, 183), (143, 192), (132, 200), (124, 201)]),
        blade("leaf-right-foreground", "vine-right", ((418, 195), (429, 197), (453, 205), (486, 225)),
              [(375, 154), (387, 152), (395, 153), (404, 159), (408, 150), (417, 150),
               (424, 157), (426, 165), (433, 164), (436, 169), (434, 176), (429, 183),
               (432, 186), (437, 182), (437, 176), (443, 170), (451, 170), (456, 176),
               (453, 184), (446, 192), (447, 195), (454, 192), (460, 183), (469, 180),
               (479, 183), (488, 186), (490, 193), (481, 195), (475, 197), (476, 200),
               (489, 196), (495, 201), (498, 209), (502, 218), (497, 229), (492, 232),
               (478, 230), (470, 225), (464, 218), (463, 216), (462, 227), (454, 234),
               (447, 232), (438, 227), (433, 216), (430, 208), (425, 206), (429, 217),
               (424, 224), (417, 232), (411, 235), (405, 225), (400, 221), (399, 216),
               (392, 217), (388, 210), (391, 202), (397, 196), (395, 194), (397, 187),
               (402, 181), (410, 183), (405, 177), (402, 169), (395, 165), (381, 161)], 3.9,
              hidden=[(410, 186), (425, 188), (426, 199), (411, 205)]),
        Piece("tendril-right", "vine-right", TENDRILS[1]["base"],
              strip(tendril_right_axis, (3, 3, 2, 2, 2, 2, 2.5, 2.5, 2.5, 2, 2, 2, 2, 2)),
              tendril_right_axis, strip(tendril_right_axis[:3], (2, 2, 2)), .9),
    )


def nearby_seeds(seeds, bounds=(0, 0, WIDTH, HEIGHT)):
    nearest = [-1] * (WIDTH*HEIGHT)
    queue = deque(seeds)
    for index in queue:
        nearest[index] = index
    left, top, right, bottom = bounds
    while queue:
        index = queue.popleft()
        x, y = index % WIDTH, index // WIDTH
        for nx, ny in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)):
            if left <= nx < right and top <= ny < bottom:
                neighbor = ny*WIDTH+nx
                if nearest[neighbor] < 0:
                    nearest[neighbor] = nearest[index]
                    queue.append(neighbor)
    return nearest


def reflected_index(x, y, axis):
    def project(start, end):
        sx, sy = start
        dx, dy = end[0]-sx, end[1]-sy
        ratio = min(1, max(0, ((x-sx)*dx+(y-sy)*dy)/(dx*dx+dy*dy)))
        px, py = sx+ratio*dx, sy+ratio*dy
        return (x-px)**2+(y-py)**2, px, py

    _, px, py = min(project(start, end) for start, end in zip(axis, axis[1:]))
    return min(HEIGHT-1, max(0, round(2*py-y)))*WIDTH + min(WIDTH-1, max(0, round(2*px-x)))


def contacts(pieces):
    joints = [(piece.parent, piece.name, piece.pivot) for piece in pieces if piece.parent]
    joints += [("soil-root", "vine-base", ROOT_CONTACTS[0]),
               ("fruit-watermelon", "fruit-peduncle", PEDUNCLE["fruitContact"])]
    return joints


def resolve_ownership(pixels, pieces):
    owners = bytearray(WIDTH*HEIGHT)
    numbers = {piece.name: index for index, piece in enumerate(pieces, 1)}
    for piece in pieces:
        for index, hit in enumerate(piece.mask.tobytes()):
            if hit and pixels[index][3]:
                owners[index] = numbers[piece.name]

    fixed_curl = strip(((382, 130), (389, 137), (393, 142), (400, 145), (407, 145),
                       (414, 142), (414, 138), (412, 137), (410, 140), (409, 144),
                       (410, 148), (415, 149), (419, 152), (421, 156), (421, 161)), (1.6,)*15).tobytes()
    for index, (red, green, blue, alpha) in enumerate(pixels):
        if not alpha:
            continue
        x, y = index % WIDTH, index // WIDTH
        if y >= 194 and red > green*1.09 and green > blue and owners[index] != numbers["flower-left"]:
            owners[index] = numbers["soil-root"]
        if 100 <= x <= 145 and 75 <= y <= 97 and red > green*1.115 and blue < green*.7:
            owners[index] = numbers["flower-main"]
        if 141 <= x <= 176 and 134 <= y <= 155 and red > green*1.115 and blue < green*.7:
            owners[index] = numbers["flower-left"]
        if fixed_curl[index] and owners[index] != numbers["fruit-watermelon"]:
            owners[index] = numbers["fruit-support-region"]
        if 90 <= x <= 171 and 198 <= y <= 239 and owners[index] == numbers["soil-root"] and green > red*1.1:
            owners[index] = numbers["leaf-foreground"]
        if 395 <= x <= 499 and 198 <= y <= 234 and owners[index] == numbers["soil-root"] and green > red*1.1:
            owners[index] = numbers["leaf-right-foreground"]

    missed = Image.new("L", SIZE)
    missed.putdata([pixel[3] if not owner else 0 for pixel, owner in zip(pixels, owners)])
    nearest = nearby_seeds(index for index, owner in enumerate(owners) if owner)
    for index, (_, _, _, alpha) in enumerate(pixels):
        if alpha and not owners[index]:
            owners[index] = owners[nearest[index]]
    return owners, missed


def soil_sample(x, y, owner, owners, pixels):
    sample_x = x+68 if x < 175 else x-235 if x > 390 else x
    sample_y = 223 + (y-199) % 17
    for delta in (0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5):
        index = (sample_y+delta)*WIDTH+sample_x
        red, green, blue, alpha = pixels[index]
        if owners[index] == owner and alpha >= 180 and red > green*1.08 and green > blue:
            return red, green, blue
    return pixels[(226+y % 10)*WIDTH+170+(x % 32)][:3]


def extract(source, pieces, joints):
    pixels = list(iter_unpack("BBBB", source.tobytes()))
    owners, missed = resolve_ownership(pixels, pieces)
    ports = {piece.name: Image.new("L", SIZE) for piece in pieces}
    for parent, child, (x, y) in joints:
        for name in (parent, child):
            ImageDraw.Draw(ports[name]).ellipse((x-3, y-3, x+3, y+3), fill=255)

    textures, hidden = {}, {}
    for number, piece in enumerate(pieces, 1):
        visible = [index for index, owner in enumerate(owners) if owner == number]
        seeds = [index for index in visible if pixels[index][3] >= 150]
        if not seeds:
            raise ValueError(f"Missing source texture: {piece.name}")
        reserve = piece.reserve or Image.new("L", SIZE)
        port = ports[piece.name]
        bounds = union(reserve, port).getbbox()
        left, top, right, bottom = bounds
        nearest = nearby_seeds(seeds, (min(left, min(i % WIDTH for i in seeds)),
                                      min(top, min(i // WIDTH for i in seeds)),
                                      max(right, max(i % WIDTH for i in seeds)+1),
                                      max(bottom, max(i // WIDTH for i in seeds)+1)))
        constructed = reserve.filter(ImageFilter.GaussianBlur(.55)).tobytes()
        joint_alpha = port.tobytes()
        texture = Image.new("RGBA", SIZE)
        matte = Image.new("L", SIZE)
        out, hidden_pixels = texture.load(), matte.load()
        for index in visible:
            out[index % WIDTH, index // WIDTH] = pixels[index]
        for y in range(top, bottom):
            for x in range(left, right):
                index = y*WIDTH+x
                if owners[index] == number or nearest[index] < 0 or pixels[index][3] < 128:
                    continue
                reconstruction = constructed[index] if owners[index] > number else 0
                alpha = max(reconstruction, joint_alpha[index])
                if alpha < 16:
                    continue
                rgb = pixels[nearest[index]][:3]
                if piece.name == "soil-root":
                    rgb = soil_sample(x, y, number, owners, pixels)
                elif piece.name.startswith("leaf-"):
                    reflected = reflected_index(x, y, piece.axis)
                    if owners[reflected] == number and pixels[reflected][3] >= 150:
                        rgb = tuple(round((2*a+b)/3) for a, b in zip(rgb, pixels[reflected][:3]))
                out[x, y] = (*rgb, alpha)
                hidden_pixels[x, y] = alpha
        textures[piece.name], hidden[piece.name] = texture, matte
    return textures, hidden, owners, missed


def wilted_texture(texture, tip):
    tx, ty = tip
    result = Image.new("RGBA", SIZE)
    pixels = []
    for index, (red, green, blue, alpha) in enumerate(iter_unpack("BBBB", texture.tobytes())):
        if not alpha:
            pixels.append((0, 0, 0, 0))
            continue
        warmth = max(0, 1-hypot(index % WIDTH-tx, index // WIDTH-ty)/75)
        pixels.append((min(255, round(red+(green-red)*.37+5+8*warmth)),
                       max(0, round(green-8-6*warmth)), min(255, blue+7), alpha))
    result.putdata(pixels)
    return result


def inverse_pose(piece, by_name, poses):
    if piece.name not in poses:
        a, b, c, d, e, f = inverse_pose(by_name[piece.parent], by_name, poses) if piece.parent else (1, 0, 0, 0, 1, 0)
        x, y = piece.pivot
        angle = radians(piece.droop)
        cn, sn = cos(angle), sin(angle)
        tx, ty = x-cn*x-sn*y, y+sn*x-cn*y
        poses[piece.name] = (cn*a+sn*d, cn*b+sn*e, cn*c+sn*f+tx,
                             -sn*a+cn*d, -sn*b+cn*e, -sn*c+cn*f+ty)
    return poses[piece.name]


def save_webp(texture, asset):
    path = PACKAGE / asset
    path.parent.mkdir(parents=True, exist_ok=True)
    texture.save(path, "WEBP", quality=91, method=5, exact=True)
    with Image.open(path) as decoded:
        return decoded.convert("RGBA")


def write_assets(pieces, textures):
    neutral, wilted = Image.new("RGBA", SIZE), Image.new("RGBA", SIZE)
    layers, poses = [], {}
    by_name = {piece.name: piece for piece in pieces}
    for order, piece in enumerate(pieces):
        texture = textures[piece.name]
        x, y, right, bottom = bounds = texture.getchannel("A").getbbox()
        asset = f"layers/{piece.name}.webp"
        decoded = save_webp(texture.crop(bounds), asset)
        record = {"id": piece.name, "parent": piece.parent, "pivot": piece.pivot,
                  "bounds": [x, y, right-x, bottom-y], "zIndex": order*2, "asset": asset}
        layers.append(record)
        neutral.alpha_composite(decoded, (x, y))
        overlay = Image.new("RGBA", SIZE)
        overlay.paste(decoded, (x, y))
        if piece.tint:
            variant_id = f"{piece.name}-wilted"
            asset = f"variants/{variant_id}.webp"
            variant = save_webp(wilted_texture(texture, piece.axis[-1]).crop(bounds), asset)
            overlay.alpha_composite(variant, (x, y))
            layers.append({**record, "id": variant_id, "parent": piece.name,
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


def flatten(image, background):
    return Image.alpha_composite(Image.new("RGBA", image.size, background), image).convert("RGB")


def fidelity(first, second):
    result = {}
    for cutoff in (5, 128):
        a, b = (image.getchannel("A").point(lambda value: 255 if value >= cutoff else 0) for image in (first, second))
        result[f"silhouetteIoUAt{cutoff}"] = round(ImageChops.darker(a, b).histogram()[255] /
                                                 ImageChops.lighter(a, b).histogram()[255], 6)
    histogram = ImageChops.difference(flatten(first, GROUND), flatten(second, GROUND)).histogram()
    result["meanAbsoluteRgbDifference"] = round(sum(i % 256*n for i, n in enumerate(histogram))/(WIDTH*HEIGHT*3), 4)
    return result


def alpha_edge_report(png, webp):
    samples = {
        "outer_left_leaf": (21, 123), "upper_tendril_tip": (319, 35), "yellow_flower_edge": (112, 79),
        "right_leaf_highlight": (410, 45), "bare_background": (490, 70), "ground_edge": (35, 231),
    }
    return {"normalizedPngVsCatalogWebp": fidelity(png, webp),
            "removedNormalizedPngPixelsBelow5": sum(png.getchannel("A").histogram()[1:5]),
            "sampleCoordinatesAndDecodedRgba": {name: {"point": point, "png": png.getpixel(point), "webp": webp.getpixel(point)}
                                               for name, point in samples.items()}}


def joint_records(joints, textures):
    result = []
    for parent, child, (x, y) in joints:
        overlap = ImageChops.darker(textures[parent].getchannel("A"), textures[child].getchannel("A"))
        local = max(overlap.crop((x-2, y-2, x+3, y+3)).tobytes())
        if local < 128:
            raise ValueError(f"Joint without overlap: {parent}, {child}, {(x, y)}, alpha {local}")
        result.append({"parentLayer": parent, "childLayer": child, "parentContact": (x, y), "childContact": (x, y),
                       "maximumGapPx": .1, "sampleRadiusPx": 2})
    return result


def sheet(name, panels, columns=2, cell=(270, 160)):
    width, height = cell
    output = Image.new("RGBA", (columns*width, ((len(panels)+columns-1)//columns)*height), GROUND)
    font = ImageFont.load_default(size=13)
    draw = ImageDraw.Draw(output)
    for index, (label, picture) in enumerate(panels):
        x, y = index % columns*width, index // columns*height
        thumb = picture.convert("RGBA")
        thumb.thumbnail((width-12, height-24), Image.Resampling.LANCZOS)
        output.alpha_composite(thumb, (x+(width-thumb.width)//2, y+20))
        draw.text((x+7, y+3), label, font=font, fill="#244135")
    output.convert("RGB").save(REVIEW / name)


def review_files(original, webp, source, neutral, wilted, pieces, textures, concealed, owners, missed, geometry):
    palette = ["#6d4c41", "#8a802e", "#439c90", "#619547", "#3b77a4", "#573faa", "#aa7894",
               "#50965b", "#e46748", "#c6a82d", "#c16089", "#f6b45d", "#ed7e56", "#9bcf5d",
               "#836fd3", "#3bb491", "#d777a0", "#f2a56a", "#c0ac58", "#6db1c3"]
    segmented = Image.frombytes("P", SIZE, bytes(owners))
    segmented.putpalette([0, 0, 0]+[int(color[i:i+2], 16) for color in palette for i in (1, 3, 5)])
    ownership = segmented.convert("RGBA")
    ownership.putalpha(source.getchannel("A"))
    ownership.save(REVIEW/"texture-ownership.png")
    legend = []
    for piece, color in zip(pieces, palette):
        fill = Image.new("RGBA", SIZE, color)
        fill.putalpha(textures[piece.name].getchannel("A"))
        legend.append((piece.name, fill))
    sheet("segmentation-legend.png", legend, columns=4)
    sheet("complete-layer-contact-sheet.png", [(piece.name, textures[piece.name]) for piece in pieces], columns=4)
    sheet("alpha-mask-contact-sheet.png", [(piece.name, textures[piece.name].getchannel("A")) for piece in pieces], columns=4)
    hidden_panels = []
    for piece in pieces:
        overlay = neutral.copy()
        highlight = Image.new("RGBA", SIZE, "#c42c75")
        highlight.putalpha(concealed[piece.name])
        overlay.alpha_composite(highlight)
        hidden_panels.append((piece.name, overlay))
    sheet("occluded-surface-map.png", hidden_panels, columns=4)
    sheet("source-versus-neutral.png", [("PNG sumber", original), ("Pose netral", neutral)], cell=(526, 283))
    sheet("normal-versus-wilted.png", [("Normal", neutral), ("Layu", wilted)], cell=(526, 283))
    sheet("source-edge-backgrounds.png", [(f"{label} / {background}", flatten(image, background))
          for background in ("#ffffff", GROUND, "#192325")
          for label, image in (("PNG", original), ("WebP", webp), ("Tekstur pose netral", neutral))],
          columns=3, cell=(526, 283))
    uncovered = Image.new("RGBA", SIZE, "#f000bd")
    uncovered.putalpha(missed)
    missed_image = source.copy()
    missed_image.alpha_composite(uncovered)
    missed_image.save(REVIEW/"outline-coverage.png")
    original.save(REVIEW/"source.png")
    webp.save(REVIEW/"catalog-webp.png")
    original.getchannel("A").save(REVIEW/"png-alpha.png")
    webp.getchannel("A").save(REVIEW/"webp-alpha.png")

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
    for x, y in [*ROOT_CONTACTS, SOIL_TARGET, FRUIT["groundContact"], FRUIT["center"],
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
    sheet("stationary-fruit-support.png", [("Rakitan", neutral), ("Tanah", textures["soil-root"]),
          ("Sulur dasar", textures["vine-base"]), ("Sulur penyangga", textures["fruit-support-region"]),
          ("Tangkai", textures["fruit-peduncle"]), ("Buah", textures["fruit-watermelon"])],
          columns=3, cell=(526, 283))
    (REVIEW/"anatomy.json").write_text(json.dumps(geometry, indent=2)+"\n", encoding="utf8")
    (REVIEW/"asset-sizes.json").write_text(json.dumps({path.relative_to(PACKAGE).as_posix(): path.stat().st_size
                                                       for path in sorted(PACKAGE.rglob("*.webp"))}, indent=2)+"\n", encoding="utf8")


def main():
    REVIEW.mkdir(parents=True, exist_ok=True)
    with Image.open(SOURCE/"semangka.png") as original:
        png = original.convert("RGBA").resize(SIZE, Image.Resampling.LANCZOS)
    with Image.open(SOURCE/"semangka.webp") as original:
        webp = original.convert("RGBA")
    source = png.copy()
    source.putalpha(source.getchannel("A").point(lambda value: 0 if value < 5 else value))
    pieces = anatomy()
    joints = contacts(pieces)
    textures, concealed, owners, missed = extract(source, pieces, joints)
    records = joint_records(joints, textures)
    layers, neutral, wilted = write_assets(pieces, textures)
    blades = [piece for piece in pieces if piece.name.startswith("leaf-")]
    geometry = {
        "sourceDimensions": SIZE,
        "sourceFiles": {name: asset_info(SOURCE/name) for name in ("semangka.png", "semangka.webp")},
        "alphaEdgeAudit": alpha_edge_report(png, webp),
        "rootContacts": ROOT_CONTACTS,
        "groundContacts": [*ROOT_CONTACTS, FRUIT["groundContact"]],
        "soilTarget": SOIL_TARGET,
        "stemChains": [
            {"label": "Sulur di tanah", "layers": ["soil-root", "vine-base", "fruit-support-region"]},
            {"label": "Sulur kiri", "layers": ["vine-base", "vine-left", "leaf-left"]},
            {"label": "Cabang kiri atas", "layers": ["fruit-support-region", "vine-left-upper", "leaf-left-upper"]},
            {"label": "Cabang atas", "layers": ["fruit-support-region", "vine-upper", "leaf-upper"]},
            {"label": "Sulur kanan", "layers": ["vine-base", "vine-right", "leaf-right"]},
        ],
        "vineSpines": [{"layer": piece.name, "points": piece.axis} for piece in pieces
                       if piece.axis and piece.name.startswith(("vine-", "fruit-"))],
        "branchingNodes": [{"label": label, "layer": layer, "point": point} for label, layer, point in [
            ("Simpang sulur kiri", "vine-base", (59, 213)),
            ("Simpang sulur tengah bawah", "vine-base", (240, 205)),
            ("Simpang sulur kiri atas", "fruit-support-region", (189, 175)),
            ("Simpang sulur atas", "fruit-support-region", (260, 118)),
            ("Simpang sulur kanan", "vine-base", (378, 204)),
        ]],
        "pivots": {piece.name: piece.pivot for piece in pieces},
        "leafTips": [{"layer": piece.name, "point": piece.axis[-1]} for piece in blades],
        "leafSpines": [{"layer": piece.name, "points": piece.axis} for piece in blades],
        "fruit": FRUIT,
        "peduncle": PEDUNCLE,
        "flowers": FLOWERS,
        "tendrils": TENDRILS,
        "junctions": records,
        "stationaryLayers": ["soil-root", "vine-base", "fruit-support-region", "fruit-peduncle", "fruit-watermelon"],
        "wiltedLayers": [f"{piece.name}-wilted" for piece in pieces if piece.tint],
        "wiltedPose": {piece.name: piece.droop for piece in pieces if piece.droop},
        "neutralMetrics": fidelity(source, neutral),
        "reconstructedPixels": {name: sum(value >= 128 for value in mask.tobytes()) for name, mask in concealed.items()},
        "layers": layers,
    }
    (ROOT/"scripts/semangka-v1-layers.json").write_text(json.dumps(geometry, indent=2, ensure_ascii=False)+"\n", encoding="utf8")
    review_files(png, webp, source, neutral, wilted, pieces, textures, concealed, owners, missed, geometry)


if __name__ == "__main__":
    main()
