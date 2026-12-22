'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { chromium } = require('playwright-core');

test('a controlling worker retries only transient code failures before dependent scripts execute', async t => {
    const requests = {};
    const server = http.createServer((req,res) => {
        const url = req.url;
        requests[url] = (requests[url] || 0) + 1;
        res.setHeader('Cache-Control','no-store');
        if (url === '/') return res.writeHead(200,{'Content-Type':'text/html'}).end('<!DOCTYPE html><body>');
        if (url === '/sw.js') return res.writeHead(200,{'Content-Type':'text/javascript'}).end(fs.readFileSync('sw.js'));
        if (url === '/first.js' && requests[url] === 1) return res.writeHead(503).end();
        if (url === '/second.js' && requests[url] === 1) return res.writeHead(200,{'Content-Type':'text/html'}).end('<html>failure</html>');
        if (url === '/first.js' || url === '/second.js') {
            return res.writeHead(200,{'Content-Type':'text/javascript'}).end(url === '/first.js'
                ? 'window.result = ["first"]' : 'window.result.push("second")');
        }
        if (url === '/missing.js') return res.writeHead(404).end();
        return res.writeHead(503).end();
    });
    // Windows may assign an ephemeral port Chromium intentionally blocks (e.g. 1723).
    // Bind this isolated loopback fixture to an unblocked high port instead.
    for (let attempt=0;;attempt++) {
        const port=49152+Math.floor(Math.random()*16384);
        try {
            await new Promise((resolve,reject)=>{
                const failed=error=>reject(error);
                server.once('error',failed);
                server.listen(port,'127.0.0.1',()=>{server.off('error',failed);resolve();});
            });
            break;
        } catch(error) {
            if(attempt>=19||!['EADDRINUSE','EACCES'].includes(error.code))throw error;
        }
    }
    t.after(() => { server.closeAllConnections(); server.close(); });
    const browser = await chromium.launch({executablePath: process.env.BANBAN_CHROMIUM || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.evaluate(async () => {
        await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {timeout:8000});
    const result = await page.evaluate(async () => {
        const load = src => new Promise(resolve => {
            const script = document.createElement('script');
            script.async = false;
            script.src = src;
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.head.appendChild(script);
        });
        const outcomes = await Promise.all(['/first.js','/second.js','/unavailable.js','/missing.js'].map(load));
        await fetch('/third.js?bb_asset_probe=1');
        await fetch('/api/saveAnalytics',{method:'POST',body:'{}'});
        return {outcomes,order:window.result};
    });
    assert.deepEqual(result,{outcomes:[true,true,false,false],order:['first','second']});
    for (const file of ['/first.js','/second.js','/unavailable.js']) assert.equal(requests[file],2,file);
    for (const file of ['/missing.js','/third.js?bb_asset_probe=1','/api/saveAnalytics']) assert.equal(requests[file],1,file);
});
