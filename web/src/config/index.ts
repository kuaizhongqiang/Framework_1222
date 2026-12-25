// 阶段 4 配置读取：只读同源 StreamingAssets/Data/framework-config.json。
// 设计依据：docs/design/04-web-baseline.md §3.3.4、§3.6；阶段 1 数据契约 schemaVersion=1、webConfig.cliEnabled 拟定键路径。
export const SUPPORTED_SCHEMA_VERSION = 1;
export const CONFIG_FILE_NAME = 'framework-config.json';
export const CONFIG_RELATIVE_URL = 'StreamingAssets/Data/framework-config.json';
export const DATA_FILE_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*\.json$/;

export interface FrameworkConfig {
  schemaVersion: number;
  cliEnabled: boolean;
}

export type ConfigErrorCode =
  | 'NAME_INVALID'
  | 'HTTP'
  | 'JSON_INVALID'
  | 'SCHEMA_MISMATCH'
  | 'NETWORK';

export interface ConfigLoadResult {
  ok: boolean;
  config: FrameworkConfig | null;
  errorCode: ConfigErrorCode | null;
  message: string | null;
}

/** 缺省、非布尔、解析失败或 schema 不符一律按 cliEnabled=false 处理（fail-closed）。 */
export function parseFrameworkConfig(
  fileName: string,
  rawText: string,
): ConfigLoadResult {
  if (!DATA_FILE_NAME_PATTERN.test(fileName)) {
    return {
      ok: false,
      config: null,
      errorCode: 'NAME_INVALID',
      message: `配置文件名不符合英文小写规则：${fileName}`,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      config: null,
      errorCode: 'JSON_INVALID',
      message: '配置文件不是合法 UTF-8 JSON',
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      config: null,
      errorCode: 'JSON_INVALID',
      message: '配置文件顶层必须是 JSON 对象',
    };
  }
  const record = parsed as Record<string, unknown>;
  const version = record.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version !== SUPPORTED_SCHEMA_VERSION) {
    return {
      ok: false,
      config: null,
      errorCode: 'SCHEMA_MISMATCH',
      message: `不支持的 schemaVersion：${String(version)}（期望 ${SUPPORTED_SCHEMA_VERSION}）`,
    };
  }
  const webConfig = record.webConfig;
  const cliEnabled = Boolean(
    webConfig && typeof webConfig === 'object' && (webConfig as Record<string, unknown>).cliEnabled === true,
  );
  return {
    ok: true,
    config: { schemaVersion: version, cliEnabled },
    errorCode: null,
    message: null,
  };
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
    return parseFrameworkConfig(CONFIG_FILE_NAME, await response.text());
  } catch (error) {
    return {
      ok: false,
      config: null,
      errorCode: 'NETWORK',
      message: `配置读取异常（${error instanceof Error ? error.message : String(error)}），CLI 按关闭处理`,
    };
  }
}
