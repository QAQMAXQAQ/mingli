# 全量 20 项命理术数 Android App — 零后端纯本地 APK 架构与 Antigravity 提示词

面向 **自用 + 小圈子内测** 的 **零服务器、零远程数据库、单 APK 安装即用** 方案：用 **Google Antigravity** 把全部 **20 个命理/占卜/相术/塔罗/吠陀占星 Skill** 完整装进一部安卓手机；UI 界面与专业排盘交互深度对标 **「问真八字」** 与 **「吉真紫微斗数」**。

* **离线可用**：所有起卦、排盘、多牌组抽牌与合图、古典原典与知识库原话检索、生辰档案与历史记录（本地 SQLite）**100% 在手机本地离线运行**，不买服务器、不搭后端。
* **零 API Key 也能用（一键生成 AI 提示词）**：每个排盘/起卦/抽牌结果均内置 **「一键生成/复制 AI 提示词」**，自动打包确定性盘面数据 + 命中的**知识库原话** + **古典书籍原句及出处** + **塔罗每张牌出处解析**，不配 API Key 也能直接粘贴到任意外部大模型（Gemini / DeepSeek / ChatGPT / Claude）获取有据可查的专业解析。
* **按需联网直连**：配好 API Key 后可在 App 内直连 Gemini API（或 OpenAI 兼容中转接口），实现流式深度解读、点击出处溯源原典/知识库原话，以及手相/面相多模态识别与本地引线标注。

## 一、全部 20 个 Skill 的本地化引擎方案

| 分组 | 包含 Skill（共 20 个） | 手机端本地离线执行方式 | 前端复用的交互模板 |
| --- | --- | --- | --- |
| **1. 中式命理与综合（2）** | `bazi-ziwei`、`mingyu`（含西洋占星/宿曜/人类图/玛雅历/卢恩/风水/黄历等 48 项） | `esbuild` 打包 `iztro` + `lunar-javascript` + `mingyu` 为单文件 JS Bundle，手机端用 `flutter_js`（QuickJS）离线直跑 | **生辰档案 + 问真八字细盘 / 吉真紫微十二宫方盘** |
| **2. 周易与三式占卜（8）** | `liuyao-divination`、`dayan-yijing`、`lianshan-yi`、`meihua-yishu`、`xiaoliuren-divination`、`qimen-forecast`、`liuren-skill`、`taiyi-skill` | `qimen-forecast` 走本地 QuickJS Bundle；其余 7 个纯数学/历法起卦脚本 1:1 转译为纯 Dart 本地引擎（毫秒级、零依赖） | **问题起卦模板 + 专业六爻表 / 奇门九宫方盘** |
| **3. 印度吠陀占星全套（8）** | `vedic-calculator`、`vedic-reader`、`vedic-core`、`vedic-career`、`vedic-love`、`vedic-prashna`、`vedic-rectifier`、`vedic-synastry` | Flutter `sweph`（内置 Android ARM64 `libswe.so` 瑞士星历 C 库）本地计算 `structured_data.md`，其余 7 个分析 Skill 共享同一份本地盘面 | **生辰档案 + 北/南印度星盘 / Dasha 时间轴 / 传盘 PDF** |
| **4. 多牌组塔罗牌阵（1）** | `tarot`（支持多副牌切换 + 本地 ZIP 扩展导入） | 纯 Dart 真随机 / 洗牌 SHA-256 校验码抽牌 + Flutter `dart:ui` Canvas 本地拼接所选牌组 78 张 WebP 原图 | **多牌组抽牌模板**（切牌组 + 离线出图双指缩放 + 单牌典籍解析） |
| **5. 视觉相术（1）** | `tenpai-kanxiang`（面相 / 手相 / 骨相 / 体相） | 手机端直连多模态 API 输出特征与 0–1000 归一化坐标 + Flutter `CustomPainter` / `dart:ui` 内存实时绘制防重叠引线标注（不落盘） | **拍照上传模板**（取景引导 + 标注图双指缩放 + 阅后即焚） |

## 二、UI 设计与交互规范（对标问真八字 & 吉真紫微斗数）

### 1. 全局视觉规范（新中式极简双主题）

* **默认浅色「宣纸朱砂」主题**（支持一键切换深色「墨玉鎏金」主题）：
  * 浅色：背景 `#F7F5F0`（温润宣纸）、卡片 `#FFFFFF`、细框线 `#E6E1D6`、墨黑主字 `#1F1D1A`、辅字 `#6E685F`、强调色 `#B85A3A`（朱砂棕）。
  * 深色：背景 `#121316`、卡片 `#1B1D22`、细框线 `#2C2F36`、米白主字 `#EDE9E0`、强调色 `#D4B483`（浅金）。
* **全局标准五行色**：木 `#2E7D47`（松绿）、火 `#C83E37`（朱红）、土 `#A67532`（赭黄）、金 `#C9921A`（鎏金）、水 `#2665A8`（靛蓝）。
* **紫微四化角标色**：化禄 `#2E7D47`、化权 `#C83E37`、化科 `#2665A8`、化忌 `#7A3E9D`；生年四化用**实心色块**，大限/流年四化用**空心描边**，离心/向心自化用**小箭头**标示。

