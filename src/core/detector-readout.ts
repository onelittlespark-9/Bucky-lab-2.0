/** The readout uses the detector's recorded counts, not the pre-grid
 * transmission proxy or processed image. Exclude air, unexposed pixels and
 * samples shadowed by the physical receptor marker. */
export type CapturedTissueInput={
 fieldMask:Uint8Array;
 lineIntegral:Float32Array;
 receptorMarkerMask?:Uint8Array;
};
export type DetectorReadoutInput=CapturedTissueInput&{
 detectorResponse?:{measured:Float32Array}|null;
};
export function capturedTissueClass(result:CapturedTissueInput,i:number){
 if(!result.fieldMask[i]||!(result.lineIntegral[i]>.05))return 'none';
 return result.receptorMarkerMask?.[i]?'marker':'tissue';
}
export function recordedTissueSignal(result:DetectorReadoutInput|null|undefined){
 const measured=result?.detectorResponse?.measured;
 if(!result||!measured)return null;
 let total=0,samples=0,maskedTissueSamples=0;
 for(let i=0;i<measured.length;i++){
  const kind=capturedTissueClass(result,i);
  if(kind==='tissue'){total+=measured[i];samples++;}
  else if(kind==='marker')maskedTissueSamples++;
 }
 return {samples,mean:samples?total/samples:null,...(maskedTissueSamples?{maskedTissueSamples}:{})};
}
