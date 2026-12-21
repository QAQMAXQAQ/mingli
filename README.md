# 术数口袋 · 20 项命理术数全量本地部署版（Backend + Android APK）

基于 **FastAPI（Python + Node.js 确定性排盘引擎）** + **Gemini Interactions API（`gemini-4-hydrogen`）** + **React / Vite / Capacitor Android APK** 的全量 20-Skill 个人命理与相术系统。

## 目录结构

- `backend/`：FastAPI 服务端 + 20 个开源 Skill（`backend/skills/`）
  - 命理综合（2）：`bazi-ziwei`、`mingyu`
  - 周易与三式（8）：`liuyao-divination`、`dayan-yijing`、`lianshan-yi`、`meihua-yishu`、`xiaoliuren-divination`、`qimen-forecast`、`liuren-skill`、`taiyi-skill`
  - 印度吠陀（8）：`vedic-calculator`、`vedic-reader`、`vedic-core`、`vedic-career`、`vedic-love`、`vedic-prashna`、`vedic-rectifier`、`vedic-synastry`
  - 塔罗（1）：`tarot`（含 78 张真实韦特塔罗原图与自选校验翻牌）
  - 视觉相术（1）：`tenpai-kanxiang`（面/手/骨/体，全程内存处理不落盘 + Pillow 左右分栏防重叠引线标注）
- `mobile/`：React + TypeScript + Tailwind + Capacitor 原生 Android 工程（`mobile/android/`）

## 一、本地启动后端服务

1. 复制 `backend/.env.example` 为 `backend/.env`，填入：
   - `GEMINI_API_KEY`：你的 Gemini API Key
   - `APP_TOKEN`：自定义的私密口令（如 `my-secret-888`）
   - `MOCK_GEMINI=false`（不花额度测试流程时可设为 `true`）
2. 启动后端（监听 `0.0.0.0` 供同一 Wi-Fi 下的手机访问）：
   ```powershell
   cd e:\mingli\backend
   .\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000
   ```
3. 运行全量 20-Skill 回归测试：
   ```powershell
   cd e:\mingli\backend
   .\.venv\Scripts\python.exe tests\smoke_test.py
   ```

## 二、手机端立即体验（无需等打包）

同一 Wi-Fi 下启动前端开发服务，手机浏览器直接打开 `http://<你的电脑局域网IP>:5173`（也可添加到手机主屏幕当 App 用）：
```powershell
cd e:\mingli\mobile
npm run dev
```
在 App 右上角「设置」中填入后端地址 `http://<你的电脑局域网IP>:8000` 和你的 `APP_TOKEN`，点击「测试连通性」即可。

## 三、打包可安装到安卓手机的 APK

### 方式 A：GitHub Actions 免费云端一键打包（无需本机装 Android SDK）
将本仓库推送到你的私有 GitHub 仓库 → 打开 **Actions** → 运行 **Build Android APK (Capacitor)** → 下载产物 `shushu-pocket-android-apk` 里的 `app-debug.apk` 发到手机安装。

### 方式 B：本机直接编译（需安装 JDK 17 与 Android SDK）
```powershell
cd e:\mingli\mobile
npm run cap:sync
cd android
.\gradlew.bat assembleDebug
# 产物位于：mobile\android\app\build\outputs\apk\debug\app-debug.apk
```
