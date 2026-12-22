# 全量 20 项命理术数 Android App — 零后端纯本地 APK 架构与 Antigravity 提示词

面向 **自用 + 小圈子内测** 的 **零服务器、零远程数据库、单 APK 安装即用** 方案：用 **Google Antigravity** 把全部 **20 个命理/占卜/相术/塔罗/吠陀占星 Skill** 完整装进一部安卓手机；UI 界面与专业排盘交互深度对标 **「问真八字」** 与 **「吉真紫微斗数」**。

* **离线可用**：所有起卦、排盘、抽牌、塔罗牌阵合图、生辰档案与历史记录（本地 SQLite）**100% 在手机本地离线运行**，不买服务器、不搭后端。
* **按需联网**：仅在需要 **AI 结合规则写深度长文解读** 或 **上传照片做手相/面相视觉识别** 时，由手机端直连 Gemini API（或自定义 OpenAI/Gemini 兼容中转地址）。

## 一、全部 20 个 Skill 的本地化引擎方案

| 分组 | 包含 Skill（共 20 个） | 手机端本地离线执行方式 | 前端复用的交互模板 |
| --- | --- | --- | --- |
| **1. 中式命理与综合（2）** | `bazi-ziwei`、`mingyu`（含西洋占星/宿曜/人类图/玛雅历/卢恩/风水/黄历等 48 项） | `esbuild` 打包 `iztro` + `lunar-javascript` + `mingyu` 为单文件 JS Bundle，手机端用 `flutter_js`（QuickJS）离线直跑 | **生辰档案 + 问真八字细盘 / 吉真紫微十二宫方盘** |
| **2. 周易与三式占卜（8）** | `liuyao-divination`、`dayan-yijing`、`lianshan-yi`、`meihua-yishu`、`xiaoliuren-divination`、`qimen-forecast`、`liuren-skill`、`taiyi-skill` | `qimen-forecast` 走本地 QuickJS Bundle；其余 7 个纯数学/历法起卦脚本 1:1 转译为纯 Dart 本地引擎（毫秒级、零依赖） | **问题起卦模板 + 专业六爻表 / 奇门九宫方盘** |
| **3. 印度吠陀占星全套（8）** | `vedic-calculator`、`vedic-reader`、`vedic-core`、`vedic-career`、`vedic-love`、`vedic-prashna`、`vedic-rectifier`、`vedic-synastry` | Flutter `sweph`（内置 Android ARM64 `libswe.so` 瑞士星历 C 库）本地计算 `structured_data.md`，其余 7 个分析 Skill 共享同一份本地盘面 | **生辰档案 + 北/南印度星盘 / Dasha 时间轴 / 传盘 PDF** |
| **4. 塔罗牌阵（1）** | `tarot` | 纯 Dart 真随机 / 洗牌 SHA-256 校验码抽牌 + Flutter `dart:ui` Canvas 本地拼接内置 WebP 78 张牌原图 | **牌阵抽牌模板**（离线抽牌出图与双指缩放，联网深解） |
| **5. 视觉相术（1）** | `tenpai-kanxiang`（面相 / 手相 / 骨相 / 体相） | 手机端直连多模态 API 输出特征与 0–1000 归一化坐标 + Flutter `CustomPainter` / `dart:ui` 内存实时绘制防重叠引线标注（不落盘） | **拍照上传模板**（取景引导 + 标注图双指缩放 + 阅后即焚） |

## 二、UI 设计与交互规范（对标问真八字 & 吉真紫微斗数）

### 1. 全局视觉规范（新中式极简双主题）
- **默认浅色「宣纸朱砂」主题**（支持一键切换深色「墨玉鎏金」主题）：
  - 浅色：背景 `#F7F5F0`（温润宣纸）、卡片 `#FFFFFF`、细框线 `#E6E1D6`、墨黑主字 `#1F1D1A`、辅字 `#6E685F`、强调色 `#B85A3A`（朱砂棕）。
  - 深色：背景 `#121316`、卡片 `#1B1D22`、细框线 `#2C2F36`、米白主字 `#EDE9E0`、强调色 `#D4B483`（浅金）。
