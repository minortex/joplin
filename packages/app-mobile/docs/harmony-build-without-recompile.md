# HarmonyOS 构建指南：非必要不重编

## 0. 决策路由（先看这个）
按"我改了什么"直接查表，**不要为了看一眼界面就出包**。

| 我改的是 | 走哪条路 | 一轮耗时 | 产物 |
|---|---|---|---|
| 界面 / 文案 / 交互 / 样式 / 任何 `.ts` `.tsx` `.js` | **dev + Metro 热更新**（`yarn start:harmony`） | **秒级~十几秒** | 无 |
| 同上，但要在 release 包里验收 | `scripts/build-harmony.sh`（同目标） | 1~2 min | HAP |
| `harmony-plugins/**` 里的 `.ets`（如 TurboModule） | **必须 `prebuild` + 出包** | 2~7 min | HAP |
| cpp / `.so`（改动 native 源码） | 只增量重编该 native 库 | 数分钟 | HAP |
| 图标 / 字体 / 图片 / 启动页资源 | `scripts/build-harmony.sh`（自动 prebuild） | 1~2 min | HAP |
| 只改签名配置 | `hap-sign-tool sign-app` 重签已有包 | 数秒 | 重签的包 |
| 出上架 `.app` | `scripts/build-harmony.sh --artifact app` | 1~2 min（换目标 +~4 min） | `.app` |

### 两个别搞反的坑
1. **只为看 UI 效果就 `build-harmony.sh`**：一次 1~7 分钟，纯浪费。改 JS 时设备上 Metro 连着，
   保存就生效；只有"要在 release 里验收/出包"才值得编译。
2. **改 `.ets` 却指望热更新能看到效果**：`harmony-plugins/**/*.ets` 是 `prebuild` 时才被拷进
   `harmony/entry/src/main/ets/joplin/`（TurboModule 等）的，Metro 完全不覆盖这一层，
   必须 prebuild + 出包 + 重装。

> 一句话：**JS 改动 → Metro；原生层（`.ets`/cpp/`.so`/权限/图标）改动 → 出包。**

## 1. 核心原则：让改动只触达它该触达的层
按"改动影响面"选最小动作，绝不用 `--sync` 或清缓存来"图省事"，那才是全量冷编译的元凶。

### 其它速查（按层）
- **只换预编译 `.so`**（如补丁版 `libexpo_sqlite.so`）→ 放回对应 har 的 `libs/<abi>/` 重打包，**连编都不用**。
- **报“漂移”(drift)** → 先 `prebuild` 对齐清单，再增量 `build`；**万不得已**才 `--sync`。
- **构建期别开模拟器**（内存会互相踢），先编后开。
- **出包/换目标** → `scripts/build-harmony.sh`（见 §6）：自动跳过无变化的 prebuild，别自己手敲 `prebuild`。

## 2. 分场景操作
### 2.1 纯 JS/TS（最常见）
- 起 Metro：`expo-harmony start`（或 `yarn start:harmony`）。
- 设备连上后保存即热更新；跑在模拟器上复用已有 Metro：`expo-harmony run --no-bundler`。
- **不产出安装包、不重编原生**。
- 若要出 release 包：JS 会打成 Hermes 字节码，**只重打 JS bundle**，不碰 cpp/原生库；同目标下命中缓存（1~2 min），**换目标或改 app 配置会重导一次（~4 min）**。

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

## 6. 构建多个目标（共存安装）

`scripts/build-harmony.sh` 是唯一入口，`build-harmony-release.sh` 只是它的
`--target release` 包装。目标（target）定义在 `signing/targets.json5`
（模板见 `signing/targets.example.json5`，本文件不入库）：

```json5
{
  targets: {
    release: { bundleName: 'org.eu.example.joplin',      label: 'Joplite',      signingConfig: 'signing/joplin-release.json5' },
    test:    { bundleName: 'org.eu.example.joplin.test', label: 'Joplite Test', signingConfig: 'signing/joplin-test.json5' },
  },
}
```

- 目标通过 `app.config.js` 生效（`JOPLIN_HARMONY_TARGET` 环境变量），
  **不会**改动 `app.json`，因此切换目标不会弄脏工作区；
- 不同 `bundleName` 的包可以**同时安装**（共存测试）；
- 用调试证书签名的目标只能装到 Profile 里登记的设备上。

签名配置和 keystore **都不入库**（`signing/*.json5`、`*.p12`、`*.key.pem` 已
被 `.gitignore` 忽略，模板是 `signing/targets.example.json5` 和
`signing/joplin-test.example.json5`）。新克隆的仓库要出包时先：

```bash
cp signing/targets.example.json5  signing/targets.json5
cp signing/joplin-test.example.json5 signing/joplin-test.json5   # 填密码
```

```bash
# 生产包（HAP，调试签名走 signing/joplin-release.json5）
scripts/build-harmony.sh

# 上架用的 .app
scripts/build-harmony.sh --artifact app

# 共存测试包：改 bundleName + 调试证书，装完直接启动
scripts/build-harmony.sh --target test --install

# 只看解析结果（不发构建）
scripts/build-harmony.sh --target test --dry-run
```

### 增量是默认行为
- **prebuild 会跳过**：把"目标元数据 + app.json + app.config.js + harmony-plugins"
  算成签名存到 `.expo/harmony/build-target.json`，签名和 `harmony/AppScope/app.json5`
  里的 bundleName 都对得上就不跑 prebuild（`--prebuild` 可强制）；
- hvigor 永远走普通（带缓存）模式：**不 `--sync`、不清缓存**；
- 切换目标后第一次会重新导出 Hermes 字节码（约 4 分钟，因为 fingerprint 变了），
  之后同目标重建约 1~2 分钟；原生 cpp 不会因此重编。

### 实测耗时（POC 机）
| 场景 | 耗时 |
|---|---|
| `--target test` 首次（prebuild + 签名 + 安装） | 83 s |
| `--target test` 再来一次（prebuild 跳过） | 65 s |
| 切到 `--artifact app`（Hermes 重导出） | 6 m 57 s |
| 同一目标再跑 `--artifact app` | 1 m 55 s |

**已知限制**：只要换了 `bundleName`/版本等 app 配置，Expo 的 fingerprint 就变，
Hermes 字节码必须重导出一次（约 4 分钟），这是"不同 bundleName 共用同一套缓存"
的固有限制，脚本没有绕过它。想要极快迭代就用 dev + Metro（§2.1），不要反复切目标出包。

## 7. 一条流水线速查（本仓库）
```
# 只改 JS
expo-harmony start                      # 热更新

# 出包（增量，自动判断要不要 prebuild）
scripts/build-harmony.sh                # HAP
scripts/build-harmony.sh --artifact app # 可上架 .app

# 共存测试版
scripts/build-harmony.sh --target test --install

# 仅换 .so：覆盖 oh_modules/<har>/libs/<abi>/ 后增量 build，不重编
```
