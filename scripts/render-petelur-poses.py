"""Render review stills and a feeding GIF from the shipped manifest and textures."""

from functools import lru_cache
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "public/assets/pets/petelur/v1"
REVIEW = ROOT / ".artifacts/pet-animation/petelur-v1"
DEFAULTS = {"x": 0, "y": 0, "rotation": 0, "scaleX": 1, "scaleY": 1, "opacity": 1, "variant": "default"}
POSES = {
    "feed": [280, 565, 790, 1610],
    "drink": [375, 902, 1250, 1690],
    "petting": [250, 455, 870, 1350],
    "wing-flap": [290, 600, 732, 1120],
    "small-step": [360, 620, 840, 1550],
    "needs-care": [0, 3510, 3920, 4370],
    "rest": [0, 1000, 3100, 4700],
}


def easing(t, kind):
    if kind == "linear":
        return t
    if kind == "in":
        return t * t
    if kind == "out":
        return t * (2 - t)
    return t * t * (3 - 2 * t)


def sample(frames, key, default, time):
    previous = default
    last_time = 0
    for frame in frames:
        if key not in frame:
            continue
        if frame["at"] > time:
            if key != "variant":
                t = (time - last_time) / (frame["at"] - last_time)
                return previous + (frame[key] - previous) * easing(t, frame.get("ease"))
            break
        last_time = frame["at"]
        previous = frame[key]
    return previous


def transform(layer, pose):
    x, y = layer["pivot"]
    angle = math.radians(pose["rotation"])
    co, si = math.cos(angle), math.sin(angle)
    a, b = co * pose["scaleX"], si * pose["scaleX"]
    c, d = -si * pose["scaleY"], co * pose["scaleY"]
    return a, b, c, d, x + pose["x"] - a * x - c * y, y + pose["y"] - b * x - d * y


def multiply(left, right):
    a, b, c, d, e, f = left
    x, y, u, v, s, t = right
    return a * x + c * y, b * x + d * y, a * u + c * v, b * u + d * v, a * s + c * t + e, b * s + d * t + f


def image_coefficients(matrix, x, y, scale):
    a, b, c, d, e, f = matrix
    determinant = a * d - c * b
    u, v, s, t = d / determinant, -c / determinant, -b / determinant, a / determinant
    return u / scale, v / scale, -u * e - v * f - x, s / scale, t / scale, -s * e - t * f - y


@lru_cache(maxsize=24)
def texture(asset):
    return Image.open(PACKAGE / asset).convert("RGBA")


def render(manifest, clip_id, time, scale):
    canvas = manifest["canvas"]
    size = (round(canvas["width"] * scale), round(canvas["height"] * scale))
    tracks = manifest["clips"][clip_id]["tracks"]
    layers = {layer["id"]: layer for layer in manifest["layers"]}
    poses = {key: {prop: sample(tracks.get(key, []), prop, layer.get("defaults", {}).get(prop, fallback), time)
                   for prop, fallback in DEFAULTS.items()} for key, layer in layers.items()}

    @lru_cache(maxsize=None)
    def global_pose(layer_id):
        layer, pose = layers[layer_id], poses[layer_id]
        matrix, opacity = transform(layer, pose), pose["opacity"]
        if layer.get("parent"):
            parent_matrix, parent_opacity = global_pose(layer["parent"])
            return multiply(parent_matrix, matrix), parent_opacity * opacity
        return matrix, opacity

    output = Image.new("RGBA", size, "#f4efe1")
    for layer in sorted(layers.values(), key=lambda item: item["zIndex"]):
        key = layer["id"]
        matrix, opacity = global_pose(key)
        if "asset" not in layer or opacity <= 0:
            continue
        asset = layer.get("variants", {}).get(poses[key]["variant"], layer["asset"])
        coefficients = image_coefficients(matrix, *layer["bounds"][:2], scale)
        image = texture(asset).transform(size, Image.Transform.AFFINE, coefficients, Image.Resampling.BICUBIC)
        if opacity < 1:
            image.putalpha(image.getchannel("A").point(lambda alpha: round(alpha * opacity)))
        output.alpha_composite(image)
    return output


def main():
    REVIEW.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((PACKAGE / "manifest.json").read_text(encoding="utf-8"))
    width, height = 288, 263
    sheet = Image.new("RGB", (width * 4, (height + 24) * len(POSES)), "#f4efe1")
    labels = ImageDraw.Draw(sheet)
    for row, (clip, times) in enumerate(POSES.items()):
        for column, time in enumerate(times):
            x, y = column * width, row * (height + 24)
            sheet.paste(render(manifest, clip, time, .375), (x, y + 24))
            labels.text((x + 8, y + 7), f"{clip} · {time} ms", fill="#3b2817")
    sheet.save(REVIEW / "animation-key-poses.jpg", quality=91)

    frames = [render(manifest, "feed", time, .42).convert("RGB") for time in range(0, 2501, 62)]
    frames[0].save(REVIEW / "feeding-review.gif", save_all=True, append_images=frames[1:], duration=62, loop=0)


if __name__ == "__main__":
    main()
