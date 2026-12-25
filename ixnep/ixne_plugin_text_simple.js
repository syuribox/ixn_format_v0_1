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
