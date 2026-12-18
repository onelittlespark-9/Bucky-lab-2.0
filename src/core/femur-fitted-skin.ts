import {femurFitAngles,femurFitProfiles,femurFitStartMm,femurFitStepMm} from './femur-fit-profiles';

const smooth=(v:number)=>{const t=Math.min(1,Math.max(0,v));return t*t*(3-2*t);};

/** Keep the closed registered shell topology and crop ends. Fit the thigh
 * and knee-side contour to human template sections. A small conservative
 * retention of the aligned exterior protects prominent soft tissue. */
export function fitFemurSkin(shell:Float32Array){
 const out=shell.slice(),last=femurFitProfiles.length-1;
 for(let i=0;i<shell.length;i+=3){
  const x=shell[i],y=shell[i+1],z=shell[i+2];
  const row=(y-femurFitStartMm)/femurFitStepMm;
  const blend=smooth((y+315)/70)*smooth((90-y)/50);
  if(row<0||row>=last||!blend)continue;
  const low=Math.floor(row),f=row-low,a=femurFitProfiles[low],b=femurFitProfiles[low+1];
  const sample=(k:number)=>a[k]+(b[k]-a[k])*f;
  const cx=sample(0),cz=sample(1),sx=sample(2),sz=sample(3);
  const u=(x-cx)/sx,v=(z-cz)/sz,r=Math.hypot(u,v);
  if(r<.12)continue;
  const polar=((Math.atan2(v,u)*femurFitAngles/(2*Math.PI))+femurFitAngles)%femurFitAngles;
  const theta=Math.floor(polar),t=polar-theta;
  const q=sample(4+theta)*(1-t)+sample(4+(theta+1)%femurFitAngles)*t;
  const fitted=.24*r+.76*q;
  const ratio=1+blend*(fitted/r-1);
  out[i]=cx+(x-cx)*ratio;
  out[i+2]=cz+(z-cz)*ratio;
 }
 return out;
}
