const {replaceAccount,conflict,conflictReply} = require('./shared/accountWrites');
const { app } = require('@azure/functions');
const { validateApiKey } = require('./shared/validateApiKey');
const { getContainer } = require('./shared/db');
const auth = require('./shared/auth');

// Avatar values come from a fixed emoji picker (frontend_auth.js
// selectAvatar) but the field is self-writable via this endpoint — and the
// teacher dashboard interpolates it into innerHTML (student table + bulk
// chips). Reject anything HTML-significant or oversized; the dashboard
// escapes too (geo_export.js _esc), this is the belt. Exported pure for
// test_dashboard_security.js.
function sanitizeAvatar(value) {
    if (typeof value !== 'string') return null;
    const s = value.trim();
    if (!s || s.length > 32) return null;
    if (/[<>&"'`]/.test(s)) return null;
    return s;
}

app.http('updateAvatar', {
    route: 'updateAvatar',
    methods: ['POST'],
    authLevel: 'anonymous',
    handler: async (request, context) => {
        try {
            if (!validateApiKey(request)) return { status: 403, body: 'Forbidden.' };

            // Identity from token; a user may only update their own avatar.
            const authGate = auth.claims(request);
            if (authGate.error) return authGate.error;
            const token = authGate.token;

            const body = await request.json();
            const { id, avatar, avatarUrl, avatarId } = body;
            if (!auth.requireSelfOrRole(token, id)) return auth.forbidden();

            const avatarValue = sanitizeAvatar(avatar || avatarUrl || avatarId);
            if (!avatarValue) return { status: 400, body: 'Missing or invalid avatar data.' };

            const { resources: items } = await getContainer().items
                .query({ query: 'SELECT * FROM c WHERE c.id = @id', parameters: [{ name: '@id', value: id }] })
                .fetchAll();
            if (items.length === 0) return { status: 404, body: 'User not found.' };

            const user = items[0];
            if (items.length !== 1 || !auth.matches(token,user)) return auth.unauthorized();
            await replaceAccount(user,{avatar:avatarValue});

            return {
                status: 200,
                jsonBody: { success: true, message: 'Avatar updated successfully.', avatar: avatarValue }
            };
        } catch (error) {
            if (conflict(error)) return conflictReply();
            context.error('Avatar update failed');
            return { status: 500, body: 'Server error while updating avatar.' };
        }
    }
});

module.exports = { sanitizeAvatar };