- **全局标准五行色**：木 `#2E7D47`（松绿）、火 `#C83E37`（朱红）、土 `#A67532`（赭黄）、金 `#C9921A`（鎏金）、水 `#2665A8`（靛蓝）。
- **紫微四化角标色**：化禄 `#2E7D47`、化权 `#C83E37`、化科 `#2665A8`、化忌 `#7A3E9D`；生年四化用**实心色块**，大限/流年四化用**空心描边**，离心/向心自化用**小箭头**标示。

### 2. 八字专业排盘组件（对标「问真八字」`bazi_chart_view.dart`）
- **顶部三标签切换**：`基本信息`（真太阳时、节气交节、胎元/命宫/身宫、空亡、五行能量定量条形图） / `基本命盘` / `专业细盘`（默认）。
- **专业细盘多柱网格**：固定展示 `年柱 | 月柱 | 日柱 | 时柱`；点选下方时间轴后右侧自动扩展 `大运 | 流年 | 流月 | 流日` 联动列。每列自上而下严格对齐：**主星（十神）→ 天干（大字五行色）→ 地支（大字五行色）→ 藏干（附十神）→ 星运（十二长生）→ 自坐 → 空亡 → 纳音 → 神煞（胶囊标签）**。
- **刑冲合害与流年提醒**：表格下方自动计算并高亮展示天干五合、地支三合/六合/六冲/三刑/自刑/穿害，并突出标出选中流年的「天合地合」「天克地冲」。
- **底部四级联动时间轴**：横向可滚动的 `大运`（标起运岁数与年份）→ 点击展开 10 年 `流年` → 点击展开 12 `流月` → 点击展开 `流日`，点选即时刷新上方细盘。

### 3. 紫微斗数十二宫方盘（对标「吉真紫微斗数」`ziwei_chart_view.dart`）
- **手机端一屏完整展示 4×4 方盘**（四周 12 宫 + 中间 2×2 合并中宫，严禁底排 4 宫被裁切或需要上下滚动才能看全）。
- **顶部盘型切换胶囊**：`三合盘`（默认，看星曜与三方四正会照） / `飞星盘`（看宫干飞化去向） / `四化盘`（高亮生年与运限四化对照）。
- **单宫格高密度清晰排版**：
  - 左上：主星（加粗高亮）+ 庙旺平陷亮度标记 + 四化角标；
  - 右上：吉星（左辅右弼、文昌文曲、天魁天钺、禄存天马）与煞星（擎羊陀罗、火星铃星、地空地劫，暗红/灰紫区分）；
  - 中下：杂曜、博士十二神、长生十二神（小字弱化）；
  - 底部栏：宫位干支（如 `辛巳`）+ 本命宫名与 `身` 字红标 + 大限岁数区间 + 运限叠宫名（如 `大命`、`流财` 彩色徽章）。
- **中宫信息与三方四正交互（核心体验）**：
  - 中宫展示姓名/性别、阳历/农历/真太阳时、五行局、命主/身主、四柱干支，以及 `本命 / 大限 / 流年 / 流月 / 流日` 切换条。
  - **点击任意宫位**：该宫边框高亮，中宫通过 `CustomPainter` 实时绘制**三方四正连线**（本宫—对宫直线 + 左右三合宫三角形虚线），并同步提亮这四个关联宫位背景。
  - **飞星模式点击宫位**：自动标注该宫干飞出的禄、权、科、忌落点宫位与自化方向。
- **底部大限/流年快选条 + 悬浮「AI 深度解盘」按钮**：随时把当前本命盘 + 选中的大限/流年叠宫 JSON 传给 AI 解读与追问。

