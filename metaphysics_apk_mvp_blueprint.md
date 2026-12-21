# 命理 + 看相 Android APK（MVP 工程蓝图与 Antigravity 开发指南）

面向 **自用 + 小圈子内测 APK** 场景的最小可行架构方案：用 **Google Antigravity** 驱动开发，前端采用 **Flutter** 一键打包 Android APK，后端采用 **FastAPI（Python + Node.js 运行时）** 托管确定性排盘脚本与多模态看相管道，通过 **Gemini API** 完成规则化解读与自动标注。

## 一、MVP 技术栈与边界设定

- **客户端（Android APK）**：Flutter 3.x + Dio + `image_picker` / `camera` + 本地 `shared_preferences` / SQLite（保存自己和朋友的生辰档案与历史记录，免去服务端用户注册系统）。
- **后端（单容器部署）**：Python 3.11 + FastAPI + Pillow（合图与引线标注）+ `google-genai` SDK + Node.js 20（直接复用 `iztro` / `lunar-javascript` 做确定性八字与紫微排盘）。
- **安全与隐私（自用轻量版）**：
  - 固定 `X-App-Token` 静态密钥校验，防止接口被外网白嫖；
  - 面相/手相照片**全程内存处理（`BytesIO`），不落盘、不存数据库**，分析完成即销毁。
- **MVP 首批上线模块（先做最常用的 4 个，后续按需热插拔其余 Skill）**：
  1. **八字 + 紫微综合排盘**（复用 `bazi-ziwei`）
  2. **塔罗抽牌与合图解读**（复用 `tarot`）
  3. **拍照面相 / 手相自动识别 + 原图引线标注**（复用 `tenpai-kanxiang`）
  4. **周易速占（大衍筮法 / 连山易 / 小六壬）**（复用 `dayan-yijing`、`lianshan-yi`、`xiaoliuren-divination`）

## 二、MVP 仓库目录结构

```text
shushu-pocket/
├── README.md
├── docker-compose.yml                # 本地与海外服务器一键部署
├── backend/
│   ├── Dockerfile                    # Python 3.11 + Node 20 + Noto CJK 字体
│   ├── requirements.txt              # fastapi, uvicorn, google-genai, pillow, python-multipart
│   ├── package.json                  # iztro, lunar-javascript
│   ├── app/
│   │   ├── main.py                   # FastAPI 入口 + X-App-Token 鉴权中间件
│   │   ├── config.py                 # GEMINI_API_KEY, APP_TOKEN, MODEL_NAME
│   │   ├── routers/
│   │   │   ├── chart.py              # 八字/紫微/西洋/吠陀排盘接口
│   │   │   ├── tarot.py              # 塔罗自动抽牌 & 自选数字接口
│   │   │   ├── divination.py         # 大衍/连山/六爻/小六壬起卦接口
│   │   │   └── kanxiang.py           # 面相/手相传图识别 + 引线标注图接口
│   │   ├── engines/
│   │   │   ├── bazi_ziwei.js         # Node.js 确定性排盘脚本（输出标准 JSON）
│   │   │   ├── tarot_engine.py       # 复用 tarot/scripts/draw.py & render.py
│   │   │   ├── dayan_engine.py       # 复用 dayan-yijing/scripts/dayan.py
│   │   │   └── annotator.py          # Pillow 原图引线标注渲染器
│   │   ├── prompts/                  # 按功能拆分的规则提示词（避免全量塞上下文）
│   │   │   ├── bazi_ziwei.md
│   │   │   ├── tarot.md
│   │   │   ├── mianxiang.md          # 复用 tenpai-kanxiang/references/mianxiang.md
│   │   │   └── shouxiang.md          # 复用 tenpai-kanxiang/references/shouxiang.md
│   │   └── services/
│   │       └── gemini_client.py      # 统一封装文本与多模态 Structured Output 调用
│   └── assets/
│       └── tarot_deck/               # 78 张塔罗原图 + manifest.json
└── mobile/                           # Flutter Android 工程
    ├── pubspec.yaml
    ├── lib/
    │   ├── main.dart
    │   ├── config/api_config.dart    # 后端 BaseURL 与 X-App-Token
    │   ├── models/                   # 生辰档案、排盘结果、看相标注结果模型
    │   ├── services/api_service.dart # Dio 封装 + Multipart 传图
    │   ├── screens/
    │   │   ├── home_screen.dart      # 4 大功能卡片入口 + 生辰档案切换
    │   │   ├── chart_screen.dart     # 八字/紫微排盘与流年追问页
    │   │   ├── tarot_screen.dart     # 自动抽牌 / 自选数字 + 牌阵合图展示
    │   │   ├── kanxiang_screen.dart  # 拍照/选图（含取景框引导）+ 标注图双指缩放查看
    │   │   └── divination_screen.dart# 大衍/连山/小六壬一键起卦页
    │   └── widgets/
    │       ├── photo_guide_overlay.dart # 人脸/手掌对焦与光线提示遮罩
    │       └── markdown_report_view.dart
    └── android/app/src/main/AndroidManifest.xml
```

