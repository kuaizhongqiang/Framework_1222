// 阶段 4 Web 壳自动化测试：配置解析、WebGL 路径与错误分类、桥契约、CLI 状态、同源只读映射。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseFrameworkConfig, resolveConfigUrl, SUPPORTED_SCHEMA_VERSION } from '../src/config/index.js';
import { probeBuildInfo, resolveBuildFiles, UnityLoadError } from '../src/unity/loader.js';
import { BRIDGE_PROTOCOL, dispatchUnityMessage, parseBridgeEnvelope } from '../src/unity/bridge.js';
import { CLI_STATES, createCliStatusController, mapUnityCliState } from '../src/cli/status.js';
import { userDataKey, USER_DATA_NAMESPACE } from '../src/storage/index.js';
import { resolveStreamingRequest, STREAMING_URL_PREFIX } from '../vite.config.js';

const repoRoot = resolve(import.meta.dirname, '..', '..');

describe('配置解析（fail-closed）', () => {
  it('校验文件名、schemaVersion 与 cliEnabled 布尔值', () => {
    expect(parseFrameworkConfig('framework-config.json', '{"schemaVersion":1,"webConfig":{"cliEnabled":false}}').config)
      .toEqual({ schemaVersion: 1, cliEnabled: false });
    expect(parseFrameworkConfig('framework-config.json', '{"schemaVersion":1,"webConfig":{"cliEnabled":true}}').config?.cliEnabled)
      .toBe(true);
    expect(parseFrameworkConfig('Framework-Config.json', '{"schemaVersion":1}').errorCode).toBe('NAME_INVALID');
    expect(parseFrameworkConfig('framework-config.json', '{bad').errorCode).toBe('JSON_INVALID');
    expect(parseFrameworkConfig('framework-config.json', `{"schemaVersion":${SUPPORTED_SCHEMA_VERSION + 1}}`).errorCode)
      .toBe('SCHEMA_MISMATCH');
    expect(parseFrameworkConfig('framework-config.json', '{"schemaVersion":1,"webConfig":{"cliEnabled":"true"}}').config?.cliEnabled)
      .toBe(false);
    expect(parseFrameworkConfig('framework-config.json', '{"schemaVersion":1}').config?.cliEnabled).toBe(false);
  });

  it('子路径部署下配置 URL 仍相对基准解析', () => {
    expect(resolveConfigUrl('https://example.com/sub/app/'))
      .toBe('https://example.com/sub/app/StreamingAssets/Data/framework-config.json');
  });
});

describe('WebGL 产物解析与错误分类', () => {
  it('build-info 有/无与 buildStamp 下均生成相对四件 URL', () => {
    const base = 'https://example.com/sub/app/';
    const convention = resolveBuildFiles('framework', null, base);
    expect(convention.source).toBe('convention');
    expect(convention.loaderUrl).toBe('https://example.com/sub/app/unity/framework/framework.loader.js');
    expect(convention.codeUrl).toBe('https://example.com/sub/app/unity/framework/framework.wasm');

    const info = resolveBuildFiles('framework', {
      name: 'demo', buildPath: 'unity/demo', buildStamp: 'abc123',
    }, base);
    expect(info.source).toBe('build-info');
    expect(info.dataUrl).toBe('https://example.com/sub/app/unity/demo/demo.data?v=abc123');
    expect(info.frameworkUrl).toBe('https://example.com/sub/app/unity/demo/demo.framework.js?v=abc123');
  });

  it('build-info 不存在返回 null 且错误分类包含 absent/timeout/error', async () => {
    const fetcher = (async () => ({ ok: false })) as unknown as typeof fetch;
    expect(await probeBuildInfo('framework', 'https://example.com/app/', fetcher)).toBeNull();
    expect(new UnityLoadError('absent', 'x\ny').kind).toBe('absent');
    expect(new UnityLoadError('timeout', 'a\r\nb').message).toBe('a b');
  });
});