### 4. 其余术数盘面统一延展
- **奇门遁甲 / 三式（`qimen_grid_view.dart`）**：3×3 九宫方盘，单宫分层展示八神、九星、八门、天盘干/地盘干、空亡与马星角标，点击宫位高亮宫位生克与值符值使。
- **六爻 / 大衍 / 连山 / 梅花（`liuyao_chart_view.dart`）**：顶部显示起卦干支、月建、日辰、旬空，主体采用专业六爻竖排表（`六神 | 伏神 | 本卦六亲纳甲世应 | 动变箭头 | 变卦六亲纳甲`）。
- **吠陀占星（`vedic_chart_view.dart`）**：支持北印度菱形盘 / 南印度方形盘切换，下方附行星度数表与可展开的 Vimshottari Dasha（大运/小运）时间轴。

## 三、零后端纯本地仓库目录结构

```text
shushu-local-apk/
├── skills_source/                      # 解压放入原始 20 个 Skill 目录（供编译期参考、对齐单测与提取规则）
├── js_engines/                         # 仅构建期使用：将 Node/JS 排盘库打包成零依赖单文件 Bundle
│   ├── package.json                    # iztro, lunar-javascript, mingyu, esbuild
│   ├── entry.js                        # 统一暴露 calculateBaziZiwei / calculateMingyu / calculateQimen
│   └── build_bundle.sh                 # 输出单文件到 mobile/assets/js/engines.bundle.js
└── mobile/                             # 纯 Flutter 3.x Android 客户端（无任何服务端依赖）
    ├── pubspec.yaml                    # flutter_js, sweph, sqflite, dio, flutter_markdown, image_picker, flutter_image_compress, flutter_secure_storage
    ├── assets/
    │   ├── js/engines.bundle.js        # 离线打包好的 JS 排盘核心
    │   ├── skills/                     # 从 skills_source/ 提取的 20 个 Skill 精简规则文档（SKILL.md + 核心参考）
    │   └── tarot/                      # 78 张塔罗牌 WebP 压缩图（控体积在 ~12MB 以内）
    └── lib/
        ├── main.dart
        ├── theme/
        │   └── app_theme.dart          # 宣纸浅色 / 墨玉深色双主题 + 标准五行色 + 四化角标色常量
        ├── config/
        │   └── app_settings.dart       # 本地持久化：API Key、自定义 Base URL（支持直连/中转）、模型名、客观/挑短板开关
        ├── db/
        │   └── local_db.dart           # SQLite（sqflite）：profiles 生辰档案表、records 测算历史与追问记录表
        ├── registry/
        │   └── skill_registry.dart     # 20 个 Skill 的静态注册表（分类、UI 模板、所需字段、离线规则资产路径）
        ├── engines/
        │   ├── js_bridge.dart          # flutter_js（QuickJS）封装，调用 engines.bundle.js 离线排盘
        │   ├── vedic_engine.dart       # sweph FFI 封装，离线生成吠陀 structured_data.md
        │   ├── divination_engine.dart  # 纯 Dart 实现：大衍十八变 / 六爻纳甲 / 梅花易数 / 小六壬 / 连山易 / 大六壬 / 太乙
        │   ├── tarot_engine.dart       # 纯 Dart 真随机/自选校验码抽牌 + dart:ui 本地合图渲染
        │   └── kanxiang_painter.dart   # Flutter Canvas 内存原图左右分栏防重叠引线标注渲染器
        ├── services/
        │   ├── skill_loader.dart       # 按需读取单个 Skill 的 assets 规则文档（严格上下文隔离）
        │   └── llm_client.dart         # 手机端直连 Gemini API / OpenAI 兼容中转客户端（流式输出 + 多模态 + Structured Output）
        ├── widgets/charts/
        │   ├── bazi_chart_view.dart    # 对标「问真八字」：基本信息/基本命盘/专业细盘 + 刑冲合害 + 四级联动时间轴
        │   ├── ziwei_chart_view.dart   # 对标「吉真紫微斗数」：一屏 4×4 十二宫方盘 + 三方四正连线 + 飞星/四化切换 + 叠宫
        │   ├── qimen_grid_view.dart    # 3×3 奇门九宫方盘组件
        │   ├── liuyao_chart_view.dart  # 专业六爻竖排装卦表组件
        │   └── vedic_chart_view.dart   # 吠陀北/南印度星盘 + Dasha 时间轴组件
        └── screens/
            ├── home_screen.dart        # 顶部档案切换 + 5 大分类 Tab + 20 个 Skill 卡片 + 离线状态指示
            ├── settings_screen.dart    # API Key / 中转 Base URL / 模型选择 / 主题切换 / 连通测试 / 客观模式开关
            ├── chart_form_screen.dart  # 通用排盘页（八字紫微 / mingyu / 吠陀全套，离线秒出专业盘）
            ├── cast_screen.dart        # 通用起卦页（8 个周易三式技能，离线秒出专业卦盘）
            ├── tarot_screen.dart       # 塔罗自动/自选抽牌 + 本地合图双指缩放页
            ├── kanxiang_screen.dart    # 面相/手相拍照引导 + 内存压缩 + 本地 Canvas 引线标注页
            └── report_chat_screen.dart # 统一解读页（顶部可折叠专业盘面 + 流式 Markdown 报告 + 多轮追问）
```

