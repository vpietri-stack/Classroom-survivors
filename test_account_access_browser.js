'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture,profile}=require('./scripts/banban-browser-fixture.cjs');

function loginForm(page) {return page.locator('#loginOverlay');}
async function login(page,id,password='practice'){
    await page.locator('#login-username').fill(id);
    await page.locator('#login-password').fill(password);
    await loginForm(page).getByRole('button',{name:'登录',exact:true}).click();
}
async function students(t){
    const state={expired:false,force:false,block:false};
    const resumes=[],saves=[],calls=[];
    const b=await fixture(t,async(route,u,r)=>{
        if(!u.pathname.startsWith('/__banban_local/api/'))return false;
        assert.ok(!u.searchParams.has('authToken')&&!u.searchParams.has('appKey'));
        const data=r.method()==='POST'?r.postDataJSON():{};
        const reply=(json,status=200)=>route.fulfill({status,json});
        const token=r.headers()['x-auth-token'];
        if(u.pathname.endsWith('/login')){
            const id=data.id||data.login;
            if(data.resume){
                resumes.push({id,own:token==='session-'+id,withPassword:Object.hasOwn(data,'password')});
                if(state.expired || token!=='session-'+id){await reply({},401);return true;}
            }
            const {password,...user}=profile(id);
            if(state.renamed){
                if(id!=='pear'||data.login!==undefined){await reply({},401);return true;}
                user.login='new-pear';
            }
            await reply({...user,fullName:id,token:'session-'+id,needsPasswordChange:state.force});
        } else if(u.pathname.endsWith('/saveAnalytics')){
            for(const e of data.events||[])if(e.type==='session')saves.push({id:e.eventId,owner:e.ownerId,token:token||data.authToken});
            if(state.block)await route.abort();else if(state.expired)await reply({},401);else await reply({addedEventIds:(data.events||[]).map(e=>e.eventId),srSeq:data.srSeq});
        } else if(u.pathname.endsWith('/changePassword')){
            state.force=false;await reply({success:true,token:'after-change'});
        } else if(u.pathname.endsWith('/updateAvatar')){
            calls.push({action:'avatar',rotated:token==='after-change'});
            await reply({success:true});
        } else return false;
        return true;
    });
    await b.page.addInitScript(()=>{
        window.beaconChecks=[];
        Object.defineProperty(navigator,'sendBeacon',{value:(url,body)=>{
            const u=new URL(url,location.href);
            if(u.pathname.endsWith('/saveAnalytics'))window.beaconChecks.push({noQuery:!u.search,hasBody:!!body?.size});
            return true;
        }});
    });
    await b.page.goto(b.url);await b.page.waitForFunction(()=>window.studentBoot?.ready);
    return {...b,state,resumes,calls,saves};
}

test('A student can select either sibling without a stored password, a shared token, or credentials in the URL', async t=>{
    const {page,errors,resumes,state,saves}=await students(t);
    await login(page,'pear');
    await page.locator('#home-study-start').waitFor();
    await page.evaluate(()=>goBackToProfiles());
    await page.evaluate(()=>showLoginScreen(false));
    await login(page,'plum');
    await page.locator('#home-study-start').waitFor();
    const snapshot=await page.evaluate(()=>{
        const users=JSON.parse(localStorage.savedUsers);
        return {ids:users.map(u=>u.id).sort(),clean:users.every(u=>!Object.hasOwn(u,'password')&&!Object.hasOwn(u,'token')),
            global:!!localStorage.getItem('csSessionToken')};
    });
    assert.deepEqual(snapshot,{ids:['pear','plum'],clean:true,global:false});
    state.block=true;
    const id=await page.evaluate(async()=>{
        const id=queueSessionEvent('uno',{totalTimeSec:180});
        await flushAnalyticsViaBeacon();
        await flushAnalytics({foreground:true});
        goBackToProfiles();
        return id;
    });
    const beacons=await page.evaluate(()=>window.beaconChecks);
    assert.ok(beacons.length>0&&beacons.every(b=>b.noQuery&&b.hasBody));
    state.block=false;
    for(const user of ['pear','plum']){
        await page.locator('#profile-list').getByText(user,{exact:true}).click();
        await page.getByText('Hello, '+user+'!').waitFor();
        if(user==='pear')await page.evaluate(()=>goBackToProfiles());
    }
    await page.waitForFunction(id=>sessionSaveConfirmed(id),id);
    assert.ok(resumes.length>=2&&resumes.every(r=>r.own&&!r.withPassword));
    assert.ok(saves.length&&saves.every(e=>e.id===id&&e.owner==='plum'&&e.token==='session-plum'));
    state.expired=true;
    await page.evaluate(()=>goBackToProfiles());
    await page.locator('#profile-list').getByText('pear',{exact:true}).click();
    await loginForm(page).waitFor();
    assert.equal(await page.locator('#login-username').inputValue(),'pear');
    assert.equal(await page.evaluate(()=>_offlineFallback),false);
    assert.deepEqual(errors,[]);
});

