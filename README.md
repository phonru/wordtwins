# 同形笺 1.0.0

**[下载 wordtwins-1.0.0.html](https://github.com/phonru/wordtwins/raw/refs/heads/main/releases/wordtwins-1.0.0.html)**　下载后用近期 Edge 或 Chrome 打开，无需服务器。

[打开离线版](releases/wordtwins-1.0.0.html) · [窄屏示例](screens/mobile.png)

把新采的日语词卡与已有笔记、本批前文分别核对。相同表记可能有不同读音，同一读音可能有多条例句。逐条列出原文和位置，保留全部命中。用近期 Edge 或 Chrome 打开单个 HTML，材料只在浏览器本页处理。

![新表第 4 行的「人気」既有三列相同的旧表记录，也有其他读音和例句](screens/desk.png)

## 看懂一行

1. 点模拟新表第 4 行「人気」。旧表有一条表记、读音和例句都相同。本批前面另有「ひとけ」和「にんき」两种读音文本，后者例句为「人気が高い」。同一新行可同时出现在多个分类里。
2. 点「本批前文」列中「同读异例」的数字，只看这些原行。展开差异提示，查看首个不同字符的 Unicode 码点。尾部空格与组合假名也能分辨。提示按码点从 1 开始计算，可能与肉眼看到的字符个数不同。
3. 有其他例句并不说明当前例句从未出现。可以标记「已核对」并写依据。要取消标记，选「不标记」、清空依据并记录。导出前会请你处理尚未记录的输入。

## 载入自己的词表

- 可用 [Anki 笔记纯文本](https://github.com/ankitects/anki-manual/blob/main/src/exporting.md#text-files) 或自备表格，不打开数据库、媒体包或牌组包。建议一次选一种笔记类型和同一比较范围。旧表留空时只查本批前文。
- 选 UTF-8 文本文件或粘贴内容。支持制表符、逗号和分号，用双引号包裹带分隔符或换行的字段，内部引号写两遍。有普通列名行时勾选「第一行为列名」。自动判断仅参考第一条记录，歧义时请指定。点「核对列」分别选择三列，以样例内容为准，确认后载入。
- 开头可含常用 Anki 声明。识别分隔符、HTML 标记、列名、笔记类型、牌组、标签及特殊列号。声明为 GUID、类型、牌组或标签的列不参与选列。没有声明的特殊信息须自己排除。文字以 # 开头时请用引号包围首字段。列数必须一致。每表上限 8 MiB、20,000 条、128 列、400,000 格。每格至多 32,767 个 UTF-16 单位，选定字段需给必要的安全前缀留空间。
- 三列均按原文比较，保留大小写、空格、HTML 和假名写法。文件导入保留引号内换行，粘贴可能统一换行。仅含空白或隐藏字符的值按缺失处理。空表记不配对。记录起止行包含表头、声明、空行和字段内换行占用的物理行数。

## 五种关系

先找字面完全相同的非空表记。对每一对同形记录，按以下顺序确定唯一关系。概览按新表行数统计，右侧按该行的配对数统计。

1. 任一读音缺失，标为缺读音。
2. 两边读音文字不同，列入读音不同。假名写法不同不一定代表实际发音不同。
3. 同读时，任一例句缺失，标为同读缺例句。
4. 同读时，非空例句不同，标为同读异例。
5. 三列都有值且完全相同，标为三列相同。

「本批前文」只包含当前行之前的新表记录，顺序取自输入。搜索或筛选不会改变证据范围。本工具不判断词义、复习情况或是否应该删除。Anki 的实际匹配受首字段、笔记类型、牌组、GUID 及[导入设置](https://github.com/ankitects/anki-manual/blob/main/src/importing/text-files.md#duplicates-and-updating)影响，结果需在原软件复查。

## 导出与验证

复核单 CSV 含新表选定三列、来源计数和人工标记，三列原文 CSV 保留两张表所选字段和行号，各限 24 MiB，不受当前筛选限制。按文本导入电子表格。为降低公式风险及数字误转，危险前缀、前导单引号和数字起始文本会加一个英文单引号，回读时去掉开头一个。仅供人工核查，不应用于直接更新词库。请在关闭前确认复核单已保存，勿向无权查看的人分享材料。

14 项 Node 测试通过，364 组自制词表的 2,735 行与独立逐对枚举一致。Edge 在独立目录验收键盘、320 至 1400 像素、读取失败和取消、HTML 标签仅作文字显示、标记、CSV 回读、两表各 20,000 条全同数据和复核单下载。未接触真实用户笔记，未实测 Anki、Yomitan 或电子表格软件。后续优先观察学习者是否需要按笔记类型分组。

程序运行只需浏览器原生功能。仓库根目录下用 Python 3.10+ 标准库构建，Node.js 24 跑单测，浏览器验收另需 Playwright 和 Edge 或 Chromium。

```powershell
python -B build.py
node --test --test-concurrency=1 tests/*.test.cjs
node tests/oracle.cjs
node tests/browser.cjs releases/wordtwins-1.0.0.html
```

## 本地开发环境

发布包已在 releases 目录。用 Python 3.10+ 执行 `python build.py` 重建。自动化浏览器测试另用 Node.js 24 和 Playwright，可使用近期 Edge 或 Playwright Chromium。测试临时输出不进入发布包。

## 许可

Copyright (c) 2026 phonru

本项目采用 [MIT + NO CLAUDE License（MITNC-1.0）](LICENSE)。这是带有 Anthropic 排除条款的源码可用许可证。使用和再分发须遵守完整许可，包括第 2 条及其独立用户例外。第三方软件和标准保留各自的权利与条款。

Source available under [MITNC-1.0](LICENSE), with an Anthropic exclusion. See the [original license text](https://github.com/the-shop/mitnc/blob/v1.0/LICENSE).