## 四、直接喂给 Google Antigravity 的 3 阶段完整提示词

> **使用方式**：在 Antigravity 新建工作区 `shushu-local-apk`，把解压后的 20 个技能目录放到 `skills_source/` 下，然后**按顺序分 3 轮**把下面三段 Prompt 依次发给 Antigravity Agent。

### 第 1 轮 Prompt：构建离线本地排盘引擎（JS Bundle + 纯 Dart + 吠陀星历）与本地 SQLite

```text
你要帮我构建一个“零后端、零远程数据库、完全在安卓手机本地运行排盘与存储”的全功能命理术数 Android App（Flutter 3.x）。仅在需要 AI 深度解读或视觉看相时，才由手机端直连大模型 API。

本轮（Phase 1）先完成全部本地确定性引擎、规则资产打包与本地 SQLite 数据层，并确保断网状态下全部 20 个技能的排盘/起卦/抽牌逻辑 100% 通过单元测试。

【核心工程纪律（必须严格遵守）】
1. 绝对零后端：不要创建任何 FastAPI、Express、Docker 或远程数据库代码。
2. 严禁让大模型编造排盘、干支、紫微星曜、卦象或抽牌结果：所有计算必须在手机本地由确定性引擎产出结构化 JSON/Markdown。
3. 精准对齐原技能脚本：请先扫描 `skills_source/` 下全部 20 个技能目录，核对它们的输入参数与输出字段。

【本轮需要实现的模块】
1. 离线 JS 排盘 Bundle（`js_engines/` → `mobile/assets/js/engines.bundle.js`）：
   - 使用 `esbuild` 将 `iztro`、`lunar-javascript`、`mingyu`（纯离线排盘核心）以及 `skills_source/qimen-forecast/runtime/` 打包成单个无 Node.js 原生依赖（无 fs/path 依赖）的 IIFE/ESM Bundle。
   - 特别要求：`bazi-ziwei` 的输出 JSON 必须包含支撑专业细盘与紫微方盘的全部字段——八字四柱、十神、藏干、十二长生、自坐、空亡、纳音、神煞、干支刑冲合害、大运/流年/流月/流日数组；紫微十二宫星曜（主星/吉星/煞星/杂曜/亮度/生年四化/宫干飞化/自化）、五行局、命主身主、大限区间与流年叠宫数据。
   - 在 Flutter 中编写 `lib/engines/js_bridge.dart`（使用 `flutter_js` QuickJS），封装统一调用方法：`runBaziZiwei(...)`、`runMingyu(...)`、`runQimen(...)`。
2. 纯 Dart 周易与三式引擎（`lib/engines/divination_engine.dart`）：
   - 严格参照 `skills_source/` 中的原始脚本算法，1:1 用纯 Dart 实现以下 7 个技能的离线起卦/起局引擎（支持真太阳时/当前时间、密码学安全随机数 `Random.secure()`、手动报数、梅花测字）：
     `dayan-yijing`（四营十八变真实非对称概率：老阴 1/16、少阳 5/16、少阴 7/16、老阳 3/16）、`liuyao-divination`（纳甲装卦/六亲/六神/世应/伏神/动变）、`meihua-yishu`、`xiaoliuren-divination`、`lianshan-yi`、`liuren-skill`、`taiyi-skill`。
3. 吠陀占星本地星历引擎（`lib/engines/vedic_engine.dart`）：
   - 集成 Flutter `sweph` 插件（内置 Android ARM64 Swiss Ephemeris C 库）实现 Lahiri 岁差下的行星黄道度数、上升点、D1/D9/D10 分盘与 Vimshottari Dasha 计算，输出符合 `vedic-calculator` 规范的 `structured_data.md` 与前端渲染 JSON。
4. 塔罗离线引擎与资产瘦身（`lib/engines/tarot_engine.dart`）：
   - 将 `skills_source/tarot/` 中的 78 张牌图片批量转为 WebP（宽 600px，质量 82%）放入 `mobile/assets/tarot/`。
   - 用纯 Dart 实现自动抽牌与“洗牌生成 SHA-256 校验码 → 用户选号 → 校验翻牌”模式，并用 `dart:ui` Canvas 在本地直接合成牌阵合图（`Uint8List`）。
5. 规则资产整理与本地 SQLite（`lib/db/local_db.dart`、`lib/registry/skill_registry.dart`、`lib/services/skill_loader.dart`）：
   - 编写脚本将 `skills_source/` 下 20 个技能的 `SKILL.md` 与核心 `references/` 复制到 `mobile/assets/skills/<skill_id>/` 并自动注册到 `pubspec.yaml`。
   - 用 `sqflite` 建立本地 `profiles`（多人生辰档案）和 `records`（测算历史、确定性盘面 JSON、Markdown 报告、多轮追问对话）两张表。
6. 编写完整的 `flutter test` 单元测试，验证所有本地引擎的计算结果与原始脚本一致（特别用已知案例校验：2000-05-23 00:45 早子时男命八字为“庚辰 辛巳 辛巳 戊子”、紫微金四局命宫辛巳天机）。

请先列出目录检查与实现计划，再直接编码并运行所有单元测试直到全部通过。
```

