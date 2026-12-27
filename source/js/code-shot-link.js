/* 调用链代码块中的序号标记：点击后打开对应过程截图 */

(function () {
  'use strict';

  document.addEventListener('click', function (e) {
    var link = e.target && e.target.closest ? e.target.closest('.code-shot-link') : null;
    if (!link) return;
    e.preventDefault();

    var url = link.getAttribute('data-shot-url') || link.getAttribute('href');
    if (!url) return;

    var target = null;
    var images = document.querySelectorAll('.markdown-body img');
    for (var i = 0; i < images.length; i++) {
      var img = images[i];
      var src = img.getAttribute('data-src') || img.getAttribute('src') || '';
      if (src === url) {
        target = img;
        break;
      }
    }

    // 优先通过主题的 fancybox 预览打开
    if (target) {
      var anchor = target.closest('a.fancybox');
      if (anchor) {
        anchor.click();
        return;
      }
    }
    window.open(url, '_blank', 'noopener');
  });
})();
