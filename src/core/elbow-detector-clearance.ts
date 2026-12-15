import {ELBOW_RECEPTOR_OFFSET_MM,type PosedElbow} from './mesh-elbow';

// The detector front is z=0. Small clearance accounts for float rounding,
// not a clinical recommendation, and the dial uses whole degrees.
export const ELBOW_PLANE_CLEARANCE_MM=.25;
export const ELBOW_AXIAL_DIAL_LIMIT_DEG=45;
// Mesh containment, not a human range-of-motion limit. At a deeper bend
// the approximate blend lets source structures pass through the skin.
export const ELBOW_MAX_SHARED_FLEXION_DEG=100;

/** Find the connected safe axial-rotation interval around zero, using
 * the actual bent exterior and internal triangles. Axial rotation leaves
 * each vertex at z = offset + A cos(angle) + B sin(angle). Intersect the
 * safe arcs instead of moving the limb away from the detector to fit.
 * Input must be the selected bend/projection at zero axial rotation and
 * zero patient translations. */
export function elbowDetectorRotationLimits(neutral:PosedElbow){
 const origin=ELBOW_RECEPTOR_OFFSET_MM,min=ELBOW_PLANE_CLEARANCE_MM;
 const dial=ELBOW_AXIAL_DIAL_LIMIT_DEG*Math.PI/180;
 let lo=-dial,hi=dial;
 for(let i=2;i<neutral.positions.length;i+=3){
  const z=neutral.positions[i],a=z-origin,b=-neutral.positions[i-1];
  if(z<min)return {min:0,max:0,clearsAtNeutral:false};
  // Skip the majority of points if their full possible circle clears.
  const radius=Math.hypot(a,b);
  if(radius<=origin-min)continue;
  const half=Math.acos((origin-min)/radius);
  const trough=Math.atan2(b,a)+Math.PI;
  // The non-clearing arc is centred at the trough. Its closest end on
  // each side of zero bounds motion without jumping through collision.
  const start=trough-half,end=trough+half;
  if(start>=0)hi=Math.min(hi,start);
  if(end<=2*Math.PI)lo=Math.max(lo,end-2*Math.PI);
 }
 return {min:Math.ceil(lo*180/Math.PI-1e-8),max:Math.floor(hi*180/Math.PI+1e-8),clearsAtNeutral:true};
}
