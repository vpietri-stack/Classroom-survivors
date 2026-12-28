'use strict';
// A private in-memory account store. No test reads settings or uses the Azure network.
const test=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const crypto=require('node:crypto');
const path=require('node:path');
const handlers=new Map(),accounts=new Map(),events=[];
const clone=x=>structuredClone(x);
const folder=path.resolve('api/src/functions');
const env=process.env;
env.SESSION_SECRET=crypto.randomBytes(32).toString('hex');
env.REQUIRE_AUTH='true';
delete env.APP_API_KEY;
delete env.TEST_MODE;
let nextWrite=null, etag=0, reads=0;
const mark=doc=>({...clone(doc),_etag:'v'+ ++etag});
const save=doc=>accounts.set(doc.id,mark(doc));
const store={
    items:{
        query(spec) {
            const q=typeof spec==='string'?spec:spec.query;
            const params=Object.fromEntries((spec.parameters||[]).map(p=>[p.name,p.value]));
            return {fetchAll:async()=>{
                reads++;
                if(q.includes("c.role = 'bmActivity'"))return {resources:clone(events)};
                let docs=[...accounts.values()];
                if('@id' in params)docs=docs.filter(d=>d.id===params['@id']);
                if(q.includes("c.role = 'BM'"))docs=docs.filter(d=>d.role==='BM');
                if('@login' in params)docs=docs.filter(d=>d.login===params['@login']);
                if(q.includes("c.role = 'student'"))docs=docs.filter(d=>(d.role||'student')==='student');
                // Return complete documents even for projections. Check output filtering separately.
                return {resources:clone(docs)};
            }};
        },
        async create(doc) {
            if(doc.role==='bmActivity')events.push(clone(doc));else save(doc);
            return {resource:clone(doc)};
        },
        async upsert(doc){
            if(nextWrite){const hook=nextWrite;nextWrite=null;hook();}
            save(doc);
            return {resource:clone(doc)};
        }
    },
    item(id,pk){
        function current(opts){
            if(nextWrite){const hook=nextWrite;nextWrite=null;hook();}
            const d=accounts.get(id);
            assert.equal(pk,d.studentId);
            assert.equal(opts?.accessCondition?.type,'IfMatch');
            if(opts.accessCondition.condition!==d._etag)throw Object.assign(new Error('stale'),{code:412});
            return d;
        }
        return {
            read:async()=>({resource:clone(accounts.get(id))}),
            replace:async(d,opts)=>{current(opts);save(d);return {resource:clone(accounts.get(id))};},
            patch:async(ops,opts)=>{
                const d=clone(current(opts));
                for(const op of ops){
                    const key=op.path.slice(1);
                    if(op.op==='remove')delete d[key];else d[key]=op.value;
                }
                save(d);return {resource:clone(accounts.get(id))};
            }
        };
    }
};
const dbFile=require.resolve('./api/src/functions/shared/db');
require.cache[dbFile]={id:dbFile,filename:dbFile,loaded:true,exports:{getContainer:()=>store}};
const original=Module._load;
try{
    Module._load=function(name,...rest){
        if(name==='@azure/functions')return {app:{http:(name,opts)=>handlers.set(name,opts.handler)}};
        return original.call(this,name,...rest);
    };
    for(const name of ['login','getStudents','changePassword','updateAvatar','manageBms','updateStudent','addStudent','saveAnalytics']){
        const file=path.join(folder,name+'.js');
        if(require('node:fs').existsSync(file))require(file);
    }
}finally{Module._load=original;}
const auth=require('./api/src/functions/shared/auth');
const secret=crypto.randomBytes(16).toString('hex');
const sealed=auth.hashPassword(secret);
function fixture(){
    env.REQUIRE_AUTH='true';
    accounts.clear();events.length=0;nextWrite=null;reads=0;
    for(const [id,role,partition] of [['one','student',undefined],['two','student',null],['owner','admin','owner'],['manager','BM','manager'],['guide','teacher','guide']]){
        save({id,role,login:id,fullName:'Fixture '+id,password:sealed,analytics:[],sessionCount:3,
            ...(partition!==undefined?{studentId:partition}:{})});
    }
}
const sign=(id,ttl=300)=>auth.signToken({sub:id,role:accounts.get(id).role},env.SESSION_SECRET,ttl);
async function send(name,token,body,query={}){
    const action=handlers.get(name);assert.ok(action,name+' handler missing');
    const headers=new Headers(token?{'X-Auth-Token':token}:{});
    return action({headers,method:body?'POST':'GET',query:new URLSearchParams(query),json:async()=>clone(body)},
        {log(){},warn(){},error(){}});
}
const privateKeys=/(?:password|sessionRevision|recoveryGrant|secret|passwordHash|codeHash|credentialVersion|geoSamples|_etag)$/i;
function sanitized(doc) {
    if(!doc||typeof doc!=='object')return;
    for(const [k,v] of Object.entries(doc)){
        assert.equal(privateKeys.test(k),false,'Unexpected private field '+k);
        sanitized(v);
    }
}
function concurrentSave(){
    const d=accounts.get('one');
    save({...d,sessionCount:d.sessionCount+1,analytics:[...d.analytics,{eventId:'late-work',type:'session'}]});
}
test.beforeEach(fixture);

