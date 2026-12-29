// One group is a whole book, including every earlier page and review boundary.
// Only public curriculum is shared. Never cache a student's schedule in a group.
(() => {
    'use strict';
    const index = window.LessonIndex;
    if (!index) return;
    const owns = (o, key) => Object.prototype.hasOwnProperty.call(o, key);
    const available = book => owns(TEACHING_CONTENT, book);
    let pending = null, previous = null, hinted = null;

    function hint(book) {
        cancel();
        if (previous || !owns(index.hashes, book) || available(book)) return;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const ready = read(book, controller.signal).catch(() => null).finally(() => clearTimeout(timer));
        hinted = {book, controller, ready};
    }

    function cancel() {
        const old = pending;
        pending = null;
        old?.controller.abort();
        hinted?.controller.abort();
        hinted = null;
    }

    function loadScripts(tags) {
        return Promise.all(Array.from(tags, source => new Promise((resolve, reject) => {
            const tag = document.createElement('script');
            tag.async = false;
            tag.onload = resolve;
            tag.onerror = reject;
            tag.src = source.src;
            document.head.appendChild(tag);
        })));
    }

    function previousLoader() {
        // These are classic, ordered scripts. Run them at most once, with
        // the same version queries as the full loader. They contain no user data.
        if (!previous) {
            const tags = document.getElementById('previous-lessons').content.querySelectorAll('script');
            const earlier = window.NonSpellingContent;
            previous = loadScripts(tags).then(() => {
                if (window.NonSpellingContent === earlier || LOCAL_TRANSLATIONS === window.LOCAL_TRANSLATIONS)
                    throw Error('Incomplete legacy scripts');
                if (!Object.keys(index.hashes).every(available)) throw Error('Incomplete curriculum');
            });
        }
        return previous;
    }

    async function read(book, signal) {
        const hash = index.hashes[book];
        const response = await fetch('lesson_groups/' + book + '.json?v=' + hash.slice(0, 16), {signal});
        if (!response.ok) throw Error('Unavailable course');
        const bytes = await response.arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        if (Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') !== hash)
            throw Error('Course revision mismatch');
        return JSON.parse(new TextDecoder().decode(bytes));
    }

    function required(user) {
        const book = user?.book;
        // Class-time and manual wizard selection can still choose any book.
        if (!book || !user.unit || !user.page || !owns(BOOK_SERIES, book)) return null;
        const notes = window.PreviewNotesState?.assigned(user);
        if (!notes && user.previewAssignments?.length) return null;
        return [book, ...(notes || []).map(note => note.book)];
    }

    function cancelResume(kind) {
        if (pending?.kind === kind) cancel();
    }

    function ensure(user, books = required(user), kind = 'assignment') {
        const wanted = books && [...new Set(books.flatMap(b => BOOK_SERIES[b] || [b]))]
            .filter(b => !available(b));
        if (previous) return previous;
        if (!wanted || wanted.some(b => !owns(index.hashes, b))) {
            cancel();
            return previousLoader();
        }
        if (!wanted.length) { cancel(); return null; }
        const key = wanted.join(',');
        if (pending?.user === user && pending.key === key && pending.kind === kind) return pending.ready;
        const saved = hinted && wanted.includes(hinted.book) ? hinted : null;
        if (saved) hinted = null;
        cancel();
        const controller = new AbortController();
        const task = pending = {user, key, controller, kind};
        const timeout = setTimeout(() => controller.abort(), 12000);
        if (saved) controller.signal.addEventListener('abort', () => saved.controller.abort(), {once:true});
        task.ready = Promise.all(wanted.map(async book => {
            const group = saved?.book === book && await saved.ready;
            return group || read(book, controller.signal);
        })).then(groups => {
            if (pending !== task || user !== authActiveUser) return;
            index.install(groups);
        }).catch(() => {
            controller.abort();
            if (pending === task && user === authActiveUser) return previousLoader();
        }).finally(() => {
            clearTimeout(timeout);
            if (pending === task) pending = null;
        });
        return task.ready;
    }

    // Each of these optional registrations belongs to one reader. The
    // original deferred script order matters for data + renderer pairs.
    const articles = new Map();
    function article(id) {
        if (!id || window.ArticleStudy?.get(id)) return null;
        if (articles.has(id)) return articles.get(id);
        const tags = Array.from(document.getElementById('article-lessons').content.querySelectorAll('script'))
            .filter(tag => tag.dataset.article === id);
        if (!tags.length) return null;
        const ready = loadScripts(tags).then(() => {
            if (!window.ArticleStudy?.get(id)) throw Error('Incomplete article');
        }).finally(() => articles.delete(id));
        articles.set(id, ready);
        return ready;
    }
    function assignment(user) {
        const work = [ensure(user), ...(window.PreviewNotesState?.assigned(user) || []).map(note => article(note.id))].filter(Boolean);
        return work.length ? Promise.all(work) : null;
    }
    window.LessonLoader = { ensure, assignment, article, hint, cancel, cancelResume };
    // Sign-in may have completed before the deferred runtime. Share that
    // request with finishLogin instead of charging another round trip.
    if (studentBoot.pending) ensure(studentBoot.pending)?.catch(() => {});
    else if (studentBoot.courseHint) hint(studentBoot.courseHint);
})();
