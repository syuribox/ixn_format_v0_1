// file:ixne_plugin_folder_txt.js
// IXNエディタ
// フォルダー内TXT読み込みプラグイン
// 2026-12-18 : ver0.1 初版　License CC0

"use strict";
(function() {
  registerLoadPlugin({
    id: 'folder_load',
    label: 'フォルダから読み込み',
    inputMode: 'folder',
    description:
      `フォルダを選択して読み込みます。
      ・対応拡張子: [[file:*.txt]] / [[file:*.md]]
      ・[[file:about.txt]] (またはユーザー指定)の1行目を作品タイトル、2行目以降をあらすじにします
      ・それ以外のファイルを話として取り込みます
    `,
    options: [
      {
        key: 'folderTitleMode',
        label: '話タイトルの取り方',
        etype: 'select',
        default: 'filename',
        description: 'ファイル名を使うか、中身の1行目を使うかを選択します',
        choices: [
          { value: 'filename', label: 'ファイル名を話タイトルにする' },
          { value: 'firstline', label: '中身の1行目を話タイトルにする' }
        ]
      },
      {
        key: 'aboutFile',
        label: '概要用ファイル名',
        etype: 'text',
        default: 'about.txt'
      }
    ],
    validateOptions(options) {
      if (options.aboutFile && /[\\/:*?"<>|]/.test(options.aboutFile)) {
        return 'ファイル名に使えない文字が含まれています';
      }
      return null; // OKの場合は null か undefined か空文字
    },

    async handleFolder(files, options) {
      const titleMode = options?.folderTitleMode || 'filename';
      const aboutName = (options?.aboutFile || 'about.txt').trim().toLowerCase();

      // 拡張子フィルタ
      const textFiles = files.filter(f => {
        const n = f.name.toLowerCase();
        return n.endsWith('.txt') || n.endsWith('.md');
      });

      if (textFiles.length === 0) {
        throw new Error('フォルダ内に .txt または .md ファイルが見つかりません');
      }

      // パスでソート
      textFiles.sort((a, b) => {
        const pa = a.webkitRelativePath || a.name;
        const pb = b.webkitRelativePath || b.name;
        return pa.localeCompare(pb, undefined, { numeric: true, sensitivity: 'base' });
      });

      let title = '';
      let synopsis = '';
      const items = [];

      for (const file of textFiles) {
        const nameLower = file.name.toLowerCase();
        const text = await file.text();
        const lines = ixnUtil.textToLines(text);

        // 概要ファイル
        if (nameLower === aboutName) {
          title = (lines[0] || '').trim();
          synopsis = lines.slice(1).join('\n').replaceAll(/^\n+|\n+$/g, '');
          continue;
        }

        // 話として処理
        let epTitle = '';
        let body = text.replace(/\n+$/, '');

        if (titleMode === 'filename') {
          epTitle = file.name.replace(/\.[^.]+$/, '');
        } else {
          // firstline
          epTitle = (lines[0] || '').trim() || file.name.replace(/\.[^.]+$/, '');
          body = lines.slice(1).join('\n').replaceAll(/^\n+|\n+$/g, '');
        }

        items.push({
          etype: 'episode',
          title: epTitle || '（無題）',
          reserve: '',
          complete: false,
          preface: '',
          body: body,
          afterword: ''
        });
      }

      if (items.length === 0) {
        throw new Error('話として取り込めるファイルがありません（概要ファイルのみの可能性があります）');
      }

      if (!title) {
        title = '（フォルダから読み込み）';
      }

      return {
        title,
        catchphrase: '',
        synopsis,
        tags: '',
        items
      };
    }
  });
})();
