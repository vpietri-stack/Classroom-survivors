'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture } = require('./scripts/banban-browser-fixture.cjs');

test('a late history response preserves Settings, filters, and the next student', async t => {
    const { page, errors, url } = await fixture(t);
    const teacher = { id:'local-admin', name:'Local Admin', role:'admin',token:'staff-fixture' };
    const students = ['Cedar','Maple'].map(id => ({ id, studentId:id, fullName:id, login:id,
        classTime:'Sun 13:10', teacher:'Test', role:'student', book:'PU3', unit:'9', page:'107', password:id+'-fixture', analytics:[] }));
    const requests = [], pending = new Map();
    const gates = new Map(students.map(({id}) => [id, new Promise(resolve => pending.set(id, resolve))]));
    await page.route('http://localhost:7074/api/**', async route => {
        const req = route.request(), u = new URL(req.url());
        const headers = {'Access-Control-Allow-Origin':new URL(url).origin, 'Access-Control-Allow-Headers':'*',
            'Access-Control-Allow-Methods':'GET, OPTIONS'};
        if (req.method() === 'OPTIONS') return route.fulfill({headers, status:204});
        assert.equal(req.headers()['x-auth-token'],teacher.token);
        let json = {};
        if (u.pathname.endsWith('/login')) json = teacher;
        if (u.pathname.endsWith('/getStudents')) json = students;
        if (u.pathname.endsWith('/getStudentArchive')) {
            const id = u.searchParams.get('studentId');
            requests.push(id);
            await gates.get(id);
            json = id === 'Cedar' ? [{events:[{type:'session', sessionType:'study', eventId:'old',
                timestamp:'2026-11-01T01:00:00Z', data:{durationMs:90000}}]}] : [];
        }
        return route.fulfill({headers, json});
    });
    await page.addInitScript(user => sessionStorage.setItem('csStaffSession_v1',user.token),teacher);
    await page.goto(new URL('/teacher_dashboard.html',url).href);
    await page.locator('#studentsTableBody tr').filter({hasText:'Cedar'}).waitFor();
    await page.evaluate(() => {
        const open = openStudentDetail;
        window.detailLoads = {};
        openStudentDetail = id => { window.detailLoads[id] = open(id); };
    });
    const open = id => page.locator('#studentsTableBody tr').filter({hasText:id}).first().click();
    const back = () => page.locator('[onclick="backToDashboard()"]').click();
    const settings = page.locator('[data-tab="settings"]');
    const finish = id => page.evaluate(name => detailLoads[name], id);
    const results = [];
    try {
        await open('Cedar');
        await settings.click();
        await page.selectOption('#settingsPage','110');
        await page.fill('#settingsPassword','unsaved-fixture');
        pending.get('Cedar')();
        await finish('Cedar');
        results.push(await page.locator('#tabSettings').isVisible(), await page.inputValue('#settingsPage'));
        const passwordDraft = await page.inputValue('#settingsPassword');
        await back();
        await open('Maple');
        await settings.click();
        results.push(await page.locator('#detailArchiveBadge').isVisible());
        await back();
        await open('Cedar');
        await finish('Cedar');
        await page.fill('#detailDateFrom','2026-10-01');
        await settings.click();
        pending.get('Maple')();
        await finish('Maple');
        results.push(await page.locator('#tabSettings').isVisible(), await page.inputValue('#detailDateFrom'),
            await page.innerText('#detailStudentName'), await page.locator('#detailArchiveBadge').isVisible());
        assert.deepEqual(results,[true,'110',false,true,'2026-10-01','Cedar',true]);
        assert.equal(passwordDraft,'unsaved-fixture');
        assert.deepEqual(requests,['Cedar','Maple']);
        assert.deepEqual(errors,[]);
    } finally { for (const release of pending.values()) release(); }
});
