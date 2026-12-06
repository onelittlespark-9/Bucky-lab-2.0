// Optical skin shading shared by the room and the tube-eye preview.
// Use a broad matte light without a hard crease at perpendicular normals.
// Opposite directions remain equal until all anatomy sources agree on winding.
export function patientSurfaceTone(lightDot:number):number{
 const u=Math.min(1,Math.abs(lightDot));
 return .69+.31*u*u*(3-2*u);
}
