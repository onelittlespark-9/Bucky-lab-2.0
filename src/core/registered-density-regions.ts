// Only rigid projections whose source coverage is available. Do not silently
// replace articulated regions with a fixed scan or claim open-mouth positioning.
export const REGISTERED_DENSITY_REGIONS=['Abdomen','Pelvis','Lumbar spine','Thoracic spine','Cervical spine'] as const;
export type RegisteredDensityRegion=typeof REGISTERED_DENSITY_REGIONS[number];
export function registeredDensityRegion(region:string,projection=''):region is RegisteredDensityRegion {
 return (REGISTERED_DENSITY_REGIONS as readonly string[]).includes(region)&&!(region==='Cervical spine'&&/odontoid|open mouth/i.test(projection));
}
export const densityRegionSlug=(region:RegisteredDensityRegion)=>region.toLowerCase().replaceAll(' ','-');
