"""Reassign the leaf edge split from the original panicle texture."""

import json
from pathlib import Path
from runpy import run_path
from shutil import copyfile

from PIL import Image, ImageChops


SCRIPTS = Path(__file__).resolve().parent
ROOT = SCRIPTS.parent
BASE = ROOT / "public/assets/pets/sorgum/v1"
PACKAGE = BASE.with_name("v1.1")
REVIEW = ROOT / ".artifacts/pet-animation/sorgum-v1.1"
PANICLE = "panicle"
LEAF = "leaf-upper-right"
WILTED_LEAF = f"{LEAF}-wilted"
LEAF_EDGE = [(288, 184), (296, 184), (296, 211), (268, 211),
             (273, 205), (277, 198), (281, 194), (284, 189)]


def main():
    original = run_path(str(SCRIPTS / "extract-sorgum-v1.py"))
    healthy = original["read_source"]("sorgum.png", True)
    wilted = original["read_source"]("sorgum-wilted.png", True)
    sources, _, _ = original["extract"](healthy, wilted)
    textures = {entry["id"]: image for entry, image in sources}
    edge_mask = original["polygon"](LEAF_EDGE)
    fragment = original["cut"](textures[PANICLE], edge_mask)
    panicle = original["cut"](textures[PANICLE], ImageChops.invert(edge_mask))
    leaf = Image.alpha_composite(textures[LEAF], fragment)
    changed = {
        PANICLE: panicle,
        LEAF: leaf,
        WILTED_LEAF: original["tint_from_reference"](leaf, healthy, wilted),
    }

    geometry = json.loads((SCRIPTS / "sorgum-v1-layers.json").read_text(encoding="utf8"))
    decoded = []
    for entry in geometry["layers"]:
        asset = entry.get("asset")
        if asset is None:
            decoded.append((entry, None))
            continue
        target = PACKAGE / asset
        target.parent.mkdir(parents=True, exist_ok=True)
        sprite = changed.get(entry["id"])
        if sprite is None:
            copyfile(BASE / asset, target)
        else:
            x, y, right, bottom = sprite.getbbox()
            entry["bounds"] = [x, y, right - x, bottom - y]
            sprite.crop((x, y, right, bottom)).save(target, "WEBP", quality=89, method=4)
        with Image.open(target) as image:
            full = Image.new("RGBA", healthy.size)
            full.paste(image.convert("RGBA"), entry["bounds"][:2])
            decoded.append((entry, full))

    neutral = original["compose"](decoded)
    dry = original["compose"](decoded, geometry["wiltedPose"], True)
    neutral.save(PACKAGE / "preview.webp", "WEBP", quality=89, method=4)
    geometry["neutralMetrics"] = original["compare"](healthy, neutral)
    geometry["reassignedLeafEdge"] = {
        "fromLayer": PANICLE, "toLayer": LEAF, "maskPolygon": LEAF_EDGE,
        "sourceBounds": fragment.getbbox(),
    }
    joint_points = [
        ("soil-root", "stem-base", [248, 669]),
        ("stem-base", "stem-lower", [246, 591]),
        ("stem-lower", "stem-middle", [248, 495]),
        ("stem-middle", "stem-upper", [250, 400]),
        ("stem-upper", "stem-top", [251, 287]),
        ("stem-top", LEAF, [253, 288]),
        ("leaf-middle-left", "leaf-middle-left-tip", [141, 282]),
    ]
    geometry["junctions"] = [{
        "parentLayer": parent, "childLayer": child, "parentContact": point,
        "childContact": point, "maximumGapPx": 1.5, "sampleRadiusPx": 5,
    } for parent, child, point in joint_points]
    geometry["leafSpines"] = [
        {"layer": LEAF, "points": [[264, 260], [282, 215], [305, 195], [330, 182], [355, 185], [375, 196]]},
        {"layer": "leaf-middle-left", "points": [[246, 395], [225, 353], [203, 311], [183, 292], [145, 285]]},
        {"layer": "leaf-lower-middle-right", "points": [[252, 455], [276, 408], [307, 375], [357, 365], [394, 402], [411, 440]]},
    ]
    (SCRIPTS / "sorgum-v1.1-layers.json").write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf8")

    REVIEW.mkdir(parents=True, exist_ok=True)
    original["write_review"].__globals__["REVIEW"] = REVIEW
    original["write_review"](healthy, wilted, neutral, dry, decoded, geometry)
    fragment.save(REVIEW / "transferred-leaf-edge.png")


if __name__ == "__main__":
    main()
