# 全量 20 项命理术数 Android App（完整架构 + Antigravity 分阶段开发提示词）

面向 **自用 + 小圈子内测 APK** 的全量整合方案：用 **Google Antigravity** 把你现有的 **全部 20 个命理/占卜/相术/塔罗/吠陀占星 Skill** 装进同一个 Android App，采用 **“后端插件式 Skill 注册表 + 前端 4 套通用交互模板”**，既覆盖全部门派，又避免写 20 套重复页面和触发大模型上下文爆炸。

## 一、全部 20 个 Skill 分组与统一接入方式

| 分组 | 包含 Skill（共 20 个） | 底层确定性引擎 | 前端复用的交互模板 |
| :--- | :--- | :--- | :--- |
| **1. 中式命理与综合（2）** | `bazi-ziwei`、`mingyu`（含西洋占星/宿曜/人类图/玛雅历/卢恩/风水/黄历等 48 项） | Node.js（`iztro` + `lunar-javascript` + `mingyu` CLI/SDK） | **生辰档案模板**（选人 + 选模式：全盘/挑短板/流年） |
| **2. 周易与三式占卜（8）** | `liuyao-divination`、`dayan-yijing`、`lianshan-yi`、`meihua-yishu`、`xiaoliuren-divination`、`qimen-forecast`、`liuren-skill`、`taiyi-skill` | Python 确定性起卦/起局脚本（真随机或时间/数字起卦） | **问题起卦模板**（输入问题 + 一键起卦/手动报数/测字） |
| **3. 印度吠陀占星全套（8）** | `vedic-calculator`、`vedic-reader`、`vedic-core`、`vedic-career`、`vedic-love`、`vedic-prashna`、`vedic-rectifier`、`vedic-synastry` | Python `vedic-calculator` 统一生成 `structured_data.md`，其余 7 个 Skill 共享同一份缓存盘面 | **生辰档案 / 双人合盘 / 传盘 PDF 模板** |
| **4. 塔罗牌阵（1）** | `tarot` | Python `draw.py` / `self_draw.py` + `render.py`（78 张牌原图合图） | **牌阵抽牌模板**（自动抽 / 洗牌后自选数字 + 合图缩放） |
| **5. 视觉相术（1）** | `tenpai-kanxiang`（面相 / 手相 / 骨相 / 体相） | Gemini 多模态 Structured Output 坐标识别 + Pillow 内存实时引线标注 | **拍照上传模板**（取景引导 + 标注图双指缩放，不落盘） |

## 二、统一插件化仓库结构

