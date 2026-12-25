// file: ixn_convert.js
// IXNエディタ
// 変換関数ビルドイン
// original author: syuribox
// License by CC0 (Public Domain)

"use strict";
(function (){
const builtInConvertFunctions = {
   half_to_full_alpha: {
    label: '半角アルファ → 全角',
    message: 'ABC/abc → ＡＢＣ/ａｂｃ',
    converter: (text) => text.replaceAll(/[A-Za-z]/g, ch => 
    String.fromCharCode(ch.charCodeAt(0) + 0xFEE0)
  )},
  half_to_full_number: {
    label: '半角数字 → 全角',
    message: '123 → １２３',
    converter: (text) => text.replaceAll(/[0-9]/g, ch => 
    String.fromCharCode(ch.charCodeAt(0) + 0xFEE0)
  )},
  half_to_full_ascii: {
    label: '半角ASCII → 全角',
    message: 'ABcd12!?() → ＡＢｃｄ！？（）',
    converter: (text) => text.replaceAll(/[!-~]/g, ch => 
    String.fromCharCode(ch.charCodeAt(0) + 0xFEE0)
  )},
  half_to_full_ascii_ex: {
    label: '半角ASCII一部 → 全角',
    message: 'ABcd12 → ＡＢｃｄ１２',
    converter: (text) => text.replaceAll(/[A-Za-z0-9]/g, ch => 
    String.fromCharCode(ch.charCodeAt(0) + 0xFEE0)
  )},
  half_to_full_kana: {
    label: '半角カナ → 全角',
    message: 'ｱｲｳｬｭｮｶﾞﾊﾟ → アイウャュョガパ',
    converter: (text) => {
      // 半角カナ → 全角カナ変換テーブル
      const kanaMap = {
        'ｦ': 'ヲ', 'ｧ': 'ァ', 'ｨ': 'ィ', 'ｩ': 'ゥ', 'ｪ': 'ェ', 'ｫ': 'ォ',
        'ｬ': 'ャ', 'ｭ': 'ュ', 'ｮ': 'ョ', 'ｯ': 'ッ', 'ｰ': 'ー',
        'ｱ': 'ア', 'ｲ': 'イ', 'ｳ': 'ウ', 'ｴ': 'エ', 'ｵ': 'オ',
        'ｶ': 'カ', 'ｷ': 'キ', 'ｸ': 'ク', 'ｹ': 'ケ', 'ｺ': 'コ',
        'ｻ': 'サ', 'ｼ': 'シ', 'ｽ': 'ス', 'ｾ': 'セ', 'ｿ': 'ソ',
        'ﾀ': 'タ', 'ﾁ': 'チ', 'ﾂ': 'ツ', 'ﾃ': 'テ', 'ﾄ': 'ト',
        'ﾅ': 'ナ', 'ﾆ': 'ニ', 'ﾇ': 'ヌ', 'ﾈ': 'ネ', 'ﾉ': 'ノ',
        'ﾊ': 'ハ', 'ﾋ': 'ヒ', 'ﾌ': 'フ', 'ﾍ': 'ヘ', 'ﾎ': 'ホ',
        'ﾏ': 'マ', 'ﾐ': 'ミ', 'ﾑ': 'ム', 'ﾒ': 'メ', 'ﾓ': 'モ',
        'ﾔ': 'ヤ', 'ﾕ': 'ユ', 'ﾖ': 'ヨ',
        'ﾗ': 'ラ', 'ﾘ': 'リ', 'ﾙ': 'ル', 'ﾚ': 'レ', 'ﾛ': 'ロ',
        'ﾜ': 'ワ', 'ﾝ': 'ン',
        'ﾞ': '゛', 'ﾟ': '゜'  // 濁点・半濁点（後処理で合成）
      };
      // まず単純置換
      let result = text.replaceAll(/[\uFF61-\uFF9F]/g, ch => kanaMap[ch] || ch);
      // 濁点・半濁点の合成（カ゛→ガ など）
      result = result
        .replaceAll(/([カキクケコサシスセソタチツテトハヒフヘホ])゛/g, (m, base) => {
          const dakuon = {
            'カ':'ガ','キ':'ギ','ク':'グ','ケ':'ゲ','コ':'ゴ',
            'サ':'ザ','シ':'ジ','ス':'ズ','セ':'ゼ','ソ':'ゾ',
            'タ':'ダ','チ':'ヂ','ツ':'ヅ','テ':'デ','ト':'ド',
            'ハ':'バ','ヒ':'ビ','フ':'ブ','ヘ':'ベ','ホ':'ボ'
          };
          return dakuon[base] || m;
        })
        .replaceAll(/([ハヒフヘホ])゜/g, (m, base) => {
          const handakuon = {
            'ハ':'パ','ヒ':'ピ','フ':'プ','ヘ':'ペ','ホ':'ポ'
          };
          return handakuon[base] || m;
        });
      return result;
    }
  },
  full_to_half_alpha: {
    label: '全角アルファ → 半角',
    message: 'ＡＢＣ/ａｂｃ → ABC/abc',
    converter: (text) => text.replaceAll(/[Ａ-Ｚａ-ｚ]/g, ch => 
    String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)
  )},
  full_to_half_number: {
    label: '全角数字 → 半角',
    message: '１２３ → 123',
    converter: (text) => text.replaceAll(/[０-９]/g, ch => 
    String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)
  )},
  full_to_half_ascii: {
    label: '全角ASCII → 半角',
    message: 'ＡＢｃｄ１２！？（） → ABcd12!?()',
    converter: (text) => text.replaceAll(/[！-～]/g, ch => 
    String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)
  )},
  full_to_half_ascii_ex: {
    label: '全角ASCII一部 → 半角',
    message: 'ＡＢｃｄ１２ → ABcd12',
    converter: (text) => text.replaceAll(/[Ａ-Ｚａ-ｚ０-９]/g, ch => 
    String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)
  )},
  full_to_half_kana: {
    label: '全角カナ → 半角',
    message: 'アイウャュョガパ → ｱｲｳｬｭｮｶﾞﾊﾟ',
    converter: (text) => {
      const kanaMap = {
        'ヲ': 'ｦ', 'ァ': 'ｧ', 'ィ': 'ｨ', 'ゥ': 'ｩ', 'ェ': 'ｪ', 'ォ': 'ｫ',
        'ャ': 'ｬ', 'ュ': 'ｭ', 'ョ': 'ｮ', 'ッ': 'ｯ', 'ー': 'ｰ',
        'ア': 'ｱ', 'イ': 'ｲ', 'ウ': 'ｳ', 'エ': 'ｴ', 'オ': 'ｵ',
        'カ': 'ｶ', 'キ': 'ｷ', 'ク': 'ｸ', 'ケ': 'ｹ', 'コ': 'ｺ',
        'サ': 'ｻ', 'シ': 'ｼ', 'ス': 'ｽ', 'セ': 'ｾ', 'ソ': 'ｿ',
        'タ': 'ﾀ', 'チ': 'ﾁ', 'ツ': 'ﾂ', 'テ': 'ﾃ', 'ト': 'ﾄ',
        'ナ': 'ﾅ', 'ニ': 'ﾆ', 'ヌ': 'ﾇ', 'ネ': 'ﾈ', 'ノ': 'ﾉ',
        'ハ': 'ﾊ', 'ヒ': 'ﾋ', 'フ': 'ﾌ', 'ヘ': 'ﾍ', 'ホ': 'ﾎ',
        'マ': 'ﾏ', 'ミ': 'ﾐ', 'ム': 'ﾑ', 'メ': 'ﾒ', 'モ': 'ﾓ',
        'ヤ': 'ﾔ', 'ユ': 'ﾕ', 'ヨ': 'ﾖ',
        'ラ': 'ﾗ', 'リ': 'ﾘ', 'ル': 'ﾙ', 'レ': 'ﾚ', 'ロ': 'ﾛ',
        'ワ': 'ﾜ', 'ン': 'ﾝ',
        // 合成済み濁音・半濁音
        'ガ': 'ｶﾞ', 'ギ': 'ｷﾞ', 'グ': 'ｸﾞ', 'ゲ': 'ｹﾞ', 'ゴ': 'ｺﾞ',
        'ザ': 'ｻﾞ', 'ジ': 'ｼﾞ', 'ズ': 'ｽﾞ', 'ゼ': 'ｾﾞ', 'ゾ': 'ｿﾞ',
        'ダ': 'ﾀﾞ', 'ヂ': 'ﾁﾞ', 'ヅ': 'ﾂﾞ', 'デ': 'ﾃﾞ', 'ド': 'ﾄﾞ',
        'バ': 'ﾊﾞ', 'ビ': 'ﾋﾞ', 'ブ': 'ﾌﾞ', 'ベ': 'ﾍﾞ', 'ボ': 'ﾎﾞ',
        'パ': 'ﾊﾟ', 'ピ': 'ﾋﾟ', 'プ': 'ﾌﾟ', 'ペ': 'ﾍﾟ', 'ポ': 'ﾎﾟ',
        // 濁点・半濁点（通常＋結合用）
        '゛': 'ﾞ', '゜': 'ﾟ',
        '\u3099': 'ﾞ',  // 結合用濁点
        '\u309A': 'ﾟ'   // 結合用半濁点
      };
      return text.replaceAll(/[ァ-ヶー゛゜\u3099\u309A]/g, ch => kanaMap[ch] || ch);
    }
  },
  bouten_to_ruby_substitute: {
    label: '傍点 → ルビ代用',
    message: '《《傍点》》 → |傍《・》|点《・》',
    converter: (text) => {
      return text.replaceAll(/《《([^》\n]+)》》/g, (match, content) => {
        // 1文字ずつ |字《・》 形式にする
        return [...content].map(ch => `|${ch}《・》`).join('');
      });
    }
  },
  ruby_substitute_to_bouten: {
    label: 'ルビ代用 → 傍点',
    message: '|傍《・》|点《・》 / |傍点《・・》 → 《《傍点》》',
    converter: (text) => {
      // 1. 連続する1文字ルビ（2つ以上）をまとめる
      //    例: |傍《・》|点《・》 / 傍《・》点《・》
      text = text.replaceAll(
        /(?:[|｜]?([^\n|｜《》])《・》)+/g,
        (match) => {
          const chars = [...match.matchAll(/[|｜]?([^\n|｜《》])《・》/g)].map(m => m[1]);
          if (chars.length < 2) return match;
          return `《《${chars.join('')}》》`;
        }
      );
      // 2. 《・・・・・》 タイプ（複数ドットの一括ルビ）を変換
      //    例: |傍点《・・》 / 傍点《・・・》
      text = text.replaceAll(
        /[|｜]?([^\n|｜《》]{1,200})《(・{2,200})》/g,
        (match, base, dots) => {
          const baseLen = [...base].length;
          // ドット数と文字数がおおむね一致する場合のみ
          if (Math.abs(dots.length - baseLen) > 2) return match;
          return `《《${base}》》`;
        }
      );
      return text;
    }
  },
  pixiv_ruby_to_standard: {
    label: 'pixivルビ → 標準ルビ',
    message: '[[rb:漢字>かんじ]] → |漢字《かんじ》',
    converter: (text) => {
      return text.replaceAll(
        /\[\[rb:([^>\]\n]+?)(?:\s*>\s*)([^\]\n]+?)\]\]/g,
        (match, base, ruby) => `|${base.trim()}《${ruby.trim()}》`
      );
    }
  },
  pixiv_bouten_to_standard: {
    label: 'pixiv傍点 → 標準傍点',
    message: '[[emphasismark:テキスト]] → 《《テキスト》》',
    converter: (text) => {
      return text.replaceAll(
        /\[\[emphasismark:([^\]\n]+?)\]\]/g,
        (match, content) => `《《${content.trim()}》》`
      );
    }
  },
  alphapolis_ruby_to_standard: {
    label: 'アルファルビ → 標準ルビ',
    message: '#漢字__かんじ# → |漢字《かんじ》',
    converter: (text) => {
      // #親文字__ルビ# および #親文字__ルビ__# 形式
      return text.replaceAll(
        /#([^_#\n]{1,200}?)__([^_#\n]{1,200}?)(?:__)?#/g,
        (match, base, ruby) => `|${base}《${ruby}》`
      );
    }
  },
  html_ruby_to_standard: {
    label: 'HTMLルビ → 標準ルビ',
    message: '<ruby>漢字<rt>かんじ</rt></ruby> → |漢字《かんじ》',
    converter: (text) => {
      // <ruby ...> ... <rt ...> ... </rt> ... </ruby> を変換
      // 属性付きタグ（半角文字含む）に対応。rpタグは無視。
      return text.replaceAll(
        /<ruby[^>]*>\s*([\s\S]*?)\s*<rt[^>]*>\s*([\s\S]*?)\s*<\/rt>\s*(?:<rp[^>]*>[\s\S]*?<\/rp>\s*)?<\/ruby>/gi,
        (match, base, ruby) => {
          // タグを除去してテキストだけ抽出
          const cleanBase = base.replace(/<[^>]+>/g, '').trim();
          const cleanRuby = ruby.replace(/<[^>]+>/g, '').trim();
          if (!cleanBase || !cleanRuby) return match;
          return `|${cleanBase}《${cleanRuby}》`;
        }
      );
    }
  },
};
function registerBuiltInConvertPlugins() {
  let order = 100;
  for (const [id, def] of Object.entries(builtInConvertFunctions)) {
    registerConvertPlugin({
      id: id,
      label: def.label,
      message: def.message || '',
      converter: def.converter,
      builtin: true,
      order: def.order ?? order,
      enabled: def.enabled !== false,
    });
    order += 100;
  }
}
registerBuiltInConvertPlugins();
}());
