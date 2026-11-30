"""Build local head and wing pose textures from the approved Petelur pixel cuts."""

from math import hypot
from pathlib import Path
from shutil import copyfile

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps


PACKAGES = Path(__file__).resolve().parents[1] / "public/assets/pets/petelur"
SOURCE = PACKAGES / "v1"
TARGET = PACKAGES / "v1.2"
HEAD_BOUNDS = (410, 4, 216, 161)
WING_BOUNDS = (27, 116, 410, 402)
BODY_ORIGIN = (124, 184)
RESAMPLE = Image.Resampling.LANCZOS


def sprite(name):
    return Image.open(SOURCE / "layers" / f"{name}.webp").convert("RGBA")


def save(image, name, lossless=False):
    path = TARGET / "variants" / f"{name}.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "WEBP", quality=88, method=6, lossless=lossless, exact=True)


def transparent(bounds):
    return Image.new("RGBA", bounds[2:])


def place(image, piece, scene_point, bounds):
    image.alpha_composite(piece, (round(scene_point[0] - bounds[0]), round(scene_point[1] - bounds[1])))


def silhouette(size, points, feather=.55):
    scale = 3
    mask = Image.new("L", tuple(dimension * scale for dimension in size))
    ImageDraw.Draw(mask).polygon([(x * scale, y * scale) for x, y in points], fill=255)
    return mask.resize(size, RESAMPLE).filter(ImageFilter.GaussianBlur(feather))


def masked(image, mask):
    piece = image.copy()
    piece.putalpha(ImageChops.multiply(piece.getchannel("A"), mask))
    return piece


def light_balance(image, spread=8):
    """Keep reversed facial planes lit from the same upper-right direction."""
    bands = image.split()
    values = [round(spread * (x / max(1, image.width - 1) - .45)) for x in range(image.width)]
    ramp = Image.new("L", (image.width, 1))
    ramp.putdata([128 + value for value in values])
    ramp = ramp.resize(image.size)
    return Image.merge("RGBA", tuple(ImageChops.add(band, ramp, offset=-128) for band in bands[:3]) + (bands[3],))


def right_quarter(head):
    projected = head.resize((106, 150), RESAMPLE)
    canvas = transparent(HEAD_BOUNDS)
    place(canvas, projected, (489, 7), HEAD_BOUNDS)
    return canvas


def left_profile(head, lid=None, quarter=False):
    side = head.copy()
    if lid:
        side.alpha_composite(sprite(f"eye-{lid}"), (523 - 485, 60 - 4))
    face = light_balance(ImageOps.mirror(side))
    if quarter:
        face = face.resize((105, 148), RESAMPLE)
    canvas = transparent(HEAD_BOUNDS)
    place(canvas, face, (459, 9) if quarter else (431, 6), HEAD_BOUNDS)
    return canvas


def frontal(head, lid=None):
    canvas = transparent(HEAD_BOUNDS)
    face = head.copy()
    if lid:
        face.alpha_composite(sprite(f"eye-{lid}"), (523 - 485, 60 - 4))

    # Mirror the cheek across the beak plane. Retain the original near-profile eye texture.
    cheek = face.crop((33, 52, 79, 140)).resize((43, 87), RESAMPLE)
    cheek = cheek.convert("RGB").convert("RGBA")
    cheeks = Image.new("RGBA", (86, 87))
    cheeks.alpha_composite(cheek, (43, 0))
    cheeks.alpha_composite(ImageOps.mirror(cheek), (0, 0))
    cheek_mask = silhouette(cheeks.size, [(42, 1), (59, 3), (71, 12), (81, 27),
        (83, 44), (78, 60), (69, 72), (57, 81), (47, 85), (36, 84), (24, 78),
        (13, 67), (6, 54), (3, 41), (5, 26), (14, 12), (29, 4)])
    place(canvas, masked(light_balance(cheeks, 10), cheek_mask), (479, 56), HEAD_BOUNDS)

    # Foreshorten the comb and beak as separate planes during the facing-camera pose.
    comb = head.crop((26, 0, 117, 57))
    comb = masked(comb, silhouette(comb.size, [(0, 0), (90, 0), (90, 55),
        (78, 56), (70, 53), (59, 47), (43, 45), (31, 43), (18, 43), (0, 43)]))
    place(canvas, comb.resize((32, 65), RESAMPLE), (511, 10), HEAD_BOUNDS)

    beak_copper = head.crop((84, 93, 112, 110)).convert("RGB").resize((30, 31), RESAMPLE).convert("RGBA")
    beak = masked(beak_copper, silhouette(beak_copper.size, [(5, 2), (14, 0), (24, 3),
        (28, 11), (24, 19), (17, 28), (14, 30), (10, 26), (4, 19), (1, 11)]))
    place(canvas, beak, (509, 89), HEAD_BOUNDS)
    return canvas


