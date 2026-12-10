# AGENTS.md

## 构建规范（重要）：非必要不重编

改动任何代码/资源前，先读 **`packages/app-mobile/docs/harmony-build-without-recompile.md`**（其中的「决策路由」表），按改动影响面选最小动作，**绝不用 `--sync` 或清缓存图省事**。

**决策路由（改了什么 → 做什么）：**

| 改动 | 做法 | 耗时 |
|---|---|---|
| 界面/文案/交互/样式/任何 `.ts` `.tsx` `.js` | **dev + Metro 热更新**：`yarn start:harmony`，保存即生效 | 秒级 |
| 同上，但要在 release 包验收 | `scripts/build-harmony.sh`（同目标增量） | 1~2 min |
| `harmony-plugins/**/*.ets`（TurboModule 等原生壳） | **必须 `prebuild` + 出包**（Metro 看不到） | 2~7 min |
| cpp / `.so` | 只增量重编该 native 库 | 数分钟 |
| 图标/字体/图片/启动页资源 | `scripts/build-harmony.sh`（自动 prebuild） | 1~2 min |
| 只改签名 | `hap-sign-tool sign-app` 重签已有包 | 数秒 |
| 出上架 `.app` | `scripts/build-harmony.sh --artifact app` | 1~2 min（换目标 +~4 min） |

**两个别搞反的坑：**

- **只为看一眼 UI 就出包**：一次 1~7 分钟，纯浪费 —— 改 JS 有 Metro 就够了。
- **改 `.ets` 却指望热更新生效**：`.ets` 只在 `prebuild` 时被拷进原生工程，必须 prebuild + 出包 + 重装。

其它：换目标/出包一律走 `scripts/build-harmony.sh`（见文档 §6，自动跳过无变化的 prebuild）；构建期别开模拟器（内存互踢）；报漂移先 `prebuild` 对齐再增量 `build`，万不得已才 `--sync`。
