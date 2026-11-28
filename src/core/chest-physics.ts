// Educational polyenergetic primary-beam model, not clinical dosimetry.
// IAEA Human Health Series 15, table of mass attenuation coefficients (40/60/80 keV).
// https://www-pub.iaea.org/MTCD/Publications/PDF/Pub1479_web.pdf
// NIST ICRU-44 reference densities: https://physics.nist.gov/PhysRefData/XrayMassCoef/tab2.html
// Three representative energies approximate a filtered spectrum, not a measured tube spectrum.
export type ChestPath={envelope:number;lung:number;bone:number;vessel:number;airway:number};
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
const energies=[40,60,80],water=[.2629,.2046,.1833],cortical=[.5089,.2727,.2082];
function coefficient(e:number,table:number[]){
 const j=e<=60?0:1,t=clamp((e-energies[j])/20,0,1);
 return Math.exp(Math.log(table[j])*(1-t)+Math.log(table[j+1])*t);
}
export function chestSpectrum(kVp:number){
 const kv=clamp(kVp,50,150);
 return [.42,.55,.68].map((fraction,i)=>{
  const e=kv*fraction;
  return {weight:[.25,.5,.25][i],soft:coefficient(e,water)/10,bone:coefficient(e,cortical)*1.35/10};
 });
}
export function chestRay(path:ChestPath,spectrum:ReturnType<typeof chestSpectrum>,obliquity=1){
 // Disjoint material budget. Lung, bone and air replace envelope, not add to it.
 const envelope=Math.max(0,path.envelope),bone=clamp(path.bone,0,envelope);
 const lung=clamp(path.lung,0,envelope-bone),vessel=clamp(path.vessel,0,lung);
 const airway=clamp(path.airway,0,envelope-bone-vessel);
 const lungAir=Math.min(airway,lung-vessel),otherAir=airway-lungAir;
 const aerated=Math.max(0,lung-vessel-lungAir);
 const soft=Math.max(0,envelope-bone-lung-otherAir)+vessel;
 let transmission=0;
 for(const s of spectrum){
  // Aerated lung effective density 0.25 g/cm3, compact/marrow mixed bone 1.35.
  const tau=obliquity*(s.soft*(soft+.25*aerated)+s.bone*bone);
  transmission+=s.weight*Math.exp(-tau);
 }
 return Math.max(0,-Math.log(Math.max(1e-12,Math.min(1,transmission))));
}
export function relativeDetectorFluence(logAttenuation:number,mAs:number,sidCm:number){
 return Math.max(0,mAs)/3*Math.pow(180/Math.max(1,sidCm),2)*Math.exp(-Math.max(0,logAttenuation));
}
