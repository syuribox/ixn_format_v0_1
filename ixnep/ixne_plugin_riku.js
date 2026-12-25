// file:ixne_plugin_riku.js
// IXNエディタ
// RIKU形式ZIP読み込みプラグイン
// 2026-12-18 : ver0.1 初版　License CC0
"use strict";
(function() {
  registerLoadPlugin({
    id: 'riku_zip',
    label: 'RIKU形式(.zip)',
    inputMode: 'file',
    accept: '.zip,application/zip',
    description:
      `RIKUのエクスポートZIPを読み込みます
      [[file:metadata.json]] と各ノートの[[file:./\*.txt]]を含むZIPを指定してください
      フォルダは章に変換します。先頭の章なしはそのまま、中間・末尾の章なしには無題章を挿入します
      現在のバージョンではメモの[[file:/\*.md]]は取りこまれません
      ファイルもフォルダも[[file:0001_タイトルの先頭]]からの連番です
    `,
    async detect(file, { isZip }) {
      if (!isZip) return { score: 0 };
      try {
        const zip = await JSZip.loadAsync(file);
        const files = Object.keys(zip.files).filter(n => !zip.files[n].dir);
        // metadata.json を探す
        const metaPath = files.find(n => n.toLowerCase().endsWith('metadata.json'));
        if (!metaPath) return { score: 0 };
        let score = 60; // metadata.json があるだけでベース
        let reason = 'metadata.json';
        // ファイル名がちょうど metadata.json なら少し加点
        if (metaPath === 'metadata.json' || metaPath.endsWith('/metadata.json')) {
          score += 10;
          reason = 'metadata.json（ルートまたは直下）';
        }
        // 中身を軽く確認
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
        // 連番ファイル名（0001_ など）があればさらに
        const hasNumbered = files.some(n => /(?:^|\/)\d{4}_/.test(n));
        if (hasNumbered) {
          score += 8;
          reason += ' + 連番ファイル';
        }
        // 上限調整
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

      const parsedSyn = parseRikuSynopsis(synopsisRaw);

      return rikuToIXNData(title, parsedSyn, episodes);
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

  function rikuToIXNData(title, syn, episodes) {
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

    return {
      title: title || '（タイトルなし）',
      catchphrase: syn.catchphrase || '',
      synopsis: syn.synopsis || '',
      tags: syn.tags || '',
      items
    };
  }
})();