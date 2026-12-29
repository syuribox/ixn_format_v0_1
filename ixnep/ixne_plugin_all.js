// file:ixne_plugin_narou.js
// IXNエディタ
// なろうZIP/TXT読み込みプラグイン
// 2026-12-18 : ver0.1 初版　License CC0

"use strict";
(function() {
  registerLoadPlugin({
    id: 'narou',
    label: 'なろう形式(.txt/.zip)',
    inputMode: 'file',
    accept: '.txt,.zip,text/plain,application/zip',
    description:
      `小説家になろうの「投稿済み作品テキストダウンロード」形式を読み込みます
      ・単体の [[file:*.txt]] ファイル
      ・ZIPの場合は中の [[file:*.txt]] を自動抽出します
      前書き・後書き・章タイトルに対応しています
    `,
    async detect(file, { isZip }) {
        const head = await ixnUtil.peekHead(file, isZip, 4000);
        if (!head) return { score: 0 };
        if (head.includes('【Nコード】')) return { score: 100, reason: 'Nコード' };
        if (/エピソード\d+開始|第\d+部分開始/.test(head)) return { score: 94, reason: 'エピソード開始' };
        if (head.includes('【エピソードタイトル】') || head.includes('【サブタイトル】')) {
          return { score: 55, reason: 'タイトル項目' };
        }
        return { score: 0 };
      },
    async handleFile(file) {
      let text = '';

      const name = file.name.toLowerCase();
      if (name.endsWith('.zip') || file.type === 'application/zip') {
        const zip = await JSZip.loadAsync(file);
        const txtFiles = Object.keys(zip.files).filter(n =>
          n.toLowerCase().endsWith('.txt') && !zip.files[n].dir
        );
        if (txtFiles.length === 0) {
          throw new Error('ZIP内に .txt ファイルが見つかりません');
        }
        // 複数ある場合は最初のものを使用
        const target = txtFiles[0];
        text = await zip.file(target).async('text');
      } else {
        text = await file.text();
      }

      if (!text || !text.trim()) {
        throw new Error('ファイルの内容が空です');
      }

      const parsed = parseNarou(text);
      if (!parsed.episodes || parsed.episodes.length === 0) {
        throw new Error('エピソードが見つかりませんでした。なろうのダウンロード形式か確認してください');
      }

      return narouToIXNData(parsed);
    }
  });

  function extractBlock(text, startMarker, nextMarkers) {
    const startIdx = text.indexOf(startMarker);
    if (startIdx === -1) return '';
    let contentStart = startIdx + startMarker.length;
    while (contentStart < text.length && (text[contentStart] === '\n' || text[contentStart] === '\r')) {
      contentStart++;
    }
    let endIdx = text.length;
    for (const marker of nextMarkers) {
      const idx = text.indexOf(marker, contentStart);
      if (idx !== -1 && idx < endIdx) endIdx = idx;
    }
    return text.substring(contentStart, endIdx).replace(/[\r\n]+$/, '');
  }

  function trimEnd(text) {
    return text.replace(/\s+$/, '');
  }

  function parseNarou(text) {
    text = ixnUtil.normalizeNewlines(text);

    const result = {
      ncode: '',
      title: '',
      synopsis: '',
      tags: '',
      episodes: []
    };
    // まずメタ情報を抽出（全体から）
    result.ncode = extractBlock(text, '\n【Nコード】\n', ['\n【タイトル】\n', '\n【作者名】\n', '\n【種別】\n']).trim();
    result.title = extractBlock(text, '\n【タイトル】\n', [
      '\n【作者名】\n', '\n【種別】\n', '\n【完結設定】\n', '\n【年齢制限】\n',
      '\n【ジャンル】\n', '\n【作品に含まれる要素】\n', '\n【キーワード】\n', '\n【あらすじ】\n'
    ]).trim();
    const syubetsu = extractBlock(text, '\n【種別】\n', [
      '\n【完結設定】\n', '\n【年齢制限】\n', '\n【ジャンル】\n', '\n【あらすじ】\n'
    ]).trim();
    result.synopsis = trimEnd(extractBlock(text, '\n【あらすじ】\n', [
      '\n【掲載エピソード数】\n', '\n【掲載部分数】\n', '\n【初回掲載日時】\n',
      '\n【最終掲載日時】\n', '\n【感想受付】\n', '\n【レビュー受付】\n',
      '\n【評価受付】\n', '\n【開示設定】\n', '\n【評価】\n', '\n【収益情報】\n',
      '-------------------------', '\n【本文】\n'
    ]));
    result.tags = extractBlock(text, '\n【キーワード】\n', [
      '\n【あらすじ】\n', '\n【掲載エピソード数】\n', '\n【初回掲載日時】\n'
    ]).trim();
    const isShort = syubetsu.includes('短編');
    if (isShort) {
      // ===== 短編モード =====
      const ep = {
        chapter: '',
        title: result.title || '（無題）',
        preface: '',
        body: '',
        afterword: ''
      };
      const preface = extractBlock(text, '\n【前書き】\n', [
        '\n【本文】\n', '\n【後書き】\n', '\n【リアクション】\n', '-------------------------', '\n【免責事項】\n'
      ]);
      if (preface) ep.preface = trimEnd(preface);
      ep.body = extractBlock(text, '\n【本文】\n', [
        '\n【後書き】\n', '\n【リアクション】\n', '-------------------------', '\n【免責事項】\n'
      ]);
      const after = extractBlock(text, '\n【後書き】\n', [
        '\n【リアクション】\n', '-------------------------', '\n【免責事項】\n'
      ]);
      if (after) ep.afterword = trimEnd(after);
      if (ep.body || ep.preface || ep.afterword) {
        result.episodes.push(ep);
      }
    } else {
      // ===== 連載モード（従来通り） =====
      const firstEpMatch = text.match(/\n-{10,30} エピソード\d+開始 -{10,30}\n/);
      const firstOldEpMatch = text.match(/\n-{10,30} 第\d+部分開始 -{10,30}\n/);
      const epRegex = firstEpMatch
        ? /\n-{10,30} エピソード\d+開始 -{10,30}(?=\n)/g
        : /\n-{10,30} 第\d+部分開始 -{10,30}(?=\n)/g;
      const parts = text.split(epRegex);
      for (let i = 1; i < parts.length; i++) {
        const epText = parts[i];
        const ep = { chapter: '', title: '', preface: '', body: '', afterword: '' };
        const chMatch = epText.match(/\n【第(\d+)章】\n([^\n]+)/);
        if (chMatch) ep.chapter = chMatch[2];
        ep.title = trimEnd(extractBlock(epText, '\n【エピソードタイトル】\n', [
          '\n【前書き】\n', '\n【本文】\n', '\n【後書き】\n', '\n【リアクション】\n'
        ]));
        if (!ep.title) {
          ep.title = trimEnd(extractBlock(epText, '\n【サブタイトル】\n', [
            '\n【前書き】\n', '\n【本文】\n', '\n【後書き】\n', '\n【リアクション】\n'
          ]));
        }
        const preface = extractBlock(epText, '\n【前書き】\n', [
          '\n【本文】\n', '\n【後書き】\n', '\n【リアクション】\n', '-------------------------', '\n【免責事項】\n'
        ]);
        if (preface) ep.preface = trimEnd(preface);
        ep.body = extractBlock(epText, '\n【本文】\n', [
          '\n【後書き】\n', '\n【リアクション】\n', '-------------------------', '\n【免責事項】\n'
        ]);
        const after = extractBlock(epText, '\n【後書き】\n', [
          '\n【リアクション】\n', '-------------------------', '\n【免責事項】\n'
        ]);
        if (after) ep.afterword = trimEnd(after);
        if (ep.title || ep.body) result.episodes.push(ep);
      }
    }
    return result;
  }

  function narouToIXNData(parsed) {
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
        preface: ep.preface || '',
        body: ep.body || '',
        afterword: ep.afterword || ''
      });
    }

    return {
      title: parsed.title || '（タイトルなし）',
      catchphrase: '',
      synopsis: parsed.synopsis || '',
      tags: parsed.tags || '',
      items
    };
  }
})();
// file:ixne_plugin_kakuyomu.js
// IXNエディタ
// カクヨムZIP/TXT読み込みプラグイン
// 2026-12-18 : ver0.1 初版　License CC0

