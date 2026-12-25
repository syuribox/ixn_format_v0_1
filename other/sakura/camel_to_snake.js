// 選択文字列を camelCase / kebab-case → snake_case に変換して挿入
var sel = Editor.GetSelectedString(0);
if (!sel) {
  Editor.InsText("");
} else {
  var result = sel.replace(/[A-Za-z_][A-Za-z0-9_\-]*/g, function(word) {
    // ハイフンをアンダースコアに
    word = word.replace(/-/g, '_');
    // すでに snake_case なら小文字化だけ
    if (word.indexOf('_') >= 0 || !/[A-Z]/.test(word)) {
      return word.toLowerCase();
    }
    // camelCase / PascalCase → snake_case
    var s = word.replace(/([a-z0-9])([A-Z])/g, '$1_$2')
                .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2');
    return s.toLowerCase();
  });
  Editor.InsText(result);
}
