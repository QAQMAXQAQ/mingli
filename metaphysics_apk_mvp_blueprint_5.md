# 全量 20 项命理术数 + 西洋星座 + 七政四余 Android App — 零后端纯本地 APK 架构与 Antigravity 提示词

面向 **自用 + 小圈子内测** 的 **零服务器、零远程数据库、单 APK 安装即用** 方案：用 **Google Antigravity** 把全部 **20 个命理/占卜/相术/塔罗/吠陀占星与印度占卜 Skill**，连同 **西洋占星（测测风格）** 与 **七政四余（果老星宗体系）** 完整装进一部安卓手机；UI 界面深度对标 **「问真八字」「吉真紫微斗数」「测测」**，并且 **所有术数均支持精细到「流日」级推演**。

* **离线可用**：所有起卦、排盘、星座星盘、七政四余星盘、印度卜卦盘、多牌组抽牌合图、古典原典与知识库原话检索、生辰档案与历史记录（本地 SQLite）**100% 在手机本地离线运行**，不买服务器、不搭后端。
* **全术数精细到流日**：无论八字、紫微、七政四余、西洋占星、印度吠陀（含印度占卜）、周易三式还是塔罗，均内置统一流日选择器（默认当日，支持切换任意日期或未来 7 日逐日推演）。
* **零 API Key 也能用（一键生成 AI 提示词）**：每个排盘/起卦/抽牌结果均内置 **「一键生成/复制 AI 提示词」**，自动打包确定性盘面与流日参数 + 命中的**知识库原话** + **古典书籍原句及出处** + **塔罗每张牌出处解析**，不配 API Key 也能直接粘贴到任意外部大模型（Gemini / DeepSeek / ChatGPT / Claude）获取有据可查的专业解析。
* **按需联网直连**：配好 API Key 后可在 App 内直连 Gemini API（或 OpenAI 兼容中转接口），实现流式深度解读、点击出处溯源原典/知识库原话，以及手相/面相多模态识别与本地引线标注。

## 一、全术数本地化引擎与流日推演方案

| 分组 | 包含 Skill / 体系 | 手机端本地离线执行方式 | 精细到「流日」的推演方式 |
| --- | --- | --- | --- |
| **1. 中式命理与星宗（3）** | `bazi-ziwei`、`mingyu`（含宿曜/人类图/玛雅历/卢恩/风水/黄历等 48 项）、**七政四余**（果老星宗独立引擎） | `iztro` + `lunar-javascript` + `mingyu` 走本地 QuickJS Bundle；**七政四余**复用手机端 `sweph` 计算七政四余黄道度、二十八宿入宿度、安命洞微大限与十干化曜 | 八字 **大运→流年→流月→流日柱**；紫微 **大限→流年→流月→流日叠宫+四化**；七政四余 **洞微大限→流年→流月→流日七政四余过宫行度** |
| **2. 西洋占星 / 星座（测测风格）** | 独立 `western-astro` 模块（融合 `mingyu` 占星体系 + 测测式星盘解析） | 复用手机端内置 `sweph`（Swiss Ephemeris C 库，回归黄道）离线计算精确度分、四轴、12 宫与相位 | **行运流日双轮盘（Daily Transit）**（内圈本命+外圈当日行运月亮过宫与精确相位）+ 次限/三限/合盘 |
| **3. 印度吠陀占星与印度占卜（8）** | 本命/合盘/校准：`vedic-calculator`、`vedic-reader`、`vedic-core`、`vedic-career`、`vedic-love`、`vedic-rectifier`、`vedic-synastry`；**印度占卜**：`vedic-prashna`（Prashna 即时提问盘 + Tajika + KP 1–249 报数卜卦） | Flutter `sweph`（Android ARM64 `libswe.so`，恒星黄道 Lahiri）本地计算本命/分盘与提问时刻盘（含 KP 1–249 子主星映射） | 本命：**Dasha 展开到流日（Sookshma）+ 当日 Gochara 过境与月亮 Nakshatra**；印度占卜：**按月亮过境与 Tajika Ithasala 推算未来 7–30 日流日应期窗口** |
| **4. 周易与三式占卜（8）** | `liuyao-divination`、`dayan-yijing`、`lianshan-yi`、`meihua-yishu`、`xiaoliuren-divination`、`qimen-forecast`、`liuren-skill`、`taiyi-skill` | `qimen-forecast` 走本地 QuickJS Bundle；其余 7 个纯数学/历法起卦脚本 1:1 转译为纯 Dart 本地引擎 | 支持按指定流日起盘，并生成 **未来 7–15 日流日应期推演表**（逐日标注日辰对用神的冲空/填实/冲墓/马星/生克与应期时辰） |
| **5. 多牌组塔罗牌阵（1）** | `tarot`（支持多副牌切换 + 本地 ZIP 扩展导入） | 纯 Dart 真随机 / SHA-256 校验码抽牌 + `dart:ui` Canvas 本地拼接所选牌组 78 张 WebP 原图 | 新增 **「每日一牌 / 流日运势牌阵」** 快捷模式（绑定当日日期与个人档案） |
| **6. 视觉相术（1）** | `tenpai-kanxiang`（面相 / 手相 / 骨相 / 体相） | 手机端直连多模态 API 输出特征与 0–1000 坐标 + Flutter `CustomPainter` 内存实时绘制防重叠引线标注（不落盘） | 结合当日流日干支与气色状态给出近期/当日行动注意事项 |

## 二、UI 设计与交互规范（对标问真八字 & 吉真紫微斗数 & 测测 & 果老星宗）

### 1. 全局视觉规范（新中式极简双主题 + 统一流日条）

