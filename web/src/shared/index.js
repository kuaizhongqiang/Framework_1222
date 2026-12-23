// 阶段 3 Web 模块共享辅助（入口 web/src/shared/index.js）。
// 职责：相对站点基准的 StreamingAssets URL 解析、Data 读取与 schemaVersion 校验、统一错误与释放辅助。
// 设计依据：docs/design/03-non-electrical-business.md §3.2、§3.8；docs/design/04-web-baseline.md §3.2、§4.4。
// 约束：只使用原生 ES module 与标准浏览器 API；不写死站点根绝对路径、本机路径或外部 CDN 地址。

/** 阶段 3 数据契约使用的 schemaVersion 首期值（与阶段 1 数据服务拟定值一致）。 */
export const STAGE3_SCHEMA_VERSION = 1;

/** 站点内唯一的数据/资产 URL 前缀，相对站点基准拼接。 */
export const STREAMING_PREFIX = 'StreamingAssets/';

/** 阶段 3 Web 模块统一错误类型：code 为可判定的错误类别，message 为可展示说明。 */
export class Stage3Error extends Error {
  /**
   * @param {string} code 错误类别，如 PATH_INVALID / SCHEMA_UNSUPPORTED / DATA_HTTP。
   * @param {string} message 面向日志与错误态的可读说明。
   * @param {{ cause?: unknown }} [options] 保留原始异常便于排查。
   */
  constructor(code, message, options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'Stage3Error';
    this.code = code;
  }
}

/**
 * 归一化并校验“相对 StreamingAssets 根的路径”。
 * 拒绝绝对路径、盘符、反斜杠、查询/片段、空段以及 . / .. 段，保证拼接后不会越出数据根。
 * @param {string} input 相对路径（如 Display/models/gem.glb）。
 * @returns {string} 归一化后的 POSIX 风格相对路径。
 */
export function normalizeRelativePath(input) {
  if (typeof input !== 'string' || input.length === 0) {
    throw new Stage3Error('PATH_INVALID', '资源路径必须是非空字符串');
  }
  if (input !== input.trim() || input.startsWith('/') || input.includes('\\')) {
    throw new Stage3Error('PATH_INVALID', `资源路径必须是相对且使用正斜杠：${input}`);
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(input) || /[?#\u0000]/.test(input)) {
    throw new Stage3Error('PATH_INVALID', `资源路径不得包含协议、查询或片段：${input}`);
  }
  const segments = input.split('/');
  for (const segment of segments) {
    if (segment === '' || segment === '.' || segment === '..') {
      throw new Stage3Error('PATH_INVALID', `资源路径不得包含空段、当前目录或上级目录：${input}`);
    }
  }
  return segments.join('/');
}

/**
 * 把相对 StreamingAssets 根的路径解析为站点基准下的 URL。
 * 默认以 document.baseURI 为基准，使阶段 3 根路径预览与阶段 4 子路径部署使用同一相对约定。
 * @param {string} relativePath 相对路径（如 Data/ui-content.json）。
 * @param {string} [baseUrl] 可选基准 URL（测试或预览脚本使用）。
 * @returns {string} 解析后的绝对 URL 字符串。
 */
export function resolveStreamingUrl(relativePath, baseUrl) {
  const base = baseUrl ?? (typeof document !== 'undefined' ? document.baseURI : undefined);
  if (typeof base !== 'string' || base.length === 0) {
    throw new Stage3Error('BASE_URL_MISSING', '缺少站点基准 URL，无法解析 StreamingAssets 相对路径');
  }
  return new URL(STREAMING_PREFIX + normalizeRelativePath(relativePath), base).href;
}

/**
 * 校验业务 JSON 顶层 schemaVersion；缺失、非整数、不支持版本均视为失败，不返回部分数据。
 * @template T
 * @param {T} payload 已解析的 JSON 值。
 * @param {number} [expected] 期望版本，默认 STAGE3_SCHEMA_VERSION。
 * @returns {T} 校验通过的原始对象。
 */
export function validateSchemaVersion(payload, expected = STAGE3_SCHEMA_VERSION) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Stage3Error('SCHEMA_INVALID', '数据根节点必须是 JSON 对象');
  }
  const version = payload.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    throw new Stage3Error('SCHEMA_INVALID', '数据缺少整数类型的 schemaVersion');
  }
  if (version !== expected) {
    throw new Stage3Error('SCHEMA_UNSUPPORTED', `不支持的数据版本 schemaVersion=${version}（期望 ${expected}）`);
  }
  return payload;
}

