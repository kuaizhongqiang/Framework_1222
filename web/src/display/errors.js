// 展示模块错误辅助：所有可预期失败都使用带 code 的 Stage3Error，快照只暴露 { code, message }。
// 设计依据：docs/design/03-non-electrical-business.md §3.3.2、§5.2 A-05；共享错误类型见 web/src/shared/index.js。
import { Stage3Error } from '../shared/index.js';

/**
 * 构造一条带错误类别的展示模块错误。
 * @param {string} code 可判定的错误类别，如 MODEL_HTTP / TEXTURE_HTTP / ITEM_INVALID。
 * @param {string} message 面向错误态与日志的可读说明。
 * @param {unknown} [cause] 原始异常，仅用于调试，不进入快照。
 * @returns {Stage3Error}
 */
export function displayError(code, message, cause) {
  return new Stage3Error(code, message, cause === undefined ? {} : { cause });
}

/**
 * 把任意异常归一化为可 JSON 序列化的 { code, message }。
 * Stage3Error（共享或展示模块抛出）保留自身 code；其它异常归为 UNKNOWN。
 * @param {unknown} error
 * @returns {{ code: string, message: string }}
 */
export function toErrorInfo(error) {
  if (error && typeof error === 'object' && typeof error.code === 'string' && typeof error.message === 'string') {
    return { code: error.code, message: error.message };
  }
  if (error instanceof Error) {
    return { code: 'UNKNOWN', message: error.message || error.name };
  }
  return { code: 'UNKNOWN', message: String(error) };
}
