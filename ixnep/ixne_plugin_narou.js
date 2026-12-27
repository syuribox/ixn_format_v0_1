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
