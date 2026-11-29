"""Rebuild the laying-hen sprite cuts and review images with Pillow 11+.

The tracings, crop offsets and pivots use a 768 by 702 source-aligned scene.
No downloaded artwork or network calls are needed.
"""

import hashlib
from io import BytesIO
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps, ImageStat


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/assets/generated"
PACKAGE = ROOT / "public/assets/pets/petelur/v1"
REVIEW = ROOT / ".artifacts/pet-animation/petelur-v1"
SCENE = (768, 702)
RESAMPLE = Image.Resampling.LANCZOS
COLORS = ("#b66033", "#527844", "#b74e58", "#466b8a", "#956209", "#756a8f")

TAIL = [(26, 36), (283, 39), (307, 137), (294, 202), (292, 228), (276, 253),
        (245, 290), (206, 330), (164, 363), (119, 393), (38, 400)]
TAIL_EXPOSED = [(18, 28), (325, 28), (270, 128), (247, 184), (253, 203),
                (247, 219), (231, 241), (208, 255), (177, 278), (163, 307),
                (154, 330), (139, 351), (113, 369), (36, 369)]
HEAD = [(500, -12), (644, -12), (646, 127), (574, 135), (565, 155), (550, 153),
        (532, 151), (516, 145), (504, 135), (495, 121), (489, 106), (488, 88),
        (492, 72), (505, 55), (496, 37)]
NECK = [(382, 191), (419, 135), (445, 47), (466, 58), (505, 42), (562, 84),
        (574, 145), (585, 196), (607, 251), (604, 282), (556, 274), (524, 286),
        (468, 268), (422, 244), (384, 246), (371, 221)]
NECK_EXPOSED = [(353, -12), (641, -12), (645, 184), (603, 221), (585, 241),
                (570, 245), (556, 241), (538, 248), (522, 249), (502, 257),
                (485, 263), (468, 260), (448, 250), (431, 240), (413, 228),
                (397, 219), (382, 211), (368, 214), (353, 211)]
# This dorsal edge is traced back from the 72-degree forward reach in scene space.
NECK_FLEX = [(552, 41), (581, 38), (621, 101), (623, 293), (584, 332), (456, 312),
             (456, 294), (458, 270), (454, 259), (450, 244), (449, 236), (452, 225),
             (459, 208), (475, 183), (492, 161), (508, 139), (527, 112), (551, 72)]
SHOULDER = [(356, 215), (378, 211), (400, 212), (423, 215), (443, 215), (463, 212),
            (484, 211), (506, 216), (531, 225), (553, 238), (565, 253), (560, 278),
            (496, 299), (427, 285), (378, 263), (355, 236)]
WING = [(161, 374), (162, 355), (172, 334), (190, 311), (213, 292), (241, 279),
        (273, 261), (302, 245), (333, 238), (361, 238), (386, 246), (410, 258),
        (429, 278), (427, 301), (407, 327), (379, 347), (350, 361), (326, 369),
        (299, 373), (261, 376), (223, 377), (192, 377)]
THIGH_NEAR = [(219, 489), (254, 476), (301, 488), (334, 500), (321, 512),
              (296, 518), (281, 524), (275, 532), (270, 540), (259, 540),
              (249, 535), (245, 524), (236, 515)]
THIGH_FAR = [(311, 496), (339, 472), (384, 474), (417, 491), (401, 510),
             (384, 526), (374, 532), (364, 539), (356, 542), (343, 539),
             (335, 533), (328, 521)]
THIGHS_EXPOSED = [(210, 554), (218, 516), (240, 508), (261, 514), (277, 513),
                  (290, 516), (305, 511), (323, 507), (336, 500), (350, 505),
                  (375, 504), (410, 497), (432, 519), (422, 561)]
SHANK_NEAR = [(250, 523), (277, 526), (274, 541), (268, 559), (261, 576),
              (255, 595), (253, 615), (251, 626), (228, 631), (223, 617),
              (229, 600), (232, 581), (239, 560), (242, 544)]
