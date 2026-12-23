// 阶段 3 静态预览装配脚本：只做预览入口装配，不进入产品构建或 web/dist。
// 由 web/preview/serve.mjs 在站点根提供；业务页面、展示与样式全部通过模块入口装配。
import { mountUi } from '../src/ui/index.js';

const root = document.getElementById('app-root');
if (!root) {
  throw new Error('预览页缺少 #app-root 挂载点');
}

const ui = mountUi(root, { preview: true });

// 仅预览页暴露可复现验证句柄；产品入口（阶段 4 main.ts）不依赖该全局。
if (typeof window !== 'undefined') {
  window.__stage3Preview = { ui };
}
