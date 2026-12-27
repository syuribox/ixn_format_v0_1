// file:ixne_plugin_html_simple.js
// IXNエディタ
// 簡易HTML読み書きプラグイン
// 2026-12-18 : ver0.1 初版　License CC0

"use strict";
(function() {
  function escapeHtml(text) {
    return ixnUtil.escapeHtml(text);
  }
  registerLoadPlugin({
    id: 'html_simple',
    label: '簡易HTML読み込み',
    inputMode: 'file',
    accept: '.html,.htm,text/html',
    description:
      `簡易HTMLを読み込みます。
      ・[[code:<h1>]] → 作品タイトル
      ・[[code:<h2>]] → 章タイトル
      ・[[code:<h3>]] → 話タイトル
      ・[[code:<ruby><rt>]] → [[code:|親文字《ルビ》]]
      ・[[code:<em>]] → [[code:《《傍点》》]]
      ・[[code:<hr>]] → ──────────
      ・[[code:<ul><li>]] → ・リスト
      その他のタグは基本的に除去します。
    `,

    async handleFile(file) {
      const html = await file.text();
      return parseSimpleHtml(html);
    }
  });

  function parseSimpleHtml(html) {
    // 改行正規化
    html = ixnUtil.normalizeNewlines(html);

    // 不要なタグを先に除去（script, style）
    html = html.replaceAll(/<script[\s\S]*?<\/script>/gi, '');
    html = html.replaceAll(/<style[\s\S]*?<\/style>/gi, '');

    const result = {
      title: '',
      catchphrase: '',
      synopsis: '',
      tags: '',
      items: []
    };

    let currentChapter = '';
    let currentEpisode = null;
    let inSynopsis = false;

    // ブロック単位で大まかに分割
    const blocks = html.split(/(?=<h[1-3]|<hr|<ul|<p|<div)/i);

    for (let block of blocks) {
      block = block.trim();
      if (!block) continue;

      // h1: タイトル
      const h1 = block.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      if (h1) {
        result.title = stripTags(h1[1]).trim();
        continue;
      }

      // h2: 章
      const h2 = block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
      if (h2) {
        if (currentEpisode) {
          result.items.push(currentEpisode);
          currentEpisode = null;
        }
        currentChapter = stripTags(h2[1]).trim() || '（無題）';
        result.items.push({
          etype: 'chapter',
          id: ixnUtil.generateId(),
          name: currentChapter
        });
        continue;
      }

      // h3: 話タイトル
      const h3 = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      if (h3) {
        if (currentEpisode) result.items.push(currentEpisode);
        currentEpisode = {
          etype: 'episode',
          title: stripTags(h3[1]).trim() || '（無題）',
          reserve: '',
          complete: false,
          preface: '',
          body: '',
          afterword: ''
        };
        continue;
      }

      // 本文として処理
      if (!currentEpisode) {
        // タイトル前の内容はあらすじ候補
        if (!result.synopsis && block.length > 20) {
          result.synopsis = htmlToText(block);
        }
        continue;
      }

      currentEpisode.body += (currentEpisode.body ? '\n' : '') + htmlToText(block);
    }

    if (currentEpisode) result.items.push(currentEpisode);

    // 本文の末尾空白整理
    for (const item of result.items) {
      if (item.etype === 'episode') {
        item.body = item.body.replace(/\n+$/, '').trim();
      }
    }

    if (!result.items.some(it => it.etype === 'episode')) {
      throw new Error('話タイトル（h3）が見つかりませんでした');
    }

    return result;
  }

  function htmlToText(html) {
    let text = html;
    // ruby
    text = text.replaceAll(/<ruby[^>]*>([\s\S]*?)<rt[^>]*>([\s\S]*?)<\/rt>[\s\S]*?<\/ruby>/gi,
      (m, base, ruby) => `|${stripTags(base)}《${stripTags(ruby)}》`);
    // em → 傍点
    text = text.replaceAll(/<em[^>]*>([\s\S]*?)<\/em>/gi,
      (m, content) => `《《${stripTags(content)}》》`);
    // strong / b
    text = text.replaceAll(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi,
      (m, tag, content) => `**${stripTags(content)}**`);
    // hr
    text = text.replaceAll(/<hr[^>]*>/gi, '\n──────────\n');
    // ul / li
    text = text.replaceAll(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (m, content) => {
      return content.replaceAll(/<li[^>]*>([\s\S]*?)<\/li>/gi, (m2, li) => '・' + stripTags(li).trim() + '\n');
    });
    // br
    text = text.replaceAll(/<br\s*\/?>/gi, '\n');
    // p
    text = text.replaceAll(/<p[^>]*>([\s\S]*?)<\/p>/gi, (m, content) => stripTags(content).trim() + '\n\n');
    // 残りのタグ除去
    text = stripTags(text);
    // 連続改行整理
    text = text.replaceAll(/\n{3,}/g, '\n\n').trim();
    return text;
  }
  function stripTags(str) {
    return String(str || '').replaceAll(/<[^>]+>/g, '');
  }

  //////////////////////////////////

  registerOutputPlugin({
    id: 'html_simple',
    label: '簡易HTML書き出し',
    defaultExt: '.html',
    message: `簡易的なHTMLファイルとして出力します
      ・目次移動機能があります
      ・ダークモードに対応しています
      　[[code:(prefers-color-scheme: dark)]]`,

    async generate(fileName, allData) {
      const title = (allData.title || '無題').trim();
      const synopsis = (allData.synopsis || '').trim();
      const tags = (allData.tags || '').trim();
      const data = allData.data;

      const lines = [];
      lines.push('<!DOCTYPE html>');
      lines.push('<html lang="ja">');
      lines.push('<head>');
      lines.push('<meta charset="UTF-8">');
      lines.push(`<title>${escapeHtml(title)}</title>`);
      lines.push('<style>');
      lines.push(`
:root {
  --bg: #ffffff;
  --text: #222222;
  --border: #cccccc;
  --accent: #0066cc;
  --hr: #dddddd;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #1a1a1a;
    --text: #e0e0e0;
    --border: #444444;
    --accent: #4da3ff;
    --hr: #333333;
  }
}
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", sans-serif;
  max-width: 800px;
  margin: 2em auto;
  line-height: 1.8;
  background: var(--bg);
  color: var(--text);
  padding: 0 1em;
}
h1 {
  border-bottom: 2px solid var(--accent);
  padding-bottom: 0.3em;
}
h2 {
  border-left: 4px solid var(--accent);
  padding-left: 0.5em;
  margin-top: 1.5em;
}
h3 {
  margin-top: 1.2em;
}
a { color: var(--accent); }
hr {
  border: none;
  border-top: 1px solid var(--hr);
  margin: 2em 0;
}
ruby rt {
  font-size: 0.6em;
}
em {
  font-style: normal;
  text-emphasis: "・";
  -webkit-text-emphasis: "・";
  text-emphasis-position: over right;
  -webkit-text-emphasis-position: over right;
}
`);
      lines.push('</style>');
      lines.push('</head>');
      lines.push('<body>');

      // タイトル
      lines.push(`<h1>${escapeHtml(title)}</h1>`);

      // あらすじ
      if (synopsis) {
        lines.push('<h2>あらすじ</h2>');
        lines.push(`<p>${escapeHtml(synopsis).replace(/\n/g, '<br>')}</p>`);
      }

      // タグ
      if (tags) {
        lines.push(`<p><strong>タグ:</strong> ${escapeHtml(tags)}</p>`);
      }

      lines.push('<hr>');

      // 目次
      lines.push('<h2 id="toc">目次</h2>');
      lines.push('<ul>');
      let epCount = 0;
      for (const item of data.items) {
        if (item.etype === 'chapter') {
          lines.push(`<li><strong>${escapeHtml(item.name)}</strong></li>`);
        } else if (item.etype === 'episode') {
          epCount++;
          lines.push(`<li><a href="#ep${epCount}">${escapeHtml(item.title || '（無題）')}</a></li>`);
        }
      }
      lines.push('</ul>');
      lines.push('<hr>');

      // 本文
      epCount = 0;
      for (const item of data.items) {
        if (item.etype === 'chapter') {
          lines.push(`<h2>${escapeHtml(item.name)}</h2>`);
        } else if (item.etype === 'episode') {
          epCount++;
          const epTitle = item.title || '（無題）';
          const bodyText = item.body || '';
          const charCount = ixnUtil.countBodyChars(bodyText);
          const reserve = item.reserve || '';

          lines.push(`<h3 id="ep${epCount}">${escapeHtml(epTitle)}</h3>`);
          lines.push(`<p style="font-size:0.9em; color:var(--text); opacity:0.8;">`);
          lines.push(`  <a href="#toc">↑ 目次へ</a>`);
          lines.push(`  ／ 文字数: ${charCount.toLocaleString()}字`);
          if (reserve) {
            lines.push(`  ／ 予約: ${escapeHtml(reserve)}`);
          }
          if (item.complete) {
            lines.push(`  ／ <strong>完結</strong>`);
          }
          lines.push(`</p>`);

          if (item.preface) {
            lines.push('<p><b>【前書き】</b></p>');
            lines.push(`<div>${textToHtml(item.preface)}</div>`);
          }

          lines.push(`<div>${textToHtml(bodyText)}</div>`);

          if (item.afterword) {
            lines.push('<p><b>【後書き】</b></p>');
            lines.push(`<div>${textToHtml(item.afterword)}</div>`);
          }

          lines.push('<hr>');
        }
      }

      lines.push('</body>');
      lines.push('</html>');

      const content = lines.join('\n');
      const blob = new Blob([content], { type: 'text/html;charset=utf-8' });

      let safeName = title.replace(/[\\/:*?"<>|]/g, '＿').substring(0, 40) || 'novel';
      if (!fileName || fileName === 'untitled') {
        fileName = safeName + '.html';
      } else if (!fileName.endsWith('.html')) {
        if (!fileName.endsWith('.htm')) {
          fileName = fileName.replace(/\.[^.]+$/, '') + '.html';
        }
      }

      return {
        blob,
        fileName,
        status: `簡易HTMLを出力しました（${epCount}話）`
      };
    }
  });

  //////////////////////////////////

  registerOutputPlugin({
    id: 'html_zip',
    label: 'HTML（話ごと＋ZIP）',
    defaultExt: '.zip',
    message: `簡易的なHTMLファイルに話分割したZIPで出力します
      ・[[file:index.html]] と目次移動機能があります
      ・各話は[[file:ep0001.html]] からの連番です
      ・前後移動リンクがあります
      ・ダークモードに対応しています
      　[[code:(prefers-color-scheme: dark)]]`,

    async generate(fileName, allData) {
      const title = (allData.title || '無題').trim();
      const synopsis = (allData.synopsis || '').trim();
      const tags = (allData.tags || '').trim();
      const catchphrase = (allData.catchphrase || '').trim();
      const data = allData.data;

      const episodes = [];
      const chapters = [];
      let currentChapter = '';

      for (const item of data.items) {
        if (item.etype === 'chapter') {
          currentChapter = item.name || '';
          chapters.push(currentChapter);
        } else if (item.etype === 'episode') {
          episodes.push({
            ...item,
            chapter: currentChapter,
            index: episodes.length + 1
          });
        }
      }

      if (episodes.length === 0) {
        throw new Error('話が1つもありません');
      }

      const zip = new JSZip();

      // 共通CSS
      const css = `
:root {
  --bg: #ffffff;
  --text: #222;
  --muted: #666;
  --border: #ddd;
  --accent: #0066cc;
  --hr: #eee;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #1a1a1a;
    --text: #e0e0e0;
    --muted: #aaa;
    --border: #444;
    --accent: #4da3ff;
    --hr: #333;
  }
}
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", sans-serif;
  max-width: 780px;
  margin: 2em auto;
  padding: 0 1.2em;
  line-height: 1.85;
  background: var(--bg);
  color: var(--text);
}
h1 { border-bottom: 2px solid var(--accent); padding-bottom: 0.3em; }
h2 { border-left: 4px solid var(--accent); padding-left: 0.6em; margin-top: 1.8em; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
.nav {
  font-size: 0.9em;
  color: var(--muted);
  margin: 0.8em 0;
  display: flex;
  gap: 1em;
  flex-wrap: wrap;
}
.meta { font-size: 0.85em; color: var(--muted); }
hr { border: none; border-top: 1px solid var(--hr); margin: 2em 0; }
.body { margin: 1.2em 0; }
ruby rt { font-size: 0.6em; }
em {
  font-style: normal;
  text-emphasis: "・";
  -webkit-text-emphasis: "・";
  text-emphasis-position: over right;
  -webkit-text-emphasis-position: over right;
}
.chapter-label { color: var(--accent); font-weight: bold; }
  `;
      zip.file('style.css', css.trim());

      // 目次 index.html
      let indexHtml = buildHtmlHead(title + ' - 目次');
      indexHtml += `<h1>${escapeHtml(title)}</h1>\n`;
      if (catchphrase) indexHtml += `<p class="meta">${escapeHtml(catchphrase)}</p>\n`;
      if (synopsis) {
        indexHtml += `<h2>あらすじ</h2>\n<div class="body">${textToHtml(synopsis)}</div>\n`;
      }
      if (tags) indexHtml += `<p class="meta"><strong>タグ:</strong> ${escapeHtml(tags)}</p>\n`;
      indexHtml += `<hr>\n<h2>目次</h2>\n<ul>\n`;

      let lastCh = '';
      for (const ep of episodes) {
        if (ep.chapter && ep.chapter !== lastCh) {
          indexHtml += `<li class="chapter-label">${escapeHtml(ep.chapter)}</li>\n`;
          lastCh = ep.chapter;
        }
        const charCount = (ep.body || '').replace(/\s/g, '').length;
        indexHtml += `<li><a href="ep${String(ep.index).padStart(3, '0')}.html">${escapeHtml(ep.title || '（無題）')}</a>`;
        indexHtml += ` <span class="meta">(${charCount.toLocaleString()}字)</span></li>\n`;
      }
      indexHtml += `</ul>\n`;
      indexHtml += buildHtmlFoot();
      zip.file('index.html', indexHtml);

      // 各話
      for (let i = 0; i < episodes.length; i++) {
        const ep = episodes[i];
        const prev = episodes[i - 1];
        const next = episodes[i + 1];
        const num = String(ep.index).padStart(3, '0');
        const charCount = ixnUtil.countBodyChars(ep.body || '');

        let html = buildHtmlHead(ep.title || '（無題）');
        html += `<div class="nav">\n`;
        html += `  <a href="index.html">↑ 目次</a>\n`;
        if (prev) html += `  <a href="ep${String(prev.index).padStart(3, '0')}.html">← 前の話</a>\n`;
        if (next) html += `  <a href="ep${String(next.index).padStart(3, '0')}.html">次の話 →</a>\n`;
        html += `</div>\n`;

        if (ep.chapter) html += `<p class="chapter-label">${escapeHtml(ep.chapter)}</p>\n`;
        html += `<h1>${escapeHtml(ep.title || '（無題）')}</h1>\n`;
        html += `<p class="meta">文字数: ${charCount.toLocaleString()}字`;
        if (ep.reserve) html += ` ／ 予約: ${escapeHtml(ep.reserve)}`;
        if (ep.complete) html += ` ／ <strong>完結</strong>`;
        html += `</p>\n`;

        if (ep.preface) {
          html += `<p class="meta"><b>【前書き】</b></p>\n<div class="body">${textToHtml(ep.preface)}</div>\n`;
        }
        html += `<div class="body">${textToHtml(ep.body || '')}</div>\n`;
        if (ep.afterword) {
          html += `<p class="meta"><b>【後書き】</b></p>\n<div class="body">${textToHtml(ep.afterword)}</div>\n`;
        }

        html += `<hr>\n<div class="nav">\n`;
        html += `  <a href="index.html">↑ 目次</a>\n`;
        if (prev) html += `  <a href="ep${String(prev.index).padStart(3, '0')}.html">← 前の話</a>\n`;
        if (next) html += `  <a href="ep${String(next.index).padStart(3, '0')}.html">次の話 →</a>\n`;
        html += `</div>\n`;
        html += buildHtmlFoot();

        zip.file(`ep${num}.html`, html);
      }

      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });

      let safeName = title.replace(/[\\/:*?"<>|]/g, '＿').substring(0, 40) || 'novel';
      const outName = (fileName && fileName !== 'untitled')
        ? fileName.replace(/\.[^.]+$/, '') + '.zip'
        : safeName + '.zip';

      return {
        blob,
        fileName: outName,
        status: `HTML（話ごと）をZIP出力しました（${episodes.length}話）`
      };
    }
  });

  function buildHtmlHead(title) {
    return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
`;
  }

  function buildHtmlFoot() {
    return `</body>\n</html>\n`;
  }

  function textToHtml(text) {
    if (!text) return '';
    const html = ixnUtil.processMarkup(text).replaceAll(/\n/g, '<br>');
    return html;
  }
})();