describe('桥契约与最小响应', () => {
  it('传输名称与 C# 常量、jslib 导出同批一致', () => {
    const protocolCs = readFileSync(resolve(repoRoot, 'Assets/Scripts/Foundation/Bridge/IBridgeService.cs'), 'utf8');
    const jslib = readFileSync(resolve(repoRoot, 'Assets/Plugins/WebGL/FrameworkBridge.jslib'), 'utf8');
    for (const name of [
      BRIDGE_PROTOCOL.exportName,
      BRIDGE_PROTOCOL.windowKey,
      BRIDGE_PROTOCOL.windowCallback,
      BRIDGE_PROTOCOL.unityObjectName,
      BRIDGE_PROTOCOL.unityMethodName,
    ]) {
      expect(protocolCs).toContain(`"${name}"`);
    }
    expect(jslib).toContain(BRIDGE_PROTOCOL.exportName);
    expect(jslib).toContain(BRIDGE_PROTOCOL.windowCallback);
  });

  it('未知消息类型返回明确错误响应', () => {
    const envelope = parseBridgeEnvelope('{"Type":"Unknown","PayloadJson":"{}","RequestId":"r-1"}');
    expect(envelope).not.toBeNull();
    const { handled, response } = dispatchUnityMessage(envelope!, {});
    expect(handled).toBe(false);
    expect(response.RequestId).toBe('r-1');
    expect(JSON.parse(response.PayloadJson).error).toBe('unknown-bridge-message');
  });
});

describe('CLI 冻结状态集合', () => {
  it('状态集合恰为 7 个且 Unity 同名映射不引入新值', () => {
    expect([...CLI_STATES]).toEqual([
      'Disabled', 'HostUnavailable', 'Connecting', 'Connected', 'AuthFailed', 'Error', 'Stopped',
    ]);
    expect(mapUnityCliState('Connected')).toBe('Connected');
    expect(mapUnityCliState('HostUnavailable')).toBeNull();
  });

  it('配置关闭为 Disabled，纯浏览器开关为 true 为 HostUnavailable', () => {
    const states: string[] = [];
    createCliStatusController({ cliEnabled: false, host: null, onState: (s) => states.push(s) });
    createCliStatusController({ cliEnabled: true, host: null, onState: (s) => states.push(s) });
    expect(states).toEqual(['Disabled', 'HostUnavailable']);
    const host = {
      onCommand: () => () => {},
      postResult: () => {},
      postEvent: () => {},
      onState: (cb: (s: string) => void) => {
        cb('Connected');
        return () => {};
      },
    };
    const controller = createCliStatusController({ cliEnabled: true, host: host as never, onState: () => {} });
    expect(controller.state).toBe('Connected');
    controller.applyUnityState('AuthFailed');
    expect(controller.state).toBe('AuthFailed');
  });
});

describe('同源只读映射与用户数据命名空间', () => {
  it('允许 GET/HEAD，越界 403，缺失扩展名 MIME 正确', () => {
    const root = resolve(repoRoot, 'Assets/StreamingAssets');
    expect(resolveStreamingRequest(`${STREAMING_URL_PREFIX}Data/framework-config.json`, 'GET', root))
      .toMatchObject({ status: 200, contentType: 'application/json; charset=utf-8' });
    expect(resolveStreamingRequest(`${STREAMING_URL_PREFIX}%2e%2e/%2e%2e/package.json`, 'GET', root).status).toBe(403);
    expect(resolveStreamingRequest('/package.json', 'GET', root).status).toBe(404);
    expect(resolveStreamingRequest(`${STREAMING_URL_PREFIX}Data/framework-config.json`, 'POST', root).status).toBe(405);
    expect(resolveStreamingRequest(`${STREAMING_URL_PREFIX}unity/demo.wasm`, 'HEAD', root).contentType)
      .toBe('application/wasm');
  });

  it('用户数据键采用统一命名空间', () => {
    expect(userDataKey('theme', 'mode')).toBe(`${USER_DATA_NAMESPACE}.theme.mode`);
    expect(() => userDataKey('../bad', 'mode')).toThrow();
  });
});
