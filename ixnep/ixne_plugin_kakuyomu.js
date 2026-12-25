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
