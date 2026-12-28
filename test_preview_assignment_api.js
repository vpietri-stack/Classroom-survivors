'use strict';
const assert=require('node:assert/strict'),Module=require('node:module');
const {matches,unauthorized}=require('./api/src/functions/shared/auth');
let handler,token={sub:'admin_fixture',role:'admin'},race=false,patchCount=0;
let row={id:'student_fixture',studentId:'student_fixture',role:'student',book:'PU3',unit:'9',page:'107',previewAssignments:[],previewNotes:{'pu3-u9-p111':{version:1,completedAt:'2026-12-20T06:00:00Z'}},srState:{vocab:{bored:{interval:2}}},_etag:'1'};
const container={items:{query:()=>({fetchAll:async()=>({resources:[structuredClone(row)]})}),create:async()=>({})},item:(id,pk)=>({patch:async(ops,opts)=>{
 assert.equal(id,row.id);assert.equal(pk,row.studentId);patchCount++;
 if(race){race=false;row._etag='race';throw {code:412};}
 if(ops.some(op=>op.path==='/previewAssignments'))assert.equal(opts.accessCondition.condition,row._etag);
 for(const op of ops){assert.equal(op.op,'set');row[op.path.slice(1)]=structuredClone(op.value);}
 row._etag+='x';return {resource:structuredClone(row)};
}})};
const old=Module._load;Module._load=function(name,parent,main){
 if(name==='@azure/functions')return {app:{http:(_n,o)=>handler=o.handler}};
 if(parent?.filename.endsWith('updateStudent.js')){
  if(name==='./shared/db')return {getContainer:()=>container};
  if(name==='./shared/validateApiKey')return {validateApiKey:()=>true};
  if(name==='./shared/auth')return {matches,unauthorized,requireAuth:()=>({token}),forbidden:()=>({status:403}),publicUser:u=>u};
 }
 return old.call(this,name,parent,main);
};
require('./api/src/functions/updateStudent');Module._load=old;
const assign=(ids,expected=[])=>handler({json:async()=>({studentId:row.id,fields:{previewAssignments:ids},expectedPreviewAssignments:expected})},{error:console.error});
(async()=>{
 token={sub:row.id,role:'student'};assert.equal((await assign(['pu3-u9-p111'])).status,403);assert.equal(patchCount,0);
 token={sub:'admin_fixture',role:'admin'};
 assert.equal((await assign(['invalid'])).status,400);assert.equal((await assign(Array(21).fill('pu3-u9-p111'))).status,400);
 assert.equal((await assign(['pu3-u9-p111','pu3-u9-p109','pu3-u9-p111'])).status,200);
 assert.deepEqual(row.previewAssignments,['pu3-u9-p111','pu3-u9-p109']);assert.equal(row.page,'107');assert.ok(row.previewNotes['pu3-u9-p111']);assert.equal(row.srState.vocab.bored.interval,2);
 assert.equal((await assign(['pu3-u9-p107'],[])).status,409);
 race=true;assert.equal((await assign([],row.previewAssignments)).status,409);assert.equal(row.previewAssignments.length,2);
 assert.equal((await assign([],row.previewAssignments)).status,200);assert.deepEqual(row.previewAssignments,[]);assert.ok(row.previewNotes['pu3-u9-p111']);
 token={sub:row.id,role:'student'};assert.equal((await handler({json:async()=>({studentId:row.id,fields:{book:'PU3',unit:'9',page:'111'}})},{error:console.error})).status,200);assert.equal(row.page,'111');assert.ok(row.previewNotes['pu3-u9-p111']);assert.deepEqual(row.previewAssignments,[]);
 row.sessionRevision='changed';
 const stalePlacement={json:async()=>({studentId:row.id,fields:{book:'PU1',unit:'1',page:'1'}})};
 assert.equal((await handler(stalePlacement,{error:console.error})).status,401);
 assert.equal(row.page,'111');
 console.log('Actual updateStudent handler: authorization, bounded list, optimistic concurrency, placement and completion independence passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
