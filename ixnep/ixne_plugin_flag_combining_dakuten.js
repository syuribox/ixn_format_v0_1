// file: ixne_plugin_flag_combining_dakuten.js
// IXNエディタ
// 合成用濁点・半濁点検出フラグプラグイン
// License CC0

"use strict";
(function() {
  // 合成用濁点 U+3099、合成用半濁点 U+309A
  const COMBINING_DAKUTEN = /\u3099/;
  const COMBINING_HANDAKUTEN = /\u309A/;

  registerFlagPlugin({
    id: 'combining_dakuten',
    targets: ['title', 'catchphrase', 'synopsis', 'chapterTitle', 'item'],
    getFlags: (text) => {
      if (!text) return [];

      const hasDakuten = COMBINING_DAKUTEN.test(text);
      const hasHandakuten = COMBINING_HANDAKUTEN.test(text);

      if (!hasDakuten && !hasHandakuten) return [];

      const parts = [];
      if (hasDakuten) parts.push('濁点');
      if (hasHandakuten) parts.push('半濁点');

      return [{
        short: '濁',
        long: '合成' + parts.join('・'),
        title: '合成用' + parts.join('・') + 'あり'
      }];
    }
  });
})();
