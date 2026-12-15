// Offline review only. Read the exact two worktrees, do not alter either renderer.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import type {ElbowModel,ElbowSettings,PosedElbow} from '../src/core/mesh-elbow';

const [prior,current,asset,output]=process.argv.slice(2);
assert.ok(prior&&current&&asset&&output,'Arguments: #50 worktree, exact main worktree, elbow pack, output directory');
const pack=await readFile(asset);
assert.equal(createHash('sha256').update(pack).digest('hex'),'00d3f4f2332878849fd6dc8e5ee2b880ff16b4f14462994bfbb26b724fd706a6');
const load=async (worktree:string,commit:string)=>{
 const r=resolve(worktree);
 assert.equal(execFileSync('git',['-C',r,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),commit);
 assert.equal(execFileSync('git',['-C',r,'status','--porcelain','--','src'],{encoding:'utf8'}).trim(),'','Source files must be pristine');
 return import(pathToFileURL(resolve(r,'src/core/mesh-elbow.ts')).href) as Promise<{
  decodePackedElbow:(p:ArrayBuffer)=>ElbowModel;
  poseElbowWithEnvelope:(m:ElbowModel,s:ElbowSettings,k?:'interpolated')=>PosedElbow;
  elbowEnvelopeDisplay:(p:PosedElbow,n:number)=>{skin:{positions:Float32Array}};
 }>;
};
const live=await load(current,'f21705d42898bebf3adaa84f6f693fbcda01e23f'), smoother=await load(prior,'ee8b95d33581b8c796dc48b3f39beb52e1faa3b1');
const liveModel=live.decodePackedElbow(Uint8Array.from(pack).buffer),smoothModel=smoother.decodePackedElbow(Uint8Array.from(pack).buffer);
const bytes=(a:Float32Array)=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const cases=[['AP',0,0],['Lateral',0,0],['Lateral',20,0],['Lateral',40,0],['Lateral',60,0],['Lateral',70,0],['Lateral',80,0],['Lateral',90,0],['Lateral',90,17],['Lateral',91,0],['Lateral',92,0],['Lateral',93,0],['Lateral',94,0],['Lateral',95,0],['Lateral',100,0],['Lateral',115,0],['Lateral',130,0]] as const;
await mkdir(output,{recursive:true});
for(const [view,flexion,rotation] of cases){
 const s:ElbowSettings={view,flexion,rotation,patientX:0,patientY:0,kVp:58,mAs:3,sidCm:110,field:{x:0,y:0,width:300,height:240},detector:{grid:false,seed:1}};
 const a=live.poseElbowWithEnvelope(liveModel,s), b=smoother.poseElbowWithEnvelope(smoothModel,s,'interpolated'),n=9*liveModel.triangles.length;
 assert.deepEqual(a.positions.subarray(0,n),b.positions.subarray(0,n),'Compare the same exact posed internal triangles');
 for(const [name,skin] of [['live',live.elbowEnvelopeDisplay(a,1).skin.positions],['draft50',smoother.elbowEnvelopeDisplay(b,1).skin.positions]] as const){
  await writeFile(resolve(output,`${name}-${view}-${flexion}-${rotation}.f32`),bytes(skin));
 }
}
await writeFile(resolve(output,'cases.json'),JSON.stringify(cases));