/**
 * 读取并校验 Data 目录下的 JSON 业务数据：GET 相对 StreamingAssets/Data/<fileName>。
 * 缺失、HTTP 失败、非 JSON、schemaVersion 不符都抛出 Stage3Error；不缓存、不写回数据根。
 * @template T
 * @param {string} fileName Data 目录下的相对文件名（可含子目录）。
 * @param {{ baseUrl?: string, expectedSchemaVersion?: number, signal?: AbortSignal }} [options]
 * @returns {Promise<T>} 校验后的 JSON 对象。
 */
export async function fetchJsonData(fileName, options = {}) {
  const relativePath = 'Data/' + normalizeRelativePath(fileName);
  const url = resolveStreamingUrl(relativePath, options.baseUrl);
  const expected = options.expectedSchemaVersion ?? STAGE3_SCHEMA_VERSION;
  let response;
  try {
    response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: options.signal,
    });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      throw new Stage3Error('DATA_ABORTED', `数据读取已取消：${relativePath}`, { cause: error });
    }
    throw new Stage3Error('DATA_NETWORK', `数据读取失败：${relativePath}`, { cause: error });
  }
  if (!response.ok) {
    throw new Stage3Error('DATA_HTTP', `数据读取失败（HTTP ${response.status}）：${relativePath}`);
  }
  let payload;
  try {
    payload = await response.json();
  } catch (error) {
    throw new Stage3Error('DATA_PARSE', `数据不是合法 JSON：${relativePath}`, { cause: error });
  }
  return validateSchemaVersion(payload, expected);
}

/**
 * 读取任意 StreamingAssets 文本资产（如展板文本）；校验 HTTP 成功，不做 schemaVersion 校验。
 * @param {string} relativePath 相对 StreamingAssets 根的路径。
 * @param {{ baseUrl?: string, signal?: AbortSignal }} [options]
 * @returns {Promise<string>} UTF-8 文本。
 */
export async function fetchTextAsset(relativePath, options = {}) {
  const url = resolveStreamingUrl(relativePath, options.baseUrl);
  let response;
  try {
    response = await fetch(url, { method: 'GET', cache: 'no-store', signal: options.signal });
  } catch (error) {
    throw new Stage3Error('ASSET_NETWORK', `资产读取失败：${relativePath}`, { cause: error });
  }
  if (!response.ok) {
    throw new Stage3Error('ASSET_HTTP', `资产读取失败（HTTP ${response.status}）：${relativePath}`);
  }
  return response.text();
}

/**
 * 创建一次性释放袋：登记释放回调，按登记逆序执行且只执行一次；同一回调移除后不再执行。
 * 供展示条目、页面卸载与事件监听清理复用，不承担业务状态。
 * @returns {{ add(task: () => void): () => void, dispose(): void, readonly size: number, readonly disposed: boolean }}
 */
export function createDisposeBag() {
  const tasks = [];
  let disposed = false;
  return {
    add(task) {
      if (typeof task !== 'function') {
        throw new TypeError('dispose 任务必须是函数');
      }
      if (disposed) {
        task();
        return () => {};
      }
      tasks.push(task);
      return () => {
        const index = tasks.indexOf(task);
        if (index >= 0) {
          tasks.splice(index, 1);
        }
      };
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      const snapshot = tasks.splice(0).reverse();
      for (const task of snapshot) {
        try {
          task();
        } catch (error) {
          // 释放阶段隔离单任务异常，保证其余资源与监听继续释放。
          if (typeof console !== 'undefined' && typeof console.warn === 'function') {
            console.warn('[stage3] dispose task failed', error);
          }
        }
      }
    },
    get size() {
      return tasks.length;
    },
    get disposed() {
      return disposed;
    },
  };
}
