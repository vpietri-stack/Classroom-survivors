'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture}=require('./scripts/banban-browser-fixture.cjs');
const admin={id:'local-admin',login:'localadmin',fullName:'Local Admin',role:'admin'};
const originalToken='fixture-admin-password-session', resumedToken='fixture-admin-resumed-session';
const key='csRememberedAdmin_v1:';
test('trusted admin is explicitly remembered, resumes online in a fresh tab, and can be forgotten',async t=>{
    let mode='success', passwordCalls=0, resumeCalls=0, lastResume=null, dashboardCalls=0;
    async function api(route,u,req,headers={}) {
        if(!u.pathname.endsWith('/login')) return false;
        const header=req.headers()['x-auth-token'];
        if(req.method()==='GET') {
            dashboardCalls++;
            assert.ok([originalToken,resumedToken].includes(header),'dashboard uses only its validated staff token');
            await route.fulfill({headers,json:{...admin,token:header}});
            return true;
        }
        const body=req.postDataJSON();
        if(body.resume) {
            resumeCalls++;lastResume={body,header};
            assert.deepEqual(body,{id:admin.id,resume:true});
            assert.equal(header,originalToken,'only scoped remembered admin token, never sibling token');
            if(mode==='expired') await route.fulfill({headers,status:401,body:'Expired'});
            else if(mode==='offline') await route.fulfill({headers,status:503,body:'Unavailable'});
            else if(mode==='wrong-role') await route.fulfill({headers,json:{...admin,role:'student',token:resumedToken}});
            else await route.fulfill({headers,json:{...admin,token:resumedToken}});
        } else {
            passwordCalls++;
            assert.deepEqual(body,{login:admin.login,password:'fixture-password'});
            await route.fulfill({headers,json:{...admin,token:originalToken}});
        }
        return true;
    }
    const {page,url,errors}=await fixture(t,api);
    const context=page.context(),origin=new URL(url).origin;
    await context.route('http://localhost:7074/api/**',async route=>{
        const req=route.request(),u=new URL(req.url());
        const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type,x-app-key,x-auth-token','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
        if(req.method()==='OPTIONS') return route.fulfill({headers,status:204});
        if(await api(route,u,req,headers)) return;
        return route.fulfill({headers,json:u.pathname.endsWith('/getStudents')?[]:{}});
    });
    await page.goto(url);
    // One password login through the real student-facing entry point.
    await page.locator('#login-username').fill(admin.login);
    await page.locator('#login-password').fill('fixture-password');
    await page.locator('#loginOverlay .game-btn.bg-red-600').click();
    await page.waitForURL(/teacher_dashboard\.html/);
    const remember=page.locator('#rememberAdminBtn');
    await remember.waitFor();
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null,'private browser opt-in is explicit');
    await remember.click();
    assert.equal(await remember.innerText(),'Forget this browser');
    const record=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    assert.deepEqual(record,{id:admin.id,login:admin.login,name:admin.fullName,role:'admin',token:originalToken});
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('savedUsers')||'[]').some(u=>u.role==='admin')),false);
    await page.evaluate(()=>{
        localStorage.setItem('savedUsers',JSON.stringify([{id:'s1',name:'Sibling',role:'student',avatar:'🐱',login:'s1'}]));
        localStorage.setItem('csStudentSession_v1::s1','fixture-student-token');
        localStorage.setItem('csAnalyticsQueue_s1','[{\"eventId\":\"keep\"}]');
    });
    await page.locator('#switchAdminProfileBtn').click();
    await page.waitForURL(/index\.html/);
    await page.locator('[data-remembered-admin]').waitFor();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('csStaffSession_v1')),null);
    assert.equal(await page.evaluate(()=>getSessionToken()),null,'remembered admin token must not be active in picker');
    await page.close();
    // A new tab has only the persistent local record. No password needed.
    let p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url);
    await p.locator('[data-remembered-admin]').waitFor();
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('csStaffSession_v1')),null);
    assert.equal(await p.locator('#profile-list').getByText('Sibling',{exact:true}).count(),1);
    mode='offline';p.once('dialog',d=>d.accept());
    await p.locator('[data-remembered-admin]').click();
    await p.waitForFunction(()=>!window.authLoading);
    assert.ok(p.url().includes('/index.html'));
    assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),record);
    mode='success';
    await p.locator('[data-remembered-admin]').click();
    await p.waitForURL(/teacher_dashboard\.html/);
    await p.locator('#switchAdminProfileBtn').waitFor();
    assert.equal(passwordCalls,1);
    assert.equal(resumeCalls,2);
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('csStaffSession_v1')),resumedToken);
    assert.equal(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).token,key),originalToken,'no permanent rolling remembered token');
    assert.ok(dashboardCalls>=2);
    await p.locator('#switchAdminProfileBtn').click();
    await p.locator('[data-remembered-admin]').waitFor();
    mode='expired';
    await p.locator('[data-remembered-admin]').click();
    await p.locator('#loginOverlay').waitFor();
    assert.equal(await p.locator('#login-username').inputValue(),admin.login);
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
    assert.equal(await p.evaluate(()=>localStorage.getItem('csStudentSession_v1::s1')),'fixture-student-token');
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('csAnalyticsQueue_s1'))[0].eventId),'keep');
    // Re-authenticate, and reject an unexpected server role even with a token.
    await p.locator('#login-password').fill('fixture-password');
    await p.locator('#loginOverlay .game-btn.bg-red-600').click();
    await p.waitForURL(/teacher_dashboard\.html/);
    await p.locator('#rememberAdminBtn').click();
    await p.locator('#switchAdminProfileBtn').click();
    await p.locator('[data-remembered-admin]').waitFor();
    mode='wrong-role';
    await p.locator('[data-remembered-admin]').click();
    await p.locator('#loginOverlay').waitFor();
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('csStaffSession_v1')),null);
    // Dashboard Logout is a real forget; the picker Forget button also works.
    mode='success';
    await p.locator('#login-password').fill('fixture-password');
    await p.locator('#loginOverlay .game-btn.bg-red-600').click();
    await p.waitForURL(/teacher_dashboard\.html/);
    await p.locator('#rememberAdminBtn').click();
    await p.locator('[onclick="logoutTeacher(true)"]').click();
    await p.waitForURL(/index\.html/);
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
    await p.evaluate(([k,r])=>localStorage.setItem(k,JSON.stringify(r)),[key,record]);
    await p.reload();
    await p.locator('[data-forget-admin]').click();
    assert.equal(await p.locator('[data-remembered-admin]').count(),0);
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
    assert.equal(await p.locator('#profile-list').getByText('Sibling',{exact:true}).count(),1);
    assert.deepEqual(errors,[]);
    console.log('Remembered admin: trusted opt-in, new tab, verified resume, expired/role checks, offline safety, logout and forget, student isolation.');
});