### 2. 八字专业排盘组件（对标「问真八字」`bazi_chart_view.dart`）

* **顶部三标签切换**：`基本信息`（真太阳时、节气交节、胎元/命宫/身宫、空亡、五行能量定量条形图） / `基本命盘` / `专业细盘`（默认）。
* **专业细盘多柱网格**：固定展示 `年柱 | 月柱 | 日柱 | 时柱`；点选下方时间轴后右侧自动扩展 `大运 | 流年 | 流月 | 流日` 联动列。每列自上而下严格对齐：**主星（十神）→ 天干（大字五行色）→ 地支（大字五行色）→ 藏干（附十神）→ 星运（十二长生）→ 自坐 → 空亡 → 纳音 → 神煞（胶囊标签）**。
* **刑冲合害与流年提醒**：表格下方自动计算并高亮展示天干五合、地支三合/六合/六冲/三刑/自刑/穿害，并突出标出选中流年的「天合地合」「天克地冲」。
* **底部四级联动时间轴**：横向可滚动的 `大运`（标起运岁数与年份）→ 点击展开 10 年 `流年` → 点击展开 12 `流月` → 点击展开 `流日`，点选即时刷新上方细盘。

### 3. 紫微斗数十二宫方盘（对标「吉真紫微斗数」`ziwei_chart_view.dart`）

* **手机端一屏完整展示 4×4 方盘**（四周 12 宫 + 中间 2×2 合并中宫，严禁底排 4 宫被裁切或需要上下滚动才能看全）。
* **顶部盘型切换胶囊**：`三合盘`（默认，看星曜与三方四正会照） / `飞星盘`（看宫干飞化去向） / `四化盘`（高亮生年与运限四化对照）。
* **单宫格高密度清晰排版**：
  * 左上：主星（加粗高亮）+ 庙旺平陷亮度标记 + 四化角标；
  * 右上：吉星（左辅右弼、文昌文曲、天魁天钺、禄存天马）与煞星（擎羊陀罗、火星铃星、地空地劫，暗红/灰紫区分）；
  * 中下：杂曜、博士十二神、长生十二神（小字弱化）；
  * 底部栏：宫位干支（如 `辛巳`）+ 本命宫名与 `身` 字红标 + 大限岁数区间 + 运限叠宫名（如 `大命`、`流财` 彩色徽章）。
* **中宫信息与三方四正交互（核心体验）**：
  * 中宫展示姓名/性别、阳历/农历/真太阳时、五行局、命主/身主、四柱干支，以及 `本命 / 大限 / 流年 / 流月 / 流日` 切换条。
  * **单击任意宫位**：该宫边框高亮，中宫通过 `CustomPainter` 实时绘制**三方四正连线**（本宫—对宫直线 + 左右三合宫三角形虚线），并同步提亮这四个关联宫位背景。
  * **飞星模式单击宫位**：自动标注该宫干飞出的禄、权、科、忌落点宫位与自化方向。
  * **长按任意宫位**：弹出该宫主星格局的**古籍原赋 + 知识库原话 + 解析**抽屉。
* **底部大限/流年快选条 + 双操作悬浮栏**：并排提供 **「复制 AI 提示词」** 与 **「AI 深度解盘」** 两个按钮，随时带入当前本命盘 + 选中大限/流年叠宫数据。

### 4. 多牌组塔罗与其余术数盘面

* **多副塔罗牌体系（`tarot_screen.dart` + `tarot_deck_registry.dart`）**：
  * **内置多套公版经典牌组**（WebP 压缩打包，每套约 6–10 MB），抽牌前可在顶部一键切换牌组并自动联动对应体系解析口径：
    1. **莱德·韦特（Rider-Waite-Smith, 1909 公版）**——现代通用基准，联动《塔罗图钥》解析；
    2. **马赛塔罗（Tarot de Marseille, 历史公版复刻）**——欧洲古典木刻体系，联动马赛数字与构图牌义；
    3. **古典维斯康蒂（Visconti-Sforza 公版）**（或托特系结构化扩展位）——文艺复兴古典牌面。
  * **手机本地导入自定义牌组**：支持在「牌组管理」中直接选择手机本地 `.zip` 包（含 `manifest.json` 与 `00.webp`~`77.webp`）解压到应用私有目录，零代码无限扩充任意第三方或自制塔罗牌，不膨胀初始 APK 体积。
  * **单牌典籍解析抽屉**：抽牌出合图后，点击牌阵中的**任意一张牌**，立即展示高清大图、画面象征物拆解、元素/占星/卡巴拉对应、正逆位核心牌义，以及该牌在《The Pictorial Key to the Tarot》（《塔罗图钥》1910 公版）与对应流派典籍中的**原典出处与解析**。
