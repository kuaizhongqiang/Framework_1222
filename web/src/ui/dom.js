// 界面模块 DOM 辅助：转义、图标引用、按钮与片段生成。
// 约束：只做字符串拼装（原生 ESM，无依赖）；图标 id 来自 icons.js 的 82 个 Lucide symbol，非法 id 回退 i-circle，绝不手绘路径。

import { ICON_SYMBOL_NAMES } from './icons.js';

const ICON_SET = new Set(ICON_SYMBOL_NAMES);

/**
 * HTML 转义：所有来自数据文件（ui-content.json / display-items.json）的文本进入模板前必须经过本函数。
 * @param {unknown} value 任意值（null/undefined 转为空串）。
 * @returns {string} 可安全嵌入 HTML 文本或双引号属性的字符串。
 */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    ch === '&' ? '&amp;'
      : ch === '<' ? '&lt;'
        : ch === '>' ? '&gt;'
          : ch === '"' ? '&quot;'
            : '&#39;'
  ));
}

/**
 * 校验数据中的图标 id，仅允许本模块 sprite 内的 Lucide symbol。
 * @param {unknown} name 图标 id（如 i-cube）。
 * @param {string} [fallback] 回退图标 id。
 * @returns {string} 合法图标 id。
 */
export function iconId(name, fallback = 'i-circle') {
  return typeof name === 'string' && ICON_SET.has(name) ? name : fallback;
}

/**
 * 生成图标引用（Lucide sprite）。图标默认 aria-hidden，由按钮文字或 aria-label 提供无障碍名称。
 * @param {unknown} name 图标 id。
 * @param {string} [extraClass] 额外类名（如 icon--sm、toast__icon）。
 * @returns {string} `<svg class="icon ..."><use href="#i-*"></use></svg>`。
 */
export function icon(name, extraClass = '') {
  const id = iconId(name);
  const cls = extraClass ? `icon ${extraClass}` : 'icon';
  return `<svg class="${esc(cls)}" aria-hidden="true" focusable="false"><use href="#${id}"></use></svg>`;
}

/**
 * 判断是否为可安全展示的字符串（非空）。
 * @param {unknown} value 值。
 * @returns {boolean} 非空字符串返回 true。
 */
export function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * 取字符串或回退值，统一转成可展示文本（不做转义，调用方按上下文使用 esc）。
 * @param {unknown} value 候选值。
 * @param {string} [fallback] 回退值。
 * @returns {string} 文本。
 */
export function text(value, fallback = '') {
  return hasText(value) ? value : fallback;
}

/**
 * 取数组或空数组，过滤非对象项。
 * @param {unknown} value 候选数组。
 * @returns {Array<Record<string, unknown>>} 对象项数组。
 */
export function list(value) {
  return Array.isArray(value) ? value.filter((item) => item !== null && typeof item === 'object') : [];
}
