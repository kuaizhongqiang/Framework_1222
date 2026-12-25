// 阶段 4 配置读取：同源只读 StreamingAssets/Data/framework-config.json。
// 解析规则单一真源见 ./parser.mjs（web/ 与 desktop/ 共用）。
export {
  SUPPORTED_SCHEMA_VERSION,
  CONFIG_FILE_NAME,
  CONFIG_RELATIVE_URL,
  DATA_FILE_NAME_PATTERN,
  parseFrameworkConfig,
} from './parser.mjs';

import { CONFIG_FILE_NAME, CONFIG_RELATIVE_URL, parseFrameworkConfig } from './parser.mjs';

export type ConfigErrorCode = 'NAME_INVALID' | 'HTTP' | 'JSON_INVALID' | 'SCHEMA_MISMATCH' | 'NETWORK';

export interface FrameworkConfig {
  schemaVersion: number;
  cliEnabled: boolean;
}

export interface ConfigLoadResult {
  ok: boolean;
  config: FrameworkConfig | null;
  errorCode: ConfigErrorCode | null;
  message: string | null;
}

/** 以站点基准相对解析配置 URL，不写前导斜杠与主机名。 */
export function resolveConfigUrl(base: string = document.baseURI): string {
  return new URL(CONFIG_RELATIVE_URL, base).toString();
}

export async function loadFrameworkConfig(
  base: string = document.baseURI,
  fetcher: typeof fetch = fetch,
): Promise<ConfigLoadResult> {
  const url = resolveConfigUrl(base);
  try {
    const response = await fetcher(url, { cache: 'no-store' });
    if (!response.ok) {
      return {
        ok: false,
        config: null,
        errorCode: 'HTTP',
        message: `配置读取失败（HTTP ${response.status}），CLI 按关闭处理`,
      };
    }
    return parseFrameworkConfig(CONFIG_FILE_NAME, await response.text()) as ConfigLoadResult;
  } catch (error) {
    return {
      ok: false,
      config: null,
      errorCode: 'NETWORK',
      message: `配置读取异常（${error instanceof Error ? error.message : String(error)}），CLI 按关闭处理`,
    };
  }
}
