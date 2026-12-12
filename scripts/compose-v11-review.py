"""Arrange unretouched production-render images for an honest V10/V11 comparison."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import argparse

parser = argparse.ArgumentParser(description='Compose existing V10/V11 portrait renders without retouching.')
parser.add_argument('--font-regular', help='Path to a font with Simplified Chinese glyphs (TTF/OTF/TTC).')
parser.add_argument('--font-bold', help='Optional bold Chinese font; defaults to the regular face if unavailable.')
parser.add_argument('--out', help='Optional output PNG path.')
args = parser.parse_args()

root = Path(__file__).resolve().parent.parent
portraits = root / 'validation-v11/portraits'
def find_font(explicit, candidates):
    if explicit:
        candidate = Path(explicit).expanduser()
        if not candidate.is_file():
            parser.error('Font not found: ' + str(candidate))
        return str(candidate)
    return next((str(Path(p).expanduser()) for p in candidates if Path(p).expanduser().is_file()), None)

regular = find_font(args.font_regular, [
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    '/System/Library/Fonts/PingFang.ttc',
    'C:/Windows/Fonts/msyh.ttc',
    '~/Library/Fonts/NotoSansCJK-Regular.ttc',
])
if regular is None:
    parser.error('No Chinese font found. Pass --font-regular /path/to/your/font.ttf.')
bold = find_font(args.font_bold, [
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    'C:/Windows/Fonts/msyhbd.ttc',
    '~/Library/Fonts/NotoSansCJK-Bold.ttc',
]) or regular
font = lambda size, heavy=False: ImageFont.truetype(bold if heavy else regular, size)
width, margin, gap, card_w, image_h = 1320, 36, 24, 612, 673
height = 1664
canvas = Image.new('RGB', (width, height), '#f3f4f0')
draw = ImageDraw.Draw(canvas)
draw.text((margin, 24), '阳菜子 · 面部精修前后对照', font=font(38, True), fill='#263f36')
draw.text((margin, 82), '同一姿态与检查光照 · 实际三维网格与游戏材质 · 无修图', font=font(22), fill='#5b6e65')
items = [
    ('comparison-before', 'front', 'V10  原版 · 正面'),
    ('comparison-after', 'front', 'V11  精修 · 正面'),
    ('comparison-before', 'threequarter', 'V10  原版 · 三分之四侧面'),
    ('comparison-after', 'threequarter', 'V11  精修 · 三分之四侧面'),
]
for i, (folder, view, caption) in enumerate(items):
    x, y = margin + (i % 2) * (card_w + gap), 132 + (i // 2) * 736
    im = Image.open(portraits / folder / ('neutral-after-' + view + '.png')).convert('RGB')
    im = im.resize((card_w, image_h), Image.Resampling.LANCZOS)
    canvas.paste(im, (x, y))
    draw.text((x + 14, y + image_h + 8), caption, font=font(23, folder.endswith('after')), fill='#263f36')
draw.text((margin, 1612), 'Three.js 材质离屏检查渲染；不是浏览器游戏截图，也不表示实机帧率已验收。', font=font(19), fill='#5b6e65')
destination = Path(args.out).expanduser().resolve() if args.out else root / 'art/hinako-v11-review.png'
destination.parent.mkdir(parents=True, exist_ok=True)
canvas.save(destination, optimize=True)
print(destination)
