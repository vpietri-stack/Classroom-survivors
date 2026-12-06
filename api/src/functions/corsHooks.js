const { app } = require('@azure/functions');
const { withCors } = require('./shared/cors');
const { makeResponseReceipt } = require('./shared/bugReportCore');

app.hook.postInvocation((context) => {
    if (context.invocationContext?.options?.trigger?.type !== 'httpTrigger') return;
    const request = context.inputs?.[0];
    if (!request || !context.result) return;
    context.result = withCors(request, context.result);
    if (process.env.BANBAN_RPT_ENABLED !== 'true' || request.method !== 'POST' ||
        request.headers.get('origin') !== process.env.BANBAN_RPT_ORIGIN) return;
    const name = context.invocationContext.functionName;
    const step = name === 'login' ? 'sign-in' : name === 'saveAnalytics' ? 'save-progress' : '';
    const receipt = makeResponseReceipt(step, context.result.status ?? 200, process.env.BANBAN_RPT_SIGN_KEY);
    if (!receipt) return;
    context.result.headers['X-BanBan-Response-Receipt'] = receipt;
    const existing = context.result.headers['Access-Control-Expose-Headers'];
    context.result.headers['Access-Control-Expose-Headers'] = [existing, 'X-BanBan-Response-Receipt'].filter(Boolean).join(', ');
});