### 第 2 轮 Prompt：构建对标「问真八字 & 吉真紫微斗数」的专业 UI、直连大模型客户端与看相标注

```text
Phase 1 的本地离线引擎与 SQLite 数据层已通过测试。现在进入 Phase 2：在 `mobile/` 中构建完整的 Flutter Android UI、手机端直连 LLM API 客户端，以及纯本地内存看相引线标注器。

【视觉风格与专业排盘 UI 规范（核心要求，请严格还原）】
1. 主题与配色（`lib/theme/app_theme.dart`）：
   - 采用克制、高密、易读的新中式专业易学风格，默认浅色「宣纸朱砂」（背景 `#F7F5F0`、卡片 `#FFFFFF`、细框线 `#E6E1D6`、主字 `#1F1D1A`、朱砂强调色 `#B85A3A`），支持设置页一键切换深色「墨玉鎏金」（背景 `#121316`、卡片 `#1B1D22`、浅金 `#D4B483`）。
   - 统一五行色：木 `#2E7D47`、火 `#C83E37`、土 `#A67532`、金 `#C9921A`、水 `#2665A8`。
   - 统一紫微四化角标色：化禄 `#2E7D47`、化权 `#C83E37`、化科 `#2665A8`、化忌 `#7A3E9D`（生年四化实心、运限四化空心描边、自化带方向小箭头）。

