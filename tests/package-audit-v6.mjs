// Audit the actual deliverable after the final build. --source-only checks
// construction logic without certifying whatever older HTML happens to exist.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), src = path.join(root, 'src');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const scriptText = fs.readFileSync(path.join(root, 'build.mjs'), 'utf8');
const literal = name => { const m = scriptText.match(new RegExp(`const ${name}=(\\[[^;]+\\]);`)); assert(m, name + ' array is present'); return vm.runInNewContext(m[1]); };
const parts = Array.from(literal('parts')), assetNames = Array.from(literal('assetNames'));
const order = ['vegetation.js', 'world.js', 'meshy-appearance.js', 'facial-rig.js', 'secondary-motion.js', 'meshy-character.js', 'rider.js', 'physics.js', 'gameplay.js', 'soundscape.js', 'main.js'];
const checks = [];
function check(name, fn) { fn(); checks.push({ name, passed: true }); }
const sources = Object.fromEntries(parts.map(name => [name, fs.readFileSync(path.join(src, name), 'utf8')]));
check('dependency_order_is_complete_and_correct', () => assert.deepEqual(parts, order));
check('production_modules_parse', () => { for (const [name, text] of Object.entries(sources)) new vm.Script(text, { filename: name }); });
check('facial_texture_included_and_old_card_maps_omitted', () => { assert(assetNames.includes('faceSkin')); for (const old of ['leaf', 'grass', 'forest']) assert(!assetNames.includes(old)); assert.equal(assetNames.length, 8); assert(sources['main.js'].includes('faceTexture:assets.faceSkin')); });
check('production_runtime_has_no_network_clients_or_remote_imports', () => {
  for (const [name, text] of Object.entries(sources)) { assert(!/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/.test(text), name); assert(!/\bimport\s*\(/.test(text), name); assert(!/https?:\/\//.test(text), name); }
  assert(sources['main.js'].includes('new Loader().parseAsync(bytes.buffer')); assert(sources['main.js'].includes('Object.entries(manifest)'));
});
check('build_embeds_engine_assets_character_and_every_game_module', () => {
  assert(scriptText.includes('bundle:true')); assert(scriptText.includes("toString('base64')"));
  assert(scriptText.includes('window.RICEWIND_ASSET_DATA=')); assert(scriptText.includes('window.RICEWIND_CHARACTER_GLB=')); assert(scriptText.includes('parts.map(p=>fs.readFileSync'));
});
if (process.argv.includes('--source-only')) { console.log(JSON.stringify({ result: 'SOURCE_CHECKS_PASS', packageCertified: false, checks, parts, assetNames }, null, 2)); process.exit(0); }
const htmlBytes = fs.readFileSync(path.join(root, 'dist/ricewind.html')), indexBytes = fs.readFileSync(path.join(root, 'dist/index.html')), html = htmlBytes.toString('utf8');
check('both_html_entry_points_are_byte_identical', () => assert(htmlBytes.equals(indexBytes)));
const matches = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
check('one_complete_inline_script_and_no_external_resource_tags', () => {
  assert.equal(matches.length, 1); assert(!/\bsrc\s*=/.test(matches[0][1]));
  assert(!/<(?:script|link|img|iframe|source|video|audio)\b[^>]*\b(?:src|href)\s*=\s*['"](?:https?:|\/\/)/i.test(html));
  assert(!/@import\s*(?:url\()?\s*['"]?https?:/i.test(html)); assert(!/url\(\s*['"]?https?:/i.test(html));
});
const inline = matches[0][2];
check('actual_inline_script_parses', () => new vm.Script(inline, { filename: 'dist/ricewind.html:inline-script' }));
const assetMarker = 'window.RICEWIND_ASSET_DATA=', characterMarker = 'window.RICEWIND_CHARACTER_GLB=';
const assetAt = inline.indexOf(assetMarker), characterAt = inline.indexOf(characterMarker, assetAt), assetEnd = inline.lastIndexOf(';', characterAt), characterEnd = inline.indexOf(';\n', characterAt);
assert(assetAt > 0 && characterAt > assetAt && characterEnd > characterAt, 'embedded manifest and character assignments exist');
const manifest = JSON.parse(inline.slice(assetAt + assetMarker.length, assetEnd).trim());
const encodedCharacter = JSON.parse(inline.slice(characterAt + characterMarker.length, characterEnd));
function dimensionsWebP(data) {
  assert.equal(data.toString('ascii', 0, 4), 'RIFF'); assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  for (let p = 12; p + 8 <= data.length;) {
    const kind = data.toString('ascii', p, p + 4), length = data.readUInt32LE(p + 4), d = p + 8;
    if (kind === 'VP8X') return { width: data.readUIntLE(d + 4, 3) + 1, height: data.readUIntLE(d + 7, 3) + 1 };
    if (kind === 'VP8 ') { assert.equal(data.toString('hex', d + 3, d + 6), '9d012a'); return { width: data.readUInt16LE(d + 6) & 0x3fff, height: data.readUInt16LE(d + 8) & 0x3fff }; }
    if (kind === 'VP8L') { assert.equal(data[d], 0x2f); const bits = data.readUInt32LE(d + 1); return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }; }
    p = d + length + (length & 1);
  }
  throw new Error('WebP has no recognised image chunk');
}
const textures = [];
check('all_nine_embedded_textures_match_current_source_bytes', () => {
  assert.deepEqual(Object.keys(manifest).sort(), [...assetNames, 'hinakoTone'].sort());
  for (const [name, uri] of Object.entries(manifest)) {
    const match = uri.match(/^data:(image\/(?:webp|jpeg));base64,([A-Za-z0-9+/=]+)$/); assert(match, name + ' is an inline image');
    const data = Buffer.from(match[2], 'base64'), file = name === 'hinakoTone' ? 'hinako-tone.jpg' : name + '.webp', original = fs.readFileSync(path.join(src, 'assets', file));
    assert.equal(data.toString('base64'), match[2], name + ' base64 is exact'); assert(data.equals(original), name + ' embedded bytes are current');
    textures.push({ name, file: 'src/assets/' + file, mime: match[1], bytes: data.length, sha256: sha(data), sourceSha256: sha(original), ...(name === 'faceSkin' ? dimensionsWebP(data) : {}) });
  }
});
const characterBytes = Buffer.from(encodedCharacter, 'base64'), originalCharacter = fs.readFileSync(path.join(src, 'assets/hinako-game.glb'));
let gltf;
check('embedded_character_matches_current_source_and_contains_no_external_buffers_or_images', () => {
  assert.equal(characterBytes.toString('base64'), encodedCharacter); assert(characterBytes.equals(originalCharacter)); assert.equal(characterBytes.toString('ascii', 0, 4), 'glTF'); assert.equal(characterBytes.readUInt32LE(4), 2); assert.equal(characterBytes.readUInt32LE(8), characterBytes.length);
  const jsonLength = characterBytes.readUInt32LE(12); assert.equal(characterBytes.toString('ascii', 16, 20), 'JSON'); gltf = JSON.parse(characterBytes.toString('utf8', 20, 20 + jsonLength).trim());
  assert(gltf.buffers.length === 1 && !gltf.buffers[0].uri); assert(gltf.images.length > 0); for (const image of gltf.images) assert(Number.isInteger(image.bufferView) && !image.uri);
  assert(!(gltf.extensionsRequired || []).some(k => /draco|meshopt|basisu/i.test(k)), 'no decoder requiring an external download');
});
const sourceHashes = {};
check('every_game_module_in_the_html_matches_the_current_source_in_order', () => {
  let previous = characterEnd;
  for (const name of parts) { const text = sources[name].replace(/<\/script/gi, '<\\/script'), index = inline.indexOf(text, previous); assert(index > previous, name + ' is stale or missing'); previous = index + text.length - 1; sourceHashes[name] = sha(Buffer.from(sources[name])); }
});
check('html_shell_and_license_match_the_current_source', () => {
  const ui = fs.readFileSync(path.join(src, 'ui.html'), 'utf8'), [prefix, suffix] = ui.split('<!-- ENGINE_AND_GAME -->'); assert(prefix && suffix); assert(html.startsWith(prefix)); assert(html.endsWith(suffix));
  assert(html.includes(fs.readFileSync(path.join(root, 'node_modules/three/LICENSE'), 'utf8'))); sourceHashes['ui.html'] = sha(Buffer.from(ui));
});
const engineEntry = scriptText.match(/stdin:\{contents:`([\s\S]*?)`,resolveDir:root\}/)[1];
const bundled = await build({ stdin: { contents: engineEntry, resolveDir: root }, bundle: true, format: 'iife', minify: true, write: false, target: ['es2020'], legalComments: 'inline' });
check('embedded_three_and_addons_match_a_fresh_bundle_of_installed_dependencies', () => assert.equal(inline.slice(0, assetAt).trim(), bundled.outputFiles[0].text.trim()));
const report = {
  version: 6, result: 'PASS', generatedAt: new Date().toISOString(), checks,
  artifacts: ['dist/index.html', 'dist/ricewind.html'].map(file => ({ file, bytes: htmlBytes.length, sha256: sha(htmlBytes) })), htmlMiB: +(htmlBytes.length / 1048576).toFixed(3),
  selfContained: true, externalRuntimeResources: 0, inlineScriptCount: matches.length, sourceModules: parts, sourceSha256: sourceHashes,
  textures, character: { file: 'src/assets/hinako-game.glb', bytes: characterBytes.length, sha256: sha(characterBytes), sourceSha256: sha(originalCharacter), embeddedImages: gltf.images.length, bufferCount: gltf.buffers.length, animations: gltf.animations.map(a => a.name), extensionsRequired: gltf.extensionsRequired || [] },
  dependencies: { three: JSON.parse(fs.readFileSync(path.join(root, 'node_modules/three/package.json'))).version, esbuild: JSON.parse(fs.readFileSync(path.join(root, 'node_modules/esbuild/package.json'))).version, bundleSha256: sha(Buffer.from(bundled.outputFiles[0].text.trim())) },
  resourceNotes: [
    'Images are data URIs and the GLB stores its images in bufferViews; GLTFLoader may create local blob URLs but has no remote asset to request.',
    'Audio is generated from cached local AudioBuffers after the start gesture; no sound files or remote fonts are required.',
    'Vegetation pools use radial distance LOD with frustumCulled=false, so off-screen instances within the selected radius still incur vertex work.',
    'The final facial rig caches blink/mouth/smile state: unchanged lids and lips skip geometry and normal uploads, while eyeball pose updates remain bounded to the selected 24/36/60 Hz rate.'
  ],
  validationLimits: ['Artifact structure, hashes and JavaScript syntax are verified; this is not a GPU frame-rate benchmark.', 'Browser GPU context was unavailable during the parent task; no successful live WebGL rendering is claimed.']
};
fs.mkdirSync(path.join(root, 'validation-v6'), { recursive: true }); fs.writeFileSync(path.join(root, 'validation-v6/package.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ result: report.result, checks: checks.length, htmlBytes: htmlBytes.length, htmlMiB: report.htmlMiB, htmlSha256: sha(htmlBytes), embeddedTextures: textures.length, faceSkin: textures.find(x => x.name === 'faceSkin'), characterBytes: characterBytes.length, externalRuntimeResources: 0 }, null, 2));
