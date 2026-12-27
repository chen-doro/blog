/* 目录隐藏 / 显示按钮 */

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

    function apply(hidden) {
      toc.classList.toggle('toc-hidden', hidden);
      btn.textContent = hidden ? '显示目录' : '隐藏目录';
      btn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
    }

    var saved = null;
    try {
      saved = window.localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      // 隐私模式下 localStorage 不可用，忽略即可
    }
    apply(saved === '1');

    btn.addEventListener('click', function () {
      var hidden = !toc.classList.contains('toc-hidden');
      apply(hidden);
      try {
        window.localStorage.setItem(STORAGE_KEY, hidden ? '1' : '0');
      } catch (e) {
        // 忽略存储异常
      }
    });

    header.appendChild(btn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