* **默认浅色「宣纸朱砂」主题**（支持一键切换深色「墨玉鎏金」主题）：
  * 浅色：背景 `#F7F5F0`（温润宣纸）、卡片 `#FFFFFF`、细框线 `#E6E1D6`、墨黑主字 `#1F1D1A`、辅字 `#6E685F`、强调色 `#B85A3A`（朱砂棕）。
  * 深色：背景 `#121316`、卡片 `#1B1D22`、细框线 `#2C2F36`、米白主字 `#EDE9E0`、强调色 `#D4B483`（浅金）。
* **全局标准五行色**：木 `#2E7D47`（松绿）、火 `#C83E37`（朱红）、土 `#A67532`（赭黄）、金 `#C9921A`（鎏金）、水 `#2665A8`（靛蓝）。
* **紫微四化角标色**：化禄 `#2E7D47`、化权 `#C83E37`、化科 `#2665A8`、化忌 `#7A3E9D`（生年实心、运限/流日空心描边、自化带箭头）。
* **西洋占星相位色**：合相 `#A67532`、拱相(120°)/六合(60°) `#2665A8` 或 `#2E7D47`、刑相(90°)/冲相(180°) `#C83E37`。
* **全局统一流日选择条（`daily_transit_bar.dart`）**：嵌入所有排盘与占星页面，默认锁定“今日”，支持 `< 前一日 | 2026-12-21 丙午年 庚子月 xx日 | 后一日 >` 左右快切、日历点选及一键切换 **「今日 / 未来 7 日流日总览」**。

### 2. 八字专业排盘组件（对标「问真八字」`bazi_chart_view.dart`）

* **顶部三标签切换**：`基本信息`（真太阳时、节气交节、胎元/命宫/身宫、空亡、五行能量定量条形图） / `基本命盘` / `专业细盘`（默认）。
* **专业细盘多柱网格**：固定展示 `年柱 | 月柱 | 日柱 | 时柱`；点选下方时间轴后右侧自动扩展 `大运 | 流年 | 流月 | 流日` 联动列。每列自上而下严格对齐：**主星（十神）→ 天干（大字五行色）→ 地支（大字五行色）→ 藏干（附十神）→ 星运（十二长生）→ 自坐 → 空亡 → 纳音 → 神煞（胶囊标签）**。
* **刑冲合害与流日提醒**：表格下方自动计算并高亮展示原局与当前流日/流月/流年的天干五合、地支三合/六合/六冲/三刑/自刑/穿害，突出标出「天合地合」「天克地冲」等流日关键提醒。
* **底部四级联动时间轴**：横向可滚动的 `大运` → 点击展开 10 年 `流年` → 点击展开 12 `流月` → 点击展开当月 `流日`（带公历日期与干支），点选即时刷新上方细盘与流日分析参数。

### 3. 紫微斗数十二宫方盘（对标「吉真紫微斗数」`ziwei_chart_view.dart`）

* **手机端一屏完整展示 4×4 方盘**（四周 12 宫 + 中间 2×2 合并中宫，严禁底排 4 宫被裁切或需要上下滚动才能看全）。
* **顶部盘型切换胶囊**：`三合盘`（默认） / `飞星盘` / `四化盘`。
* **单宫格高密度清晰排版**：
  * 左上：主星（加粗高亮）+ 庙旺平陷亮度标记 + 四化角标（区分生年/大限/流年/流日四化）；
  * 右上：吉星与煞星（暗红/灰紫区分）；
  * 中下：杂曜、博士十二神、长生十二神（小字弱化）；
  * 底部栏：宫位干支 + 本命宫名与 `身` 字红标 + 大限岁数 + 叠宫彩色徽章（支持叠到 `大命`/`流命`/`月命`/`日命`）。
* **中宫信息与三方四正交互**：
  * 中宫展示基础信息及 `本命 / 大限 / 流年 / 流月 / 流日` 五级快捷切换。
  * **单击任意宫位**：该宫高亮，中宫通过 `CustomPainter` 实时绘制**三方四正连线**并同步提亮四个关联宫位；`飞星盘` 模式单击高亮宫干飞化落点。
  * **长按任意宫位**：弹出该宫主星格局的**古籍原赋 + 知识库原话 + 解析**抽屉。

### 4. 七政四余星盘组件（果老星宗体系 `qizheng_chart_view.dart`）

* **同心圆矢量星盘（`CustomPainter` 绘制，支持双指缩放与古宿/今宿切换）**：
  * 最外圈：**二十八宿不等距星宿刻度**（按七政五行着色：角木蛟、亢金龙等），精确标注每颗星体入宿度数；
  * 中外圈：**十二宫（子丑寅卯… / 命财兄田官奴迁疾夫子福相）**，标注宫主星、洞微大限岁数区间与神煞（禄勋、驿马、的煞、劫煞、空亡）；
  * 内圈：本命**七政**（日月金木水火土）与**四余**（罗睺、计都、紫气、月孛）精确度分与星情（逆/留/伏/迟/疾）；
  * 推运外环：切换 `本命 / 洞微大限 / 流年 / 流月 / 流日` 时，外环实时叠加**流日七政四余行度与过宫**（一目了然当日太阴、太阳与五纬冲照本命何宫何宿）。
* **星盘下方专业参数表**：七政四余十一曜参数表（星体 | 落宫 | 入宿度 | 恩用仇难 | 庙旺殿垣 | 逆留伏 | 十干化曜）+ **当日流日行限速览卡**；点击任意星体、二十八宿或格局即弹出《果老星宗（张果星宗）》《星学大成》《星平会海》原典出处与白话解析。

### 5. 西洋占星 / 星座星盘组件（对标「测测」`astro_chart_view.dart`）

