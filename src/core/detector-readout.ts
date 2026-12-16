/** The readout uses the detector's recorded counts, not the pre-grid
 * transmission proxy or the processed image. Exclude air and unexposed pixels. */
export type DetectorReadoutInput={
 fieldMask:Uint8Array;
 lineIntegral:Float32Array;
 detectorResponse?:{measured:Float32Array}|null;
};
export function recordedTissueSignal(result:DetectorReadoutInput|null|undefined){
 const measured=result?.detectorResponse?.measured;
 if(!result||!measured)return null;
 let total=0,samples=0;
 for(let i=0;i<measured.length;i++)if(result.fieldMask[i]&&result.lineIntegral[i]>.05){
  total+=measured[i];samples++;
 }
 return {samples,mean:samples?total/samples:null};
}
