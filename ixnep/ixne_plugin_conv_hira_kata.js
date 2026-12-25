// file:ixne_plugin_conv_hira_kata.js
// IXNエディタ
// ひらがな/カタカナ変換プラグイン
// 2026-12-20 : ver0.1 初版　License CC0
"use strict";
(function() {
  registerConvertPlugin({
    id: 'hiragana_to_katakana',
    label: 'ひらがな → カタカナ',
    message: 'あいうえお → アイウエオ',
    converter: (text) => {
      return text.replaceAll(/[\u3041-\u3096]/g, ch =>
        String.fromCharCode(ch.charCodeAt(0) + 0x60)
      );
    }
  });

  registerConvertPlugin({
    id: 'katakana_to_hiragana',
    label: 'カタカナ → ひらがな',
    message: 'アイウエオ → あいうえお',
    converter: (text) => {
      return text.replaceAll(/[\u30A1-\u30F6]/g, ch =>
        String.fromCharCode(ch.charCodeAt(0) - 0x60)
      );
    }
  });
})();


