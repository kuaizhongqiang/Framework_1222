# 阶段 8 Lit 套件详细方案

- 读者：项目负责人、阶段 8 实施 agent、方案/阶段审查 agent 与 PR 评审者
- 类型：实施方案（阶段 8 详细方案）；只展开 [GitHub #19](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 与 #10/#16/#17 的已拍板口径及实施设计，不新增技术决策
- 权威范围：执行顺序与技术口径以 [GitHub #19 首轮实施方案（简版）](https://github.com/kuaizhongqiang/Framework_1222/issues/19) 正文及其 2026-12-22 Owner 评论为准；上游依据为已关闭决策 issue #10（URP 管线 + HDRP 贴图标准）、#16（贴图通道与变体定义）、#17（皮肤迁移范围）、#4/#5/#18 的平台与包口径。实施顺序与阶段边界见 [总体方案](00-overall-plan.md)；审查判据见 [审查阶段方案](99-review-stage-plan.md)；原始需求仅引用 [requirement.md](../raw/requirement.md) §展示模块（展示贴图口径的原始输入），调研线索见 [初步调研报告](../research/01-initial-research.md) 与 [参考项目复用调研](../research/02-reference-reuse.md)。
- 状态：2026-12-22，v1.0；依据 #19 与 #10/#16/#17 的结论及 2026-12-22 对当前工程与 Rehab 参考工程的只读核对。文中“已拍板”指来自上述 issue 的结论；“拟定（实现默认）”指 #19 未定稿、由本方案或实现首次设计采用的工作口径，须在实现首次提交时以 HLSL 常量、测试或设计同批修改固定；“建议”仅为实现建议；“未决”指尚未拍板、由实现首次设计给出明确默认并补测试或另立 `type/decision` issue 的事项，不作为既定事实。
- 依赖：#19 与 #10/#16/#17；[总体方案](00-overall-plan.md)、[审查阶段方案](99-review-stage-plan.md)；根 [AGENTS.md](../../AGENTS.md)、[docs/AGENTS.md](../AGENTS.md)、[design/AGENTS.md](AGENTS.md)；当前工程基线（团结引擎 `2022.3.62t16`、URP `14.2.0-t1`、Linear 颜色空间，见 [初步调研报告](../research/01-initial-research.md) §3）；Rehab 参考工程（只读）。
- 适用平台：Windows / WebGL（现阶段不做 VR，目标以 WebGL 为准，#4/#18/#19）；渲染管线为 URP `14.2.0-t1`。
- 不适用范围：不引入 HDRP 包、不切换 HDRP 管线；不定义阶段 3 展示/漫游、阶段 6/7 Demo 的业务材质与 Demo 内容；不在本阶段把 Rehab `Skin.shader` 重构到共享 HLSL/Editor；不迁入 Rehab 的 `OldPatient` 模型、Legacy 材质、Eye/Cornea/CameraBg 等其他资产；不处理 VR 专属渲染；不建立过程台账。

## 1 目标与边界

### 1.1 目标

在阶段 7 之后交付可在 URP `14.2.0-t1` 上使用的 Lit 材质套件，统一“HDRP 贴图标准”的输入通道与调色能力，供后续展示、漫游与业务场景复用，同时按 #17 A 原样带入 Rehab 皮肤资产，保留其原实现并留待后续重构。

### 1.2 交付范围（#19 阶段 8 第 1–5 步）

1. 共享基础 HLSL：CBUFFER/顶点与片元公共结构、贴图采样、HDRP MaskMap 解码与金属度/光滑度/AO 各向 min/max remap、法线解包与强度、自发光、基础色颜色混合与饱和度/明度调整（RGB→HSV→RGB）、Alpha 处理；保持 SRP Batcher 兼容。
2. 五个 Shader：`StandardLit`（不透明 PBR）、`ClearCoatedLit`（标准层上增加清漆遮罩/光滑与清漆高光）、`CubeMapMetallicLit`（Cubemap 采样 × 强度 × 颜色 multiplier）、`TransLit`（Alpha Blend，使用 BaseMap.a）、`AlphaCutLit`（Opaque + Alpha Clip）；均含 ForwardLit 及必要的阴影/深度 Pass，具体通道契约在实现中以 HLSL 常量和测试固定。
3. Editor 脚本：共享 `ShaderGUI` 基类 + 各 Shader 专属装饰，按 BaseMap / MaskMap / Normal / Emissive / 变体专属项分组，带 min/max、开关与提示。
4. 皮肤资产迁移：从 Rehab 原样带入 `Assets/Shader/Rehab/Skin.shader`、`SkinSSSLUT.png`、`SkinSpecLUT.png`、4 个 `Std_Skin_*_Pbr.mat` 及所引用贴图（约 39 MB），保留原实现，不先改名或重构；只带最小依赖，不扩带其他资产。
5. 验证：静态检查 HLSL/Shader 结构；Unity 可用后确认 Console 0 compile error、材质参数与开关无异常、至少一个预览场景检查贴图与颜色。

### 1.3 边界与不做清单

- 不安装 HDRP 包、不修改 `Packages/manifest.json` / `Packages/packages-lock.json`（#10/#19 明确 URP 管线 + HDRP 贴图标准）。
- 不新增第三方 Shader 包或插件；不改现有 `Framework.Runtime.asmdef` 与现有目录语义；仅按 §3.2 拟定新增 Editor-only 测试程序集 `Lit.Tests.asmdef`（不改运行时程序集，创建在实现任务中执行；根手册 §3 第 6 条）。
- 不把五 Shader 的目录命名、显示名、测试程序集布局写成已拍板；本方案中这些均为拟定，首次实现确认后同批更新本文档与测试。
- 本阶段不定义业务 Demo 内容、不编造预览用的业务模型与题材（#19）。
- 皮肤资产不先重构、不改名、不改其内部实现；重构到共享 HLSL/Editor 属后续工作（#17 A/#19）。

## 2 已拍板口径与来源

### 2.1 事实（可复查）

1. 当前工程只有 URP `14.2.0-t1`，没有 HDRP 包与 HDRP 资产；颜色空间为 Linear（[初步调研报告](../research/01-initial-research.md) §3、#10 背景）。
2. `docs/raw/requirement.md` §展示模块写“贴图采用标准 unity hdrp 管线 lit 材质标准，basemap/maskmap/normalmap/emissionmap”，这是原始需求输入，不等于管线选择；管线口径以 #10 为准。
3. #16 背景记录了 HDRP Lit 常见打包：BaseMap、MaskMap（R=Metallic、G=AO、B=Detail Mask、A=Smoothness）、NormalMap、EmissiveMap；并指出 `CubeMapMetallicLit` 不是标准 HDRP 名称、`TransLit` 可能是 Alpha Blend 或 Transmission，故 #16/#19 单独给出定义。
4. Rehab 参考工程（只读，2026-12-22）存在 `Assets/Shader/Rehab/Skin.shader`（内部 Shader 名 `"Rehab/Skin"`，声明 `_BaseMap/_BaseColor/_NormalMap/_NormalScale/_MaskMap/_SSSLUT/_SpecLUT/_AlphaClip` 等属性）、`Assets/Shader/Rehab/Textures/SkinSSSLUT.png` 与 `SkinSpecLUT.png`（同目录另有同名 `.json`）、`Assets/Model/Character/OldPatient/Materials/Std_Skin_{Head,Body,Arm,Leg}_Pbr.mat`；参考项目根目录未发现单独 LICENSE（[参考项目复用调研](../research/02-reference-reuse.md) §2、#17 背景）。
5. 只读抽查 `Std_Skin_Head_Pbr.mat`：材质引用的槽位包括 `_BaseMap/_NormalMap/_MaskMap/_SSSMap/_MicroNormalMap/_MicroNMask/_TransMap/_SSSLUT/_SpecLUT`；`.fbm` 目录有对应 Diffuse/Normal 贴图，`textures/.../CC_Base_Body/Std_Skin_*_Pbr/` 有配套贴图。具体清单以迁移前逐材质清点为准。
6. 只读快照发现：`Skin.shader.meta`、LUT 的 `.meta` 与部分皮肤贴图 `.meta` 的 `guid` 为 Tuanjie 的 base64 形式，而抽查的 `.mat` 内记录的是 32 位十六进制 GUID，且在 Rehab `Assets/` 的 `.meta` 中未匹配到这些 32 位 GUID；迁移导入后是否出现 Shader/LUT/贴图引用丢失须在 Unity 中实测确认（见 §6.1）。

### 2.2 已拍板结论

| 编号 | 结论（摘） | 来源 |
| --- | --- | --- |
| D1 | 重写 Lit 套件，适配 URP 管线，采用 HDRP 贴图标准；包含标准 Lit、Clear Coated Lit、CubeMap Metallic Lit、Trans Lit、Alpha Cut Lit；另从 Rehab 引入皮肤材质 | #10 |
| D2 | 实现顺序：先写基础 HLSL → 再写每一个 Shader → 最后为 Shader 写 Editor 脚本装饰 Inspector 面板 | #10 |
| D3 | 通用输入为 BaseMap、MaskMap、NormalMap、EmissiveMap；Alpha 取 BaseMap.a | #16 |
| D4 | 金属度、光滑度、环境光遮蔽按各自 min/max remap 输出 | #16 |
| D5 | 法线强度可调 | #16 |
| D6 | 自发光颜色与贴图相乘、强度再相乘 | #16 |
| D7 | 基础色输出前允许调整颜色混合、饱和度、明度，即 RGB→HSV 调整后再转回 RGB | #16 |
| D8 | `CubeMapMetallicLit` 增加 Cubemap 贴图采样，并增加强度和颜色 multiplier | #16/#19 |
| D9 | #19 补全变体定义：`StandardLit` 不透明 PBR；`ClearCoatedLit` 标准层上增加清漆遮罩/光滑与清漆高光；`TransLit` 为 Alpha Blend 并使用 BaseMap.a；`AlphaCutLit` 为 Opaque + Alpha Clip；`CubeMapMetallicLit` 为 Cubemap 采样 × 强度 × 颜色 multiplier | #19 阶段 8 第 2 步 |
| D10 | 五个 Shader 均含 ForwardLit 及必要的阴影/深度 Pass；具体通道契约在实现中以 HLSL 常量和测试固定 | #19 阶段 8 第 2 步 |
| D11 | Editor 脚本：共享 `ShaderGUI` 基类 + 各 Shader 专属装饰，按 BaseMap / MaskMap / Normal / Emissive / 变体专属项分组，带 min/max、开关与提示 | #19 阶段 8 第 3 步 |
| D12 | 皮肤资产按 #17 A 原样带入：`Assets/Shader/Rehab/Skin.shader`、`SkinSSSLUT.png`、`SkinSpecLUT.png`、4 个 `Std_Skin_*_Pbr.mat` 及所引用贴图（约 39 MB）；保留原实现、不先改名或重构，只带最小依赖，不扩带 `OldPatient` 模型等其他资产；后续再重构到共享 HLSL/Editor | #17 A、#19 阶段 8 第 4 步、#19 风险段 |
| D13 | Rehab 皮肤贴图/Shaders 的许可与来源按参考项目原样带入的范围由本次拍板授权；不扩带 `OldPatient` 模型等其他资产 | #19 风险段 |
| D14 | Lit 套件为第 8 阶段（末位），排在前 7 个阶段之后；Demo 具体内容进对应阶段再定，不预先编造 | #19 正文与 2026-12-22 Owner 评论 |
| D15 | 保持 SRP Batcher 兼容 | #19 阶段 8 第 1 步 |
| D16 | 验证口径：静态检查 HLSL/Shader 结构；Unity 可用后 Console 0 compile error、材质参数与开关无异常、至少一个预览场景检查贴图与颜色；未跑过的不写成通过 | #19 阶段 8 第 5 步、风险段 |
| D17 | ClearCoat 的具体遮罩通道、Cubemap 是否按粗糙度选择 mip 等未定细节，由实现首次设计时给出明确默认并补测试；不写成已拍板 | #19 风险段；#16 备选方案 |
| D18 | 平台口径：不做 VR；Windows 与 WebGL 共用 WebGL 内容（本阶段 Shader 需面向 Windows/WebGL 目标） | #4/#18/#19 |

### 2.3 覆盖与补全关系（事实）

1. #19 的 2026-12-22 Owner 评论覆盖 #17 中“Lit 套件下一项立即开工”的顺序安排；#10 只定 Lit 内部实现顺序，未定开工时机。本方案以 #19 为准，Lit 套件排第 8 阶段。
2. #16 结论未逐项定义 `TransLit`/`ClearCoatedLit`/`AlphaCutLit`；#19 阶段 8 给出三者定义，以 #19 为准（D9）。
3. #17 A 与 #19 风险段共同确认 Rehab 皮肤资产按原样带入的授权范围与“不扩带其他资产”的边界。

### 2.4 判断与建议（非拍板）

- **判断**：“URP 管线 + HDRP 贴图标准”在工程上指采用 HDRP Lit 的贴图打包方式与语义，而不是引入 HDRP 渲染管线；五个 Shader 需按 URP `14.2.0-t1` 重写，不能直接套用 HDRP 代码。HDRP 14.2 的 MaskMap 常见打包（R=Metallic、G=AO、B=Detail Mask、A=Smoothness）可作为实现默认，但须按 D10/D17 以 HLSL 常量和测试固定，本文不作为已拍板结论。
- **判断**：Rehab 皮肤资产自带独立 Shader 实现与 LUT 依赖，按 D12 原样保留会与五 Shader 并存两套实现；这是 #17 A 明示的阶段性安排，不构成违反“单一真源”，但迁移文档须说明“共享实现为后续重构目标”。
- **建议**：新套件目录采用独立目录集中存放共享 HLSL、五个 Shader 与 Editor 脚本（见 §3.2），避免与 Rehab 迁入目录混放；目录名与显示名在实现首次提交时确认并同批更新本文档。

## 3 详细方案

### 3.1 实施顺序与交付切片

严格按 #10/#19 内部顺序（D2、D10、D11、D12），每个切片独立走 issue / 分支 / PR，便于静态审查与分步补验：

1. **切片 A：共享基础 HLSL + 契约常量 + 通道常量测试**（§3.4、§3.7）。
2. **切片 B：五个 Shader**（§3.5），按 `StandardLit` → `ClearCoatedLit` → `CubeMapMetallicLit` → `TransLit` → `AlphaCutLit` 逐个落地；每个 Shader 与共享 HLSL 的接口改动同批更新。
3. **切片 C：Editor ShaderGUI**（§3.6），依赖切片 B 已固定的属性名与关键字。
4. **切片 D：Rehab 皮肤资产迁移**（§3.8）+ 预览场景与验证记录（§3.9、§5）；在 Unity/MCP 可用时先完成 A–C 的编译验证，再完成迁移验证。若 PTC 模式下 Unity/MCP 不可用，A–C 可先按静态审查提交，但切片 D 的 `.meta` 生成与导入必须待 Unity 可用后完成，不得手写 `.meta` 冒充完成。

### 3.2 目录与命名约定（拟定，实现首次设计确认）

以下路径与显示名均为实现默认，不是 #19 已拍板的固定命名；首次实现提交时确认并同批更新本文档与测试。

| 用途 | 拟定路径 / 名称 | 说明 |
| --- | --- | --- |
| 共享基础 HLSL | `Assets/Shader/Lit/Include/LitCore.hlsl` | 所有五 Shader 唯一公共包含文件；常量、结构体、采样与解码/调色函数集中于此 |
| 五个 Shader | `Assets/Shader/Lit/{StandardLit,ClearCoatedLit,CubeMapMetallicLit,TransLit,AlphaCutLit}.shader` | 文件名与 #19 变体名一致；内部 Shader 名建议 `Framework/Lit/<Name>` |
| Editor ShaderGUI | `Assets/Editor/Lit/LitShaderGUI.cs` 及各 Shader 的 GUI 子类（如 `StandardLitGUI.cs` 等） | 放 `Assets/Editor/Lit/`（默认编辑器程序集），不新增 asmdef：Editor 专用、仅依赖 UnityEditor（与 UnityEngine）、不进运行时程序集，也无需被运行时程序集引用 |
| 测试 | `Assets/Tests/EditMode/Lit/*.cs` + `Assets/Tests/EditMode/Lit/Lit.Tests.asmdef`（拟定） | 按 [01-foundation.md](01-foundation.md) §3.6 / [07-circuit-solver-demo.md](07-circuit-solver-demo.md) §3.1“根测试程序集 + 各域子目录独立 asmdef”约定，Lit 域用子目录独立程序集；最小配置：`references` 仅 `UnityEngine.TestRunner`、`UnityEditor.TestRunner`；`includePlatforms: ["Editor"]`；`overrideReferences: true`；`precompiledReferences: ["nunit.framework.dll"]`；`defineConstraints: ["UNITY_INCLUDE_TESTS"]`；`autoReferenced: false`；不引用运行时 `Framework.*` 程序集（本域测试不依赖运行时程序集） |
| Rehab 皮肤 Shader 与 LUT | `Assets/Shader/Rehab/Skin.shader`、`Assets/Shader/Rehab/Textures/SkinSSSLUT.png`、`Assets/Shader/Rehab/Textures/SkinSpecLUT.png` | 与 #17/#19 列出路径一致；保留原内部 Shader 名 `"Rehab/Skin"` |
| Rehab 4 个材质及引用贴图 | 拟定独立目录（如 `Assets/Art/Rehab/Skin/`），保持原相对结构与文件名，不与 `OldPatient` 模型目录混合 | 目标目录 #17/#19 未定稿，迁移前确认并记录；材质与贴图文件名不改 |

通用约定：新增文本文件 UTF-8 无 BOM、LF；路径用 `/`；新增或改写资产（五 Shader、共享 HLSL、Editor 脚本、测试等）的 `.meta` 由 Unity 编辑器或 MCP 刷新导入后生成并配对，不手写、不伪造、不擅改 GUID。Rehab 迁入资产随带的 `.meta` 是参考工程原有、原样复制且未改 GUID 的既有 `.meta`（见 §3.8），不属于手写或伪造；复制后由 Unity 导入校验，若因 GUID 形式差异导致绑定丢失，只在 Unity 编辑器内重新绑定并记录，不手改 `.meta`/`.mat`，与根手册 §3 第 4 条一致。不得出现 `Build`/`build` 命名目录。

### 3.3 贴图通道与材质参数契约（核心）

#### 3.3.1 贴图输入与通道（拟定默认按 HDRP 14.2；按 D10 以 HLSL 常量与测试固定）

| 贴图 | 通道约定（拟定默认） | 导入设置（建议/默认） | 备注 |
| --- | --- | --- | --- |
| `_BaseMap`（BaseMap） | RGB=基础色；A=Alpha（仅 `TransLit`/`AlphaCutLit` 使用） | sRGB（Color）+ Alpha 保留 | Alpha 来源为 BaseMap.a（D3） |
| `_MaskMap`（MaskMap） | R=Metallic；G=AO（Occlusion）；B=Detail Mask（本阶段保留不消费）；A=Smoothness | Linear（sRGB 关闭） | 按 #16 背景常见 HDRP 打包；实现以 `LIT_MASK_*` 常量索引 |
| `_NormalMap`（NormalMap） | 切线空间法线（RGB） | Normal map 类型 | 解包与强度可调（D5） |
| `_EmissiveMap`（EmissiveMap） | RGB=自发光颜色贴图 | sRGB（Color） | 与 `_EmissionColor`、强度相乘（D6） |

- 通道取值在共享 HLSL 中以类似 `#define LIT_MASK_METALLIC_CHANNEL 0` 的常量固定，解码函数只使用常量索引，不散落硬编码 `mask.r/.g/.a`；若实现选择不同通道，须同批修改常量、本文档 §3.3.1 与测试（D10）。
- Detail Mask（B 通道）在本阶段无已拍板用途，保留不消费，不擅自定义清漆遮罩来源（见 §6.2）。
- UV 与 Tiling：拟定四张贴图共用 UV0 与 `_BaseMap_ST`（最小范围实现默认）；是否需要各贴图独立 ST 未拍板，首次实现确认并测试。

#### 3.3.2 参数分组、拟定属性名与默认值（属性名为拟定，概念与语义为 #16/#19 已拍板）

| 分组 | 拟定属性 | 类型/范围/默认（拟定） | 语义（来源） |
| --- | --- | --- | --- |
| BaseMap | `_BaseMap`、`_BaseColor`、`_BaseMap_ST` | 2D / Color(1,1,1,1) / 向量 | 基础色输入（D3） |
| BaseMap·颜色混合 | `_ColorBlendColor`、`_ColorBlendFactor` | Color / Range(0,1) 默认 0 | 基础色与目标颜色按因子混合（D7）；可配开关关键字 |
| BaseMap·HSV 调色 | `_Saturation`、`_Brightness` | Range(0,2) 默认 1；Range(0,2) 默认 1 | 饱和度、明度调整（D7） |
| MaskMap | `_MaskMap`、`_MetallicRemapMin/Max`、`_SmoothnessRemapMin/Max`、`_AORemapMin/Max` | 2D；各 Range(0,1)，Min 默认 0，Max 默认 1 | 金属度/光滑度/AO 各向 min/max remap（D3、D4） |
| Normal | `_NormalMap`、`_NormalScale` | 2D / Range(0,2) 默认 1 | 法线强度可调（D5） |
| Emissive | `_EmissiveMap`、`_EmissionColor`、`_EmissionIntensity`、关键字 `_EMISSION` | 2D / HDR Color / Range(0,10) 默认 1；默认关闭 | 颜色×贴图×强度（D6）；颜色默认黑或关键字关闭时不贡献 |
| ClearCoat 专属 | 建议 `_CoatMask`（遮罩来源未决）、`_CoatSmoothness`、`_CoatHighlight` | 待实现首次设计确定 | 清漆遮罩/光滑与清漆高光（D9）；遮罩通道未决（D17） |
| CubeMap 专属 | `_CubeMap`、`_CubeMapIntensity`、`_CubeMapColor` | Cubemap / Range(0,2) 默认 1 / Color(1,1,1,1) | Cubemap 采样 × 强度 × 颜色 multiplier（D8） |
| AlphaCut 专属 | `_Cutoff` | Range(0,1) 默认 0.5 | Opaque + Alpha Clip（D9） |

- remap 公式（拟定默认）：`out = lerp(remapMin, remapMax, saturate(input))`，即 HDRP 式线性重映射；要求 `Min ≤ Max`，GUI 与测试校验；`Min > Max` 时的处理由实现固定并测试。
- 自发光公式（已拍板语义，写法拟定）：`emission = _EmissionColor.rgb * EmissiveMap.rgb * _EmissionIntensity`。
- Alpha 处理（已拍板来源 BaseMap.a，判定拟定）：`alpha = _BaseMap.a`；`_BaseColor.a` 作为乘数默认 1，是否参与乘法为拟定实现默认，首次实现固定并测试。
- 基础色流水线（已拍板顺序，空间与公式细节拟定）：采样 BaseMap.rgb（sRGB→线性）→ 乘 `_BaseColor.rgb` → 颜色混合 → RGB→HSV → 调 `_Saturation` 与 `_Brightness`（调整 V）→ HSV→RGB → 输出到 PBR 基础色。HSV 调整作用于线性 RGB 还是 sRGB 为拟定实现默认；RGB→HSV→RGB 函数写在共享 HLSL 中（不依赖 HDRP 头文件），由测试固定往返与边界行为。

#### 3.3.3 关键字与 SRP Batcher 约束（拟定）

- 关键字数量保持最小，建议仅对可完全关闭的功能使用局部关键字（如 `_COLORBLEND_ON`、`_HSVADJUST_ON`、`_EMISSION`、`_ALPHATEST_ON`），且不得改变 CBUFFER 布局；多关键字组合须纳入变体测试。
- 所有逐材质属性必须位于共享 HLSL 内同一个 `CBUFFER_START(UnityPerMaterial) ... CBUFFER_END`；贴图与采样器用 `TEXTURE2D`/`SAMPLER` 宏声明在 CBUFFER 外；不把逐材质值放在 CBUFFER 外或依赖 `MaterialPropertyBlock` 才能生效。
- 同一 Shader 的所有 Pass 与五个 Shader 必须共享同一份 CBUFFER 声明（由 `LitCore.hlsl` 提供），保证 SRP Batcher 兼容（D15）。

### 3.4 共享基础 HLSL 设计（切片 A）

`LitCore.hlsl`（拟定）职责与接口建议如下：

1. **包含与基础**：包含 URP `Core.hlsl`、`Lighting.hlsl`（Lighting 放 ForwardLit 或共享 include 统一管理），提供 `#define` 通道常量（§3.3.1）与 remap 辅助 `RemapRange(value, minValue, maxValue)`。
2. **CBUFFER**：统一 `CBUFFER_START(UnityPerMaterial)` 声明全部逐材质属性（含各变体属性，未用变体属性保留默认值以保持布局一致）；不包含时变关键字分支。
3. **公共结构**：顶点输入 `LitAttributes`（positionOS、normalOS、tangentOS、texcoord0、可选 color、实例化宏）与顶点输出 `LitVaryings`（positionCS、uv、positionWS、normalWS、tangentWS、bitangentWS、vertexSH、fogFactor、阴影坐标等）；提供公共顶点函数 `LitVertex(...)`，片元入口按变体组装 SurfaceData。
4. **采样与贴图**：声明 `_BaseMap`、`_MaskMap`、`_NormalMap`、`_EmissiveMap` 及采样器宏；提供 `SampleBaseColor`、`SampleNormalTS`（`UnpackNormalScale` + `_NormalScale`）、`SampleMaskMap`。
5. **MaskMap 解码与 remap**：`DecodeMaskMap(mask)` → 金属度/光滑度/AO，内部调用 `RemapRange`，通道索引来自常量；输出供 URP `SurfaceData` 使用（URP `UniversalFragmentPBR`，metallic workflow）。
6. **法线**：`UnpackNormalScale` 读取切线空间法线，`_NormalScale` 可调（D5）；提供切线→世界转换，`LitVaryings` 保留切线基。
7. **自发光**：`ComputeEmission(uv)` → `_EmissionColor.rgb * EmissiveMap.rgb * _EmissionIntensity`，未启用时返回 0。
8. **基础色调色**：`RGBToHSV`、`HSVToRGB`、`ApplyBaseColorAdjustments(baseColor)` 按 §3.3.2 流水线实现颜色混合、饱和度、明度；提供边界保护（颜色分量不小于 0，避免 HSV 转换域外值）。
9. **Alpha**：`GetBaseAlpha(uv)` 返回 `_BaseMap.a`（含拟定 `_BaseColor.a` 乘数）；`AlphaClip(alpha)` 供 `AlphaCutLit` 的 ForwardLit/ShadowCaster/DepthOnly/DepthNormals 共用，保证剪切一致（D9/D10）。
10. **ClearCoat/环境反射接口**：为 `ClearCoatedLit` 预留清漆层计算函数签名（遮罩、清漆光滑度、高光贡献），为 `CubeMapMetallicLit` 提供 `SampleCubeMap(direction)` 接口；具体实现受未决项约束，见 §6.2。

### 3.5 五个 Shader（切片 B）

#### 3.5.1 公共 Pass 与渲染状态（拟定，必要 Pass 以 D10 为准）

| Shader | ForwardLit（`UniversalForward`） | ShadowCaster（`ShadowCaster`） | DepthOnly（`DepthOnly`） | DepthNormals（`DepthNormals`） | 渲染状态（拟定） |
| --- | --- | --- | --- | --- | --- |
| `StandardLit` | 必须 | 必须 | 必须 | 必须 | Opaque；Queue Geometry；ZWrite On；Cull Back |
| `ClearCoatedLit` | 必须 | 必须 | 必须 | 必须 | 同 StandardLit |
| `CubeMapMetallicLit` | 必须 | 必须 | 必须 | 必须 | 同 StandardLit |
| `TransLit` | 必须 | 拟定提供（按 Alpha 剪裁投影，避免整块阴影）；深度 Pass 按透明混合约束默认不写深度 | 默认不提供（ZWrite Off） | 默认不提供 | Blend SrcAlpha OneMinusSrcAlpha；ZWrite Off；Queue Transparent；RenderType Transparent |
| `AlphaCutLit` | 必须 | 必须（与 ForwardLit 相同 Alpha Clip） | 必须（同 clip） | 必须（同 clip） | Opaque + Alpha Clip；RenderType TransparentCutout；Queue AlphaTest；ZWrite On；Cull Back |

- 所有 Shader 标签声明 `"RenderPipeline" = "UniversalPipeline"`，ForwardLit 使用 URP 光照关键字集（主光/附加光阴影、软阴影、雾、实例化、阴影坐标、`_ADDITIONAL_LIGHTS_VERTEX` 视需要）；具体关键字清单以实现编译与测试固定。
- 不使用 HDRP 头文件、不复用 HDRP Pass 代码；`Meta` Pass 不在 #19 所列必要范围，本阶段不实现，如后续需要烘焙 GI 另立 issue。
- Pass 内所有逐材质参数引用共享 CBUFFER，不新增 `UnityPerMaterial` 声明。

#### 3.5.2 各 Shader 专属说明

1. **`StandardLit`**：不透明 PBR，输入为四张通用贴图 + §3.3.2 通用参数；片元装配 `SurfaceData`（albedo、metallic、smoothness、occlusion、normalTS、emission、alpha）后调用 URP PBR 光照；Alpha 不参与透明度判定。作为其余变体的基准与回归对照。
2. **`ClearCoatedLit`**：在 `StandardLit` 标准层结果上增加清漆层——清漆遮罩决定清漆覆盖，清漆光滑度决定清漆高光锐度，清漆高光按第二高光瓣叠加并保持能量守恒（清漆覆盖处衰减底层高光/漫反射）。遮罩来源（独立贴图通道/复用 MaskMap 通道/标量）未决（D17、§6.2），实现首次设计给出明确默认并补测试；Editor 分组给出专属提示。
3. **`CubeMapMetallicLit`**：金属 PBR + 显式 Cubemap 采样：反射方向以 `reflect(-viewDirWS, normalWS)` 计算，采样结果乘 `_CubeMapIntensity` 与 `_CubeMapColor`（D8）。是否按粗糙度/光滑度选择 mip 级别未决（D17、§6.2），默认策略由实现首次设计固定并测试；与 URP 默认反射探针 GI 的关系（替代或叠加）未在拍板结论中明确，由实现给出明确默认并测试，不写成已拍板。
4. **`TransLit`**：Alpha Blend PBR；`alpha = GetBaseAlpha(uv)`，混合 `SrcAlpha OneMinusSrcAlpha`，不写深度；ForwardLit 仍为完整 PBR 光照，透明排序依赖 Queue Transparent；无需额外专属属性（若实现加入透明度相关参数，须同批更新本文档与测试）。阴影/深度 Pass 的最小集合按 §3.5.1 拟定并在测试中固定。
5. **`AlphaCutLit`**：Opaque + Alpha Clip；`clip(alpha - _Cutoff)`，所有 Pass 共用同一 `AlphaClip` 函数，保证阴影与深度法线一致；默认不使用透明度混合；`_Cutoff` 范围 0–1。

### 3.6 Editor 脚本（切片 C）

- **基类**：`LitShaderGUI : ShaderGUI`（拟定路径 `Assets/Editor/Lit/LitShaderGUI.cs`），负责统一分组绘制、共用属性/关键字辅助函数、属性变更检测（`BeginChangeCheck/EndChangeCheck`）、关键字同步（`SetKeyword`）、材质属性有效性校验（`Min ≤ Max`、范围钳制）与提示文案渲染。
- **分组**：按 BaseMap / MaskMap / Normal / Emissive / 变体专属项固定顺序折叠或分节展示；每个分组标题附一句话说明与通道提示（例如 MaskMap 的 R=金属度、G=AO、A=光滑度；BaseMap.a 为 Alpha 来源）；变体专属项仅由对应子类绘制。
- **子类**：每个 Shader 一个子类，声明分组内容与专属参数；`ClearCoatedLit` 展示清漆遮罩/光滑/高光提示并标注遮罩来源的默认口径；`CubeMapMetallicLit` 展示 Cubemap 贴图、强度与颜色 multiplier；`TransLit` 提示 Alpha 取 BaseMap.a 与混合队列；`AlphaCutLit` 展示 `_Cutoff` 并提示所有 Pass 共用剪切。
- **控件**：贴图槽带缩略图与提示；Range 属性带滑块与 min/max 数值；开关控制关键字并在启用时展开/高亮依赖项（自发光、颜色混合、HSV 调色等）；提供重置为默认值按钮（拟定）。
- **约束**：只依赖 `UnityEditor` 与 `UnityEngine`，不改运行时程序集；属性标识符与共享 HLSL 常量/属性同名；新增属性必须同时在 Shader、共享 HLSL、GUI 与测试中出现，缺一即视为不一致（按 [design/AGENTS.md](AGENTS.md) 第 3 条同批交付）。

### 3.7 通道契约的固化与测试化（按 D10）

- 通道常量集中定义在 `LitCore.hlsl`（如 `LIT_MASK_METALLIC_CHANNEL=0`、`LIT_MASK_AO_CHANNEL=1`、`LIT_MASK_SMOOTHNESS_CHANNEL=3` 等，具体命名实现固定）。
- 测试从 HLSL 源文件解析这些常量并断言与本文档 §3.3.1 契约表一致；同时断言五个 Shader 的属性、Pass `LightMode`、共享 include、CBUFFER 声明与关键字集合符合 §3.3/§3.5。
- 实现若需调整通道语义，必须同批修改 HLSL 常量、测试与本文档；不得只改代码不改契约。

### 3.8 Rehab 皮肤资产迁移（切片 D，按 #17 A/#19）

**迁入范围（D12，严格最小集）**：

1. `Assets/Shader/Rehab/Skin.shader` 及配对 `.meta`（保留内部名 `"Rehab/Skin"`、不改内容）。
2. `Assets/Shader/Rehab/Textures/SkinSSSLUT.png`、`SkinSpecLUT.png` 及配对 `.meta`；同目录的 `SkinSSSLUT.json`、`SkinSpecLUT.json` 未被 Shader 引用，不在 #19 清单内，按最小依赖不迁入（若导入发现确需，另行说明并记录）。
3. `Std_Skin_Head_Pbr.mat`、`Std_Skin_Body_Pbr.mat`、`Std_Skin_Arm_Pbr.mat`、`Std_Skin_Leg_Pbr.mat` 及配对 `.meta`。
4. 上述 4 个材质通过 GUID 实际引用的贴图（只读抽查见 §2.1 第 5 条；须按四材质逐个清点去重，包含但不限于 BaseMap/Diffuse、Normal、Mask/RGBAMask、SSSMap、MicroNormal、MicroNMask、TransMap）；不引用即不带。
5. 不迁入：`OldPatient` 模型与 `.fbx`、`Std_Skin_*_Pbr_Legacy.mat`、`Eye.shader`/`Cornea.shader`/`CameraBg.shader` 及其材质、眼球/睫毛/毛发/指甲等非皮肤材质贴图、Rehab 其他业务目录。

**执行步骤**：

1. 迁移前在 Rehab 只读清点：逐材质解析引用槽位与贴图 GUID，形成迁入清单（源路径、大小、目标路径），写入阶段实施 issue 或 PR 说明（过程记录只进 issue/PR，不建台账文件）。
2. 将清单文件连同参考工程原有 `.meta` 成对原样复制到拟定目标目录（§3.2）：复制的 `.meta` 是 Rehab 既有、未改 GUID 的原始 `.meta`，不是手写或伪造的 `.meta`（根手册 §3 第 4 条）；不手改 `.meta`/`.mat`、不改 GUID、不改文件名、不改 `Skin.shader` 内容与材质 YAML。复制后由 Unity 导入校验：只读核对发现 GUID 形式差异（§2.1 第 6 条），须在 Unity 中打开 4 个材质核对 Shader、LUT 与贴图绑定是否保持；若引用丢失，只在 Unity 编辑器内重新绑定并在 PR 记录受影响槽位、原因与重绑结果，不手写 `.mat`/`.meta`。
3. 由 Unity 或 MCP 刷新导入，读取 Console 确认 0 compile error、0 missing reference；取回 Unity 生成的任何新增 `.meta`（如新目录/目标路径产生的 `.meta`）并一并提交，记录因 GUID 形式差异发生的重绑项。
4. 用 4 个材质在预览场景或临时场景实例化检查渲染（皮肤 SSS/LUT 生效、无粉色/丢贴图），截图或日志作为证据；不修改 `Skin.shader`，本阶段不提供皮肤专用 Editor 面板。
5. 后续重构到共享 HLSL/Editor 不在本阶段实施；若作为后续任务，另立 issue 并回溯 #17 A。

**核对要点**：迁入文件清单与 #19 授权范围一致；未多带资产；`Skin.shader` 内容与 Rehab 源文件逐字节一致（除行尾按仓库规范 LF 外应为原样，若需转换编码/行尾须在 PR 记录并在 Unity 中复测）；许可与来源按 D13 在 PR 说明中记录来源路径与带入日期，不新增许可文件或改写来源声明。

### 3.9 预览场景（验证用，不是 Demo）

- 目的仅为满足 D16“至少一个预览场景检查贴图与颜色”，场景内容不预设为业务 Demo；可由实施者创建最小验证场景（拟定：若干几何体分别演示五个 Shader 与 Rehab 皮肤材质，含带 BaseMap/MaskMap/NormalMap/EmissiveMap 的测试贴图与参数开关对照）。
- 预览场景与验证素材若作为正式资产保留，路径与命名在实现时确认并走 Unity 导入；若仅作临时验证，证据以截图/Console 记录进入 PR，不把临时场景伪装成交付 Demo。
- 检查项：BaseMap 颜色与贴图一致；MaskMap 金属度/光滑度/AO 在 min/max 边界正确；法线强度 0/1/2 可见变化；自发光颜色×贴图×强度正确；颜色混合/饱和度/明度开关生效且往返无色偏异常；ClearCoat 清漆高光可见；CubeMap 反射随强度/颜色 multiplier 变化；TransLit 使用 BaseMap.a 混合；AlphaCutLit 剪切与阴影一致；Rehab 皮肤材质无丢引用。

## 4 依赖与接口契约

### 4.1 前后阶段关系

- **前置**：阶段 1–7 已通过各自退出审查（R1–R7）并按 #19 顺序完成；阶段 8 不提前开工（D14）。阶段 8 对前序阶段的直接技术依赖较弱（Shader/Editor 代码不依赖阶段 1 的服务实现），但按顺序要求仍以 R7 放行为进入条件。
- **与阶段 3（展示/漫游）的契约**：阶段 3 的展示按原始需求与 #10/#16 采用同一套 HDRP 贴图打包命名（BaseMap/MaskMap/NormalMap/EmissiveMap，Alpha 取 BaseMap.a，金属度/光滑度/AO min/max remap 的打包与语义）；本阶段交付 Unity 侧 Shader 实现，阶段 3 不需要等待本阶段即可按已拍板贴图约定准备素材。
- **与阶段 4（Web 基线）的契约**：WebGL 构建包含本阶段 Shader 时必须可编译、无 HDRP 依赖；如阶段 4 的发布流程需要验证 Shader 兼容性，以实际 WebGL 构建为准。
- **与阶段 6/7 的契约**：Demo 场景使用本套材质时引用五个 Shader 与本文档参数契约；不为 Demo 特化 Shader 分支；具体 Demo 内容进对应阶段再定。
- **后续**：Rehab 皮肤重构到共享 HLSL/Editor（#17 A 后续项，另立 issue）；其余业务材质扩展需求另立 issue。

### 4.2 接口契约表（单一真源）

| 契约 | 内容 | 真源位置 | 消费方 |
| --- | --- | --- | --- |
| 贴图输入与通道 | BaseMap/MaskMap/NormalMap/EmissiveMap；Alpha 取 BaseMap.a；MaskMap 通道默认值与 HLSL 常量 | 本文档 §3.3.1 + `LitCore.hlsl` 常量 + 测试（同批一致） | 五 Shader、Editor GUI、阶段 3/6/7 素材、后续重构 |
| 参数名、范围与语义 | §3.3.2 拟定属性与默认值；实现首次提交固定后回写本文档 | 本文档 §3.3.2 + 共享 CBUFFER + GUI 测试 | 材质资产、Editor、测试 |
| Pass 与渲染状态 | §3.5.1；必要 Pass 及 LightMode | 本文档 §3.5 + 静态结构测试 | Shader 实现、URP 管线 |
| 通道契约固定机制 | HLSL 常量 + 测试断言（§3.7） | `LitCore.hlsl` + EditMode 测试 | 实现、审查 |
| 皮肤资产清单与约束 | D12/D13 范围与“原样、最小依赖”约束 | 本文档 §3.8 + 迁移 PR 记录 | 阶段 8 实施与 R8 审查 |

本文档是阶段 8 材质契约的单一维护处；其他阶段方案只引用本文档，不复制定义。字段、属性或通道契约变更须与实现、测试、本文档同批交付（[design/AGENTS.md](AGENTS.md) 第 3 条）。

### 4.3 平台与构建约束

- 面向 Windows 与 WebGL（WebGL2/GLES3 目标）；避免使用 WebGL 不支持的特性（如 Compute Shader、几何/曲面细分着色器）；不使用 HDRP 专有 API。
- 颜色空间为 Linear；贴图导入的 sRGB/Linear 设置按 §3.3.1 执行。
- 变体数量控制：局部关键字最少化，避免组合爆炸影响 WebGL 构建与加载；是否需要在 WebGL 构建中实测为验证建议，未实测前标注“未验证”。

## 5 验收标准与验证方法

### 5.1 交付物与通过判据

| 交付物 | 存在性判据 | 质量判据 |
| --- | --- | --- |
| 共享基础 HLSL | `LitCore.hlsl` 含公共 CBUFFER、结构、四贴图采样、MaskMap 解码与 remap、法线、自发光、基础色颜色混合与 HSV 调色、Alpha 与剪切函数、通道常量 | 五 Shader 均包含同一份 CBUFFER；无 HDRP 头文件依赖；SRP Batcher 规则满足，单测检查属性全部位于 CBUFFER（Unity 可用后按 Frame Debugger/SRP Batcher 指示补证） |
| 五个 Shader | `StandardLit`、`ClearCoatedLit`、`CubeMapMetallicLit`、`TransLit`、`AlphaCutLit` 五个 `.shader` 文件及配对 `.meta` | 每个含 ForwardLit 及 §3.5.1 所列必要 Pass；标签/状态/关键字符合契约；Unity 中 0 compile error |
| Editor 脚本 | 共享 `ShaderGUI` 基类 + 五个 Shader 的 GUI 子类（或基类覆盖）及配对 `.meta` | 按 BaseMap/MaskMap/Normal/Emissive/变体专属分组；min/max、开关、提示齐备；Shader 内每个可编辑属性都被 GUI 覆盖或明确隐藏；切换属性/开关无异常、关键字同步正确 |
| 皮肤资产 | `Skin.shader`、2 LUT、4 个 `Std_Skin_*_Pbr.mat`、所引用贴图均在库且配对 `.meta`；Console 无丢失引用 | 文件处于 D12/D13 授权范围、原样保留、无多余资产；Unity 中 4 材质 Shader/LUT/贴图引用有效、预览可渲染 |
| 预览场景与验证记录 | 至少一个预览场景/截图与 Console 记录、静态检查清单与测试结果作为 PR 验证证据 | 覆盖 §3.9 全部检查项；未执行项明确标注“未验证” |

### 5.2 可复现验证动作与通过判据

1. **静态门禁**：在实施提交前运行 `node .github/scripts/check.mjs`，要求输出 `[OK] gate: ... checks passed`；PR 上 `static-gate` 绿色。注意门禁对文本编码/行尾的检查基于已跟踪文件，新增文件须按显式路径 `git add` 后再跑一次；同时门禁会检查 `Assets/` 下每个文件/目录与 `.meta` 配对及 GUID 唯一。
2. **HLSL/Shader 静态结构检查（不依赖 Unity 即可执行）**：
   - 逐项核对：`LitCore.hlsl` 含唯一 `CBUFFER_START(UnityPerMaterial)` 与通道常量；五个 Shader 均包含该共享文件且不含 `HDRP` 包引用；每个 Shader 具有 `UniversalPipeline` 标签、ForwardLit 及规定 Pass 的 `LightMode`；无手写 `.meta`（Rehab 原有 `.meta` 原样随带不算手写，见 §3.2/§3.8）；文件 UTF-8 无 BOM、LF；文件名与 #19 变体名一致。
   - 通过判据：上述检查项逐条有核对记录（建议做成 EditMode 静态测试，见 §5.3 T1–T4；Unity 不可用时以人工/脚本核对写入 PR 证据，不写成 Unity 已验证）。
3. **Unity 编译与导入验证（Unity/MCP 可用后执行）**：
   - 动作：通过编辑器或 MCP 刷新导入并编译；读取 Console；在 EditMode 运行 §5.3 测试；打开预览场景进入播放/编辑视图。
   - 通过判据：Console 无 compile error（0 error）；Shader 导入无错误；EditMode 测试全部通过；五个 Shader 材质与 4 个皮肤材质在 Inspector 中参数/开关切换无异常、无 missing script/shader/texture；预览场景检查项（§3.9）全部通过并留有截图或日志。
   - 未执行时：明确写“未验证”并说明待补验条件（编辑器/MCP 可用后补做），不得写“通过”。
4. **皮肤迁移一致性验证**：核对迁入清单与 D12 范围一致（无多带、无遗漏引用贴图）；比对 `Skin.shader` 与 Rehab 源文件内容一致（仅允许按仓库规范的行尾转换并记录）；4 个材质在 Unity 中引用完整且预览可渲染；若发生引用丢失，按 §3.8 第 2 步处理并记录。通过判据：清单一致、Shader 原样、无丢失引用、预览渲染正常。
5. **WebGL/Windows 实机**：本阶段不单独出包；若在阶段 4 或后续 WebGL 构建中发现 Shader 兼容问题，按缺陷修复并回写测试。未做 WebGL 构建实测前，WebGL 兼容性标注“未验证”。

### 5.3 测试清单（建议；测试目录与 asmdef 布局为拟定，按 §3.2：`Assets/Tests/EditMode/Lit/` + `Lit.Tests.asmdef`）

| 编号 | 测试 | 断言内容 | 执行环境 |
| --- | --- | --- | --- |
| T1 | 通道常量契约 | 解析 `LitCore.hlsl` 通道常量，等于 §3.3.1 期望映射 | EditMode（Unity 或静态解析） |
| T2 | Shader 结构 | 五个 `.shader` 存在；Properties 含契约属性；每 Shader 含 ForwardLit 及 §3.5.1 要求 Pass 的 LightMode；均包含共享 include；无 HDRP 关键字 | EditMode |
| T3 | CBUFFER/SRP Batcher 结构 | 共享 include 仅一处 `UnityPerMaterial` CBUFFER；五个 Shader 未另声明逐材质 CBUFFER；可枚举属性均可在 Shader 属性表找到 | EditMode |
| T4 | 共享 HLSL 接口 | `RemapRange`、`RGBToHSV`/`HSVToRGB`、`ComputeEmission`、`GetBaseAlpha`、`AlphaClip`、`DecodeMaskMap` 等函数存在且被对应 Shader 引用 | EditMode/静态 |
| T5 | 数值边界（公式镜像） | 在 C# 侧镜像 remap 与 HSV 公式，校验边界输入（0/1、min=max、min>max 约定、负值保护）；仅校验公式契约，不替代 GPU 渲染验证 | EditMode |
| T6 | GUI 覆盖与开关 | 每个 Shader 的 GUI 分组覆盖全部属性；切换关键字/属性后材质与关键字状态符合预期；无异常 | EditMode（需 UnityEditor） |
| T7 | 皮肤迁移清单与原样性 | 预期文件存在且 `.meta` 配对；未包含禁止清单资产；`Skin.shader` 内容与迁移记录哈希一致 | EditMode/静态 |
| T8 | 通道/材质参数端到端 | 预览场景检查或材质属性断言：BaseMap/MaskMap/Normal/Emissive 及五个变体专属参数生效 | 需 Unity 编辑器/预览场景 |

### 5.4 当前验证状态

截至 2026-12-22 本方案成文时，阶段 8 尚未实施，上表 T1–T8、Unity 编译、Console 检查、预览场景与皮肤迁移验证均未执行，状态均为“未验证”；本方案不声称任何实现或验证已通过。

## 6 风险、未决与应对

### 6.1 风险与应对

| 风险 | 依据 | 应对 |
| --- | --- | --- |
| PTC 模式下 Unity MCP 可能不可用，编译、`.meta` 导入、GUI 与预览验证无法即时完成 | #19 风险段 | 先落地可静态检查的 HLSL/Shader/Editor 代码与测试；未跑项明确标注“未验证”并登记补验条件，待编辑器/MCP 可用时补做；不因 MCP 问题跳过验证 |
| HDRP 代码与 URP 14.2 API 差异导致直接移植失败或隐性错误 | #10/#16 背景（工程仅 URP） | 五 Shader 从 URP 公共库重写，不复制 HDRP 代码；按 URP 14.2 编译验证；URP 版本以 `Packages/manifest.json` 与编译结果为准（#5） |
| SRP Batcher 不兼容导致性能或告警 | D15 | 单一共享 CBUFFER；所有逐材质属性入 CBUFFER；不改变 CBUFFER 布局的关键字；测试与编辑器 SRP Batcher 指示补证 |
| ClearCoat 遮罩通道、Cubemap mip 策略、与反射探针关系、remap/HSV 细节等未拍板项被写成既定事实 | #19 风险段；#16 备选方案 | 在 §6.2 明确标“未决/拟定”，由实现首次设计给出明确默认并补测试；涉及对外资产约定的另立 decision issue |
| Rehab 皮肤材质引用可能因 GUID 形式差异在导入后丢失 | 2026-12-22 只读核对（§2.1 第 6 条） | 迁移后在 Unity 中逐材质核对 Shader/LUT/贴图绑定；缺失只在编辑器中重绑并记录；不手改 `.meta`/`.mat`，不伪造 GUID（根手册 §3 第 4 条） |
| Rehab 皮肤资产约 39 MB 影响仓库与 WebGL 包体 | #17 背景、D12 | 只带最小依赖，不带 `OldPatient` 模型与未引用贴图；包体影响在 WebGL 构建阶段实测，不在本阶段宣称无影响 |
| 许可与来源：Rehab 未发现单独许可文件 | #17 背景、[参考项目复用调研](../research/02-reference-reuse.md) §2、D13 | 仅在 #19 授权范围内原样带入并记录来源；不扩带任何其他资产；其余参考项目复制仍须先核许可 |
| 共享 HLSL 改动导致五 Shader 或 GUI 漂移 | [design/AGENTS.md](AGENTS.md) 第 3 条 | 属性/常量/通道变更与 Shader、GUI、测试、本文档同批交付；测试固定通道常量 |
| 关键字组合导致变体膨胀或 WebGL 编译问题 | WebGL 目标（D18） | 关键字最少化、仅对可关闭功能加关键字；在后续 WebGL 构建中实测；未实测前标“未验证” |

### 6.2 未决项（不自行裁决；实现首次设计给默认并补测试或另立 issue）

| 编号 | 未决项 | 来源/状态 | 处置 |
| --- | --- | --- | --- |
| U1 | ClearCoat 的具体遮罩通道/来源（独立贴图、MaskMap 某通道或标量）及清漆高光模型细节 | #19 风险段；#16 备选方案（问题阶段未定） | 由实现首次设计给出明确默认并补测试（T6/T8）；若影响对外材质/贴图约定，另立 `type/decision` issue 由负责人拍板 |
| U2 | Cubemap 是否按粗糙度/光滑度选择 mip，以及其与 URP 反射探针 GI 的关系 | #19 风险段；#16 备选方案（未拍板，属实现细节待定） | 同上；默认策略与测试同批固定并回写本文档 |
| U3 | 五个 Shader 的完整通道契约细节（具体 Pass 列表、关键字集、渲染状态细节） | #19：“实现中以 HLSL 常量和测试固定” | 首次实现固定并补测试；变更同批更新文档 |
| U4 | 新套件目录名、Shader 显示名、Editor 脚本路径；Rehab 材质与贴图的目标目录（如 §3.2 拟定项；测试目录与 `Lit.Tests.asmdef` 已按 §3.2 拟定固定） | #10 提及命名待确认；#17/#19 未列目标路径 | 实现首次提交确认并回写本文档；不新增设计冲突的并行命名 |
| U5 | remap 在 `Min > Max` 时的行为、HSV 调整作用空间、四贴图是否共享 `_BaseMap_ST`、`_BaseColor.a` 是否参与 Alpha、TransLit 的阴影/深度 Pass 最小集等拟定实现细节 | #16/#19 未细定 | 实现首次设计给出默认并测试固定；若被认定影响外部素材契约则另立 decision issue |
| U6 | Rehab 皮肤资产后续重构到共享 HLSL/Editor 的时机与范围 | #17 A 明示后续；本阶段不做 | 另立 issue 跟踪，不在本阶段实现 |
| U7 | 预览场景的具体内容与是否保留为正式资产 | #19 “Demo 内容进对应阶段再定”；本阶段只需至少一个预览场景 | 由实施者在阶段内确定最小验证内容，不预设 Demo 题材 |

## 7 流程与双仓库要求

1. **立项与分支**：阶段 8 进入前按 #19 与 [总体方案](00-overall-plan.md) 立项 GitHub issue（模板、`type/*`、`area/*` 标签与 milestone）；同一阶段可按 §3.1 四个切片分别建 issue 或一个总 issue 下分 PR；分支名 `<type>/<slug>`，提交与 PR 标题用 Conventional Commits 前缀，PR 正文写 `Closes #<issue>`。
2. **提交与门禁**：只按显式路径 `git add -- <路径...>`，禁止 `git add .`/`git add -A`/`git commit -a`；提交前运行 `node .github/scripts/check.mjs`；禁止直推 `main`、`--admin`、force push；`static-gate` 必须绿色；PR 正文说明验证证据与未验证项（根 [AGENTS.md](../../AGENTS.md) §4、§5）。
3. **Unity 资产与 `.meta`**：新增/迁入 `Assets/` 文件经 Unity 或 MCP 刷新导入并取回 `.meta`，`.meta` 与资产成对提交；不手写或伪造 `.meta`、不擅改 GUID；同一工程同时仅一个编辑器实例，MCP 单一独占；活动编辑器未关闭时不启动第二个批处理实例。
4. **验证记录与未验证声明**：PR 中附 `check.mjs` 结果、静态结构检查记录、Unity Console/测试/预览证据；PTC 或环境限制导致未执行的项逐项写“未验证”及补验条件，不写成通过。
5. **双仓库同步**：GitHub PR 合并且本地 `main` 同步后，在同一工作副本做 PlasticSCM checkin（显式路径、UTF-8 说明文件、禁止 `cm add .`/强制操作）；回读新 changeset 核对路径、`.meta` 配对与状态，并在 PR 下评论记录 `cs:N`；步骤见 [.agents/skills/dual-repo.md](../../.agents/skills/dual-repo.md)。
6. **过程记录与文档**：进度、待办、未决与决策过程只进 GitHub issue/PR；不在仓库新建 TODO/DECISION/ROADMAP 等文件；属性/通道/路径契约变化与实现、测试、本文档同批交付并更新 `docs/design/` 索引（由维护该索引的任务负责）；文本 UTF-8 无 BOM、LF，中文叙述，路径用 `/`，不使用 emoji。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
