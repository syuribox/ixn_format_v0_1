// file:ixn_util_test.js
// IXN形式向け
// IXNユーティリティー関数群
// License by CC0
// ・multiLineTrim実装用ユニットテスト

"use strict";
const testsIxnUtil = {
resultText: '',
FULL_SPACE: '\u3000',
// ヘルパー：OK / NG function_name\nを返す
check: function(input, expected, func) {
  const actual = func(input);
  const status = actual === expected ? 'OK' : 'NG';
  return status + ' ' + func.name + '\n';
},

data_full_space: function(data) {
  if(data.indexOf(testsIxnUtil.FULL_SPACE) !== -1) {
    testsIxnUtil.resultText+= 'ERROR: dataにFULL_SPACEが含まれています。\n[' + data + ']\n';
  }
  return data.replace(/□/g, testsIxnUtil.FULL_SPACE);
},

runTests: function(func, tests) {
  for (const [testName, input, expected] of tests) {
    const actualInput = testsIxnUtil.data_full_space(input);
    const actualExpected = testsIxnUtil.data_full_space(expected);
    const actual = func(actualInput);
    const status = actual === actualExpected ? 'OK' : 'NG';
    testsIxnUtil.resultText += status + ' ' + testName + '\n';
  }
},

// テスト関数群（test_ で始まる名前）
simpleTests: [
  ['test_simple_leading_trailing', '\n\n\t  hello world  \t\n\n','\t  hello world'],
  ['test_simple_leading_trailing2', '\n\n  hello world  \t\n\n','  hello world'],
  ['test_simple_leading_trailing3', '\n  hello world  \t\n\n','  hello world'],
  ['test_simple_leading_trailing4', '  hello world  \t\n\n','  hello world'],
  ['test_simple_empty', ' \t\n\r ', ''],
  ['test_simple_empty2', ' \t\n\r□ ', ' \t\n\n□'],
  ['test_simple_preserve_fullwidth_leading', '\n\n□hello\n\n', '□hello'],
  ['test_simple_preserve_fullwidth_trailing', 'hello□\n\n  ', 'hello□'],
  ['test_simple_fullwidth_only', '\n□\n\n', '□'],
  ['test_simple_preserve_fullwidth_both', ' \t\n□本文です□\n\t ', ' \t\n□本文です□'],
],
standardTests: [
  ['test_standard_per_line_trailing', '  line1  \n  line2\t \nline3  ', '  line1\n  line2\nline3'],
  ['test_standard_all_empty_lines', ' \n\t \n  ', ''],
  // 全角空白は消さない
  ['test_standard_preserve_fullwidth_leading', '\n\n□hello\n\n', '□hello'],
  ['test_standard_preserve_fullwidth_trailing', 'hello□\n\n', 'hello□'],
  ['test_standard_preserve_fullwidth_trailing', 'hello□\n\n□', 'hello□\n\n□'],
  ['test_standard_preserve_fullwidth_both', ' \t\n□本文です□\n\t ', ' \n□本文です□'],
  ['test_standard_fullwidth_only', '\n□\n\n', '□'],
  // 行末の半角だけ落とす（全角は残す）
  ['test_standard_trailing_half_only', 'line1□  \nline2\t□\nline3  ', 'line1□\nline2\t□\nline3'],
  // 中間の空白行は残す
  ['test_standard_preserve_middle_blanks', 'line1\n  \n\t \nline2', 'line1\n \n \nline2'],
  ['test_standard_preserve_middle_fullwidth_blanks', 'line1\n□\n□\nline2', 'line1\n□\n□\nline2'],
  ['test_standard_preserve_middle_fullwidth_blanks2', 'line1\n□\n  □\nline2', 'line1\n□\n  □\nline2'],
  ['test_standard_preserve_middle_fullwidth_blanks3', 'line1\n□\n□  \nline2', 'line1\n□\n□\nline2'],
  ['test_standard_preserve_middle_fullwidth_blanks4', 'line1\n□\n  □  \nline2', 'line1\n□\n  □\nline2'],
  ['test_standard_preserve_middle_fullwidth_blanks5', 'line1\n□\n□□□\nline2', 'line1\n□\n□□□\nline2'],
  // 複数連続空行
  ['test_standard_multiple_blank_lines', '開始\n\n\n \n\t\n終了', '開始\n\n\n \n \n終了'],
  // 先頭・末尾の半角は落とすが全角は残す
  ['test_standard_leading_trailing_mixed', ' \t\n□line1  \nline2□\n\t ', ' \n□line1\nline2□'],
],

advanceTests: [
  ['test_advance_first_last_pure', '□\nhello□ \nmiddle  \n□□', '□\nhello\nmiddle\n□'],
  ['test_advance_mixed', '□line1□ \n□middle□\nline3□', '□line1\n□middle\nline3'],
  ['test_advance_mixed2', '  □line1□ \n□middle□\nline3□  ', '  □line1\n□middle\nline3'],
  ['test_advance_single_pure', '□ \t□', '□'],
  ['test_advance_single_pure2', ' □ \t□ ', ' '],
  ['test_advance_single_pure3', '□', '□'],
  ['test_advance_single_pure4', '□□', '□'],
  ['test_advance_single_half_start', '  あいう', '  あいう'],
  ['test_advance_single_half_end', 'あいう  ', 'あいう'],
  ['test_advance_single_half_start_end', '   あいう   ', '   あいう'],
  ['test_advance_single_full_start', '□あいう', '□あいう'],
  ['test_advance_single_full_end', 'あいう□', 'あいう'],
  ['test_advance_single_full_start_end', '□あいう□', '□あいう'],
  ['test_advance_single_mix_start', ' □ あいう', ' □ あいう'],
  ['test_advance_single_mix_start2', '□  □あいう', '□  □あいう'],
  ['test_advance_single_mix_start3', '  □  あいう', '  □  あいう'],
  ['test_advance_single_mix_end', 'あいう □ ', 'あいう'],
  ['test_advance_single_mix_end2', 'あいう□  □', 'あいう'],
  ['test_advance_single_mix_end3', '□  □あいう□  □', '□  □あいう'],
  ['test_advance_preserve_leading_full', '□本文です。\n□次の行□ \n末尾', '□本文です。\n□次の行\n末尾'],
  ['test_advance_preserve_middle_blank_lines', '本文1\n \n\t\n□\n本文2\n  \n本文3', '本文1\n\n\n\n本文2\n\n本文3'],
  ['test_advance_preserve_middle_blank_lines2', '本文1\n \n\t\n□□\n本文2\n  \n本文3', '本文1\n\n\n\n本文2\n\n本文3'],
  ['test_advance_preserve_middle_blank_lines3', '本文1\n \n\t\n□□ \n本文2\n  \n本文3', '本文1\n\n\n\n本文2\n\n本文3'],
  ['test_advance_multiple_consecutive_blanks', '開始\n\n\n□\n \n終了', '開始\n\n\n\n\n終了'],
]
} // testsIxnUtil

function testsIxnUtilAll() {
  try {
    testsIxnUtil.runTests(ixnUtil.multiLineTrimSimple, testsIxnUtil.simpleTests);
    testsIxnUtil.runTests(ixnUtil.multiLineTrimStandard, testsIxnUtil.standardTests);
    testsIxnUtil.runTests(ixnUtil.multiLineTrimAdvance, testsIxnUtil.advanceTests);
  }catch (ex) {
    testsIxnUtil.resultText += 'exception: ' + ex + '\n';
    throw ex;
  }
}
