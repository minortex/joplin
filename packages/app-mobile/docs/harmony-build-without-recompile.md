# HarmonyOS 构建指南：非必要不重编

## 一分钟决策小抄
- **只改 JS/TS** → Metro 热更新，**不编译**。
- **只改资源/图标/图片/字体** → `prebuild` + 增量 `build`，**不重编 cpp**。
- **只换预编译 `.so`**（如补丁版 `libexpo_sqlite.so`）→ 放回对应 har 的 `libs/<abi>/` 重打包，**连编都不用**。
- **改 cpp 源码** → **只增量重编那个库**（不是全量）。
- **只改签名配置** → 单独 `sign-app`，**不重编**。
- **报“漂移”(drift)** → 先 `prebuild` 对齐清单，再增量 `build`；**万不得已**才 `--sync`。
- **构建期别开模拟器**（内存会互相踢），先编后开。

## 1. 核心原则：让改动只触达它该触达的层
按“改动影响面”选最小动作，绝不用 `--sync` 或清缓存来“图省事”，那才是全量冷编译的元凶。

## 2. 分场景操作
### 2.1 纯 JS/TS（最常见）
- 起 Metro：`expo-harmony start`（或 `yarn start:harmony`）。
- 设备连上后保存即热更新；跑在模拟器上复用已有 Metro：`expo-harmony run --no-bundler`。
- **不产出安装包、不重编原生**。
- 若要出 release 包：JS 会打成 Hermes 字节码，**只重打 JS bundle**，不碰 cpp/原生库，且有缓存、很快。

### 2.2 资源/图标/字体
- `expo-harmony prebuild`（重新生成资源，含分层图标插件生效）。
- `expo-harmony build --variant release`（**不要加 `--sync`**）→ 增量，只重跑资源/打包阶段。
- **不重编 cpp**。

### 2.3 预编译 `.so`（补丁场景）
- 把补丁版 `.so` 覆盖进 `oh_modules/<har>/libs/<abi>/`，重打 har / 增量 `build`。
- **不重编 native**；本项目用 `patches/` + `postinstall` 自动应用，删补丁即回退。

### 2.4 改 cpp 源码（哪怕一行）
- 只重编**该 native 模块**并重新链接它那个 `.so`，其余命中缓存。
- 会“变全量”的诱因：`--sync`、删 `harmony/`、删 `oh_modules`、改 `oh-package-lock`、改 CMake/构建脚本、改了被广泛 include 的公共头。

### 2.5 只改签名
- HAP/`.app` 已存在时，直接 `hap-sign-tool sign-app` 重签，**零重编**。

## 3. 规避“漂移 (drift)”
- 漂移 = 磁盘 `harmony/` 与 `.expo/harmony/cng-manifest.json`（CLI 记录的原生工程快照）对不上。
- 诱因：手动 `prebuild`、手改原生文件、`--sync` 后未对齐等。
- 正确处理（快）：先 `expo-harmony prebuild`，再 `expo-harmony build --variant release`。
- `--sync` = 整个重生成原生工程 → 冷编译，仅用于：原生脚手架/插件真变了、或上述仍报漂移。

## 4. 缓存与增量
- Hermes 字节码、原生对象、`.so` 均有缓存；**相同输入二次 build 命中缓存**（快）。
- 别为“干净”而删缓存；只有怀疑缓存坏掉时才清。
- 出 `.app`：`build` 出 HAP 后 `hvigorw assembleApp` 再签名，**不必重跑 prebuild**。

## 5. 机器环境
- 构建期不要开模拟器（本项目内存 22G，构建 + 模拟器易 OOM/互踢）。
- 模拟器复起：`o2ctl services restart harmony-emulator`，就绪后 `hdc install` + 启动。
- 只想看效果：优先 dev + Metro，别走 release 冷编译。

## 6. 一条流水线速查（本仓库）
```
# 只改 JS
expo-harmony start            # 热更新

# 改资源/图标（增量出包）
expo-harmony prebuild
expo-harmony build --variant release     # 不加 --sync

# 出可上架 .app
( cd harmony && hvigorw --mode project -p product=default -p buildMode=release --no-daemon assembleApp )
# 再 hap-sign-tool sign-app 签 .app

# 仅换 .so：覆盖 oh_modules/<har>/libs/<abi>/ 后增量 build，不重编
```
