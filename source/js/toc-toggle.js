/* 右侧目录：箭头按钮放在「目录」左侧，点击将目录收起到右侧边缘 / 再展开 */

(function () {
  'use strict';

  var STORAGE_KEY = 'fluid-toc-hidden';

  function init() {
    var toc = document.getElementById('toc');
    if (!toc) return;
    var header = toc.querySelector('.toc-header');
    if (!header || header.querySelector('.toc-toggle-btn')) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toc-toggle-btn';

    function apply(collapsed) {
      document.body.classList.toggle('toc-collapsed', collapsed);
      btn.classList.toggle('is-collapsed', collapsed);
      btn.textContent = collapsed ? '←' : '→';
      btn.title = collapsed ? '显示目录' : '隐藏目录';
      btn.setAttribute('aria-label', collapsed ? '显示目录' : '隐藏目录');
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }

    var saved = null;
    try {
      saved = window.localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      // 隐私模式下 localStorage 不可用，忽略即可
    }
    apply(saved === '1');

    btn.addEventListener('click', function () {
      var collapsed = !document.body.classList.contains('toc-collapsed');
      apply(collapsed);
      try {
        window.localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
      } catch (e) {
        // 忽略存储异常
      }
    });

    header.insertBefore(btn, header.firstChild);

    // 目录内容由 tocbot 异步生成，有内容后再显示按钮
    function syncVisibility() {
      if (toc.querySelector('.toc-list-item')) {
        btn.classList.add('is-ready');
      }
    }
    syncVisibility();
    if (window.MutationObserver) {
      new MutationObserver(syncVisibility).observe(toc, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