## 三、后端 REST API 清单

所有接口统一请求头：`X-App-Token: <你的私密口令>`，统一返回结构 `{ "ok": true, "data": {...}, "error": null }`。

| 接口路径 | 方法 | 核心输入参数 | 底层确定性引擎 / 规则 | 返回关键字段 |
| :--- | :--- | :--- | :--- | :--- |
| `/api/v1/health` | `GET` | 无 | 服务与 Node/Pillow 环境检查 | `status`, `engines_ready` |
| `/api/v1/chart/bazi-ziwei` | `POST` | `solar_date`, `time_str`, `longitude`, `gender`, `question`, `mode`（`full`/`audit_flaws`） | Node.js `iztro` + `lunar-javascript` 计算真太阳时、四柱、十二宫四化，再交 Gemini 按规则解读 | `bazi_json`, `ziwei_json`, `reading_markdown` |
| `/api/v1/tarot/draw` | `POST` | `spread`（`single`/`three`/`diamond`）, `question`, `mode`（默认 `uniform`） | Python `draw.py` 真随机无放回抽牌 + `render.py` 合成牌阵 JPG | `seed`, `time_factor`, `cards`, `spread_image_base64`, `reading_markdown` |
| `/api/v1/tarot/self-prepare` | `POST` | `spread` | Python `self_draw.py prepare` 洗牌并生成 SHA-256 校验码 | `commitment`, `count`, `positions` |
| `/api/v1/tarot/self-reveal` | `POST` | `commitment`, `picks`（整数数组）, `question` | Python `self_draw.py reveal` 校验翻牌 + 合成牌阵 JPG | `cards`, `spread_image_base64`, `reading_markdown` |
| `/api/v1/divination/cast` | `POST` | `school`（`dayan`/`lianshan`/`xiaoliuren`）, `question`, `seed_input`（可选） | 对应 Python 确定性起卦算法 + 门派断卦 Prompt | `hexagram_data`, `reading_markdown` |
| `/api/v1/kanxiang/analyze` | `POST` | `multipart/form-data`: `type`（`face`/`palm_left`/`palm_right`/`palm_both`）, `images[]`, `focus`（可选） | Gemini 多模态识别特征并输出归一化坐标 `[x, y]`（0–1000）→ Pillow 实时在原图画引线标注 → 输出分项+总评报告 | `annotated_images_base64[]`, `features[]`, `reading_markdown` |
| `/api/v1/chat/followup` | `POST` | `module`, `context_json`（原排盘/卦象数据）, `history[]`, `message` | 复用原确定性盘面数据做多轮追问（不重排、不重抽） | `reply_markdown` |

## 四、拍照看面相 / 手相的核心实现细节（防幻觉）

1. **端侧拍照前质检（Flutter）**：
   - 上传前先将照片压缩至长边 `1280px`、JPEG 质量 `85%`（兼顾清晰度与上传速度、省流量）。
   - 取景框给出简短提示：面相需**正面平视、光线均匀、尽量露额头**；手相需**自然光下掌心摊平、五指微拢、对焦掌纹**。
2. **后端两步式精准标注（不靠模型瞎画图）**：
   - **Step 1**：把压缩后的原图连同 `mianxiang.md` / `shouxiang.md` 规则发给 Gemini API，强制开启 **Structured Outputs（JSON Schema）**，要求模型返回：
     - `image_valid`（照片类型与清晰度是否达标，不达标直接返回重拍建议）；
     - `annotations` 数组：每项包含 `label`（短标签，如“鼻准丰圆”）、`anchor_xy`（目标部位 0–1000 归一化坐标）、`detail`（细节描述）；
     - `report_markdown`（先分部位细节、后整体总结，注明文化参考、不做医疗诊断）。
   - **Step 2**：后端 `annotator.py` 用 Pillow 读取原图分辨率，把 `anchor_xy` 换算为像素坐标，自动将标签分左右两栏排版防重叠、绘制清晰引线与实心锚点，编码为 Base64 JPEG 随 JSON 返回，**全程不写入硬盘**。

