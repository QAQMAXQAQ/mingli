# 全量 20 项命理术数 Android App — 零后端纯本地 APK 架构与 Antigravity 提示词

面向 **自用 + 小圈子内测** 的 **零服务器、零远程数据库、单 APK 安装即用** 方案：用 **Google Antigravity** 把全部 **20 个命理/占卜/相术/塔罗/吠陀占星 Skill** 完整装进一部安卓手机。

- **离线可用**：所有起卦、排盘、抽牌、塔罗牌阵合图、生辰档案与历史记录（本地 SQLite）**100% 在手机本地离线运行**，不买服务器、不搭后端。
- **按需联网**：仅在需要 **AI 结合规则写深度长文解读** 或 **上传照片做手相/面相视觉识别** 时，由手机端直连 Gemini API（或自定义 OpenAI/Gemini 兼容中转地址）。

## 一、全部 20 个 Skill 的本地化引擎方案

| 分组 | 包含 Skill（共 20 个） | 手机端本地离线执行方式 | 前端复用的交互模板 |
| --- | --- | --- | --- |
| **1. 中式命理与综合（2）** | `bazi-ziwei`、`mingyu`（含西洋占星/宿曜/人类图/玛雅历/卢恩/风水/黄历等 48 项） | `esbuild` 打包 `iztro` + `lunar-javascript` + `mingyu` 为单文件 JS Bundle，手机端用 `flutter_js`（QuickJS）离线直跑 | **生辰档案模板**（选人 + 选模式：全盘/挑短板/流年） |
| **2. 周易与三式占卜（8）** | `liuyao-divination`、`dayan-yijing`、`lianshan-yi`、`meihua-yishu`、`xiaoliuren-divination`、`qimen-forecast`、`liuren-skill`、`taiyi-skill` | `qimen-forecast` 走本地 QuickJS Bundle；其余 7 个纯数学/历法起卦脚本 1:1 转译为纯 Dart 本地引擎（毫秒级、零依赖） | **问题起卦模板**（离线秒出卦象与基础卦辞，一键联网 AI 深解） |
| **3. 印度吠陀占星全套（8）** | `vedic-calculator`、`vedic-reader`、`vedic-core`、`vedic-career`、`vedic-love`、`vedic-prashna`、`vedic-rectifier`、`vedic-synastry` | Flutter `sweph`（内置 Android ARM64 `libswe.so` 瑞士星历 C 库）本地计算 `structured_data.md`，其余 7 个分析 Skill 共享同一份本地盘面 | **生辰档案 / 双人合盘 / 传盘图片 PDF 模板** |
| **4. 塔罗牌阵（1）** | `tarot` | 纯 Dart 真随机 / 洗牌 SHA-256 校验码抽牌 + Flutter `dart:ui` Canvas 本地拼接内置 WebP 78 张牌原图 | **牌阵抽牌模板**（离线抽牌出图与双指缩放，联网深解） |
| **5. 视觉相术（1）** | `tenpai-kanxiang`（面相 / 手相 / 骨相 / 体相） | 手机端直连多模态 API 输出特征与 0–1000 归一化坐标 + Flutter `CustomPainter` / `dart:ui` 内存实时绘制防重叠引线标注（不落盘） | **拍照上传模板**（取景引导 + 标注图双指缩放 + 阅后即焚） |

## 二、零后端纯本地仓库目录结构

```text
shushu-local-apk/
├── skills_source/                      # 解压放入原始 20 个 Skill 目录（供编译期参考、对齐单测与提取规则）
├── js_engines/                         # 仅构建期使用：将 Node/JS 排盘库打包成零依赖单文件 Bundle
│   ├── package.json                    # iztro, lunar-javascript, mingyu, esbuild
│   ├── entry.js                        # 统一暴露 calculateBaziZiwei / calculateMingyu / calculateQimen
│   └── build_bundle.sh                 # 输出单文件到 mobile/assets/js/engines.bundle.js
└── mobile/                             # 纯 Flutter 3.x Android 客户端（无任何服务端依赖）
    ├── pubspec.yaml                    # flutter_js, sweph, sqflite, dio, flutter_markdown, image_picker, flutter_image_compress
    ├── assets/
    │   ├── js/engines.bundle.js        # 离线打包好的 JS 排盘核心
    │   ├── skills/                     # 从 skills_source/ 提取的 20 个 Skill 精简规则文档（SKILL.md + 核心参考）
    │   └── tarot/                      # 78 张塔罗牌 WebP 压缩图（控体积在 ~12MB 以内）
    └── lib/
        ├── main.dart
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
        │   └── llm_client.dart         # 手机端直连 Gemini API / OpenAI 兼容中转客户端（支持多模态 + Structured Output + 多轮追问）
        └── screens/
            ├── home_screen.dart        # 顶部档案切换 + 5 大分类 Tab + 20 个 Skill 卡片 + 离线状态指示
            ├── settings_screen.dart    # API Key / 中转 Base URL / 模型选择 / 连接测试 / 解读风格开关
            ├── chart_form_screen.dart  # 通用排盘页（八字紫微 / mingyu / 吠陀全套，离线秒出盘）
            ├── cast_screen.dart        # 通用起卦页（8 个周易三式技能，离线秒出卦）
            ├── tarot_screen.dart       # 塔罗自动/自选抽牌 + 本地合图双指缩放页
            ├── kanxiang_screen.dart    # 面相/手相拍照引导 + 内存压缩 + 本地 Canvas 引线标注页
            └── report_chat_screen.dart # 统一结果页（盘面/卦象折叠卡 + 基础离线字典 + 一键联网 AI 深解与多轮追问）
```

