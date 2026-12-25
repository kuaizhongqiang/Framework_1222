// 阶段 4 配置解析单一真源（纯 ESM，无 DOM 依赖，供 web/ 与 desktop/ 共用）。
// 设计依据：docs/design/04-web-baseline.md §3.3.4、§3.4.1；阶段 1 schemaVersion=1、webConfig.cliEnabled 拟定键路径。
export const SUPPORTED_SCHEMA_VERSION = 1;
export const CONFIG_FILE_NAME = 'framework-config.json';
export const CONFIG_RELATIVE_URL = 'StreamingAssets/Data/framework-config.json';
export const DATA_FILE_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*\.json$/;

/**
 * 解析权威 framework-config.json；缺省、非布尔、解析失败或 schema 不符一律 cliEnabled=false（fail-closed）。
 * @param {string} fileName
 * @param {string} rawText
 * @returns {{ ok: boolean, config: { schemaVersion: number, cliEnabled: boolean } | null,
 *   errorCode: 'NAME_INVALID' | 'JSON_INVALID' | 'SCHEMA_MISMATCH' | null, message: string | null }}
 */
export function parseFrameworkConfig(fileName, rawText) {
  if (!DATA_FILE_NAME_PATTERN.test(fileName)) {
    return { ok: false, config: null, errorCode: 'NAME_INVALID', message: `配置文件名不符合英文小写规则：${fileName}` };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, config: null, errorCode: 'JSON_INVALID', message: '配置文件不是合法 UTF-8 JSON' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, config: null, errorCode: 'JSON_INVALID', message: '配置文件顶层必须是 JSON 对象' };
  }
  const version = parsed.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version !== SUPPORTED_SCHEMA_VERSION) {
    return {
      ok: false,
      config: null,
      errorCode: 'SCHEMA_MISMATCH',
      message: `不支持的 schemaVersion：${String(version)}（期望 ${SUPPORTED_SCHEMA_VERSION}）`,
    };
  }
  const webConfig = parsed.webConfig;
  const cliEnabled = Boolean(webConfig && typeof webConfig === 'object' && webConfig.cliEnabled === true);
  return { ok: true, config: { schemaVersion: version, cliEnabled }, errorCode: null, message: null };
}
