import assert from 'node:assert/strict';
import {roomSurfaceNormals} from '../src/core/room-surface-normals';

// Two differently tilted pairs of incident faces, with no shared vertices.
// Inserting one island first must not alter lighting on the other.
const a=Float32Array.of(0,0,0,2,0,0,0,2,0,2,0,0,2,2,1,0,2,0);
const b=Float32Array.of(20,0,0,22,0,0,20,2,1,22,0,0,22,2,2,20,2,1);
const local=roomSurfaceNormals(a),other=roomSurfaceNormals(b);
assert.notDeepEqual(local,roomSurfaceNormals(a,{passes:0}),'Noncoplanar neighbours must smooth');
assert.deepEqual(roomSurfaceNormals(Float32Array.from([...a,...b])),Float32Array.from([...local,...other]));
assert.deepEqual(roomSurfaceNormals(Float32Array.from([...b,...a])),Float32Array.from([...other,...local]));
// In a single connected quad, triangle order must not change the smoothed
// vector at any particular corner, including the repeated shared vertices.
const swap=(x:Float32Array)=>Float32Array.from([...x.slice(9),...x.slice(0,9)]);
const reordered=roomSurfaceNormals(swap(a));
for(const [i,n] of swap(local).entries())assert.ok(Math.abs(reordered[i]!-n)<1e-6);
for(let k=0;k<local.length;k+=3)assert.ok(Math.abs(Math.hypot(local[k]!,local[k+1]!,local[k+2]!)-1)<1e-6);
console.log('Connected optical normals smooth locally and stay independent of triangle and island order.');
