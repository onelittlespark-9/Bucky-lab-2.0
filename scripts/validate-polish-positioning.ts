import assert from 'node:assert/strict';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import messages from '../src/i18n/pl.json';
const catalogue:Record<string,string>=messages;
let count=0;
for(const p of RADIOGRAPHIC_POSITIONS)for(const source of [...p.patientInstructions,...p.pose.notes]){
 assert.ok(catalogue[source]&&catalogue[source]!==source,`Missing reviewed Polish instruction: ${p.id}: ${source}`);
 count++;
}
console.log(`${count} instruction and pose-note occurrences across ${RADIOGRAPHIC_POSITIONS.length} standard projections have reviewed Polish text.`);