## 三、直接喂给 Google Antigravity 的 3 阶段完整提示词

> **使用方式**：在 Antigravity 新建工作区 `shushu-local-apk`，把解压后的 20 个技能目录放到 `skills_source/` 下，然后**按顺序分 3 轮**把下面三段 Prompt 发给 Antigravity Agent。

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
   - 在 Flutter 中编写 `lib/engines/js_bridge.dart`（使用 `flutter_js` QuickJS），封装统一调用方法：`runBaziZiwei(...)`、`runMingyu(...)`、`runQimen(...)`。
2. 纯 Dart 周易与三式引擎（`lib/engines/divination_engine.dart`）：
   - 严格参照 `skills_source/` 中的原始脚本算法，1:1 用纯 Dart 实现以下 7 个技能的离线起卦/起局引擎（支持真太阳时/当前时间、密码学安全随机数 `Random.secure()`、手动报数、梅花测字）：
     `dayan-yijing`（四营十八变真实非对称概率：老阴 1/16、少阳 5/16、少阴 7/16、老阳 3/16）、`liuyao-divination`（纳甲装卦/六亲/六神/世应/动变）、`meihua-yishu`、`xiaoliuren-divination`、`lianshan-yi`、`liuren-skill`、`taiyi-skill`。
3. 吠陀占星本地星历引擎（`lib/engines/vedic_engine.dart`）：
   - 集成 Flutter `sweph` 插件（内置 Android ARM64 Swiss Ephemeris C 库）实现 Lahiri 岁差下的行星黄道度数、上升点、D1/D9/D10 分盘与 Vimshottari Dasha 计算，输出符合 `vedic-calculator` 规范的 `structured_data.md`。
4. 塔罗离线引擎与资产瘦身（`lib/engines/tarot_engine.dart`）：
   - 将 `skills_source/tarot/` 中的 78 张牌图片批量转为 WebP（宽 600px，质量 82%）放入 `mobile/assets/tarot/`。
   - 用纯 Dart 实现自动抽牌与“洗牌生成 SHA-256 校验码 → 用户选号 → 校验翻牌”模式，并用 `dart:ui` Canvas 在本地直接合成牌阵合图（`Uint8List`）。
5. 规则资产整理与本地 SQLite（`lib/db/local_db.dart`、`lib/registry/skill_registry.dart`、`lib/services/skill_loader.dart`）：
   - 编写脚本将 `skills_source/` 下 20 个技能的 `SKILL.md` 与核心 `references/` 复制到 `mobile/assets/skills/<skill_id>/` 并自动注册到 `pubspec.yaml`。
   - 用 `sqflite` 建立本地 `profiles`（多人生辰档案）和 `records`（测算历史、确定性盘面 JSON、Markdown 报告、多轮追问对话）两张表。
6. 编写完整的 `flutter test` 单元测试，验证所有本地引擎的计算结果与原始脚本一致（特别用已知案例校验：2000-05-23 00:45 早子时男命八字为“庚辰 辛巳 辛巳 戊子”、紫微金四局命宫辛巳天机）。

请先列出目录检查与实现计划，再直接编码并运行所有单元测试直到全部通过。
```

### 第 2 轮 Prompt：构建 Flutter 全量 UI、直连大模型客户端与内存看相标注

```text
Phase 1 的本地离线引擎与 SQLite 数据层已通过测试。现在进入 Phase 2：构建完整 Flutter Android UI、手机端直连 LLM API 客户端，以及纯本地内存看相引线标注器。