def head_variants():
    head = sprite("head")
    right = transparent(HEAD_BOUNDS)
    place(right, head, (485, 4), HEAD_BOUNDS)
    save(right, "head-right", lossless=True)
    save(right_quarter(head), "head-right-quarter")
    save(frontal(head), "head-transition")
    save(frontal(head, "closed"), "head-transition-closed")
    save(left_profile(head, quarter=True), "head-left-quarter")
    save(left_profile(head), "head-left")
    for lid in ("half", "closed"):
        save(left_profile(head, lid), f"head-left-{lid}")


def wing_feather(source, index):
    # Cut along visible vane grain in the light primary band of the approved wing.
    swatch = source.crop((13 + 7 * index, 103 - 5 * index, 126 + 7 * index, 138 - 3 * index))
    swatch = swatch.convert("RGB").convert("RGBA")
    w, h = swatch.size
    return masked(swatch, silhouette(swatch.size, [(w - 1, h * .39), (w * .80, h * .22),
        (w * .47, h * .10), (w * .21, h * .12), (w * .08, h * .23), (w * .025, h * .39),
        (0, h * .54), (w * .025, h * .74), (w * .10, h * .86), (w * .24, h * .94),
        (w * .50, h * .89), (w * .78, h * .67), (w - 1, h * .54)]))


def wing_segment(source, start, tip, across, bounds):
    """Project a real feather strip between its attachment and tip."""
    dx, dy = start[0] - tip[0], start[1] - tip[1]
    length = hypot(dx, dy)
    ax, ay = dx / source.width, dy / source.width
    bx, by = -dy / length * across / source.height, dx / length * across / source.height
    origin = (tip[0] - bx * source.height / 2, tip[1] - by * source.height / 2)
    determinant = ax * by - ay * bx
    a, b, d, e = by / determinant, -bx / determinant, -ay / determinant, ax / determinant
    x, y = bounds[0] - origin[0], bounds[1] - origin[1]
    return source.transform(bounds[2:], Image.Transform.AFFINE,
                            (a, b, a * x + b * y, d, e, d * x + e * y), Image.Resampling.BICUBIC)


def wing_pose(source, tips, upper_angle, upper_offset):
    canvas = transparent(WING_BOUNDS)
    # Long primaries attach beneath the coverts and fan toward the wingtip.
    for index, tip in reversed(list(enumerate(tips))):
        root = (295 + index * 7, 269 + index * 5)
        canvas.alpha_composite(wing_segment(wing_feather(source, index), root, tip, 31 + 2 * index, WING_BOUNDS))

    coverts = source.copy()
    w, h = coverts.size
    blend = Image.new("L", (w, 1))
    blend.putdata([round(255 * min(1, max(0, (x - 67) / 69))) for x in range(w)])
    coverts = masked(coverts, blend.resize((w, h)))
    layer = transparent(WING_BOUNDS)
    place(layer, coverts, (158 + upper_offset[0], 235 + upper_offset[1]), WING_BOUNDS)
    canvas.alpha_composite(layer.rotate(upper_angle, Image.Resampling.BICUBIC,
                                        center=(347 - WING_BOUNDS[0], 257 - WING_BOUNDS[1])))
    return canvas


def wing_variants():
    wing = sprite("wing-near")
    folded = transparent(WING_BOUNDS)
    place(folded, wing, (158, 235), WING_BOUNDS)
    save(folded, "wing-folded", lossless=True)
    poses = {
        "wing-partial": ([(126, 257), (121, 282), (132, 307), (149, 328), (174, 349), (199, 369)], -15, (3, 0)),
        "wing-extended": ([(62, 153), (49, 177), (50, 210), (64, 242), (95, 272), (132, 303)], -28, (3, 0)),
        "wing-downstroke": ([(102, 454), (120, 478), (147, 493), (179, 497), (216, 484), (253, 458)], 22, (3, 1)),
        "wing-settle": ([(143, 333), (150, 357), (171, 372), (194, 380), (223, 385), (250, 380)], 4, (0, 1)),
    }
    for name, (tips, angle, offset) in poses.items():
        save(wing_pose(wing, tips, angle, offset), name)

    body = sprite("body")
    tone = body.convert("RGB")
    donor = tone.crop((206, 139, 420, 293)).resize((293, 181), RESAMPLE)
    replaced = tone.copy()
    replaced.paste(donor, (22, 40))
    origin = (158 - BODY_ORIGIN[0], 235 - BODY_ORIGIN[1])
    covered = Image.new("L", body.size)
    covered.paste(wing.getchannel("A"), origin)
    covered = covered.filter(ImageFilter.MaxFilter(21)).filter(ImageFilter.GaussianBlur(7))
    repaired = Image.composite(replaced, tone, covered).convert("RGBA")
    repaired.putalpha(body.getchannel("A"))
    save(repaired, "body-wing-open")


if __name__ == "__main__":
    TARGET.mkdir(parents=True, exist_ok=True)
    copyfile(SOURCE / "preview.webp", TARGET / "preview.webp")
    head_variants()
    wing_variants()
