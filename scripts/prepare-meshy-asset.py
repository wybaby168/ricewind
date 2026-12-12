"""Bundle existing Meshy rig/clips without duplicating geometry or texture payloads.

This is lossless for geometry and animations. Base-colour images are only encoded
to JPEG for the offline HTML budget; all artistic blending remains in materials.
"""
import argparse
import copy
import hashlib
import io
import json
import struct
from pathlib import Path
from PIL import Image


def read_glb(path):
    raw = Path(path).read_bytes()
    magic, version, total = struct.unpack_from('<III', raw)
    assert magic == 0x46546C67 and version == 2 and total == len(raw), path
    offset, document, binary = 12, None, b''
    while offset < len(raw):
        size, kind = struct.unpack_from('<II', raw, offset)
        content = raw[offset + 8:offset + 8 + size]
        if kind == 0x4E4F534A:
            document = json.loads(content)
        elif kind == 0x004E4942:
            binary = content
        offset += size + 8
    assert document and len(document.get('buffers', [])) == 1
    assert 'uri' not in document['buffers'][0]
    return document, binary


def image_bytes(document, binary, texture_info):
    texture = document['textures'][texture_info['index']]
    image = document['images'][texture['source']]
    view = document['bufferViews'][image['bufferView']]
    start = view.get('byteOffset', 0)
    return binary[start:start + view['byteLength']]


def jpeg(raw, quality):
    image = Image.open(io.BytesIO(raw)).convert('RGB')
    out = io.BytesIO()
    image.save(out, format='JPEG', quality=quality, subsampling=0, optimize=True)
    return out.getvalue(), image.size