## 五、可直接喂给 Google Antigravity 的首轮开发 Prompt

在 Antigravity 里新建一个空 Workspace（例如 `shushu-pocket`），把你现有的相关脚本与参考文档放进 `backend/` 对应目录后，直接把下面这段 Prompt 整段发给 Antigravity Agent：

```text
你要帮我构建一个自用及小圈子内测的个人命理与相术 Android App（MVP），仓库根目录为当前 Workspace。

【总体架构】
1. 后端放在 `backend/`：使用 Python 3.11 + FastAPI + google-genai SDK + Pillow，同时通过 Node.js 子进程调用 `iztro` 和 `lunar-javascript` 做确定性八字与紫微排盘。
2. 移动端放在 `mobile/`：使用 Flutter 3.x 构建，目标平台优先为 Android APK，通过 Dio 调用后端 REST API，所有请求头携带 `X-App-Token` 静态鉴权。
3. 严禁让大模型自行编造排盘、干支、紫微宫位或随机抽牌；所有命盘和抽牌必须先由确定性脚本算出 JSON，再将 JSON 喂给 Gemini API 结合对应门派 Prompt 生成中文解读。
4. 照片隐私红线：面相/手相接口接收 Multipart 图片后必须在内存中完成识别和 Pillow 引线标注，严禁将用户照片保存到磁盘或数据库。

【本轮（Phase 1）先完成以下可运行交付】
1. 初始化 `backend/` 目录、Dockerfile（含 Python 3.11、Node 20 与 Noto Sans CJK 中文字体）、`requirements.txt`、`package.json` 和 `.env.example`（包含 `GEMINI_API_KEY`、`APP_TOKEN`、`GEMINI_MODEL=gemini-2.5-flash`）。
2. 实现 4 个核心后端接口：
   - `GET /api/v1/health`
   - `POST /api/v1/chart/bazi-ziwei`：调用 `engines/bazi_ziwei.js` 输出真太阳时四柱与紫微十二宫（含三方四正、六吉六煞、生年四化），再调用 Gemini 生成客观解读（支持 `mode=audit_flaws` 纯挑短板模式）。
   - `POST /api/v1/tarot/draw`：使用等概率无放回随机算法抽三牌阵（输出 `seed`、`time_factor`、`mode`），并用 Pillow 生成牌阵合图返回 Base64。
   - `POST /api/v1/kanxiang/analyze`：接收面相或手相照片，使用 Gemini Structured Output 返回照片有效性校验、部位特征列表（含 0-1000 归一化坐标）及分项/总评解读；再用 Pillow 在原图上绘制左右分栏无重叠的引线标注图并以 Base64 返回。
3. 编写一份 `backend/tests/smoke_test.py` 自动化冒烟测试脚本，启动本地 uvicorn 后逐一验证上述接口（除真实 API Key 外支持 Mock 模式跑通数据流），确保全部返回 200 且结构符合约定。

请先给出你的执行计划，然后直接开始搭建 `backend/` 并跑通冒烟测试。后端验证通过后，我们再进入 Phase 2 生成 `mobile/` Flutter 安卓客户端并打 Debug/Release APK。
```

## 六、后续推进节奏（实操建议）

1. **第 1–2 天（后端跑通）**：在 Antigravity 中执行上方 Phase 1 Prompt，本地测试通过后部署到一台海外轻量 VPS（或 Google Cloud Run），确保你的安卓手机在 4G/Wi-Fi 下都能稳定访问 `/api/v1/health`。
2. **第 3–5 天（Flutter 客户端 + APK 打包）**：让 Antigravity 用 Dart & Flutter 插件生成 4 个页面（首页生辰档案、八字紫微、塔罗抽牌、拍照看相），连真机跑通后直接运行 `flutter build apk --release`，把 `app-release.apk` 发到手机安装。
3. **第 2 周（按需扩展 Skill）**：把剩余的 `vedic-*`、`qimen-forecast`、`liuren-skill`、`liuyao-divination` 按同样模式以“确定性脚本 + 独立路由 Prompt”逐个挂到后端，前端只需加菜单卡片即可无缝扩容。
