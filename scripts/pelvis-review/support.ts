import type {PosedElbow} from '../../src/core/mesh-elbow';
/** Apply one support translation to all visible and attenuating positions. */
export function supportSharedPelvis(pose:PosedElbow){
 if(pose.regionalEnvelopeLayer===undefined)throw Error('Missing review envelope');
 let rear=Infinity;
 for(let i=0;i<pose.layers.length;i++)if(pose.layers[i]===pose.regionalEnvelopeLayer)
  for(let o=2;o<9;o+=3)rear=Math.min(rear,pose.positions[i*9+o]);
 if(!Number.isFinite(rear))throw Error('Missing candidate support surface');
 const liftMm=Math.max(0,8-rear);
 const positions=pose.positions.slice();
 for(let i=2;i<positions.length;i+=3)positions[i]+=liftMm;
 return {pose:{...pose,positions},liftMm};
}
