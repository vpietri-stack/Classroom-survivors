const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const functionsDir = path.join(__dirname, 'api', 'src', 'functions');
const hooks = {};
const env = {};
const signKey = 'a'.repeat(64);
const app = {
    hook: {
        preInvocation(handler) { hooks.before = handler; },
        postInvocation(handler) { hooks.after = handler; }
    }
};
vm.runInNewContext(fs.readFileSync(path.join(functionsDir, 'corsHooks.js'), 'utf8'), {
    process: { env },
    require(name) {
        return name === '@azure/functions' ? { app } : require(path.join(functionsDir, name));
    }
});

async function invoke({ origin, method = 'POST', functionName = 'login', contentType = 'application/json', diagnostic = false }) {
    const headers = new Headers({ 'Content-Type': contentType });
    if (origin !== undefined) headers.set('Origin', origin);
    let called = false;
    const context = {
        inputs: [{ headers, method }],
        invocationContext: { functionName, options: { trigger: { type: 'httpTrigger' } } },
        functionHandler: async () => {
            called = true;
            return { status: 401 };
        }
    };
    hooks.before(context);
    context.result = await context.functionHandler();
    hooks.after(context);
    if (diagnostic) return context.result.headers;
    return { called, status: context.result.status, allowOrigin: context.result.headers['Access-Control-Allow-Origin'] };
}

async function main() {
    const config = require('./staticwebapp.config.json');
    const [preflight] = config.routes;
    const hostDefaults = require('./api/host.json').extensions.http.customHeaders;
    const legacyOrigin = 'https://vpietri-stack.github.io';
    assert.equal(preflight.route, '/api/*');
    assert.equal(preflight.headers['Access-Control-Allow-Origin'], '*');
    assert.match(preflight.headers['Access-Control-Allow-Headers'], /X-Auth-Token/);
    assert.ok(!preflight.headers['Access-Control-Allow-Credentials']);
    assert.deepEqual(hostDefaults, preflight.headers);
    assert.notEqual(config.globalHeaders['Access-Control-Allow-Origin'], '*');

    for (const origin of ['https://banban.quest', 'https://vpietri-stack.github.io', 'http://localhost:7074']) {
        assert.deepEqual(await invoke({ origin }), { called: true, status: 401, allowOrigin: origin });
    }
    assert.deepEqual(await invoke({}), { called: true, status: 401, allowOrigin: legacyOrigin });
    for (const origin of ['https://banban.quest.example', 'http://banban.quest', 'null']) {
        assert.deepEqual(await invoke({ origin }), { called: false, status: 403, allowOrigin: legacyOrigin });
    }
    assert.deepEqual(await invoke({
        origin: 'null', functionName: 'saveAnalytics', contentType: 'text/plain;charset=UTF-8'
    }), { called: true, status: 401, allowOrigin: legacyOrigin });
    for (const request of [
        { origin: 'null', functionName: 'saveAnalytics' },
        { origin: 'null', contentType: 'text/plain' },
        { origin: 'https://banban.quest.example', functionName: 'saveAnalytics', contentType: 'text/plain' }
    ]) {
        assert.deepEqual(await invoke(request), { called: false, status: 403, allowOrigin: legacyOrigin });
    }

    assert.deepEqual(await invoke({ origin: 'https://other.example', method: 'OPTIONS' }),
        { called: true, status: 401, allowOrigin: undefined });

    Object.assign(env, { BANBAN_RPT_ENABLED: 'true', BANBAN_RPT_ORIGIN: 'https://banban.quest', BANBAN_RPT_SIGN_KEY: signKey });
    const signed = await invoke({ origin: 'https://banban.quest', diagnostic: true });
    assert.match(signed['X-BanBan-Response-Receipt'], /^[a-f0-9]{20}\.[0-9]{13}\.[a-f0-9]{64}$/);
    assert.match(signed['Access-Control-Expose-Headers'], /X-BanBan-Response-Receipt/);
    for (const req of [
        { origin: legacyOrigin }, { origin: 'https://banban.quest', functionName: 'bugReports' },
        { origin: 'null', functionName: 'saveAnalytics', contentType: 'text/plain' }
    ]) {
        assert.equal((await invoke({ ...req, diagnostic: true }))['X-BanBan-Response-Receipt'], undefined);
    }
    console.log('Azure API path policy, origin enforcement, and analytics beacon path passed.');
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
