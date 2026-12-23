# 展示模块第三方 vendor：three@0.188.0

- 包：`three`（npm 公共包），版本 **0.188.0**，许可 **MIT**（许可全文见同目录 [three/LICENSE](three/LICENSE)，未改写）
- 来源：`npm pack three@0.188.0` 得到的官方 npm 包归档 `three-0.188.0.tgz`（`shasum: 879daea3c8c4236dc03ad440dc9cb06702d70b43`）；在仓库外临时目录解包后，仅复制下列运行所需文件
- 获取日期：2026-12-23
- 用途：阶段 3 展示模块（#36）离线画中画渲染；运行时不访问 npm/CDN/外网，不需要 `package.json`、`node_modules`、构建步骤
- 边界：**未引入** `examples/jsm/controls/OrbitControls.js`；旋转与 FOV 缩放由 `web/src/display/controls.js`、`scene-view.js` 自研实现

## 复制清单（最小运行集）

| vendor 内路径 | 来源（npm 包内路径） | 字节数 | 作用 |
| --- | --- | --- | --- |
| `three/three.module.js` | `build/three.module.js` | 675,006 | Three.js ESM 构建入口；导入 `./three.core.js` 并再导出核心 API |
| `three/three.core.js` | `build/three.core.js` | 1,500,994 | r188 拆出的核心实现（WebGLRenderer、Material、DataTexture、PMREMGenerator 等） |
| `three/examples/jsm/loaders/GLTFLoader.js` | `examples/jsm/loaders/GLTFLoader.js` | 119,971 | 解析 GLB（本模块只解析不含外部贴图的 GLB）；依赖下面的两个 utils |
| `three/examples/jsm/utils/BufferGeometryUtils.js` | `examples/jsm/utils/BufferGeometryUtils.js` | 41,531 | GLTFLoader 的 `toTrianglesDrawMode` 依赖 |
| `three/examples/jsm/utils/SkeletonUtils.js` | `examples/jsm/utils/SkeletonUtils.js` | 11,554 | r188 的 GLTFLoader 额外 `import { clone }` 依赖（确保 import 链闭合） |
| `three/LICENSE` | `LICENSE` | 1,081 | MIT 许可全文（原样复制） |

说明：r188 的 `build/` 只有未压缩的 `three.module.js` / `three.core.js`（没有 `three.module.min.js`）；因此 vendor 的是非压缩构建，体积约 2.2 MB。未复制 `three.cjs`、`three.webgpu.js`、`three.nodes.js`、`three.tsl.js` 或其它 examples（含 controls、environments、postprocessing）。

## 对 import 说明符所做的最小改写

npm 包内 `examples/jsm/**` 使用裸说明符 `'three'`；在没有 import map/打包器的原生 ESM 静态服务中无法解析，因此仅对下列三个 addon 文件各改写 **1 处**：

```diff
- } from 'three';
+ } from '../../../three.module.js';
```

- `three/examples/jsm/loaders/GLTFLoader.js`（第 67 行）
- `three/examples/jsm/utils/BufferGeometryUtils.js`（第 17 行）
- `three/examples/jsm/utils/SkeletonUtils.js`（第 10 行）

相对路径深度：`three/examples/jsm/{loaders,utils}/X.js` → `../../../three.module.js` = `three/three.module.js`。

- `build/three.module.js` 内部对 `./three.core.js` 的相对导入/再导出保持原样，未改动。
- 除上述三处说明符路径外，**没有修改任何 Three.js 代码、常量、算法或行尾**；未重命名 vendor 文件。addon 其余相对 import（`../utils/BufferGeometryUtils.js`、`../utils/SkeletonUtils.js`）保持原样。
- 已用静态检查确认三个 addon 中不再残留裸 `'three'` 说明符，且相对路径可被 Node ESM 解析（`import('../../src/display/index.js')` 加载成功）。
- 后续升级 Three.js 时须同批更新：本清单、`LICENSE`、改写说明、`scene-view.js` 中与版本相关的 API（如阴影类型/通道约定）及展示模块实测证据。

## 使用方式

展示模块内部仅从 `vendor/three/three.module.js` 与 `vendor/three/examples/jsm/loaders/GLTFLoader.js` 导入；不通过全局变量或 CDN。许可合规：再分发时保留 `three/LICENSE` 与本说明。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