def build(args):
    doc, original_binary = read_glb(args.rig)
    binary = bytearray(original_binary)
    doc = copy.deepcopy(doc)
    original, original_data = read_glb(args.original)
    tone, tone_data = read_glb(args.tone)

    def append_view(data, template=None):
        while len(binary) % 4:
            binary.append(0)
        view = copy.deepcopy(template or {})
        view.update(buffer=0, byteOffset=len(binary), byteLength=len(data))
        binary.extend(data)
        doc.setdefault('bufferViews', []).append(view)
        return len(doc['bufferViews']) - 1

    original_material = original['materials'][0]
    clear_colour, clear_size = jpeg(image_bytes(original, original_data, original_material['pbrMetallicRoughness']['baseColorTexture']), 94)
    for material in doc['materials']:
        pbr = material.setdefault('pbrMetallicRoughness', {})
        if 'baseColorTexture' not in pbr:
            continue
        tex = doc['textures'][pbr['baseColorTexture']['index']]
        doc['images'][tex['source']] = {'bufferView': append_view(clear_colour), 'mimeType': 'image/jpeg', 'name': 'Hinako clear original 4K base colour'}
        pbr['baseColorFactor'] = [1, 1, 1, 1]
        pbr['metallicFactor'] = 0
        pbr['roughnessFactor'] = max(.58, pbr.get('roughnessFactor', 1))
        material['doubleSided'] = True
        material.get('extensions', {}).pop('KHR_materials_unlit', None)
    for key in ['extensionsUsed', 'extensionsRequired']:
        if key in doc:
            doc[key] = [x for x in doc[key] if x != 'KHR_materials_unlit']

    tone_colour, tone_size = jpeg(image_bytes(tone, tone_data, tone['materials'][0]['pbrMetallicRoughness']['baseColorTexture']), 94)
    Path(args.tone_output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.tone_output).write_bytes(tone_colour)

    # Meshy delivers every animation with another copy of the character. Copy
    # only animation samplers, resolving their targets onto this one skeleton.
    names = {}
    for i, node in enumerate(doc.get('nodes', [])):
        if node.get('name'):
            names.setdefault(node['name'], []).append(i)
    doc['animations'] = []
    clip_report = []
    for label, path in [('walk', args.walk), ('run', args.run), ('idle', args.idle)]:
        if not path:
            continue
        clip_doc, clip_data = read_glb(path)
        copied_accessors, copied_views = {}, {}

        def view_for(index):
            if index not in copied_views:
                old = clip_doc['bufferViews'][index]
                start = old.get('byteOffset', 0)
                copied_views[index] = append_view(clip_data[start:start + old['byteLength']], old)
            return copied_views[index]

        def accessor_for(index):
            if index not in copied_accessors:
                accessor = copy.deepcopy(clip_doc['accessors'][index])
                if 'bufferView' in accessor:
                    accessor['bufferView'] = view_for(accessor['bufferView'])
                if 'sparse' in accessor:
                    for part in ['indices', 'values']:
                        block = accessor['sparse'][part]
                        block['bufferView'] = view_for(block['bufferView'])
                doc['accessors'].append(accessor)
                copied_accessors[index] = len(doc['accessors']) - 1
            return copied_accessors[index]

        assert clip_doc.get('animations'), f'No {label} animation in {path}'
        for number, source in enumerate(clip_doc['animations']):
            animation = copy.deepcopy(source)
            animation['name'] = label if number == 0 else f'{label}_{number}'
            for sampler in animation['samplers']:
                for kind in ['input', 'output']:
                    sampler[kind] = accessor_for(sampler[kind])
            targets = []
            for channel in animation['channels']:
                target = channel['target']
                name = clip_doc['nodes'][target['node']].get('name')
                matches = names.get(name, [])
                assert len(matches) == 1, f'Ambiguous or missing animation target {name!r}'
                target['node'] = matches[0]
                targets.append(name)
            doc['animations'].append(animation)
            clip_report.append({'name': animation['name'], 'channels': len(animation['channels']), 'targetNodes': len(set(targets))})

    assert any(x['name'] == 'walk' for x in doc['animations'])
    assert any(x['name'] == 'idle' for x in doc['animations'])

    # Repack referenced views; the replaced 8 MB colour PNG is not left behind.
    used = set()

    def visit(value, replacement=None):
        if isinstance(value, dict):
            for key, child in value.items():
                if key == 'bufferView' and isinstance(child, int):
                    if replacement is None:
                        used.add(child)
                    else:
                        value[key] = replacement[child]
                elif key not in ['bufferViews', 'buffers']:
                    visit(child, replacement)
        elif isinstance(value, list):
            for child in value:
                visit(child, replacement)

    visit(doc)
    packed, views, mapping = bytearray(), [], {}
    for old_index in sorted(used):
        old = doc['bufferViews'][old_index]
        while len(packed) % 4:
            packed.append(0)
        start = old.get('byteOffset', 0)
        view = copy.deepcopy(old)
        view.update(buffer=0, byteOffset=len(packed))
        packed.extend(binary[start:start + old['byteLength']])
        mapping[old_index] = len(views)
        views.append(view)
    visit(doc, mapping)
    doc['bufferViews'] = views
    doc['buffers'] = [{'byteLength': len(packed)}]
    doc.setdefault('asset', {})['generator'] = 'Ricewind V5 Meshy rig/clip bundler; no geometry decimation'
    doc.setdefault('extras', {})['ricewind'] = {'character': '阳菜子', 'age': 16, 'version': 5, 'source': 'Meshy', 'textureStrategy': 'Original clear base colour with N1 complexion blended by runtime material mask'}
    encoded = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode()
    encoded += b' ' * (-len(encoded) % 4)
    packed.extend(b'\0' * (-len(packed) % 4))
    output = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(encoded) + 8 + len(packed)) + struct.pack('<II', len(encoded), 0x4E4F534A) + encoded + struct.pack('<II', len(packed), 0x004E4942) + packed
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    Path(args.output).write_bytes(output)
    report = {'bytes': len(output), 'sha256': hashlib.sha256(output).hexdigest(), 'skins': len(doc.get('skins', [])), 'jointCounts': [len(s['joints']) for s in doc.get('skins', [])], 'clips': clip_report, 'clearColourSize': clear_size, 'toneSize': tone_size, 'toneBytes': len(tone_colour)}
    Path(args.output).with_suffix('.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    for name in ['rig', 'walk', 'idle', 'original', 'tone', 'output', 'tone-output']:
        parser.add_argument('--' + name, required=True)
    parser.add_argument('--run')
    build(parser.parse_args())
