/* 为较长的代码块（java、yaml、text 等）添加收起 / 展开按钮 */

(function () {
  'use strict';

  // 仅对高度超过该值的代码块启用，避免短代码块出现无意义的按钮
  var MIN_HEIGHT = 320;

  function init() {
    var figures = document.querySelectorAll('.markdown-body figure.highlight');
    figures.forEach(function (figure) {
      if (figure.dataset.foldReady) return;
      figure.dataset.foldReady = '1';

      var table = figure.querySelector('table');
      if (!table) return;
      if (figure.getBoundingClientRect().height < MIN_HEIGHT) return;

      // 用包裹层控制折叠高度，避免直接改 table 的布局
      var body = document.createElement('div');
      body.className = 'code-fold-body';
      table.parentNode.insertBefore(body, table);
      body.appendChild(table);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-fold-btn';
      btn.setAttribute('aria-expanded', 'true');
      btn.textContent = '收起 ▲';
      btn.addEventListener('click', function () {
        var folded = figure.classList.toggle('is-folded');
        btn.textContent = folded ? '展开 ▼' : '收起 ▲';
        btn.setAttribute('aria-expanded', folded ? 'false' : 'true');
      });
      figure.appendChild(btn);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