* **顶部盘型切换**：`本命盘` / `行运流日盘（双轮 Transit）` / `次限/三限盘` / `太阳返照` / `双人合盘（比较盘/组合盘/马克思盘）`。
* **矢量圆形星盘（`CustomPainter` 高清绘制，支持双指缩放）**：
  * 外圈：12 星座黄道 360° 刻度与星座符号（按火/土/风/水四元素着色）；
  * 中圈：12 宫位分割线与宫头度数（默认 Placidus 宫制，支持切换 Whole Sign 整宫制），突出标注 `ASC / DSC / MC / IC` 四轴；
  * 内圈：太阳、月亮、水金火木土天海冥、南北交点、凯龙、婚神、莉莉丝的精确度分与 `R` 逆行角标（在**行运流日盘**模式下，外圈叠加显示当日实时行运行星）；
  * 中心：精确相位连线网（合 0° / 六合 60° / 刑 90° / 拱 120° / 冲 180°），可勾选过滤主要/次要相位。
* **测测式参数与流日运势卡片**：
  * **流日星象速览卡**：自动列出当日月亮所在星座与过境本命宫位、当日行运行星与本命盘形成的精确相位（含入相/出相与容许度），以及当日事业/情感/情绪/行动关键词；
  * **行星参数表 + 相位矩阵表 + 四元素/三模式能量条**：点击任意行星落座、落宫或相位，弹出西洋占星典籍（《四书》《基督教占星术》及现代心理占星要点）与 `mingyu` 知识库原话解析。

### 6. 印度吠陀占星与独立「印度占卜」专页（`vedic_chart_view.dart` + `vedic_prashna_screen.dart`）

* **吠陀本命/合盘/运势**：支持北印度菱形盘 / 南印度方形盘一键切换，展示 D1/D9/D10 分盘、27 星宿（Nakshatra）与行星度数表，下方附**展开到流日（Sookshma）的四级 Vimshottari Dasha 时间轴**及**当日 Gochara 过境卡片**。
* **独立「印度占卜（Prashna 提问盘）」专页（`vedic_prashna_screen.dart`）**：
  * 支持两种印度经典占卜起盘模式：
    1. **古典即时提问盘（Shatpanchasika 标准层 + Tajika 接触相位）**：输入具体问题，自动取当前精确时间与经纬度离线起盘，展示提问上升点（Prashna Lagna）、月亮力量、主客宫主星联系（Ithasala / Easarapha）；
    2. **KP 1–249 报数卜卦（Krishnamurti Paddhati Horary）**：输入 1–249 之间的直觉数字（或一键随机生成），自动映射对应星宿子主星（Sub-Lord）起 KP 卜卦盘。
  * **流日应期推演卡**：基于提问盘行星与月亮过境（Gochara）自动标出未来 7–30 日关键成事/转折流日；点击盘中行星、星宿或 Tajika 格局直接弹出《Shatpanchasika（五十六颂）》《Prashna Marga（提问之道）》与 `vedic-prashna` 知识库原话解析。

### 7. 多牌组塔罗与周易三式盘面

* **多副塔罗牌体系（`tarot_screen.dart` + `tarot_deck_registry.dart`）**：
  * **内置多套公版经典牌组**（WebP 压缩打包）：**莱德·韦特（RWS 1909 公版）**、**马赛塔罗（Tarot de Marseille 公版）**、**维斯康蒂（Visconti-Sforza 公版）**，顶部一键切换并联动对应体系解析口径；
  * **手机本地导入自定义牌组**：支持在「牌组管理」中选择手机本地 `.zip` 包（`manifest.json` + `00.webp`~`77.webp`）解压到应用私有目录，零代码无限扩充牌组；
  * **流日指引 + 单牌典籍解析抽屉**：支持一键抽「今日流日一牌」，抽牌后点击任意一张牌即展示高清大图、画面象征物拆解、占星/元素/卡巴拉对应、正逆位牌义及《塔罗图钥》等典籍原话出处。
* **奇门遁甲 / 三式（`qimen_grid_view.dart`）**：3×3 九宫方盘，支持按流日切入排盘与展示**流日应期窗口表**（按 `qimen-timing` 规则精确到具体日辰与时辰），长按宫位查《奇门法窍》与知识库原话。
* **六爻 / 大衍 / 连山 / 梅花（`liuyao_chart_view.dart`）**：专业六爻竖排表 + 底部**未来 7–15 日流日应期推演条**（逐日高亮对用神形成冲空、填实、生扶、克合的日辰），点击卦名/动爻查《周易》本经原文与解析。

### 8. 双层出处溯源（七大古典原典 + 知识库原话）与「一键生成 AI 提示词」

* **双层离线典籍与知识库溯源引擎（`knowledge_index.dart` + `knowledge_citation_sheet.dart`）**：
  * **知识库原话层**：扫描 20 个 Skill 全部 `SKILL.md` / `references/` / `local-docs/`，逐字保留原文并标明精确文件与章节。
  * **七大古典书籍原典层（`assets/classics/` 结构化离线 JSON）**：
    * **八字原典（`bazi_classics.json`）**：《渊海子平》《三命通会》《滴天髓》《穷通宝鉴》《子平真诠》；
    * **紫微原典（`ziwei_classics.json`）**：《紫微斗数全书》《紫微斗数全集》《骨髓赋》《太微赋》《诸星问答论》；
    * **七政四余原典（`qizheng_classics.json`）**：《张果星宗（果老星宗）》《星学大成》《星平会海》《琴堂指金歌》——涵盖十一曜入宫/入宿、恩用仇难、经典格局与行限断法；
    * **周易与三式原典（`yijing_sanshi_classics.json`）**：《周易》64 卦 384 爻完整卦辞/彖传/象传/爻辞、朱熹《易学启蒙》、《增删卜易》《卜筮正宗》《梅花易数》《大六壬毕法赋》《奇门法窍》《太乙金镜式经》；
    * **西洋占星原典（`western_astro_classics.json`）**：托勒密《四书（Tetrabiblos）》、William Lilly《基督教占星术（Christian Astrology）》及现代占星行星/宫位/相位/流日行运解析库；
    * **印度占星与印度占卜原典（`vedic_classics.json`）**：*Brihat Parashara Hora Shastra (BPHS)*、*Phaladeepika*、*Shatpanchasika*（五十六颂）、*Prashna Marga*（提问之道）、*Tajika Nilakanthi* 及 27 星宿与 KP 1–249 规则出处解析；
    * **塔罗 78 张单牌典籍库（`tarot_78_classics.json`）**：覆盖 22 大阿卡纳 + 56 小阿卡纳，含 A.E. Waite《塔罗图钥》（1910 公版）原文出处、马赛/托特要点、象征物拆解与正逆位解析。
