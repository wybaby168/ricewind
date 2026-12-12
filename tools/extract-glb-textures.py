"""Extract exact embedded texture bytes for editing; no image recompression.

Run from any directory: python tools/extract-glb-textures.py
The game still reads the images embedded in GLBs. Repack edited images into the
corresponding GLB using your DCC workflow before rebuilding the game.
"""
from pathlib import Path
import argparse
import hashlib
import json
import struct

root = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--out', type=Path, default=root / 'authoring/textures')
args = parser.parse_args()
output = args.out.resolve()
output.mkdir(parents=True, exist_ok=True)
records = []
for name in ['hinako-game.glb', 'hinako-head-v11.glb', 'hinako-bob-v11.glb', 'hinako-oral.glb']:
    source = root / 'src/assets' / name
    blob = source.read_bytes()
    magic, version, length = struct.unpack_from('<III', blob)
    if magic != 0x46546c67 or version != 2 or length != len(blob):
        raise ValueError('Invalid GLB: ' + name)
    chunks = {}
    offset = 12
    while offset < length:
        size, kind = struct.unpack_from('<II', blob, offset)
        chunks[kind] = blob[offset + 8:offset + 8 + size]
        offset += 8 + size
    document = json.loads(chunks[0x4e4f534a])
    binary = chunks[0x004e4942]
    usages = {}
    def visit(value, label):
        if isinstance(value, dict):
            for key, item in value.items():
                if key.endswith('Texture') and isinstance(item, dict) and 'index' in item:
                    image = document['textures'][item['index']].get('source')
                    if image is not None:
                        usages.setdefault(image, []).append(label + '/' + key)
                visit(item, label + '/' + key)
        elif isinstance(value, list):
            for i, item in enumerate(value):
                visit(item, label + '/' + str(i))
    for i, material in enumerate(document.get('materials', [])):
        visit(material, material.get('name', 'material-' + str(i)))
    images = []
    directory = output / source.stem
    directory.mkdir(exist_ok=True)
    for i, image in enumerate(document.get('images', [])):
        if 'uri' in image or 'bufferView' not in image:
            raise ValueError('Expected an embedded texture in ' + name)
        view = document['bufferViews'][image['bufferView']]
        if view.get('buffer', 0) != 0:
            raise ValueError('Unexpected buffer in ' + name)
        start = view.get('byteOffset', 0)
        data = binary[start:start + view['byteLength']]
        if len(data) != view['byteLength']:
            raise ValueError('Truncated image in ' + name)
        mime = image['mimeType']
        suffix = {'image/png':'.png', 'image/jpeg':'.jpg', 'image/webp':'.webp'}.get(mime)
        if suffix is None:
            raise ValueError('Unsupported image MIME type: ' + mime)
        target = directory / ('image-' + str(i).zfill(2) + suffix)
        target.write_bytes(data)
        images.append({'imageIndex':i, 'file':target.relative_to(output).as_posix(), 'mimeType':mime,
                       'bytes':len(data), 'sha256':hashlib.sha256(data).hexdigest(),
                       'materialUsage':usages.get(i, [])})
    records.append({'sourceGLB':'src/assets/' + name, 'sourceSHA256':hashlib.sha256(blob).hexdigest(), 'images':images})
index = {'version':11, 'method':'Exact bytes copied from embedded GLB image bufferViews; no image editing.',
         'usage':'For editing and inspection. The game reads the original embedded GLB images.', 'models':records}
(output / 'INDEX.json').write_text(json.dumps(index, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'models':len(records), 'images':sum(len(r['images']) for r in records), 'output':str(output)}))
