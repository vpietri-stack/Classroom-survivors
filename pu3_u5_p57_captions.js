(function () {
  'use strict';
  const image = document.querySelector('#page-3 .page-image');
  const template = document.getElementById('p57-stage-captions');
  if (image && template) image.after(template.content.cloneNode(true));
})();
