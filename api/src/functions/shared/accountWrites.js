'use strict';
const auth = require('./auth');
const {getContainer} = require('./db');

// Never assume studentId=id. The stored partition may be absent or explicitly null.
async function findAccount({id,login}, container = getContainer()) {
    const field = id ? 'id' : 'login';
    const value = id || login;
    if (typeof value !== 'string' || !value.trim()) return null;
    const {resources} = await container.items.query({
        query:'SELECT TOP 2 * FROM c WHERE c.' + field + ' = @' + field + ' AND NOT IS_DEFINED(c.type)',
        parameters:[{name:'@' + field,value}]
    }).fetchAll();
    const user = resources.length === 1 ? resources[0] : null;
    if (!auth.validAccount(user) || (id && id !== user.id) || (login && login !== user.login)) return null;
    return user;
}
async function replaceAccount(user, fields, container = getContainer()) {
    if (!user._etag || !auth.validAccount(user)) throw Error('No verified account revision');
    const updated = {...user,...fields};
    const {resource} = await container.item(user.id,user.studentId).replace(updated,
        {accessCondition:{type:'IfMatch',condition:user._etag}});
    return resource || updated;
}
const conflict = err => [409,412].includes(Number(err.code || err.statusCode));
const conflictReply = () => ({status:409,body:'Account changed. Try again.'});
// Existing school password lookup must still work immediately after a student changes
// their password: the new student session no longer performs an extra password sign-in.
// Staff account passwords keep the existing salted hash policy.
const credentialFields = (password,role) => ({
    password:role==='student'?password:auth.hashPassword(password), needsPasswordChange:false,
    sessionRevision:auth.revision()
});
module.exports = {findAccount,replaceAccount,conflict,conflictReply,credentialFields};
