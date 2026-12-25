// file:ixne_plugin_textlist_hirakata_gousei.js
// IXNエディタ
// 合成用ひらがな・カタカナ合成済み変換プラグイン
// 2026-12-20 : ver0.1 初版　License CC0
"use strict";
(function() {
  registerTextListPlugin({
    textList:`
#id:textlist_conv_gousei_dakuten
#type:replaceList
#label:合成濁点・半濁点正規化
#message:ひらがな・カタカナに付いた合成用濁点(゙)・半濁点(゚)を、可能な限り合成済みの文字に変換します

# ひらがな 濁点
が	が
ぎ	ぎ
ぐ	ぐ
げ	げ
ご	ご
ざ	ざ
じ	じ
ず	ず
ぜ	ぜ
ぞ	ぞ
だ	だ
ぢ	ぢ
づ	づ
で	で
ど	ど
ば	ば
び	び
ぶ	ぶ
べ	べ
ぼ	ぼ
ゔ	ゔ

# ひらがな 半濁点
ぱ	ぱ
ぴ	ぴ
ぷ	ぷ
ぺ	ぺ
ぽ	ぽ

# カタカナ 濁点
ガ	ガ
ギ	ギ
グ	グ
ゲ	ゲ
ゴ	ゴ
ザ	ザ
ジ	ジ
ズ	ズ
ゼ	ゼ
ゾ	ゾ
ダ	ダ
ヂ	ヂ
ヅ	ヅ
デ	デ
ド	ド
バ	バ
ビ	ビ
ブ	ブ
ベ	ベ
ボ	ボ
ヴ	ヴ
ヷ	ヷ
ヸ	ヸ
ヹ	ヹ
ヺ	ヺ

# カタカナ 半濁点
パ	パ
ピ	ピ
プ	プ
ペ	ペ
ポ	ポ
`});
})();