SHANK_FAR = [(335, 523), (365, 525), (363, 542), (366, 563), (370, 584),
             (379, 599), (392, 615), (385, 628), (351, 623), (350, 608),
             (348, 591), (345, 570), (339, 551)]
FOOT_NEAR = [(226, 600), (249, 597), (253, 612), (264, 619), (290, 623),
             (302, 628), (296, 634), (268, 631), (257, 630), (267, 638),
             (291, 644), (308, 650), (319, 664), (308, 662), (290, 656),
             (263, 653), (243, 645), (241, 655), (238, 669), (234, 673),
             (230, 665), (230, 653), (228, 642), (220, 640), (210, 646),
             (199, 652), (201, 645), (208, 635), (219, 625), (222, 614)]
FOOT_FAR = [(348, 597), (378, 590), (380, 603), (390, 609), (408, 615),
            (427, 618), (444, 622), (445, 626), (439, 629), (428, 627),
            (413, 624), (418, 628), (428, 633), (432, 637), (428, 640),
            (419, 639), (409, 636), (398, 634), (388, 628), (389, 634),
            (394, 640), (394, 645), (390, 647), (382, 643), (375, 639),
            (368, 633), (359, 627), (352, 624), (343, 626), (332, 628),
            (326, 629), (326, 625), (332, 619), (344, 613)]
EGGS = [(443, 533), (638, 515), (654, 604), (620, 641), (598, 645), (576, 650),
        (547, 657), (526, 663), (498, 668), (475, 662), (455, 651), (445, 632),
        (441, 606), (444, 586), (457, 566)]
BEAK = [(556, 96), (570, 97), (587, 101), (604, 105), (612, 109), (616, 117),
        (604, 114), (590, 109), (575, 106), (565, 104), (557, 102)]


def mask(points, feather=0):
    factor = 3
    image = Image.new("L", (SCENE[0] * factor, SCENE[1] * factor))
    ImageDraw.Draw(image).polygon([(x * factor, y * factor) for x, y in points], fill=255)
    image = image.resize(SCENE, RESAMPLE)
    return image.filter(ImageFilter.GaussianBlur(feather)) if feather else image


def union(*masks):
    result = masks[0]
    for item in masks[1:]:
        result = ImageChops.lighter(result, item)
    return result


def outside(selection):
    return ImageOps.invert(selection)


def cut(image, selection):
    part = image.copy()
    part.putalpha(ImageChops.multiply(image.getchannel("A"), selection))
    return part


def inside(selection, pixels=5, feather=1.25):
    return selection.filter(ImageFilter.MinFilter(pixels)).filter(ImageFilter.GaussianBlur(feather))


def patch(image, source, patch_from, patch_to, selection):
    width = patch_to[2] - patch_to[0]
    height = patch_to[3] - patch_to[1]
    patch_image = source.crop(patch_from).convert("RGB").resize((width, height), RESAMPLE)
    surface = image.convert("RGB")
    cloned = surface.copy()
    cloned.paste(patch_image, patch_to[:2])
    result = Image.composite(cloned, surface, selection).convert("RGBA")
    result.putalpha(image.getchannel("A"))
    return result


def small_variants(source, eye_selection):
    variants = {}
    # Match the surrounding copper eyelid with nearby texture from the same face.
    lid_area = mask([(535, 69), (541, 66), (549, 67), (555, 73), (555, 79),
                     (551, 85), (542, 87), (535, 84), (531, 78), (533, 73)], 1.15)
    lid = patch(source, source, (521, 86, 550, 104), (527, 62, 561, 91), lid_area)
    for name, height in (("half", 76), ("closed", 85)):
        blink = mask([(527, 61), (560, 61), (560, height + 1), (552, height - 1),
                      (546, height + 1), (538, height + 3), (529, height)], 0.65)
        image = Image.composite(lid, source, blink)
        if name == "closed":
            stroke = Image.new("RGBA", SCENE)
            draw = ImageDraw.Draw(stroke)
            draw.line([(533, 79), (537, 82), (543, 83), (548, 81), (553, 77)],
                      fill=(91, 37, 20, 168), width=2, joint="curve")
            image.alpha_composite(stroke.filter(ImageFilter.GaussianBlur(0.6)))
        variants[name] = cut(image, eye_selection)
    return variants


