// 阶段 4 WebGL 加载器：相对路径解析、build-info 探测、工厂探测、超时/Abort/dispose 与错误分类。
// 设计依据：docs/design/04-web-baseline.md §3.3.3、§3.6；参考 Rehab/Museum loader 思路自研，无复制源码。
export type UnityLoadErrorKind = 'absent' | 'timeout' | 'error';

export class UnityLoadError extends Error {
  readonly kind: UnityLoadErrorKind;

  constructor(kind: UnityLoadErrorKind, message: string) {
    super(message.replace(/[\r\n]+/g, ' ').trim());
    this.name = 'UnityLoadError';
    this.kind = kind;
  }
}

export interface UnityBuildInfo {
  name?: string;
  version?: string;
  buildPath?: string;
  buildStamp?: string;
}

export interface UnityBuildFiles {
  loaderUrl: string;
  dataUrl: string;
  frameworkUrl: string;
  codeUrl: string;
  source: 'build-info' | 'convention';
}

export interface UnityInstanceLike {
  SendMessage(objectName: string, methodName: string, value?: string): void;
  Quit?: () => Promise<void> | void;
}

export interface UnityLoadOptions {
  key: string;
  canvas?: string | HTMLCanvasElement;
  timeoutMs?: number;
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
  config?: Record<string, unknown>;
  base?: string;
  fetcher?: typeof fetch;
}

export interface UnityHandle {
  instance: UnityInstanceLike;
  files: UnityBuildFiles;
  canvas: HTMLCanvasElement;
  dispose(): Promise<void>;
}

type UnityFactory = (
  canvas: HTMLCanvasElement,
  config: Record<string, unknown>,
) => Promise<UnityInstanceLike> | UnityInstanceLike;

declare global {
  interface Window {
    createTuanjieInstance?: UnityFactory;
    createUnityInstance?: UnityFactory;
  }
}

export const DEFAULT_UNITY_KEY = 'framework';
export const DEFAULT_CANVAS_ID = 'unity-canvas';
export const DEFAULT_TIMEOUT_MS = 60000;
export const COMPANY_NAME = 'Framework_1222';
export const PRODUCT_NAME = 'Framework_1222';
export const PRODUCT_VERSION = '0.1.0';

function isHttpUrl(base: string): boolean {
  try {
    const url = new URL(base);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function relativeUrl(path: string, base: string): string {
  return new URL(path, base).toString();
}

function withStamp(url: string, stamp?: string): string {
  return stamp ? `${url}?v=${encodeURIComponent(stamp)}` : url;
}

/** 探测 unity/<key>/build-info.json；读不到或字段非法返回 null，不抛错。 */
export async function probeBuildInfo(
  key: string,
  base: string = document.baseURI,
  fetcher: typeof fetch = fetch,
): Promise<UnityBuildInfo | null> {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(key)) return null;
  try {
    const response = await fetcher(relativeUrl(`unity/${encodeURIComponent(key)}/build-info.json`, base), {
      cache: 'no-cache',
    });
    if (!response.ok) return null;
    const raw: unknown = await response.json();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const info = raw as Record<string, unknown>;
    const result: UnityBuildInfo = {};
    for (const field of ['name', 'version', 'buildPath', 'buildStamp'] as const) {
      const value = info[field];
      if (typeof value === 'string' && value.length > 0) result[field] = value;
    }
    return result;
  } catch {
    return null;
  }
}

/** 按 build-info（有值时）或约定名推出四件 URL；所有 URL 相对站点基准，不写死根路径。 */
export function resolveBuildFiles(
  key: string,
  info: UnityBuildInfo | null,
  base: string = document.baseURI,
): UnityBuildFiles {
  const name = info?.name && /^[a-z0-9][a-z0-9._-]*$/i.test(info.name) ? info.name : key;
  const buildPath = info?.buildPath && !/^[a-z0-9+.-]*:/i.test(info.buildPath) && !info.buildPath.startsWith('/')
    ? info.buildPath.replace(/\/+$/, '')
    : `unity/${key}`;
  const stamp = info?.buildStamp;
  const url = (suffix: string) => withStamp(relativeUrl(`${buildPath}/${suffix}`, base), stamp);
  return {
    loaderUrl: url(`${name}.loader.js`),
    dataUrl: url(`${name}.data`),
    frameworkUrl: url(`${name}.framework.js`),
    codeUrl: url(`${name}.wasm`),
    source: info ? 'build-info' : 'convention',
  };
}

function loadScript(url: string, timeoutMs: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (error) {
        script.remove();
        reject(error);
      } else {
        resolve();
      }
    };
    const onAbort = () => finish(new UnityLoadError('error', 'WebGL 加载已取消'));
    const timer = setTimeout(() => finish(new UnityLoadError('timeout', 'WebGL loader 加载超时')), timeoutMs);
    script.onload = () => finish();
    script.onerror = () => finish(new UnityLoadError('absent', 'WebGL 产物未就位或 loader 脚本不可达'));
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
      return;
    }
    document.head.appendChild(script);
  });
}

