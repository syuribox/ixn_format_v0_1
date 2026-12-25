// file:ixne_plugin_estar.js
// IXNエディタ
// エブリスタ形式読み込みプラグイン
// 2026-12-18 : ver0.1 初版　License CC0

"use strict";
(function() {
  registerLoadPlugin({
    id: 'estar_txt',
    label: 'エブリスタ(PDF-txt)',
    inputMode: 'file',
    accept: '.txt,text/plain',
    description:
      `エブリスタのPDFをAcrobatで開き、全選択コピーしたテキストを読み込みます
      ・連番のページ番号行を自動除去
      ・[[code:#__ESTAR_PDF...]] マーカーを解釈
      ・章・エピソードを抽出します
      画像タグはそのまま保持されます
    `,
    async detect(file, { isZip }) {
      const head = await ixnUtil.peekHead(file, isZip, 5000);
      if (head.includes('#__ESTAR_PDF')) return { score: 98, reason: 'ESTARマーカー' };
      return { score: 0 };
    },
    async handleFile(file) {
      let text;
      const name = file.name.toLowerCase();
      if (name.endsWith('.zip') || (file.type || '').includes('zip')) {
        const ex = await ixnUtil.extractFirstTxtFromZip(file);
        if (!ex) throw new Error('ZIP内に.txtが見つかりません');
        text = ex.text;
      } else {
        text = await file.text();
      }
      if (!text || !text.trim()) {
        throw new Error('ファイルが空です');
      }
      const parsed = parseEstar(text);
      if (!parsed.episodes || parsed.episodes.length === 0) {
        throw new Error('エピソードが見つかりませんでした。エブリスタのPDFテキスト形式か確認してください');
      }
      return estarToIXNData(parsed);
    }
  });

  function extractMeta(text) {
    const result = { title: '', catchphrase: '', tags: '', synopsis: '' };

    const titleMatch = text.match(/作品名([^\n\r]+)/);
    if (titleMatch) result.title = titleMatch[1].trim();

    const catchMatch = text.match(/ひとこと紹介文([^\n\r]+)/);
    if (catchMatch) result.catchphrase = catchMatch[1].trim();

    const tagsMatch = text.match(/タグ([\s\S]*?)執筆状況/);
    if (tagsMatch) {
      let tags = tagsMatch[1].replaceAll(/[\r\n]/g, '').replaceAll(/[#、]/g, ' ');
      tags = tags.replaceAll(/\s+/g, ' ').trim();
      result.tags = tags;
    }

    const synMatch = text.match(/あらすじ([^\n\r]+)/);
    if (synMatch && synMatch[1].trim() !== '-') {
      result.synopsis = synMatch[1].trim();
    }

    return result;
  }

  function escapeFieldLines(text) {
    const lines = text.split('\n');
    const escaped = lines.map(line => {
      if (/^【■.+】\s*$/.test(line)) {
        return '\\' + line;
      }
      return line;
    });
    return escaped.join('\n');
  }

  function removeSequentialPageNumbers(text) {
    const lines = ixnUtil.textToLines(text);

    const candidates = [];
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (/^\d+$/.test(trimmed)) {
        const num = parseInt(trimmed, 10);
        if (num >= 1 && num <= 9999) {
          candidates.push({ index: i, value: num });
        }
      }
    }

    if (candidates.length < 2) return text;

    let isSequential = true;
    for (let i = 1; i < candidates.length; i++) {
      if (candidates[i].value !== candidates[i - 1].value + 1) {
        isSequential = false;
        break;
      }
    }

    if (!isSequential) return text;

    const removeSet = new Set(candidates.map(c => c.index));
    const filtered = lines.filter((_, i) => !removeSet.has(i));
    return filtered.join('\n');
  }

  function processTextContent(raw) {
    let text = raw.replaceAll(/[\r\n]+/g, '');
    text = text.replaceAll(/#__ESTAR_PDF_NEWLINE_V1__#/g, '\n');

    let lines = text.split('\n');
    lines = lines.filter(line => !line.trim().startsWith('-----------------------(p.'));

    while (lines.length > 0 && /^[ \t]*$/.test(lines[lines.length - 1])) {
      lines.pop();
    }

    let result = lines.join('\n');
    result = result.replaceAll(/\n{3,}/g, '\n\n');
    result = escapeFieldLines(result);

    return result;
  }

  function parseEstar(text) {
    const cleanedText = removeSequentialPageNumbers(text);

    const meta = extractMeta(cleanedText);
    const episodes = [];
    let currentChapter = '';

    const chapterRegex = /#__ESTAR_PDF_CHAPTER_START_V2__#【章】\s*([^#]+?)#__ESTAR_PDF_HEADING_END_V2__#/g;
    const chapters = [];
    let chMatch;
    while ((chMatch = chapterRegex.exec(cleanedText)) !== null) {
      chapters.push({ pos: chMatch.index, title: chMatch[1].trim() });
    }

    const epRegex = /#__ESTAR_PDF_EPISODE_START_V2__#([\s\S]*?)#__ESTAR_PDF_HEADING_END_V2__#/g;
    const epMatches = [...cleanedText.matchAll(epRegex)];

    for (let i = 0; i < epMatches.length; i++) {
      const match = epMatches[i];
      const epStartPos = match.index;
      const titleRaw = match[1];

      let epTitle = titleRaw
        .replaceAll(/#__ESTAR_PDF_NEWLINE_V1__#/g, '')
        .replaceAll(/[\r\n]/g, '')
        .replace(/^【エピソード】/, '')
        .trim();

      for (let j = chapters.length - 1; j >= 0; j--) {
        if (chapters[j].pos < epStartPos) {
          currentChapter = chapters[j].title;
          break;
        }
      }

      const nextStart = (i + 1 < epMatches.length) ? epMatches[i + 1].index : cleanedText.length;
      const section = cleanedText.substring(epStartPos, nextStart);

      const bodyStart = section.indexOf('#__ESTAR_PDF_BODY_START_V2__#');
      const bodyEnd = section.indexOf('#__ESTAR_PDF_BODY_END_V2__#');

      let body = '';
      if (bodyStart !== -1 && bodyEnd !== -1) {
        const bodyRaw = section.substring(
          bodyStart + '#__ESTAR_PDF_BODY_START_V2__#'.length,
          bodyEnd
        );
        body = processTextContent(bodyRaw);
      }

      episodes.push({
        chapter: currentChapter,
        title: epTitle || '（無題）',
        body: body
      });
    }

    return { ...meta, episodes };
  }

  function estarToIXNData(parsed) {
    const items = [];
    let lastChapter = '';

    for (const ep of parsed.episodes) {
      if (ep.chapter && ep.chapter !== lastChapter) {
        items.push({
          etype: 'chapter',
          id: ixnUtil.generateId(),
          name: ep.chapter
        });
        lastChapter = ep.chapter;
      }
      items.push({
        etype: 'episode',
        title: ep.title || '（無題）',
        reserve: '',
        complete: false,
        preface: '',
        body: ep.body || '',
        afterword: ''
      });
    }

    return {
      title: parsed.title || '（タイトルなし）',
      catchphrase: parsed.catchphrase || '',
      synopsis: parsed.synopsis || '',
      tags: parsed.tags || '',
      items
    };
  }
})();