```text
shushu-all-in-one/
├── docker-compose.yml
├── backend/
│   ├── Dockerfile                    # Python 3.11 + Node 20 + Noto Sans CJK 字体
│   ├── requirements.txt              # fastapi, uvicorn, google-genai, pillow, pyswisseph, python-multipart
│   ├── package.json                  # iztro, lunar-javascript, mingyu 相关依赖
│   ├── skills/                       # 原样放入你的 20 个 Skill 目录（含 SKILL.md / scripts / references / assets）
│   │   ├── bazi-ziwei/
│   │   ├── mingyu/
│   │   ├── tarot/
│   │   ├── tenpai-kanxiang/
│   │   ├── dayan-yijing/
│   │   ├── lianshan-yi/
│   │   ├── liuyao-divination/
│   │   ├── meihua-yishu/
│   │   ├── xiaoliuren-divination/
│   │   ├── qimen-forecast/
│   │   ├── liuren-skill/
│   │   ├── taiyi-skill/
│   │   └── vedic-*/                  # 8 个吠陀技能目录
│   └── app/
│       ├── main.py                   # FastAPI 入口 + X-App-Token 鉴权
│       ├── registry.py               # 自动扫描 skills/ 并暴露统一元数据与路由
│       ├── routers/
│       │   ├── skills_meta.py        # GET /api/v1/skills（驱动前端动态渲染 20 个入口）
│       │   ├── chart.py              # 八字紫微 + mingyu 48 项统一排盘解读
│       │   ├── divination.py         # 周易与三式 8 个技能统一调度
│       │   ├── vedic.py              # 吠陀 8 技能流水线（算盘/读盘/分析/合盘/校准/卜卦）
│       │   ├── tarot.py              # 自动抽牌 / 自选洗牌 / 校验翻牌 + 合图
│       │   ├── kanxiang.py           # 照片内存识别 + Pillow 左右分栏防重叠引线标注
│       │   └── followup.py           # 任意模块复用原盘/原卦的多轮追问接口
│       └── services/
│           ├── runner.py             # 统一安全执行 Python/Node 确定性脚本
│           ├── annotator.py          # Pillow 原图引线标注渲染器
│           └── gemini_client.py      # Gemini API 文本/多模态/Structured Output 统一封装
└── mobile/                           # Flutter Android 客户端
    └── lib/
        ├── main.dart
        ├── config/api_config.dart    # 后端 URL + X-App-Token + 客观模式开关
        ├── models/                   # 生辰档案（SQLite 本地保存）、Skill 元数据、报告模型
        ├── services/api_service.dart
        └── screens/
            ├── home_screen.dart      # 顶部档案切换 + 5 大分类 Tab + 20 个 Skill 卡片
            ├── chart_form_screen.dart# 通用排盘页（八字紫微 / mingyu / 吠陀全套）
            ├── cast_screen.dart      # 通用起卦页（8 个周易三式技能）
            ├── tarot_screen.dart     # 塔罗自动/自选抽牌 + 牌阵合图页
            ├── kanxiang_screen.dart  # 面相/手相拍照引导 + 标注图缩放页
            └── report_chat_screen.dart # 统一结果展示（图片+盘面折叠+Markdown+多轮追问）
```

---

## 三、直接喂给 Google Antigravity 的 3 阶段完整提示词

> **使用方式**：在 Antigravity 新建空 Workspace `shushu-all-in-one`，把你的 20 个 Skill 文件夹先拷入 `backend/skills/`，然后**按顺序分 3 轮**把下面三段 Prompt 依次发给 Antigravity Agent。不要一口气全发，分三轮成功率最高、最不易返工。

### 第 1 轮 Prompt：搭建后端插件化框架 + 接入全部 20 个 Skill

