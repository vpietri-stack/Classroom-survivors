(function () {
  'use strict';
  const lesson = window.InteractiveNotesData, player = window.InteractiveNotesPOC;
  if (!lesson || !player) return;
  lesson.pages.forEach((page, index) => {
    const article = document.getElementById('page-' + (index + 1));
    if (!article) return;
    const list = document.createElement('details');
    list.className = 'p66-list';
    const summary = document.createElement('summary');
    summary.textContent = '点读列表 · 听一听，跟着读';
    list.append(summary);
    const picks = document.createElement('div');
    picks.className = 'p66-list-items';
    for (const id of page.picks) {
      const clip = lesson.clips[id];
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.p66Clip = id;
      const en = document.createElement('b');
      en.lang = 'en';
      const who = clip.speaker === 'tom' ? 'Tom: ' : clip.speaker === 'mia' ? 'Mia: ' : '';
      en.textContent = who + clip.text;
      const cn = document.createElement('span');
      cn.textContent = clip.translation;
      button.append(en, cn);
      button.addEventListener('click', () => player.playClip(id));
      picks.append(button);
    }
    list.append(picks);
    article.append(list);
  });
  window.addEventListener('notes-select', e => {
    document.querySelectorAll('[data-p66-clip]').forEach(button => {
      if (e.detail.id === button.dataset.p66Clip) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  });
})();