* **奇门遁甲 / 三式（`qimen_grid_view.dart`）**：3×3 九宫方盘，单宫分层展示八神、九星、八门、天地盘干、空亡与马星角标，点击高亮生克，长按查《御定奇门宝鉴》/《奇门法窍》及知识库原话。
* **六爻 / 大衍 / 连山 / 梅花（`liuyao_chart_view.dart`）**：顶部显示起卦干支、月建、日辰、旬空，主体为专业六爻竖排表（`六神 | 伏神 | 本卦六亲纳甲世应 | 动变箭头 | 变卦六亲纳甲`），点击本卦/互卦/变卦或任意动爻即弹出《周易》本经原文、象传/彖传与白话解析。
* **吠陀占星（`vedic_chart_view.dart`）**：支持北印度菱形盘 / 南印度方形盘切换，下方附行星度数表与可展开的 Vimshottari Dasha 时间轴。

### 5. 双层出处溯源（古典原典 + 知识库原话）与「一键生成 AI 提示词」

* **双层离线典籍与知识库溯源引擎（`knowledge_index.dart` + `knowledge_citation_sheet.dart`）**：
  * **第一层：知识库原话（Verbatim Skill Quotes）**：构建期扫描 `skills_source/` 下 20 个 Skill 的全部 `SKILL.md`、`references/` 与 `local-docs/`，按标题切块建倒排索引，**逐字保留知识库原话**与精确出处（如 `qimen-forecast / 04-格局与断法.md §4.2`）。
  * **第二层：古典书籍原典库（`assets/classics/` 结构化离线 JSON）**：按术数精准挂载原句、书名卷目出处与白话解析：
    * **八字原典（`bazi_classics.json`）**：《渊海子平》《三命通会》《滴天髓》《穷通宝鉴》《子平真诠》——按日主月令调候、十神格局、神煞、刑冲合害匹配原句与出处；
    * **紫微原典（`ziwei_classics.json`）**：《紫微斗数全书》《紫微斗数全集》《骨髓赋》《太微赋》《诸星问答论》——按十二宫主星组合、庙旺平陷、经典格局与四化匹配原赋与出处；
    * **周易与三式原典（`yijing_sanshi_classics.json`）**：《周易》六十四卦完整卦辞/彖传/象传/384 爻辞、朱熹《易学启蒙》、《增删卜易》《卜筮正宗》《梅花易数》《大六壬毕法赋》《奇门法窍》《太乙金镜式经》——每个卦象与每一动爻均可直接查阅原典与白话解析；
    * **塔罗 78 张单牌典籍库（`tarot_78_classics.json`）**：覆盖 22 大阿卡纳 + 56 小阿卡纳，逐张收录 A.E. Waite《塔罗图钥》（1910 公版）原典出处、马赛/托特体系要点、象征元素与正逆位解析。
  * **双标签页溯源抽屉**：在任意盘面点击/长按元素，或在 AI 报告中点击 `[古籍: 书名·卷目]` / `[知识库: 文件名 §章节]` 胶囊标签，即弹出抽屉分栏展示 **「古典原典原文 + 白话解析」** 与 **「知识库原话」**。
* **一键生成/复制 AI 提示词（`prompt_builder.dart` + `prompt_export_sheet.dart`）**：
  * 所有 20 个技能在排盘/起卦/抽牌后，底部均固定提供 **「一键生成 AI 提示词」** 按钮（**完全离线可用、无需配置 API Key**）。
  * 点击打开底部预览抽屉，支持勾选：
    1. 解读风格：`平衡客观` / `纯挑短板不画饼` / `学术溯源（逐条引古籍与知识库原话）`；
    2. 附带依据级别：`精准命中（知识库原话 + 古典原典出处）`（默认推荐） / `完整 Skill 规则 + 古典原典`；
    3. 所问事项或自定义追问焦点。
  * 拼装的 Prompt 明确植入**反编造红线**：要求大模型优先原样引用已附带的知识库原话与古籍原文并保留 `[古籍: ...]` / `[知识库: ...]` 出处标签，未提供的典籍严禁凭空捏造古文原句。支持**一键复制到剪贴板**或调用系统分享菜单直接发往外部大模型 App。

## 三、零后端纯本地仓库目录结构

