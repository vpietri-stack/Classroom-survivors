const { pruneRetiredVocab } = require('./retiredVocab');
const crypto = require('crypto');

// ============================================================================
// Session-token auth helper (c) design.
//
// A session token is a signed (HMAC-SHA256) JWT-shaped string minted by the
// server on successful login. The browser sends it as:
//     X-Auth-Token: ***
// NOTE: Azure Static Web Apps' managed-functions proxy RESERVES the
// `Authorization` header (it overwrites it with the host's own internal
// token), so our client token MUST travel in X-Auth-Token or it can never be
// verified. We still fall back to `Authorization: Bearer *** for local dev.
// The server NEVER trusts a client-supplied student/creator id for scoping —
// it derives the acting identity from the verified token instead.
//
// SESSION_SECRET lives ONLY in function app settings (same place APP_API_KEY
// lives) and DIFFERS per environment (live vs test harness). A browser-shipped
// value could never forge a valid token.
// ============================================================================

const DEFAULT_TTL = 30 * 24 * 3600; // 30 days (seconds)

function b64url(buf) {
    return Buffer.from(buf)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

function b64urlJson(obj) {
    return b64url(JSON.stringify(obj));
}

function fromB64url(str) {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    return Buffer.from(str, 'base64');
}

function signToken(payload, secret, ttlSeconds = DEFAULT_TTL) {
    const header = { alg: 'HS256', typ: 'JWT' };
    const now = Math.floor(Date.now() / 1000);
    const body = { ...payload, iat: now, exp: now + ttlSeconds };
    const data = `${b64urlJson(header)}.${b64urlJson(body)}`;
    const sig = crypto.createHmac('sha256', secret).update(data).digest();
    return `${data}.${b64url(sig)}`;
}

function verifyTokenString(token, secret, onExpired) {
    if (typeof token !== 'string' || !token || !secret) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [h, p, s] = parts;
    const expected = b64url(
        crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest()
    );
    const a = Buffer.from(expected);
    const b = Buffer.from(s);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    let payload;
    try {
        payload = JSON.parse(fromB64url(p).toString('utf8'));
    } catch {
        return null;
    }
    if (!Number.isFinite(payload?.exp)) return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) {
        if (typeof onExpired === 'function') onExpired();
        return null;
    }
    return payload; // Legacy fields are ignored. Validate the current account separately.
}

function getBearer(request) {
    // Prefer X-Auth-Token: *** only header Azure SWA's managed-functions proxy
    // does NOT overwrite. `Authorization` is reserved by the host (it injects
    // its own internal token), so any client value sent there is lost.
    const headers = request.headers || {};
    const get = (name) =>
        headers.get ? headers.get(name) : headers[name] || '';
    const xAuth = get('X-Auth-Token');
    if (xAuth) return xAuth;
    const auth = get('Authorization');
    if (auth) {
        const m = auth.match(/^Bearer\s+(.+)$/i);
        if (m) return m[1];
    }
    return null;
}

function verifyToken(request, secret) {
    return verifyTokenString(getBearer(request), secret);
}

const SESSION_SECRET = () => process.env.SESSION_SECRET || '';

// The password-less `login?testMode=true` teacher/BM bypass is gated behind an
// explicit env flag so it stays OFF in production. When the flag is not 'true',
// the bypass is skipped and the request falls through to normal login.
function testModeEnabled() {
    // Returns false unless TEST_MODE=true is explicitly set in app settings.
    return process.env.TEST_MODE === 'true';
}