```text
你要帮我构建一个面向自用与小圈子内测的全功能命理术数 Android App。本轮（Phase 1）先完整构建并验证 `backend/` 服务端，目标是把 `backend/skills/` 目录下已有的 20 个命理 Skill 全部以“确定性脚本计算 + 按需加载规则 Prompt + Gemini API 解读”的方式封装成统一 REST API。

【核心工程纪律（必须严格遵守）】
1. 技术栈：Python 3.11 + FastAPI + google-genai SDK + Pillow + Node.js 20（单 Docker 容器同时支持 Python 与 Node 脚本）。
2. 严禁让大模型编造排盘、干支、紫微星曜、卦象或抽牌结果：所有排盘、起卦、抽牌必须由对应 Skill 的确定性脚本产出 JSON/文本数据后，再把该结果与对应 Skill 的 `SKILL.md` 及必要 `references/` 作为上下文发给 Gemini API 解读。
3. 上下文隔离：绝对不能把 20 个 Skill 的提示词混在一起发送；每次请求只能按需加载用户选中的那 1 个 Skill 规则。
4. 照片隐私红线：`tenpai-kanxiang` 接口接收 Multipart 图片后，必须在内存（BytesIO）中完成多模态识别与 Pillow 引线标注，严禁将原图或标注图写入磁盘或数据库。
5. 统一鉴权与风格开关：所有接口通过请求头 `X-App-Token` 校验；所有解读接口支持参数 `tone`（`balanced` 默认平衡客观 / `brutal_honest` 纯挑短板不画饼模式）。

【本轮需要实现的后端模块与接口】
1. `app/registry.py` 与 `GET /api/v1/skills`：
   自动注册以下 5 大类共 20 个 Skill，返回每个 Skill 的 `id`、`name`、`category`、`ui_template`（`chart`/`divination`/`vedic`/`tarot`/`kanxiang`）、`description` 和所需表单字段：
   - 命理综合（2）：`bazi-ziwei`、`mingyu`
   - 周易与三式（8）：`liuyao-divination`、`dayan-yijing`、`lianshan-yi`、`meihua-yishu`、`xiaoliuren-divination`、`qimen-forecast`、`liuren-skill`、`taiyi-skill`
   - 印度吠陀（8）：`vedic-calculator`、`vedic-reader`、`vedic-core`、`vedic-career`、`vedic-love`、`vedic-prashna`、`vedic-rectifier`、`vedic-synastry`
   - 塔罗（1）：`tarot`
   - 相术（1）：`tenpai-kanxiang`
2. 6 组业务路由（统一返回 `{ "ok": true, "data": {...}, "error": null }`）：
   - `GET /api/v1/health`：返回服务状态、Python/Node 环境及已就绪 Skill 列表。
   - `POST /api/v1/chart/run`：支持 `bazi-ziwei`（调用 Node `iztro`+`lunar-javascript` 计算真太阳时、四柱、紫微十二宫与三方四正煞忌）及 `mingyu`（支持指定子体系如西洋占星/宿曜/人类图/玛雅历/卢恩/风水/黄历）。
   - `POST /api/v1/divination/cast`：统一路由 8 个周易与三式技能（支持自动时间起卦、真随机起卦、或用户报数/测字输入）。
   - `POST /api/v1/vedic/run`：支持先用 `vedic-calculator` 算出标准星盘结构数据（或由 `vedic-reader` 解析上传的星盘截图/PDF），再无缝传递给 `vedic-core`/`vedic-career`/`vedic-love`/`vedic-prashna`/`vedic-rectifier`/`vedic-synastry` 解读。
   - `POST /api/v1/tarot/draw`、`POST /api/v1/tarot/self-prepare`、`POST /api/v1/tarot/self-reveal`：复用 `tarot/scripts/` 完成真随机/自选校验码抽牌，并用 Pillow 合成牌阵 JPG 以 Base64 返回。
   - `POST /api/v1/kanxiang/analyze`：接收面相/左手/右手/双手/体相照片，调用 Gemini Structured Output 校验图片质量并输出部位特征与 0–1000 归一化坐标，再由 `app/services/annotator.py` 用 Pillow 在原图上绘制左右分栏防重叠引线标注图并以 Base64 返回。
   - `POST /api/v1/chat/followup`：接收 `skill_id`、原确定性排盘/卦象 `context_json` 与对话历史，支持对同一盘面/卦象进行多轮追问（不重排、不重抽）。
3. 编写 `Dockerfile`、`docker-compose.yml`、`.env.example`（含 `GEMINI_API_KEY`、`APP_TOKEN`、`GEMINI_MODEL=gemini-2.5-flash`）以及 `backend/tests/smoke_test.py`（支持 `MOCK_GEMINI=1` 模式无需消耗真实额度即可跑通全部接口回归测试）。

请先检查 `backend/skills/` 目录结构并列出实现计划，确认每个 Skill 的脚本入口后直接编码并运行 `smoke_test.py`，直到所有测试全部通过。
```

---

### 第 2 轮 Prompt：构建 Flutter Android 客户端（全 20 个 Skill + 拍照看相）

