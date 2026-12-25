// file:ixne_plugin_odt_alpha.js
// IXNエディタ
// ODT読み込みプラグイン
// 2026-12-24 : ver0.1 初版　License CC0
"use strict";
(function() {
  registerLoadPlugin({
    id: 'odt_alpha',
    label: 'ODT（アルファ）',
    inputMode: 'file',
    accept: '.odt,application/vnd.oasis.opendocument.text',
    description: `LibreOffice / OpenDocument (.odt) を簡易読み込みします。`,

    async detect(file) {
      if (!file.name.toLowerCase().endsWith('.odt')) return { score: 0 };
      try {
        const zip = await JSZip.loadAsync(file);
        if (zip.file('content.xml')) {
          return { score: 94, reason: 'content.xml' };
        }
      } catch {}
      return { score: 0 };
    },
    async handleFile(file) {
      const zip = await JSZip.loadAsync(file);
      const content = zip.file('content.xml');
      if (!content) throw new Error('content.xml が見つかりません');
      const xml = await content.async('text');
      const items = parseOdt(xml);
      return {
        title: file.name.replace(/\.odt$/i, ''),
        catchphrase: '',
        synopsis: '',
        tags: '',
        items
      };
    }
  });
function parseOdt(xml) {
  const items = [];
  const parts = xml.split(/<text:h[^>]*>/);
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    const endH = part.indexOf('</text:h>');
    const title = endH >= 0 ? stripTags(part.slice(0, endH)) : '';
    const rest = endH >= 0 ? part.slice(endH) : part;
    // rest を <text:p> で分割して改行にする
    const body = paragraphsToText(rest);
    if (title || body) {
      items.push({
        etype: 'episode',
        title: title || `話${i}`,
        reserve: '',
        complete: false,
        preface: '',
        body: body,
        afterword: ''
      });
    }
  }
  if (items.length === 0) {
    items.push({
      etype: 'episode',
      title: '本文',
      reserve: '',
      complete: false,
      preface: '',
      body: paragraphsToText(xml),
      afterword: ''
    });
  }
  return items;
}

function paragraphsToText(xmlFragment) {
  const paras = xmlFragment.split(/<text:p[ \t\r\n>]/).slice(1);
  const lines = paras.map(p => {
    // 先頭の半角空白だけを見る（全角は残す）
    const trimmedStart = p.replace(/^[ \t\r\n]+/, '');
    if (trimmedStart.startsWith('/') || trimmedStart.startsWith('/>')) {
      return '';
    }

    const gt = p.indexOf('>');
    const inner = gt >= 0 ? p.slice(gt + 1) : p;
    const end = inner.indexOf('</text:p>');
    let text = end >= 0 ? inner.slice(0, end) : inner;

    text = text.replace(/<text:line-break\s*\/?>/g, '\n');
    return stripTags(text); // ここでは trim しない
  });

  return lines.join('\n').replace(/\n+$/, '');
}
function stripTags(s) {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
    // .trim() はしない
}
})();
