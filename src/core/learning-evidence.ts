// Shared detector coordinate for the reconstruction and its optional review overlay.
export const FOREARM_OFF_RECEPTOR_MM=75;
export const ABDOMEN_LATERAL_EDGE_FRACTION=.25;

// Fixed matched PA review on the same 350 × 430 mm registered receptor.
export const PA_REVIEW_LOWER_EDGE_MM=343;
export function paReviewField(width:number,height:number,tight:boolean){
 return {x:0,y:0,width,height:tight?Math.min(height,PA_REVIEW_LOWER_EDGE_MM):height};
}
