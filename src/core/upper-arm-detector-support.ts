import type {PosedElbow} from './mesh-elbow';

// The patient side of either the upright or tabletop receptor is +z.
// This small margin avoids floating-point contact at z=0.
const clearanceMm=.25;

/** Keep the fixed upper-arm source in front of the receptor as one rigid
 * body. Other examinations and already-clear poses are returned untouched.
 * Resolve before choosing display layers or projecting detector rays. */
export function supportUpperArmAtDetector(pose:PosedElbow){
 if(pose.radiographRegion!=='Shoulder'&&pose.radiographRegion!=='Humerus')return {pose,correctionMm:0};
 let nearest=Infinity;
 for(let i=2;i<pose.positions.length;i+=3)nearest=Math.min(nearest,pose.positions[i]);
 const correctionMm=Math.max(0,clearanceMm-nearest);
 if(correctionMm===0)return {pose,correctionMm};
 const positions=pose.positions.slice();
 for(let i=2;i<positions.length;i+=3)positions[i]+=correctionMm;
 return {pose:{...pose,positions},correctionMm};
}
