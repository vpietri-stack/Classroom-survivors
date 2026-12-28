(() => {
    'use strict';
    const feedback = window.BanBanFeedback;
    if (!feedback) return;
    let dialog, previous, frozen, viewer, lastSubmission, sending = false, receipt = false;

    function mount() {
        const style = document.createElement('style');
        style.textContent = '#bb-report{color:#f1f5f9;background:#172337;border:1px solid #64748b;border-radius:16px;width:min(92vw,31rem);max-height:88vh;box-sizing:border-box;padding:1rem;overflow:auto;touch-action:pan-y;overscroll-behavior:contain;font:16px system-ui;z-index:2147483647}' +
            '#bb-report::backdrop{background:rgba(0,0,0,.72)}#bb-report.bb-report-fallback[open]{position:fixed;inset:0;margin:auto;box-shadow:0 0 0 100vmax rgba(0,0,0,.72)}' +
            '#bb-report h2{font-size:1.4rem;margin:0 0 .5rem}#bb-report p{margin:.6rem 0}#bb-report label{display:block;margin:.75rem 0 .25rem}#bb-report select,#bb-report textarea,#bb-report input[type=text]{display:block;width:100%;padding:.65rem;background:#0f172a;color:#fff;border:1px solid #94a3b8;border-radius:6px;box-sizing:border-box;font:inherit}' +
            '#bb-report textarea{min-height:5rem;resize:vertical;user-select:text;-webkit-user-select:text}#bb-report button,#bb-report summary{cursor:pointer;min-height:44px}#bb-report button{padding:.45rem .8rem;border-radius:7px;border:1px solid #94a3b8;color:#fff;background:#263950}#bb-report button[type=submit]{background:#075985}#bb-report button:disabled{opacity:.65}' +
            '#bb-report .bb-report-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.75rem} #bb-report pre{touch-action:pan-y;user-select:text;-webkit-user-select:text;max-height:12rem;white-space:pre-wrap;overflow:auto;overflow-wrap:anywhere;font-size:.8rem;background:#0f172a;padding:.5rem}';
        document.head.appendChild(style);
        dialog = document.createElement('dialog');
        dialog.id = 'bb-report';
        dialog.lang = 'zh-CN';
        dialog.setAttribute('aria-labelledby', 'bb-report-title');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('role', 'dialog');
        dialog.innerHTML = '<h2 id="bb-report-title">反馈问题</h2>' +
            '<form><label for="bb-report-category">遇到了什么问题？</label>' +
            '<select id="bb-report-category" name="category" required><option value="">请选择</option>' +
            '<option value="sign-in">登录</option><option value="lesson">打开课程</option>' +
            '<option value="save">保存进度</option><option value="other">游戏、练习或其他</option></select>' +
            '<label for="bb-report-description">发生了什么？（必填）</label>' +
            '<textarea id="bb-report-description" name="description" required maxlength="500" placeholder="例如：打开课程后一直显示加载中。"></textarea>' +
            '<p>请不要填写姓名、密码或联系方式。</p>' +
            '<label><input name="followUp" type="checkbox" checked> 随报告发送学生姓名和班级，方便老师跟进</label>' +
            '<p id="bb-report-followup-info" hidden></p>' +
            '<div id="bb-report-followup-manual" hidden>' +
                '<label for="bb-report-student-name">学生姓名</label>' +
                '<input id="bb-report-student-name" name="studentName" type="text" maxlength="60" autocomplete="off">' +
                '<label for="bb-report-student-class">上课时间或班级（选填）</label>' +
                '<input id="bb-report-student-class" name="studentClass" type="text" maxlength="50" autocomplete="off" placeholder="例如：周日 18:10">' +
            '</div>' +
            '<label><input name="attach" type="checkbox" checked> 附上技术信息（推荐）</label>' +
            '<p>包括当前页面、练习进度、语音准备和保存状态。不含录音或答题内容。</p>' +
            '<details><summary>查看将发送的技术信息</summary><pre tabindex="0"></pre></details>' +
            '<div class="bb-report-actions"><button type="submit">发送反馈</button><button type="button" data-close>取消</button></div>' +
            '</form><p role="status" aria-live="polite"></p><div data-done hidden><button type="button" data-close>返回</button></div>';
        document.body.appendChild(dialog);
        dialog.querySelector('form').addEventListener('submit', submit);
        const descriptionField = form().elements.description;
        descriptionField.addEventListener('invalid', event => {
            if (descriptionField.validity.valueMissing && form().elements.category.value) {
                event.preventDefault();
                askForDescription(descriptionField);
            }
        });
        dialog.querySelector('[name=attach]').addEventListener('change', preview);
        dialog.querySelector('[name=followUp]').addEventListener('change', updateFollowUp);
        dialog.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', close));
        dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
        dialog.addEventListener('keydown', event => {
            event.stopPropagation();
            if (!dialog.classList.contains('bb-report-fallback')) return;
            if (event.key === 'Escape') { event.preventDefault(); close(); }
            if (event.key === 'Tab') {
                const controls = Array.from(dialog.querySelectorAll('button,textarea,select,input,summary,pre'))
                    .filter(el => !el.disabled && el.getClientRects().length);
                const next = event.shiftKey ? controls[controls.length - 1] : controls[0];
                const wrap = event.shiftKey ? controls[0] : controls[controls.length - 1];
                if (event.target === wrap && next) { event.preventDefault(); next.focus(); }
            }
        });
    }

    function form() { return dialog.querySelector('form'); }
    function status(message) { dialog.querySelector('[role=status]').textContent = message; }
    function askForDescription(field) {
        status('请写一句话，告诉我们发生了什么。');
        field.focus();
    }
    function preview() {
        dialog.querySelector('pre').textContent = form().elements.attach.checked ?
            JSON.stringify(frozen, (k, v) => k === 'serverReceipt' ? '服务器响应凭证（仅用于核对请求）' : v, 2) : '不会发送技术信息。';
    }
    function signedInStudent() {
        const user = typeof authActiveUser !== 'undefined' ? authActiveUser : null;
        const token = typeof getSessionToken === 'function' ? getSessionToken() : null;
        if (!user?.id || !token || (user.role && user.role !== 'student')) return null;
        try {
            const claim = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
            if (claim.sub !== user.id || claim.role !== 'student' || claim.exp * 1000 <= Date.now()) return null;
        } catch { return null; }
        return { id: user.id, name: user.name || '', token };
    }
    function updateFollowUp() {
        const fields = form().elements;
        const on = fields.followUp.checked;
        const manual = on && !viewer;
        const info = dialog.querySelector('#bb-report-followup-info');
        info.hidden = false;
        info.textContent = !on ? '这份报告将匿名发送。' : viewer
            ? '老师和获授权的技术人员可在反馈中看到学生姓名和班级，用于跟进问题。取消勾选可匿名发送。' + (viewer.name ? ' 当前学生：' + viewer.name : '')
            : '老师和获授权的技术人员可看到这些信息，用于跟进问题。取消勾选可匿名发送。请勿填写电话、微信号或密码。';
        dialog.querySelector('#bb-report-followup-manual').hidden = !manual;
        fields.studentName.required = manual;
    }
    feedback.refreshReportDiagnostics = () => {
        if (!dialog?.hasAttribute('open') || lastSubmission || sending || receipt) return;
        frozen = feedback.snapshot();
        preview();
    };
    function close() {
        if (sending) return;
        if (typeof dialog.close === 'function' && !dialog.classList.contains('bb-report-fallback')) dialog.close();
        else {
            dialog.removeAttribute('open');
            dialog.style.display = 'none';
        }
        if (previous && previous.getClientRects().length) previous.focus();
    }

    feedback.open = (trigger, snapshot) => {
        if (!dialog) mount();
        if (dialog.hasAttribute('open')) return;
        previous = trigger;
        frozen = snapshot;
        const fields = form().elements;
        form().reset();
        viewer = signedInStudent();
        updateFollowUp();
        fields.category.value = trigger.dataset.bbReport || '';
        form().hidden = false;
        dialog.querySelector('[data-done]').hidden = true;
        dialog.querySelector('details').open = false;
        lastSubmission = null;
        receipt = false;
        status('');
        preview();
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else {
            dialog.style.display = 'block';
            dialog.classList.add('bb-report-fallback');
            dialog.setAttribute('open', '');
        }
        fields.category.focus();
    };

    async function submit(event) {
        event.preventDefault();
        if (sending || receipt) return;
        const fields = form().elements;
        const description = fields.description.value.trim().replace(/\b[A-F0-9]{4}(?:[\s-]?[A-F0-9]{4}){5}\b/gi, '[reset code removed]');
        if (!description) {
            askForDescription(fields.description);
            return;
        }
        let followUp = null, token;
        if (fields.followUp.checked) {
            if (viewer) {
                const current = signedInStudent();
                if (!current || current.id !== viewer.id) {
                    viewer = null;
                    updateFollowUp();
                    status('登录状态已改变。请填写学生姓名，或取消勾选后匿名发送。');
                    fields.studentName.focus();
                    return;
                }
                token = current.token;
                followUp = { mode: 'account' };
            } else {
                const name = fields.studentName.value.trim(), classTime = fields.studentClass.value.trim();
                if (!/^[\p{L}\p{M}][\p{L}\p{M} .·'’\-]*$/u.test(name) ||
                    !/^[\p{L}\p{M}\d :：().·/\-]*$/u.test(classTime) || /(?:\d[\s().-]*){7}/.test(classTime)) {
                    status('请填写学生姓名和上课时间或班级，不要填写联系方式。');
                    fields.studentName.focus();
                    return;
                }
                followUp = { mode: 'manual', name, classTime };
            }
        }
        const content = JSON.stringify({
            category: fields.category.value,
            description,
            diagnostics: fields.attach.checked ? frozen : null,
            ...(followUp ? { followUp } : {})
        });
        if (!lastSubmission || lastSubmission.content !== content) {
            const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
            lastSubmission = { content, id };
        }
        sending = true;
        for (const el of fields) el.disabled = true;
        status('正在发送…');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
            const endpoint = feedback.local ? '/__banban_local/reports' : API_BASE_URL + '/bugReports';
            const response = await fetch(endpoint, {
                method: 'POST', credentials: 'omit', cache: 'no-store', signal: controller.signal,
                headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Auth-Token': token } : {}) },
                body: JSON.stringify(Object.assign({ submissionId: lastSubmission.id }, JSON.parse(content)))
            });
            if (response.status === 401 && token) {
                viewer = null;
                updateFollowUp();
                status('无法确认登录账号。请填写学生姓名，或取消勾选后匿名发送。');
                return;
            }
            if (response.status === 429) { status('今天的反馈已达上限，请明天再试。内容还在。'); return; }
            if (!response.ok) throw new Error('Not acknowledged');
            const body = await response.json();
            if (!body || !/^BB-(?:[A-F0-9]{12}|[A-F0-9]{20})$/.test(body.id)) throw new Error('Receipt missing');
            receipt = true;
            form().hidden = true;
            dialog.querySelector('[data-done]').hidden = false;
            status(followUp && body.followUpAttached !== true ? "报告已发送，但未附带姓名和班级。编号：" + body.id : '已收到反馈。编号：' + body.id);
            dialog.querySelector('[data-done] button').focus();
        } catch {
            status('暂时未收到确认。内容还在，可以再试一次。');
        } finally {
            clearTimeout(timer);
            sending = false;
            for (const el of fields) el.disabled = false;
            if (!receipt) form().querySelector('[type=submit]').focus();
        }
    }
})();
