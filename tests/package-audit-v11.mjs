// Audit both V11 distributions against the current source: the complete offline
// HTML and the hosted HTML plus its local details script. --source-only never
// certifies whatever older deliverables happen to exist.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = path.join(root, 'src');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const scriptText = fs.readFileSync(path.join(root, 'build.mjs'), 'utf8');
const literal = name => {
  const match = scriptText.match(new RegExp(`const ${name}=(\\[[^;]+\\]);`));
  assert(match, name + ' array is present');
  return Array.from(vm.runInNewContext(match[1]));
};
const parts = literal('parts'), assetNames = literal('assetNames');
const order = ['vegetation.js', 'landscape.js', 'world.js', 'meshy-appearance.js',  'hair-material.js', 'hair-modules.js', 'meshy-head.js', 'facial-landmarks.js', 'meshy-mouth.js', 'eye-parts.js', 'facial-rig.js', 'secondary-motion.js', 'meshy-character.js', 'rider.js', 'physics.js', 'gameplay.js', 'soundscape.js', 'main.js'];
const expectedTextures = ['bark', 'road', 'wood', 'roof', 'ground', 'fabric', 'hair', 'mountainPanorama', 'hinakoTone'];
const modelSpecs = [
  { name: 'body', assignment: 'RICEWIND_CHARACTER_GLB', file: 'hinako-game.glb', variable: 'character', bytesVariable: 'bytes' },
  { name: 'head', assignment: 'RICEWIND_HEAD_GLB', file: 'hinako-head-v11.glb', variable: 'head', bytesVariable: 'headBytes' },
  { name: 'hair', assignment: 'RICEWIND_HAIR_GLB', file: 'hinako-bob-v11.glb', variable: 'hair', bytesVariable: 'hairBytes' },
  { name: 'oral', assignment: 'RICEWIND_ORAL_GLB', file: 'hinako-oral.glb', variable: 'oral', bytesVariable: 'oralBytes' }
];
const checks = [];
function check(name, fn) { fn(); checks.push({ name, passed: true }); }
const sources = Object.fromEntries(parts.map(name => [name, fs.readFileSync(path.join(src, name), 'utf8')]));

// All four GLBs must be independently loadable with the bundled GLTFLoader.
// Buffer bounds are checked as well as URI absence so an embedded but truncated
// model cannot satisfy the self-contained check merely through a matching hash.
function inspectGLB(data, label) {
  assert(data.length >= 28, label + ': GLB header/chunks exist');
  assert.equal(data.toString('ascii', 0, 4), 'glTF', label);
  assert.equal(data.readUInt32LE(4), 2, label);
  assert.equal(data.readUInt32LE(8), data.length, label + ': exact GLB byte length');
  const chunks = [];
  for (let offset = 12; offset < data.length;) {
    assert(offset + 8 <= data.length, label + ': complete chunk header');
    const length = data.readUInt32LE(offset), kind = data.toString('ascii', offset + 4, offset + 8);
    assert.equal(length % 4, 0, label + ': aligned chunk length');
    assert(offset + 8 + length <= data.length, label + ': complete chunk data');
    chunks.push({ kind, start: offset + 8, length });
    offset += 8 + length;
  }
  assert.equal(chunks[0].kind, 'JSON', label);
  assert.equal(chunks.filter(c => c.kind === 'JSON').length, 1, label);
  const gltf = JSON.parse(data.toString('utf8', chunks[0].start, chunks[0].start + chunks[0].length).trim());
  const bins = chunks.filter(c => c.kind === 'BIN\0');
  assert.equal(gltf.asset?.version, '2.0', label);
  assert.equal(bins.length, 1, label + ': one embedded BIN chunk');
  assert.equal(gltf.buffers?.length, 1, label + ': one local buffer');
  assert(!gltf.buffers[0].uri, label + ': no external buffer URI');
  assert(gltf.buffers[0].byteLength <= bins[0].length && bins[0].length - gltf.buffers[0].byteLength <= 3, label + ': buffer byte length with GLB padding');
  for (const view of gltf.bufferViews || []) {
    assert.equal(view.buffer, 0, label + ': bufferView uses embedded buffer');
    assert((view.byteOffset || 0) >= 0 && view.byteLength > 0 && (view.byteOffset || 0) + view.byteLength <= gltf.buffers[0].byteLength, label + ': bufferView stays inside BIN');
  }
  if(!label.endsWith('hair'))assert(gltf.images?.length > 0, label + ': model has embedded material images');
  for (const image of gltf.images||[]) {
    assert(Number.isInteger(image.bufferView) && gltf.bufferViews[image.bufferView], label + ': image uses an existing bufferView');
    assert(!image.uri, label + ': no external image URI');
    assert(/^image\/(?:png|jpeg|webp)$/.test(image.mimeType), label + ': locally supported image encoding');
  }
  const extensions = new Set([...(gltf.extensionsRequired || []), ...(gltf.extensionsUsed || [])]);
  assert(![...extensions].some(key => /draco|meshopt|basisu/i.test(key)), label + ': no separately downloaded decoder');
  return { embeddedImages: (gltf.images||[]).length, bufferCount: gltf.buffers.length, animations: (gltf.animations || []).map(a => a.name), extensionsRequired: gltf.extensionsRequired || [] };
}