* **一键生成/复制 AI 提示词（`prompt_builder.dart` + `prompt_export_sheet.dart`）**：
  * 所有模块底部固定并排提供 **「一键生成 AI 提示词」** 与 **「AI 深度解盘」**（前者 100% 离线免 API Key）。
  * 支持勾选：解读风格（`平衡客观` / `纯挑短板不画饼` / `学术溯源`）、时间粒度（`仅本命/原卦` / `精细到指定流日` / `未来 7 日逐日流日推演`）、附带依据（`知识库原话`、`古典原典原文`、`塔罗单牌典籍`）。
  * 强制反编造红线：要求 AI 每条关键断语附 `[古籍: 书名·卷目]` 或 `[知识库: 文件名 §章节]`，严禁捏造未提供的古籍原句。

## 三、零后端纯本地仓库目录结构

```text
shushu-local-apk/
├── skills_source/                      # 解压放入原始 20 个 Skill 目录
├── scripts/
│   ├── build_knowledge_index.py        # 构建期脚本：提取 20 个 Skill 原话并生成 knowledge_index.json
│   └── build_tarot_decks.py            # 构建期脚本：多套公版塔罗牌转 WebP 与 manifest 生成
├── js_engines/                         # 仅构建期使用：esbuild 打包 iztro / lunar-javascript / mingyu / qimen
│   ├── package.json
│   ├── entry.js
│   └── build_bundle.sh                 # 输出到 mobile/assets/js/engines.bundle.js
└── mobile/                             # 纯 Flutter 3.x Android 客户端（无任何服务端依赖）
    ├── pubspec.yaml                    # flutter_js, sweph, sqflite, dio, flutter_markdown, image_picker, flutter_image_compress, flutter_secure_storage, share_plus, archive, file_picker
    ├── assets/
    │   ├── js/engines.bundle.js        # 离线 JS 排盘核心
    │   ├── skills/                     # 20 个 Skill 原始规则文档 + knowledge_index.json
    │   ├── classics/                   # 七大古典原典与单牌典籍库
    │   │   ├── bazi_classics.json
    │   │   ├── ziwei_classics.json
    │   │   ├── qizheng_classics.json       # 果老星宗 / 星学大成 / 星平会海 / 琴堂指金歌
    │   │   ├── yijing_sanshi_classics.json
    │   │   ├── western_astro_classics.json # 托勒密《四书》/《基督教占星术》+ 12星座/行星/宫位/相位/流日行运解析
    │   │   ├── vedic_classics.json         # BPHS / 果报明灯 / 五十六颂 / Prashna Marga / Tajika / 27星宿解析
    │   │   └── tarot_78_classics.json
    │   └── tarot_decks/                # 多套内置公版塔罗牌组（rws_1909 / marseille / visconti）
    └── lib/
        ├── main.dart
        ├── theme/app_theme.dart        # 宣纸浅色 / 墨玉深色 + 五行色 + 四化角标色 + 占星相位色
        ├── config/app_settings.dart    # API Key / 中转 Base URL / 模型 / 主题 / 风格 / 默认塔罗牌组
        ├── db/local_db.dart            # SQLite：profiles 生辰档案表、records 历史与追问表
        ├── registry/
        │   ├── skill_registry.dart     # 20 个 Skill + 西洋占星 + 七政四余统一注册表
        │   └── tarot_deck_registry.dart# 内置多牌组 + 本地 ZIP 扩展牌组管理器
        ├── engines/
        │   ├── js_bridge.dart          # QuickJS 桥接（八字紫微含流日 / mingyu / 奇门）
        │   ├── qizheng_engine.dart     # sweph 七政四余引擎（十一曜/二十八宿入宿度/安命洞微大限/十干化曜/流日行度）
        │   ├── astro_engine.dart       # sweph 回归黄道引擎（测测式本命盘 / 行运流日双轮盘 / 次限三限 / 双人合盘）
        │   ├── vedic_engine.dart       # sweph 恒星黄道引擎（吠陀本命 + 流日 Dasha & Gochara + 印度占卜 Prashna / Tajika / KP 1–249）
        │   ├── divination_engine.dart  # 纯 Dart 周易三式引擎（含未来 7–15 日流日应期日辰推演表）
        │   ├── tarot_engine.dart       # 多牌组真随机/校验码抽牌 + 流日一牌 + dart:ui 本地合图
        │   └── kanxiang_painter.dart   # 内存原图左右分栏防重叠引线标注渲染器
        ├── services/
        │   ├── knowledge_index.dart    # 双层离线检索引擎（知识库原话 + 七大古典原典 JSON）
        │   ├── prompt_builder.dart     # 统一 Prompt 组装器（支持「精细到流日 / 未来7日」+ 原话/古籍出处 + 反编造约束）
        │   └── llm_client.dart         # 手机端直连 Gemini API / OpenAI 兼容中转客户端
        ├── widgets/
        │   ├── daily_transit_bar.dart        # 全局统一流日选择器（前一日/当日/后一日/日历/未来7日）
        │   ├── knowledge_citation_sheet.dart # 双栏溯源抽屉：古典原典+解析 / 知识库原话 / 塔罗单牌典籍
        │   ├── prompt_export_sheet.dart      # 「一键生成/预览/复制/分享 AI 提示词」底部抽屉
        │   └── charts/
        │       ├── bazi_chart_view.dart      # 对标「问真八字」：专业细盘 + 刑冲合害 + 四级流日联动时间轴
        │       ├── ziwei_chart_view.dart     # 对标「吉真紫微斗数」：一屏 4×4 十二宫方盘 + 三方四正 + 飞星 + 流日叠宫
        │       ├── qizheng_chart_view.dart   # 七政四余同心圆星盘（二十八宿+十二宫+洞微大限+流日过宫行度）
        │       ├── astro_chart_view.dart     # 对标「测测」：圆形矢量本命/行运流日双轮盘 + 相位网 + 元素能量条
        │       ├── qimen_grid_view.dart      # 3×3 奇门九宫方盘 + 流日应期窗口表
        │       ├── liuyao_chart_view.dart    # 专业六爻竖排表 + 流日日辰应期推演条
        │       └── vedic_chart_view.dart     # 吠陀北/南印度星盘（通用本命与 Prashna 提问盘）+ 流日 Dasha & Gochara
        └── screens/
            ├── home_screen.dart        # 顶部档案切换 + 6 大分类 Tab（含七政四余、西洋星座、印度占卜）+ 今日流日入口
            ├── settings_screen.dart    # API / 中转 / 主题 / 塔罗牌组管理
            ├── tarot_decks_screen.dart # 多牌组切换 + 本地 ZIP 导入自定义牌组
            ├── chart_form_screen.dart  # 八字紫微 / 七政四余 / 西洋星座 / mingyu / 吠陀本命合盘统一排盘页
            ├── vedic_prashna_screen.dart # 独立「印度占卜」页：Prashna 即时提问盘 + Tajika + KP 1–249 报数卜卦
            ├── cast_screen.dart        # 周易与三式起卦页
            ├── tarot_screen.dart       # 多牌组抽牌 + 流日一牌 + 单牌典籍解析
            ├── kanxiang_screen.dart    # 拍照引导 + 内存压缩 + 本地引线标注（不落盘）
            └── report_chat_screen.dart # 可折叠盘面 + 可点古籍/知识库出处的流式 Markdown + 多轮追问
```

