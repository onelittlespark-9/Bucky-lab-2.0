import {loadAbdomenDensity, projectAbdomenDensity} from './abdomen-density';
import {regionalScatterModel} from './detector-physics';
import {poseRegionalMesh, type RegionalMesh} from './regional-mesh';
import type {ElbowSettings} from './mesh-elbow';

export const abdomenGridSetup = {
  width: 350, height: 430, kVp: 73, mAs: 25, sidCm: 110,
  field: {x: 35, y: 0, width: 280, height: 430},
};

// Same log-signal window for both images. No adaptive contrast or sharpening.
// A separate teaching display, not the X-ray room's normal processing.
const displayMax = 12;
function display(line: Float32Array, mask: Uint8Array) {
  const rgba = new Uint8ClampedArray(line.length * 4);
  for (let i = 0; i < line.length; i++) {
    const value = mask[i] ? 12 + 232 * Math.min(1, line[i] / displayMax) : 8;
    const j = i * 4;
    rgba[j] = rgba[j + 1] = rgba[j + 2] = value;
    rgba[j + 3] = 255;
  }
  return rgba;
}

export function abdomenGridExample(model: RegionalMesh) {
  const {width, height, kVp, mAs, sidCm, field} = abdomenGridSetup;
  const pose = poseRegionalMesh(model, 'Abdomen', 'AP supine', 0, 0, 0).abdomenPose;
  const scatterModel = regionalScatterModel('Abdomen', 'AP supine', model.registration?.sourceKind);
  if (!pose || scatterModel !== 'transmitted-single-scatter') {
    throw new Error('The registered abdomen is required for this comparison');
  }
  const setup: ElbowSettings = {
    view: 'AP', flexion: 0, rotation: 0, patientX: 0, patientY: 0,
    tubeAngleDeg: 0, kVp, mAs, sidCm, field,
  };
  return [false, true].map(grid => {
    const result = projectAbdomenDensity(pose, {
      ...setup, detector: {grid, seed: 1, scatterStrength: .08, scatterModel, quantumNoise: false},
    }, width, height);
    const response = result.detectorResponse!;
    let primary = 0, scatter = 0, samples = 0;
    // Same 60×90 mm central detector patch on each image.
    for (let y = 170; y < 260; y++) for (let x = 145; x < 205; x++) {
      const i = y * width + x;
      primary += response.primary[i];
      scatter += response.scatter[i];
      samples++;
    }
    return {
      grid, primary: primary / samples, scatter: scatter / samples,
      scatterFraction: scatter / (primary + scatter),
      pixels: display(response.expectedLine, result.fieldMask),
      line: result.lineIntegral, mask: result.fieldMask,
    };
  });
}

export async function loadAbdomenGridExample() {
  const images = abdomenGridExample(await loadAbdomenDensity());
  return images.map(({grid, primary, scatter, scatterFraction, pixels}) => ({
    grid, primary, scatter, scatterFraction, pixels,
  }));
}