test('An old profile upgrades on verified sign-in, then a forced change uses the replacement session',async t=>{
    const {page,errors,state,calls}=await students(t);
    state.force=true;
    await page.evaluate(u=>localStorage.setItem('savedUsers',JSON.stringify([u])),profile('pear'));
    await page.reload();
    await page.locator('#profile-list').getByText('pear',{exact:true}).click();
    await page.locator('#new-password').fill('test-secret-after');
    await page.locator('#changePasswordOverlay button').click();
    await page.locator('#avatarSelectionOverlay button').first().tap();
    await page.locator('#home-study-start').waitFor();
    assert.ok(calls.some(r=>r.action==='avatar'&&r.rotated));
    assert.equal(await page.evaluate(()=>Object.hasOwn(JSON.parse(localStorage.savedUsers)[0],'password')||
        !!document.getElementById('new-password').value),false);
    assert.deepEqual(errors,[]);
});

test('The ordinary login has no teacher-reset workflow',async t=>{
    const {page,errors}=await students(t);
    assert.equal(await page.locator('#family-reset-start').count(),0);
    await login(page,'pear');await page.locator('#home-study-start').waitFor();
    assert.deepEqual(errors,[]);
});

test('The verified dashboard retains the existing password lookup and escapes row content',async t=>{
    const ids=['pear','plum'], requests=[];
    const {page,errors,url}=await fixture(t,async(route,u,r)=>{
        if(u.pathname==='/config.js'){
            const src=require('node:fs').readFileSync('config.js','utf8');
            await route.fulfill({contentType:'text/javascript',body:src.replace('http://localhost:7074/api','/__banban_local/api')});return true;
        }
        const send=json=>route.fulfill({json});
        if(u.pathname.endsWith('/login')){
            assert.equal(r.headers()['x-auth-token'],'staff-only');
            await send({id:'boss',role:'admin',fullName:'Demo',token:'staff-only'});
        }else if(u.pathname.endsWith('/getStudents')){
            requests.push(u.searchParams.get('includeSecure')==='true');
            await send(ids.map(id=>({...profile(id),password:id==="pear"?"'<>test":"plum-secret",fullName:id,analytics:[],targets:[]})));
        }else if(u.pathname.endsWith('/getStudentArchive'))await send([]);
        else if(u.pathname.endsWith('/classCalendar'))await send({events:[]});
        else return false;
        return true;
    });
    await page.addInitScript(()=>sessionStorage.setItem('csStaffSession_v1','staff-only'));
    await page.goto(url.replace('index.html','teacher_dashboard.html'));
    await page.waitForFunction(()=>allStudents.length===2);
    const row=page.locator('#studentsTableBody tr').filter({hasText:'pear'});
    await row.locator('[data-row-password]').click();
    assert.equal(await row.locator('[data-visible]').innerText(),"'<>test");
    await row.locator('[data-row-password]').click();
    assert.equal(await row.locator('[data-visible]').getAttribute('data-visible'),'false');
    await page.evaluate(async()=>{await openStudentDetail('pear');switchTab('settings')});
    assert.equal(await page.locator('#settingsPassword').inputValue(),"'<>test");
    assert.equal(await page.locator('#studentRecovery').count(),0);
    assert.ok(requests.length&&requests.every(Boolean));assert.deepEqual(errors,[]);
});

test('An interrupted save can resume normal password sign-in without losing original work after a rename', async t=>{
    const {page,errors,state,saves}=await students(t);
    await login(page,'pear');await page.locator('#home-study-start').waitFor();
    state.renamed=true;state.expired=true;
    const event=await page.evaluate(async()=>{const id=queueSessionEvent('uno',{totalTimeSec:190});await flushAnalytics({foreground:true});return id;});
    assert.equal(await page.evaluate(id=>sessionSaveConfirmed(id),event),false);
    await page.evaluate(()=>showReloginOverlay());
    assert.equal(await page.locator('#reloginReset').count(),0);
    state.expired=false;await page.locator('#reloginPwd').fill('practice');await page.locator('#reloginSubmit').tap();
    await page.waitForFunction(id=>sessionSaveConfirmed(id),event);
    assert.ok(saves.length>=2&&saves.every(r=>r.owner==='pear'&&r.id===event));
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.savedUsers).find(u=>u.id==='pear').login),'new-pear');
    assert.deepEqual(errors,[]);
});
