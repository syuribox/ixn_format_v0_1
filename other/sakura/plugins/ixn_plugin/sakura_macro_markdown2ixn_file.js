// Markdown/IXN形式ver0.1 変換マクロ（サクラエディタ JScript）
// 2026-12-12 : ver0.1 初版　License CC0
// 1行目: 仮タイトル
// # タイトル　(1行目でも可)
// 2行目～最初の話/章タイトル直前: あらすじ
// あらすじ
// ## 行頭 = 章タイトル
// ### 行頭 = 話タイトル
// 「予約投稿：毎日1回：YYYY-MM-DDTHH:MM」行があれば各話に1日ずつ予約を設定
// 「予約投稿：毎週1回：YYYY-MM-DDTHH:MM」行があれば各話に毎週1回ずつ予約を設定
(function() {
  var nLines = Editor.GetLineCount(0);
  if (nLines < 1) {
    Editor.TraceOut("ファイルが空です", 2);
    return;
  }

  var lines = [];
  var i;
  for (i = 1; i <= nLines; i++) {
    var raw = Editor.GetLineStr(i);
    var line = raw.replace(/\r\n$/, "").replace(/\n$/, "").replace(/\r$/, "");
    line = line.replace(/^【■(.+?)】$/, "\\【■$1】")
    lines.push(line);
  }

  var title = lines[0];
  var synopsis = "";
  var catchphrase = "";
  var tags = "";
  var reserveStart = "";
  var episodes = [];
  var currentEpisode = null;
  var currentChapter = "";
  var inPreamble = true;
  var reserveMode = "";   // "daily" or "weekly"

  for (i = 1; i < lines.length; i++) {
    var line = lines[i];
    var firstChar2 = line.substr(0, 2);
    if (firstChar2 == "# ") {
      title = line.substr(2);
    }
  }
  for (; i < lines.length; i++) {
    var line = lines[i];
    var firstChar2 = line.substr(0, 3);
    var firstChar3 = line.substr(0, 4);

    if (firstChar2 == "## ") {
      inPreamble = false;
      if (currentEpisode != null) {
        currentEpisode.body = currentEpisode.body.replace(/(\r\n)+$/, "");
        episodes.push(currentEpisode);
        currentEpisode = null;
      }
      currentChapter = line.substring(3).replace(/^\s+/, "");
    } else if (firstChar3 == "### ") {
      inPreamble = false;
      if (currentEpisode != null) {
        currentEpisode.body = currentEpisode.body.replace(/(\r\n)+$/, "");
        episodes.push(currentEpisode);
      }
      var epTitle = line.substring(2).replace(/^\s+/, "");
      currentEpisode = { title: epTitle, body: "", chapter: currentChapter, reserve: "" };
      currentChapter = "";
    } else if (inPreamble) {
      var trimLine = line.replace(/^\s+/, "");
      if (trimLine.indexOf("キャッチコピー：") == 0) {
        catchphrase = trimLine.substring("キャッチコピー：".length).replace(/^\s+/, "");
      } else if (trimLine.indexOf("タグ：") == 0) {
        tags = trimLine.substring("タグ：".length).replace(/^\s+/, "");
        tags = tags.replace(/　/g, " ").replace(/\t/g, " ").replace(/ +/g, " ").replace(/^\s+|\s+$/g, "");
      } else if (trimLine.indexOf("予約投稿：毎日1回：") == 0) {
        reserveStart = trimLine.substring("予約投稿：毎日1回：".length).replace(/^\s+|\s+$/g, "");
        reserveMode = "daily";
      } else if (trimLine.indexOf("予約投稿：毎週1回：") == 0) {
        reserveStart = trimLine.substring("予約投稿：毎週1回：".length).replace(/^\s+|\s+$/g, "");
        reserveMode = "weekly";
      } else {
        if (synopsis != "") synopsis += "\r\n";
        synopsis += line;
      }
    } else {
      if (currentEpisode != null) {
        if (currentEpisode.body != "") currentEpisode.body += "\r\n";
        currentEpisode.body += line;
      }
    }
  }
  if (currentEpisode != null) {
    currentEpisode.body = currentEpisode.body.replace(/(\r\n)+$/, "");
    episodes.push(currentEpisode);
  }

  synopsis = synopsis.replace(/(\r\n)+$/, "").replace(/\s+$/, "");

  // 予約日時処理（形式チェック付き）
  if (reserveStart != "" && episodes.length > 0) {
    var parts = reserveStart.split("T");
    if (parts.length != 2) {
      Editor.ErrorMsg("日付形式がおかしいです: " + reserveStart);
      return;
    }
    var dateParts = parts[0].split("-");
    var timeParts = parts[1].split(":");
    if (dateParts.length != 3 || timeParts.length < 2) {
      Editor.ErrorMsg("日付形式がおかしいです: " + reserveStart);
      return;
    }

    var y = parseInt(dateParts[0], 10);
    var m = parseInt(dateParts[1], 10);
    var d = parseInt(dateParts[2], 10);
    var hh = timeParts[0];
    var mm = timeParts[1];

    if (isNaN(y) || isNaN(m) || isNaN(d) || m < 1 || m > 12 || d < 1 || d > 31) {
      Editor.ErrorMsg("日付形式がおかしいです: " + reserveStart);
      return;
    }
    if (hh.length == 1) hh = "0" + hh;
    if (mm.length == 1) mm = "0" + mm;

    for (i = 0; i < episodes.length; i++) {
      var padM = (m < 10 ? "0" : "") + m;
      var padD = (d < 10 ? "0" : "") + d;
      episodes[i].reserve = y + "-" + padM + "-" + padD + "T" + hh + ":" + mm;

      // 翌日へ（または7日後へ）
      var addDays = (reserveMode == "weekly") ? 7 : 1;
      d += addDays;
      var daysInMonth = 31;
      if (m == 4 || m == 6 || m == 9 || m == 11) daysInMonth = 30;
      else if (m == 2) {
        var leap = (y % 4 == 0 && (y % 100 != 0 || y % 400 == 0));
        daysInMonth = leap ? 29 : 28;
      }
      if (d > daysInMonth) {
        d = 1;
        m++;
        if (m > 12) {
          m = 1;
          y++;
        }
      }
    }
  }

  // 出力構築
  var output = "";
  output += "【■IX小説フォーマットver0.1】\r\n";
  output += "【■タイトル】\r\n" + title + "\r\n";

  if (catchphrase != "") {
    output += "【■キャッチコピー】\r\n" + catchphrase + "\r\n";
  }
  if (synopsis != "") {
    output += "【■あらすじ】\r\n" + synopsis + "\r\n";
  }
  if (tags != "") {
    output += "【■タグ】\r\n" + tags + "\r\n";
  }

  var lastChapter = "";
  for (i = 0; i < episodes.length; i++) {
    var ep = episodes[i];
    if (ep.chapter != "" && ep.chapter != lastChapter) {
      output += "【■章タイトル】\r\n" + ep.chapter + "\r\n";
      lastChapter = ep.chapter;
    }
    output += "【■話タイトル】\r\n" + ep.title + "\r\n";
    if (ep.reserve != "") {
      output += "【■予約投稿】\r\n" + ep.reserve + "\r\n";
    }
    output += "【■本文】\r\n" + ep.body + "\r\n";
  }
  output += "【■X-output-tool】\r\nsakura_macro_markdown2ixn_out.js/0.1\r\n";

  var ret = OkCancelBox("一時的にファイル内容をIXN形式に置き換えて戻します。\n(Redo/Undoを使用します)\nよろしいですか？");
  if (ret != 0x1) {
    // box cancel
    return;
  }
  var fileName = Editor.ExpandParameter("$F");
  if (fileName == "(無題)") {
    var date = new Date();
    fileName = "無題" + date,getFullYear() + "-" +
      ("0" +(date.getMonth() + 1)).substr(-2) + 
      ("0" +(date.getDate()).substr(-2) +
      "_ixn.txt";
  } else {
    if (/\.txt$/.exec(fileName)){
      fileName.replace(/\.txt/, "_ixn.txt");
    } else {
      fileName.replace(/\.[a-zA-Z0-9_]+$/, "_ixn.txt");
    }
  }
  fileName = Editor.FileSaveDialog(fileName);
  if ("" == fileName) {
    // dlg cancel
    return;
  }
  Editor.SelectAll(0);
  Editor.InsText(output);
  Editor.PutFile(fileName);
  Editor.Undo(0);
  return;
})();
