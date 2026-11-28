export const MESH_REGIONS=['Forearm','Wrist','Hand','Knee','Tibia/fibula','Ankle','Foot','Facial bones','Shoulder','Humerus','Hip','Femur','Pelvis','Cervical spine','Thoracic spine','Lumbar spine','Chest','Abdomen'] as const;
export type MeshRegion=typeof MESH_REGIONS[number];
export const meshRegion=(region:string):region is MeshRegion=>(MESH_REGIONS as readonly string[]).includes(region);
export const meshSlug=(region:MeshRegion)=>region.toLowerCase().replace(/[^a-z]+/g,'-');
