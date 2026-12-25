// 阶段 4 Web 壳用户数据适配层：Promise 化 IndexedDB，对齐阶段 1 IUserDataStore 的
// 键名命名空间（framework.user.<domain>.<key>）与读写删语义；不声称与同步 C# 签名逐字一致。
// 不写 Assets/StreamingAssets/，不存密钥或凭据（docs/design/04-web-baseline.md §3.2、§4.1）。
export const USER_DATA_NAMESPACE = 'framework.user';
export const DEFAULT_DB_NAME = 'framework-user-data';
export const DEFAULT_STORE_NAME = 'kv';
export const DB_VERSION = 1;

export interface UserDataStore {
  tryGet(domain: string, key: string): Promise<string | null>;
  set(domain: string, key: string, value: string): Promise<void>;
  remove(domain: string, key: string): Promise<void>;
}

export function userDataKey(domain: string, key: string): string {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(domain) || !/^[a-z0-9][a-z0-9._-]*$/i.test(key)) {
    throw new Error('用户数据 domain/key 必须是合法 ASCII 标识符');
  }
  return `${USER_DATA_NAMESPACE}.${domain}.${key}`;
}

function openDatabase(dbName: string, storeName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 打开失败'));
  });
}

function runTransaction<T>(
  db: IDBDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const req = action(tx.objectStore(storeName));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 操作失败'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 事务中止'));
  });
}

export function createIndexedDbUserStore(
  dbName: string = DEFAULT_DB_NAME,
  storeName: string = DEFAULT_STORE_NAME,
): UserDataStore {
  let dbPromise: Promise<IDBDatabase> | null = null;
  const db = () => {
    if (!dbPromise) dbPromise = openDatabase(dbName, storeName);
    return dbPromise;
  };
  const checkValue = (value: string) => {
    if (typeof value !== 'string') throw new Error('用户数据值必须是字符串');
    if (/sk-|api[_-]?key|password|token/i.test(value)) {
      throw new Error('用户数据不得保存密钥或凭据');
    }
  };
  return {
    async tryGet(domain, key) {
      const fullKey = userDataKey(domain, key);
      const result = await runTransaction<unknown>(await db(), storeName, 'readonly', (store) => store.get(fullKey));
      return typeof result === 'string' ? result : null;
    },
    async set(domain, key, value) {
      checkValue(value);
      const fullKey = userDataKey(domain, key);
      await runTransaction(await db(), storeName, 'readwrite', (store) => store.put(value, fullKey));
    },
    async remove(domain, key) {
      const fullKey = userDataKey(domain, key);
      await runTransaction(await db(), storeName, 'readwrite', (store) => store.delete(fullKey));
    },
  };
}