## 四、直接喂给 Google Antigravity 的 3 阶段完整提示词

> **使用方式**：在 Antigravity 新建工作区 `shushu-local-apk`，把解压后的 20 个技能目录放到 `skills_source/` 下，然后**按顺序分 3 轮**把下面三段 Prompt 依次发给 Antigravity Agent。

### 第 1 轮 Prompt：构建离线全术数引擎（含七政四余、测测式西洋占星、印度占卜 Prashna/KP 与全模块流日）、七大古典原典索引与 Prompt 组装器

```text
你要帮我构建一个“零后端、零远程数据库、完全在安卓手机本地运行排盘、原典溯源与存储”的全功能命理术数 Android App（Flutter 3.x），覆盖 20 个术数 Skill（含印度吠陀与印度占卜 Prashna）+ 对标「测测」的西洋占星/星座系统 + **七政四余（果老星宗体系）**，且**所有术数均支持精细到「流日」级推演**。即使不配 API Key，也能离线排盘、查阅古典书籍原典与知识库原话，并一键生成完整 AI 提示词复制到外部大模型使用。

本轮（Phase 1）先完成全部本地确定性引擎（含七政四余、西洋占星、印度占卜 Prashna/KP 1–249 及全模块流日计算）、七大古典原典与知识库原话索引、多牌组塔罗系统、统一 Prompt 组装器与本地 SQLite 数据层，并确保断网状态下全部单元测试 100% 通过。

【核心工程纪律（必须严格遵守）】
1. 绝对零后端：不要创建任何 FastAPI、Express、Docker 或远程数据库代码。
2. 严禁让大模型编造排盘、干支、星盘度数、入宿度、紫微星曜、卦象、印度卜卦盘、抽牌结果或古籍原文：所有计算（含流日）必须由本地确定性引擎产出，所有引用的知识库原话与古典典籍必须来自本地结构化索引。
3. 精准对齐原技能脚本：先扫描 `skills_source/` 下全部 20 个技能目录核对字段。

【本轮需要实现的模块】
1. 离线 JS 排盘 Bundle（`js_engines/` → `mobile/assets/js/engines.bundle.js`）：
   - 使用 `esbuild` 将 `iztro`、`lunar-javascript`、`mingyu`（纯离线排盘核心）及 `skills_source/qimen-forecast/runtime/` 打包成无 Node.js 原生依赖的 Bundle。
   - `bazi-ziwei` 必须支持传入任意目标日期 `targetDate`（默认今日）并输出完整的**流日级**数据：八字四柱 + 大运/流年/流月/**流日柱**（含当日与原局的刑冲合害与神煞）；紫微十二宫本命 + 大限/流年/流月/**流日叠宫与流日四化**（及宫干飞化/自化）。
   - 编写 `lib/engines/js_bridge.dart`（`flutter_js` QuickJS），封装 `runBaziZiwei(...)`、`runMingyu(...)`、`runQimen(...)`。
2. 七政四余离线引擎（`lib/engines/qizheng_engine.dart`）：
   - 复用 Flutter `sweph`（Android ARM64 Swiss Ephemeris C 库）离线计算果老星宗体系：
     * **七政**（日月金木水火土）与 **四余**（罗睺北交点、计都南交点、月孛真远地点、紫气按传统 28 年周期精确历元公式推算并标明口径）的黄道度数与星情（逆/留/伏/迟/疾）；
     * **二十八宿入宿度数**（支持古宿/今宿切换）、太阳过宫+生时立命/安身、洞微大限岁数区间、十干化曜（天禄/天暗/天福/天耗/天荫/天贵/天刑/天印/天囚/天权）、恩用仇难生克关系、庙旺殿垣及核心果老神煞；
     * **流日行度**：传入任意 `targetDate`（支持单日或未来 7 日），计算当日七政四余过宫行度、入宿度与对本命星曜/命宫的同宫/对冲/三合关系。
3. 测测式西洋占星与流日行运引擎（`lib/engines/astro_engine.dart`）：
   - 复用 `sweph`（回归黄道 Tropical Zodiac，Placidus / Whole Sign），离线计算本命盘（日月八大行星+南北交点/凯龙/婚神/莉莉丝精确度分、逆行、四轴、相位矩阵、四元素/三模式能量）、**流日行运双轮盘（Daily Transit）**（支持单日与未来 7 日）、次限/三限、太阳返照与双人合盘。
4. 印度吠陀占星与印度占卜引擎（`lib/engines/vedic_engine.dart`）：
   - 基于 `sweph`（Lahiri 恒星黄道）实现两条离线管线：
     * **吠陀本命/合盘/校准**：D1/D9/D10 + 展开到流日（Sookshma）的四级 Vimshottari Dasha + 当日 Gochara 过境与月亮 Nakshatra；
     * **印度占卜（对齐 `vedic-prashna`）**：① **Prashna 即时提问盘**（Shatpanchasika 标准层 + Tajika Ithasala/Easarapha 相位）；② **KP 1–249 报数卜卦**（1–249 映射星座/星宿/Sub-Lord 起盘）；输出未来 7–30 日流日应期窗口。
5. 纯 Dart 周易与三式引擎（`lib/engines/divination_engine.dart`）：
   - 1:1 用纯 Dart 实现 `dayan-yijing`（非对称概率 1/16、5/16、7/16、3/16）、`liuyao-divination`、`meihua-yishu`、`xiaoliuren-divination`、`lianshan-yi`、`liuren-skill`、`taiyi-skill`，并自动生成起卦日起**未来 15 天流日应期日辰推演表**。
6. 多牌组塔罗离线引擎（`lib/registry/tarot_deck_registry.dart`、`lib/engines/tarot_engine.dart`、`scripts/build_tarot_decks.py`）：
   - 支持内置多套公版牌组（`rws_1909` 莱德·韦特、`marseille` 马赛塔罗、`visconti` 维斯康蒂）+ 手机本地导入自定义 78 张牌 `.zip` 包；支持自动真随机、SHA-256 校验码自选与「流日指引/每日一牌」，并用 `dart:ui` Canvas 本地合成牌阵合图。
7. 双层典籍出处与知识库原话索引（`scripts/build_knowledge_index.py`、`mobile/assets/classics/*.json`、`lib/services/knowledge_index.dart`）：
   - **知识库原话层**：扫描 20 个 Skill 的全部 `SKILL.md` 与 `references/`（含 `qimen-forecast/references/local-docs/` 与 `vedic-prashna/`），逐字保留原话生成 `knowledge_index.json`。
   - **七大古典原典库（`mobile/assets/classics/`，每条含 `book`、`chapter`、`original_text`、`explanation`、`keywords`）**：
     * `bazi_classics.json`：《渊海子平》《三命通会》《滴天髓》《穷通宝鉴》《子平真诠》；
     * `ziwei_classics.json`：《紫微斗数全书》《骨髓赋》《太微赋》《诸星问答论》；
     * `qizheng_classics.json`：《张果星宗（果老星宗）》《星学大成》《星平会海》《琴堂指金歌》（十一曜入宫入宿、恩用仇难、经典格局与行限）；
     * `yijing_sanshi_classics.json`：**全部 64 卦及 384 爻《周易》本经原文**及《易学启蒙》《增删卜易》《梅花易数》《大六壬毕法赋》《奇门法窍》；
     * `western_astro_classics.json`：托勒密《四书（Tetrabiblos）》、William Lilly《基督教占星术》及现代占星行星/宫位/相位/流日行运解析；
     * `vedic_classics.json`：*BPHS*、*Phaladeepika*、*Shatpanchasika*（五十六颂）、*Prashna Marga*（提问之道）、*Tajika Nilakanthi* 及 27 星宿与 KP 1–249 解析；
     * `tarot_78_classics.json`：**全部 78 张塔罗牌**逐张典籍出处与解析（《塔罗图钥》1910 公版、马赛/托特体系要点、象征拆解与正逆位牌义）。
8. 统一 Prompt 组装器（`lib/services/prompt_builder.dart`）与本地 SQLite（`lib/db/local_db.dart`）：
   - 支持切换时间粒度（`仅本命/原卦` / `精细到指定流日` / `未来 7 日逐日流日推演`）与风格（`balanced` / `brutal_honest` / `academic_cited`），注入确定性盘面与流日参数 + 命中的知识库原话 + 古典原典原句，强制标注 `[古籍: 书名·卷目]` / `[知识库: 文件名 §章节]` 且严禁捏造未提供的古籍原句。
9. 编写完整 `flutter test` 单元测试：校验 2000-05-23 00:45 早子时男命八字（庚辰 辛巳 辛巳 戊子）、紫微（金四局命宫辛巳天机）、七政四余（太阳入宿度/立命/十一曜/流日行度）、西洋星盘（ASC 双鱼、太阳双子、月亮摩羯）、印度占卜 Prashna 与 KP 1–249、64 卦 384 爻、78 张塔罗典籍与 Prompt 组装。

请先列出目录检查与实现计划，再直接编码并运行所有单元测试直到全部通过。
```

### 第 2 轮 Prompt：构建对标「问真八字 / 吉真紫微 / 测测 / 果老星宗」的专业 UI、印度占卜专页、全局流日条、典籍溯源抽屉与一键生成 AI 提示词

```text
Phase 1 的本地离线引擎（含七政四余、西洋占星、印度占卜 Prashna/KP 与全模块流日）、七大古典原典与知识库原话索引、多牌组塔罗引擎、Prompt 组装器与 SQLite 数据层已通过测试。现在进入 Phase 2：构建完整 Flutter Android UI、全局流日交互、七政四余同心圆盘、独立印度占卜专页、双层典籍溯源抽屉、「一键生成/复制 AI 提示词」抽屉、直连 LLM 客户端与内存看相引线标注器。

【视觉风格与专业排盘 UI 规范（核心要求，请严格还原）】
1. 主题、配色与全局流日条（`lib/theme/app_theme.dart` & `lib/widgets/daily_transit_bar.dart`）：
   - 默认浅色「宣纸朱砂」（背景 `#F7F5F0`、卡片 `#FFFFFF`、细框线 `#E6E1D6`、主字 `#1F1D1A`、朱砂 `#B85A3A`），支持设置页切换深色「墨玉鎏金」（背景 `#121316`、卡片 `#1B1D22`、浅金 `#D4B483`）。
   - 统一五行色（木 `#2E7D47`、火 `#C83E37`、土 `#A67532`、金 `#C9921A`、水 `#2665A8`）、紫微四化角标色（禄绿/权红/科蓝/忌紫）、占星相位色（合赭/拱六蓝绿/刑冲红）。
   - `daily_transit_bar.dart`：嵌入所有排盘与占星页面，支持 `< 前一日 | 公历日期+干支 | 后一日 >` 滑动切换、日历选日及一键切换「单日流日 / 未来 7 日流日推演」。

2. 八字专业排盘组件（对标「问真八字」`lib/widgets/charts/bazi_chart_view.dart`）：
   - 顶部 3 标签：`基本信息` / `基本命盘` / `专业细盘`（默认）；精确对齐网格含 `年|月|日|时` + 动态联动 `大运|流年|流月|流日`；下方显示刑冲合害与流日天合地合/天克地冲提醒；底部四级联动时间轴；点击十神/神煞/刑冲弹出《渊海子平》《三命通会》《滴天髓》等古籍原文与知识库原话。

3. 紫微斗数十二宫方盘组件（对标「吉真紫微斗数」`lib/widgets/charts/ziwei_chart_view.dart`）：
   - 手机竖屏**一屏完整显示 4×4 十二宫方盘**（零裁切、零溢出），顶部切换 `三合盘 / 飞星盘 / 四化盘`；单宫格清晰分主星亮度四化、吉煞星、杂曜十二神、底栏干支宫名大限与叠宫徽章（支持叠到 `日命`/`日财`/`日官`）；中宫支持五级流日切换，单击绘制**三方四正连线**（飞星模式高亮四化落点），长按弹出《紫微斗数全书》《骨髓赋》《太微赋》原赋出处与知识库原话。

4. 七政四余同心圆星盘组件（`lib/widgets/charts/qizheng_chart_view.dart`）：
   - 用 `CustomPainter` 绘制高清同心圆星盘（支持 `InteractiveViewer` 双指缩放与古宿/今宿切换）：最外圈二十八宿不等距刻度（按五行着色）、中外圈十二宫与洞微大限岁数及神煞、内圈本命七政四余精确入宿度与星情（逆/留/伏/迟/疾）、最外推运环实时叠加当日**流日七政四余过宫行度**。
   - 星盘下方展示十一曜参数表（落宫、入宿度、恩用仇难、庙旺殿垣、十干化曜）与流日行限速览卡；点击任意星曜/星宿/格局弹出《果老星宗》《星学大成》《星平会海》原典出处与解析。

5. 西洋占星 / 星座星盘组件（对标「测测」`lib/widgets/charts/astro_chart_view.dart`）：
   - 顶部切换：`本命盘` / `行运流日盘（双轮 Transit）` / `次限/三限盘` / `太阳返照` / `双人合盘`。
   - `CustomPainter` 绘制高清矢量圆形星盘（支持双指缩放）：12 星座 360° 刻度、Placidus/Whole Sign 12 宫与 ASC/DSC/MC/IC 四轴、日月八大行星及南北交点/凯龙/婚神/莉莉丝度分与 `R` 逆行标、中心相位连线网。
   - 下方展示今日流日星象速览卡、行星参数表、相位矩阵表、四元素/三模式能量条；点击行星/相位查《四书》《基督教占星术》出处与 `mingyu` 知识库原话。

6. 印度吠陀占星与独立「印度占卜」专页（`vedic_chart_view.dart` + `vedic_prashna_screen.dart`）：
   - `vedic_chart_view.dart`：北/南印度星盘切换 + 27 星宿/度数表 + 展开到流日（Sookshma）的四级 Dasha 与当日 Gochara 过境卡。
   - `vedic_prashna_screen.dart`：独立印度占卜页，支持切换「Prashna 即时提问盘（Shatpanchasika + Tajika）」与「KP 1–249 报数卜卦」；离线渲染提问盘、Tajika 相位卡与未来 7–30 日流日应期窗口；点击查《五十六颂》《Prashna Marga》原典与 `vedic-prashna` 知识库原话。

7. 多牌组塔罗页 & 周易三式盘面：
   - `tarot_screen.dart` + `tarot_decks_screen.dart`：内置多牌组切换（韦特/马赛/维斯康蒂）+ 本地导入自定义 `.zip` 牌组；支持“流日一牌”与多牌阵合图，点击单牌查《塔罗图钥》/马赛/托特出处与正逆位解析。
   - `qimen_grid_view.dart`（3×3 九宫盘 + 流日应期窗口表）、`liuyao_chart_view.dart`（六爻竖排表 + 未来 15 日流日日辰应期推演条，点击卦/爻查《周易》64 卦 384 爻原文）。

8. 双层溯源抽屉、一键生成 AI 提示词、首页、设置页与看相红线：
   - `knowledge_citation_sheet.dart`（古典原典 / 知识库原话双栏抽屉）与 `prompt_export_sheet.dart`（全模块底部「一键生成 AI 提示词」，免 API Key 离线可用，支持勾选本命/指定流日/未来 7 日逐日推演、古典原典、知识库原话并一键复制或系统分享）。
   - `home_screen.dart`：顶部档案切换 + 「今日流日速览」快捷卡 + 6 大分类 Tab（中式命理与星宗 / 西洋星座 / 印度吠陀与占卜 / 周易三式 / 多牌组塔罗 / 视觉相术）。
   - `settings_screen.dart` & `llm_client.dart` & `report_chat_screen.dart`（流式 Markdown 中 `[古籍: ...]` / `[知识库: ...]` 可点直连原文抽屉）& `kanxiang_screen.dart`（内存引线标注、严禁原图落盘）。

请完成 `mobile/` 全部 UI 组件、页面与服务层编写，配置 Android 相机/相册/文件选择/网络权限，运行 `flutter analyze` 和 Widget 测试，确保零错误与零布局溢出。
```

### 第 3 轮 Prompt：断网/联网双模式真机联调（问真/吉真/测测/七政四余/印度占卜全验收）与打包 Release APK

```text
现在进入 Phase 3：完成断网/联网双模式端到端联调，重点验证全部专业盘面（问真八字、吉真紫微、七政四余同心圆盘、测测西洋星盘、印度吠陀与印度占卜）、全术数流日推演、七大古典原典与知识库原话溯源、多牌组塔罗及一键生成 AI 提示词，并打包可直接安装到安卓手机的 Release APK。

1. 在 Android 模拟器或真机（1080×2400 及 1080×1920 竖屏）上逐项验证并修复所有 UI 溢出、星盘文字重叠、QuickJS 内存释放或 FFI 加载问题：
   - **飞行模式 + 零 API Key（100% 离线）验证**：
     * 跑通 `bazi-ziwei`：切到任意**流日**，验证问真细盘流日柱与刑冲合害刷新、吉真 4×4 方盘一屏无裁切 + 三方四正连线 + 流日叠宫四化，并点击查看《渊海子平》/《紫微斗数全书》原典与知识库原话；
     * 跑通 **七政四余**：验证同心圆二十八宿刻度、古宿/今宿切换、十一曜入宿度、洞微大限与**流日七政四余过宫行度**无重叠，点击星曜/格局可查《果老星宗》《星学大成》原典出处；
     * 跑通 `western-astro`（测测风格）：验证圆形本命盘、**行运流日双轮盘（Daily Transit）**、相位连线网与四元素能量条渲染清晰无重叠，点击行星/相位可查《四书》等出处解析；
     * 跑通 **印度占卜（`vedic-prashna`）** 与吠陀本命：验证 Prashna 即时提问盘、KP 1–249 报数卜卦起盘、流日 Dasha/Gochara 与未来流日应期卡，并点击查看《五十六颂》《Prashna Marga》原典与知识库原话；
     * 跑通 `qimen-forecast` / `liuyao-divination` / `dayan-yijing`（验证未来 15 日流日应期表及《周易》64 卦 384 爻原文查看）；
     * 跑通 `tarot`：切换内置牌组 + 导入一个自定义 `.zip` 牌组，抽「流日一牌」与三牌阵，验证合图双指缩放与点击单牌查《塔罗图钥》出处解析；
     * 点击「一键生成 AI 提示词」，勾选 **“精细到指定流日 / 未来 7 日逐日推演 + 古典原典 + 知识库原话”**，验证一键复制内容结构完整、无占位符；
     * 离线查阅 SQLite 历史记录。
   - **联网直连 API 验证**（先 Mock 后真 Key）：
     * 跑通八字/紫微/七政四余/西洋星座/印度占卜的流日深度流式解读，验证 `[古籍: ...]` 与 `[知识库: ...]` 胶囊点击溯源原文与多轮追问；
     * 跑通 `kanxiang` 上传测试图 → 解析 0–1000 坐标 → 本地 Canvas 引线标注图展示与退出自动清空内存。
2. 检查 Dio 超时（连接 15s、接收 120s）与断网友好提示（离线或未配 API Key 时引导使用「一键生成 AI 提示词」）。
3. 配置 Android 应用图标、包名、混淆规则（保护 `flutter_js` 与 `sweph` 原生符号不被 R8 裁剪），执行：
   `flutter build apk --release --split-per-abi`
   输出 `app-arm64-v8a-release.apk` 的最终路径、体积，以及一份给朋友安装 APK 后的 3 步使用说明（含免 API Key 复制提示词、自定义塔罗牌组 ZIP 导入、配置 API Key 直连用法）。
```