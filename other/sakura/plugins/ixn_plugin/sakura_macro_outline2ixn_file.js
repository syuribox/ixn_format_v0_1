// IXN形式ver0.1 変換マクロ（サクラエディタ JScript）
// 2026-12-12 : ver0.1 初版　License CC0
// 1行目: タイトル
// 2行目～最初の話/章タイトル直前: あらすじ
// 「予約投稿：毎日1回：YYYY-MM-DDTHH:MM」行があれば各話に1日ずつ予約を設定
// 「予約投稿：毎週1回：YYYY-MM-DDTHH:MM」行があれば各話に毎週1回ずつ予約を設定
// 「完結設定：完結」最後の予約の日時の直後に完結の文字を入れる
// ◆行頭 = 章タイトル(オプション)
// ■行頭 = 話タイトル
// 予約投稿：YYYY-MM-DDTHH:MM(オプション)
// 【前書き】　本文上部に記載(オプション)
// 【本文】　本文開始に記載(前書きあるとき)
// 【後書き】　本文下部に記載(オプション)
// ■NOT_INCLUDE　このタイトルの話は取りこみません
(function() {
  var MARK_CHAPTER = "◆";
  var MARK_EPISODE = "■";
  var MARK_RESERVE = "予約投稿："; // 各話側の予約
  var MARK_MAE = "【前書き】";
  var MARK_HONBUN = "【本文】";
  var MARK_ATO = "【後書き】";

  var MODE_TITLE = 1;
  var MODE_SYNOPSIS = 2;
  var MODE_CHAPTER = 3;
  var MODE_EPISODE = 4;
  var MODE_MAE = 5;
  var MODE_HONBUN = 6;
  var MODE_ATO = 7;

  var nLines = Editor.GetLineCount(0);
  if (nLines < 1) {
    Editor.InfoMsg("ファイルが空です");
    return;
  }
  var customMarks = Editor.InputBox("タイトル　章　各話　の記号を指定してください。\n(全角スペース区切り)",
    "(なし)　" + MARK_CHAPTER + "　" +  MARK_EPISODE, 255);
  var markAll = customMarks.split("　");
  var markTitle = markAll[0] === "(なし)" ? "" : markAll[0];
  var markChapter = markAll[1];
  var markEpisode = markAll[2];

  if(markChapter === markEpisode){
     Editor.WarnMsg("章と各話の記号が同一です。");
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
  if(title.indexOf(markTitle) === 0){
     // #タイトル　みたいになってる#を取り除く
     title.substr(markTitle.length);
  }
  var synopsis = "";
  var catchphrase = "";
  var tags = "";
  var reserveStart = "";
  var episodes = [];
  var currentEpisode = null;
  var currentChapter = "";
  var inPreamble = true;
  var reserveMode = "";   // "daily" or "weekly"
  var isAfterMode = false;
  var lastEnd = false;
  var mode = MODE_TITLE;
  if(markChapter.length < markEpisode.length){
    // ■第1章
    // ■■第一話
    // or
    // ■■第1章
    // ■第一話
    // こういうので、指定ヘッダの長いほうを先に見る
    isAfterMode = true;
  }
  for (i = 1; i < lines.length; i++) {
    var line = lines[i];
    var firstChar1 = line.substr(0, markChapter.length);
    var firstChar2 = line.substr(0, markEpisode.length);

    var fnChapter = function(){
      inPreamble = false;
      if (currentEpisode != null) {
        if (currentEpisode.title !== "NOT_INCLUDE") {
          currentEpisode.body = currentEpisode.body.replace(/(\r\n)+$/, "");
          episodes.push(currentEpisode);
        }
        currentEpisode = null;
      }
      currentChapter = line.substring(1).replace(/^\s+/, "");
    }
    if (!isAfterMode && firstChar1 == markChapter) {
      fnChapter();
    } else if (firstChar2 == markEpisode) {
      inPreamble = false;
      if (currentEpisode != null) {
        if (currentEpisode.title !== "NOT_INCLUDE") {
          currentEpisode.body = currentEpisode.body.replace(/(\r\n)+$/, "");
          episodes.push(currentEpisode);
        }
      }
      var epTitle = line.substring(1).replace(/^\s+/, "");
      currentEpisode = { title: epTitle, body: "", chapter: currentChapter, reserve: "", preface: "", afterword: "" };
      currentChapter = "";
      mode = MODE_EPISODE;
    } else if(isAfterMode && firstChar1 == markChapter) {
      fnChapter();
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
      } else if(trimLine == "完結設定：完結") {
        lastEnd = true;
      } else {
        if (synopsis != "") synopsis += "\r\n";
        synopsis += line;
      }
    } else {
      if (currentEpisode != null) {
        if (mode == MODE_EPISODE){
          if (line.substr(0, MARK_RESERVE.length) == MARK_RESERVE) {
            var r = line.substr(MARK_RESERVE.length);
            currentEpisode.reserve = r;
          } else if (line == MARK_MAE) {
            mode = MODE_MAE;
          } else {
            //  ■　→　次の行から本文
            if (currentEpisode.body !== "") {
              mode = MODE_HONBUN;
              currentEpisode.body += "\r\n";
            }
            currentEpisode.body += line;
          }
        } else if (mode == MODE_MAE) {
          if (line == MARK_HONBUN) {
            mode = MODE_HONBUN;
          } else if (line == MARK_ATO) {
            mode = MODE_ATO;
            currentEpisode.ato = "";
          } else {
            if (currentEpisode.preface !== ""){
              currentEpisode.preface += "\r\n";
              currentEpisode.preface += line;
            } else {
              currentEpisode.preface += line;
            }
          }
        } else if (mode == MODE_HONBUN) {
          if (line == MARK_ATO) {
            mode = MODE_ATO;
          } else {
            if (currentEpisode.body !== "") {
              currentEpisode.body += "\r\n";
            }
            currentEpisode.body += line;
          }
        } else if (mode == MODE_ATO) {
          if (currentEpisode.afterword !== "") {
            currentEpisode.afterword += "\r\n";
          }
          currentEpisode.afterword += line;
        }
      } else {
        Editor.InfoMsg("currentEpisode == null");
        return;
      }
    }
  }
  if (currentEpisode != null) {
    if (currentEpisode.title !== "NOT_INCLUDE") {
      currentEpisode.body = currentEpisode.body.replace(/(\r\n)+$/, "");
      episodes.push(currentEpisode);
    }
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
      var r = y + "-" + padM + "-" + padD + "T" + hh + ":" + mm;
      if (i === episodes.length - 1) {
        if(lastEnd){
          r += "完結";
        }
      }
      if (episodes[i].reserve) {
        if (episodes[i].reserve !== r) {
          // 6 == はい
          if (6 == Editor.YesNoBox("ヘッダーを優先して上書きしますか？\n\n予約投稿：" + r + "(ヘッダー側)\n予約投稿：" + episodes[i].reserve + "(話側)")) {
            episodes[i].reserve = r;
          }
        }
        var r2 = episodes[i].reserve;
        var re = /^(20[0-9][0-9])-(0[1-9]|1[0-2])-(0[1-9]|[1-2][0-9]|30|31)T([0-1][0-9]|2[0-3]):[0-5][0-9](完結)?$/.exec(r2);
        if (re == null) {
          var x = Editor.ErrorMsg("予約投稿(話)の日付形式がおかしいです:  \n　　" + r2);
          return;
        }
        var re_y = parseInt(re[1], 10);
        var re_m = parseInt(re[2], 10);
        var re_d = parseInt(re[3], 10);
        var leap = (re_y % 4 == 0 && (re_y % 100 != 0 || re_y % 400 == 0));
        var re_d_end = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        if(re_d_end[re_m] < re_d){
          var x = Editor.ErrorMsg("予約投稿(話)の日付形式がおかしいです(月日数超過): \n　　" + r2);
          return;
        }
      }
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
    if (ep.preface != "") {
      output += "【■前書き】\r\n" + ep.preface + "\r\n";
    }
    output += "【■本文】\r\n" + ep.body + "\r\n";
    if (ep.afterword != "") {
      output += "【■後書き】\r\n" + ep.afterword + "\r\n";
    }
  }
  output += "【■X-output-tool】\r\nsakura_macro_outline2ixn_file.js/0.1\r\n";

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
      ("0" +(date.getDate())).substr(-2) +
      "_ixn.txt";
  } else {
    if (/\.txt$/.exec(fileName)){
      fileName.replace(/\.txt/, "_ixn.txt");
    } else {
      fileName.replace(/\.[a-zA-Z0-9_]+$/, "_ixn.txt");
    }
  }
  fileName = Editor.FileSaveDialog(fileName, "*.txt;*.ixn");
  if ("" == fileName) {
    // dlg cancel
    return;
  }
  var x = Editor.ExpandParameter("$x");
  var y = Editor.ExpandParameter("$y");
  Editor.SelectAll(0);
  Editor.InsText(output);
  var utf8 = 4;
  var fileAll = 0;
  Editor.PutFile(fileName, utf8, fileAll);
  Editor.Undo(0);
  Editor.MoveCursor(y, x, 0);
  return;
})();
