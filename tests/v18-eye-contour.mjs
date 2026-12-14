// Inspect the aperture cut by facial-rig.js, independently of iris size or lighting.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';

const source = readFileSync('src/facial-landmarks.js', 'utf8');
const window = {};
runInNewContext(source, {window});
const {eyes} = window.HINAKO_FACE_LANDMARKS;
assert.equal(eyes.length, 2);
const rounded = value => +value.toFixed(4);
function measure({name, upper, lower, centre}) {
  // Order both sides from the tear duct to the temple.
  assert.equal(upper.length, lower.length);
  const arc = upper.map(([x, y], i) => {
    assert.equal(x, lower[i][0]);
    return {x: Math.abs(x), y, height: y - lower[i][1]};
  });
  if (centre[0] < 0) arc.reverse();
  const start = arc[0], end = arc.at(-1), width = end.x - start.x;
  assert.equal(start.height, 0);
  assert.equal(end.height, 0);
  assert(arc.slice(1).every((p, i) => p.x > arc[i].x));
  assert(arc.slice(1, -1).every(p => p.height > 0));
  const max = Math.max(...arc.map(p => p.height));
  const apex = arc.reduce((a, b) => b.y > a.y ? b : a);
  const x = start.x + 0.75 * width;
  const i = arc.findIndex(p => p.x >= x);
  const a = arc[i-1], b = arc[i], t = (x - a.x) / (b.x - a.x);
  const outer = a.height + (b.height - a.height) * t;
  // Measure how far the lid bows above a straight line to the outer canthus.
  const chord = apex.y + (end.y - apex.y) * (x - apex.x) / (end.x - apex.x);
  const bow = a.y + (b.y - a.y) * t - chord;
  assert(Math.abs(apex.x - Math.abs(centre[0])) < 0.07 * width, name + ' off-center apex');
  assert(max / width > 0.415 && max / width < 0.49, name + ' aperture aspect ratio');
  assert(outer / max > 0.69 && outer / max < 0.84, name + ' outer lid taper');
  assert(bow / width > 0.025, name + ' straight upper lid');
  return {name, widthMm: rounded(width * 1000), maxHeightMm: rounded(max * 1000),
    outerHeightMm: rounded(outer * 1000), outerRatio: rounded(outer / max),
    upperBowMm: rounded(bow * 1000)};
}
const results = eyes.map(measure);
assert(Math.abs(results[0].outerRatio - results[1].outerRatio) < 0.06);
const report = {passed: true, method: 'Neutral lid landmarks in head space. Outer sample at 75% from tear duct to temple. Bow relative to apex-to-corner chord.',
  sha256: createHash('sha256').update(source).digest('hex'), results};
const dir = join(process.env.RICEWIND_VALIDATION_DIR || 'validation-v21', 'eyes');
mkdirSync(dir, {recursive: true});
writeFileSync(join(dir, 'contour.json'), JSON.stringify(report, null, 2) + '\n');
console.log(results);
