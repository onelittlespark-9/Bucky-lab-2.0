import type {PosedElbow} from './mesh-elbow';
/** Clinical frontal chest images are viewed facing the patient. The acquisition
 * buffer and room remain in tube/receptor coordinates. Use anatomical labels,
 * never the shape or apparent position of the heart, to establish laterality. */
export function frontalChest(region:string,projection:string){return region==='Chest'&&/^(AP|PA)\b/i.test(projection)}
export function chestDisplayOrientation(pose:PosedElbow,projection:string):{flip:boolean;leftX:number;rightX:number}|null{
 if(!frontalChest('Chest',projection))return null;
 const names=pose.chestLayerNames??[],left=names.indexOf('lung_l'),right=names.indexOf('lung_r');
 if(left<0||right<0)return null;
 const bounds=(layer:number)=>{let lo=Infinity,hi=-Infinity;for(let i=0;i<pose.layers.length;i++)if(pose.layers[i]===layer)for(let k=0;k<9;k+=3){const x=pose.positions[i*9+k];lo=Math.min(lo,x);hi=Math.max(hi,x)}return (lo+hi)/2};
 const leftX=bounds(left),rightX=bounds(right);
 if(!Number.isFinite(leftX)||!Number.isFinite(rightX)||Math.abs(leftX-rightX)<1)return null;
 return {flip:leftX<rightX,leftX,rightX};
}
/** A presentation-only transform: every pixel including the collimation mask
 * moves together. Never reflect the 3D patient or modify acquisition settings. */
export function orientRadiograph(pixels:Uint8ClampedArray,w:number,h:number,flip:boolean):Uint8ClampedArray{
 if(!flip)return pixels;
 if(pixels.length!==w*h*4)throw Error('Invalid radiograph dimensions');
 const out=new Uint8ClampedArray(pixels.length);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const src=(y*w+x)*4,dst=(y*w+w-1-x)*4;out[dst]=pixels[src];out[dst+1]=pixels[src+1];out[dst+2]=pixels[src+2];out[dst+3]=pixels[src+3]}
 return out;
}
