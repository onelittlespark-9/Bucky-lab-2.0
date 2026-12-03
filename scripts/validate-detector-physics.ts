import assert from 'node:assert/strict';
import {simulateDetector} from '../src/core/detector-physics';
const w=64,h=64,n=w*h,line=new Float32Array(n).fill(2),mask=new Uint8Array(n).fill(1);
const base={grid:false,seed:13,incidentCounts:12000,quantumNoise:false};
const a=simulateDetector(line,mask,w,h,base),g=simulateDetector(line,mask,w,h,{...base,grid:true}),k=32*w+32;
assert.ok(a.scatter[k]>0&&g.scatter[k]<a.scatter[k]&&g.primary[k]<a.primary[k]&&g.displayLine[k]>a.displayLine[k]);
assert.ok(Math.abs(a.expectedLine[0]-a.expectedLine[k])<.00001,'uniform exposures must not gain a bright receptor rim');
const narrow=mask.map((_,i)=>i%w<32?1:0),c=simulateDetector(line,narrow,w,h,base);
assert.equal(c.measured[k],0);assert.equal(c.displayLine[k],0);
assert.ok(c.scatter[32*w+16]<a.scatter[32*w+16]);
const opts={...base,quantumNoise:true,scatterStrength:0};
const high=simulateDetector(line,mask,w,h,opts),low=simulateDetector(line,mask,w,h,{...opts,incidentCounts:1200});
function variance(v:Float32Array){const m=v.reduce((a,b)=>a+b,0)/v.length;return v.reduce((a,b)=>a+(b-m)**2,0)/v.length;}
assert.ok(variance(low.displayLine)>variance(high.displayLine)*3);
assert.deepEqual(high.measured,simulateDetector(line,mask,w,h,opts).measured);
assert.ok(high.measured.some((v,i)=>v!==simulateDetector(line,mask,w,h,{...opts,seed:14}).measured[i]));
console.log('Detector quantum noise, grid transmission, scatter and collimation passed.');
