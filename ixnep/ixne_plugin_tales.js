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