"use strict";
(function() {
  registerLoadPlugin({
    id: 'kakuyomu_zip',
    label: 'カクヨム形式(.zip)',
    inputMode: 'file',
    accept: '.zip,application/zip',
    description:
      `カクヨム形式ZIPです
      [[file:about.txt]] と [[file:episode_XXXX.txt]] を含むZIPを指定してください
      前書き・後書きは本文に含めて取り込みます（分離なし）
      内部形式が変更されると読み込めないことがあります
    `,
    async detect(file, { isZip }) {
      if (!isZip) return { score: 0 };
      try {
        const zip = await JSZip.loadAsync(file);
        const files = Object.keys(zip.files).filter(n => !zip.files[n].dir);
        const aboutPath = files.find(n => n.toLowerCase().endsWith('about.txt'));
        const hasEpisode = files.some(n => /episode_\d+\.txt$/i.test(n));
        if (!aboutPath || !hasEpisode) return { score: 0 };
        const about = await zip.file(aboutPath).async('text');
        const head = about.slice(0, 3000);
        const hasCatch = head.includes('【キャッチコピー】');
        const hasIntro = /【紹介文（\d+行）】/.test(head);
        if (hasCatch && hasIntro) {
          return { score: 98, reason: 'キャッチコピー + 紹介文' };
        }
        if (hasCatch || hasIntro) {
          return { score: 94, reason: hasCatch ? 'キャッチコピー' : '紹介文' };
        }
        if (head.includes('【タイトル】') && head.includes('【タグ】')) {
          return { score: 80, reason: 'タイトル + タグ' };
        }
        if (head.includes('【目次】') || head.includes('§')) {
          return { score: 65, reason: '目次' };
        }
        return { score: 40, reason: 'about.txt + episode_*.txt' };
      } catch {
        return { score: 0 };
      }
    },
    async handleFile(file) {
      if (!file.name.toLowerCase().endsWith('.zip')) {
        throw new Error('ZIPファイルを選択してください');
      }
      const zip = await JSZip.loadAsync(file);
      const files = Object.keys(zip.files).filter(name => !zip.files[name].dir);

      const aboutPath = files.find(name => name.toLowerCase().endsWith('about.txt'));
      if (!aboutPath) throw new Error('カクヨムZIP: about.txt が見つかりません');

      const episodePaths = files
        .filter(name => /episode_\d+\.txt$/i.test(name))
        .sort((a, b) => {
          const na = parseInt((a.match(/episode_(\d+)/i) || [])[1] || '0', 10);
          const nb = parseInt((b.match(/episode_(\d+)/i) || [])[1] || '0', 10);
          return na - nb;
        });
      if (episodePaths.length === 0) throw new Error('カクヨムZIP: episode_XXXX.txt がありません');

      const aboutText = await zip.file(aboutPath).async('text');
      const episodes = [];
      for (const path of episodePaths) {
        const text = await zip.file(path).async('text');
        episodes.push({ path, text });
      }

      const parsed = parseKakuyomu(aboutText, episodes); // 以前の解析関数を使う
      return parsedToIXNData(parsed);
    }
  });

  function regexMatchIndex(text, marker, startIdx) {
    const re = new RegExp(marker);
    const arr = re.exec(text.substr(startIdx));
    return arr ? [arr.index + startIdx, arr[0].length] : [-1, 0];
  }

  function extractBlock(text, startMarker, nextMarkers = []) {
    const startIdx = regexMatchIndex(text, startMarker, 0);
    if (startIdx[0] === -1) return '';
    let contentStart = startIdx[0] + startIdx[1];
    while (contentStart < text.length && (text[contentStart] === '\n' || text[contentStart] === '\r')) {
      contentStart++;
    }
    let endIdx = text.length;
    for (const marker of nextMarkers) {
      const idx = regexMatchIndex(text, marker, contentStart);
      if (idx[0] !== -1 && idx[0] < endIdx) endIdx = idx[0];
    }
    return text.substring(contentStart, endIdx).replace(/[\n\r]+$/, '');
  }

  function parseKakuyomu(aboutText, episodeFiles) {
    aboutText = ixnUtil.normalizeNewlines(aboutText);

    const result = {
      title: '',
      catchphrase: '',
      synopsis: '',
      tags: '',
      episodes: []
    };

    try {
      result.title = extractBlock(aboutText, '【タイトル】', ['\n【作者名】', '\n【連載状態】', '\n【ジャンル】']).trim();
      if (!result.title) throw new Error('about.txt からタイトルを取得できませんでした');

      result.catchphrase = extractBlock(aboutText, '\n【キャッチコピー】', ['\n【紹介文（', '\n【タグ】', '\n【イメージカラー】']).trim();
      result.synopsis = extractBlock(aboutText, '\n【紹介文（(\\d{1,10})行）】', ['\n【タグ】', '\n【イメージカラー】', '\n【作成日時】']).trim();

      const tagBlock = extractBlock(aboutText, '\n【タグ】', ['\n【イメージカラー】', '\n【作成日時】', '\n【公開日時】']);
      const tags = tagBlock.split('\n')
        .map(line => line.replace(/^-\s*/, '').trim())
        .filter(t => t);
      result.tags = tags.join(' ');

      // 目次から章
      const tocBlock = extractBlock(aboutText, '\n【目次】', []);
      const chapterMap = [];
      let currentChapter = '';
      tocBlock.split('\n').forEach(line => {
        const chMatch = line.match(/^§\s*(.+)/);
        if (chMatch) currentChapter = chMatch[1].trim();
        const epMatch = line.match(/^\s*(\d+)\.\s+(.+)/);
        if (epMatch && currentChapter) {
          chapterMap[parseInt(epMatch[1], 10)] = currentChapter;
        }
      });

      episodeFiles.forEach((ef, index) => {
        const text = ixnUtil.normalizeNewlines(ef.text);
        const epNum = index + 1;

        const title = extractBlock(text, '【タイトル】\n', ['\n【公開状態】\n', '\n【作成日時】\n']).trim();
        if (!title) {
          console.warn(`話${epNum} (${ef.path}): タイトルが取得できませんでした`);
        }

        let body = '';
        const bodyStartMarker = text.match(/\n【本文（[^】]+）】/);
        if (bodyStartMarker) {
          const startIdx = text.indexOf(bodyStartMarker[0]) + bodyStartMarker[0].length;
          body = text.substring(startIdx).replace(/^[ \t\r\n]*/, '').replace(/[\r\n]+$/, '');
        } else {
          throw new Error(`話${epNum} (${ef.path}): 【本文】セクションが見つかりません`);
        }

        result.episodes.push({
          number: epNum,
          title: title || `第${epNum}話`,
          chapter: chapterMap[epNum] || '',
          body: body
        });
      });

      if (result.episodes.length === 0) {
        throw new Error('有効な話が1つも解析できませんでした');
      }

    } catch (err) {
      throw new Error('カクヨム解析エラー: ' + err.message);
    }

    return result;
  }

  // カクヨム解析結果をエディタ内部形式に変換
  function parsedToIXNData(parsed) {
    const items = [];
    let lastChapter = '';

    for (const ep of parsed.episodes) {
      if (ep.chapter && ep.chapter !== lastChapter) {
        items.push({ etype: 'chapter', id: ixnUtil.generateId(), name: ep.chapter });
        lastChapter = ep.chapter;
      }
      items.push({
        etype: 'episode',
        title: ep.title,
        reserve: '',
        complete: false,
        preface: '',
        body: ep.body || '',
        afterword: '',
        chapter: ep.chapter
      });
    }

    return {
      title: parsed.title || '',
      catchphrase: parsed.catchphrase || '',
      synopsis: parsed.synopsis || '',
      tags: parsed.tags || '',
      items
    };
  }
})();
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
// file:ixne_plugin_novelup.js
// IXNエディタ
// ノベルアップ＋ ZIP読み込みプラグイン
// 2026-12-19 : ver0.1 初版　License CC0

