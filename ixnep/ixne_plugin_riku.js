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