2. 八字专业排盘组件（对标「问真八字」`lib/widgets/charts/bazi_chart_view.dart`）：
   - 顶部 3 个切换标签：`基本信息`（公历/农历/真太阳时、交节时间、胎元/命宫/身宫、空亡、五行能量定量条形图） / `基本命盘` / `专业细盘`（默认）。
   - `专业细盘`采用精密对齐网格：默认显示 `年柱 | 月柱 | 日柱 | 时柱`，点击底部大运/流年/流月/流日后右侧自动追加联动列；每列自上而下严格包含：主星（十神）→ 天干（大字五行色）→ 地支（大字五行色）→ 藏干及十神 → 星运（十二长生）→ 自坐 → 空亡 → 纳音 → 神煞胶囊。
   - 细盘下方展示自动计算的干支刑冲合害关系（标注天合地合、天克地冲等关键流年提醒）。
   - 底部配置可横向滚动的四级联动时间轴：`大运`（标起运岁数与年份）→ 点选展开 `流年` → `流月` → `流日`，点选即实时刷新细盘列。

3. 紫微斗数十二宫方盘组件（对标「吉真紫微斗数」`lib/widgets/charts/ziwei_chart_view.dart`）：
   - 手机竖屏**一屏完整显示 4×4 十二宫方盘**（四周 12 宫 + 中央 2×2 合并中宫，使用响应式 `LayoutBuilder` 精确分配宽高，确保底排 4 宫完整可见、零文字溢出）。
   - 顶部提供盘型切换胶囊：`三合盘` / `飞星盘` / `四化盘`。
   - 每个宫格分区清晰：左上为主星（加粗+亮度+四化角标）、右上为吉星/煞星（煞星差异化着色）、中下为杂曜与长生/博士十二神（小字弱化）、底栏为宫位干支 + 本命宫名/`身`标 + 大限岁数 + 叠宫彩色徽章（如 `大命`/`流财`）。
   - 中宫展示基础信息（姓名、真太阳时、五行局、命主身主、四柱）及 `本命 / 大限 / 流年 / 流月 / 流日` 快捷切换。
   - 核心交互：
     * 点击任意宫位时高亮该宫，并通过 `CustomPainter` 在中宫内绘制**三方四正连线**（本宫—对宫直线 + 三合宫三角虚线），同时微亮这四个关联宫位背景；
     * 在 `飞星盘` 模式下点击任意宫位，高亮显示该宫天干飞出的禄、权、科、忌落入哪四个宫位。
   - 底部附大限/流年快选条与悬浮「一键 AI 深度解盘」按钮（把当前本命+选中大限/流年 JSON 一起传给 AI）。

4. 其余专业盘面组件（保持同一套宣纸/墨玉配色体系）：
   - `qimen_grid_view.dart`：3×3 奇门九宫方盘，分层显示八神、九星、八门、天地盘干、空亡与马星角标，点击宫位高亮生克。
   - `liuyao_chart_view.dart`：顶部显示起卦干支/月建/日辰/空亡，主体为专业六爻竖排表（六神 | 伏神 | 本卦六亲纳甲世应 | 动变 | 变卦六亲纳甲）。
   - `vedic_chart_view.dart`：支持北印度菱形盘 / 南印度方形盘切换 + 行星度数表 + 可折叠 Vimshottari Dasha 时间轴。

5. 设置页与直连 LLM 客户端（`lib/screens/settings_screen.dart` & `lib/services/llm_client.dart`）：
   - 用 `flutter_secure_storage` 本地保存：API 模式（`Gemini 原生` / `OpenAI 兼容中转`）、`Base URL`、`API Key`、模型名、主题模式、默认解读风格（`balanced` 平衡客观 / `brutal_honest` 纯挑短板不画饼），附一键“测试连通性”。
   - 严格上下文隔离：每次调用仅加载当前选中的 1 个 Skill 规则文档 + 本地算好的确定性盘面 JSON，支持流式输出（SSE）与多轮追问。

