const { app } = require('@azure/functions');
const { validateApiKey } = require('./shared/validateApiKey');
const { getContainer } = require('./shared/db');
const auth = require('./shared/auth');

app.http('manageBms', {
    route: 'manageBms',
    methods: ['GET', 'POST'],
    authLevel: 'anonymous',
    handler: async (request, context) => {
        try {
            if (!validateApiKey(request)) return { status: 403, body: 'Forbidden.' };
            const authGate = await auth.requireAuth(request);
            if (authGate.error) return authGate.error;
            const token = authGate.token;
            if (!token) return auth.unauthorized();
            if (token.role !== 'admin') {
                return auth.forbidden();
            }
            const container = getContainer();
            const method = request.method;

            if (method === 'GET') {
                const action = request.query.get('action') || 'list';

                if (action === 'list') {
                    const { resources: bms } = await container.items
                        .query("SELECT c.id, c.login, c.fullName FROM c WHERE c.role = 'BM'")
                        .fetchAll();
                    return { status: 200, jsonBody: bms };
                } else if (action === 'logs') {
                    const { resources: logs } = await container.items
                        .query("SELECT * FROM c WHERE c.role = 'bmActivity' ORDER BY c.timestamp DESC")
                        .fetchAll();
                    return { status: 200, jsonBody: logs.map(safeActivity) };
                } else {
                    return { status: 400, body: 'Invalid action.' };
                }
            }

            if (method === 'POST') {
                const body = await request.json();
                const { action } = body;

                if (action === 'add') {
                    const { id, login, password, fullName } = body;
                    if (![id, login, password, fullName].every(value => typeof value === 'string' && value.trim())) {
                        return { status: 400, body: 'Missing fields.' };
                    }
                    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) {
                        return { status: 400, body: 'Use letters, numbers, hyphens or underscores in the BM ID.' };
                    }

                    const { resources: existing } = await container.items
                        .query({
                            query: "SELECT c.id FROM c WHERE c.id = @id OR c.login = @login",
                            parameters: [{ name: '@id', value: id }, { name: '@login', value: login }]
                        }).fetchAll();

                    if (existing.length > 0) {
                        return { status: 409, body: 'BM ID or login already exists.' };
                    }

                    const newBm = {
                        id,
                        studentId: id,
                        login,
                        password: auth.hashPassword(password),
                        sessionRevision:auth.revision(),
                        fullName,
                        role: 'BM'
                    };

                    await container.items.create(newBm);
                    return { status: 201, jsonBody: { success: true, bm: auth.publicUser(newBm) } };
                }

                if (action === 'changePassword') {
                    const { bmId, password } = body;
                    if (typeof bmId !== 'string' || !bmId || typeof password !== 'string' || !password.trim()) {
                        return { status: 400, body: 'Missing BM ID or password.' };
                    }

                    const { resources: items } = await container.items
                        .query({
                            query: "SELECT c.id, c.studentId, c._etag FROM c WHERE c.id = @id AND c.role = 'BM'",
                            parameters: [{ name: '@id', value: bmId }]
                        }).fetchAll();

                    if (items.length === 0) {
                        return { status: 404, body: 'BM not found.' };
                    }

                    if (items.length !== 1) return {status:409,body:'Ambiguous account.'};
                    const bm = items[0];
                    await container.item(bm.id, bm.studentId).patch(
                        [{op:'set',path:'/password',value:auth.hashPassword(password)},
                         {op:'set',path:'/sessionRevision',value:auth.revision()}],
                        { accessCondition: { type: 'IfMatch', condition: bm._etag } }
                    );
                    return { status: 200, jsonBody: { success: true } };
                }

                if (action === 'delete') {
                    const { bmId } = body;
                    if (typeof bmId !== 'string' || !bmId) {
                        return { status: 400, body: 'Missing BM ID.' };
                    }

                    const { resources: items } = await container.items
                        .query({
                            query: "SELECT c.id, c.studentId, c._etag FROM c WHERE c.id = @id AND c.role = 'BM'",
                            parameters: [{ name: '@id', value: bmId }]
                        }).fetchAll();

                    if (items.length === 0) {
                        return { status: 404, body: 'BM not found.' };
                    }

                    if (items.length !== 1) return {status:409,body:'Ambiguous account.'};
                    const bm = items[0];
                    await container.item(bm.id, bm.studentId).delete({
                        accessCondition: { type: 'IfMatch', condition: bm._etag }
                    });
                    return { status: 200, jsonBody: { success: true } };
                }

                return { status: 400, body: 'Invalid POST action.' };
            }

            return { status: 405, body: 'Method not allowed.' };
        } catch (error) {
            const status = Number(error.code || error.statusCode);
            if (status === 409) return { status, body: 'BM ID or login already exists.' };
            if (status === 412) return { status: 409, body: 'The BM account changed. Refresh the list and try again.' };
            if (status === 404) return { status, body: 'BM not found.' };
            context.error("manageBms failed");
            return { status: 500, body: "Server error managing BMs." };
        }
    }
});

// Historical settings logs can contain both the prior and replacement password.
function safeActivity(row) {
    const {id,timestamp,bmId,action} = row;
    const {studentId,studentName,changes,practiceCreditRecorded} = row.details || {};
    const safe = {};
    for (const key of ['book','unit','page','classTime','needsPasswordChange','fullName','login','targets',
        'teacher','vsPromoSeen','classGroups','previewAssignments']) {
        if (changes && Object.prototype.hasOwnProperty.call(changes,key)) safe[key] = changes[key];
    }
    return {id,timestamp,bmId,action,details:{studentId,studentName,practiceCreditRecorded,...(changes?{changes:safe}:{})}};
}
