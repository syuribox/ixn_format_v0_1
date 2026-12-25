// file: ixn_flags.js
// IXNエディタ
// 変換関数ビルドイン
// original author: syuribox
// License by CC0 (Public Domain)

"use strict";
(function (){
function has_illustration(text) {
  if (!text) return false;
  if (/<i\d{3,10}\|\d{3,10}>/.test(text)) return true;
  // #__i_4b153d84__#
  if (/#__i_[0-9a-f]{8}__#/i.test(text)) return true;
  // [uploadedimage:14378147]
  // [pixivimage:84148615]
  // [pixivimage:84148615-1]
  if (/\[(?:uploadedimage|pixivimage):\d{6,23}(?:-\d{1,3})?\]/.test(text)) return true;
  // [287181776/1599210742.png]
  if (/\[\d{4,260}\/\d{4,260}\.(?:gif|jpg|jpeg|png|webp|avif|heic|heif|jxl)\]/i.test(text)) return true;
  if (/!\[.{0,260}?\]\(.{1,260}?(\.(gif|jpg|jpeg|png|webp|avif|heic|heif|jxl))\)/i.test(text)) return true;
  if (/画像\[[a-f0-9-]{36}\|(gif|jpg|jpeg|png|webp|avif|heic|heif|jxl)\]/i.test(text)) return true;
  if (/<img[ \t\n]/i.test(text)) return true;
  return false;
}

function has_separator(text) {
  if (!text) return false;
  if (text.indexOf("______") !== -1) return true;
  if (text.indexOf("------") !== -1) return true;
  if (text.indexOf("======") !== -1) return true;
  if (text.indexOf("──────") !== -1) return true;
  if (text.indexOf("――――――") !== -1) return true;
  if (text.indexOf("＿＿＿＿＿＿") !== -1) return true;
  if (text.indexOf("——————") !== -1) return true;
  if (text.match(/^ *_( +_){2,100} *$/)) return true;
  if (text.match(/^ *\-( +\-){2,100} *$/)) return true;
  if (text.match(/^ *\*( +\*){2,100} *$/)) return true;
  if (text.match(/^ *_{3,100} *$/)) return true;
  if (text.match(/^ *\-{3,100} *$/)) return true;
  if (text.match(/^ *\*{3,100} *$/)) return true;
  if (text.match(/<hr[ \t\n>]/i)) return true;
  return false;
}

function aozora_ruby_tag(text){
  if(!text) { return false; }
  //「 |漢字《《かんじ》」は傍点と衝突するため無効
  //「 |俺たちの関係《ぼく《＝きみ》」みたいなのは許容しておく
  return text.match(/[|｜][^\n|｜《》()（）]{1,10}?《[^\n《》()（）][^\n》()（）]{0,20}?》/) ? true : false;
//  return text.match(/[|｜][^\n|｜《》]{1,20}?《[^\n《》()（）][^\n》()（）]{0,50}?》/) ? true : false;

}

function aozora_ruby_tag_warn(text){
  if(!text) { return false; }
  // |ここにルビタグがあったときに(あいつ)引っ掛けないように《》に置換|漢字《かんじ》
  text = text.replaceAll(/[|｜][^\n|｜《》()（）]{1,10}?《[^\n《》()（）][^\n》()（）]{0,20}?》/g, '《》');
//  text = text.replaceAll(/[|｜][^\n|｜《》()（）]{1,20}?《[^\n《》()（）][^\n》()（）]{0,50}?》/g, '《》');
  // 「行の中で|漢字の途中に|縦棒が2つ《ルビになってる》
  if (text.match(/[|｜][^\n|｜][|｜]{1,200}?[^\n|｜]{1,200}?《[^\n《》]{1,201}?》/)) return true;
  if (text.match(/[|｜][^\n|｜》)）]{1,200}?[^\n|｜]{1,200}?《[^\n《》]{1,201}?》/)) return true;
  return false;
}

function aozora_ruby_tag_warn_long(text){
  if(!text) { return false; }
  text = text.replaceAll(/[|｜]?([^\n|｜（）()]{1,200}?)《[^\n《》（）()]{1,201}?》/g, '$1');
  if (text.match(/[|｜][^\n|｜（）()]{1,200}?《[^\n《》（）()]{202,999}?》/)) return true;
  if (text.match(/[|｜][^\n|｜（）()]{201,999}?《[^\n《》（）()]{1,201}?》/)) return true;
  if (text.match(/[|｜][^\n|｜（）()]{201,999}?《[^\n《》（）()]{202,999}?》/)) return true;
  return false;
}

function auto_maru_ruby_tag(text){
  if(!text) { return false; }
  if (text.match(/[\u4E00-\u9FFF\uF900-\uFAFF]\([ぁ-んァ-ヴー・…　]{1,20}?\)/)) return true;
  if (text.match(/[\u4E00-\u9FFF\uF900-\uFAFF]\（[ぁ-んァ-ヴー・…　]{1,20}?）/)) return true;
  return false;
}

function auto_maru_ruby_tag_warn(text){
  if(!text) { return false; }
  // 漢字(かんじ）　　漢字(かん》
  if (text.match(/[\u4E00-\u9FFF\uF900-\uFAFF]\([ぁ-んァ-ヴー・…　]{1,20}?[）》]/)) return true;
  // 漢字（かんじ)　　漢字(かん》
  if (text.match(/[\u4E00-\u9FFF\uF900-\uFAFF]\（[ぁ-んァ-ヴー・…　]{1,20}?[\)》]/)) return true;
  // 漢字《かんじ)　　漢字《かん）
  if (text.match(/[\u4E00-\u9FFF\uF900-\uFAFF]\《[ぁ-んァ-ヴー・…　]{1,20}?[\)）]/)) return true;
  return false;
}

function auto_sasaki_ruby_tag_warn(text){
  if(!text) { return false; }
  //  佐々木（かすみがうら）
  if (text.match(/(?<![｜|])[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}々[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}（[^\n()（）》]{1,20}?）/)) return true;
  //  佐々木(かすみがうら)
  if (text.match(/(?<![｜|])[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}々[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}\([^\n()（）》]{1,20}?\)/)) return true;
  //  佐々木《かすみがうら》
  if (text.match(/(?<![｜|])[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}々[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}《[^\n()（）》]{1,20}?》/)) return true;
  return false;
}

function auto_kasumigaura_ruby_tag_warn(text){
  if(!text) { return false; }
  //  霞ヶ浦（かすみがうら）
  if (text.match(/(?<![｜|])[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}ヶ[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}（[^\n()（）》]{1,20}?）/)) return true;
  //  霞ヶ浦(かすみがうら)
  if (text.match(/(?<![｜|])[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}ヶ[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}\([^\n()（）》]{1,20}?\)/)) return true;
  //  霞ヶ浦《かすみがうら》
  if (text.match(/(?<![｜|])[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}ヶ[\u4E00-\u9FFF\uF900-\uFAFF]{1,8}《[^\n()（）》]{1,20}?》/)) return true;
  return false;
}

function bou_maru_ruby_tag(text){
  if(!text) { return false; }
  if (text.match(/[|｜][^\n|｜（）()]{1,20}?（[^\n《》()（）][^\n》()（）]*?）/)) return true;
  if (text.match(/[|｜][^\n|｜（）()]{1,20}?\([^\n《》()（）][^\n》()（）]*?\)/)) return true;
  return false;
}

function bou_maru_ruby_tag_warn(text){
  if(!text) { return false; }
  text = text.replaceAll(/[|｜][^\n|｜（）()]{1,20}?（[^\n《》()（）][^\n》()（）]*?）/g, '（）');
  text = text.replaceAll(/[|｜][^\n|｜（）()]{1,20}?\([^\n《》()（）][^\n》()（）]*?\)/g, '（）');
  if (text.match(/[|｜][^\n|｜（）()]{1,99}?（[^\n《》()（）][^\n》()（）]*?）/)) return true;
  if (text.match(/[|｜][^\n|｜（）()]{1,99}?\([^\n《》()（）][^\n》()（）]*?\)/)) return true;
  return false;
}

function has_alphapolis_tag(text) {
  if(!text) { return false; }
  // アルファポリスっぽいタグ(中身は不明)
  if (text.match(/#__.{1,200}?__#/)) return true;  
  // 親文字：UTF-8で200byte以内(漢字かな66文字)
  // ルビ文字：UTF-8で200byte以内
  if (text.match(/#[^_#\n]{1,66}?__[^_#\n]{1,66}?__#/)) return true;
  if (text.match(/#[ !"$-^`-~]{1,200}?__[ !"$-^`-~]{1,200}?__#/)) return true;
  if (text.match(/#[ !"$-^`-~]{1,200}?__[^_#\n]{1,66}?__#/)) return true;
  if (text.match(/#[^_#\n]{1,66}?__[ !"$-^`-~]{1,200}?__#/)) return true;
  return false;
}

function has_alphapolis_tag_warn(text) {
  if(!text) { return false; }
  // #_を除く任意のASCII文字のUTF-8文字列長対応
  text = text.replaceAll(/#[ !"$-^`-~]{1,200}?__[ !"$-^`-~]{1,200}?__#/g, '');
  text = text.replaceAll(/#[^#_\n]{1,66}?__[ !"$-^`-~]{1,200}?__#/g, '');
  text = text.replaceAll(/#[ !"$-^`-~]{1,200}?__[^#_\n]{1,66}?__#/g, '');
  text = text.replaceAll(/#[^#_\n]{1,66}?__[^#_\n]{1,66}?__#/g, '');
  if (text.match(/#[^_#\n]{67,999}?__[^_#\n]{67,999}?__#/)) return true;
  return false;
}

function has_emphasis_tag(text){
  if(!text) { return false; }
  // 傍点記法：《《どうした》》
  // ネスト可能：《《あの|漢字《かんじ》の人》》
  // アルファポリス：200文字以内
  return text.match(/《《.+?》》/) ? true : false;
}

function has_emphasis_tag_warn(text){
  if(!text) { return false; }
  text = text.replaceAll(/《《.{1,200}?》》/g, "");
  return text.match(/《《|》》/) ? true : false;
}

function has_bouten_ruby_tag(text) {
  if (!text) return false;
  // |強調《・・》 や ｜強調表示《・・・・》 など
  // 中黒が1つ以上含まれているルビを強調として扱う
  // 縦棒なし漢字《・・》
  if (/[\u4E00-\u9FFF\uF900-\uFAFF]《[・﹅﹆●◉•･]{2,50}》/.test(text)) return true;
  // 縦棒なし漢字（・・） / 漢字(..)
  if (/[\u4E00-\u9FFF\uF900-\uFAFF][（(][・﹅﹆●◉•･]{2,50}[）)]/.test(text)) return true;
  // 縦棒あり任意文字（・・） / |任意(..)
  if (/[|｜][^\n|｜（）()]{1,50}?[（(][・﹅﹆●◉•･]{2,50}[）)]/.test(text)) return true;
  // 縦棒あり《・・》
  if (/[|｜][^\n|｜《》]{1,50}?《[・﹅﹆●◉•･]{2,50}》/.test(text)) return true;
  return false;
}

function has_bouten_ruby_tag_warn(text) {
  if (!text) return false;
  // 多くのサイトでルビにならない長いタイプ
  if (/[\u4E00-\u9FFF\uF900-\uFAFF]《[・﹅﹆●◉•･]{51,200}》/.test(text)) return true;
  if (/[\u4E00-\u9FFF\uF900-\uFAFF][（(][・﹅﹆●◉•･]{51,200}[）)]/.test(text)) return true;
  if (/[|｜][^\n|｜《》（）()]{1,50}?[（(][・﹅﹆●◉•･]{51,200}[）)]/.test(text)) return true;
  if (/[|｜][^\n|｜《》（）()]{1,50}?《[・﹅﹆●◉•･]{51,200}》/.test(text)) return true;
  return false;
}

function has_chained_bouten_like(text) {
  if (!text) return false;
  // 括弧版: 学(・)級(・) / |あ(・)|い(・)
  if (/(?:[|｜]?[^\n|｜（）()]{1,20}?[（(][・﹅﹆●◉•][）)]){2,}/.test(text)) return true;
  // 山括弧版: 学《・》級《・》 / |あ《・》|い《・》
  if (/(?:[|｜]?[^\n|｜《》]{1,20}?《[・﹅﹆●◉•]》){2,}/.test(text)) return true;
  return false;
}

function has_narou_alpha_ruby_warn(text) {
  if (!text) return false;
  // 半角/全角ラテン + 一部記号（[\]^_`）
  if (/[A-Za-zＡ-Ｚａ-ｚ\[\]\\^_`][\u4E00-\u9FFF\uF900-\uFAFF]{0,9}[（(][ぁ-んァ-ヶー・… 　]{1,20}[）)]/.test(text)) return true;
  if (/[A-Za-zＡ-Ｚａ-ｚ\[\]\\^_`][\u4E00-\u9FFF\uF900-\uFAFF]{0,9}《[ぁ-んァ-ヶー・… 　]{1,20}》/.test(text)) return true;
  return false;
}

function has_narou_repetition_ruby_warn(text) {
  if (!text) return false;
  // 漢字々 + 括弧/山括弧
  const re = /[\u4E00-\u9FFF\uF900-\uFAFF]々[（(《][ぁ-んァ-ヶー・… 　]{1,20}[）)》]/g;
  const matches = text.matchAll(re);
  for (const match of matches) {
    const start = match.index;
    // 親文字は最大10文字
    const before = text.slice(Math.max(0, start - 10), start);
    if (!/[|｜]/.test(before)) {
      return true;
    }
  }
  return false;
}

function has_narou_maru_zero_ruby_warn(text) {
  if(!text) { return false; }
  // 三〇二(サンマルニ)
  // 〇〇五二（まるまるごうにい）
  // 一〇（じゅう）
  // 〇を含み、括弧内が仮名の場合
  if (!text) return false;
  const re = /[（(《][ぁ-んァ-ヶー・… 　]{1,20}[）)》]/g;
  for (const match of text.matchAll(re)) {
    const parenStart = match.index;
    // 括弧の前10文字を見る（親文字の範囲）
    const before = text.slice(Math.max(0, parenStart - 10), parenStart);
    // 縦棒が近くにない かつ 〇が含まれている
    if (!/[|｜]/.test(before) && /〇/.test(before)) {
      return true;
    }
  }
  return false;
}

function has_pixiv_tag(text) {
  if(!text) { return false; }
  // 2026年4月2日にpixivに b i emphasismark 追加
  return text.match(/\[(((chapter|uploadedimage|pixivimage|jump|b|i|\[rb|\[jumpuri|\[emphasismark):[^\]]+)|newpage)\]/) ? true : false;
}

function has_pixiv_tag_like(text){
  if(!text) { return false; }
  text = text.replaceAll(/\[(((chapter|uploadedimage|pixivimage|jump|b|i|\[rb|\[jumpuri|\[emphasismark):[^\]]+)|newpage)\](\]?)/g, '');
  return text.match(/\[((([a-z]+|\[[a-z]+):[^\]]+)|[a-z]+)\]/) ? true : false;
}

function has_html_ruby_tag(text){
  if(!text) { return false; }
  // <ruby>漢字<tr>かんじ</tr></ruby>
  // <ruby>漢字<rp>(</rp><rt>かんじ</rt><rp>)</rp></ruby>
  return text.match(/<\/?(ruby|rt|rp|rtc|rb)[ \t>\n]/i) ? true : false;
}

function has_html_tag_like(text){
  if(!text) { return false; }
  // <tag-name>  <tag-name attribute> </end-tag>
  return text.match(/<\/?([a-zA-Z][a-zA-Z0-9\-]{0,30})[ \t>\n]/) ? true : false;
}

function has_maru_zero(text){
  if(!text) { return false; }
  // 丸とゼロ：「一○」「第○一話」「第○二章」
  if (text.match(/[一二三四五六七八九第]○/)) return true;
  // 「○一」「一○話」「二○○章」
  if (text.match(/○[一二三四五六七八九話章年]/)) return true;
  return false;
}

function has_url_http(text) {
  if (!text) return false;
  // 明示的なスキーム
  if (/\bhttps?:\/\//i.test(text)) return true;
  // ドメインっぽい。よくある拡張子で終わるものは除外
  if (/\b[a-z0-9][-a-z0-9]{0,62}\.(?!html?|txt|js|css|json|xml|svg|log|md|csv|tsv|py|bat|rb|sh|iso|ico|pdf|mp3|mp4|wav|mov|avi|dmg|zip|gz|tar||gif|jpg|jpeg|png|webp|avif|heic|heif|jxl|tiff|exe|dll|msi|docx|xlsx|pptx|odt|dos|ixn|ixz)[a-z]{2,4}\b/i.test(text)) return true;
  return false;
}
function has_wowo(text){
  if(!text) { return false; }
  if (text.indexOf("をを") !== -1) return true;
  return false;
}




const builtInFlagFunctions = {
complete: {
  label: '完結設定',
  target: 'episodeItem',
  getFlagsItem: (item) => item.complete,
  flag: { short: '完', long: '完結', title: '完結設定' }
},
preface: {
  label: '前書きあり',
  target: 'episodeItem',
  getFlagsItem: (item) => (item.preface && item.preface.trim()),
  flag: { short: '前', long: '前書き', title: '前書きあり' }
},
afterword: {
  label: '後書きあり',
  target: 'episodeItem',
  getFlagsItem: (item) => (item.afterword && item.afterword.trim()),
  flag: { short: '後', long: '後書き', title: '後書きあり' }
},
illustration: {
  label: '挿絵タグ',
  target: 'item',
  getFlags: has_illustration,
  flag: { short: '絵', long: '挿絵タグ', title: '挿絵タグあり' }
},
separator: {
  label: '区切り線',
  target: 'item',
  getFlags: has_separator,
  flag: { short: '線', long: '区切り線', title: '区切り線あり' }
},
aozora_ruby_tag: {
  label: '青空ルビ',
  target: 'item',
  getFlags: aozora_ruby_tag,
  flag: { short: 'ル', long: '青空ルビ', title: '青空文庫ルビ' }
},

aozora_ruby_tag_warn: {
  label: '青空ルビ警告',
  target: 'item',
  getFlags: aozora_ruby_tag_warn,
  flag: { short: '[ル]', long: '[青空ルビ]', title: '青空文庫ルビ警告' }
},

aozora_ruby_tag_warn_long: {
  label: '青空ルビ警告(長)',
  target: 'item',
  getFlags: aozora_ruby_tag_warn_long,
  flag: { short: '[ル2]', long: '[青空ルビ2]', title: '青空文庫ルビ警告(長)' }
},

auto_maru_ruby_tag: {
  label: '自動丸括弧ルビ',
  target: 'item',
  getFlags: auto_maru_ruby_tag,
  flag: { short: '括', long: '自動丸括弧ルビ', title: '自動丸括弧ルビ' }
},

auto_maru_ruby_tag_warn: {
  label: '自動丸括弧ルビ警告',
  target: 'item',
  getFlags: auto_maru_ruby_tag_warn,
  flag: { short: '[丸]', long: '[自動丸ルビ]', title: '自動丸括弧ルビ警告' }
},

auto_sasaki_ruby_warn: {
  label: '佐々木ルビ警告',
  target: 'item',
  getFlags: auto_sasaki_ruby_tag_warn,
  flag: { short: '[々]', long: '[佐々木ルビ]', title: '自動佐々木ルビ警告' }
},

auto_kasumigaura_ruby_warn: {
  label: '霞ヶ浦ルビ警告',
  target: 'item',
  getFlags: auto_kasumigaura_ruby_tag_warn,
  flag: { short: '[ヶ]', long: '[霞ヶ浦ルビ]', title: '自動霞ヶ浦ルビ警告' }
},

bou_maru_ruby_tag: {
  label: '棒丸括弧ルビ',
  target: 'item',
  getFlags: bou_maru_ruby_tag,
  flag: { short: '|丸', long: '棒丸括弧ルビ', title: '縦棒丸括弧ルビ' }
},

bou_maru_ruby_tag_warn: {
  label: '棒丸括弧ルビ警告',
  target: 'item',
  getFlags: bou_maru_ruby_tag_warn,
  flag: { short: '[|丸]', long: '[棒丸括弧ルビ]', title: '縦棒丸括弧ルビ警告' }
},

alphapolis_tag: {
  label: 'アルファポリス系タグ',
  target: 'item',
  getFlags: has_alphapolis_tag,
  flag: { short: 'a', long: 'alpha', title: 'アルファポリス系タグ' }
},
alphapolis_tag_warn: {
  label: 'アルファポリス系タグ警告',
  target: 'item',
  getFlags: has_alphapolis_tag_warn,
  flag: { short: '[a]', long: '[alpha]', title: 'アルファポリス系タグ警告' }
},
emphasis_tag: {
  label: '傍点タグ',
  target: 'item',
  getFlags: has_emphasis_tag,
  flag: { short: '傍', long: '傍点', title: '傍点/圏点タグ' }
},
emphasis_tag_warn: {
  label: '傍点タグ警告(200文字以上)',
  target: 'item',
  getFlags: has_emphasis_tag_warn,
  flag: { short: '[傍]', long: '[傍点]', title: '傍点/圏点タグ警告' }
},
bouten_ruby_tag: {
  label: '圏点(傍点ルビ)',
  target: 'item',
  getFlags: has_bouten_ruby_tag,
  flag: { short: '圏', long: '圏点ルビ', title: 'ルビ形式の圏点(傍点)' }
},
bouten_ruby_tag_warn: {
  label: '圏点(傍点ルビ)警告',
  target: 'item',
  getFlags: has_bouten_ruby_tag_warn,
  flag: { short: '[圏]', long: '[圏点ルビ]', title: 'ルビ形式の圏点(傍点)警告' }
},
bouten_chained_ruby_tag: {
  label: '圏点(傍点ルビ)連続',
  target: 'item',
  getFlags: has_chained_bouten_like,
  flag: { short: '点', long: '圏点ルビ連続', title: 'ルビ形式連続の圏点(傍点)' }
},
narou_alpha_ruby_warn: {
  label: 'なろう英字ルビ警告',
  target: 'item',
  getFlags: has_narou_alpha_ruby_warn,
  flag: { short: '[英]', long: '[なろう英字]', title: 'なろうで自動ルビになる英字混在' }
},
narou_repetition_ruby_warn: {
  label: 'なろう々ルビ警告',
  target: 'item',
  getFlags: has_narou_repetition_ruby_warn,
  flag: { short: '[々]', long: '[なろう々]', title: 'なろうで自動ルビにならない々' }
},
narou_maru_zero_ruby_warn: {
  label: 'なろう〇ルビ警告',
  target: 'item',
  getFlags: has_narou_maru_zero_ruby_warn,
  flag: { short: '[〇]', long: '[なろう〇]', title: 'なろうで自動ルビにならない〇' }
},
pixiv_tag: {
  label: 'pixivタグ',
  target: 'item',
  getFlags: has_pixiv_tag,
  flag: { short: 'p', long: 'pixiv', title: 'pixivタグ' }
},
pixiv_like_tag: {
  label: 'pixiv系タグ',
  target: 'item',
  getFlags: has_pixiv_tag_like,
  flag: { short: 'P', long: 'pixiv-like', title: 'pixiv系タグ' }
},
html_ruby_tag: {
  label: 'HTML/rubyタグ',
  target: 'item',
  getFlags: has_html_ruby_tag,
  flag: { short: 'r', long: 'html-ruby', title: 'HTMLルビタグ' }
},
xhtml_tag: {
  label: 'HTML/XML系タグ',
  target: 'item',
  getFlags: has_html_tag_like,
  flag: { short: 'H', long: 'html-xml-tag', title: 'HTML/XML系タグ' }
},
maru_zero_warn: {
  label: '丸ゼロ警告',
  targets: ['title', 'catchphrase', 'synopsis', 'chapterTitle', 'item'],
  getFlags: has_maru_zero,
  flag: { short: '[丸]', long: '[丸ゼロ]', title: '漢数字付近の○(〇の誤用？)警告' }
},
url_http: {
  label: 'URL/http',
  targets: ['synopsis', 'item'],
  getFlags: has_url_http,
  flag: { short: 'U', long: 'URL', title: 'URL/http' }
},
dublue_wowo_warn: {
  label: 'をを警告',
  targets: ['title', 'catchphrase', 'synopsis', 'chapterTitle', 'item'],
  getFlags: has_wowo,
  flag: { short: '[を]', long: '[二重を]', title: 'をを警告' }
},
};

function registerBuiltInFlagPlugins() {
  let order = 100;
  for (const [id, def] of Object.entries(builtInFlagFunctions)) {
    if (!def.targets) {
      def.targets = [def.target];
    }
    registerFlagPlugin({
      id: id,
      label: def.label,
      message: def.message || '',
      getFlags: (def.getFlags ? ((text) => {
        if (def.getFlags(text)) {
          return [def.flag];
        }
        return [];
      }) : null),
      getFlagsItem: (def.getFlagsItem ? ((item) => {
        if (def.getFlagsItem(item)) {
          return [def.flag];
        }
        return [];
      }) : null),
      builtin: true,
      order: def.order ?? order,
      enabled: def.enabled !== false,
    });
    order += 100;
  }
}
registerBuiltInFlagPlugins();
}());

