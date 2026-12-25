// サクラエディタマクロ
// 2026-12-16 : ver0.1 初版　License CC0
// IXN形式の本文の文字数をカウント
// 【■本文】を抽出し、空白ルビなどを除いた文字数を数えます
(function() {
  var head = "【■IX小説フォーマットver";
  var lineCount = Editor.GetLineCount(0);
  if (0 < lineCount) {
    var line = Editor.GetLineStr(1);
    if (line.substr(0, head.length) != head) {
      Editor.InfMsg("IXN形式文字数カウンター マクロ", "IXN形式ではないようです");
      return;
    }
  }
  var mainTitle = "";
  var lineCount = Editor.GetLineCount(0);
  var data = [];
  var count = 0;
  var count2 = 0;
  var match = false;
  var current = null;
  for (var index = 1; index <= lineCount; index++) {
    var line2 = Editor.GetLineStr(index);
    var line =  line2.replace(/([\r\n])+$/, "");
    if (line === "【■タイトル】") {
      index++;
      if (lineCount < index) { return; }
      mainTitle = Editor.GetLineStr(index).replace(/([\r\n])+$/, "");
    } else if (line === "【■話タイトル】") {
      index++;
      if (lineCount < index) { return; }
      var title = Editor.GetLineStr(index).replace(/([\r\n])+$/, "");
      current = {title:title, count:0, count2:0};
      data.push(current);
    } else if (line === "【■本文】") {
      match = true;
    } else if (line.match("^【■.+】$")) {
      if (current) {
        current = null;
      }
      match = false;
    } else {
      if (current && match) {
        current.count += (line.replace(/[ 　\t\r\n]+/g, "")
          .replace(/《《(.+?)》》/g, "$1")
          .replace(/[|｜]([^|｜《]{1,50})《[^《》]+》/g, "$1")
          .replace(/《[^《》]+》/g, "")
          .length
        );
        current.count2 += line.length;
      }
    }
  }
  var out = "";
  out += mainTitle + "\r\n";
  var all = 0;
  var all2 = 0;
  for (var i = 0; i < data.length; i++) {
    out += "" +
      ("00" + (i + 1)).slice(-3) + " " +
      ("______" + data[i].count).replace(/(\d)(\d\d\d)$/, "$1,$2").slice(-6) +
      "　" + data[i].title + "\r\n";
      all += data[i].count;
      all2 += data[i].count2;
  }
  var strAll = all.toString(10).replace(/(\d)(\d\d\d)$/, "$1,$2");
  out += "合計1：" + strAll + "(空白なし)\n";
  var strAll2 = all2.toString(10).replace(/(\d)(\d\d\d)$/, "$1,$2");
  out += "合計2：" + strAll2 + "(空白含む)\r\n";
  var avg = all / data.length;
  var strAvg = avg.toString(10).replace(/(\d)(\d\d\d)$/, "$1,$2");
  out += "平均：" + strAvg + "\r\n";

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }
  function pad3(n) {
    return (n < 100 ? (n < 10 ? "00" : "0") : "") + n;
  }
  function toLocalISOString(d) {
    return (
      d.getFullYear() + "-" +
      pad2(d.getMonth() + 1) + "-" +
      pad2(d.getDate()) + "T" +
      pad2(d.getHours()) + ":" +
      pad2(d.getMinutes()) + ":" +
      pad2(d.getSeconds())
    );
  }
  var iso = toLocalISOString(new Date());
  out += iso + "\r\n\r\n";
  // Editor.InfoMsg(out);
  Editor.TraceOut(out, 2);
})();
