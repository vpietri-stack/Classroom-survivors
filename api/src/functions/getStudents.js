const { app } = require('@azure/functions');
const { validateApiKey } = require('./shared/validateApiKey');
const { getContainer } = require('./shared/db');
const auth = require('./shared/auth');
const {dashboardData} = require('./shared/dashboardData');

const headers = {'Cache-Control':'private, no-store'};
const studentFilter = "(c.role = 'student' OR NOT IS_DEFINED(c.role)) AND NOT IS_DEFINED(c.type)";

app.http('getStudents', {
    methods:['GET'],authLevel:'anonymous',
    handler:async (request,context)=>{
        if (!validateApiKey(request)) return {status:403,body:'Forbidden.'};
        const {token,error} = await auth.requireAuth(request);
        if (error) return error;
        try {
            const container = getContainer();
            const staff = auth.isPrivileged(token);
            const secure = staff && request.query.get('includeSecure') === 'true';
            const id = staff ? request.query.get('studentId') : token.sub;
            const since = request.query.get('since');
            if (id) {
                const {resources} = await container.items.query({
                    query:'SELECT * FROM c WHERE c.id = @id AND '+studentFilter,
                    parameters:[{name:'@id',value:id}]
                }).fetchAll();
                if (resources.length>1) return auth.forbidden();
                if (!staff && resources.length && !auth.matches(token,resources[0])) return auth.unauthorized();
                if (staff && since && since === resources[0]?._etag) return {status:304,headers};
                return {status:200,headers,jsonBody:resources.map(row=>({
                    ...auth.publicUser(row,staff),...(staff?{detailRevision:row._etag}:{}),...(secure?{password:row.password}:{})
                }))};
            }
            if (!staff) return auth.forbidden();
            // The existing password lookup is available ONLY to a verified staff session
            // explicitly requesting secure fields. Never include credentials in student views.
            if (request.query.get('view') === 'dashboard') return await dashboardData(container,{secure,since:since||''});
            const {resources} = await container.items.query('SELECT * FROM c WHERE '+studentFilter).fetchAll();
            return {status:200,headers,jsonBody:resources.map(row=>({...auth.publicUser(row,true),...(secure?{password:row.password}:{})}))};
        } catch (_) {
            context.error('Dashboard read unavailable');
            return {status:500,body:'Error connecting to the database.'};
        }
    }
});