def feeder(kind):
    """Draw a lightly shaded raised coop cup at the beak's reachable height."""
    factor = 3
    image = Image.new("RGBA", (SCENE[0] * factor, SCENE[1] * factor))
    draw = ImageDraw.Draw(image)
    enamel = kind == "water"
    outer = (74, 96, 90) if enamel else (134, 76, 43)
    light = (177, 197, 174) if enamel else (225, 154, 91)
    dark = (50, 70, 64) if enamel else (103, 57, 30)

    def ellipse(box, fill):
        draw.ellipse(tuple(value * factor for value in box), fill=fill)

    def polygon(points, fill):
        draw.polygon([(x * factor, y * factor) for x, y in points], fill=fill)

    # The slim wood bracket ends at floor level and keeps the cup above the eggs.
    polygon([(657, 351), (669, 348), (666, 635), (656, 638)], (122, 87, 51, 255))
    polygon([(657, 352), (661, 353), (661, 634), (656, 638)], (170, 130, 78, 255))
    polygon([(623, 370), (656, 366), (661, 375), (635, 379)], (134, 97, 58, 255))
    ellipse((656, 370, 660, 375), (83, 65, 53, 255))
    ellipse((593, 313, 668, 349), outer)
    polygon([(593, 330), (668, 330), (663, 351), (649, 366), (612, 366), (599, 352)], outer)
    ellipse((603, 341, 660, 370), dark)
    polygon([(597, 333), (663, 333), (655, 351), (644, 361), (616, 361), (603, 352)], outer)
    for y in range(339, 357):
        shade = 1 - (y - 339) * 0.014
        hue = tuple(round(value * shade) for value in outer)
        x = round(600 + (y - 339) * 0.32)
        polygon([(x, y), (662 - (x - 600), y), (662 - (x - 600), y + 1), (x, y + 1)], hue)
    ellipse((594, 312, 667, 347), light)
    ellipse((598, 316, 663, 344), dark)
    if enamel:
        ellipse((600, 321, 661, 343), (118, 157, 159))
        ellipse((605, 323, 654, 338), (137, 177, 182))
        ellipse((611, 325, 632, 327), (186, 214, 208))
        ellipse((635, 334, 648, 335), (162, 197, 191))
    else:
        ellipse((600, 321, 661, 343), (157, 108, 49))
        grain_colors = ((230, 186, 99), (191, 142, 64), (244, 205, 129), (218, 164, 71))
        for index in range(84):
            x = 602 + (index * 17) % 57
            y = 320 + (index * 13) % 22
            if ((x - 630) / 29) ** 2 + ((y - 331) / 10) ** 2 < 0.92:
                ellipse((x, y, x + 3, y + 2), grain_colors[index % len(grain_colors)])
    return image.resize(SCENE, RESAMPLE)


