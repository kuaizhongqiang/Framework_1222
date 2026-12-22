# 原始需求

## 概述

- 1222 版本框架
- 参考工程
  - F:\Project\Framework_1130
  - F:\Project\VRFInstallationCommissioningTrainingSimulation\trunk
  - F:\Project\MCV_Module_0928
  - F:\Project\HumanAnatomyVirtualTraining_2026_v1
  - F:\Project\Low-voltageElectricalSimulationSoftware
  - F:\Project\MechanicalDesignManufacturingAutomationVirtualMuseum
  - F:\Project\RehabilitationProject_TK_2027
- 适配Windows/WebGL/VR 平台，但目前主要考虑Windows/WebGL
- 双仓库：Github + PlasticSCM
- 适用产品类型：教学/展示/简单任务/漫游
- 管线URP
- 第三方插件：Highlight

## 功能框架

### 底座

- 分为若干全局单例服务
  - 数据服务
  - 相机服务
  - 输入服务
  - 资产服务
  - 音频服务
  - 场景服务
  - CLI服务
  - JS-bridge服务
- 以及相关配套的工具组件

#### 数据服务

- 读写json
- 数据持有
- 数据获取接口
- 唯一权威数据来源

#### 相机服务

- 处理相机 + CinemchineBrain 保持唯一性和存在性
- 唯一获取主相机途径
- 管理相机的背景功能
- 管理相机的BrainBlend 功能

#### 输入服务

- 注册所有交互物体
- 轮询交互输入与事件输出
- 处理鼠标与键盘的状态
- 管理相机控制套件：fps/focus/third

#### 资产服务

- 管理StreamingAssets/路径下资产的调用
- 管理内容包括图片/视频/AA包/AB包/音频等
- 处理资产加载与卸载逻辑
- 唯一资产加载接口
- 管理资产事件分发

#### 音频服务

- 管理不同音频轨道
- 管理音频播放状态
- 管理音频混合

#### 场景服务

- 唯一场景管理入口
- 唯一场景状态与列表获取接口
- 执行资产管理后的场景加载
- 执行同步与异步加载
- 执行场景的增加/移除/切换
- 场景状态事件分发

#### CLI服务

- 鉴权
- 通讯事件处理
- 管理本地cli.exe进程的生命周期

#### JS-bridge服务

- 负责桥接前端js与unity的通讯

### 业务模块

- 业务分为若干模块：
  - 基础模块
  - 界面模块
  - 展示模块
  - 步骤模块
  - 漫游模块
  - 电路接线模块
  - 电路解算模块
  - 机械装配模块
- 以及相关的配套工具组件

#### 基础模块

- 事件分发中心
- 动态物体Mono的root管理
- 常量管理，包括重映射/取值/路径管理

#### 界面模块

- 界面模块需要做出一个说明：在webgl/windows 平台下，使用Web ui ，也就是html + css + js 构建的，在VR平台下，使用Unity UI 构建的。
- Web UI:
  - 全局权威css样式
  - 适应性考量，横竖屏
  - 分辨率自适应
  - 打包静态字体
  - 明暗两色
- Unity UI：
  - 权威UI基础样式，比如背景，框，按钮，文本，滑条等
  - 以panel为基本单位，AA包加载，按需实例化
  - 以Canvas为控制的root,重置Canvas要重置panel
  - 使用tmp文字组件，制作静态字体asset
- 界面分为几种状态：载入/欢迎/登录/目录/漫游/任务/展示
- 每个状态对应了若干种UI

#### 展示模块

- 这里主要只画中画展示，主要应用于webgl + windows平台，采用threejs渲染
- 采用glb白模，贴图采用标准unity hdrp管线lit材质标准，basemap/maskmap/normalmap/emissionmap
- 预加载模型，再加载贴图，完成模型 + 贴图后显示模型
- 可旋转，可控制相机fov实现缩放

#### 步骤模块

- 步骤模块采用线性单一步骤逐步执行
- 采用管理-进程-步骤-阶段的形式进行管理
- 管理为StepManager mono类，有静态实例
- 进程为中间管理件，用于对步骤进行分组，实际不执行逻辑
- 步骤Handler为挂在出来的空物体，用来编辑步骤的引用和输入参数
- 步骤的阶段明确分为prepare/waiting/complete 
- 步骤的执行条件包括：直接通过/点击物体/UI交互/拖拽三维物体/拖拽二维工具/连线/
- 这里UI交互条件包含较多内容，比如：点击UI按钮/答题/拖拽滑条等

#### 漫游模块

- 漫游模块主要是相机运动 + 相机碰撞体交互
- 漫游要考虑大场景的包加载
- 漫游要考虑大场景里面展品和展板素材的加载

#### 电路接线模块

- 电路接线我们按照最复杂的边界是，使用有限类型的元器件自动摆放/自主接线
- 要求摆放可自由移动，考虑物体碰撞，但要求再同一平面
- 接线要考虑线的寻路问题，另外先要尽量减少碰撞和穿插
- 元器件的接点要交互正确，名称规范
- 线的名称要规范
- 元件/线均可添加删除
- 线的路径主要分为自动寻路和指定路径两种

#### 电路解算模块

- 解算的边界我们要求计算三相电路，电源电压可调，计算实际拓扑电路，解算每一个元件接点的电压/电流/相位
- 需要考虑的元器件包括
  - 三相电源
  - 断路器
  - 熔断器
  - 热继电器
  - 接触器
  - 继电器
  - 时间继电器
  - 电阻
  - 电感
  - 电容
  - 指示灯
  - 旋钮开关
  - 按钮开关
  - 接线端子
  - 三相异步电动机
  - 功耗表
  - 多功能万用表
  - 示波器

#### 机械装配模块

- 主要是步骤模块的基础上，重点体现装配或者拆解过程
- 应可通过模式调整，录制全套动画

### 编辑器拓展

- 编辑器拓展主要指在UntiyEditor命名空间下的功能
- 主要包括：工具/各种初始化/构建/

- 编辑器构建

  - 包构建：AA包/AB包全量构建和分组构建
  - 项目构建：执行默认构建管线

## 仓库管理

- 执行双仓库Github + PlasticSCM https://github.com/kuaizhongqiang/Framework_1222
- Github作为主仓库，PlasticSCM作为备份仓库
- 应有.github/ .workflows/ .gitattributes/ 路径和内部必要的内容
- 应有AGENTS.md作为唯一权威，其余诸如CLAUDE.md/CODEBUDDY.md等，都只能具备指针功能，不能有具体内容
- 应有.agents/路径，存放项目agent使用的必要的plugins/skills等等，如果有.claude/ .codebuddy/ 等路径，不应存放具体内容
- 仓库的常用路径下都应有具体的AGENTS.md作为唯一权威，两个目的：1.减轻根目录文档的上下文负担；2.可以具体指明该路径下的agent规范
  - 必要的路径应包括~/docs/ ~/Assets/Scripts/ ~/web/ ~/cli/ ~/assistant/ ~/docs/design/ 

### Github仓库纪律

- 需要跑必要的门禁
- 不允许直接提交
- 应pr + merge
- 所有pr都应添加最少一个issue
- 所有的pr/issue/milestone都应使用模板格式
- issue应使用正确的标记

### PlasticSCM仓库纪律

- 仓库没有diff功能，所以需使用Github的diff功能

### 双仓库提交

- 应先处理github，再处理plasticscm
