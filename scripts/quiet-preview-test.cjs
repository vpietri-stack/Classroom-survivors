'use strict';
const assert=require('node:assert/strict');
async function openPendingPreview(page,id) {
    assert.equal(await page.locator('#preview-notes-overlay').count(),0,'preview never opens on login');
    const button=page.locator('#preview-notes-button');
    await button.locator('.preview-due-badge').waitFor();
    await button.click();
    const card=id?page.locator('[data-assigned-note-id="'+id+'"]'):page.locator('[data-assigned-note-id]').first();
    await card.click();
    await page.locator('#preview-notes-overlay iframe').waitFor();
}
async function openRecoveryChoice(page,mode) {
    await page.locator('#'+mode+'-resume-button').waitFor();
    assert.equal(await page.locator('#'+mode+'-resume-dialog').count(),0,'no recovery popup at login');
    await page.locator('#home-'+mode+'-start').click();
    await page.locator('#'+mode+'-resume-dialog').waitFor();
}
module.exports={openPendingPreview,openRecoveryChoice};