```text
shushu-local-apk/
├── skills_source/                      # 解压放入原始 20 个 Skill 目录（供编译期参考、对齐单测、建索引与提取规则）
├── scripts/
│   ├── build_knowledge_index.py        # 构建期脚本：提取 20 个 Skill 原话到 assets/skills/ 并生成 knowledge_index.json
│   └── build_tarot_decks.py            # 构建期脚本：将多套公版塔罗牌批量转 WebP 并生成 deck manifest
├── js_engines/                         # 仅构建期使用：将 Node/JS 排盘库打包成零依赖单文件 Bundle
│   ├── package.json                    # iztro, lunar-javascript, mingyu, esbuild
│   ├── entry.js                        # 统一暴露 calculateBaziZiwei / calculateMingyu / calculateQimen
│   └── build_bundle.sh                 # 输出单文件到 mobile/assets/js/engines.bundle.js
└── mobile/                             # 纯 Flutter 3.x Android 客户端（无任何服务端依赖）
    ├── pubspec.yaml                    # flutter_js, sweph, sqflite, dio, flutter_markdown, image_picker, flutter_image_compress, flutter_secure_storage, share_plus, archive, file_picker
    ├── assets/
    │   ├── js/engines.bundle.js        # 离线打包好的 JS 排盘核心
    │   ├── skills/                     # 20 个 Skill 原始规则文档 + knowledge_index.json（知识库原话索引）
    │   ├── classics/                   # 古典书籍原典与塔罗 78 张牌典籍解析库
    │   │   ├── bazi_classics.json      # 渊海子平/三命通会/滴天髓/穷通宝鉴/子平真诠
    │   │   ├── ziwei_classics.json     # 紫微斗数全书/骨髓赋/太微赋/诸星问答论
    │   │   ├── yijing_sanshi_classics.json # 周易64卦384爻完整经传 + 增删卜易/梅花/毕法赋/奇门法窍
    │   │   └── tarot_78_classics.json  # 78张塔罗牌《塔罗图钥》/马赛/托特出处、象征与正逆位解析
    │   └── tarot_decks/                # 多套内置塔罗牌组（WebP 压缩）
    │       ├── rws_1909/               # 莱德·韦特 1909 公版（manifest.json + 00..77.webp）
    │       ├── marseille/              # 马赛塔罗历史公版（manifest.json + 00..77.webp）
    │       └── visconti/               # 维斯康蒂古典公版（manifest.json + 00..77.webp）
    └── lib/
        ├── main.dart
        ├── theme/
        │   └── app_theme.dart          # 宣纸浅色 / 墨玉深色双主题 + 标准五行色 + 四化角标色常量
        ├── config/
        │   └── app_settings.dart       # 本地持久化：API Key、自定义 Base URL、模型名、主题、客观/挑短板开关、默认塔罗牌组
        ├── db/
        │   └── local_db.dart           # SQLite（sqflite）：profiles 生辰档案表、records 测算历史与追问记录表
        ├── registry/
        │   ├── skill_registry.dart     # 20 个 Skill 的静态注册表
        │   └── tarot_deck_registry.dart# 内置多牌组 + 本地 ZIP 导入自定义牌组管理器
        ├── engines/
        │   ├── js_bridge.dart          # flutter_js（QuickJS）封装，调用 engines.bundle.js 离线排盘
        │   ├── vedic_engine.dart       # sweph FFI 封装，离线生成吠陀 structured_data.md
        │   ├── divination_engine.dart  # 纯 Dart 实现：大衍十八变 / 六爻纳甲 / 梅花易数 / 小六壬 / 连山易 / 大六壬 / 太乙
        │   ├── tarot_engine.dart       # 多牌组真随机/校验码抽牌 + dart:ui 本地合图渲染
        │   └── kanxiang_painter.dart   # Flutter Canvas 内存原图左右分栏防重叠引线标注渲染器
        ├── services/
        │   ├── knowledge_index.dart    # 双层离线检索引擎（知识库原话 + 古典原典 JSON + 塔罗 78 牌典籍）
        │   ├── prompt_builder.dart     # 统一 Prompt 组装器（带盘面 + 知识库原话 + 古典原句出处 + 反编造约束）
        │   └── llm_client.dart         # 手机端直连 Gemini API / OpenAI 兼容中转客户端（流式输出 + 多模态 + Structured Output）
        ├── widgets/
        │   ├── knowledge_citation_sheet.dart # 双栏溯源抽屉：古典原典+解析 / 知识库原话 / 塔罗单牌典籍解析
        │   ├── prompt_export_sheet.dart      # 「一键生成/预览/复制/分享 AI 提示词」底部抽屉
        │   └── charts/
        │       ├── bazi_chart_view.dart      # 对标「问真八字」：基本信息/基本命盘/专业细盘 + 刑冲合害 + 四级联动时间轴
        │       ├── ziwei_chart_view.dart     # 对标「吉真紫微斗数」：一屏 4×4 十二宫方盘 + 三方四正连线 + 飞星/四化切换 + 叠宫
        │       ├── qimen_grid_view.dart      # 3×3 奇门九宫方盘组件
        │       ├── liuyao_chart_view.dart    # 专业六爻竖排装卦表组件（支持点卦/点爻查周易原经）
        │       └── vedic_chart_view.dart     # 吠陀北/南印度星盘 + Dasha 时间轴组件
        └── screens/
            ├── home_screen.dart        # 顶部档案切换 + 5 大分类 Tab + 20 个 Skill 卡片 + 离线状态指示
            ├── settings_screen.dart    # API Key / 中转 Base URL / 模型选择 / 主题 / 塔罗牌组管理入口
            ├── tarot_decks_screen.dart # 塔罗牌组管理页（预览切换内置牌组 + 本地导入自定义 .zip 牌组）
            ├── chart_form_screen.dart  # 通用排盘页（八字紫微 / mingyu / 吠陀全套，离线秒出专业盘）
            ├── cast_screen.dart        # 通用起卦页（8 个周易三式技能，离线秒出专业卦盘）
            ├── tarot_screen.dart       # 多牌组切换 + 自动/自选抽牌 + 本地合图缩放 + 单牌典籍出处解析
            ├── kanxiang_screen.dart    # 面相/手相拍照引导 + 内存压缩 + 本地 Canvas 引线标注页
            └── report_chat_screen.dart # 统一解读页（可折叠专业盘面 + 可点古籍/知识库出处的流式 Markdown + 多轮追问）
```

