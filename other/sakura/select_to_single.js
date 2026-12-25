// サクラエディタマクロ
// 選択文字列を " → ' に変換して挿入
var sel = Editor.GetSelectedString(0);
if (!sel) {
} else {
  var result = sel.replace(/"/g, "'");
  Editor.InsText(result);
}
