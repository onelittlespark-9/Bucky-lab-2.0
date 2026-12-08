import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions.ts';

const knownStatuses=['functional baseline','positioning only','comparative review passed'] as const;
type Stage=typeof knownStatuses[number];
type Evidence={revision:string;pose:string;images:string;checks:string};
type Entry={id:string;milestone:'R1'|'R2'|'R3'|'T1'|'T2';status:Stage;nextGate:string;evidence?:Evidence;opticalEvidence?:Evidence;boundedEvidence?:Evidence};
const ledger=JSON.parse(readFileSync(new URL('../docs/radiography-realism-coverage.json',import.meta.url),'utf8')) as {baseline:string;views:Entry[]};
const commit=/^[a-f0-9]{40}$/;
assert.match(ledger.baseline,commit,'The functional baseline must pin an exact revision');
assert.ok(Array.isArray(ledger.views),'Expected a projection list');
const byId=new Map(ledger.views.map(r=>[r.id,r]));
const catalogue=new Set(RADIOGRAPHIC_POSITIONS.map(p=>p.id));
assert.equal(byId.size,ledger.views.length,'Duplicate qualification IDs');
assert.deepEqual([...byId.keys()].sort(),[...catalogue].sort(),'Update the qualification ledger whenever the projection catalogue changes');
for(const row of ledger.views){
 assert.ok(knownStatuses.includes(row.status),'Unrecognised status: '+row.id);
 assert.ok(['R1','R2','R3','T1','T2'].includes(row.milestone),'Missing owning milestone: '+row.id);
 assert.ok(typeof row.nextGate==='string'&&row.nextGate.trim().length>12,'Missing projection acceptance criterion: '+row.id);
 if(row.opticalEvidence){
  assert.match(row.opticalEvidence.revision,commit,'Optical evidence must pin an exact revision: '+row.id);
  for(const key of ['pose','images','checks'] as const)assert.ok(row.opticalEvidence[key]?.trim(),'Missing '+key+' optical evidence: '+row.id);
 }
 if(row.boundedEvidence){
  assert.match(row.boundedEvidence.revision,commit,'Bounded evidence must pin an exact revision: '+row.id);
  for(const key of ['pose','images','checks'] as const)assert.ok(row.boundedEvidence[key]?.trim(),'Missing '+key+' bounded evidence: '+row.id);
 }
 if(row.status==='comparative review passed'){
  assert.ok(row.evidence,'Comparative review needs evidence: '+row.id);
  assert.match(row.evidence.revision,commit,'Evidence must pin an exact revision: '+row.id);
  for(const key of ['pose','images','checks'] as const)assert.ok(row.evidence[key]?.trim(),'Missing '+key+' evidence: '+row.id);
 }
}
const counts=Object.fromEntries(knownStatuses.map(s=>[s,ledger.views.filter(r=>r.status===s).length]));
console.log('Radiography realism ledger: '+JSON.stringify({total:catalogue.size,...counts}));
const held=ledger.views.filter(v=>v.status==='positioning only').map(v=>v.id);
if(held.length)console.log('Positioning-only limits: '+held.join(', '));
if(process.argv.includes('--require-reviewed')){
 const remaining=ledger.views.filter(v=>v.status!=='comparative review passed').map(v=>v.id);
 if(remaining.length){console.error('Comparative realism review still open: '+remaining.join(', '));process.exitCode=1;}
}
