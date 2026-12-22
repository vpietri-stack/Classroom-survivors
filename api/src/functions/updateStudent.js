const { app } = require('@azure/functions');
const { validateApiKey } = require('./shared/validateApiKey');
const { getContainer } = require('./shared/db');
const auth = require('./shared/auth');
const calendar = require('./shared/classCalendarCore');
const previewNotes = require('./shared/previewNotesCore');

const PRIV_ROLES = ['teacher', 'BM', 'admin'];
// Self-service placement (2026-09-16, "Val PC 403"): the client auto-advance
// calls updateStudent with {book,unit,page} from the STUDENT's own session.
// That call always 403'd (student token not in PRIV_ROLES), so the 43->48
// move could never stick server-side. Allow a login to update ONLY its own
// placement fields; everything else still needs a privileged role.
const SELF_PLACEMENT_FIELDS = ['book', 'unit', 'page'];

app.http('updateStudent', {
    route: 'updateStudent',
    methods: ['POST'],
    authLevel: 'anonymous',
    handler: async (request, context) => {
        try {
            if (!validateApiKey(request)) return { status: 403, body: 'Forbidden.' };

            // Only teachers/BMs may edit student records. Legacy (no-token) mode
            // permits the action (client-supplied id) until the new client ships.
            // EXCEPTION (2026-09-16): a login may update its OWN placement
            // (book/unit/page only) — the spaced-repetition auto-advance runs
            // on the student device and must stick server-side.
            const authGate = auth.requireAuth(request);
            if (authGate.error) return authGate.error;
            const token = authGate.token;
            const body = await request.json();
            const { studentId, fields } = body;

            if (!studentId || !fields || typeof fields !== 'object') {
                return { status: 400, body: 'Missing studentId or fields object.' };
            }

            const isSelfPlacement = token && token.sub === studentId &&
                Object.keys(fields).every(k => SELF_PLACEMENT_FIELDS.includes(k));
            if (token && !PRIV_ROLES.includes(token.role) && !isSelfPlacement) return auth.forbidden();

            const allowedFields = [
                'book', 'unit', 'page', 'classTime', 'password',
                'needsPasswordChange', 'fullName', 'login', 'targets', 'teacher',
                'vsPromoSeen', 'classGroups', 'previewAssignments'
            ];
            if (fields.previewAssignments !== undefined) {
                if (!Array.isArray(fields.previewAssignments) || fields.previewAssignments.length > 20 || fields.previewAssignments.some(id => !previewNotes.assignable(previewNotes.find(id)))) return {status:400,body:'Choose valid preview notes (maximum 20).'};
                fields.previewAssignments = previewNotes.normalizeAssignments(fields.previewAssignments);
            }
            if (fields.classGroups !== undefined) {
                if (!Array.isArray(fields.classGroups) || fields.classGroups.length > 20 || fields.classGroups.some(g => !g || typeof g.teacher !== 'string' || typeof g.classTime !== 'string' || g.teacher.trim().length > 120 || !calendar.parseClassTime(g.classTime))) {
                    return { status: 400, body: 'Choose valid additional class groups (maximum 20).' };
                }
                fields.classGroups = calendar.memberships({classGroups:fields.classGroups}).filter(g => g.classTime);
            }

            const { resources: items } = await getContainer().items
                .query({ query: 'SELECT * FROM c WHERE c.id = @id', parameters: [{ name: '@id', value: studentId }] })
                .fetchAll();
            if (items.length === 0) return { status: 404, body: 'Student not found.' };

            const user = items[0];
            if (body.pictureBookAdvance !== undefined) {
                const advance = body.pictureBookAdvance;
                const valid = advance?.id === 'phonics1-u1-picture-book-p4'
                    && advance.from?.book === 'Phonics1' && String(advance.from.unit) === '1' && String(advance.from.page) === '4'
                    && Object.keys(fields).length === 3 && fields.book === 'Phonics1' && String(fields.unit) === '2' && String(fields.page) === '5';
                if (!valid) return { status: 400, body: 'Invalid picture-book destination.' };
                const atSource = user.book === 'Phonics1' && String(user.unit) === '1' && String(user.page) === '4';
                const atDestination = user.book === 'Phonics1' && String(user.unit) === '2' && String(user.page) === '5';
                if (!atSource && !atDestination) return { status: 409, jsonBody: { reason: 'assignment_changed', student: auth.publicUser(user) } };
            }
            if (body.expectedPreviewAssignments !== undefined && JSON.stringify(previewNotes.normalizeAssignments(body.expectedPreviewAssignments)) !== JSON.stringify(previewNotes.normalizeAssignments(user.previewAssignments))) return {status:409,body:'Preview assignments changed. Refresh and retry.'};
            if (body.expectedTargets !== undefined && JSON.stringify(body.expectedTargets) !== JSON.stringify(user.targets || [])) {
                return { status: 409, body: 'Targets changed. Refresh the dashboard and retry.' };
            }
            if (fields.targets === undefined && ['teacher','classTime','classGroups'].some(k => fields[k] !== undefined) && user.targets) {
                const next = {...user,...fields};
                const source = calendar.memberships(next).length > calendar.memberships(user).length ? next : user;
                // Bind existing periods before changing memberships; never alter their dates/counts.
                fields.targets = user.targets.map(t => {
                    const key = calendar.targetGroupKey(source,t);
                    return key ? {...t,groupKey:key} : t;
                });
            }
            const changes = {};
            const creditChanges = body.expectedTargets && Array.isArray(fields.targets)
                ? fields.targets.flatMap(target => {
                    const previous = (user.targets || []).find(t => t.id && t.id === target.id);
                    const delta = Number(target.manualOffset || 0) - Number(previous?.manualOffset || 0);
                    return previous && Number.isSafeInteger(delta) && delta ? [delta] : [];
                }) : [];
            const creditEntry = creditChanges.length
                ? {at:new Date().toISOString(), delta:creditChanges.reduce((sum, delta) => sum + delta, 0)}
                : null;

            for (const key of allowedFields) {
                if (fields[key] !== undefined) {
                    if (JSON.stringify(user[key]) !== JSON.stringify(fields[key])) {
                        changes[key] = { from: user[key], to: fields[key] };
                    }
                    // Store as-is (plaintext) so the teacher dashboard can display it.
                    user[key] = fields[key];
                }
            }

            // Patch only edited fields so a concurrent analytics/attendance save is preserved.
            // Keep membership and target bindings in the same patch; omit unchanged form fields.
            const patchOrder = ['teacher','classTime','classGroups','targets',...allowedFields.filter(k => !['teacher','classTime','classGroups','targets'].includes(k))];
            const operations = patchOrder.filter(key => changes[key])
                .map(key => ({ op: 'set', path: '/' + key, value: fields[key] }));
            if (creditEntry) operations.splice(operations.findIndex(op => op.path === '/targets') + 1, 0,
                Array.isArray(user.manualPracticeCredits)
                    ? {op:'add', path:'/manualPracticeCredits/-', value:creditEntry}
                    : {op:'set', path:'/manualPracticeCredits', value:[creditEntry]});
            for (let i = 0; i < operations.length; i += 10) {
                const result = await getContainer().item(user.id, user.studentId === undefined ? undefined : user.studentId).patch(operations.slice(i, i + 10),
                    body.pictureBookAdvance || changes.targets || changes.classGroups || changes.teacher || changes.classTime || changes.previewAssignments ? {accessCondition:{type:'IfMatch',condition:user._etag}} : undefined);
                if (result.resource) user._etag = result.resource._etag;
            }

            // Audit trail uses the verified token identity (ignore client creatorId).
            if (Object.keys(changes).length > 0) {
                const logId = `activity_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const activityLog = {
                    id: logId,
                    role: 'bmActivity',
                    timestamp: new Date().toISOString(),
                    bmId: token ? token.sub : 'legacy',
                    action: 'update_student',
                    details: { studentId, studentName: user.fullName || user.login, changes, ...(creditEntry ? {practiceCreditRecorded:true} : {}) }
                };
                await getContainer().items.create(activityLog).catch(err => {
                    context.error('Failed to write activity log:', err);
                });
            }

            return {
                status: 200,
                jsonBody: { success: true, message: 'Student updated.', student: auth.publicUser(user) }
            };
        } catch (error) {
            if (Number(error.code || error.statusCode) === 412) return { status: 409, body: 'Student changed. Refresh the dashboard and retry.' };
            context.error('updateStudent failed:', error);
            return { status: 500, body: 'Server error updating student.' };
        }
    }
});