## 四、直接喂给 Google Antigravity 的 3 阶段完整提示词

> **使用方式**：在 Antigravity 新建工作区 `shushu-local-apk`，把解压后的 20 个技能目录放到 `skills_source/` 下，然后**按顺序分 3 轮**把下面三段 Prompt 依次发给 Antigravity Agent。

### 第 1 轮 Prompt：构建离线排盘引擎、古典原典与知识库原话索引、多牌组塔罗引擎与统一 Prompt 组装器

```text
你要帮我构建一个“零后端、零远程数据库、完全在安卓手机本地运行排盘、原典溯源与存储”的全功能命理术数 Android App（Flutter 3.x）。仅在需要 App 内 AI 深度解读或视觉看相时，才由手机端直连大模型 API；即使不配 API Key，用户也可以离线排盘、查阅古典书籍原典与知识库原话，并一键生成完整 AI 提示词复制到外部大模型使用。

本轮（Phase 1）先完成全部本地确定性引擎、古典原典与知识库原话索引、多牌组塔罗系统、统一 Prompt 组装器与本地 SQLite 数据层，并确保断网状态下全部单元测试 100% 通过。

【核心工程纪律（必须严格遵守）】
1. 绝对零后端：不要创建任何 FastAPI、Express、Docker 或远程数据库代码。
2. 严禁让大模型编造排盘、干支、紫微星曜、卦象、抽牌结果或古籍原文：所有排盘由本地确定性引擎算出，所有引用的知识库原话与古典典籍必须来自本地结构化索引。
3. 精准对齐原技能脚本：请先扫描 `skills_source/` 下全部 20 个技能目录，核对它们的输入参数、输出字段与参考文档结构。

【本轮需要实现的模块】
1. 离线 JS 排盘 Bundle（`js_engines/` → `mobile/assets/js/engines.bundle.js`）：
   - 使用 `esbuild` 将 `iztro`、`lunar-javascript`、`mingyu`（纯离线排盘核心）以及 `skills_source/qimen-forecast/runtime/` 打包成单个无 Node.js 原生依赖的 Bundle。
   - `bazi-ziwei` 输出 JSON 必须包含支撑专业细盘与紫微方盘的全部字段——八字四柱、十神、藏干、十二长生、自坐、空亡、纳音、神煞、干支刑冲合害、大运/流年/流月/流日；紫微十二宫星曜（主星/吉星/煞星/杂曜/亮度/生年四化/宫干飞化/自化）、五行局、命主身主、大限与流年叠宫。
   - 在 Flutter 中编写 `lib/engines/js_bridge.dart`（`flutter_js` QuickJS），封装 `runBaziZiwei(...)`、`runMingyu(...)`、`runQimen(...)`。
2. 纯 Dart 周易与三式引擎（`lib/engines/divination_engine.dart`）：
   - 参照 `skills_source/` 原脚本 1:1 用纯 Dart 实现 `dayan-yijing`（四营十八变真实非对称概率：1/16、5/16、7/16、3/16）、`liuyao-divination`（纳甲/六亲/六神/世应/伏神/动变）、`meihua-yishu`、`xiaoliuren-divination`、`lianshan-yi`、`liuren-skill`、`taiyi-skill`。
3. 吠陀占星本地星历引擎（`lib/engines/vedic_engine.dart`）：
   - 集成 Flutter `sweph` 插件（Android ARM64 Swiss Ephemeris C 库）计算 Lahiri 岁差行星度数、上升点、D1/D9/D10 与 Vimshottari Dasha，输出 `structured_data.md` 与渲染 JSON。
4. 多牌组塔罗离线引擎（`lib/registry/tarot_deck_registry.dart`、`lib/engines/tarot_engine.dart`、`scripts/build_tarot_decks.py`）：
   - 升级为**多牌组插件架构**，支持：
     * 内置至少 2–3 套经典公版牌组（首套直接从 `skills_source/tarot/` 转 WebP 构建 `rws_1909` 莱德·韦特牌组；同时建立 `marseille` 马赛塔罗与 `visconti` 维斯康蒂牌组的标准目录与 `manifest.json` 注册机制，如环境可下载公版素材则同步转 WebP 打包，否则生成清晰的牌组拉取脚本与内置占位配置）；
     * 支持通过 `file_picker` + `archive` 从手机本地导入任意自定义 78 张牌 `.zip` 包（含 `manifest.json` 与 `00.webp`~`77.webp`）到应用私有目录，实现零代码无限扩展牌组；
     * 每套牌组声明所属体系（`rws` / `marseille` / `thoth` / `custom`），抽牌支持自动真随机与 SHA-256 校验码自选模式，并用 `dart:ui` Canvas 本地合成所选牌组的高清牌阵合图（`Uint8List`）。
5. 双层典籍出处与知识库原话索引（`scripts/build_knowledge_index.py`、`mobile/assets/classics/*.json`、`lib/services/knowledge_index.dart`）：
   - **知识库原话层**：扫描 `skills_source/` 下 20 个 Skill 的全部 `SKILL.md` 与 `references/`（含 `qimen-forecast/references/local-docs/`），原样保留原文切块生成 `mobile/assets/skills/knowledge_index.json`（字段：`id`、`skill_id`、`source_file`、`section_title`、`keywords`、`verbatim_text`）。
   - **古典书籍原典层**（写入 `mobile/assets/classics/`，每条必须包含 `book` 书名、`chapter` 卷目/篇名、`original_text` 典籍原文、`explanation` 白话解析、`keywords` 触发词）：
     * `bazi_classics.json`：收录《渊海子平》《三命通会》《滴天髓》《穷通宝鉴》《子平真诠》针对日主月令调候、十神格局、常见神煞与刑冲合害的经典条文；
     * `ziwei_classics.json`：收录《紫微斗数全书》《骨髓赋》《太微赋》《诸星问答论》针对十四主星、经典格局（机月同梁、杀破狼、日月并明、命无正曜、空劫夹等）与四化条文；
     * `yijing_sanshi_classics.json`：收录**全部 64 卦及 384 爻的《周易》本经原文**（卦名、卦辞、彖传、大象传、六爻爻辞及小象传 + 白话解析），以及朱熹《易学启蒙》、《增删卜易》《梅花易数》《大六壬毕法赋》《奇门法窍》核心条文；
     * `tarot_78_classics.json`：收录**全部 78 张塔罗牌**（22 大阿卡纳 + 56 小阿卡纳）的逐张典籍出处与解析——含 A.E. Waite《The Pictorial Key to the Tarot》（1910 公版）核心原典出处、马赛/托特体系差异要点、画面象征物拆解、元素/占星/卡巴拉对应及正逆位牌义。
   - `knowledge_index.dart`：支持按 `skill_id` + 盘面/卦象/牌名关键词同时检索并返回【古典书籍原典】与【知识库原话】两类带精确出处的条目。
6. 统一 Prompt 组装器（`lib/services/prompt_builder.dart`）：
   - 供 App 内直连 API 与「一键复制 AI 提示词」共用，自动拼装：
     * 角色与风格指令（`balanced` 平衡客观 / `brutal_honest` 纯挑短板不画饼 / `academic_cited` 学术溯源）；
     * 反编造与引用红线：严禁篡改确定性排盘/卦象/抽牌结果；每条关键断语后必须按 `[古籍: 书名·卷目]` 或 `[知识库: 文件名 §章节]` 标注出处，**只允许引用下方已提供的原文与原话，严禁凭空捏造未提供的古籍原句**；
     * 确定性盘面/卦象/所选塔罗牌组与抽牌数据；
     * 由 `knowledge_index.dart` 精准命中的【古典原典原文 + 解析】与【知识库原话】摘录（及塔罗每张牌的典籍解析）；
     * 用户所问事项。
7. 本地 SQLite（`lib/db/local_db.dart`、`lib/registry/skill_registry.dart`）与完整 `flutter test` 单元测试（含 2000-05-23 00:45 早子时男命八字/紫微校验、64 卦 384 爻完整性校验、78 张塔罗典籍完整性校验、知识库原话检索与 Prompt 组装测试）。

请先列出目录检查与实现计划，再直接编码并运行所有单元测试直到全部通过。
```

### 第 2 轮 Prompt：构建对标「问真八字 & 吉真紫微斗数」的专业 UI、双层典籍溯源抽屉、多牌组塔罗与一键生成 AI 提示词

```text
Phase 1 的本地离线引擎、古典原典与知识库原话索引、多牌组塔罗引擎、Prompt 组装器与 SQLite 数据层已通过测试。现在进入 Phase 2：在 `mobile/` 中构建完整的 Flutter Android UI、双层典籍溯源抽屉、多牌组塔罗管理与单牌解析、「一键生成/复制 AI 提示词」功能、直连 LLM API 客户端及内存看相引线标注器。

【视觉风格与专业排盘 UI 规范（核心要求，请严格还原）】
1. 主题与配色（`lib/theme/app_theme.dart`）：
   - 采用克制、高密、易读的新中式专业易学风格，默认浅色「宣纸朱砂」（背景 `#F7F5F0`、卡片 `#FFFFFF`、细框线 `#E6E1D6`、主字 `#1F1D1A`、朱砂强调色 `#B85A3A`），支持设置页一键切换深色「墨玉鎏金」（背景 `#121316`、卡片 `#1B1D22`、浅金 `#D4B483`）。
   - 统一五行色：木 `#2E7D47`、火 `#C83E37`、土 `#A67532`、金 `#C9921A`、水 `#2665A8`。
   - 统一紫微四化角标色：化禄 `#2E7D47`、化权 `#C83E37`、化科 `#2665A8`、化忌 `#7A3E9D`（生年四化实心、运限四化空心描边、自化带方向小箭头）。

2. 八字专业排盘组件（对标「问真八字」`lib/widgets/charts/bazi_chart_view.dart`）：
   - 顶部 3 个切换标签：`基本信息`（公历/农历/真太阳时、交节时间、胎元/命宫/身宫、空亡、五行能量定量条形图） / `基本命盘` / `专业细盘`（默认）。
   - `专业细盘`采用精密对齐网格：默认显示 `年柱 | 月柱 | 日柱 | 时柱`，点击底部大运/流年/流月/流日后右侧自动追加联动列；每列自上而下严格包含：主星（十神）→ 天干（大字五行色）→ 地支（大字五行色）→ 藏干及十神 → 星运（十二长生）→ 自坐 → 空亡 → 纳音 → 神煞胶囊。
   - 细盘下方展示自动计算的干支刑冲合害关系（标注天合地合、天克地冲等关键流年提醒）。
   - 底部配置可横向滚动的四级联动时间轴：`大运` → `流年` → `流月` → `流日`，点选即实时刷新细盘列。
   - 点击任意十神、日主月令格局、神煞或刑冲合害标签，弹出 `knowledge_citation_sheet.dart` 展示《渊海子平》/《三命通会》/《滴天髓》/《穷通宝鉴》等古籍原文、白话解析与知识库原话。

3. 紫微斗数十二宫方盘组件（对标「吉真紫微斗数」`lib/widgets/charts/ziwei_chart_view.dart`）：
   - 手机竖屏**一屏完整显示 4×4 十二宫方盘**（四周 12 宫 + 中央 2×2 合并中宫，用 `LayoutBuilder` 精确分配宽高，确保底排 4 宫完整可见、零文字溢出）。
   - 顶部盘型切换胶囊：`三合盘` / `飞星盘` / `四化盘`。
   - 单宫格分区清晰：左上为主星（加粗+亮度+四化角标）、右上为吉星/煞星、中下为杂曜与长生/博士十二神、底栏为宫位干支 + 本命宫名/`身`标 + 大限岁数 + 叠宫彩色徽章（如 `大命`/`流财`）。
   - 中宫展示基础信息及 `本命 / 大限 / 流年 / 流月 / 流日` 快捷切换。
   - 核心交互：
     * 单击任意宫位高亮该宫，中宫 `CustomPainter` 绘制**三方四正连线**并提亮四个关联宫位；`飞星盘` 模式单击高亮宫干飞化四化落点；
     * 长按任意宫位（或点击中宫“本宫古籍与解析”），弹出 `knowledge_citation_sheet.dart` 展示该宫主星组合在《紫微斗数全书》/《骨髓赋》/《太微赋》中的原赋出处、解析与知识库原话。

4. 多牌组塔罗页 & 其余专业盘面组件：
   - `tarot_screen.dart` + `tarot_decks_screen.dart`：
     * 顶部提供**牌组切换下拉/胶囊**（莱德·韦特 / 马赛塔罗 / 维斯康蒂 / 用户本地导入的自定义牌组）及“管理/导入牌组”入口（支持手机选 `.zip` 一键导入新牌组）；
     * 支持单张/三牌/五牌/月亮/马蹄/凯尔特十字牌阵，支持自动抽牌与校验码自选抽牌，离线即时生成本地牌阵合图（`InteractiveViewer` 双指缩放 + 保存相册）；
     * 合图下方列出本次抽出的每张牌缩略卡，**点击任意一张牌**即弹出该牌的完整典籍解析抽屉（含高清大图、画面象征拆解、占星元素对应、正逆位核心牌义、《塔罗图钥》/马赛/托特出处原文与知识库原话）。
   - `qimen_grid_view.dart`：3×3 奇门九宫方盘，长按宫位查《奇门法窍》及 `qimen-forecast/local-docs` 原话。
   - `liuyao_chart_view.dart`：专业六爻竖排装卦表，点击本卦/互卦/变卦及每一动爻直接弹出《周易》本经卦辞/彖传/象传/爻辞原文、白话解析与对应 Skill 知识库原话。
   - `vedic_chart_view.dart`：北/南印度星盘切换 + 行星度数表 + 可折叠 Vimshottari Dasha 时间轴。

5. 双层溯源抽屉 & 一键生成 AI 提示词抽屉（核心亮点）：
   - `lib/widgets/knowledge_citation_sheet.dart`：分设 **「古典原典」** 与 **「知识库原话」** 两个标签页，清晰展示书名卷目 / Skill 文件章节出处、逐字原文引用块与白话解析，支持一键复制单条原典或展开完整章节。
   - `lib/widgets/prompt_export_sheet.dart`：所有 20 个技能在排盘/起卦/抽牌结果页底部，与「AI 深度解盘」并排放置 **「一键生成 AI 提示词」** 按钮（完全离线可用）：
     * 打开后实时预览 `prompt_builder.dart` 拼装好的完整提示词与字数统计；
     * 支持快速切换风格（`平衡客观` / `纯挑短板` / `学术溯源`）、切换依据附带项（勾选是否包含`知识库原话`、`古典书籍原典`、`塔罗单牌典籍解析`）、补充自定义提问；
     * 提供 **「一键复制」**（`Clipboard.setData` + Toast 反馈）和 **「系统分享」**（`share_plus` 直接分享到微信/笔记/外部大模型 App）。

6. 设置页、直连 LLM 客户端与完整页面组装：
   - `settings_screen.dart` & `llm_client.dart`：用 `flutter_secure_storage` 本地保存 API 模式（`Gemini 原生` / `OpenAI 兼容中转`）、`Base URL`、`API Key`、模型名、主题模式与默认解读风格；统一调用 `prompt_builder.dart` 发起流式请求（SSE）并支持多轮追问。
   - `report_chat_screen.dart`：顶部可折叠查看对应的专业排盘组件，主体流式渲染 Markdown 报告，并把报告中的 `[古籍: ...]` 与 `[知识库: ...]` 渲染为可点击胶囊标签——点击直接拉起 `knowledge_citation_sheet.dart` 核对本地原典与知识库原话；右上角同样支持把当前盘面+追问一键导出为 AI 提示词。
   - `home_screen.dart` / `chart_form_screen.dart` / `cast_screen.dart` / `kanxiang_screen.dart`（含 `kanxiang_painter.dart` 内存引线标注与严禁原图落盘红线）：全部按离线优先原则组装。

请完成 `mobile/` 全部 UI 组件、页面与服务层编写，配置 Android 相机/相册/文件选择/网络权限，运行 `flutter analyze` 和 Widget 测试，确保零错误与零布局溢出。
```

### 第 3 轮 Prompt：断网/联网双模式真机联调与分 ABI 瘦身打包 APK

```text
现在进入 Phase 3：完成断网/联网双模式端到端联调，重点验证专业盘面、古典原典与知识库原话溯源、多牌组塔罗、一键生成 AI 提示词以及竖屏适配，并打包可直接安装到安卓手机的 Release APK。

1. 在 Android 模拟器或真机（按常见 1080×2400 及 1080×1920 竖屏分辨率测试）上验证以下链路并修复所有布局溢出、字体裁切、QuickJS 内存释放、FFI 加载或流式渲染问题：
   - **飞行模式 + 零 API Key（100% 离线）验证**：
     * 跑通 `bazi-ziwei`：检查「问真风格」专业细盘四级时间轴联动与刑冲合害；检查「吉真风格」4×4 十二宫方盘一屏完整展示、三方四正连线与飞星/叠宫；点击八字十神与长按紫微宫位，验证抽屉能同时查到《渊海子平》/《紫微斗数全书》等古籍原文与知识库原话；
     * 跑通 `dayan-yijing` / `liuyao-divination` / `qimen-forecast`：点击本卦/变卦/动爻与奇门宫位，验证《周易》经传原文、白话解析及 `local-docs` 知识库原话正常显示；
     * 跑通 `tarot`：切换不同塔罗牌组（及测试本地导入一个自定义 `.zip` 测试牌组），抽三牌阵并验证合图双指缩放，点击单张牌验证《塔罗图钥》/马赛/托特出处与正逆位解析；
     * 点击「一键生成 AI 提示词」，勾选“学术溯源 + 古典原典 + 知识库原话”，验证一键复制的内容结构清晰、字数合理、出处完整且无占位符；
     * 离线查阅 SQLite 历史记录。
   - **联网直连 API 验证**（可先用内置 Mock 开关验证 UI，再用真实 API Key 验证）：
     * 从紫微/八字/塔罗结果页点击“一键 AI 深度解盘”，验证流式输出的 `[古籍: ...]` 与 `[知识库: ...]` 胶囊标签可点击并准确打开对应原文核对，验证多轮追问通畅；
     * 跑通 `kanxiang` 上传测试图片 → 解析 0–1000 坐标 → 本地 Canvas 引线标注图展示与退出自动清空内存。
2. 针对长耗时多模态/长上下文请求，检查 Dio 超时（连接 15s、接收 120s）与断网友好提示（离线或未配置 API Key 时，提示“已离线完成排盘与典籍匹配，可点「一键生成 AI 提示词」粘贴到外部大模型，或配置 API Key 后在端内直连解读”）。
3. 配置 Android 应用图标、包名、混淆规则（保护 `flutter_js` 与 `sweph` 原生符号不被 R8 裁剪），执行：
   `flutter build apk --release --split-per-abi`
   输出 `app-arm64-v8a-release.apk` 的最终路径、体积，以及一份给朋友安装 APK 后的 3 步使用说明（含免 API Key 复制提示词用法、自定义塔罗牌组 ZIP 导入格式说明、以及配置 API Key 端内直连用法）。
```