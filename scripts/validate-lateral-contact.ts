import assert from 'node:assert/strict';
import {correctLateralReviewContact,nearestLateralSkin,REVIEW_DETECTOR_MARGIN_MM} from '../src/core/lateral-detector-contact';
import type {PosedElbow} from '../src/core/mesh-elbow';

const detector={detectorWidthMm:2,detectorHeightMm:2}; // housing footprint ±11 mm
const fixture=(skin:number[]):PosedElbow=>{
 const positions=Float32Array.of(...skin,0,0,-25,2,0,-25,0,2,-25);
 return {positions,colours:new Float32Array(positions.length),layers:Uint16Array.of(0,1),chestLayerNames:['skin','bone']};
};
const crossing=fixture([-20,0,10,20,0,-10,-20,3,10]);
const expected=[11,0,-5.5]; // minimum occurs on the clipped housing edge
assert.deepEqual(nearestLateralSkin(crossing,detector),expected);
const fixed=correctLateralReviewContact(crossing,detector);
assert.equal(fixed.correctionMm,5.5+REVIEW_DETECTOR_MARGIN_MM);
assert.equal(nearestLateralSkin(fixed.pose,detector)?.[2],REVIEW_DETECTOR_MARGIN_MM);
// Every tissue, including hidden bone, undergoes the same depth translation.
for(let i=0;i<fixed.pose.positions.length;i++){
 assert.equal(fixed.pose.positions[i]-crossing.positions[i],i%3===2?fixed.correctionMm:0);
}
assert.equal(fixed.pose.layers,crossing.layers);
assert.equal(fixed.pose.colours,crossing.colours);
assert.equal(correctLateralReviewContact(fixed.pose,detector).pose,fixed.pose,'Reapplying settled contact does not move it again');
const missed=fixture([-20,20,10,20,20,-10,-20,23,10]);
assert.equal(nearestLateralSkin(missed,detector),null);
assert.equal(correctLateralReviewContact(missed,detector).pose,missed,'No repositioning when skin misses housing');
const clear=fixture([0,0,8,1,0,7,0,1,8]);
assert.equal(correctLateralReviewContact(clear,detector).pose,clear,'Keep an already clear pose');
console.log('Lateral contact: finite edge, missed housing, identity and common rigid depth correction passed.');
