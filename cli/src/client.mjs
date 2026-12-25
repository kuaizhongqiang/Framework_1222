// CLI 客户端适配层（供 desktop/cli-proxy 使用）；协议实现默认见 ./protocol.mjs（待 #101 拍板）。
import { AUTH_HEADER, ROUTES } from './protocol.mjs';

export function createCliClient({ baseUrl, token, fetcher = fetch }) {
  const url = (path) => new URL(path, baseUrl).toString();
  const headers = () => ({ [AUTH_HEADER]: token, 'Content-Type': 'application/json' });
  return {
    async health() {
      const res = await fetcher(url(ROUTES.health), { headers: headers(), cache: 'no-store' });
      if (!res.ok) throw new Error(`CLI health HTTP ${res.status}`);
      return res.json();
    },
    async poll(queue, cursor = 0) {
      const path = ROUTES[queue];
      if (!path) throw new Error(`unknown queue: ${queue}`);
      const res = await fetcher(url(`${path}?cursor=${encodeURIComponent(String(cursor))}`), {
        headers: headers(), cache: 'no-store',
      });
      if (!res.ok) throw new Error(`CLI poll HTTP ${res.status}`);
      return res.json();
    },
    async push(queue, item) {
      const path = ROUTES[queue];
      if (!path) throw new Error(`unknown queue: ${queue}`);
      const res = await fetcher(url(path), {
        method: 'POST', headers: headers(), body: JSON.stringify(item),
      });
      if (!res.ok) throw new Error(`CLI push HTTP ${res.status}`);
      return res.json();
    },
  };
}
