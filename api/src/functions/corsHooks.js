const { app } = require('@azure/functions');
const { isAllowedOrigin, withCors } = require('./shared/cors');
const { makeResponseReceipt, diagnosticReason, diagnosticBatch } = require('./shared/bugReportCore');

app.hook.preInvocation((context) => {
    if (context.invocationContext?.options?.trigger?.type !== 'httpTrigger') return;
    const request = context.inputs?.[0];
    const origin = request?.headers.get('Origin');
    if (!origin || request.method === 'OPTIONS' || isAllowedOrigin(origin)) return;

    // The page's no-referrer policy can make a text/plain sendBeacon origin
    // opaque. Keep that unload flush on the existing analytics auth path.
    const opaqueAnalyticsBeacon = origin === 'null' &&
        context.invocationContext.functionName === 'saveAnalytics' &&
        request.method === 'POST' &&
        /^text\/plain(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '');
    if (opaqueAnalyticsBeacon) return;

    context.functionHandler = async () => ({ status: 403, body: 'Forbidden.' });
});

app.hook.postInvocation((context) => {
    if (context.invocationContext?.options?.trigger?.type !== 'httpTrigger') return;
    const request = context.inputs?.[0];
    if (!request || !context.result) return;
    const reason = context.result[diagnosticReason];
    const batch = context.result[diagnosticBatch];
    context.result = withCors(request, context.result);
    delete context.result[diagnosticReason];
    delete context.result[diagnosticBatch];
    if (process.env.BANBAN_RPT_ENABLED !== 'true' || !['GET', 'POST'].includes(request.method) ||
        request.headers.get('origin') !== process.env.BANBAN_RPT_ORIGIN) return;
    const name = context.invocationContext.functionName;
    const step = name === 'login' ? 'sign-in' : name === 'saveAnalytics' ? 'save-progress' : '';
    const receipt = makeResponseReceipt(step, context.result.status ?? 200, process.env.BANBAN_RPT_SIGN_KEY, Date.now(), reason, batch);
    if (!receipt) return;
    context.result.headers['X-BanBan-Response-Receipt'] = receipt;
    const existing = context.result.headers['Access-Control-Expose-Headers'];
    context.result.headers['Access-Control-Expose-Headers'] = [existing, 'X-BanBan-Response-Receipt'].filter(Boolean).join(', ');
});
