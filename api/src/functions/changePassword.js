const { app } = require('@azure/functions');
const { validateApiKey } = require('./shared/validateApiKey');
const auth = require('./shared/auth');
const {findAccount,replaceAccount,credentialFields,conflict,conflictReply} = require('./shared/accountWrites');

app.http('changePassword', {
    route:'changePassword', methods:['POST'], authLevel:'anonymous',
    handler:async (request,context)=>{
        try {
            if (!validateApiKey(request)) return {status:403,body:'Forbidden.'};
            const gate = auth.claims(request);
            if (gate.error) return gate.error;
            const {id,newPassword,currentPassword} = await request.json();
            if (!auth.requireSelfOrRole(gate.token,id)) return auth.forbidden();
            if (typeof newPassword !== 'string' || !newPassword.trim() || newPassword.length>512) return {status:400};
            const user = await findAccount({id});
            if (!auth.matches(gate.token,user,true)) return auth.unauthorized();
            // A remembered session alone must not choose an unlimited new password.
            if (!user.needsPasswordChange && (typeof currentPassword !== 'string' ||
                !auth.verifyPassword(currentPassword,user.password))) return auth.forbidden();
            const updated = await replaceAccount(user,credentialFields(newPassword.trim(),user.role || 'student'));
            return {status:200,headers:{'Cache-Control':'private, no-store'},
                jsonBody:{success:true,token:auth.sessionFor(updated)}};
        } catch (error) {
            if (conflict(error)) return conflictReply();
            context.error('Password change unavailable');
            return {status:500,body:'Server error while changing password.'};
        }
    }
});
