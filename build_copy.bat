@echo off
chcp 65001 > nul
python other\plugin_marge_to_one_file.py
copy ixn_editor.html txt\ixn_editor_html.txt
copy ixn_pad.html txt\ixn_pad_html.txt
copy ixnep\ixne_plugin_all.js txt\ixne_plugin_all_js.txt
copy ixn_editor.html other\server_public\ixn_editor.html
copy ixn_pad.html other\server_public\ixn_pad.html
copy ixnep\ixne_plugin_all.js other\server_public\ixnep\ixne_plugin_all.js

pause
