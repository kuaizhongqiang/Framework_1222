// 条目资源台账：登记展示模块自建的几何体、材质与贴图，按对象去重释放，并把计数暴露给快照。
// 设计依据：docs/design/03-non-electrical-business.md §3.3.2 第 3 条、§5.2 A-05；
// 目的：为“旧条目资源全部释放 / 失败后无残留 / closeItem 与 destroy 后计数归零”提供可核对的数值证据。
// 说明：只统计本模块创建并交给 Three 的 item 级资源；renderer 的常驻舞台资源（环境贴图、地面等）
// 由 scene-view.js 自己持有并在 destroy 时释放，不计入 item 台账。

const KINDS = Object.freeze(['geometries', 'materials', 'textures']);

/**
 * 创建资源台账。数量含义：created 累计创建数、disposed 累计释放数、live 当前存活数。
 * 同一对象重复 track 只计一次；未登记对象调用 dispose 只做安全释放、不改变计数。
 * @returns {{
 *   track(kind: 'geometries'|'materials'|'textures', resource: { dispose?: () => void }): object,
 *   dispose(resource: object): boolean,
 *   disposeKind(kind: 'geometries'|'materials'|'textures'): number,
 *   snapshot(): { created: object, disposed: object, live: object },
 *   liveOf(kind: 'geometries'|'materials'|'textures'): number,
 * }}
 */
export function createResourceLedger() {
  const created = { geometries: 0, materials: 0, textures: 0 };
  const disposed = { geometries: 0, materials: 0, textures: 0 };
  const live = { geometries: 0, materials: 0, textures: 0 };
  const tracked = new Map();

  function track(kind, resource) {
    if (!KINDS.includes(kind)) {
      throw new RangeError(`未知资源类别：${String(kind)}`);
    }
    if (!resource || typeof resource !== 'object') {
      throw new TypeError('只能登记对象型资源');
    }
    if (tracked.has(resource)) {
      return resource;
    }
    tracked.set(resource, kind);
    created[kind] += 1;
    live[kind] += 1;
    return resource;
  }

  function safeDispose(resource) {
    if (resource && typeof resource.dispose === 'function') {
      try {
        resource.dispose();
      } catch (error) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[display] 资源释放失败', error);
        }
      }
    }
  }

  function dispose(resource) {
    if (!resource) {
      return false;
    }
    const kind = tracked.get(resource);
    if (!kind) {
      // 非本模块登记的 Three 资源（例如 GLTFLoader 的占位材质）：只做安全释放，不计入台账。
      safeDispose(resource);
      return false;
    }
    tracked.delete(resource);
    disposed[kind] += 1;
    live[kind] = Math.max(0, live[kind] - 1);
    safeDispose(resource);
    return true;
  }

  function disposeKind(kind) {
    if (!KINDS.includes(kind)) {
      throw new RangeError(`未知资源类别：${String(kind)}`);
    }
    let count = 0;
    for (const resource of Array.from(tracked.keys())) {
      if (tracked.get(resource) === kind) {
        dispose(resource);
        count += 1;
      }
    }
    return count;
  }

  function snapshot() {
    return {
      created: { ...created },
      disposed: { ...disposed },
      live: { ...live },
    };
  }

  return {
    track,
    dispose,
    disposeKind,
    snapshot,
    liveOf(kind) {
      return live[kind] ?? 0;
    },
  };
}