```text
后端 `backend/` 已经通过测试。现在进入 Phase 2：在 `mobile/` 目录下使用 Flutter 3.x 构建面向 Android 手机的客户端，并对接 `backend/` 的全部 REST API。

【核心设计要求】
1. 视觉风格：克制、现代、易读的深浅色自适应主题（默认偏深色墨玉/宣纸质感），重点把盘面数据、标注图片和 Markdown 解读排版清爽，不要做花哨低质迷信风 UI。
2. 本地存储（零服务端账号）：使用 SQLite / SharedPreferences 在手机本地管理：
   - 多个“生辰档案”（姓名/备注、性别、公历出生日期、时间、出生地经度/城市、默认真太阳时开关），方便给自己和朋友一键切换排盘及双人合盘；
   - 本地历史记录列表（保存排盘 JSON 与 Markdown 解读，但面相/手相原图默认不持久存本地或提供“阅后清除”按钮）；
   - 设置页：可随时配置后端 `Base URL`、`X-App-Token` 以及默认解读风格（`平衡客观` / `纯挑短板不画饼`）。
3. 动态 5 大分类首页（`home_screen.dart`）：
   - 启动时拉取 `GET /api/v1/skills`（带本地缓存兜底），顶部支持一键切换当前生辰档案；
   - 中部按 5 个 Tab（命理综合 / 周易三式 / 吠陀占星 / 塔罗 / 相术）展示全部 20 个 Skill 卡片，点击后自动路由到对应的 4 套通用交互页。
4. 4 套核心交互页面：
   - `chart_form_screen.dart`：服务 `bazi-ziwei`、`mingyu`（下拉选择具体子体系）与 `vedic-*` 8 个技能（支持选单人档案、双人合盘档案、或上传外部星盘图片/PDF 给 `vedic-reader`）。
   - `cast_screen.dart`：服务 8 个周易与三式技能，支持输入所问之事、切换自动起卦/手动报数/输入汉字（梅花测字）。
   - `tarot_screen.dart`：支持选牌阵（单张/三牌/五牌/月亮/马蹄/凯尔特十字），支持“一键自动抽”和“先洗牌显示校验码→用户选数字→翻牌”两种模式，展示返回的高清牌阵合图（支持双指缩放与保存到相册）。
   - `kanxiang_screen.dart`：支持选相术类型（面相 / 左手 / 右手 / 双手 / 体相），调用相机或相册选图，带拍照引导遮罩（提示正面平视/掌心摊平/自然光对焦），上传前在端侧压缩至长边 1280px（JPEG 85%）；结果页顶部用 `InteractiveViewer` 支持双指放大查看后端返回的原图引线标注图，下方展示分项细节与总评。
5. 统一报告与多轮追问页（`report_chat_screen.dart`）：
   - 顶部可折叠查看原始确定性排盘/卦象数据卡片，主体渲染 Markdown 报告，底部内置多轮追问输入框，直接调用 `/api/v1/chat/followup` 基于同一份盘面继续追问。

请完成 `mobile/` 代码编写、配置 Android 相机/相册/网络权限（含明文局域网调试支持），运行 `flutter analyze` 和 Widget 测试，确保零编译错误。
```

---

### 第 3 轮 Prompt：前后端联调、真机调试与打包 Release APK

```text
现在进入 Phase 3：完成端到端联调并产出可直接安装到安卓手机的 Release APK。

1. 在本地以 `MOCK_GEMINI=1` 启动 `backend/`，使用 Android 模拟器或已连接的真机运行 `mobile/`，端到端走通以下 5 条核心链路并修复所有发现的 UI 溢出、超时或字段解析问题：
   - 新建生辰档案 → 跑通 `bazi-ziwei` 排盘 + 切“纯挑短板模式”多轮追问；
   - 跑通 `tarot` 三牌阵自动抽牌与合图双指缩放展示；
   - 跑通 `dayan-yijing` 或 `lianshan-yi` 一键起卦；
   - 跑通 `vedic-calculator` + `vedic-core` 联动；
   - 跑通 `kanxiang` 上传测试图片 → 返回 Pillow 引线标注图展示。
2. 针对长耗时多模态请求，检查 Dio 超时时间（建议连接 15s、读取 120s）并加上清晰的加载步骤提示（如“正在排盘计算 → 正在生成解读”）。
3. 配置 Android 应用图标、包名与签名配置，执行 `flutter build apk --release`，输出最终 APK 路径与文件大小，并给我一份简明的海外服务器（Docker Compose 或 Cloud Run）一键部署与手机端配置步骤。
```