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