6. 完整页面组装与看相隐私红线：
   - `home_screen.dart`：顶部一键切换本地生辰档案，中部 5 大分类 Tab（命理综合 / 周易三式 / 吠陀占星 / 塔罗 / 相术）展示 20 个 Skill 卡片，右上角入口进历史记录与设置页。
   - `chart_form_screen.dart` / `cast_screen.dart` / `tarot_screen.dart`：全部**离线优先**，点击排盘/起卦/抽牌后毫秒级渲染上述专业盘面或塔罗本地合图，下方提供“一键 AI 深度解读”按钮。
   - `kanxiang_screen.dart` + `lib/engines/kanxiang_painter.dart`：选面相/左手/右手/双手/体相，带取景引导遮罩，内存压缩长边 1280px（JPEG 85%）直发多模态 API 获取 0–1000 坐标，本地 Canvas 在内存原图上绘制左右分栏防重叠引线标注并支持 `InteractiveViewer` 双指缩放；**严禁自动落盘**，退出页面即清空原图内存。
   - `report_chat_screen.dart`：顶部可折叠查看对应的专业排盘组件，主体流式渲染 Markdown 报告，底部内置多轮追问输入框，文本历史自动存本地 SQLite。

请完成 `mobile/` 全部 UI 组件、页面与服务层编写，配置 Android 相机/相册/网络权限，运行 `flutter analyze` 和 Widget 测试，确保零错误与零布局溢出。
```

### 第 3 轮 Prompt：断网/联网双模式真机联调与分 ABI 瘦身打包 APK

```text
现在进入 Phase 3：完成断网/联网双模式端到端联调，重点验证专业盘面在手机竖屏下的清晰度与交互，并打包可直接安装到安卓手机的 Release APK。

1. 在 Android 模拟器或真机（按常见 1080×2400 及 1080×1920 竖屏分辨率测试）上验证以下链路并修复所有布局溢出、字体裁切、QuickJS 内存释放、FFI 加载或流式渲染问题：
   - **飞行模式（100% 离线）验证**：
     * 跑通 `bazi-ziwei`：检查「问真风格」专业细盘的 4 柱 + 大运/流年/流月/流日联动刷新与刑冲合害高亮；检查「吉真风格」4×4 十二宫方盘是否一屏完整展示无裁切、点击宫位三方四正连线是否精准、切换飞星盘与叠宫徽章是否正确；
     * 跑通 `qimen-forecast` 九宫盘、`dayan-yijing` / `liuyao-divination` 六爻竖排表与 `vedic-calculator` 星盘；
     * 跑通 `tarot` 三牌阵抽牌与本地 Canvas 合图双指缩放；
     * 离线查阅 SQLite 历史记录。
   - **联网直连 API 验证**（可先用内置 Mock 开关验证 UI，再用真实 API Key 验证）：
     * 从紫微/八字盘面点击“一键 AI 深度解盘”，跑通“纯挑短板模式”流式输出与基于原盘的多轮追问；
     * 跑通 `kanxiang` 上传测试图片 → 解析 0–1000 坐标 → 本地 Canvas 引线标注图展示与退出自动清空内存。
2. 针对长耗时多模态/长上下文请求，检查 Dio 超时（连接 15s、接收 120s）与断网友好提示（离线时仅禁用 AI 解读按钮并提示“已离线完成排盘，联网后可随时解读”）。
3. 配置 Android 应用图标、包名、混淆规则（保护 `flutter_js` 与 `sweph` 原生符号不被 R8 裁剪），执行：
   `flutter build apk --release --split-per-abi`
   输出 `app-arm64-v8a-release.apk` 的最终路径、体积，以及一份给朋友安装 APK 后配置 API Key 的 3 步说明。
```