def build(source):
    alpha = source.getchannel("A").point(lambda value: max(0, min(255, round((value - 3) * 255 / 249))))
    clean = source.copy()
    clean.putalpha(alpha)

    tail = mask(TAIL)
    tail_exposed = mask(TAIL_EXPOSED, 0.7)
    neck = mask(NECK)
    neck_exposed = mask(NECK_EXPOSED, 0.8)
    head = mask(HEAD, 0.65)
    wing = mask(WING, 0.65)
    thighs = mask(THIGHS_EXPOSED, 0.8)
    thigh_near, thigh_far = mask(THIGH_NEAR, 0.8), mask(THIGH_FAR, 0.8)
    shank_near, shank_far = mask(SHANK_NEAR, 0.65), mask(SHANK_FAR, 0.65)
    foot_near, foot_far = mask(FOOT_NEAR, 0.65), mask(FOOT_FAR, 0.65)
    eggs = mask(EGGS, 0.6)
    beak = mask(BEAK, 0.45)
    eye = mask([(528, 67), (537, 63), (549, 63), (557, 67), (560, 77),
                (556, 86), (548, 91), (538, 91), (530, 87), (526, 79)], 0.9)

    upper = mask([(19, 0), (680, 0), (676, 476), (467, 526), (400, 540), (214, 550), (18, 525)])
    body_outline = ImageChops.multiply(upper, outside(union(tail_exposed, neck_exposed, thighs)))
    body = patch(clean, clean, (220, 378, 503, 480), (145, 224, 446, 391), inside(wing, 5, 2))
    neck_back = patch(clean, clean, (461, 110, 513, 191), (473, 40, 575, 159), inside(head, 7, 2))
    # Throat contour stays source-shaped near the head, and tucks beneath the breast.
    neck_outline = ImageChops.multiply(neck, outside(ImageChops.multiply(head, outside(mask(
        [(480, 51), (513, 50), (526, 72), (535, 101), (541, 124), (550, 148),
         (572, 151), (594, 176), (488, 173), (476, 108)], 1.2)))))
    shoulder = Image.new("RGBA", SCENE)
    feather_patch = clean.crop((318, 217, 515, 297)).resize((234, 115), RESAMPLE)
    shoulder.paste(feather_patch, (342, 200))
    shoulder.putalpha(mask(SHOULDER, 1.55))

    ground = mask([(97, 529), (195, 555), (219, 550), (224, 588), (241, 588),
                   (264, 585), (276, 567), (325, 567), (343, 585), (386, 588),
                   (434, 567), (461, 548), (495, 530), (629, 516), (733, 545),
                   (735, 702), (98, 702)])
    near_floor = inside(union(foot_near, shank_near), 5, 0.65)
    far_floor = inside(union(foot_far, shank_far), 5, 0.65)
    straw_surface = patch(clean, clean, (270, 599, 343, 663), (194, 582, 322, 675), near_floor)
    straw_surface = patch(straw_surface, clean, (283, 599, 327, 646), (316, 582, 445, 665), far_floor)
    # Fill the two narrow vertical pockets between straw strands using nearby straw alpha.
    straw_alpha = clean.getchannel("A")
    replacement_alpha = Image.new("L", SCENE)
    replacement_alpha.paste(straw_alpha.crop((284, 568, 340, 670)).resize((91, 97), RESAMPLE), (218, 573))
    replacement_alpha.paste(straw_alpha.crop((279, 568, 325, 653)).resize((88, 88), RESAMPLE), (342, 575))
    hide_legs = ImageChops.multiply(union(near_floor, far_floor),
                                    mask([(178, 570), (444, 570), (446, 677), (178, 677)]))
    straw_surface.putalpha(Image.composite(replacement_alpha, straw_alpha, hide_legs))
    ground_only = ImageChops.multiply(ground, outside(eggs))

    shadow = Image.new("L", SCENE)
    ImageDraw.Draw(shadow).ellipse((181, 635, 673, 680), fill=33)
    shade = Image.new("RGBA", SCENE, (71, 52, 26))
    shade.putalpha(shadow.filter(ImageFilter.GaussianBlur(12)))

    layers = []

    def layer(id, parent, pivot, z_index, image=None, variants=None, hidden=False):
        model = {"id": id, "parent": parent, "pivot": pivot, "zIndex": z_index}
        if hidden:
            model["defaults"] = {"opacity": 0}
        if image is not None:
            folder = "props" if id in ("feed-prop", "water-prop") else "layers"
            asset = f"{folder}/{id}.webp"
            bounds = image.getbbox()
            left, top, right, bottom = bounds
            model.update(asset=asset, bounds=[left, top, right - left, bottom - top])
            save_webp(image.crop(bounds), PACKAGE / asset)
            if variants:
                model["variants"] = {"open": asset}
                for name, variant in variants.items():
                    path = f"{folder}/{id}-{name}.webp"
                    model["variants"][name] = path
                    save_webp(variant.crop(bounds), PACKAGE / path)
        layers.append(model)

    layer("ground-shadow", None, [419, 654], 0, shade)
    layer("straw", None, [417, 648], 1, cut(straw_surface, ground_only))
    layer("eggs", None, [524, 621], 2, cut(clean, eggs))
    layer("torso", None, [337, 485], 3)
    layer("tail", "body", [207, 249], 10, cut(clean, tail))
    layer("foot-far", "shank-far", [371, 614], 20, cut(clean, foot_far))
    layer("shank-far", "thigh-far", [350, 537], 21, cut(clean, shank_far))
    layer("thigh-far", "torso", [355, 487], 22, cut(clean, thigh_far))
    layer("foot-near", "shank-near", [241, 619], 23, cut(clean, foot_near))
    layer("shank-near", "thigh-near", [262, 535], 24, cut(clean, shank_near))
    layer("thigh-near", "torso", [261, 485], 25, cut(clean, thigh_near))
    layer("shoulder", "body", [481, 226], 26, shoulder)
    layer("neck", "body", [480, 228], 27)
    layer("neck-flex", "neck", [480, 228], 28,
          cut(neck_back, ImageChops.multiply(neck_outline, mask(NECK_FLEX, 1.15))), hidden=True)
    layer("neck-upright", "neck", [519, 110], 29, cut(neck_back, neck_outline))
    layer("body", "torso", [337, 485], 30, cut(body, body_outline))
    layer("wing-near", "body", [347, 257], 34, cut(clean, wing))
    layer("head", "neck", [513, 110], 40, cut(clean, head))
    layer("beak-lower", "head", [566, 97], 42, cut(clean, beak))
    layer("eye", "head", [544, 77], 43, cut(clean, eye), small_variants(clean, eye))
    layer("feed-prop", None, [631, 329], 50, feeder("feed"), hidden=True)
    layer("water-prop", None, [631, 329], 51, feeder("water"), hidden=True)
    return layers


