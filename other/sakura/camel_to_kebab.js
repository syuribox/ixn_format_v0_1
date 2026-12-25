// サクラエディタマクロ
// 選択文字列を camelCase / snake_case / PascalCase → kebab-case に変換して挿入
var sel = Editor.GetSelectedString(0);
if (!sel) {
} else {
  var result = sel.replace(/[A-Za-z_][A-Za-z0-9_\-]*/g, function(word) {
    // すでに kebab-case ならそのまま（小文字化）
    if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(word)) {
      return word.toLowerCase();
    }
    // アンダースコアをハイフンに
    word = word.replace(/_/g, '-');
    // camelCase / PascalCase を kebab-case に
    var s = word.replace(/([a-z0-9])([A-Z])/g, '$1-$2')
                .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2');
    return s.toLowerCase();
  });
  Editor.InsText(result);
}
