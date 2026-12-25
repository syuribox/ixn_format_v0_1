// サクラエディタv2 系列　IXN形式アウトライン用プラグイン
// ver0.1: 2026-12-16 syuribox License CC0
// 
// 共通設定「プラグイン」で
// オプションは共通設定「プラグイン」から実行できます。
//
// 手動ではサクラエディタのsakura.iniがあるフォルダに
// pluginsフォルダを作り、その中にixnフォルダを作って
// plugin.def ixn_outline.js を置いてください。

(function() {
  var head = "【■IX小説フォーマットver";
  var outline_normal = function() {
    Outline.SetTitle("IXN形式(簡易tree)");
    Outline.SetListType(100);
    var lineCount = Editor.GetLineCount(0);
    for (var index = 1; index <= lineCount; index++) {
      var line = Editor.GetLineStr(index).replace(/(\r\n)+$/, "");
      if (line === "【■タイトル】") {
        index++;
        if (lineCount < index) { return; }
        var title = Editor.GetLineStr(index).replace(/(\r\n)+$/, "");
        Outline.AddFuncInfo2(index, 1, title, 0);
      } else if (line === "【■話タイトル】") {
        index++;
        if (lineCount < index) { return; }
        var title = Editor.GetLineStr(index).replace(/(\r\n)+$/, "");
        Outline.AddFuncInfo2(index, 1, title, 1);
      }
    }
  }
  var outline_tree = function() {
    Outline.SetTitle("IXN形式(tree)");
    Outline.SetListType(100);
    var lineCount = Editor.GetLineCount(0);
    var depth = 1;
    for (var index = 1; index <= lineCount; index++) {
      var line = Editor.GetLineStr(index).replace(/(\r\n)+$/, "");
      if (line === "【■タイトル】") {
        index++;
        if (lineCount < index) { return; }
        var title = Editor.GetLineStr(index).replace(/(\r\n)+$/, "");
        Outline.AddFuncInfo2(index, 1, title, 0);
      } else if (line === "【■章タイトル】") {
        index++;
        if (lineCount < index) { return; }
        var title = Editor.GetLineStr(index).replace(/(\r\n)+$/, "");
        Outline.AddFuncInfo2(index, 1, title, 1);
        depth = 2;
      } else if (line === "【■話タイトル】") {
        index++;
        if (lineCount < index) { return; }
        var title = Editor.GetLineStr(index).replace(/(\r\n)+$/, "");
        Outline.AddFuncInfo2(index, 1, title, depth);
      }
    }
  }
  var outline_list = function() {
    Outline.SetTitle("IXN形式(list)");
    Outline.SetListType(200);
    var lineCount = Editor.GetLineCount(0);
    for (var index = 1; index <= lineCount; index++) {
      var line = Editor.GetLineStr(index).replace(/(\r\n)+$/, "");
      if (line === "【■話タイトル】") {
        index++;
        if (lineCount < index) { return; }
        var title = Editor.GetLineStr(index).replace(/(\r\n)+$/, "");
        Outline.AddFuncInfo2(index, 1, title, 0);
      }
    }
  }

  var lineCount = Editor.GetLineCount(0);
  if (0 < lineCount) {
    var line = Editor.GetLineStr(1);
    if (line.substr(0, head.length) != head) {
      Outline.AddFuncInfo2(1, 1, "IXN形式ではないようです", 1);
      return;
    }
  }
  var mode = Plugin.GetOption("Option", "OutlineType");
  if (mode == "") {
    mode = InputBox("初回のみ指定：1=簡易tree　2=章話tree　3=list", "1", 1);
    if (mode === "1" || mode === "2" || mode === "3") {
      Plugin.SetOption("Option", "OutlineType", mode);
    } else {
      // キャンセル or 不明値は今回のみ値を仮設定して続行
      mode = "1";
    }
  }
  if (mode === "1") {
    outline_normal();
  } else if (mode === "2") {
    outline_tree();
  } else if (mode === "3") {
    outline_list();
  } else {
    ErrorMsg("mode error : " + mode);
  }
})();
