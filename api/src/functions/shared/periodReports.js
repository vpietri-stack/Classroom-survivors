const calendar = require('./classCalendarCore');
const {liveSessions, readArchivedPractice} = require('./practiceReads');

function dateBounds(from, to) {
    const parse = value => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return NaN;
        const time = Date.parse(value + 'T00:00:00+08:00');
        return Number.isFinite(time) && calendar.beijingDate(time) === value ? time : NaN;
    };
    const start = parse(from), last = parse(to);
    return last >= start ? {start, end:last + calendar.DAY - 1} : null;
}

function historicCredit(change) {
    if (!Array.isArray(change?.from) || !Array.isArray(change?.to)) return 0;
    return change.to.reduce((sum, target) => {
        const previous = change.from.find(t => t.id && t.id === target.id);
        const delta = Number(target.manualOffset || 0) - Number(previous?.manualOffset || 0);
        return previous && Number.isSafeInteger(delta) ? sum + delta : sum;
    }, 0);
}

async function buildPeriodReports(container, teacher, from, to, bounds, now = Date.now()) {
    const {start, end} = bounds;
    const cutoff = Math.min(end, now);
    const {resources:students} = await container.items.query({
        query: `SELECT c.id, c.fullName, c.name, c.login, c.teacher, c.classTime, c.classGroups, c.attendance, c.manualPracticeCredits, ${liveSessions} FROM c WHERE (c.teacher = @teacher OR ARRAY_CONTAINS(c.classGroups, @membership, true)) AND (c.role = 'student' OR NOT IS_DEFINED(c.role)) AND NOT IS_DEFINED(c.type)`,
        parameters:[{name:'@teacher',value:teacher},{name:'@membership',value:{teacher}}]
    }).fetchAll();
    const credits = new Map();
    if (students.length && cutoff >= start) {
        const {resources:audit} = await container.items.query({
            query: "SELECT c.details.studentId AS id, c.details.changes.targets AS targets FROM c WHERE c.role = 'bmActivity' AND c.action = 'update_student' AND IS_DEFINED(c.details.changes.targets) AND NOT IS_DEFINED(c.details.practiceCreditRecorded) AND c.timestamp >= @from AND c.timestamp <= @to AND ARRAY_CONTAINS(@ids,c.details.studentId)",
            parameters:[{name:'@from',value:new Date(start).toISOString()},{name:'@to',value:new Date(cutoff).toISOString()},{name:'@ids',value:students.map(s=>s.id)}]
        }).fetchAll();
        for (const item of audit) credits.set(item.id,(credits.get(item.id) || 0) + historicCredit(item.targets));
    }
    const window = {startTime:new Date(start).toISOString(),endTime:new Date(cutoff).toISOString()};
    const archived = await readArchivedPractice(container,students.map(s=>({id:s.id,from:window.startTime,to:window.endTime})));
    const ranked = students.map(student => {
        const manual = (student.manualPracticeCredits || []).reduce((sum, entry) => {
            const time = Date.parse(entry.at);
            return time >= start && time <= cutoff && Number.isSafeInteger(entry.delta) ? sum + entry.delta : sum;
        }, credits.get(student.id) || 0);
        // Count every logged session, including short games, once per student.
        const events = [...(student.analytics || []), ...(archived.get(student.id) || [])];
        const keys = new Set(events.filter(e => Date.parse(e.timestamp) >= start && Date.parse(e.timestamp) <= cutoff)
            .map(e => e.eventId || `${e.sessionType}:${e.timestamp}`));
        return {student, sessions:keys.size + Math.max(0,manual)};
    }).sort((a,b)=>b.sessions-a.sessions);
    const groups = new Map();
    let rank = 0, previousTotal;
    for (const [i,{student,sessions}] of ranked.entries()) {
        if (sessions !== previousTotal) rank = i+1;
        previousTotal = sessions;
        for (const group of calendar.memberships(student).filter(g=>g.teacher===teacher)) {
            const key = calendar.groupKey(group.teacher,group.classTime);
            if (!groups.has(key)) groups.set(key,{...group,rows:[]});
            const records = new Map();
            for (const record of student.attendance || []) {
                const time = Date.parse(record.startTime);
                if (time >= start && time <= cutoff && ['attended','missed'].includes(record.status)
                    && calendar.groupKey(record.teacher,record.classTime) === key) records.set(record.classId,record.status);
            }
            const attended = [...records.values()].filter(status=>status==='attended').length;
            groups.get(key).rows.push({name:student.fullName || student.name || student.login || '学生',
                attended, classes:records.size, sessions, rank});
        }
    }
    return {teacher, from, to, rankedStudents:ranked.length, lastRank:rank, generatedAt:new Date(now).toISOString(),
        groups:[...groups.values()].sort((a,b)=>{
            const slot = group => {
                const parsed = calendar.parseClassTime(group.classTime);
                return parsed ? ((parsed.day+6)%7)*1440 + parsed.hour*60 + parsed.minute : Infinity;
            };
            return slot(a)-slot(b) || a.classTime.localeCompare(b.classTime);
        })};
}

module.exports = {dateBounds, buildPeriodReports};
