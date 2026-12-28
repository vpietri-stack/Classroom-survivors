const { app } = require('@azure/functions');
const { validateApiKey } = require('./shared/validateApiKey');
const { getContainer } = require('./shared/db');
const auth = require('./shared/auth');
const {findAccount,replaceAccount,conflict,conflictReply} = require('./shared/accountWrites');
const { withReason } = require('./shared/bugReportCore');

function signedIn(user) {
    return {status:200,headers:{'Cache-Control':'private, no-store'},jsonBody:{
        ...auth.publicUser(user),token:auth.sessionFor(user)
    }};
}
function refused(reason) {
    return withReason({status:401,body:'Invalid credentials.'},reason);
}

app.http('login', {
    route:'login', methods:['GET','POST'], authLevel:'anonymous',
    handler:async (request,context)=>{
        try {
            if (!validateApiKey(request)) return withReason({status:403,body:'Forbidden.'},'access-rejected');
            if (request.query.get('testMode') === 'true' && auth.testModeEnabled()) {
                const users = await getContainer().items
                    .query("SELECT * FROM c WHERE c.role = 'teacher' OR c.role = 'BM' OFFSET 0 LIMIT 1")
                    .fetchAll();
                return users.resources.length ? signedIn(users.resources[0]) : {status:404,body:'No test account.'};
            }
            let body = {};
            if (request.method === 'POST') {
                try { body = await request.json(); } catch (_) { return {status:400}; }
                if (!body || typeof body !== 'object') return {status:400};
            }
            const {id,login,password} = body;
            if (request.method === 'GET' || body.resume === true) {
                let expired = false;
                const token = auth.verifyTokenString(auth.getBearer(request),auth.SESSION_SECRET(),()=>{expired=true;});
                if (!token || (request.method === 'POST' && id !== token.sub))
                    return refused(expired?'session-expired':'session-invalid');
                const user = await findAccount({id:token.sub},getContainer());
                if (!auth.matches(token,user)) return refused('session-invalid');
                return signedIn(user);
            }
            let user = await findAccount({id,login},getContainer());
            if (!user) return refused('account-not-found');
            if (typeof password !== 'string' || !password || !auth.verifyPassword(password,user.password))
                return refused('password-rejected');
            // Keep the existing school-managed student password lookup policy.
            // Only verified student sign-in can restore a previously hashed password,
            // and the conditional write cannot overwrite newer practice or credentials.
            if ((user.role || 'student') === 'student' && auth.needsPlaintextRecovery(user.password)) {
                user = await replaceAccount(user,{password});
            }
            return signedIn(user);
        } catch (error) {
            if (conflict(error)) return conflictReply();
            context.error('Login unavailable');
            return withReason({status:500,body:'Server error during login.'},'server-error');
        }
    }
});
