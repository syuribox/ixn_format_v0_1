// file:ixne_plugin_narou_like.js
// IXNエディタ
// なろうライクZIP/書き出しプラグイン
// 2026-12-18 : ver0.1 初版　License CC0

"use strict";
(function() {
  registerOutputPlugin({
    id: 'narou_zip',
    label: 'なろうライク形式ZIP(連載)',
    defaultExt: '.zip',
    message: `なろうZIPライクの出力です
    ※インポートなどで完全な互換性を保証するものではありません
    作者名とNコードはオプションで変更できます`,
    options: [
      {
        key: 'author',
        label: '作者名',
        type: 'text',
        default: '匿名'
      },
      {
        key: 'ncode',
        label: 'Nコード',
        type: 'text',
        default: 'N3200EE'
      }
    ],
    async generate(fileName, allData, pluginOpts = {}) {
      const title = (allData.title || '無題').trim();
      const synopsis = (allData.synopsis || '').trim();
      const tags = (allData.tags || '').trim();
      const catchphrase = (allData.catchphrase || '').trim();
      const data = allData.data;
      const episodes = data.items.filter(it => it.etype === 'episode');
      if (episodes.length === 0) {
        throw new Error('話が1つもありません');
      }

      // オプションから取得（なければデフォルト）
      const author = pluginOpts.author || '匿名';
      const ncode = pluginOpts.ncode || 'N3200EE';

      // ファイル名生成（タイトルから安全な名前）
      let safeTitle = title
        .replaceAll(/[\\/:*?"<>|]/g, '＿')
        .replaceAll(/\s+/g, '_')
        .substring(0, 40);
      if (!safeTitle) safeTitle = 'novel';

      const zipFileName = `${safeTitle}.zip`;
      const txtFileName = `${ncode}.txt`;

      // なろう形式テキスト生成
      const lines = [];
      const CRLF = '\r\n';

      lines.push('【ユーザ情報】');
      lines.push('ユーザID: 0');
      lines.push(`ユーザ名: ${author}`);
      lines.push('');
      lines.push('【Nコード】');
      lines.push(ncode);
      lines.push('');
      lines.push('【タイトル】');
      lines.push(title);
      lines.push('');
      lines.push('【作者名】');
      lines.push(author);
      lines.push('');
      lines.push('【種別】');
      lines.push('連載作品');
      lines.push('');
      lines.push('【完結設定】');
      lines.push('連載中');
      lines.push('');
      lines.push('【年齢制限】');
      lines.push('全年齢');
      lines.push('');
      lines.push('【ジャンル】');
      lines.push('その他〔その他〕');
      lines.push('');
      lines.push('【作品に含まれる要素】');
      lines.push('指定無し');
      lines.push('');
      lines.push('【キーワード】');
      lines.push(tags || 'なし');
      lines.push('');
      lines.push('【あらすじ】');
      lines.push(synopsis || '（あらすじなし）');
      lines.push('');
      lines.push('【掲載エピソード数】');
      lines.push(String(episodes.length));
      lines.push('');
      lines.push('【初回掲載日時】');
      lines.push(new Date().toISOString().slice(0, 19).replace('T', ' '));
      lines.push('');
      lines.push('【最終掲載日時】');
      lines.push(new Date().toISOString().slice(0, 19).replace('T', ' '));
      lines.push('');
      lines.push('【感想受付】');
      lines.push('受け付ける');
      lines.push('');
      lines.push('【レビュー受付】');
      lines.push('受け付ける');
      lines.push('');
      lines.push('【評価受付】');
      lines.push('受け付ける');
      lines.push('');
      lines.push('【開示設定】');
      lines.push('すべての一覧で表示');
      lines.push('');
      lines.push('【評価】');
      lines.push('総合評価ポイント: 0pt');
      lines.push('評価者数: 0人');
      lines.push('お気に入り登録: 0件');
      lines.push('');
      lines.push('【収益情報】');
      lines.push('収益化設定: 無効');
      lines.push('');

      // 各話
      episodes.forEach((ep, idx) => {
        const num = idx + 1;
        lines.push(`------------------------- エピソード${num}開始 -------------------------`);
        lines.push('【エピソードタイトル】');
        lines.push(ep.title || `第${num}話`);
        lines.push('');

        if (ep.preface) {
          lines.push('【前書き】');
          lines.push(ep.preface);
          lines.push('');
        }

        lines.push('【本文】');
        lines.push(ep.body || '');
        lines.push('');

        if (ep.afterword) {
          lines.push('【後書き】');
          lines.push(ep.afterword);
          lines.push('');
        }

        lines.push('【リアクション】');
        lines.push('いいね: 0件');
        lines.push('');
      });

      lines.push('【免責事項】');
      lines.push('本テキストデータの利用によって発生する如何なる案件につきましても、一切の責任を負いません。');
      lines.push('');
      lines.push('このファイルはIXNエディタのプラグインにより出力されたものです。');
      lines.push(`作成日時: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`);

      const content = lines.join(CRLF) + CRLF;

      // ZIP化
      const zip = new JSZip();
      zip.file(txtFileName, content);

      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });

      return {
        blob,
        fileName: zipFileName,
        status: `なろう形式ZIPを出力しました（${episodes.length}話 / ${ncode}）`
      };
    }
  });
})();
