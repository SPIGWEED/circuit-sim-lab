from pathlib import Path

from PIL import Image, ImageDraw


out = Path(__file__).resolve().parent / "assets"
out.mkdir(exist_ok=True)
scale = 4
size = 256
image = Image.new("RGBA", (size * scale, size * scale), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)


def box(values):
    return tuple(round(value * scale) for value in values)


draw.rounded_rectangle(box((8, 8, 248, 248)), radius=56 * scale, fill="#2563eb")
draw.rounded_rectangle(box((18, 18, 238, 238)), radius=47 * scale, outline="#60a5fa", width=3 * scale)
white = "#ffffff"
draw.line(box((44, 128, 86, 128)), fill=white, width=12 * scale)
draw.line(box((170, 128, 212, 128)), fill=white, width=12 * scale)
points = [(86, 128), (98, 128), (106, 92), (122, 164), (138, 92), (154, 164), (162, 128), (170, 128)]
draw.line([(x * scale, y * scale) for x, y in points], fill=white, width=10 * scale, joint="curve")
for x in (44, 212):
    draw.ellipse(box((x - 13, 115, x + 13, 141)), fill=white)
    draw.ellipse(box((x - 5, 123, x + 5, 133)), fill="#2563eb")

image = image.resize((size, size), Image.Resampling.LANCZOS)
image.save(out / "icon.png")
image.save(out / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
