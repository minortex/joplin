# AGENTS.md

## 构建规范（重要）：非必要不重编

改动任何代码/资源前，先读 **`packages/app-mobile/docs/harmony-build-without-recompile.md`**，按改动影响面选最小动作，**绝不用 `--sync` 或清缓存图省事**：

- **只改 JS/TS** → Metro 热更新，不编译。
- **只改资源/图标/字体** → `prebuild` + 增量 `build`（`--variant release`，**不加 `--sync`**），不重编 cpp。
- **只换预编译 `.so`** → 覆盖 `oh_modules/<har>/libs/<abi>/` 重打包，连编都不用。
- **改 cpp 源码** → 只增量重编该 native 库，不是全量。
- **只改签名** → 单独 `hap-sign-tool sign-app`，零重编。
- **报漂移 (drift)** → 先 `expo-harmony prebuild` 对齐清单，再增量 `build`；万不得已才 `--sync`。
- **构建期别开模拟器**（内存互踢），先编后开。
- **只想看效果** → 优先 dev + Metro，别为看效果走 release 冷编译。
