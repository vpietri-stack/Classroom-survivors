(() => {
  const lesson = window.InteractiveNotesData;
  const names = { mia: 'Mia', lily: 'Lily', tom: 'Tom', eva: 'Eva' };
  for (const [index, page] of lesson.pages.entries()) {
    if (!page.dialogueGroups) continue;
    const article = document.getElementById('page-' + (index + 1));
    const access = document.createElement('div');
    access.className = 'pu1-p95-mobile-dialogues';
    access.setAttribute('aria-label', '手机点读');
    for (const name of page.dialogueGroups) {
      const group = document.createElement('section');
      const heading = document.createElement('h3');
      heading.textContent = names[name];
      group.append(heading);
      for (const part of ['where', 'place', 'what', 'action']) {
        const id = name + '-' + part;
        const clip = lesson.clips[id];
        const button = document.createElement('button');
        button.type = 'button'; button.dataset.mobileClip = id;
        button.textContent = clip.text;
        const translation = document.createElement('small');
        translation.lang = 'zh-CN'; translation.textContent = clip.translation;
        button.append(translation);
        button.addEventListener('click', () => article.querySelector('[data-clip="' + id + '"]').click());
        group.append(button);
      }
      access.append(group);
    }
    article.append(access);
  }
})();