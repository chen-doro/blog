/* 把调用链代码块中的序号（①②…）替换为可点击链接，点击可查看对应过程截图 */

'use strict';

const HAS_MARKER = /[①-⑳㉑-㉟㊱-㊿]/;
const MARKER_RE = /[①-⑳㉑-㉟㊱-㊿]/g;
const IMG_RE = /<img\b[^>]*>/g;
const FIGURE_RE = /<figure class="highlight[\s\S]*?<\/figure>/g;

function attr(tag, name) {
  const m = tag.match(new RegExp(name + '="([^"]*)"'));
  return m ? m[1] : '';
}

function processSection(html) {
  // 收集本阶段「序号 -> 截图地址」
  const map = {};
  let m;
  IMG_RE.lastIndex = 0;
  while ((m = IMG_RE.exec(html))) {
    const alt = attr(m[0], 'alt');
    const src = attr(m[0], 'src');
    const marker = alt && alt.match(/^[①-⑳㉑-㉟㊱-㊿]/);
    if (marker && src && !map[marker[0]]) {
      map[marker[0]] = { src, alt };
    }
  }
  if (!Object.keys(map).length) return html;

  return html.replace(FIGURE_RE, (figure) =>
    figure.replace(MARKER_RE, (ch) => {
      const shot = map[ch];
      if (!shot) return ch;
      return `<a class="code-shot-link" href="${shot.src}" data-shot-url="${shot.src}" title="查看截图：${shot.alt}">${ch}</a>`;
    })
  );
}

hexo.extend.filter.register('after_post_render', function (data) {
  const content = data.content;
  if (!content || !HAS_MARKER.test(content)) return data;

  // 按 h3 标题（阶段一 / 阶段二 …）分段，序号仅在各自阶段内匹配
  const parts = content.split(/(?=<h3\b)/);
  data.content = parts.map(processSection).join('');
  return data;
});