function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** 加载 Unity WebGL 实例；无产物时返回 absent，不显示假进度。 */
export async function loadUnityWebGL(options: UnityLoadOptions): Promise<UnityHandle> {
  const base = options.base ?? document.baseURI;
  if (!isHttpUrl(base)) {
    throw new UnityLoadError('error', 'WebGL 加载器仅支持 http(s) 环境');
  }
  const key = options.key || DEFAULT_UNITY_KEY;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const canvas = typeof options.canvas === 'string'
    ? document.getElementById(options.canvas)
    : options.canvas ?? document.getElementById(DEFAULT_CANVAS_ID);
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new UnityLoadError('error', '未找到唯一的 #unity-canvas 元素');
  }
  if (options.signal?.aborted) {
    throw new UnityLoadError('error', 'WebGL 加载已取消');
  }

  const info = await probeBuildInfo(key, base, options.fetcher);
  const files = resolveBuildFiles(key, info, base);
  options.onProgress?.(0);

  await loadScript(files.loaderUrl, timeoutMs, options.signal);
  const factory: UnityFactory | undefined = window.createTuanjieInstance ?? window.createUnityInstance;
  if (!factory) {
    throw new UnityLoadError('error', 'WebGL loader 已加载但未找到引擎工厂函数');
  }

  const engineConfig: Record<string, unknown> = {
    dataUrl: files.dataUrl,
    frameworkUrl: files.frameworkUrl,
    codeUrl: files.codeUrl,
    streamingAssetsUrl: relativeUrl('StreamingAssets/', base),
    companyName: COMPANY_NAME,
    productName: PRODUCT_NAME,
    productVersion: PRODUCT_VERSION,
    ...(options.config ?? {}),
  };

  let instance: UnityInstanceLike;
  try {
    instance = await Promise.race([
      Promise.resolve(factory(canvas, engineConfig)),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new UnityLoadError('timeout', 'WebGL 实例初始化超时')), timeoutMs);
      }),
    ]);
  } catch (error) {
    if (error instanceof UnityLoadError) throw error;
    throw new UnityLoadError('error', `WebGL 实例初始化失败：${error instanceof Error ? error.message : String(error)}`);
  }
  if (options.signal?.aborted) {
    await Promise.resolve(instance.Quit?.());
    throw new UnityLoadError('error', 'WebGL 加载已取消');
  }
  options.onProgress?.(clampProgress(1));

  let disposed = false;
  return {
    instance,
    files,
    canvas,
    async dispose() {
      if (disposed) return;
      disposed = true;
      try {
        await Promise.resolve(instance.Quit?.());
      } finally {
        canvas.remove();
        delete window.createTuanjieInstance;
        delete window.createUnityInstance;
      }
    },
  };
}
