import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {densityMesh} from '../src/core/abdomen-density';
import {abdomenGridExample, abdomenGridSetup} from '../src/core/abdomen-grid-example';

const root = 'public/anatomy/registered-abdomen';
const meta = JSON.parse(readFileSync(root + '/source.json', 'utf8'));
const bytes = readFileSync(root + '/density.bin');
assert.equal(createHash('sha256').update(bytes).digest('hex'), meta.sha256);
const anatomy = densityMesh({
  region: 'Abdomen', dimensions: meta.dimensions, spacingMm: meta.spacingMm, centre: meta.centre,
  hu: Int16Array.from({length: bytes.length / 2}, (_, i) => bytes.readInt16LE(2 * i)),
});
const [without, withGrid] = abdomenGridExample(anatomy);
assert.equal(without.grid, false);
assert.equal(withGrid.grid, true);
assert.deepEqual(without.line, withGrid.line, 'Pre-grid primary attenuation must not change');
assert.deepEqual(without.mask, withGrid.mask, 'Both runs must use identical collimation');
const {width, height, field} = abdomenGridSetup;
assert.equal(withGrid.mask.reduce((sum, v) => sum + v, 0), field.width * field.height);
assert.equal(withGrid.pixels.length, 4 * width * height);
assert.ok(without.primary > 0 && without.scatter > 0);
assert.ok(Math.abs(withGrid.primary / without.primary - .72) < 1e-6);
assert.ok(Math.abs(withGrid.scatter / without.scatter - .18) < 1e-6);
assert.ok(withGrid.scatterFraction > 0 && withGrid.scatterFraction < without.scatterFraction);
assert.equal(without.pixels[0], withGrid.pixels[0], 'Outside the field must look the same');
const mean = (pixels: Uint8ClampedArray, x0: number, x1: number, y0: number, y1: number) => {
  let sum = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += pixels[4 * (y * width + x)];
  return sum / ((x1 - x0) * (y1 - y0));
};
const contrast = (pixels: Uint8ClampedArray) => mean(pixels, 159, 182, 90, 325) - mean(pixels, 192, 246, 110, 315);
assert.ok(contrast(withGrid.pixels) > contrast(without.pixels) + 2,
  'The same display scale must preserve the measured increase in central-to-lateral separation');
console.log({without: {primary: without.primary, scatter: without.scatter, fraction: without.scatterFraction},
  withGrid: {primary: withGrid.primary, scatter: withGrid.scatter, fraction: withGrid.scatterFraction},
  contrast: [contrast(without.pixels), contrast(withGrid.pixels)]});
