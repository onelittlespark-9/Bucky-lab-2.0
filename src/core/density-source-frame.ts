type V=[number,number,number];
export const DENSITY_ROOM_CONTEXT_FRAME='minus-source-x_plus-source-z_plus-source-y';
export const DENSITY_ROOM_CONTEXT_DIR='registered-room-context-v2';

/** The density rays and source-derived surfaces use this same room basis.
 * Positive room z points towards the tube; increasing source Y is anterior. */
export function densitySourcePoint(x:number,y:number,z:number,[sx,sy,sz]:V,[cx,cy,cz]:V=[0,0,0]):V{
 return [-(x-cx)*sx,(z-cz)*sz,(y-cy)*sy];
}
