 readme.txt

# はじめに

　当IXN提案書、IXN形式プロジェクトは CC0 相当で運用されています。

　提案書本体は
　　ver0.1 ： ixn_format_v0_1_draft_1.txt
　メモは
　　ver0.1 ： ixn_format_memo_v0_1.txt
　それぞれご覧ください。

　サイト　githubioで公開されています。
　https://syuribox.github.io/ixn_format_v0_1/

# 命名規則

## 第一分類

　ファイル名：file_name.txt
　　ファイルです。
　プラグイン識別子のid(idName)：plugin_name
　　プラグインAPIでは「id」と書かれます。
　　スネークケースです。
　　ハイフンは使用しません。
　　アンダーバーを使います。
　　小文字で揃えます。
　　本体のコードでは識別子を格納するのにidNameという変数名が使われます。

## 第二分類

　js関数名：functionName
　　例外：plguin識別子のidになるものは第一分類
　　直接関数名が元になる登録情報の場合には、関数名の変換をせずに、
　　full_to_half_asciiのように定義してあります。

　js変数名：valueType

## 第三分類

　htmlのclass：class-name
　　ケバブケースです。
　　基本的に小文字です。

　htmlのid：id-name
　　ケバブケースです。
　　基本的に小文字です。

　htmlのvalue
　　一部箇所でプラグインのidが使用されています。
　　これらは元のスネークケースとのチャンポン運用です。

　　id系ではなく、実際に使用する文字列が設定されている場合もあります。