test('A renamed student can resume ordinary password sign-in and save only their original work',async()=>{
    const before=sign('one');
    const edit=await send('updateStudent',sign('owner'),{studentId:'one',fields:{login:'renamed'}});
    assert.equal(edit.status,200);
    const pending={studentId:'one',events:[{ownerId:'one',type:'session',eventId:'during-rename'}]};
    assert.equal((await send('saveAnalytics',before,pending)).status,401);
    assert.equal((await send('login',null,{id:'two',login:'renamed',password:secret})).status,401);
    const login=await send('login',null,{id:'one',password:secret});
    assert.equal(login.status,200); assert.equal(login.jsonBody.login,'renamed');
    const save=()=>send('saveAnalytics',login.jsonBody.token,pending);
    assert.deepEqual((await save()).jsonBody.addedEventIds,['during-rename']);
    assert.deepEqual((await save()).jsonBody.duplicateEventIds,['during-rename']);
    assert.equal(accounts.get('one').analytics.length,1);
    assert.equal(accounts.get('two').analytics.length,0);
    assert.ok(!handlers.has('studentRecovery'));
});

test('Existing password lookup is restricted to current authorized staff; other views and sessions stay closed', async()=>{
    save({...accounts.get('one'),password:'fixture-visible',recoveryGrant:{codeHash:'hidden'},sessionRevision:'change',geoSamples:[{}]});
    for(const who of ['owner','manager','guide']){
        for(const params of [{},{studentId:'one'},{view:'dashboard'}]){
            const r=await send('getStudents',sign(who),null,{...params,includeSecure:'true'});
            assert.equal(r.status,200);
            const rows=r.jsonBody.students||r.jsonBody;
            assert.equal(rows.find(s=>s.id==='one').password,'fixture-visible');
            rows.forEach(({password,...safe})=>sanitized(safe));
            const plain=await send('getStudents',sign(who),null,params);
            sanitized(plain.jsonBody);
        }
    }
    const res=await send('getStudents',sign('two'),null,{studentId:'one',includeSecure:'true'});
    assert.deepEqual(res.jsonBody.map(s=>s.id),['two']);sanitized(res.jsonBody);
    env.REQUIRE_AUTH='false';
    assert.equal((await send('getStudents',null,null,{includeSecure:'true'})).status,401);
    assert.equal((await send('getStudents',sign('owner',-1))).status,401);
});

test('Teacher can change a student password without logging password values or affecting other students',async()=>{
    const before=sign('one'), other=sign('two');
    const r=await send('updateStudent',sign('owner'),{studentId:'one',fields:{password:secret+'changed',page:'8'}});
    assert.equal(r.status,200); assert.equal(accounts.get('one').password,secret+'changed');
    assert.equal(accounts.get('one').page,'8'); sanitized(r.jsonBody);
    assert.equal((await send('getStudents',before)).status,401);
    assert.equal((await send('login',other)).status,200);
    assert.equal((await send('login',null,{id:'one',password:secret})).status,401);
    assert.equal((await send('login',null,{id:'one',password:secret+'changed'})).status,200);
    assert.equal((await send('updateStudent',sign('two'),{studentId:'two',fields:{password:'no'}})).status,403);
    events.push({role:'bmActivity',action:'update_student',details:{studentId:'one',changes:{password:{from:'hidden',to:'hidden'},page:{from:1,to:2}}}});
    const log=await send('manageBms',sign('owner'),null,{action:'logs'});
    sanitized(log.jsonBody);
    assert.equal((await send('updateStudent',sign('owner'),{studentId:'manager',fields:{login:'other'}})).status,403);
});