check('dependency_order_includes_head_landmarks_and_native_oral_modules', () => assert.deepEqual(parts, order));
check('production_modules_parse', () => { for (const [name, text] of Object.entries(sources)) new vm.Script(text, { filename: name }); });
check('nine_texture_manifest_uses_hinako_tone_without_v6_face_skin', () => {
  assert.deepEqual([...assetNames, 'hinakoTone'].sort(), [...expectedTextures].sort());
  for (const old of ['faceSkin', 'leaf', 'grass', 'forest']) assert(!assetNames.includes(old), old + ' is not packed');
  assert(scriptText.includes("assets.hinakoTone='data:image/jpeg;base64,'"));
  assert(!sources['main.js'].includes('assets.faceSkin'));
  assert(sources['main.js'].includes('toneTexture:assets.hinakoTone'));
});
check('production_runtime_has_no_network_clients_or_remote_imports', () => {
  for (const [name, text] of Object.entries(sources)) {
    assert(!/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/.test(text), name);
    assert(!/\bimport\s*\(/.test(text), name);
    assert(!/https?:\/\//.test(text), name);
  }
  assert(sources['main.js'].includes('Object.entries(manifest)'));
  for (const spec of modelSpecs) {
    assert(sources['main.js'].includes('window.' + spec.assignment), spec.name + ' embedded asset is consumed');
    assert(sources['main.js'].includes(`new Loader().parseAsync(${spec.bytesVariable}.buffer`), spec.name + ' is parsed from local bytes');
  }
});
check('build_embeds_engine_textures_all_four_models_and_all_modules', () => {
  assert(scriptText.includes('bundle:true'));
  assert(scriptText.includes('window.RICEWIND_ASSET_DATA='));
  assert(scriptText.includes('parts.map(p=>fs.readFileSync'));
  for (const spec of modelSpecs) {
    assert(scriptText.includes(`const ${spec.variable}=fs.readFileSync(path.join(source,'assets','${spec.file}')).toString('base64')`), spec.name + ' source path');
    assert(scriptText.includes(`window.${spec.assignment}='+JSON.stringify(${spec.variable})`), spec.name + ' inline assignment');
  }
});
const sourceModels = {};
check('all_four_source_glbs_are_complete_and_have_no_external_resources', () => {
  for (const spec of modelSpecs) {
    const bytes = fs.readFileSync(path.join(src, 'assets', spec.file));
    sourceModels[spec.name] = { bytes, sha256: sha(bytes), ...inspectGLB(bytes, spec.name) };
  }
});
if (process.argv.includes('--source-only')) {
  console.log(JSON.stringify({ result: 'SOURCE_CHECKS_PASS', packageCertified: false, checks, parts, assetNames: expectedTextures, models: modelSpecs.map(s => ({ name: s.name, file: 'src/assets/' + s.file, bytes: sourceModels[s.name].bytes.length, sha256: sourceModels[s.name].sha256 })) }, null, 2));
  process.exit(0);
}

const hostedBytes = fs.readFileSync(path.join(root, 'dist/ricewind.html'));
const indexBytes = fs.readFileSync(path.join(root, 'dist/index.html'));
const detailsBytes = fs.readFileSync(path.join(root, 'dist/hinako-details.js'));
const htmlBytes = fs.readFileSync(path.join(root, 'standalone/ricewind.html'));
const html = htmlBytes.toString('utf8'), hostedHTML = hostedBytes.toString('utf8'), details = detailsBytes.toString('utf8');
const scriptsIn = text => [...text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
const scripts = scriptsIn(html), hostedScripts = scriptsIn(hostedHTML);
check('hosted_html_entry_points_are_byte_identical', () => assert(hostedBytes.equals(indexBytes)));
check('standalone_has_two_inline_scripts_and_no_external_resources', () => {
  assert.equal(scripts.length, 2);
  assert.equal(scripts[0][1].trim(), 'id="hinako-details"');
  assert.equal(scripts[1][1].trim(), '');
  const shell = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
  for (const tag of shell.matchAll(/<(?:link|img|iframe|source|video|audio)\b[^>]*\b(?:src|href)\s*=\s*(['"])(.*?)\1/gi)) assert(/^(?:data:|#|$)/.test(tag[2]), 'non-inline resource: ' + tag[2]);
  assert(!/@import\s/i.test(shell), 'no imported style sheet');
  for (const url of shell.matchAll(/url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/gi)) assert(/^(?:data:|#)/.test(url[1]), 'non-inline CSS resource: ' + url[1]);
});
check('hosted_details_script_blocks_before_the_identical_inline_game', () => {
  assert.equal(hostedScripts.length, 2);
  assert.equal(hostedScripts[0][1].trim(), 'id="hinako-details" src="./hinako-details.js"');
  assert.equal(hostedScripts[0][2], '');
  assert.equal(hostedScripts[1][1].trim(), '');
  assert.equal(hostedScripts[1][2], scripts[1][2]);
  assert.equal(scripts[0][2], '\n' + details);
  const variables = { window: {} };
  new vm.Script(details, { filename: 'dist/hinako-details.js' }).runInNewContext(variables);
  assert.equal(variables.window.RICEWIND_HEAD_GLB, sourceModels.head.bytes.toString('base64'));
  assert.equal(variables.window.RICEWIND_ORAL_GLB, sourceModels.oral.bytes.toString('base64'));
});
check('hosted_page_plus_details_recompose_the_exact_standalone_html', () => {
  assert.equal(hostedHTML.replace(hostedScripts[0][0], scripts[0][0]), html);
});
const hostedLimit = 25 * 1024 * 1024;
const hostedFiles = [];
function listHostedFiles(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) listHostedFiles(file);
    else {
      assert(entry.isFile(), 'hosted entry must be a regular file: ' + file);
      const data = fs.readFileSync(file);
      hostedFiles.push({ file: path.relative(root, file).split(path.sep).join('/'), bytes: data.length, sha256: sha(data) });
    }
  }
}
check('every_hosted_file_is_strictly_smaller_than_25_mib', () => {
  listHostedFiles(path.join(root, 'dist'));
  for (const file of hostedFiles) assert(file.bytes < hostedLimit, file.file + ': reaches 25 MiB');
});
const inline = scripts[1][2];
check('both_actual_standalone_scripts_parse', () => {
  for (let i = 0; i < scripts.length; i++) new vm.Script(scripts[i][2], { filename: 'standalone/ricewind.html:inline-' + i });
});
function assignment(name, text = inline) {
  const match = text.match(new RegExp('^window\\.' + name + '=', 'm'));
  assert(match, name + ': actual assignment at start of line');
  const at = match.index, end = text.indexOf(';\n', at);
  assert(end > at, name + ': complete inline assignment');
  return { at, end, value: JSON.parse(text.slice(at + match[0].length, end)) };
}
const assets = assignment('RICEWIND_ASSET_DATA');
const modelAssignments = modelSpecs.map(spec => ({ ...spec, ...assignment(spec.assignment, spec.name === 'body' ? inline : scripts[0][2]) }));
check('inline_asset_blocks_are_unique_and_in_execution_order', () => {
  assert(modelAssignments[0].at > assets.end, 'body follows texture manifest in main script');
  for(let i=2;i<modelAssignments.length;i++)assert(modelAssignments[i].at > modelAssignments[i-1].end, 'head, hair and oral assignments keep dependency order');
  for (const entry of modelAssignments) {
    const actual = scripts.reduce((total, script) => total + [...script[2].matchAll(new RegExp('^window\\.' + entry.assignment + '=', 'gm'))].length, 0);
    assert.equal(actual, 1, entry.name + ': one real assignment across the document');
  }
});
const textures = [];
check('all_nine_embedded_textures_match_current_source_bytes', () => {
  assert.deepEqual(Object.keys(assets.value).sort(), [...expectedTextures].sort());
  assert(!Object.hasOwn(assets.value, 'faceSkin'));
  for (const [name, uri] of Object.entries(assets.value)) {
    const match = uri.match(/^data:(image\/(?:webp|jpeg));base64,([A-Za-z0-9+/=]+)$/);
    assert(match, name + ': inline image');
    const data = Buffer.from(match[2], 'base64');
    const file = name === 'hinakoTone' ? 'hinako-tone.jpg' : name + '.webp';
    const original = fs.readFileSync(path.join(src, 'assets', file));
    assert.equal(match[1], name === 'hinakoTone' ? 'image/jpeg' : 'image/webp');
    assert.equal(data.toString('base64'), match[2], name + ': canonical base64');
    assert(data.equals(original), name + ': exact source bytes');
    textures.push({ name, file: 'src/assets/' + file, mime: match[1], bytes: data.length, sha256: sha(data), sourceSha256: sha(original) });
  }
});
const models = [];
for (const entry of modelAssignments) check(`embedded_${entry.name}_glb_matches_source_and_has_no_external_resources`, () => {
  assert.equal(typeof entry.value, 'string');
  const data = Buffer.from(entry.value, 'base64'), original = sourceModels[entry.name];
  assert.equal(data.toString('base64'), entry.value, entry.name + ': canonical base64');
  assert(data.equals(original.bytes), entry.name + ': exact source bytes');
  models.push({ name: entry.name, assignment: entry.assignment, file: 'src/assets/' + entry.file, bytes: data.length, sha256: sha(data), sourceSha256: original.sha256, hostedContainer: entry.name === 'body' ? 'dist/index.html' : 'dist/hinako-details.js', ...inspectGLB(data, 'embedded ' + entry.name) });
});
const sourceHashes = {};
check('every_game_module_in_html_matches_current_source_in_order', () => {
  let previous = modelAssignments[0].end;
  for (const name of parts) {
    const text = sources[name].replace(/<\/script/gi, '<\\/script'), index = inline.indexOf(text, previous);
    assert(index > previous, name + ': stale or missing module');
    previous = index + text.length - 1; sourceHashes[name] = sha(Buffer.from(sources[name]));
  }
});
check('both_html_shells_and_license_match_current_source', () => {
  const ui = fs.readFileSync(path.join(src, 'ui.html'), 'utf8');
  const [prefix, suffix] = ui.split('<!-- ENGINE_AND_GAME -->');
  assert(prefix && suffix);
  for (const text of [html, hostedHTML]) {
    assert(text.startsWith(prefix)); assert(text.endsWith(suffix));
    assert(text.includes(fs.readFileSync(path.join(root, 'node_modules/three/LICENSE'), 'utf8')));
  }
  sourceHashes['ui.html'] = sha(Buffer.from(ui));
});
const engineEntry = scriptText.match(/stdin:\{contents:`([\s\S]*?)`,resolveDir:root\}/);
assert(engineEntry, 'engine bundler entry is present');
const bundled = await build({ stdin: { contents: engineEntry[1], resolveDir: root }, bundle: true, format: 'iife', minify: true, write: false, target: ['es2020'], legalComments: 'inline' });
check('inline_engine_matches_fresh_bundle_of_installed_dependencies', () => assert.equal(inline.slice(0, assets.at).trim(), bundled.outputFiles[0].text.trim()));

// Execute the actual production download function against a narrow DOM adapter.
// This isolates its packaging operation and captures the real Blob it creates;
// it does not claim to exercise browser rendering or the existing HUD reset UI.
const mainSource = sources['main.js'];
const downloadStart = mainSource.indexOf('function downloadGame(){');
const downloadEnd = mainSource.indexOf('\nfunction ', downloadStart + 1);
assert(downloadStart >= 0 && downloadEnd > downloadStart, 'production download function is isolatable');
const downloadSource = mainSource.slice(downloadStart, downloadEnd);
const withoutDoctype = text => text.replace(/^<!doctype\s+html[^>]*>\s*/i, '');
async function runDownload(inputHTML, values) {
  const tag = scriptsIn(inputHTML).find(script => /\bid=["']hinako-details["']/.test(script[1]));
  assert(tag, 'details node exists');
  const attributes = new Map([...tag[1].matchAll(/([^\s=]+)=["']([^"']*)["']/g)].map(a => [a[1], a[2]]));
  const detailNode = { textContent: tag[2], hasAttribute: name => attributes.has(name), removeAttribute: name => attributes.delete(name) };
  const inertNode = { attributes: [], className: '', classList: { remove() {} }, removeAttribute() {}, setAttribute() {}, replaceChildren() {} };
  const copy = {
    querySelector: selector => selector === '#hinako-details' ? detailNode : inertNode,
    querySelectorAll: () => [],
    get outerHTML() {
      const replacement = '<script' + [...attributes].map(([name, value]) => ' ' + name + '="' + value + '"').join('') + '>' + detailNode.textContent + '</script>';
      return withoutDoctype(inputHTML).replace(tag[0], replacement);
    }
  };
  let capturedBlob = null, clicked = false, filename = null, toastText = null;
  const anchor = { click() { clicked = true; filename = this.download; } };
  const context = {
    window: values,
    document: { documentElement: { cloneNode: deep => { assert.equal(deep, true); return copy; } }, createElement: name => { assert.equal(name, 'a'); return anchor; } },
    Blob,
    URL: { createObjectURL: blob => { capturedBlob = blob; return 'blob:package-audit'; }, revokeObjectURL() {} },
    setTimeout() {}, toast: message => { toastText = message; }
  };
  new vm.Script(downloadSource + '\ndownloadGame();', { filename: 'src/main.js:downloadGame' }).runInNewContext(context, { timeout: 5000 });
  return { html: capturedBlob ? await capturedBlob.text() : null, blobType: capturedBlob?.type, clicked, filename, toastText, hasExternalDetails: attributes.has('src') };
}
const windowModels = Object.fromEntries(modelAssignments.slice(1).map(m=>[m.assignment,m.value]));
const downloaded = await runDownload(hostedHTML, windowModels);
check('hosted_download_reembeds_current_model_bytes_and_removes_src', () => {
  assert(downloaded.clicked); assert.equal(downloaded.filename, 'ricewind.html');
  assert.equal(downloaded.blobType, 'text/html;charset=utf-8'); assert(!downloaded.hasExternalDetails);
  assert.equal(withoutDoctype(downloaded.html), withoutDoctype(html));
  const downloadedScripts = scriptsIn(downloaded.html);
  for (const entry of modelAssignments.slice(1)) {
    const value = assignment(entry.assignment, downloadedScripts[0][2]).value;
    assert.equal(sha(Buffer.from(value, 'base64')), sourceModels[entry.name].sha256);
  }
});
const redownloaded = await runDownload(html, {});
check('standalone_download_preserves_its_existing_complete_inline_assets', () => {
  assert(redownloaded.clicked); assert(!redownloaded.hasExternalDetails);
  assert.equal(withoutDoctype(redownloaded.html), withoutDoctype(html));
});
const incompleteDownload = await runDownload(hostedHTML, { RICEWIND_HEAD_GLB: windowModels.RICEWIND_HEAD_GLB });
check('download_does_not_emit_an_incomplete_model_package', () => {
  assert(!incompleteDownload.clicked); assert.equal(incompleteDownload.html, null);
  assert(incompleteDownload.toastText.includes('加载完成'));
});

const standaloneArtifact = { file: 'standalone/ricewind.html', bytes: htmlBytes.length, sha256: sha(htmlBytes) };
const report = {
  version: 11, result: 'PASS', generatedAt: new Date().toISOString(), checks,
  artifacts: [...hostedFiles, standaloneArtifact],
  standalone: { ...standaloneArtifact, htmlMiB: +(htmlBytes.length / 1048576).toFixed(3), selfContained: true, externalRuntimeResources: 0, inlineScriptCount: scripts.length },
  hosted: { htmlMiB: +(hostedBytes.length / 1048576).toFixed(3), detailsMiB: +(detailsBytes.length / 1048576).toFixed(3), selfContained: false, externalRuntimeResources: 1, externalFiles: ['hinako-details.js'], blockingDetailsBeforeGame: true, recomposesExactStandalone: true, maxFileBytes: hostedLimit, everyFileUnderLimit: true },
  download: { productionFunctionExecuted: true, testEnvironment: 'Node VM with narrow DOM adapter and native Blob', exportedHTMLSha256: sha(Buffer.from(downloaded.html)), exactStandaloneContentExceptDoctype: true, removesDetailsSrc: true, missingModelGuard: true },
  sourceModules: parts, sourceSha256: sourceHashes, textures, models,
  dependencies: { three: JSON.parse(fs.readFileSync(path.join(root, 'node_modules/three/package.json'))).version, esbuild: JSON.parse(fs.readFileSync(path.join(root, 'node_modules/esbuild/package.json'))).version, bundleSha256: sha(Buffer.from(bundled.outputFiles[0].text.trim())) },
  resourceNotes: [
    'The standalone HTML contains all nine image textures and all four GLBs without any runtime download.',
    'Hosted index.html and ricewind.html keep the body GLB inline; the same-origin blocking hinako-details.js assigns the unchanged head, hair and oral GLBs before the main game script.',
    'The download button reembeds the current head/hair/oral base64 values and removes the details src attribute; the exported file is a complete offline edition.',
    'All model images remain local bufferViews; no model geometry or texture has been reduced for the hosting split.',
    'Audio is generated from cached local AudioBuffers after the start gesture; no audio files or remote fonts are required.'
  ],
  validationLimits: [
    'This verifies artifact structure, exact source hashes, embedded resources, JavaScript syntax and the isolated production download transformation. It does not certify browser rendering, character appearance or continuous animation.',
    'No browser GPU frame-rate result is inferred from this packaging audit. Arm contact remains an approximate low-poly fit; its separate report retains the measured 4.52 mm surface overlap limit.'
  ]
};
fs.mkdirSync(path.join(root, 'validation-v11'), { recursive: true });
fs.writeFileSync(path.join(root, 'validation-v11/package.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ result: report.result, checks: checks.length, hosted: report.hosted, standalone: report.standalone, embeddedTextures: textures.length, models: models.map(({ name, bytes, sha256 }) => ({ name, bytes, sha256 })), downloadVerified: true }, null, 2));