// Only a verified document can bind a signature to a current role. Older
// tokens without a revision remain usable only while that account is unchanged.
const roles = new Set(['student','teacher','BM','admin']);
function validAccount(user) {
    return !!(user && !user.type && typeof user.id === 'string' && user.id &&
        roles.has(user.role === undefined ? 'student' : user.role));
}
function revision() {
    return crypto.randomBytes(16).toString('hex');
}
function sessionFor(user) {
    if (!validAccount(user) || !SESSION_SECRET()) throw Error('Sign-in unavailable');
    return signToken({sub:user.id, role:user.role || 'student',
        rev:user.sessionRevision || '', ...(user.needsPasswordChange ? {purpose:'change'} : {})}, SESSION_SECRET());
}
function matches(token, user, changing = false) {
    if (!validAccount(user) || !token || token.sub !== user.id || token.role !== (user.role || 'student')) return false;
    if ((token.rev || '') !== (user.sessionRevision || '')) return false;
    if (user.needsPasswordChange || token.purpose) return changing && !!user.needsPasswordChange && token.purpose === 'change';
    return true;
}
function claims(request, overrideToken) {
    const header = request.headers?.get?.('X-Auth-Token');
    if (overrideToken && header && overrideToken !== header) return {error:unauthorized()};
    const token = verifyTokenString(overrideToken || getBearer(request), SESSION_SECRET());
    return token && typeof token.sub === 'string' && token.sub && roles.has(token.role)
        ? {token} : {error:unauthorized()};
}
async function identity(sub) {
    const {getContainer} = require('./db');
    // Missing, explicit null and populated studentId partitions all exist.
    const {resources} = await getContainer().items.query({
        query:'SELECT TOP 2 c.id, c.role, c.sessionRevision, c.needsPasswordChange FROM c WHERE c.id = @id AND NOT IS_DEFINED(c.type)',
        parameters:[{name:'@id',value:sub}]
    }).fetchAll();
    return resources.length === 1 ? resources[0] : null;
}
async function requireAuth(request, overrideToken, lookup = identity) {
    const gate = claims(request, overrideToken);
    if (gate.error) return gate;
    try {
        return matches(gate.token, await lookup(gate.token.sub)) ? gate : {error:unauthorized()};
    } catch (_) {
        // A transient identity-store failure must not revoke a family's local session.
        return {error:{status:503,jsonBody:{error:'Try again'}}};
    }
}

function unauthorized() {
    return { status: 401, jsonBody: { error: 'Unauthorized' } };
}
function forbidden() {
    return { status: 403, jsonBody: { error: 'Forbidden' } };
}

// True if the verified token acts on its own record (sub === targetId)
// or holds one of the privileged roles.
function requireSelfOrRole(token, targetId, roles = []) {
    if (!token) return false;
    if (token.sub === targetId) return true;
    if (roles.length && roles.includes(token.role)) return true;
    return false;
}

function isPrivileged(token, roles = ['teacher', 'BM', 'admin']) {
    return !!(token && roles.includes(token.role));
}

// ---------------------------------------------------------------------------
// Password hashing (scrypt, per-user salt). Legacy plaintext
// passwords are still verified; preserve the existing student support policy.
// ---------------------------------------------------------------------------
function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
    return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
    if (typeof stored !== 'string' || !stored || typeof password !== 'string' || !password) return false;
    if (stored.startsWith('scrypt$')) {
        const [, salt, hash] = stored.split('$');
        if (!salt || !hash || hash.length !== 64) return false;
        const calc = crypto.scryptSync(String(password), salt, 32).toString('hex');
        const a = Buffer.from(hash);
        const b = Buffer.from(calc);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
    }
    // Existing school-managed student credentials use the readable password policy.
    return String(password) === stored;
}

function needsPlaintextRecovery(stored) {
    return typeof stored === 'string' && stored.startsWith('scrypt$');
}

// Public account fields are a positive list. A new private field must never
// appear in a login, staff response, settings result or archive by accident.
const visible = [
    'id','login','fullName','avatar','role','teacher','classTime','classGroups','book','unit','page',
    'needsPasswordChange','targets','attendance','previewAssignments','previewNotes','vsPromoSeen',
    'srState','srSeq','sessionCount','analytics','studyRecoveryCompletion','gameRecoveryCompletion',
    'manualPracticeCredits'
];
function publicUser(user, staff = false) {
    if (!user) return user;
    const result = {};
    for (const key of visible) {
        if (Object.prototype.hasOwnProperty.call(user,key)) result[key] = user[key];
    }
    if (staff === true && user.geo) result.geo = user.geo;
    if (result.srState) result.srState = pruneRetiredVocab(result.srState);
    return result;
}

module.exports = {
    signToken,
    verifyToken,
    verifyTokenString,
    getBearer,
    SESSION_SECRET,
    testModeEnabled,
    unauthorized,
    forbidden,
    requireSelfOrRole,
    isPrivileged,
    validAccount, revision, sessionFor, matches, claims, identity,
    requireAuth,
    hashPassword,
    verifyPassword,
    needsPlaintextRecovery,
    publicUser,
    DEFAULT_TTL,
};
