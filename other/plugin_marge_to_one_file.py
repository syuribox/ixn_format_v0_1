from pathlib import Path

# 結合したいファイルリスト
plugin_list = [
    "ixnep/ixne_plugin_narou.js",
    "ixnep/ixne_plugin_kakuyomu.js",
    "ixnep/ixne_plugin_estar.js",
    "ixnep/ixne_plugin_novelup.js",
    "ixnep/ixne_plugin_solispia.js",
    "ixnep/ixne_plugin_tales.js",
    "ixnep/ixne_plugin_riku.js",
    "ixnep/ixne_plugin_narou_like.js",
    "ixnep/ixne_plugin_html_simple.js",
    "ixnep/ixne_plugin_text_simple.js",
    "ixnep/ixne_plugin_folder_txt.js",
    "ixnep/ixne_plugin_docx_alpha.js",
    "ixnep/ixne_plugin_odt_alpha.js",
    "ixnep/ixne_plugin_flag_combining_dakuten.js",
    "ixnep/ixne_plugin_textlist_hirakata_gousei.js",
    "ixnep/ixne_plugin_conv_hira_kata.js",
    "ixnep/ixne_plugin_conv_kanji_ansin.js",
]

ixn_editor_list = [
    "ixn_editor.html",
    "lib/ixn_const.js",
    "lib/ixn_util.js",
    "lib/ixn_format.js",
    "lib/ixn_flags.js",
    "lib/ixn_search.js",
    "lib/ixn_convert.js",
]

def concat_files(file_list, output_path):
    """指定されたファイルリストを1つのファイルに結合する"""
    output_path = Path(output_path)
    # 出力先の親ディレクトリが存在しない場合は作成
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with output_path.open("w", encoding="utf-8-sig") as outfile:
        for rel_path in file_list:
            file_path = Path(rel_path)
            if not file_path.exists():
                print(f"警告: ファイルが見つかりません → {rel_path}")
                continue

            with file_path.open("r", encoding="utf-8-sig") as infile:
                content = infile.read()
                outfile.write(content)
                # ファイル末尾に改行がない場合は追加
                if content and not content.endswith("\n"):
                    outfile.write("\n")

    print(f"結合完了: {output_path}")

def main():
    # プラグイン系を結合
    concat_files(plugin_list, "ixnep/ixne_plugin_all.js")

    # エディタ系を結合
    concat_files(ixn_editor_list, "txt/ixn_editor_all.txt")

if __name__ == "__main__":
    main()