【核心设计要求】
1. 视觉风格：克制、现代、易读的深浅色自适应主题（默认深色墨玉/宣纸质感），重点把盘面数据、标注图片和 Markdown 排版做得清晰耐看，不做低质迷信风 UI。
2. 设置页与灵活联网（`lib/screens/settings_screen.dart` & `lib/services/llm_client.dart`）：
   - 支持用户在手机本地填写并安全存储（`flutter_secure_storage`）：
     * API 提供商模式：`Gemini 原生接口` 或 `OpenAI 兼容中转接口`（方便国内网络环境免代理直连中转）；
     * `Base URL`、`API Key`、默认文本/多模态模型名称（如 `gemini-2.5-flash` / `gemini-2.5-pro`）；
     * 默认解读风格开关：`balanced`（平衡客观） / `brutal_honest`（纯挑短板不画饼）；
     * 一键“测试连通性”按钮。
   - 上下文严格隔离：`llm_client.dart` 每次调用仅通过 `skill_loader.dart` 按需加载当前选中的 1 个 Skill 的 `SKILL.md` 及必要参考片段，将本地引擎算好的确定性盘面 JSON 作为绝对事实输入，支持流式输出（SSE）与基于原盘的多轮追问。
3. 离线优先的 5 大分类首页与 4 套交互模板：
   - `home_screen.dart`：顶部一键切换本地生辰档案，中部按 5 个 Tab（命理综合 / 周易三式 / 吠陀占星 / 塔罗 / 相术）展示全部 20 个 Skill 卡片，右上角入口进历史记录与设置页。
   - `chart_form_screen.dart`：服务 `bazi-ziwei`、`mingyu`（下拉选子体系）与 `vedic-*` 8 技能（支持单人、双人合盘、或上传星盘图/PDF 给 `vedic-reader`）。点击排盘后**离线毫秒级展示完整排盘卡片**，下方提供“一键 AI 深度解读”按钮。
   - `cast_screen.dart`：服务 8 个周易与三式技能，支持输入所问之事、切换自动时间起卦/真随机起卦/手动报数/汉字测字。起卦完全离线，立刻展示卦象、动爻、宫位与基础辞条，再按需点“AI 结合规则断卦”。
   - `tarot_screen.dart`：支持单张/三牌/五牌/月亮/马蹄/凯尔特十字牌阵，支持自动抽牌与校验码自选抽牌；离线立即展示 `dart:ui` 合成的高清牌阵图（支持 `InteractiveViewer` 双指缩放与保存相册），再按需点“AI 结合牌面解读”。
   - `kanxiang_screen.dart` + `lib/engines/kanxiang_painter.dart`：
     * 支持选择面相 / 左手 / 右手 / 双手 / 体相，调用相机或相册（带正面平视/掌心摊平/自然光对焦引导遮罩）；
     * 照片仅在内存压缩至长边 1280px（JPEG 85%），直接发给多模态 API，要求按 JSON Schema 返回部位特征、解读要点与 0–1000 归一化坐标；
     * `kanxiang_painter.dart` 在手机本地内存中直接于原图上绘制左右分栏防重叠引线标注并支持双指缩放；**隐私红线：相术原图严禁自动写入 SQLite 或相册**，退出页面自动释放内存（仅用户手动点击“保存标注图”才导出）。
   - `report_chat_screen.dart`：顶部可折叠查看原始确定性排盘/卦象数据，主体流式渲染 Markdown 报告，底部内置多轮追问输入框，自动保存文本记录到本地 SQLite。

请完成 `mobile/` 全部页面与服务层代码编写，配置 Android 相机/相册/网络权限，运行 `flutter analyze` 和 Widget 测试，确保零错误。
```

### 第 3 轮 Prompt：断网/联网双模式真机联调与分 ABI 瘦身打包 APK

```text
现在进入 Phase 3：完成断网/联网双模式端到端联调，并打包可直接安装到安卓手机的 Release APK。

1. 在 Android 模拟器或真机上验证以下两条主线并修复所有 UI 溢出、QuickJS 内存释放、FFI 加载或流式渲染问题：
   - **飞行模式（100% 离线）验证**：
     * 新建生辰档案 → 离线跑通 `bazi-ziwei`、`qimen-forecast`、`vedic-calculator` 排盘并正常渲染；
     * 离线跑通 `dayan-yijing`、`liuyao-divination` 一键起卦；
     * 离线跑通 `tarot` 三牌阵抽牌与本地 Canvas 合图双指缩放；
     * 离线查阅 SQLite 历史记录。
   - **联网直连 API 验证**（可先用内置 Mock 开关验证 UI，再用真实 API Key 验证）：
     * 跑通基于已算盘面的“纯挑短板模式”流式解读与多轮追问；
     * 跑通 `kanxiang` 上传测试图片 → 解析 0–1000 坐标 → 本地 Canvas 引线标注图展示与退出自动清空内存。
2. 针对长耗时多模态/长上下文请求，检查 Dio 超时（连接 15s、接收 120s）与断网友好提示（离线时仅禁用 AI 解读按钮并提示“已离线完成排盘，联网后可随时解读”）。
3. 配置 Android 应用图标、包名、混淆规则（保护 `flutter_js` 与 `sweph` 原生符号不被 R8 裁剪），执行：
   `flutter build apk --release --split-per-abi`
   输出 `app-arm64-v8a-release.apk` 的最终路径、体积，以及一份给朋友安装 APK 后配置 API Key 的 3 步说明。
```