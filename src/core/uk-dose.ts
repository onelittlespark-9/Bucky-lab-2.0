// Educational adult radiography estimates, not calibrated clinical dosimetry.
// UKHSA NDRLs (11 December 2025), table 4, converted Gy cm² -> mGy cm².
export const ukDoseSources = {
 ndrl:'https://www.gov.uk/government/publications/diagnostic-radiology-national-diagnostic-reference-levels-ndrls/ndrl',
 background:'https://www.gov.uk/government/publications/medical-radiation-patient-doses/patient-dose-information-guidance',
 flight:'https://www.gov.uk/government/publications/ionising-radiation-dose-comparisons/ionising-radiation-dose-comparisons',
 coefficients:'https://pubmed.ncbi.nlm.nih.gov/1438564/'
};
const ndrl:Record<string,number>={'chest-pa-erect':77,'chest-ap':92,'abdomen-ap-supine':1700,'pelvis-ap':1600,'cspine-ap':96,'cspine-lateral':110,'lspine-ap':1400,'lspine-lateral':2100,'tspine-ap':610,'tspine-lateral':950,'shoulder-ap':90,'hand-pa':22,'knee-ap':54,'knee-lateral':56};
// Illustrative adult regional factors (mSv/Gy cm²). Trunk approximation informed by UK NRPB;
// peripheral factors are order-of-magnitude teaching assumptions, not published coefficients.
const factors:Record<string,number>={'Chest':.21,'Abdomen':.21,'Pelvis':.21,'Cervical spine':.21,'Lumbar spine':.21,'Thoracic spine':.21,'Facial bones':.04,'Shoulder':.07,'Hip':.12,'Humerus':.01,'Femur':.02,'Elbow':.003,'Forearm':.002,'Wrist':.001,'Hand':.001,'Knee':.002,'Tibia/fibula':.002,'Ankle':.001,'Foot':.001};
export function estimateDose(id:string,region:string,kvp:number,mas:number,sid:number,widthMm:number,heightMm:number){
 // Illustrative output 0.05 mGy/mAs at 80 kVp and 100 cm, fixed filtration.
 const areaCm2=Math.max(0,widthMm)*Math.max(0,heightMm)/100;
 const airKerma=.05*(kvp/80)**2*mas*(100/Math.max(1,sid))**2;
 const dap=airKerma*areaCm2;
 const factor=factors[region];
 const effectiveMicroSv=factor===undefined?null:dap*factor;
 return {dap,areaCm2,effectiveMicroSv,backgroundDays:effectiveMicroSv===null?null:effectiveMicroSv/(2100/365),flightEquivalent:effectiveMicroSv===null?null:effectiveMicroSv/80,ndrl:ndrl[id]??null};
}
export function meanTissueTransmission(result:{fieldMask:Uint8Array;lineIntegral:Float32Array}|null|undefined){
 if(!result)return null;
 let sum=0,n=0;
 for(let i=0;i<result.fieldMask.length;i++)if(result.fieldMask[i]&&result.lineIntegral[i]>.05){sum+=Math.exp(-result.lineIntegral[i]);n++;}
 return n?100*sum/n:null;
}
