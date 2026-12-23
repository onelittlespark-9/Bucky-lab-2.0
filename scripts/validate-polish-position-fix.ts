import assert from 'node:assert/strict';
import {POSITION_FIX_CASES} from '../src/core/position-fix';
import pl from '../src/i18n/pl.json';
const dict:Record<string,string>=pl;
for(const c of POSITION_FIX_CASES) for(const key of ['name','problem','watch','steps'] as const){
 assert.ok(dict[c[key]]&&dict[c[key]]!==c[key],`Missing translation: ${c.id} ${key}`);
}
console.log(`${POSITION_FIX_CASES.length*4} case entries across ${POSITION_FIX_CASES.length} Position Fix exercises translated.`);