"use strict";
(function() {
  registerLoadPlugin({
    id: 'novelup_zip',
    label: 'ノベルアップ＋形式(.zip)',
    inputMode: 'file',
    accept: '.zip,application/zip',
    description:
      `ノベルアップ＋のエクスポートZIPを読み込みます。
      [[file:story/about.txt]] と [[file:episode/episode_XXXXX.txt]] を含むZIPを指定してください。
      前書き・後書き・章タイトルに対応しています。
      内部形式が変更されると読み込めないことがあります。
    `,
    async detect(file, { isZip }) {
      if (!isZip) return { score: 0 };
      try {
        const zip = await JSZip.loadAsync(file);
        const files = Object.keys(zip.files).filter(n => !zip.files[n].dir);
        const aboutPath = files.find(n =>
          /story\/about\.txt$/i.test(n) ||
          /\/about\.txt$/i.test(n) ||
          n.toLowerCase().endsWith('about.txt')
        );
        const hasEpisode = files.some(n => /episode_\d+\.txt$/i.test(n));
        if (!aboutPath || !hasEpisode) return { score: 0 };
        const about = await zip.file(aboutPath).async('text');
        const head = about.slice(0, 3000);
        const hasTitle = head.includes('■タイトル');
        const hasComment = head.includes('■一言コメント');
        const hasSynopsis = head.includes('■紹介文・あらすじ');
        if (hasTitle && (hasComment || hasSynopsis)) {
          return { score: 97, reason: '■タイトル + 一言コメント/紹介文' };
        }
        if (hasTitle && head.includes('■作者名')) {
          return { score: 90, reason: '■タイトル + 作者名' };
        }
        if (hasTitle || hasSynopsis) {
          return { score: 75, reason: 'ノベルアップ系マーカー' };
        }
        return { score: 40, reason: 'about.txt + episode_*.txt' };
      } catch {
        return { score: 0 };
      }
    },
    async handleFile(file) {
      if (!file.name.toLowerCase().endsWith('.zip')) {
        throw new Error('ZIPファイルを選択してください');
      }
      const zip = await JSZip.loadAsync(file);
      const files = Object.keys(zip.files).filter(name => !zip.files[name].dir);
      // story/about.txt を探す（パスの揺れに対応）
      const aboutPath = files.find(name =>
        /story\/about\.txt$/i.test(name) ||
        /\/about\.txt$/i.test(name) ||
        name.toLowerCase().endsWith('about.txt')
      );
      if (!aboutPath) throw new Error('ノベルアップ＋ZIP: about.txt が見つかりません');
      // episode/episode_XXXXX.txt を連番ソート
      const episodePaths = files
        .filter(name => /episode\/episode_\d+\.txt$/i.test(name) || /episode_\d+\.txt$/i.test(name))
        .sort((a, b) => {
          const na = parseInt((a.match(/episode_(\d+)/i) || [])[1] || '0', 10);
          const nb = parseInt((b.match(/episode_(\d+)/i) || [])[1] || '0', 10);
          return na - nb;
        });
      if (episodePaths.length === 0) throw new Error('ノベルアップ＋ZIP: episode_XXXXX.txt がありません');
      const aboutText = await zip.file(aboutPath).async('text');
      const episodes = [];
      for (const path of episodePaths) {
        const text = await zip.file(path).async('text');
        episodes.push({ path, text });
      }
      const parsed = parseNovelUp(aboutText, episodes);
      return parsedToIXNData(parsed);
    }
  });
  function extractBlock(text, startMarker, nextMarkers = []) {
    const lines = ixnUtil.textToLines(text);
    let startIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim() === startMarker) {
        startIdx = i;
        break;
      }
    }
    if (startIdx === -1) return '';
    let endIdx = lines.length;
    for (const marker of nextMarkers) {
      const cleanMarker = marker.replace(/^\n/, '').trim();
      for (let i = startIdx + 1; i < lines.length; i++) {
        if (lines[i].trim() === cleanMarker) {
          if (i < endIdx) endIdx = i;
          break;
        }
      }
    }
    return lines.slice(startIdx + 1, endIdx).join('\n').replace(/\n+$/, '');
  }
  function trimEnd(text) {
    return text.replace(/\s+$/, '');
  }
  function parseNovelUp(aboutText, episodeFiles) {
    aboutText = ixnUtil.normalizeNewlines(aboutText);
    const result = {
      title: '',
      catchphrase: '',
      synopsis: '',
      tags: '',
      episodes: []
    };
    try {
      result.title = extractBlock(aboutText, '■タイトル', ['■一言コメント', '■紹介文・あらすじ', '■作者名']).trim();
      if (!result.title) throw new Error('about.txt からタイトルを取得できませんでした');
      result.catchphrase = extractBlock(aboutText, '■一言コメント', ['■紹介文・あらすじ', '■作者名', '■初回公開日時']).trim();
      result.synopsis = trimEnd(extractBlock(aboutText, '■紹介文・あらすじ', [
        '■作者名', '■初回公開日時', '■最終更新日時', '■小説の総文字数', '■目次（エピソードタイトル）'
      ]));
      // タグはサンプルに明示的になかったので、あれば拾う
      const tagBlock = extractBlock(aboutText, '■タグ', ['■一言コメント', '■紹介文・あらすじ', '■作者名']);
      if (tagBlock) {
        const tags = tagBlock.split('\n')
          .map(line => line.replace(/^[-・]\s*/, '').trim())
          .filter(t => t);
        result.tags = tags.join(' ');
      }
      // 目次から章情報を補助的に拾う（各話ファイルの■章タイトルを優先）
      const tocBlock = extractBlock(aboutText, '■目次（エピソードタイトル）', []);
      const chapterMap = {};
      let currentChapter = '';
      tocBlock.split('\n').forEach(line => {
        const chMatch = line.match(/^(第.+章|第.+部)/);
        if (chMatch) {
          currentChapter = chMatch[1].trim();
        }
        const epMatch = line.match(/^\s*(\d+)\s*[　\s]+(.+)/);
        if (epMatch) {
          chapterMap[parseInt(epMatch[1], 10)] = currentChapter;
        }
      });
      episodeFiles.forEach((ef, index) => {
        const text = ixnUtil.normalizeNewlines(ef.text);
        const epNum = index + 1;
        const chapter = extractBlock(text, '■章タイトル', ['■エピソードタイトル', '■前書き', '■本文']).trim();
        const title = extractBlock(text, '■エピソードタイトル', ['■前書き', '■本文', '■後書き']).trim();
        if (!title) {
          console.warn(`話${epNum} (${ef.path}): タイトルが取得できませんでした`);
        }
        const preface = trimEnd(extractBlock(text, '■前書き', ['■本文', '■後書き', '■公開日時']));
        const body = trimEnd(extractBlock(text, '■本文', ['■後書き', '■公開日時', '■文字数（ノベプラ基準の数値です）']));
        const afterword = trimEnd(extractBlock(text, '■後書き', ['■公開日時', '■文字数（ノベプラ基準の数値です）']));
        result.episodes.push({
          number: epNum,
          title: title || `第${epNum}話`,
          chapter: chapter || chapterMap[epNum] || '',
          preface: preface || '',
          body: body || '',
          afterword: afterword || ''
        });
      });
      if (result.episodes.length === 0) {
        throw new Error('有効な話が1つも解析できませんでした');
      }
    } catch (err) {
      throw new Error('ノベルアップ＋解析エラー: ' + err.message);
    }
    return result;
  }
  function parsedToIXNData(parsed) {
    const items = [];
    let lastChapter = '';
    for (const ep of parsed.episodes) {
      if (ep.chapter && ep.chapter !== lastChapter) {
        items.push({ etype: 'chapter', id: ixnUtil.generateId(), name: ep.chapter });
        lastChapter = ep.chapter;
      }
      items.push({
        etype: 'episode',
        title: ep.title,
        reserve: '',
        complete: false,
        preface: ep.preface || '',
        body: ep.body || '',
        afterword: ep.afterword || '',
        chapter: ep.chapter
      });
    }
    return {
      title: parsed.title || '',
      catchphrase: parsed.catchphrase || '',
      synopsis: parsed.synopsis || '',
      tags: parsed.tags || '',
      items
    };
  }
})();
// file: ixne_plugin_solispia.js
// IXNエディタ
// ソリスピア形式読み込みプラグイン（.txt / .zip 統合）
// License CC0
"use strict";
(function() {
  registerLoadPlugin({
    id: 'solispia',
    label: 'ソリスピア形式',
    inputMode: 'file',
    accept: '.txt,.zip,text/plain,application/zip',
    description:
      `ソリスピア形式を読み込みます。
      ・単体テキスト：話の区切りは ----------------------
      ・話タイトルは行全体が【タイトル】の形式
      ・【最終更新: YYYY-MM-DD HH:MM】は無視します
      ・ZIPの場合は episode_1.txt, episode_2.txt ... を連番で読み込みます
    `,

    async detect(file, { isZip }) {
      if (isZip) {
        try {
          const zip = await JSZip.loadAsync(file);
          const files = Object.keys(zip.files).filter(n => !zip.files[n].dir);
          const epFiles = files.filter(n => /episode_\d+\.txt$/i.test(n));
          if (epFiles.length === 0) return { score: 0 };

          // 最初のファイルの中身を軽く確認
          const first = epFiles.sort((a, b) => {
            const na = parseInt((a.match(/episode_(\d+)/i) || [])[1] || '0', 10);
            const nb = parseInt((b.match(/episode_(\d+)/i) || [])[1] || '0', 10);
            return na - nb;
          })[0];
          const head = await zip.file(first).async('text').then(t => t.slice(0, 1500));

          if (/【最終更新:\s*\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}】/.test(head)) {
            return { score: 96, reason: 'episode_*.txt + 最終更新' };
          }
          if (/【[^】\n]+】/.test(head)) {
            return { score: 72, reason: 'episode_*.txt' };
          }
          return { score: 40, reason: 'episode_*.txt（中身不明）' };
        } catch {
          return { score: 0 };
        }
      } else {
        const head = await file.slice(0, 4000).text();
        if (/【最終更新:\s*\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}】/.test(head)) {
          return { score: 92, reason: '最終更新マーカー' };
        }
        if (/-{10,}/.test(head) && /【[^】\n]{1,50}】/.test(head)) {
          return { score: 58, reason: 'セパレータ+【タイトル】' };
        }
        return { score: 0 };
      }
    },

    async handleFile(file) {
      const name = file.name.toLowerCase();
      const isZip = name.endsWith('.zip') || (file.type || '').includes('zip');

      if (isZip) {
        return await parseSolispiaZip(file);
      } else {
        const text = await file.text();
        if (!text || !text.trim()) {
          throw new Error('ファイルが空です');
        }
        return parseSolispiaText(text, file.name);
      }
    }
  });

  // ---------- 単体テキスト ----------
  function parseSolispiaText(text, fileName) {
    text = ixnUtil.normalizeNewlines(text);

    let title = fileName.replace(/\.[^.]+$/, '').replace(/_\d{8}$/, '') || '（タイトルなし）';

    const result = {
      title: title,
      catchphrase: '',
      synopsis: '',
      tags: '',
      items: []
    };

    const lines = text.split('\n');
    let currentEpisode = null;
    let bodyLines = [];

    const flush = () => {
      if (currentEpisode) {
        currentEpisode.body = bodyLines.join('\n').replace(/\n+$/, '');
        if (currentEpisode.title || currentEpisode.body) {
          result.items.push(currentEpisode);
        }
      }
      currentEpisode = null;
      bodyLines = [];
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // セパレータ
      if (/^-{10,}$/.test(trimmed)) {
        flush();
        continue;
      }

      // 話タイトル（行全体が【...】、最終更新は除外）
      const titleMatch = trimmed.match(/^【([^】]+)】$/);
      if (titleMatch && !trimmed.includes('最終更新')) {
        flush();
        currentEpisode = {
          etype: 'episode',
          title: titleMatch[1].trim(),
          reserve: '',
          complete: false,
          preface: '',
          body: '',
          afterword: ''
        };
        continue;
      }

      // 【最終更新: ...】 は無視
      if (/^【最終更新:/.test(trimmed)) {
        continue;
      }

      if (currentEpisode) {
        bodyLines.push(line);
      }
    }

    flush();

    if (result.items.length === 0) {
      throw new Error('話タイトル（行全体が【】の行）が見つかりませんでした');
    }

    return result;
  }

  // ---------- ZIP ----------
  async function parseSolispiaZip(file) {
    const zip = await JSZip.loadAsync(file);
    const allFiles = Object.keys(zip.files).filter(name => !zip.files[name].dir);

    const epFiles = allFiles
      .filter(name => /episode_\d+\.txt$/i.test(name))
      .sort((a, b) => {
        const na = parseInt((a.match(/episode_(\d+)/i) || [])[1] || '0', 10);
        const nb = parseInt((b.match(/episode_(\d+)/i) || [])[1] || '0', 10);
        return na - nb;
      });

    if (epFiles.length === 0) {
      throw new Error('episode_1.txt などの話ファイルが見つかりません');
    }

    let title = file.name.replace(/\.zip$/i, '').replace(/_\d{8}$/, '') || '（タイトルなし）';

    const items = [];

    for (const epPath of epFiles) {
      const text = await zip.file(epPath).async('text');
      const ep = parseSolispiaEpisode(text);
      if (ep) items.push(ep);
    }

    if (items.length === 0) {
      throw new Error('有効な話が1つも読み込めませんでした');
    }

    return {
      title,
      catchphrase: '',
      synopsis: '',
      tags: '',
      items
    };
  }

  function parseSolispiaEpisode(text) {
    const lines = ixnUtil.textToLines(text);

    let title = '';
    const bodyLines = [];
    let titleFound = false;

    for (const line of lines) {
      const trimmed = line.trim();

      if (!titleFound && /^【([^】]+)】$/.test(trimmed) && !trimmed.includes('最終更新')) {
        title = trimmed.slice(1, -1).trim();
        titleFound = true;
        continue;
      }

      if (/^【最終更新:/.test(trimmed)) {
        continue;
      }

      if (titleFound) {
        bodyLines.push(line);
      }
    }

    if (!title && bodyLines.length === 0) return null;

    return {
      etype: 'episode',
      title: title || '（無題）',
      reserve: '',
      complete: false,
      preface: '',
      body: bodyLines.join('\n').replace(/\n+$/, ''),
      afterword: ''
    };
  }
})();
// file:ixne_plugin_tales.js
// IXNエディタ
// TALES形式読み込みプラグイン
// 2026-12-18 : ver0.1 初版　License CC0
"use strict";
(function() {
  registerLoadPlugin({
    id: 'tales_zip',
    label: 'tales形式(.zip)',
    inputMode: 'file',
    accept: '.zip,application/zip',
    description:
      `tales形式のZIPを読み込みます。
      ZIP内に作品タイトル名のフォルダがあり、その中に
      [[file:about.txt]] と [[file:0001.txt]] などの話ファイルが入っている形式です。
      ・[[file:about.txt]] からタイトル・キャッチ・紹介文・タグ・目次を取得
    `,
    async detect(file, { isZip }) {
      if (!isZip) return { score: 0 };

      try {
        const zip = await JSZip.loadAsync(file);
        const files = Object.keys(zip.files).filter(n => !zip.files[n].dir);

        // about.txt を探す（ルート直下 or 1階層下）
        const aboutPath = files.find(n =>
          n.toLowerCase() === 'about.txt' ||
          n.toLowerCase().endsWith('/about.txt')
        );
        if (!aboutPath) return { score: 0 };

        // 同じ階層に数字.txt があるか
        const baseDir = aboutPath.includes('/')
          ? aboutPath.substring(0, aboutPath.lastIndexOf('/') + 1)
          : '';
        const hasNumberedTxt = files.some(n =>
          n.startsWith(baseDir) && /^\d+\.txt$/i.test(n.split('/').pop())
        );
        if (!hasNumberedTxt) return { score: 0 };

        let score = 55;
        let reason = 'about.txt + 数字.txt';

        // 1階層掘っている（タイトルフォルダ）なら少し加点
        if (baseDir && baseDir.split('/').filter(Boolean).length === 1) {
          score += 12;
          reason = 'タイトルフォルダ内の about.txt + 数字.txt';
        }

        // about.txt の中身
        const about = await zip.file(aboutPath).async('text');
        const head = about.slice(0, 2000);

        if (/^# タイトル/m.test(head) && /^# キャッチコピー/m.test(head)) {
          score += 28;
          reason = '# タイトル + # キャッチコピー';
        } else if (/^# タイトル/m.test(head) || /^# 作品紹介/m.test(head)) {
          score += 18;
          reason = '# 見出し形式';
        }

        // ファイル名ボーナス（低め）
        if (/tales/i.test(file.name)) {
          score += 6;
          reason += '（ファイル名）';
        }

        if (score > 97) score = 97;
        return { score, reason };
      } catch {
        return { score: 0 };
      }
    },
    async handleFile(file) {
      if (!file.name.toLowerCase().endsWith('.zip')) {
        throw new Error('ZIPファイルを選択してください');
      }

      const zip = await JSZip.loadAsync(file);
      const allFiles = Object.keys(zip.files).filter(name => !zip.files[name].dir);

      // about.txt を探す
      const aboutPath = allFiles.find(name => name.toLowerCase().endsWith('/about.txt') || name.toLowerCase() === 'about.txt');
      if (!aboutPath) {
        throw new Error('about.txt が見つかりません');
      }

      const aboutText = await zip.file(aboutPath).async('text');
      const meta = parseTalesAbout(aboutText);

      // 話ファイルを探す（数字.txt）
      const baseDir = aboutPath.includes('/') ? aboutPath.substring(0, aboutPath.lastIndexOf('/') + 1) : '';
      const epFiles = allFiles
        .filter(name => name.startsWith(baseDir) && /^\d+\.txt$/i.test(name.split('/').pop()))
        .sort((a, b) => {
          const na = parseInt(a.split('/').pop(), 10);
          const nb = parseInt(b.split('/').pop(), 10);
          return na - nb;
        });

      if (epFiles.length === 0) {
        throw new Error('話ファイル（0001.txt など）が見つかりません');
      }

      const items = [];
      let lastChapter = '';

      // 目次から章を推定（| 第一章 形式）
      const chapterMap = {};
      if (meta.toc) {
        let currentCh = '';
        for (const line of meta.toc.split('\n')) {
          const chMatch = line.match(/^\|\s*(.+)/);
          if (chMatch) {
            currentCh = chMatch[1].trim();
          }
          const epMatch = line.match(/^\s*(\d+)\.\s+(.+)/);
          if (epMatch && currentCh) {
            chapterMap[parseInt(epMatch[1], 10)] = currentCh;
          }
        }
      }

      for (let i = 0; i < epFiles.length; i++) {
        const epPath = epFiles[i];
        const epText = await zip.file(epPath).async('text');
        const ep = parseTalesEpisode(epText);
        const epNum = i + 1;

        const chapter = chapterMap[epNum] || '';
        if (chapter && chapter !== lastChapter) {
          items.push({
            etype: 'chapter',
            id: ixnUtil.generateId(),
            name: chapter
          });
          lastChapter = chapter;
        }

        items.push({
          etype: 'episode',
          title: ep.title || `第${epNum}話`,
          reserve: '',
          complete: false,
          preface: '',
          body: ep.body || '',
          afterword: ''
        });
      }

      return {
        title: meta.title || '（タイトルなし）',
        catchphrase: meta.catchphrase || '',
        synopsis: meta.synopsis || '',
        tags: meta.tags || '',
        items
      };
    }
  });

  function parseTalesAbout(text) {
    text = ixnUtil.normalizeNewlines(text);
;
    const result = { title: '', catchphrase: '', synopsis: '', tags: '', toc: '' };

    const sections = text.split(/^# /m);
    for (const sec of sections) {
      if (!sec.trim()) continue;
      const lines = sec.split('\n');
      const key = lines[0].trim();
      const content = lines.slice(1).join('\n').trim();

      if (key === 'タイトル') result.title = content;
      else if (key === 'キャッチコピー') result.catchphrase = content;
      else if (key === '作品紹介') result.synopsis = content;
      else if (key === 'タグ設定') {
        result.tags = content.split('\n').map(t => t.trim()).filter(Boolean).join(' ');
      }
      else if (key === '目次') result.toc = content;
    }
    return result;
  }

  function parseTalesEpisode(text) {
    text = ixnUtil.normalizeNewlines(text);
    const result = { title: '', body: '' };

    const sections = text.split(/^# /m);
    for (const sec of sections) {
      if (!sec.trim()) continue;
      const lines = sec.split('\n');
      const key = lines[0].trim();
      const content = lines.slice(1).join('\n').replaceAll(/^\n+|\n+$/g, '');

      if (key === 'エピソードタイトル') result.title = content.trim();
      else if (key === '本文') result.body = content;
    }
    return result;
  }
})();
// file:ixne_plugin_riku.js
// IXNエディタ
// RIKU形式ZIP読み込みプラグイン
// 2026-12-18 : ver0.1 初版　License CC0
// 2026-12-29 : ver0.1.1 メモ（memos/*.md）対応追加
"use strict";
(function() {
  registerLoadPlugin({
    id: 'riku_zip',
    label: 'RIKU形式+memo(.zip)',
    inputMode: 'file',
    accept: '.zip,application/zip',
    description:
      `RIKUのエクスポートZIPを読み込みます
      [[file:metadata.json]] と各ノートの[[file:./\*.txt]]を含むZIPを指定してください
      フォルダは章に変換します。先頭の章なしはそのまま、中間・末尾の章なしには無題章を挿入します
      memos/ 以下の連番メモ（0001_*.md など）は末尾の拡張データとして
      「datas-メモタイトル」「datas-メモ」のペアで取り込みます
      ファイルもフォルダも[[file:0001_タイトルの先頭]]からの連番です
    `,
    async detect(file, { isZip }) {
      if (!isZip) return { score: 0 };
      try {
        const zip = await JSZip.loadAsync(file);
        const files = Object.keys(zip.files).filter(n => !zip.files[n].dir);
        const metaPath = files.find(n => n.toLowerCase().endsWith('metadata.json'));
        if (!metaPath) return { score: 0 };
        let score = 60;
        let reason = 'metadata.json';
        if (metaPath === 'metadata.json' || metaPath.endsWith('/metadata.json')) {
          score += 10;
          reason = 'metadata.json（ルートまたは直下）';
        }
        const metaText = await zip.file(metaPath).async('text');
        let meta;
        try {
          meta = JSON.parse(metaText);
        } catch {
          return { score: 30, reason: 'metadata.json（JSON不正）' };
        }
        if (meta.project && Array.isArray(meta.notes)) {
          score += 25;
          reason = 'project + notes';
        }
        if (meta.folders && Array.isArray(meta.folders)) {
          score += 5;
        }
        const hasNumbered = files.some(n => /(?:^|\/)\d{4}_/.test(n));
        if (hasNumbered) {
          score += 8;
          reason += ' + 連番ファイル';
        }
        if (score > 98) score = 98;
        return { score, reason };
      } catch {
        return { score: 0 };
      }
    },
    async handleFile(file) {
      if (!file.name.toLowerCase().endsWith('.zip')) {
        throw new Error('ZIPファイルを選択してください');
      }

      const zip = await JSZip.loadAsync(file);

      const metaPath = Object.keys(zip.files).find(name =>
        name.toLowerCase().endsWith('metadata.json') && !zip.files[name].dir
      );
      if (!metaPath) {
        throw new Error('ZIP内に metadata.json が見つかりません');
      }

      const metaText = await zip.file(metaPath).async('text');
      let meta;
      try {
        meta = JSON.parse(metaText);
      } catch (e) {
        throw new Error('metadata.json の解析に失敗しました: ' + e.message);
      }

      const title = meta.project?.name || '（タイトルなし）';
      const notes = meta.notes || [];
      const folders = meta.folders || [];

      if (notes.length === 0) {
        throw new Error('metadata.json にノート情報がありません');
      }

      const folderNameMap = {};
      for (const f of folders) {
        if (f.directory) {
          folderNameMap[f.directory] = f.name || f.directory.split('/').pop();
        }
      }

      const episodes = [];
      let synopsisRaw = '';

      for (const note of notes) {
        const filePath = note.file;
        const noteTitle = (note.title || '').trim();

        if (!filePath || !zip.file(filePath)) continue;

        const content = await zip.file(filePath).async('text');
        const body = content.replaceAll(/^[ \t\r\n]+|\s+$/g, '');

        const fileBase = filePath.split('/').pop().replace(/\.txt$/i, '');
        const isSynopsis =
          noteTitle === 'あらすじ' ||
          fileBase === 'あらすじ' ||
          fileBase.endsWith('_あらすじ') ||
          fileBase === '0001_あらすじ';

        if (isSynopsis) {
          synopsisRaw = body;
          continue;
        }

        const pathParts = filePath.split('/');
        const dir = pathParts.slice(0, -1).join('/');
        const chapter = folderNameMap[dir] || '';

        episodes.push({
          title: noteTitle || `ノート${episodes.length + 1}`,
          body: body,
          chapter: chapter
        });
      }

      if (episodes.length === 0) {
        throw new Error('変換可能なノートが見つかりませんでした');
      }

      // ===== メモ（memos/）の読み込み =====
      const allFiles = Object.keys(zip.files).filter(n => !zip.files[n].dir);
      const memoFiles = allFiles
        .filter(name => /(?:^|\/)memos\/\d{4}_.+\.md$/i.test(name))
        .sort((a, b) => {
          const na = parseInt((a.match(/(\d{4})_/) || [])[1] || '0', 10);
          const nb = parseInt((b.match(/(\d{4})_/) || [])[1] || '0', 10);
          return na - nb;
        });

      const lastDatas = [];
      for (const memoPath of memoFiles) {
        const raw = await zip.file(memoPath).async('text');
        const { memoTitle, memoBody } = parseMemo(raw, memoPath);
        lastDatas.push({ name: 'datas-メモタイトル', content: memoTitle });
        lastDatas.push({ name: 'datas-メモ', content: memoBody });
      }

      const parsedSyn = parseRikuSynopsis(synopsisRaw);

      return rikuToIXNData(title, parsedSyn, episodes, lastDatas);
    }
  });

  // --- 補助関数 ---

  function parseRikuSynopsis(raw) {
    if (!raw) return { synopsis: '', catchphrase: '', tags: '' };

    const lines = ixnUtil.textToLines(raw);
    let synopsisLines = [];
    let catchphrase = '', tags = '';

    for (const line of lines) {
      const trim = line.replace(/^\s+/, '');
      if (trim.startsWith('キャッチコピー：')) {
        catchphrase = trim.substring('キャッチコピー：'.length).trim();
      } else if (trim.startsWith('タグ：')) {
        tags = trim.substring('タグ：'.length)
          .trim()
          .replaceAll(/　/g, ' ')
          .replaceAll(/\t/g, ' ')
          .replaceAll(/ +/g, ' ');
      } else {
        synopsisLines.push(line);
      }
    }

    return {
      synopsis: synopsisLines.join('\n').replace(/\n+$/, '').trim(),
      catchphrase,
      tags
    };
  }

  // メモのフロントマターと本文を分離し、タイトルを決定
  function parseMemo(raw, filePath) {
    raw = ixnUtil.normalizeNewlines(raw);
    let title = '';
    let body = raw;

    // YAMLフロントマター除去
    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    if (fmMatch) {
      const fm = fmMatch[1];

      // title: の値を抽出（クォートあり・なし両対応）
      const titleLine = fm.match(/^title:\s*(.*)$/m);
      if (titleLine) {
        let val = titleLine[1].trim();

        // シングル or ダブルクォートで囲まれている場合は外す
        if (
          (val.startsWith("'") && val.endsWith("'")) ||
          (val.startsWith('"') && val.endsWith('"'))
        ) {
          val = val.slice(1, -1).trim();
        }

        // 空でなければ採用
        if (val) {
          title = val;
        }
      }

      body = raw.slice(fmMatch[0].length);
    }

    // タイトルが空ならファイル名から取得（0001_無題.md → 無題）
    if (!title) {
      const base = filePath.split('/').pop().replace(/\.md$/i, '');
      const nameMatch = base.match(/^\d{4}_(.+)$/);
      title = nameMatch ? nameMatch[1] : base;
    }

    body = body.replace(/^\s+|\s+$/g, '');
    return { memoTitle: title || '（無題）', memoBody: body };
  }

  function rikuToIXNData(title, syn, episodes, lastDatas) {
    const items = [];
    let lastChapter = null;
    let hasSeenRealChapter = false;
    let dummyChapterOpen = false;

    for (const ep of episodes) {
      const currentChapter = ep.chapter || '';

      if (currentChapter) {
        if (currentChapter !== lastChapter) {
          items.push({
            etype: 'chapter',
            id: ixnUtil.generateId(),
            name: currentChapter
          });
          lastChapter = currentChapter;
          hasSeenRealChapter = true;
          dummyChapterOpen = false;
        }
      } else {
        if (hasSeenRealChapter && !dummyChapterOpen) {
          items.push({
            etype: 'chapter',
            id: ixnUtil.generateId(),
            name: '（無題）'
          });
          lastChapter = '';
          dummyChapterOpen = true;
        }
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

    const result = {
      title: title || '（タイトルなし）',
      catchphrase: syn.catchphrase || '',
      synopsis: syn.synopsis || '',
      tags: syn.tags || '',
      items
    };

    if (lastDatas && lastDatas.length) {
      result.lastDatas = lastDatas;
    }

    return result;
  }
})();
// file:ixne_plugin_narou_like.js
// IXNエディタ
// なろうライクZIP/書き出しプラグイン
// 2026-12-18 : ver0.1 初版　License CC0

"use strict";
(function() {
  registerOutputPlugin({
    id: 'narou_zip',
    label: 'なろうライク形式ZIP(連載)',
    defaultExt: '.zip',
    message: `なろうZIPライクの出力です
    ※インポートなどで完全な互換性を保証するものではありません
    作者名とNコードはオプションで変更できます`,
    options: [
      {
        key: 'author',
        label: '作者名',
        type: 'text',
        default: '匿名'
      },
      {
        key: 'ncode',
        label: 'Nコード',
        type: 'text',
        default: 'N3200EE'
      }
    ],
    async generate(fileName, allData, pluginOpts = {}) {
      const title = (allData.title || '無題').trim();
      const synopsis = (allData.synopsis || '').trim();
      const tags = (allData.tags || '').trim();
      const catchphrase = (allData.catchphrase || '').trim();
      const data = allData.data;
      const episodes = data.items.filter(it => it.etype === 'episode');
      if (episodes.length === 0) {
        throw new Error('話が1つもありません');
      }

      // オプションから取得（なければデフォルト）
      const author = pluginOpts.author || '匿名';
      const ncode = pluginOpts.ncode || 'N3200EE';

      // ファイル名生成（タイトルから安全な名前）
      let safeTitle = title
        .replaceAll(/[\\/:*?"<>|]/g, '＿')
        .replaceAll(/\s+/g, '_')
        .substring(0, 40);
      if (!safeTitle) safeTitle = 'novel';

      const zipFileName = `${safeTitle}.zip`;
      const txtFileName = `${ncode}.txt`;

      // なろう形式テキスト生成
      const lines = [];
      const CRLF = '\r\n';

      lines.push('【ユーザ情報】');
      lines.push('ユーザID: 0');
      lines.push(`ユーザ名: ${author}`);
      lines.push('');
      lines.push('【Nコード】');
      lines.push(ncode);
      lines.push('');
      lines.push('【タイトル】');
      lines.push(title);
      lines.push('');
      lines.push('【作者名】');
      lines.push(author);
      lines.push('');
      lines.push('【種別】');
      lines.push('連載作品');
      lines.push('');
      lines.push('【完結設定】');
      lines.push('連載中');
      lines.push('');
      lines.push('【年齢制限】');
      lines.push('全年齢');
      lines.push('');
      lines.push('【ジャンル】');
      lines.push('その他〔その他〕');
      lines.push('');
      lines.push('【作品に含まれる要素】');
      lines.push('指定無し');
      lines.push('');
      lines.push('【キーワード】');
      lines.push(tags || 'なし');
      lines.push('');
      lines.push('【あらすじ】');
      lines.push(synopsis || '（あらすじなし）');
      lines.push('');
      lines.push('【掲載エピソード数】');
      lines.push(String(episodes.length));
      lines.push('');
      lines.push('【初回掲載日時】');
      lines.push(new Date().toISOString().slice(0, 19).replace('T', ' '));
      lines.push('');
      lines.push('【最終掲載日時】');
      lines.push(new Date().toISOString().slice(0, 19).replace('T', ' '));
      lines.push('');
      lines.push('【感想受付】');
      lines.push('受け付ける');
      lines.push('');
      lines.push('【レビュー受付】');
      lines.push('受け付ける');
      lines.push('');
      lines.push('【評価受付】');
      lines.push('受け付ける');
      lines.push('');
      lines.push('【開示設定】');
      lines.push('すべての一覧で表示');
      lines.push('');
      lines.push('【評価】');
      lines.push('総合評価ポイント: 0pt');
      lines.push('評価者数: 0人');
      lines.push('お気に入り登録: 0件');
      lines.push('');
      lines.push('【収益情報】');
      lines.push('収益化設定: 無効');
      lines.push('');

      // 各話
      episodes.forEach((ep, idx) => {
        const num = idx + 1;
        lines.push(`------------------------- エピソード${num}開始 -------------------------`);
        lines.push('【エピソードタイトル】');
        lines.push(ep.title || `第${num}話`);
        lines.push('');

        if (ep.preface) {
          lines.push('【前書き】');
          lines.push(ep.preface);
          lines.push('');
        }

        lines.push('【本文】');
        lines.push(ep.body || '');
        lines.push('');

        if (ep.afterword) {
          lines.push('【後書き】');
          lines.push(ep.afterword);
          lines.push('');
        }

        lines.push('【リアクション】');
        lines.push('いいね: 0件');
        lines.push('');
      });

      lines.push('【免責事項】');
      lines.push('本テキストデータの利用によって発生する如何なる案件につきましても、一切の責任を負いません。');
      lines.push('');
      lines.push('このファイルはIXNエディタのプラグインにより出力されたものです。');
      lines.push(`作成日時: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`);

      const content = lines.join(CRLF) + CRLF;

      // ZIP化
      const zip = new JSZip();
      zip.file(txtFileName, content);

      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });

      return {
        blob,
        fileName: zipFileName,
        status: `なろう形式ZIPを出力しました（${episodes.length}話 / ${ncode}）`
      };
    }
  });
})();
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
// file: ixne_plugin_text_simple.js
// TEXT形式簡易読み込み
// License CC0

"use strict";
(function() {
registerLoadPlugin({
  id: 'simple_text',
  label: 'TEXT形式',
  inputMode: 'file',
  accept: '.txt,text/plain',
  description:
    `TEXT形式を読み込みます
    ・1桁目からの「第○話」がタイトルの区切り文字として認識します
    ・ファイル先頭1行目はタイトルです。
    ・第1話/プロローグ/などまでがあらすじに取り込まれます
    ・行頭インデントされていることが前提です
  `,
  async detect(file, { isZip }) {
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
    return simpleTextLoad(text);
  }
});
function simpleTextLoad(text) {
  const lines = ixnUtil.textToLines(text);
  const data = {};
  data.title = lines[0].trim();
  data.catchphrase = '';
  data.synopsis = '';
  data.tags = '';
  data.items = [];
  let index = 1;
  for (;index < lines.length; index++) {
    const line = lines[index];
    if (line) {
      const re = /^((第?[\d.０-９．]+話)|(第?[一二三四五六七八九十百〇零廿．]+話)|プロローグ|エピローグ|最終話|閑話|番外|掲示板|\d+)/.exec(line);
      if (re) {
        data.items.push({
          etype: 'episode',
          title: line.trim() || '（無題）',
          reserve: '',
          complete: false,
          preface: '',
          body: '',
          afterword: ''
        });
      } else if (data.items.length) {
         data.items[data.items.length - 1].body += line + '\n';
      } else {
        const head = line.trim();
        if (head.startsWith("キャッチコピー：")){
          data.catchphrase = head.slice("キャッチコピー：".length).trim();
        } else if (head.startsWith("タグ：")){
          data.tags = head.slice("タグ：".length).trim();
        } else if (head.startsWith("キーワード：")){
          data.tags = head.slice("キーワード：".length).trim();
        } else {
          data.synopsis += line + '\n';
        }
      }
    }
  }
  return data;
}
})();
// file:ixne_plugin_folder_txt.js
// IXNエディタ
// フォルダー内TXT読み込みプラグイン
// 2026-12-18 : ver0.1 初版　License CC0

"use strict";
(function() {
  registerLoadPlugin({
    id: 'folder_load',
    label: 'フォルダから読み込み',
    inputMode: 'folder',
    description:
      `フォルダを選択して読み込みます。
      ・対応拡張子: [[file:*.txt]] / [[file:*.md]]
      ・[[file:about.txt]] (またはユーザー指定)の1行目を作品タイトル、2行目以降をあらすじにします
      ・それ以外のファイルを話として取り込みます
    `,
    options: [
      {
        key: 'folderTitleMode',
        label: '話タイトルの取り方',
        etype: 'select',
        default: 'filename',
        description: 'ファイル名を使うか、中身の1行目を使うかを選択します',
        choices: [
          { value: 'filename', label: 'ファイル名を話タイトルにする' },
          { value: 'firstline', label: '中身の1行目を話タイトルにする' }
        ]
      },
      {
        key: 'aboutFile',
        label: '概要用ファイル名',
        etype: 'text',
        default: 'about.txt'
      }
    ],
    validateOptions(options) {
      if (options.aboutFile && /[\\/:*?"<>|]/.test(options.aboutFile)) {
        return 'ファイル名に使えない文字が含まれています';
      }
      return null; // OKの場合は null か undefined か空文字
    },

    async handleFolder(files, options) {
      const titleMode = options?.folderTitleMode || 'filename';
      const aboutName = (options?.aboutFile || 'about.txt').trim().toLowerCase();

      // 拡張子フィルタ
      const textFiles = files.filter(f => {
        const n = f.name.toLowerCase();
        return n.endsWith('.txt') || n.endsWith('.md');
      });

      if (textFiles.length === 0) {
        throw new Error('フォルダ内に .txt または .md ファイルが見つかりません');
      }

      // パスでソート
      textFiles.sort((a, b) => {
        const pa = a.webkitRelativePath || a.name;
        const pb = b.webkitRelativePath || b.name;
        return pa.localeCompare(pb, undefined, { numeric: true, sensitivity: 'base' });
      });

      let title = '';
      let synopsis = '';
      const items = [];

      for (const file of textFiles) {
        const nameLower = file.name.toLowerCase();
        const text = await file.text();
        const lines = ixnUtil.textToLines(text);

        // 概要ファイル
        if (nameLower === aboutName) {
          title = (lines[0] || '').trim();
          synopsis = lines.slice(1).join('\n').replaceAll(/^\n+|\n+$/g, '');
          continue;
        }

        // 話として処理
        let epTitle = '';
        let body = text.replace(/\n+$/, '');

        if (titleMode === 'filename') {
          epTitle = file.name.replace(/\.[^.]+$/, '');
        } else {
          // firstline
          epTitle = (lines[0] || '').trim() || file.name.replace(/\.[^.]+$/, '');
          body = lines.slice(1).join('\n').replaceAll(/^\n+|\n+$/g, '');
        }

        items.push({
          etype: 'episode',
          title: epTitle || '（無題）',
          reserve: '',
          complete: false,
          preface: '',
          body: body,
          afterword: ''
        });
      }

      if (items.length === 0) {
        throw new Error('話として取り込めるファイルがありません（概要ファイルのみの可能性があります）');
      }

      if (!title) {
        title = '（フォルダから読み込み）';
      }

      return {
        title,
        catchphrase: '',
        synopsis,
        tags: '',
        items
      };
    }
  });
})();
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
// file: ixne_plugin_flag_combining_dakuten.js
// IXNエディタ
// 合成用濁点・半濁点検出フラグプラグイン
// License CC0

"use strict";
(function() {
  // 合成用濁点 U+3099、合成用半濁点 U+309A
  const COMBINING_DAKUTEN = /\u3099/;
  const COMBINING_HANDAKUTEN = /\u309A/;

  registerFlagPlugin({
    id: 'combining_dakuten',
    targets: ['title', 'catchphrase', 'synopsis', 'chapterTitle', 'item'],
    getFlags: (text) => {
      if (!text) return [];

      const hasDakuten = COMBINING_DAKUTEN.test(text);
      const hasHandakuten = COMBINING_HANDAKUTEN.test(text);

      if (!hasDakuten && !hasHandakuten) return [];

      const parts = [];
      if (hasDakuten) parts.push('濁点');
      if (hasHandakuten) parts.push('半濁点');

      return [{
        short: '濁',
        long: '合成' + parts.join('・'),
        title: '合成用' + parts.join('・') + 'あり'
      }];
    }
  });
})();
// file:ixne_plugin_textlist_hirakata_gousei.js
// IXNエディタ
// 合成用ひらがな・カタカナ合成済み変換プラグイン
// 2026-12-20 : ver0.1 初版　License CC0
"use strict";
(function() {
  registerTextListPlugin({
    textList:`
#id:textlist_conv_gousei_dakuten
#type:replaceList
#label:合成濁点・半濁点正規化
#message:ひらがな・カタカナに付いた合成用濁点(゙)・半濁点(゚)を、可能な限り合成済みの文字に変換します

# ひらがな 濁点
が	が
ぎ	ぎ
ぐ	ぐ
げ	げ
ご	ご
ざ	ざ
じ	じ
ず	ず
ぜ	ぜ
ぞ	ぞ
だ	だ
ぢ	ぢ
づ	づ
で	で
ど	ど
ば	ば
び	び
ぶ	ぶ
べ	べ
ぼ	ぼ
ゔ	ゔ

# ひらがな 半濁点
ぱ	ぱ
ぴ	ぴ
ぷ	ぷ
ぺ	ぺ
ぽ	ぽ

# カタカナ 濁点
ガ	ガ
ギ	ギ
グ	グ
ゲ	ゲ
ゴ	ゴ
ザ	ザ
ジ	ジ
ズ	ズ
ゼ	ゼ
ゾ	ゾ
ダ	ダ
ヂ	ヂ
ヅ	ヅ
デ	デ
ド	ド
バ	バ
ビ	ビ
ブ	ブ
ベ	ベ
ボ	ボ
ヴ	ヴ
ヷ	ヷ
ヸ	ヸ
ヹ	ヹ
ヺ	ヺ

# カタカナ 半濁点
パ	パ
ピ	ピ
プ	プ
ペ	ペ
ポ	ポ
`});
})();
// file:ixne_plugin_conv_hira_kata.js
// IXNエディタ
// ひらがな/カタカナ変換プラグイン
// 2026-12-20 : ver0.1 初版　License CC0
"use strict";
(function() {
  registerConvertPlugin({
    id: 'hiragana_to_katakana',
    label: 'ひらがな → カタカナ',
    message: 'あいうえお → アイウエオ',
    converter: (text) => {
      return text.replaceAll(/[\u3041-\u3096]/g, ch =>
        String.fromCharCode(ch.charCodeAt(0) + 0x60)
      );
    }
  });

  registerConvertPlugin({
    id: 'katakana_to_hiragana',
    label: 'カタカナ → ひらがな',
    message: 'アイウエオ → あいうえお',
    converter: (text) => {
      return text.replaceAll(/[\u30A1-\u30F6]/g, ch =>
        String.fromCharCode(ch.charCodeAt(0) - 0x60)
      );
    }
  });
})();


// file:ixne_plugin_conv_kanji_ansin.js
// IXNエディタ
// 漢字安心変換プラグイン
// 2026-12-20 : ver0.1 初版　License CC0

"use strict";
(function() {
  const kanjiMap = {
    // 旧字体・異体字など
    '咒': '呪',
    '堽': '岡',
    '崕': '崖',
    '彌': '弥',
    '曾': '曽',
    '溯': '遡',
    '璢': '瑠',
    '瘦': '痩',
    '篭': '籠',
    '艷': '艶',
    '葢': '蓋',
    '餠': '餅',
    '麵': '麺',
    '龜': '亀',
    '𥡴': '稽',

    // 第3水準新常用漢字 → 第1水準
    '剝': '剥',
    '塡': '填',
    '頰': '頬',
    '𠮟': '叱',

    // 第3水準（印刷標準字体など）→ 第1/第2水準
    '俱': '倶',
    '吞': '呑',
    '繫': '繁',
    '俠': '侠',
    '啞': '唖',
    '噓': '嘘',
    '嚙': '噛',
    '囊': '嚢',
    '姸': '妍',
    '屛': '屏',
    '屢': '屡',
    '幷': '并',
    '搔': '掻',
    '摑': '掴',
    '攢': '攅',
    '潑': '溌',
    '瀆': '涜',
    '焰': '焔',
    '簞': '箪',
    '萊': '莱',
    '蟬': '蝉',
    '軀': '躯',
    '醱': '醗',
    '顚': '顛',
    '驒': '騨',
    '鹼': '鹸',
    '麴': '麹'
  };

  registerConvertPlugin({
    id: 'kanji_anshin',
    label: '漢字安心変換',
    message: '新常用漢字対応\n第3水準漢字の一部を第1/2水準に\n(曾→曽　噓→嘘)',
    converter: (text) => {
      return text.replaceAll(/[\u3400-\u9FFF\uF900-\uFAFF\u{20000}-\u{2FFFF}]/gu, ch => {
        return kanjiMap[ch] || ch;
      });
    }
  });
})();
