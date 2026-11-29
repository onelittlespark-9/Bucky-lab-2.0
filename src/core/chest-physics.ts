// Educational polyenergetic primary-beam model, not clinical dosimetry.
// IAEA Human Health Series 15, table of mass attenuation coefficients (40/60/80 keV).
// https://www-pub.iaea.org/MTCD/Publications/PDF/Pub1479_web.pdf
// NIST ICRU-44 reference densities: https://physics.nist.gov/PhysRefData/XrayMassCoef/tab2.html
// Three representative energies approximate a filtered spectrum, not a measured tube spectrum.
export type ChestPath={envelope:number;lung:number;bone:number;vessel:number;airway:number;fat?:number;lungIntermediate?:number;lungDense?:number};
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
const energies=[30,40,60,80],water=[.3612,.2629,.2046,.1833],cortical=[.9534,.5089,.2727,.2082],adipose=[.2959,.2353,.1961,.1794];
function coefficient(e:number,table:number[]){
 const j=e<=40?0:e<=60?1:2,t=clamp((e-energies[j])/(energies[j+1]-energies[j]),0,1);
 return Math.exp(Math.log(table[j])*(1-t)+Math.log(table[j+1])*t);
}
export function chestSpectrum(kVp:number){
 const kv=clamp(kVp,50,150);
 return [.42,.55,.68].map((fraction,i)=>{
  const e=kv*fraction;
  return {weight:[.25,.5,.25][i],soft:coefficient(e,water)/10,bone:coefficient(e,cortical)*1.35/10,cortex:coefficient(e,cortical)*1.92/10,fat:coefficient(e,adipose)*.95/10};
 });
}
export function chestRay(path:ChestPath,spectrum:ReturnType<typeof chestSpectrum>,obliquity=1){
 // Disjoint material budget. Lung, bone and air replace envelope, not add to it.
 const envelope=Math.max(0,path.envelope),bone=clamp(path.bone,0,envelope);
 const lung=clamp(path.lung,0,envelope-bone),vessel=clamp(path.vessel,0,lung);
 const airway=clamp(path.airway,0,envelope-bone-vessel);
 const lungAir=Math.min(airway,lung-vessel),otherAir=airway-lungAir;
 const aerated=Math.max(0,lung-vessel-lungAir);
 // Density classes substitute for, rather than add to, the aerated lung budget.
 const dense=clamp(path.lungDense??0,0,aerated),intermediate=clamp(path.lungIntermediate??0,0,aerated-dense);
 const lungWaterEquivalent=.25*(aerated-dense-intermediate)+.35*intermediate+.70*dense;
 const residual=Math.max(0,envelope-bone-lung-otherAir),fat=clamp(path.fat??0,0,residual),soft=residual-fat+vessel;
 let transmission=0;
 for(const s of spectrum){
  // Aerated lung effective density 0.25 g/cm3, compact/marrow mixed bone 1.35.
  const tau=obliquity*(s.soft*(soft+lungWaterEquivalent)+s.bone*bone+s.fat*fat);
  transmission+=s.weight*Math.exp(-tau);
 }
 return Math.max(0,-Math.log(Math.max(1e-12,Math.min(1,transmission))));
}
export function relativeDetectorFluence(logAttenuation:number,mAs:number,sidCm:number){
 return Math.max(0,mAs)/3*Math.pow(180/Math.max(1,sidCm),2)*Math.exp(-Math.max(0,logAttenuation));
}

// Regional synthetic material budget: the residual outer envelope is adipose-
// equivalent tissue, not a segmented fat layer. Bone chord shell is an
// educational approximation, not a cortical thickness measurement.
export function regionalRay(envelope:number,bone:number,muscle:number,cortex:number,spectrum:ReturnType<typeof chestSpectrum>,obliquity=1,backgroundSoftFraction=0){
 const b=clamp(bone,0,Math.max(0,envelope)),m=clamp(muscle,0,Math.max(0,envelope-b)),c=clamp(cortex,0,b),fat=Math.max(0,envelope-b-m);
 let transmission=0;
 for(const s of spectrum)transmission+=s.weight*Math.exp(-obliquity*(s.cortex*c+s.bone*(b-c)*.75+s.soft*(m+fat*backgroundSoftFraction)+s.fat*fat*(1-backgroundSoftFraction)));
 return Math.max(0,-Math.log(Math.max(1e-12,Math.min(1,transmission))));
}

/** Single-source disjoint material paths, unlike the fitted atlas.
 * Pulmonary veins, cardiac tissue and cartilage are already soft-tissue
 * residual; airway air replaces envelope independently of lung. */
export function registeredChestRay(path:ChestPath,spectrum:ReturnType<typeof chestSpectrum>,obliquity=1){
 const envelope=Math.max(0,path.envelope),bone=clamp(path.bone,0,envelope);
 const air=clamp(path.airway,0,envelope-bone),lung=clamp(path.lung,0,envelope-bone-air);
 const dense=clamp(path.lungDense??0,0,lung),intermediate=clamp(path.lungIntermediate??0,0,lung-dense);
 const fat=clamp(path.fat??0,0,envelope-bone-air-lung),soft=envelope-bone-air-lung-fat;
 const lungWater=.25*(lung-dense-intermediate)+.35*intermediate+.70*dense;
 let transmission=0;
 for(const s of spectrum)transmission+=s.weight*Math.exp(-obliquity*(s.soft*(soft+lungWater)+s.bone*bone+s.fat*fat));
 return Math.max(0,-Math.log(Math.max(1e-12,Math.min(1,transmission))));
}