test('A verified student sign-in preserves existing lookup, conditionally, without losing newly saved progress',async()=>{
    nextWrite=concurrentSave;
    let r=await send('login',null,{login:'one',password:secret});
    assert.equal(r.status,409);
    r=await send('login',null,{login:'one',password:secret});
    assert.equal(r.status,200);sanitized(r.jsonBody);
    assert.equal(accounts.get('one').password,secret);
    assert.equal(accounts.get('one').analytics[0].eventId,'late-work');
    assert.equal((await send('login',null,{login:'one',id:'two',password:secret})).status,401);
    assert.equal((await send('login',null,{id:'owner',password:secret})).status,200);
    assert.equal(accounts.get('owner').password,sealed);
});

test('A forced change and a simultaneous avatar edit preserve the latest saved exercise',async()=>{
    const id='one';
    const token=sign(id);
    nextWrite=concurrentSave;
    const avatar={id,avatar:'🐱'};
    const conflict=await send('updateAvatar',token,avatar);
    assert.ok([200,409].includes(conflict.status));
    assert.equal(accounts.get(id).sessionCount,4);
    assert.equal((await send('updateAvatar',token,avatar)).status,200);
    save({...accounts.get(id),password:secret,needsPasswordChange:true});
    const fresh=await send('login',null,{id,password:secret});
    assert.equal(fresh.status,200);
    assert.equal((await send('updateAvatar',fresh.jsonBody.token,avatar)).status,401);
    const change=()=>send('changePassword',fresh.jsonBody.token,{id,newPassword:secret+'changed'});
    nextWrite=concurrentSave;
    let reply=await change();if(reply.status===409)reply=await change();
    assert.equal(reply.status,200);
    assert.equal(accounts.get(id).sessionCount,5);
    assert.equal(accounts.get(id).needsPasswordChange,false);
    assert.equal(accounts.get(id).password,secret+'changed');
    const lookup=await send('getStudents',sign('owner'),null,{studentId:id,includeSecure:'true'});
    assert.equal(lookup.jsonBody[0].password,secret+'changed');
    assert.equal((await send('login',token)).status,401);
    assert.equal((await send('login',reply.jsonBody.token)).status,200);
    assert.equal((await send('updateAvatar',token,avatar)).status,401);
});
test('New students keep existing readable school passwords and a fresh session scope',async()=>{
    const r=await send('addStudent',sign('owner'),{id:'new',login:'new',password:secret,fullName:'Fixture'});
    assert.equal(r.status,201);sanitized(r.jsonBody);
    assert.equal(accounts.get('new').password,secret);
    assert.ok(accounts.get('new').sessionRevision);
});









test('Revocation invalidates both a previous dashboard session and its refresh',async()=>{
    const token=sign('manager');
    assert.equal((await send('login',token)).status,200);
    const res=await send('manageBms',sign('owner'),{action:'changePassword',bmId:'manager',password:secret+'x'});
    assert.equal(res.status,200);
    assert.equal((await send('login',token)).status,401);
    assert.equal((await send('getStudents',token)).status,401);
    assert.equal((await send('login',null,{login:'manager',password:secret+'x'})).status,200);
});

test('Changing a sign-in rule blocks old sessions even after reverting the rule',async()=>{
    const edit=fields=>send('updateStudent',sign('owner'),{studentId:'one',fields});
    const login=()=>send('login',null,{id:'one',password:secret});
    const before=sign('one'),sibling=sign('two');
    nextWrite=concurrentSave;
    assert.equal((await edit({needsPasswordChange:true})).status,409);
    assert.equal((await edit({needsPasswordChange:true})).status,200);
    const challenge=(await login()).jsonBody.token;
    assert.equal((await edit({needsPasswordChange:false})).status,200);
    assert.equal((await send('login',before)).status,401);
    assert.equal((await send('changePassword',challenge,{id:'one',newPassword:secret+'other'})).status,401);
    const current=(await login()).jsonBody.token;
    assert.equal((await edit({login:'renamed'})).status,200);
    assert.equal((await edit({login:'one'})).status,200);
    assert.equal((await send('login',current)).status,401);
    assert.equal((await send('login',sibling)).status,200);
    assert.equal(accounts.get('one').analytics[0].eventId,'late-work');
    sanitized(events);
});