def save_webp(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    encoded = BytesIO()
    image.save(encoded, format="WEBP", quality=90, method=4, exact=True)
    path.write_bytes(encoded.getvalue())


def background(size):
    return Image.new("RGBA", size, (244, 239, 225, 255))


def review(source, layers):
    visible = [layer for layer in layers if "asset" in layer and not layer.get("defaults")]
    neutral = Image.new("RGBA", SCENE)
    for layer in visible:
        image = Image.open(PACKAGE / layer["asset"]).convert("RGBA")
        neutral.alpha_composite(image, tuple(layer["bounds"][:2]))
    save_webp(neutral, PACKAGE / "preview.webp")
    neutral.save(REVIEW / "reconstructed-neutral.png")

    comparison = background((2 * SCENE[0], SCENE[1] + 27))
    comparison.alpha_composite(source, (0, 27))
    comparison.alpha_composite(neutral, (SCENE[0], 27))
    labels = ImageDraw.Draw(comparison)
    labels.text((18, 8), "Original PNG at scene size", fill="#3b2817")
    labels.text((SCENE[0] + 18, 8), "Composite of production WebP layers", fill="#3b2817")
    comparison.convert("RGB").save(REVIEW / "comparison.jpg", quality=94)

    tiles = [layer for layer in layers if "asset" in layer]
    sheet = background((4 * 214, ((len(tiles) + 3) // 4) * 205))
    labels = ImageDraw.Draw(sheet)
    segmentation = background(SCENE)
    segmentation.alpha_composite(neutral)
    pivots = segmentation.copy()
    lines = ImageDraw.Draw(pivots)
    by_id = {layer["id"]: layer for layer in layers}
    for index, layer in enumerate(tiles):
        image = Image.open(PACKAGE / layer["asset"]).convert("RGBA")
        thumbnail = image.copy()
        thumbnail.thumbnail((192, 173), RESAMPLE)
        x = (index % 4) * 214
        y = (index // 4) * 205
        sheet.alpha_composite(thumbnail, (x + (214 - thumbnail.width) // 2, y + 8 + (173 - thumbnail.height) // 2))
        labels.text((x + 12, y + 186), f'{layer["id"]}  {image.width} x {image.height}', fill="#3b2817")
        if layer in visible and layer["id"] not in ("ground-shadow", "straw", "eggs"):
            color = Image.new("RGBA", image.size, COLORS[index % len(COLORS)])
            color.putalpha(image.getchannel("A").point(lambda value: round(value * 0.38)))
            segmentation.alpha_composite(color, tuple(layer["bounds"][:2]))
        parent = by_id.get(layer["parent"])
        a, b = layer["pivot"]
        if parent:
            lines.line([tuple(parent["pivot"]), (a, b)], fill="#147a62", width=2)
        lines.ellipse((a - 4, b - 4, a + 4, b + 4), fill="#fff6d2", outline="#075640", width=2)
        lines.text((a + 6, b - 6), layer["id"], fill="#112f24", stroke_width=1, stroke_fill="#fff6d2")
    sheet.convert("RGB").save(REVIEW / "layer-contact-sheet.jpg", quality=93)
    segmentation.convert("RGB").save(REVIEW / "segmentation-map.png")
    pivots.convert("RGB").save(REVIEW / "pivot-map.png")

    exploded = background((1040, 970))
    for layer in visible:
        x, y = layer["bounds"][:2]
        a, b = layer["pivot"]
        offset = (round(95 + (a - 370) * 0.23), round(90 + (b - 335) * 0.27))
        exploded.alpha_composite(Image.open(PACKAGE / layer["asset"]).convert("RGBA"), (x + offset[0], y + offset[1]))
    exploded.convert("RGB").save(REVIEW / "exploded-layers.jpg", quality=94)

    src_silhouette = source.getchannel("A").point(lambda value: 255 if value >= 128 else 0)
    rig_silhouette = neutral.getchannel("A").point(lambda value: 255 if value >= 128 else 0)
    source_flat, rig_flat = background(SCENE), background(SCENE)
    source_flat.alpha_composite(source)
    rig_flat.alpha_composite(neutral)
    return {
        "scenePixels": SCENE,
        "silhouetteIntersectionOverUnion": round(ImageChops.darker(src_silhouette, rig_silhouette).histogram()[255]
                                                 / union(src_silhouette, rig_silhouette).histogram()[255], 6),
        "foregroundRgbMeanAbsoluteDifference": [round(value, 3) for value in ImageStat.Stat(
            ImageChops.difference(source_flat.convert("RGB"), rig_flat.convert("RGB")), src_silhouette).mean],
        "imageBytes": {file.relative_to(PACKAGE).as_posix(): file.stat().st_size for file in sorted(PACKAGE.rglob("*.webp"))},
    }


def main():
    REVIEW.mkdir(parents=True, exist_ok=True)
    images = {}
    for extension in ("png", "webp"):
        path = SOURCE / f"ayam-petelur.{extension}"
        image = Image.open(path).convert("RGBA")
        alpha = image.getchannel("A")
        images[extension] = {
            "dimensions": image.size,
            "fileBytes": path.stat().st_size,
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            "alphaBounds": alpha.getbbox(),
            "alpha128Bounds": alpha.point(lambda value: 255 if value >= 128 else 0).getbbox(),
        }
    source = Image.open(SOURCE / "ayam-petelur.png").convert("RGBA").resize(SCENE, RESAMPLE)
    layers = build(source)
    geometry = {"canvas": {"width": SCENE[0], "height": SCENE[1]}, "layers": layers}
    (REVIEW / "geometry.json").write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf-8")
    stats = review(source, layers)
    stats["sourceFiles"] = images
    stats["imagePackageBytes"] = sum(stats["imageBytes"].values())
    (REVIEW / "asset-size-report.json").write_text(json.dumps(stats, indent=2) + "\n", encoding="utf-8")
    print(f'{len(layers)} rig nodes, {stats["imagePackageBytes"]:,} raster asset bytes')


if __name__ == "__main__":
    main()
