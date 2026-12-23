# 展示模块（Three.js 画中画）

- 读者：阶段 3/4 界面与 Web 集成实现者、阶段 8 Lit 契约负责人、R3 验收者
- 状态：2026-12-23，阶段 3 实现（#36）；three@0.188.0 vendor；数据契约 `schemaVersion: 1`
- 依据：[阶段 3 方案](../../../docs/design/03-non-electrical-business.md) §3.3、§3.8、§3.9、§5.2 A-01~A-06；[issue #36](https://github.com/kuaizhongqiang/Framework_1222/issues/36)；#16 通用贴图输入语义、#10 FOV 缩放说明
- 边界：本模块只负责画中画渲染与交互，不拥有页面样式、不实现步骤/任务/电业务、不复制阶段 8 Shader；贴图通道在阶段 8 定稿前按 HDRP 打包约定作为实现默认（U5）

## 1. 目录与职责

```text
web/src/display/
  index.js               公共入口：createDisplayModule(options) 与纯函数再导出
  item-loader.js         条目事务加载：GLB → 校验 → 四类贴图 → CPU 处理 → Three 材质 → 归一化取景
  item-schema.js         display-items.json 校验与归一化（ID、路径、参数、相机；未知字段忽略）
  material-contract.js   唯一契约：贴图角色、HDRP 通道位、Three 打包位、颜色空间、参数名
  material-functions.js  纯函数：rgbToHsv/hsvToRgb/hsvAdjust/tuneBaseColorColor/remapChannel/
                         processBaseColorPixels/packMaskMapPixels/summarizeRgba/summarizePackedMask
  png.js                 零依赖 PNG 解码（8-bit RGB/RGBA、非隔行，CRC 校验、DecompressionStream）
  scene-view.js          舞台：WebGLRenderer、灯光、程序化 PMREM 环境、相机取景、按需渲染、释放
  controls.js            自研指针拖拽与滚轮折算（不使用 OrbitControls，无 dolly）
  resource-ledger.js     条目 GPU 资源台账（geometry/material/texture 的 created/disposed/live）
  errors.js              Stage3Error 构造与 { code, message } 归一化
  vendor/three/          three@0.188.0（MIT）最小 vendor；来源与改写见 [vendor/README.md](vendor/README.md)
  README.md              本文件：数据契约、材质语义、API、验证与限制
web/tools/display/       仅开发工具（不进入运行时）：
  generate-display-assets.py   原创程序化 GLB/PNG 与 display-items.json 生成脚本
  material-selftest.mjs        纯函数 / 数据校验 / PNG 解码 / 取景不变量离线自测
  verify-display-browser.mjs   无头 Chrome 端到端实测（本地静态服务 + CDP + 故障注入）
  verify-harness.html          浏览器实测用外壳页面（含页面样式，仅验证用）
Assets/StreamingAssets/Data/display-items.json   展示条目数据（唯一来源，见 §2）
Assets/StreamingAssets/Display/                  原创展示资产：models/*.glb、textures/<条目>/*.png
```

模块之间只通过 `web/src/display/index.js` 引用；共享辅助来自 [../shared/index.js](../shared/index.js)（`fetchJsonData`、`validateSchemaVersion`、`resolveStreamingUrl`、`Stage3Error`），本模块不修改 shared。

## 2. 数据契约：`Assets/StreamingAssets/Data/display-items.json`

- UTF-8 无 BOM、LF、英文小写文件名；顶层 `schemaVersion: 1`（`fetchJsonData` 默认期望值同为 1）。
- 路径字段全部相对 `Assets/StreamingAssets/` 根（运行时即相对站点基准的 `StreamingAssets/`），使用 `/`，**不得**以 `/` 开头、含 `\`、`..`、`.` 空段、协议、查询串或片段（由 shared 的 `normalizeRelativePath` 校验）。
- 权威数据见 [display-items.json](../../../Assets/StreamingAssets/Data/display-items.json)；当前含 `glow-crystal`（辉光晶簇）与 `ember-bloom`（余烬晶簇）两个原创条目。

### 2.1 顶层与条目字段

```json
{
  "schemaVersion": 1,
  "items": [
    {
      "id": "glow-crystal",
      "title": "辉光晶簇",
      "subtitle": "青蓝萤石晶簇 · 含金玄武岩基座",
      "category": "地质标本",
      "summary": "……",
      "highlights": ["……", "……"],
      "glb": "Display/models/glow-crystal.glb",
      "materials": [ /* 见 2.2，必须非空 */ ],
      "camera": { /* 见 2.3 */ }
    }
  ]
}
```

| 字段 | 类型与规则 |
| --- | --- |
| `schemaVersion` | 整数，必须为 `1`；缺失/非整数/版本不符 → `SCHEMA_INVALID` / `SCHEMA_UNSUPPORTED`（由 shared 校验）；经 `initialItems` 进入时版本不符 → `ITEMS_INVALID` |
| `items` | 非空数组；每个元素按下列规则校验；任一不合法整份数据拒绝，不返回部分结果 |
| `items[].id` | 字符串，匹配 `^[a-z0-9]+(?:-[a-z0-9]+)*$`，全列表唯一；UI 目录与 `open(itemId)` 使用该 id |
| `title` / `subtitle` / `category` / `summary` | 非空字符串（`trim()` 后非空，原值保留）；字段名稳定供 UI 消费；`title` 等 4 个字段被 UI 模块同时消费 |
| `highlights` | 字符串数组，每项 `trim()` 后非空（可为空数组） |
| `glb` | 相对路径，扩展名必须为 `.glb`（大小写不敏感匹配，推荐小写） |
| `materials` | 非空数组；`name` 唯一；必须与 GLB 内实际使用的材质名**一一对应**（见 2.4） |
| `camera` | 7 个有限数值字段，约束见 2.3 |
| 其它未声明字段 | 忽略，不报错，也不进入 `getItems()` 返回对象——为后续向后兼容扩展预留；新增必需字段或语义变化须升 `schemaVersion` 并同批更新本 README 与校验器 |

#### 2.2 `materials[]`

```json
{
  "name": "LumenCrystal",
  "maps": {
    "baseMap": "Display/textures/glow-crystal/crystal-base.png",
    "maskMap": "Display/textures/glow-crystal/crystal-mask.png",
    "normalMap": "Display/textures/glow-crystal/crystal-normal.png",
    "emissiveMap": "Display/textures/glow-crystal/crystal-emissive.png"
  },
  "params": {
    "normalStrength": 1.2,
    "metalness": { "min": 0.0, "max": 0.34 },
    "smoothness": { "min": 0.55, "max": 0.98 },
    "ao": { "min": 0.35, "max": 1.0 },
    "tint": { "color": [0.55, 1.0, 0.95], "blend": 0.08 },
    "saturation": 1.16,
    "brightness": 1.06,
    "emissive": { "color": [0.35, 0.92, 1.0], "intensity": 2.6 }
  }
}
```

| 字段 | 规则 |
| --- | --- |
| `name` | 非空、首尾无空白；与 GLB `material.name` 完全一致（区分大小写）；同一物料数组内不可重复 |
| `maps` | 必须同时含 `baseMap`、`maskMap`、`normalMap`、`emissiveMap` 四类；全部必填，缺一类即 `ITEM_INVALID`。路径规则见上，**当前仅支持 `.png`**（运行时解码器见 §5） |
| `params` | 下列 8 个键全部必填（缺任一键 → `ITEM_INVALID`），数值必须有限 |
| `params.normalStrength` | `>= 0`；映射为 `normalScale = [normalStrength, normalStrength]` |
| `params.metalness` / `params.smoothness` / `params.ao` | `{ min, max }`，均有限且 `0 <= min <= max <= 1`；作为 MaskMap 对应通道的 remap 区间 |
| `params.tint` | `{ color: [r,g,b], blend }`：`color` 三个分量均在 `[0,1]`（sRGB 编码值域）；`blend` 在 `[0,1]` |
| `params.saturation` / `params.brightness` | 有限且 `>= 0`；HSV 的乘性饱和度/明度系数 |
| `params.emissive` | `{ color: [r,g,b], intensity }`：`color` 各分量 `[0,1]`（sRGB）；`intensity >= 0` |

### 2.3 `camera`

| 字段 | 规则 |
| --- | --- |
| `initialFov` `minFov` `maxFov` | 有限数值；`1 <= minFov < maxFov <= 120`；`minFov <= initialFov <= maxFov` |
| `initialYaw` | 任意有限数值（度）；`yaw` 不设硬上下限，拖拽可累加，`resetView()` 回到 `initialYaw` |
| `initialPitch` `minPitch` `maxPitch` | 有限数值（度）；`-89 <= minPitch < maxPitch <= 89`（留 1° 余量避免 `lookAt` 在正上/正下奇异翻转）；`minPitch <= initialPitch <= maxPitch` |

当前 `glow-crystal`：`initialFov=38, minFov=20, maxFov=65, initialYaw=-28, initialPitch=12, minPitch=-70, maxPitch=70`。
`ember-bloom`：`initialFov=42, minFov=24, maxFov=70, initialYaw=32, initialPitch=16, minPitch=-60, maxPitch=72`。

### 2.4 GLB 要求与 MATERIAL_MISMATCH

- GLB 2.0 二进制；含至少一个 Mesh；每个 mesh 只使用单个材质 primitive（不支持多材质 primitive/分组数组）。
- 每个使用到的材质必须有非空 `name`；所有网格必须提供 `POSITION`、`NORMAL`、`TEXCOORD_0` 属性与 `indices`（索引绘制）；不要求 `TANGENT`（Three r188 在缺少切线时用屏幕导数计算切线空间法线）。
- 数据 `materials[].name` 集合必须与 GLB 内实际使用的材质名集合完全一致：GLB 多出未描述材质、或数据声明了 GLB 中不存在的材质 → `MATERIAL_MISMATCH`，错误信息列出差异。`materialCount` 即该集合大小，等于 GLB 材质数。
- GLB 内不嵌入贴图（贴图全部来自数据 `maps`）；四类贴图逐张由本模块读取、解码并实际挂接，详见 §3。
- 加载前先完成 GLB 请求与解析，再发起贴图请求（网络时序与 `loadTimeline` 均可核对“先模型后贴图”）。

## 3. 材质与贴图语义

### 3.1 HDRP 打包约定（阶段 8 定稿前的实现默认，U5）

| 角色 | 颜色空间（Three 采样） | 源通道与语义 | 运行时处理与 Three 角色 |
| --- | --- | --- | --- |
| `baseMap` | sRGB（`SRGBColorSpace`） | RGB 基础色（sRGB 编码值域）；**A = BaseMap.a** | CPU 调色（tint blend → HSV 饱和度/明度）生成新的 sRGB RGBA 贴图，Alpha 字节原样保留 → `MeshStandardMaterial.map` |
| `maskMap` | linear（`NoColorSpace`） | **R = 金属度**，**G = AO**，**B = 细节遮罩（本阶段不使用）**，**A = 光滑度** | CPU 按各自 `[min,max]` remap 后重打包为一张线性 RGBA 贴图，同时赋给 `aoMap`（读 R）、`roughnessMap`（读 G）、`metalnessMap`（读 B） |
| `normalMap` | linear（`NoColorSpace`） | 切线空间法线（OpenGL/glTF 约定：+X 向右、+Y 向上），不做 sRGB 解码 | 原始字节上传；`normalScale = [normalStrength, normalStrength]` → `normalMap` |
| `emissiveMap` | sRGB（`SRGBColorSpace`） | 自发光贴图（sRGB 编码） | 原始字节上传；最终自发光 = `emissive.color`（sRGB→线性） × `emissiveMap.rgb`（sRGB 采样解码） × `emissive.intensity` |

通道位、参数名、颜色空间与公式**只**定义在 [material-contract.js](material-contract.js)（`TEXTURE_KINDS`、`TEXTURE_KIND_INFO`、`MASK_MAP_CHANNELS`、`PACKED_MASK_CHANNELS`、`MATERIAL_PARAM_KEYS`、`describeMaterialChannels()`）；像素处理、材质组装与快照证据都从该文件读取，不在其它模块散落魔法数字。快照 `materials[].channels` 即 `describeMaterialChannels()` 的纯对象副本。

### 3.2 CPU 重打包：HDRP MaskMap → Three 期望布局

Three r188 的着色器通道读取约定（已对照 vendor 的 `aomap_fragment`、`roughnessmap_fragment`、`metalnessmap_fragment` 与 `WebGLPrograms` 的通道选择核实）：

```text
输入 MaskMap（RGBA）            输出 packed（RGBA，线性，同一张贴图挂三个槽）
  R = metalness        ── remap(R, metalness.min, metalness.max) ─────────→ B（metalnessMap 读 B）
  G = ao               ── remap(G, ao.min, ao.max) ───────────────────────→ R（aoMap 读 R）
  A = smoothness       ── 1 - remap(A, smoothness.min, smoothness.max) ───→ G（roughnessMap 读 G）
  B = detail（不用）                                                        A = 255（常量）
```

- `remap(v, min, max) = clamp((v - min) / (max - min), 0, 1)`；`v <= min` 得 0、`v >= max` 得 1；`min === max` 时约定为 0（`material-functions.js` 的 `remapChannel`）。
- `roughness = 1 - smoothness'`：smoothness 越高越光滑；`metalness`、`roughness`、`aoMapIntensity` 三个材质标量因子固定为 `1`，最终粗糙度/金属度/AO 完全由通道 remap 结果决定。
- packed 贴图 `channel = 0`，`aoMap`/`roughnessMap`/`metalnessMap` 都通过 `TEXCOORD_0` 采样（r188 的 `getChannel(texture.channel)`：0 → `uv`）。三槽共用同一个 `DataTexture` 对象，`textureCount` 按对象计数（每材质 4 张贴图，而不是 6 张）。
- Three 的 `aoMap` 只作用于间接光（环境/半球光），本模块同时提供 PMREM 环境光照与半球光，AO 效应可见。

### 3.3 基础色调色（sRGB 编码值域，纯函数可单测）

设源像素 `c = (r,g,b)`（8-bit 字节 / 255），参数 `tint = { color, blend }`：

1. **tint blend**：`c1 = c * (1 - blend) + tint.color * blend`（逐通道，sRGB 编码值域）。
2. **RGB→HSV**：`H ∈ [0,1)`、`S ∈ [0,1]`、`V ∈ [0,1]`（非彩色时 `S=0、H=0`）。
3. **饱和度/明度**：`S' = clamp(S * saturation, 0, 1)`，`V' = clamp(V * brightness, 0, 1)`，`H` 不变。
4. **HSV→RGB** 得输出；乘以 255 四舍五入写入调色后的 sRGB 贴图。
5. **Alpha**：不参与任何运算，`out.a = src.a`（8-bit 原样复制）。

语义边界：`saturation = 0` 得灰度（V 为原 max）；灰色像素 `S = 0`，提高 `saturation` 不产生颜色；`brightness` 是乘性并截断到 1（如 `[0.2,0.4,0.6]` 在 `brightness=2` 下 V 从 0.6 截到 1，得 `[1/3, 2/3, 1]`）；`blend=0` 时 tint 无效，`blend=1` 时基础色完全替换为 tint 色（再经 HSV 调整）。

**Alpha 语义落地**：处理后贴图保留 RGBA 四通道；统计 `BaseMap.a` 的最小值，若任一像素 `a < 1`，则材质 `transparent = true`（`opacity=1`、`alphaTest=0`、`depthWrite=true`、`FrontSide`），由 Three 以 BaseMap.a 做常规混合；全部 `a = 1` 时保持不透明。快照 `materials[].maps.baseMap.stats.alpha` 与 `effective.alpha` 记录 `min/max/used/preserved`，可核对 Alpha 未丢失。当前资产中 `EmberCrystal` 的 BaseMap.a 为 1.0→约 0.67（开启透明），其余三材质全不透明。

### 3.4 法线、自发光与材质实现

- 法线贴图按原字节以线性 `DataTexture` 上传；强度仅通过 `material.normalScale.set(normalStrength, normalStrength)` 生效（不重算像素）。`normalStrength = 0` 即无扰动。
- 自发光：`material.emissive.setRGB(r, g, b, SRGBColorSpace)`（录入值为 sRGB，Three 转为线性工作空间）、`material.emissiveIntensity = intensity`、`material.emissiveMap = emissiveMap`；片元最终自发光 = `emissive × emissiveMap（sRGB 解码） × emissiveIntensity`（Three 标准 PBR 着色）。
- 材质为 Three 标准 `MeshStandardMaterial`，**没有自定义 GLSL、没有 `onBeforeCompile` 注入、没有复制阶段 8 Shader/HLSL**；这是展示侧的贴图消费实现，不构成阶段 8 Lit 套件。
- 贴图对象均为 `DataTexture`（RGBA8、`flipY=false` 对齐 glTF 左上原点 UV、`RepeatWrapping`、三线性 mipmap、`anisotropy = min(8, maxAnisotropy)`、`channel=0`），由 `png.js` 逐字节解码后经纯函数处理得到；BaseMap/EmissiveMap 为 `SRGBColorSpace`，MaskMap/NormalMap 为 `NoColorSpace`。

### 3.5 证据读取（`getSnapshot().materials[]`）

每个材质条目（含加载进度骨架）包含：

- `name`、`meshCount`、`triangleCount`、`loadedMapCount`（0–4）；
- `maps.{baseMap,maskMap,normalMap,emissiveMap}`：`path`、`role`、`colorSpace`、`loaded`、`width`、`height`、`bytes`、`decodedFormat`、`threeTexture{...}`、`stats`；
  - `baseMap.stats`：`input`/`output` 的 `summarizeRgba` 统计（r/g/b/a/luminance 的 `[min,max,mean]`，归一化 0..1）与 `alpha{source,min,max,used,preserved}`、`processing`；
  - `maskMap.stats`：`source`（原始 MaskMap 的 RGBA 统计）、`semantic`（由**打包后的实际像素**反算的 `ao`/`roughness`/`metalness`/`smoothness` 各自 `[min,max,mean]`）、`packed{r,g,b,a}`、`remap{metalness,smoothness,ao}`；
  - `normalMap.stats`：源像素统计、`normalStrength`、`normalScale`；
  - `emissiveMap.stats`：源像素统计与公式说明；
- `channels`：`describeMaterialChannels()` 的完整通道映射/公式/颜色空间；
- `effective`：`materialType`、`colorWorkingSpace`、`normalStrength/normalScale`、`metalness{min,max,sourceChannel,packedChannel,scalarFactor=1,...}`、`smoothness{...formula}`、`ao{...,aoMapIntensity:1,uvChannel:0}`、`tint`、`saturation`、`brightness`、`emissive{color,intensity,colorLinear,...}`、`alpha`、`materialOptions{type,metalnessScalar,roughnessScalar,aoMapIntensity,normalScale,emissiveIntensity,transparent,opacity,depthWrite,side}`。

失败后（error 状态）`materials` 保留最近一次尝试的诊断骨架（哪些贴图 `loaded`）；`materialCount/textureCount/geometryCount` 以资源台账 live 计数为准，失败清理后为 0；`loadedMapCount` 为本次尝试已成功解码的必需贴图累计数（诊断用，失败后保留数值，closeItem 后归零）；就绪时 `loadedMapCount = textureCount = materialCount × 4`（当前 2 材质 → 8）。

## 4. 公共 API：`createDisplayModule(options = {})`

入口 [index.js](index.js) 为原生 ESM，无构建步骤、无运行时依赖外部网络；同时再导出纯函数 `remapChannel / hsvAdjust / tuneBaseColorColor / rgbToHsv / hsvToRgb / processBaseColorPixels / packMaskMapPixels / summarizeRgba / summarizePackedMask` 与 `MASK_MAP_CHANNELS / PACKED_MASK_CHANNELS / TEXTURE_KINDS / TEXTURE_KIND_INFO / DISPLAY_SCHEMA_VERSION`，供单测与证据读取（UI 只需 `createDisplayModule`）。

```js
import { createDisplayModule } from './src/display/index.js';

const display = createDisplayModule({ baseUrl });   // 同步返回控制器，不创建 DOM、不发起加载
const unsubscribe = display.on('statechange', (event) => { /* { state, phase, itemId, error } */ });
const snapshot = await display.mount(container, { itemId: 'glow-crystal' });
// snapshot.state === 'ready' 时模型与四类贴图全部就绪并已显示
```

### 4.1 选项

| 选项 | 说明 |
| --- | --- |
| `baseUrl?: string` | 站点基准 URL（目录语义，如 `https://host/` 或子路径目录）。缺省时由 shared 在调用时使用 `document.baseURI`。所有数据/资产 URL 都通过 `resolveStreamingUrl` 相对该基准拼接；代码中不写死 host、站点根或磁盘路径 |
| `itemsUrl?: string \| (context: { baseUrl?: string }) => unknown \| Promise<unknown>` | 可选覆盖条目数据来源（扩展点，缺省用 `fetchJsonData('display-items.json', { baseUrl })`）。字符串：相对 `baseUrl`（缺省 `document.baseURI`）解析的 URL，`fetch` 读取并校验 `schemaVersion`；函数：返回数据或 Promise，结果同样校验 `schemaVersion` 与条目契约。数据错误沿用 `DATA_*` / `SCHEMA_*` 错误码。当前 UI 与产品路径不传此项 |
| `mount(container, { initialItems? })` 的 `initialItems` | 可选扩展：与 `display-items.json` 同形的 `{ schemaVersion: 1, items }` 对象，或直接传 `items` 数组（视为 `schemaVersion: 1`）。传值时本次挂载完全使用该校验结果、不请求条目接口（离线嵌入/测试用）；校验失败进入 error（`ITEMS_INVALID`/`ITEM_INVALID`）。每次 `mount` 重新读取该选项；不传则走 `itemsUrl`/默认数据 |

### 4.2 控制器方法（签名与行为）

| 方法 | 返回 | 行为说明 |
| --- | --- | --- |
| `mount(container, { itemId?, initialItems? } = {})` | `Promise<snapshot>` | 在 UI 提供的 DOM 元素容器内创建/复用 `canvas.display-canvas` 并初始化（或在重新 mount 时复用）renderer/场景/相机/灯光/ResizeObserver/指针与滚轮监听。传 `itemId` 则打开该条目，否则打开首个条目（异步）。返回的 Promise 在首个 open 结束（就绪**或失败**）后 resolve 为快照，不因加载失败 reject。`container` 需有确定宽高（模块不拥有布局/样式；0 尺寸时按 1×1 缓冲等待 ResizeObserver）。非法容器 → error(`INVALID_CONTAINER`)。同一控制器重复 mount：会释放当前条目并拆除旧挂载点上的监听/画布，复用 renderer/舞台后挂到新容器并重新打开条目 |
| `open(itemId)` | `Promise<snapshot>` | 异步打开指定条目；切换时先立即释放旧条目（旧模型不可见、计数归零）再进入 loading。失败也 resolve（state=error，error.code/message 可读）。未 mount → 返回 error(`NOT_MOUNTED`)；已销毁 → 返回 error(`DESTROYED`)。非字符串/空字符串 id → `ITEM_NOT_FOUND` |
| `retry()` | `Promise<snapshot>` | 重试当前条目（保留 `itemId`），重新完整走 GLB→四类贴图流程；若条目列表此前未取得或当前 `itemId` 不在缓存列表中，会先重新读取条目列表。未 mount → `NOT_MOUNTED`；已销毁 → `DESTROYED`；失败仍 resolve 为 error 快照 |
| `closeItem()` | `snapshot` | 释放当前条目的全部 GPU 资源（geometry/material/texture）、卸载模型、清空画面，状态回 `idle`（`itemId=null`、`materials=[]`、`timeline=[]`、计数归零、视角回默认值）；保留 renderer 与舞台；不自动加载其它条目；已 idle 时无副作用（不重复发事件） |
| `destroy()` | `snapshot` | 关闭条目 + 移除所有监听/ResizeObserver/窗口 resize 监听 + 释放舞台（环境贴图、地面、接触阴影、阴影贴图、renderer）并 `forceContextLoss()` + 移除 canvas；状态 `released`、`disposed=true`、计数归零；幂等（重复调用不再发事件）；销毁是终态，之后 `open/retry/mount` 返回 error(`DESTROYED`) 且不抛异常 |
| `resetView()` | `snapshot` | 恢复当前条目的 `initialYaw` / `initialPitch` / `initialFov`（清除拖拽与 FOV 缩放），触发按需渲染；无条目时恢复默认视角。不改变相机与目标点距离 |
| `setFov(fov)` | `number` | 只改 `camera.fov` 并 clamp 到当前条目 `[minFov,maxFov]`；返回实际 fov。非有限数值输入不改变并返回当前 fov。**不修改** `camera.position` / 目标点 / 距离 |
| `zoomBy(deltaSteps)` | `number` | 按档位缩放（只改 FOV）：`deltaSteps > 0` 为放大（fov 减小），`< 0` 为缩小（fov 增大）；每档 4°；等价于 `setFov(fov - deltaSteps * 4)` 并 clamp；返回实际 fov |
| `on(event, handler)` | `() => void` | 目前支持 `'statechange'`；回调 `{ state, phase, itemId, error }`（error 为 `{code,message}|null`，非 loading 时 phase 为 `null`）。mount 前订阅也生效；返回幂等的取消订阅函数。未知事件名抛 `RangeError`，非函数处理器抛 `TypeError` |
| `getSnapshot()` | `object` | 返回新的、可 JSON 序列化的纯对象（不含任何 THREE 对象）。字段见 4.3 |
| `getItems()` | `object[]` | 已成功读取并校验的条目数据深拷贝（UI 可读 `id/title/subtitle/category/summary/...`）；未成功读取时为 `[]`；修改返回值不影响模块内部数据 |

状态枚举：`'idle' | 'loading' | 'ready' | 'error' | 'released'`。`closeItem()` 后为 `idle`；`destroy()` 后为 `released`；`phase` 仅在 `loading` 时为 `'model'` 或 `'textures'`，其余为 `null`。`canvas.dataset.displayState`、`canvas.dataset.displayItem` 与 `container.dataset.displayState` 在每次状态/条目变化时同步；容器另有 `dataset.displayItem` 与 `dataset.displayVisible('true'|'false')`。

### 4.3 `getSnapshot()` 字段

| 字段 | 说明 |
| --- | --- |
| `state`, `phase`, `itemId`, `error` | 状态机当前值；`error` 为 `{code,message}` 或 `null`；`itemId` 为当前/请求的条目 id（列表尚未读取且未指定时为 `null`；失败后保留请求 id） |
| `fov`, `initialFov`, `minFov`, `maxFov` | 相机竖直视场角（度）与当前条目的取值域；无条目时为默认 38/38/20/65 |
| `yaw`, `pitch`, `initialYaw`, `initialPitch`, `minPitch`, `maxPitch` | 相机轨道角（度）与初始/限位值；无条目时默认 0/0/0/0/-70/70；`pitch` 始终在 `[minPitch,maxPitch]` 内 |
| `cameraDistance` | 由固定 `cameraTarget` 与 `camera.position` 实测的距离（`sqrt(dx²+dy²+dz²)`，保留 6 位）。`zoomBy/setFov/滚轮/resetView` 不改变它；仅条目首次取景（`attach`）与容器宽高比变化后的重取景会按包围球重算 |
| `cameraPosition`, `cameraTarget` | 相机位置与固定目标点 `[x,y,z]`（额外字段，便于独立核对 `cameraDistance` 与无 dolly） |
| `materialCount`, `textureCount`, `geometryCount` | 当前存活的条目级 GPU 资源数（来自资源台账 live 计数；就绪时 2 / 8 / 2；loading、error、idle、released 时均不会留下半成品，失败/关闭/销毁后为 0） |
| `loadedMapCount` | 当前/最近一次加载尝试中已成功解码的必需贴图累计数（就绪时 = `textureCount` = `materialCount × 4`；失败后保留为诊断累计；`closeItem`/`destroy` 后为 0） |
| `visible` | **仅** `state === 'ready'` 且模型已挂入场景并显示时为 `true`；在最后一张必需贴图、材质挂接与首次同步渲染成功之前始终为 `false` |
| `generation` | 加载代次；每次 `open/retry`、`closeItem`、`destroy`、重新 `mount` 递增；用于丢弃过期回调 |
| `disposed` | `destroy()` 后为 `true` |
| `loadTimeline` | 本次尝试的时间线 `{at, type, ...}`（`at` 为相对本次尝试开始的毫秒数，保留 2 位小数）。成功：`glb-start{path}` → `glb-loaded{path,bytes,materialCount,meshCount,geometryCount,triangleCount}` → `texture-loaded{material,kind,path,width,height,bytes}`（每材质四类，共 `materialCount×4` 条）→ `all-ready{materialCount,textureCount,loadedMapCount,geometryCount}` → `shown{visible:true,materialCount,textureCount,loadedMapCount,renderCount}`；`shown` 在最后一张必需贴图完成且首次同步渲染成功后写入。失败：末尾追加 `error{code,message}`。每次 open/retry 重置，closeItem 清空 |
| `materials` | 材质证据数组，见 3.5；closeItem 后为 `[]` |
| `renderCount` | `renderer.render` 实际调用次数（按需渲染证据：静置不增长；交互、尺寸变化、加载完成/释放清屏才增长） |
| `rendererInfo` | 最近一次渲染后的 `{memory:{geometries,textures}, render:{frame,calls,triangles,points,lines}, programs}`；destroy 后为最后一次记录（舞台已不存在） |
| `resources` | 资源台账 `{created, disposed, live}` × `{geometries, materials, textures}`（累计与当前存活；同一对象只计一次；destroy 后仍保留累计值便于核对 created==disposed） |
| `contextLost` | WebGL 上下文丢失标志（丢失后 state=error、code=`CONTEXT_LOST`；见 §8） |

### 4.4 加载事务、并发与失败

- **事务显示**：`open/retry` 开启新代次 → 立即释放旧条目并 `visible=false` → `loading/model` → GET+解析 GLB 并校验材质槽与网格属性 → `loading/textures` → 顺序读取每材质 `baseMap→maskMap→normalMap→emissiveMap` → 全部就绪后构建材质、挂场景、同步渲染一帧成功 → 写 `shown` → 才切到 `ready`、`visible=true` 并 emit。任一必需资源失败：进入 `error`，本地已创建的几何体/材质/贴图全部释放并隐藏清屏，不挂半成品，不发 `ready`。
- **并发/取消**：每次 `open/retry` 递增 `generation`、`AbortController.abort()` 上一次加载并开启新信号；加载器在每个 `await` 后检查令牌，过期结果（包括已创建的资源）在本地释放后静默丢弃，绝不挂到新条目上、不改状态、不发 error；被取代的 `open` Promise 也 resolve（返回当时控制器的快照，通常为 B 的 loading/ready）。`closeItem()`/`destroy()` 同样递增代次并取消在途加载。`closeItem` 后旧响应到达不再改变 idle 状态；`destroy` 后保持 released。列表读取任务独立于单次加载信号，但 `awaitAbortable` 会立即归还被取代调用；最近读取任务在 destroy 时一并 abort。
- **可预期失败不 reject**：`mount/open/retry` 的 Promise 均 resolve 快照；监听器异常被隔离（`console.warn`），不会打断状态流转。页面无未处理 Promise 拒绝（自测断言）。
- **错误码**（`getSnapshot().error.code`）：

| 场景 | code |
| --- | --- |
| 未 `mount` 调 `open/retry` | `NOT_MOUNTED` |
| 销毁后调用 `open/retry/mount` | `DESTROYED` |
| `mount` 容器非法 | `INVALID_CONTAINER` |
| 条目不存在 / open id 非法 | `ITEM_NOT_FOUND` |
| 条目列表结构/条目字段不合法 | `ITEMS_INVALID` / `ITEM_INVALID` |
| 数据请求网络/HTTP/JSON 解析失败 | `DATA_NETWORK` / `DATA_HTTP` / `DATA_PARSE` |
| `schemaVersion` 缺失/非整数/不支持 | `SCHEMA_INVALID` / `SCHEMA_UNSUPPORTED` |
| 数据读取被取消（内部） | `ITEMS_ABORTED`（正常情况下被令牌丢弃，不呈现给用户） |
| GLB 网络/HTTP/解析/结构不合法 | `MODEL_NETWORK` / `MODEL_HTTP` / `MODEL_PARSE` / `MODEL_INVALID` |
| GLB 材质与数据 `materials` 不一一对应 | `MATERIAL_MISMATCH` |
| 贴图网络/HTTP/解码/格式不合法 | `TEXTURE_NETWORK` / `TEXTURE_HTTP` / `TEXTURE_PARSE` / `TEXTURE_INVALID` |
| WebGL 创建/环境生成失败、渲染失败、上下文丢失 | `RENDERER_UNAVAILABLE` / `RENDER_FAILED` / `CONTEXT_LOST` |
| 其它未归类的异常 | `UNKNOWN` |

错误 `message` 面向用户/日志，含出错的相对路径、材质名、贴图角色、HTTP 状态或字段说明；快照不包含堆栈或本机绝对路径（`itemsUrl` 自定义 URL 的消息按调用方提供的字符串呈现）。旧条目被新请求取代属于正常取消，不进入 error。

## 5. 贴图解码与格式边界

- 运行时 `png.js` 只解码 **PNG 8-bit、非隔行、colorType 2（RGB）或 6（RGBA）**；逐字节 CRC32 校验与行滤波还原（None/Sub/Up/Average/Paeth），校验 IHDR 与解压长度。RGB 输入补 `A=255` 并记为 `decodedFormat: 'RGB8→RGBA8'`。
- `MaskMap` **必须**为带 Alpha 的 RGBA PNG（A=光滑度）；若 RGB PNG → `TEXTURE_INVALID`。BaseMap 可为 RGB（alpha 视为 1）或 RGBA；NormalMap/EmissiveMap 均可为 RGB/RGBA（透明通道不参与语义）。
- 当前**不支持** JPEG/WebP/16-bit/调色板/隔行 PNG/KTX2/Basis/Draco 压缩 GLB；数据校验会拒绝非 `.png` 贴图路径（`ITEM_INVALID`），其它不支持的 PNG 变体在解码时报 `TEXTURE_PARSE`（`PngError` 说明原因），尺寸上限 4096。
- 解码使用浏览器/Node 原生的 `DecompressionStream('deflate')` 与自写 PNG 块解析，不经过 `<canvas>` 2D 管线，避免浏览器色彩管理或预乘 Alpha 改写 BaseMap.a、线性法线与遮罩通道。

## 6. 渲染、取景与交互

- **渲染器**：`WebGLRenderer({ canvas, antialias:true, alpha:true, premultipliedAlpha:true, preserveDrawingBuffer:true, powerPreference:'high-performance' })`；透明清屏（alpha 0）让 UI 容器背景透出；`outputColorSpace = SRGBColorSpace`、ACES Filmic 色调映射、曝光 1.08；`shadowMap.enabled = true`、类型 `PCFShadowMap`（three r188 已移除 PCFSoftShadowMap）。WebGL 创建失败 → `RENDERER_UNAVAILABLE`。
- **光照/舞台**（舞台常驻，不计入 item 台账，destroy 时释放）：程序化摄影棚环境（自建发光面板场景 + `PMREMGenerator.fromScene`，无外部 HDR/环境图）；半球光 0.42、暖白主平行光 2.35（1024² 阴影、`autoUpdate=false`、条目挂接/切换时更新一次）、冷色轮廓平行光 1.05、暖色补光 0.32、`scene.environmentIntensity=0.82`；`ShadowMaterial` 接地阴影面与径向接触阴影（舞台自有程序化 128² 贴图）。
- **取景**：加载后把模型归一化（包围球半径缩放到 1、中心对齐、包围盒底部落在 y=0），目标点取归一化后包围球球心并**固定**；`distance = radius / sin(min(竖直半视场, 水平半视场)) × 1.12`（clamp 到 `[radius×1.25, 16]`），按当前容器宽高比与条目 `initialFov` 计算。容器宽高比变化时仅重算该 distance 以完整容纳模型（不是缩放操作，不改 fov/yaw/pitch）。
- **相机**：`position = target + distance × (cosPitch·sinYaw, sinPitch, cosPitch·cosYaw)`，`lookAt(target)`，`near=0.05, far=120`；`pitch ∈ [minPitch,maxPitch]`（数据限制在 ±89° 内，默认 ±70°），不会翻转/gimbal 奇异。**`zoomBy / setFov / 滚轮 / resetView` 都不修改 `target` 或 `distance`，也不重新计算相机位置（只改 `camera.fov` 并 `updateProjectionMatrix`）**；拖拽只沿固定半径球面改变 yaw/pitch，`cameraDistance` 不变。代码无 OrbitControls、无 dolly/相机平移缩放逻辑。
- **交互**（`state==='ready'` 时生效）：画布上按住左键（或单指触摸经 Pointer Events）拖拽：`yaw += -dx × 0.32°/px`，`pitch += dy × 0.28°/px` 并 clamp；`pointercancel/lostpointercapture` 结束拖拽。滚轮：把 `deltaY` 归一化为像素（line×16、page×100），单次事件折算 `-pixels/100` 档并限制在 ±3 档，正值=放大（fov 减小）；只改 fov。`resetView`、`setFov`、`zoomBy` 由界面按钮/脚本直接调用，任何时刻可用（无条目时作用于默认视角）。
- **按需渲染**：只在交互（拖拽、滚轮、按钮/API）、容器尺寸变化、条目首次显示（同步渲染）、失败/关闭清屏时调用 `renderer.render`；`requestAnimationFrame` 仅用于合并交互帧，不运行业务动画循环。静置时 `renderCount` 不增长（自测有 360ms 静置断言）。
- **尺寸与 DPR**：`ResizeObserver` 观察容器 + `window.resize`；画布内联样式仅 `display:block; width:100%; height:100%; userSelect:none` 与 `touch-action:none`（由 controls 设置 cursor/touch-action）；`renderer.setSize(round(容器 client 尺寸), false)` 保持 canvas 随 CSS 布局；像素比 `min(2, devicePixelRatio)`。尺寸为 0 时用 1×1 缓冲，待 RO/visibility 恢复后补算。DPR 变化由 window resize 事件驱动（未额外监听 `matchMedia` resolution）。
- **不拥有页面样式**：不写全局 `<style>`、不设置容器样式；容器宽度/高度、圆角、背景由 UI 提供。背景透明或由 UI 渐层衬托均可（验证外壳见 `web/tools/display/verify-harness.html`）。

## 7. 资产与素材来源

### 7.1 原创程序化生成（许可：随仓库根 [LICENSE](../../../LICENSE)，MIT）

两件原创科普展品（地质标本主题），全部由 [generate-display-assets.py](../../tools/display/generate-display-assets.py) 使用确定性随机种子程序化生成：不读取/复制任何参考项目、网络模型或贴图；GLB 2.0 二进制由脚本用 Python 标准库 `struct/json` 手写，PNG 由 numpy 频域噪声 + Pillow 写出（Pillow 仅用于写 PNG，numpy/Pillow 为开发机依赖，**不进入运行时**）。生成脚本头部注明“本项目原创程序化生成，许可随仓库（见根 LICENSE）”。

| 条目 id | 标题 | GLB（`Display/models/`） | 材质（与 GLB 一致） | 贴图目录（`Display/textures/`） |
| --- | --- | --- | --- | --- |
| `glow-crystal` | 辉光晶簇：青蓝萤石晶簇 · 含金玄武岩基座 | `glow-crystal.glb`（48,784 B；LumenCrystal 312 三角面 / AuricBasalt 266 三角面） | `LumenCrystal`（青蓝自发光晶体，全不透明）、`AuricBasalt`（含金矿脉玄武岩，金属度/光滑度随遮罩变化） | `glow-crystal/{crystal,basalt}-{base,mask,normal,emissive}.png` |
| `ember-bloom` | 余烬晶簇：橙红菱镁矿晶簇 · 白垩岩基座 | `ember-bloom.glb`（46,720 B；EmberCrystal 320 三角面 / ChalkBase 224 三角面） | `EmberCrystal`（橙红自发光晶体，BaseMap.a 由根到尖渐降至半透明）、`ChalkBase`（白垩质多孔粗糙基座，非金属） | `ember-bloom/{ember,chalk}-{base,mask,normal,emissive}.png` |

- 每材质四类贴图齐全：4 材质 × 4 = **16 张 PNG**；BaseMap 512×512 RGBA，MaskMap 256×256 RGBA，NormalMap/EmissiveMap 256×256 RGB（PNG 总计约 1.91 MB）。`Display/` 下模型+贴图合计 **2,002,411 B（1.91 MiB）**；另 `Data/display-items.json` 6,324 B。均低于 4 MB 的体量目标。
- 每 GLB：每个材质一个 primitive，含 `POSITION`/`NORMAL`/`TEXCOORD_0` 与 `indices`、平面着色硬边晶面；两个材质槽、一个 scene；不内嵌贴图。几何造型：六方/五方柱晶面 + 锥形晶尖簇、不规则岩丘、多边形倒角基座（ember 为两级六边形台阶）；不是立方体占位。
- 贴图语义与打包见 §3.1（HDRP 约定）；`BaseMap.a` 在 EmberCrystal 上有实际半透明像素（最小约 0.67），其余 BaseMap 全不透明。
- 可复跑：在仓库根执行 `python web/tools/display/generate-display-assets.py`（需要 numpy + Pillow；本工作区 `load_workspace_dependencies` 返回的 Python 已带 numpy 2.3.5 / Pillow 12.3.0），脚本幂等覆盖输出上述 19 个文件（2 GLB + 16 PNG + 1 JSON）。
- **`.meta` 不手写**：`Assets/StreamingAssets/Display/` 与 `display-items.json` 的 `.meta` 由 Unity 编辑器/管线刷新生成；生成脚本只写 GLB/PNG/JSON，不创建 `.meta`。

## 8. 已知限制与未决项

- **U5（阶段 8）**：HDRP 通道位与参数命名/语义的最终契约由阶段 8 定稿；本模块按上述实现默认实现，阶段 8 变更时需与 [material-contract.js](material-contract.js) 同批更新并复核本 README 与证据。阶段 3 未复制/未预实现阶段 8 Shader、HLSL 或五变体。
- **贴图/模型格式**：仅 8-bit PNG（RGB/RGBA，非隔行）与未压缩 GLB（无 Draco/Meshopt/KTX2/JPEG/WebP/16-bit PNG）；体积、mipmap、各向异性设置未针对低端 GPU/移动端实测。
- **Alpha 混合**：`transparent=true` 时保留 `depthWrite=true`，对半透明晶簇在一个合并网格内部不做逐三角形排序；视觉可接受，但极低 alpha 或大量叠层时可能有常规透明伪影。未实现 alpha-to-coverage / OIT / transmission。
- **渲染范围**：无 Bloom/后处理泛光（自发光由标准 PBR 发光 + ACES 色调映射表现）；无折射/透射、无动态阴影更新循环；高光/环境来自程序化 PMREM 环境，不是外部 HDR 贴图。
- **WebGL 上下文丢失**：监听 `webglcontextlost` 并 `preventDefault()`，进入 `error/CONTEXT_LOST` 并释放条目/取消加载；本阶段**不实现自动恢复**（无上下文重建），需 `destroy()` 后新建控制器。此路径未做故障注入实测。
- **DPR 变化**：通过 `window.resize` 事件更新（真实浏览器缩放/换屏会触发）；未额外监听 `matchMedia('(resolution)')`。CDP `Emulation.setDeviceMetricsOverride` 本身不派发 resize，实测中显式派发以覆盖同一路径。
- **性能**：仅在无头 Chrome + SwiftShader 软件光栅下实测功能与正确性，未测硬件 GPU 帧时间、长时内存/显存曲线；按需渲染避免空闲循环，但未做性能基准承诺（U8 归阶段 4 补验）。
- **Unity 侧**：`.meta` 由 Unity 生成；本模块不依赖 Unity 运行时，也不触达 `Assets/Scripts`、asmdef 或 Unity 侧资产服务。
- **条目列表热更新**：条目列表在首次成功后缓存；`retry()` 仅在列表缺失或当前 `itemId` 不在缓存时重新请求列表。运行期修改 `display-items.json` 不会自动刷新已缓存列表（刷新需新建控制器或先触发一次列表失败）。
- **未验证项**：真实设备/硬件 GPU 渲染、Electron 壳、Vite/TS 阶段 4 构建与子路径部署集成、拖拽在触摸屏实机上的手势手感、长时大数据量/多条目内存压力、WebGL 上下文丢失恢复、可访问性（键盘旋转/缩放未要求故未实现）——以上记为未验证，不在本模块自验中声称通过。

## 9. 本地验证（可复跑）

```powershell
# 1) 生成原创资产与 display-items.json（需要 numpy + Pillow；本工作区 Python 运行时已提供）
python web/tools/display/generate-display-assets.py

# 2) 纯函数 / 数据契约 / PNG 解码 / 取景不变量自测（零第三方依赖）
node web/tools/display/material-selftest.mjs
#    最近一次结果：14 项通过、0 失败

# 3) 无头 Chrome 端到端实测（本机 Chrome 160；静态 harness 服务 + CDP；产物写 .plan/display-verify/）
node web/tools/display/verify-display-browser.mjs
#   （--smoke 仅做首屏加载与截图）
```

最近一次浏览器实测（2026-12-23，本机 Windows / Node v24.19.0 / Headless Chrome 160，`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`）结果：**160 项检查全部通过（0 失败）**；报告与截图位于已忽略的 `.plan/display-verify/`（`report.json`、`verify-run.log`、`01-glow-crystal-ready.png`、`01-glow-crystal-pip.png`、`03-ember-bloom-ready.png`、`03-ember-bloom-pip.png`、`04-closed-idle.png`、`05-texture-error.png` 等）。摘要：

- **A-01 加载与显示时机**：`mount` 同步处于 `loading/model`；事件流 loading(model)→loading(textures)→ready；loading 全程 `visible=false`、`loadedMapCount<8`；`loadTimeline` 为 glb-start → glb-loaded → 8×texture-loaded → all-ready → shown，`shown.at` ≥ 最后一张 `texture-loaded.at`；就绪后 `materialCount=2`（=GLB 材质数）、`textureCount=8`、`loadedMapCount=8`、`geometryCount=2`。
- **T2 网络**：先 GLB 后 8 张贴图（GLB 响应完成时间 ≤ 首张贴图请求开始时间）；数据读取一次；全部请求同源本地，无外网/CDN；正常路径 `console.error`/`console.warn`/未捕获异常/未处理 Promise 拒绝均为 0。Log 域另有 4 条 SwiftShader 的 `GPU stall due to ReadPixels` 性能提示（`source=rendering`，非错误，来自截图/像素读取；故障注入阶段的 6 条 error 级 Log 均为注入 404/500/503 的浏览器网络日志 `source=network`）。
- **A-02 旋转/重置**：真实 CDP 鼠标拖拽使 yaw/pitch 变化；向下/向上大幅拖拽 pitch 分别被夹在 `maxPitch=70` / `minPitch=-70`；`resetView()` 恢复 yaw=-28、pitch=12、fov=38，相机位置回到初始；全程 `cameraDistance=3.44014` 不变（glow-crystal 首屏宽高比下）。
- **A-03 FOV 缩放**：`zoomBy(2)` 38→30、`zoomBy(100)` clamp 到 20、`zoomBy(-100)` clamp 到 65、`setFov(5/500)` clamp 到 20/65、`setFov(NaN)` 无效；真实滚轮（deltaY=-120）放大、连续 +5000 逐次增大并 clamp 到 65；所有操作后 `cameraDistance` 与 `cameraPosition` 均与初始完全一致；无 OrbitControls/dolly。
- **A-04 材质语义**：四类贴图均实际请求、解码、处理并挂接；快照 `materials[].channels/effective/maps/stats` 可核对：BaseMap 调色前后亮度统计变化且 Alpha 保留；LumenCrystal 全不透明，EmberCrystal `BaseMap.a` 0.667–1 → `transparent=true`（最低 alpha 区间），ChalkBase 非金属/粗糙（金属度 max 0.1255、smoothness 均值 0.1033 低于晶体）；AuricBasalt MaskMap remap 后金属度最高 >0.9、粗糙度最低 <0.15（金脉 vs 岩石）；`MetalnessMap/RoughnessMap/AoMap` 由同一打包贴图提供并实测通道语义。
- **A-05 失败/并发/释放**：未知条目 → `ITEM_NOT_FOUND`（retry 仍保留 itemId 报错，open 有效条目恢复）；GLB 首次 404 → `MODEL_HTTP`（无资源）→ retry 成功；末张贴图 503 → `TEXTURE_HTTP`、`loadedMapCount=7` 诊断但 `materialCount/textureCount=0`、7 张贴图+2 几何体全部 `disposed==created`、无 `shown` → retry 成功；条目列表首次 500 → `DATA_HTTP`、retry 重读列表并打开首条；`schemaVersion=2` → `SCHEMA_UNSUPPORTED`；条目字段缺失 → `ITEM_INVALID`；数据 404 → `DATA_HTTP`；`initialItems` 永久缺贴图 → `TEXTURE_HTTP` 且无半成品、未受影响条目可打开；未 mount → `NOT_MOUNTED`；非法容器 → `INVALID_CONTAINER`。真实延迟下 A→B 快速切换：最终 B ready、时间线/材质/资源仅属 B，A 延迟响应到达后 generation/renderCount/材质不变，无 error 事件；加载中 `closeItem()` 后保持 idle、旧响应到达无 ready/error、资源 live=0；`destroy()` 后 released/disposed、幂等、旧 canvas 派发事件不改变状态/视角/渲染/generation；加载中 destroy 后保持 released。
- **A-06 数据读取**：数据来自 `Assets/StreamingAssets/Data/display-items.json`（`schemaVersion:1`、英文小写文件名）；`fetchJsonData` 校验版本；所有条目、路径、参数、相机字段校验失败有明确 code/message（自测 14 项覆盖）。
- **按需渲染/自适应**：ready 后静置 360ms `renderCount` 不增长；拖拽/滚轮/FOV/尺寸变化触发新帧；容器改 480×560（aspect 0.857）后 canvas 缓冲同步、窄画幅 `cameraDistance` 3.12528→3.5835、fov/yaw/pitch 不变；DPR=3 时缓冲按 2 倍封顶；`closeItem` 后重开计数恢复 2/8/2、无残留、台账 live 与计数一致；`mount({itemId})` 直接打开指定条目；`on` 取消订阅生效；未知事件/非函数处理器分别抛 `RangeError`/`TypeError`；`getItems()/getSnapshot()` 为深拷贝；`initialItems` 传 items 数组可用；同一控制器重复 `mount` 复用舞台且只保留一张画布。
- **限制**：以上均为无头 Chrome + SwiftShader 的模块级/静态 harness 结果；真实 GPU、Electron/Vite 阶段 4 集成、触摸实机等未验证（见 §8）。

> `.plan/display-verify/` 等临时产物已被 `.gitignore` 忽略；正式提交只包含 `web/src/display/**`、`web/tools/display/**`、`Assets/StreamingAssets/Display/**` 与 `Assets/StreamingAssets/Data/display-items.json`（及其由 Unity 生成的 `.meta`）。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
