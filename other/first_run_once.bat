@rem このファイルと同じディレクトリで実行してください
@rem 初回、このファイルを使ってフォルダの作成とコピー作業をしてくだい
@rem pythonサーバー機能用のコピーを作る場合は、このbatファイルを1回起動してください
@rem マイナーなファイルの更新をした場合も同様です
@rem ixn_editor.htmlとプラグインの修正は上のフォルダでbuild_copy.batを使用してください
@rem ixn_editor.htmlをfile:///として直接実行する場合は特に必要ではありませんが
@rem text-listプラグインのfetch() APIなどいくつかの制限があります

mkdir server_public
mkdir server_public\lib
mkdir server_public\thirdparty
mkdir server_public\text_list
mkdir server_public\ixnep
mkdir server_public\converter
copy ..\index.html server_public\index.html
copy ..\lib\ixn_const.js server_public\ixn_const.js
copy ..\lib\ixn_util.js server_public\ixn_util.js
copy ..\lib\ixn_flags.js server_public\ixn_flags.js
copy ..\lib\ixn_search.js server_public\ixn_search.js
copy ..\lib\ixn_convert.js server_public\ixn_convert.js
copy ..\lib\ixn_format.js server_public\ixn_format.js
copy ..\thirdparty\jszip.min.js server_public\thirdparty\jszip.min.js
copy converter\*.html server_public\converter\*.html

@rem 主要ファイルの修正は上フォルダで build_copy.bat を実行
@rem copy ..\ixn_editor.html server_public\ixn_editor.html
@rem copy ..\ixn_pad.html server_public\ixn_pad.html
@rem copy ..\\ixnep\ixne_plugin_all.js server_public\ixne\ixne_plugin_all.js
chdir ..
start build_copy.bat
