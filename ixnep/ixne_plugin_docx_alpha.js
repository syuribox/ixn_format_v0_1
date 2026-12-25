// file: ixne_plugin_docx_alpha.js
// DOCX簡易読み込み（アルファ版・ルビ＆見出し対応）
// License CC0

"use strict";
(function() {
  registerLoadPlugin({
    id: 'docx_alpha',
    label: 'DOCX（アルファ）',
    inputMode: 'file',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    description:
      `DOCX(MS-Word Document)を簡易読み込みします。
      ・見出し（Heading1〜3）で話を分割
      ・ルビは |親文字《ルビ》 形式に変換
      ・太字などの装飾は無視
      ・画像は無視
    `,
    async detect(file) {
      if (!file.name.toLowerCase().endsWith('.docx')) return { score: 0 };
      try {
        const zip = await JSZip.loadAsync(file);
        if (zip.file('word/document.xml')) {
          return { score: 95, reason: 'word/document.xml' };
        }
      } catch {}
      return { score: 0 };
    },
    async handleFile(file) {
      const zip = await JSZip.loadAsync(file);
      const docFile = zip.file('word/document.xml');
      if (!docFile) throw new Error('word/document.xml が見つかりません');

      const xml = await docFile.async('text');
      const { title, items } = parseDocx(xml, file.name);

      return {
        title: title || file.name.replace(/\.docx$/i, ''),
        catchphrase: '',
        synopsis: '',
        tags: '',
        items
      };
    }
  });
  function parseDocx(xml, fileName) {
    const items = [];
    let currentTitle = '';
    let currentBody = [];
    let workTitle = '';
    // 段落単位で分割
    const paragraphs = xml.split(/<w:p[\s>]/).slice(1);
    for (const p of paragraphs) {
      const pEnd = p.indexOf('</w:p>');
      const para = pEnd >= 0 ? p.slice(0, pEnd) : p;

      const isHeading = /<w:pStyle[^>]*w:val="Heading[1-3]"/i.test(para) ||
                        /<w:outlineLvl/i.test(para);
      const text = extractParaText(para);
      if (isHeading && text.trim()) {
        // 前の話を確定
        if (currentBody.length || currentTitle) {
          items.push(makeEpisode(currentTitle, currentBody.join('\n')));
        }
        currentTitle = text.trim();
        currentBody = [];
        if (!workTitle) workTitle = currentTitle; // 最初の見出しを作品タイトル候補に
      } else if (text) {
        currentBody.push(text);
      }
    }
    // 最後の話
    if (currentBody.length || currentTitle) {
      items.push(makeEpisode(currentTitle || '本文', currentBody.join('\n')));
    }
    if (items.length === 0) {
      items.push(makeEpisode('本文', ''));
    }
    return {
      title: workTitle || fileName.replace(/\.docx$/i, ''),
      items
    };
  }
  function extractParaText(para) {
    let result = '';
    // ルビを先に処理
    para = para.replace(/<w:ruby>([\s\S]*?)<\/w:ruby>/g, (m, inner) => {
      const base = extractWt(inner.match(/<w:rubyBase>([\s\S]*?)<\/w:rubyBase>/)?.[1] || '');
      const rt = extractWt(inner.match(/<w:rt>([\s\S]*?)<\/w:rt>/)?.[1] || '');
      if (base && rt) {
        return `|${base}《${rt}》`;
      }
      return base || rt || '';
    });
    // 残りの <w:t>
    result += extractWt(para);
    return result;
  }
  function extractWt(xml) {
    if (!xml) return '';
    const parts = [];
    const re = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
    let m;
    while ((m = re.exec(xml)) !== null) {
      parts.push(decodeXml(m[1]));
    }
    return parts.join('');
  }
  function decodeXml(s) {
    return s
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'");
  }
  function makeEpisode(title, body) {
    return {
      etype: 'episode',
      title: title || '（無題）',
      reserve: '',
      complete: false,
      preface: '',
      body: body,
      afterword: ''
    };
  }
})();
