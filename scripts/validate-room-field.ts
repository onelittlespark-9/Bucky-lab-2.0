import assert from 'node:assert/strict';
import {fieldGeometry,roomBeam} from '../src/core/room-geometry';

for(const parallel of [false,true]){
 for(const sid of [700,1800,2000]){
  for(const angle of [-25,0,25]){
   const g={sidMm:sid,sourceDistanceMm:sid,detectorWidthMm:350,detectorHeightMm:430,
    tubeAngleDeg:angle,beam:'horizontal' as const,parallel,field:{x:60,y:10,width:30,height:40}};
   const beam=fieldGeometry(g),elevation=roomBeam(g);
   assert.ok(Math.abs(beam.centre[0]-87.5)<1e-8&&Math.abs(beam.centre[1]-86)<1e-8);
   assert.equal(elevation.fieldCentreMm,-beam.centre[1]);
   const centreOrigin=beam.rayOrigin(beam.centre);
   for(const depth of [0,100,220]){
    const fraction=depth/sid;
    const cx=beam.centre[0]*(1-fraction)+centreOrigin[0]*fraction;
    const cy=beam.centre[1]*(1-fraction)+centreOrigin[1]*fraction;
    assert.ok(beam.containsPoint(cx,cy,depth));
    const scale=parallel?1:1-fraction;
    for(const sign of [-1,1]){
     assert.ok(beam.containsPoint(cx+sign*(52.5*scale-.01),cy,depth));
     assert.ok(!beam.containsPoint(cx+sign*(52.5*scale+.01),cy,depth));
     assert.ok(beam.containsPoint(cx,cy+sign*(86*scale-.01),depth));
     assert.ok(!beam.containsPoint(cx,cy+sign*(86*scale+.01),depth));
    }
   }
   assert.ok(!beam.containsPoint(...beam.source));
   assert.ok(!beam.containsPoint(beam.centre[0],beam.centre[1],-1));
  }
 }
}
console.log('Off-centre field, focal spot, SID, tube angle and surface intersection checks passed.');
