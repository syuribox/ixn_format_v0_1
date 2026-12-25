// file:ixn_util.js
// IXN形式向け
// IXNユーティリティー関数群
// License by CC0
// ・汎用関数
// ・multiLineTrim実装

"use strict";
const ixnUtil = {

// 作業用の内部idを生成
generateId: function() {
  return 'id_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
},

// 改行コードを \n に統一
normalizeNewlines: function(text) {
  if (typeof text !== 'string') return text;
  return (text || '').replaceAll(/\r\n/g, '\n').replaceAll(/\r/g, '\n');
},

// 改行で区切った配列を返す
textToLines: function(text) {
  if (typeof text !== 'string') return text;
  return ixnUtil.normalizeNewlines(text || '').split('\n');
},

// 先頭・末尾の空白を削除（全角スペース含む）
trimText: function(text) {
  if (typeof text !== 'string') return text;
  return (text || '').replace(/^[ \t\r\n　]+/, '').replace(/[ \t\r\n　]+$/, '');
},

// ファイル名として使えない文字を置換
sanitizeFileName: function(name) {
  if (name == null) return name;
  return (name || '').replaceAll(/[\\\/:*?"<>|]/g, '＿').substring(0, 80);
},

// 空白を正規化（全角スペース・タブを半角スペースに、連続スペースを1つに）
normalizeSpaces: function(text) {
  if (typeof text !== 'string') return text;
  return (text || '')
    .replaceAll(/　/g, ' ')
    .replaceAll(/\t/g, ' ')
    .replaceAll(/ +/g, ' ')
    .trim();
},

escapeHtml: function(text) {
  if (typeof text !== 'string') return text;
  return (String(text || '')
    .replaceAll(/&/g, '&amp;')
    .replaceAll(/</g, '&lt;')
    .replaceAll(/>/g, '&gt;')
    .replaceAll(/"/g, '&quot;')
    .replaceAll(/'/g, '&#39;'));
},

multiLineTrimSimple: function(text) {
  if (typeof text !== 'string') return text;
  text = ixnUtil.normalizeNewlines(text);
  // 先頭は改行だけ、末尾は半角空白類
  return text.replace(/^\n+/, '').replace(/[\n\t ]+$/, '');
},

multiLineTrimStandard: function(text) {
  if (typeof text !== 'string') return text;
  text = ixnUtil.normalizeNewlines(text);
  text = text.replace(/^\n+/, '').replace(/[\n\t ]+$/, '');
  const lines = text.split('\n');
  if (lines.length === 0) return '';
  for (let i = 0; i < lines.length; i++) {
    // その行が半角空白だけなら半角スペース1文字残す
    if (/^[\t ]+$/.test(lines[i])) {
      lines[i] = ' ';
    } else {
      // 文字のある行は行末トリム
      lines[i] = lines[i].replace(/[\t ]+$/, '');
    }
  }
  return lines.join('\n');
},

multiLineTrimAdvance: function(text) {
  if (typeof text !== 'string') return text;
  text = ixnUtil.normalizeNewlines(text);
  if (text.length === 0) return '';

  // 先頭は改行だけ、末尾は半角空白類
  text = text.replace(/^\n+/, '').replace(/[\n\t ]+$/, '');
  const lines = text.split('\n');
  if (lines.length === 0) return '';

  const isPure = (line) => /^[\u3000\t ]*$/.test(line);
  const replaceEnd = (line) => line.replace(/[\t \u3000]+$/, '');
  // 先頭の行
  if (isPure(lines[0]) && lines[0].length > 0) {
    lines[0] = lines[0][0];  // 先頭1文字だけ残す
  } else if (!isPure(lines[0])) {
    lines[0] = replaceEnd(lines[0]);
  }
  // 中間の行
  for (let i = 1; i < lines.length - 1; i++) {
    if (isPure(lines[i])) {
      lines[i] = '';
    } else {
      lines[i] = replaceEnd(lines[i]);
    }
  }
  // 最後の行（長さが2以上のときだけ）
  if (lines.length > 1) {
    const last = lines.length - 1;
    if (isPure(lines[last]) && lines[last].length > 0) {
      lines[last] = lines[last][0];
    } else if (!isPure(lines[last])) {
      lines[last] = replaceEnd(lines[last]);
    }
  }

  return lines.join('\n');
},

processMarkup: function(text) {
  if (typeof text !== 'string') return text;

  // フィールドエスケープを復元
  text = text.replaceAll(/^\\【■(.+?)】$/gm, '【■$1】');

  // HTMLタグエスケープ
  text = escapeHtml(text);

  // 先にルビを処理
  text = text.replaceAll(/[|｜]([^《|｜]+)《([^》|｜]+)》/g, '<ruby>$1<rt>$2</rt></ruby>');

  // 傍点（中にルビがある場合は前後だけ傍点を適用）
  text = text.replaceAll(/《《([^》\t\n]+)》》/g, (match, content) => {
    const parts = content.split(/(<ruby>.*?<\/ruby>)/g);
    return parts.map(part => {
      if (part.startsWith('<ruby>')) {
        return part;
      } else if (part) {
        return `<em>${part}</em>`;
      }
      return '';
    }).join('');
  });

  // エスケープ解除
  text = text.replaceAll(/[|｜]《/g, '《');

  return text;
},

countBodyChars: function(text) {
  if (typeof text !== 'string') return text;
  return (text.replaceAll(/[|｜]([^|｜《》\r\n]+)《[^《》\r\n]+》/g, '$1')
    .replaceAll(/《《([^《》\r\n]+)》》/g, '$1')
    .replaceAll(/[|｜]《([^《》\r\n]+)》/g, '《$1》')
    .replaceAll(/[\s　]/g, '').length);
},
// 会話行かどうか判定
isDialogueLine: function(line) {
  if (!line) return false;
  const t = line.trim();
  return /^[「『]/.test(t) || /「[^」]*」/.test(t);
},

// 会話行数率（行ベース）と会話文字数率を返す
calcDialogueRates: function(text) {
  if (typeof text !== 'string') return { lineRate: 0, charRate: 0, dialogueLines: 0, totalLines: 0 };
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const totalLines = lines.length;
  let dialogueLines = 0;
  let dialogueChars = 0;
  let totalChars = 0;

  for (const line of lines) {
    const chars = this.countBodyChars(line);
    totalChars += chars;
    if (this.isDialogueLine(line)) {
      dialogueLines++;
      dialogueChars += chars;
    }
  }

  return {
    lineRate: totalLines > 0 ? Math.round((dialogueLines / totalLines) * 100) : 0,
    charRate: totalChars > 0 ? Math.round((dialogueChars / totalChars) * 100) : 0,
    dialogueLines,
    totalLines,
    dialogueChars,
    totalChars
  };
},

extractFirstTxtFromZip: async function(file) {
  const zip = await JSZip.loadAsync(file);
  const txtFiles = Object.keys(zip.files)
    .filter(n => !zip.files[n].dir && n.toLowerCase().endsWith('.txt'));
  if (txtFiles.length === 0) return null;
  const name = txtFiles.find(n => !n.includes('/')) || txtFiles[0];
  const text = await zip.file(name).async('text');
  return { text, name: name };
},

peekHead: async function(file, isZip, len = 4000) {
  if (isZip) {
    const ex = await ixnUtil.extractFirstTxtFromZip(file);
    return ex ? ex.text.slice(0, len) : '';
  }
  return await file.slice(0, len).text();
},

}; // ixnUtil
