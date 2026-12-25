// file: ixn_format.js
// IXN形式の検出・解析・生成
// License CC0

"use strict";
const ixnFormat = {
HEADER_PREFIX: '【■IX小説フォーマット',
SUPPORTED_VERSION: '0.1',
// 検出（ファイル or テキスト）
async detect(file, { isZip } = {}) {
  if (isZip) {
    try {
      const zip = await JSZip.loadAsync(file);
      const files = Object.keys(zip.files).filter(n => !zip.files[n].dir);
      let target = files.find(n => n === 'ixn_v0_1.txt' || n.endsWith('/ixn_v0_1.txt'));
      if (!target) {
        target = files.find(n => n.toLowerCase().endsWith('.txt') && !n.includes('/'));
      }
      if (!target) return null;
      const text = await zip.file(target).async('text');
      return this.detectFromText(text) ? { id: 'ixn_zip', score: 99, reason: 'IXNヘッダー' } : null;
    } catch(e) {
      console.warn('ixnFormat.detect catch', e);
      return null;
    }
  } else {
    const head = await file.slice(0, 400).text();
    return this.detectFromText(head) ? { id: 'ixn_txt', score: 99, reason: 'IXNヘッダー' } : null;
  }
},
// テキスト先頭から判定
detectFromText(text) {
  if (!text) return false;
  text = text.replace(/^\uFEFF/, '');
  const first = text.split('\n').map(l => l.trim()).find(l => l);
  return first && first.startsWith(this.HEADER_PREFIX);
},
// パース
parse(text) {
  if (!text || typeof text !== 'string') {
    throw new Error('ファイルが空、または読み込めませんでした。');
  }
  text = text.replace(/^\uFEFF/, '');
  const lines = ixnUtil.textToLines(text);
  const firstNonEmpty = lines.find(l => l.trim());
  if (!firstNonEmpty || !firstNonEmpty.startsWith('【■IX小説フォーマット')) {
    throw new Error('IXN形式ではありません。\nファイルの先頭が「【■IX小説フォーマットver0.1】」である必要があります。');
  }
  const headerMatch = firstNonEmpty.match(/^【■IX小説フォーマットver([0-9.]+)】$/);
  if (!headerMatch) {
    throw new Error('IXN形式のヘッダーが不正です。');
  }
  const version = headerMatch[1];
  if (version !== '0.1') {
    throw new Error(`IXN形式ですが、サポートされていないバージョンです。\n検出されたバージョン: ver${version}\n現在サポートしているのは ver0.1 のみです。`);
  }
  const result = { title: '', catchphrase: '', synopsis: '', tags: '', items: [] };
  let currentField = null, currentContent = [], currentEpisode = null;
  let hasTitle = false;
  let hasEpisode = false;
  let currentChapterName = null;
  let inLastDatas = false;
  function pushPendingEpisode() {
    if (currentEpisode) {
      result.items.push(currentEpisode);
      currentEpisode = null;
    }
  }
  function flush() {
    if (!currentField) return;
    const content = currentContent.join('\n').replace(/\n+$/, '');
    if (currentField === 'タイトル') {
      if (content.includes('\n')) {
        throw new Error('フィールド構成に問題があります。\n【■タイトル】は1行である必要があります。');
      }
      result.title = content;
      hasTitle = true;
    }
    else if (currentField === 'キャッチコピー') result.catchphrase = content;
    else if (currentField === 'あらすじ') result.synopsis = content;
    else if (currentField === 'タグ') result.tags = content;
    else if (currentField === '章タイトル') {
      pushPendingEpisode();
      const chapterName = content || '（無題）';
      result.items.push({ etype: 'chapter', idChapter: ixnUtil.generateId(), name: chapterName });
      currentChapterName = chapterName;
    }
    else if (currentField === '話タイトル') {
      pushPendingEpisode();
      currentEpisode = { 
        etype: 'episode', 
        title: content, 
        reserve: '', 
        complete: false, 
        preface: '', 
        body: '', 
        afterword: '',
        chapter: currentChapterName
      };
      hasEpisode = true;
    } else if (currentField.startsWith('datas-')) {
      const entry = { name: currentField, content };
      if (inLastDatas) {
        if (!result.lastDatas) result.lastDatas = [];
        result.lastDatas.push(entry);
      } else if (!currentEpisode && !hasEpisode) {
        // ヘッダー部
        if (!result.headDatas) result.headDatas = [];
        result.headDatas.push(entry);
      } else if (currentEpisode) {
        // 各話の下
        if (!currentEpisode.datas) currentEpisode.datas = [];
        currentEpisode.datas.push(entry);
      } else {
        // 最終話の後ろ
        if (!result.lastDatas) result.lastDatas = [];
        result.lastDatas.push(entry);
      }
    } else if (currentEpisode) {
      if (currentField === '予約投稿') currentEpisode.reserve = content.trim();
      else if (currentField === '完結設定') currentEpisode.complete = content.trim() === '完結';
      else if (currentField === '前書き') currentEpisode.preface = content;
      else if (currentField === '本文') currentEpisode.body = content;
      else if (currentField === '後書き') currentEpisode.afterword = content;
    }
    currentContent = [];
  }
  for (const line of lines) {
    if (line.startsWith('【■') && line.endsWith('】')) {
      flush();
      currentField = line.slice(2, -1);
      if (currentField === '拡張データ') {
        inLastDatas = true;
        currentField = null; // マーカー自体は内容を持たない
      }
    } else {
      currentContent.push(line.startsWith('\\【■') ? line.slice(1) : line);
    }
  }
  flush();
  pushPendingEpisode();
  if (!hasTitle) {
    throw new Error('フィールド構成に問題があります。\n必須項目「【■タイトル】」が見つかりません。');
  }
  if (!hasEpisode) {
    throw new Error('フィールド構成に問題があります。\n少なくとも1つ以上の「【■話タイトル】」が必要です。');
  }
  return result;
},
// 生成
stringify(data) {
  const CRLF = '\r\n';
  const lines = ['【■IX小説フォーマットver0.1】'];

  function addField(name, content, force = false) {
    if (!force && (content == null || content === '')) return;
    lines.push(`【■${name}】`);
    String(content ?? '').split('\n').forEach(l => {
      lines.push(l.startsWith('【■') ? '\\' + l : l);
    });
  }
  addField('タイトル', data.title);
  addField('キャッチコピー', data.catchphrase);
  addField('あらすじ', data.synopsis);
  addField('タグ', data.tags);
  (data.headDatas || []).forEach(d => addField(d.name, d.content));
  (data.items || []).forEach(it => {
    if (it.etype === 'chapter') {
      addField('章タイトル', it.name);
    } else if (it.etype === 'episode') {
      addField('話タイトル', it.title);
      if (it.reserve) addField('予約投稿', it.reserve);
      if (it.complete) addField('完結設定', '完結');
      if (it.preface) addField('前書き', it.preface);
      addField('本文', it.body || '', true);
      if (it.afterword) addField('後書き', it.afterword);
      (it.datas || []).forEach(d => addField(d.name, d.content));
    }
  });
  // 各話の出力の後
  if (data.lastDatas && data.lastDatas.length) {
    lines.push('【■拡張データ】');
    data.lastDatas.forEach(d => addField(d.name, d.content));
  }
  lines.push('【■x-output-tool】');
  lines.push('ixn-editor/0.1');
  return lines.join(CRLF) + CRLF;
},
// バージョンチェックだけ抜き出し
getVersion(text) {
  const first = (text || '').split('\n').map(l => l.trim()).find(l => l) || '';
  const m = first.match(/^【■IX小説フォーマットver([0-9.]+)】$/);
  return m ? m[1] : null;
}
}; // ixnFormat

// ブラウザ / Node 両対応にしたい場合
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ixnFormat;
}
