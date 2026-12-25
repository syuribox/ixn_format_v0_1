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
        currentEpisode.body = bodyLines.join('\n').replace(/\n+$/, '').replace(/\n+$/, '');;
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
