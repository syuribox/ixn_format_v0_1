// file: ixn_search.js
// IXNエディタ
// 検索正規表現ビルドイン
// original author: syuribox
// License by CC0 (Public Domain)

"use strict";
(function (){
const builtInGrepPatterns = {
  half_alpha: {
    label: '半角アルファベット',
    pattern: '[a-zA-Z]+',
  },
  half_num: {
    label: '半角数字',
    pattern: '[0-9]+',
  },
  half_num_ext: {
    label: '半角数字+拡張',
    pattern: '[0-9\\-\\:.,]+',
  },
  half_ascii: {
    label: '半角ASCII',
    pattern: '[\\u0021-\\u007f]+',
  },
  full_alpha: {
    label: '全角アルファベット',
    pattern: '[ａ-ｚＡ-Ｚ]+',
  },
  full_num: {
    label: '全角数字',
    pattern: '[０-９]+',
  },
  full_num_ext: {
    label: '全角数字+拡張',
    pattern: '[０-９－‐．，：]+',
  },
  full_ascii: {
    label: '全角ASCII',
    pattern: '[！-～]+',
  },
  full_ascii_ext: {
    label: '全角ASCII(一部除外)',
    pattern: '[＂-＇＊＋，－．／０-９＠Ａ-Ｚ＼＾＿｀ａ-ｚ｛｜｝]+',
  },
  full_katakana: {
    label: '全角カタカナ',
    pattern: '[アイウエオ-モヤユヨ-ンヴ][ァ-ンヴー゛゜゙゚]*',
  },
  half_katakana: {
    label: '半角カタカナ',
    pattern: '[｡-ﾟ]+',
  },
  auto_ruby_aozora: {
    label: '自動二重ルビ',
    pattern: '[\\u3400-\\u9FFF\\uF900-\\uFAFF]+《[ァ-ンヴーぁ-んゔ゛゜・]+》',
  },
  auto_ruby_maru: {
    label: '自動丸ルビ',
    pattern: '[\\u3400-\\u9FFF\\uF900-\\uFAFF]+[(（][ァ-ンヴーぁ-んゔ゛゜・]+[\\)）]',
  },
  vertical_ruby_aozora: {
    label: '縦棒二重ルビ',
    pattern: '[｜|][^｜|《》\n]{1,50}[《][^《》\n]{1,30}》',
  },
  vertical_ruby_maru: {
    label: '縦棒丸ルビ',
    pattern: '[｜|][^｜|《(（\n]{1,50}((\\([^()\n]{1,20}\\))|(（[^（）\n]{1,20}）))',
  },
  vertical_ruby: {
    label: '縦棒ルビ統合',
    pattern: '[｜|][^｜|《(（\n]{1,50}((\\([^()\n]{1,20}\\))|(（[^（）\n]{1,20}）)|(《[^《》\n][^》\n]{0,20}》))',
  },
  vertical_ruby_error: {
    label: '縦棒ルビ間違い',
    pattern: '[｜|][^｜|≪《(（\n]{1,50}(≪[^（）\n]{1,20}≫)',
  },
  auto_emphasis_ruby: {
    label: 'ルビ代用傍点自動',
    pattern: '[\\u3400-\\u9FFF\\uF900-\\uFAFF]{1,50}((《・+》)|(（・+）)|(\\(・+\\))',
  },
  vertical_emphasis_ruby: {
    label: 'ルビ代用傍点縦棒',
    pattern: '[｜|][^｜|《(（\n]{1,50}((《・+》)|(（・+）)|(\\(・+\\))',
  },
  pixiv_ruby: {
    label: 'pixivルビ',
    // [[ruby:漢字>かんじ]] もしくは [[ruby:漢字 > かんじ]]
    pattern: '\\[\\[rb:[^\\[\\]+\n]>[^\\[\\]+\\\n]\\]',
  },
  pixiv_tags: {
    label: 'pixiv小説記法',
    pattern: '\\[(((chapter|uploadedimage|pixivimage|jump|b|i|\\[rb|\\[jumpuri|\\[emphasismark):[^\\\n]]+)|newpage)\\]\\]?',
  },
  pixiv_tags_like: {
    label: 'pixiv記法推定',
    pattern: '\\[(((|[a-z]+|\\[[a-z]+):[^\\\n]]+)||[a-z]+)\\]\\]?',
  },
  alphapolis_ruby: {
    label: 'アルファルビ記法',
    pattern: '#[^_#\n]{1,66}?__[^.#\n]{1,66}?#/',
  },
  alphapolis_ruby_miss: {
    label: 'アルファルビ記法(要注意)',
    pattern: '#[^\n]{67,999}?__[^\n]{67,999}?#/',
  },
  alphapolis_tag: {
    label: 'アルファ記法',
    pattern: '#[^_\n].{0,200}?__.+?__#/',
  },
  alphapolis_tag_long: {
    label: 'アルファ記法(超過)',
    pattern: '#[^_\n]?__{200,999}?__#/',
  },
  kinsoku_head_of_line: {
    label: '開始文字チェック',
    pattern: '^[^　〈《「『【〔（［｛＜≪\\[\\({●○◎■◆□◇★☆\n]',
  },
  kinsoku_end_of_line: {
    label: '行末チェック',
    pattern: '[^　〉》」』】〕）］｝＞≫\\]\\)。．！？\\.!?★☆―─…\n]$',
  },
  double_char_simple: {
    label: '簡易重複(、。を)',
    pattern: '、、|。。|をを',
  },
  double_char_ext: {
    label: '簡易重複(助詞)',
    pattern: '([、。かがさしぞてとなにねのはばへもやよわを])\\1',
  },
  triple_char_ext_simple: {
    label: '三文字連続(単純)',
    pattern: '(.)\\1\\1',
  },
  triple_char_ext_fixes: {
    label: '三文字連続(修正版)',
    pattern: '([^っッあいうえおぁぃぅぇぉ―─～〜ー…「『」』　 \\t\n])\\1\\1',
  },
  windows_char: {
    label: 'Win文字(全角チルダ系)',
    pattern: '[\\\\～－∥―~￠￢]+',
  },
  mac_char: {
    label: 'Mac文字(波ダッシュ系)',
    pattern: '[〜−‖−¢¬¥‾]+',
  },
  win_mac_char: {
    label: 'Win/Mac文字',
    pattern: '([\\\\～－∥―~￠￢〜−‖−¢¬¥‾])+',
  },
  html_tag: {
    label: 'htmlタグ',
    pattern: '<(\\/?)[a-zA-Z][A-Za-z0-9\\-:][ \t\n]',
  },
};

function registerBuiltInGrepPlugins() {
  for (const [id, def] of Object.entries(builtInGrepPatterns)) {
    registerPlugin('grep', {
      id: id,
      label: def.label,
      pattern: def.pattern,
      builtin: true,
      order: def.order ?? 100,
      enabled: true,
    });
  }
}
registerBuiltInGrepPlugins();
}());
