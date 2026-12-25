// Electron preload：contextBridge 暴露最小 CLI 宿主能力面；渲染进程无 Node 权限。
// 命名与 web/src/cli/status.ts 的 HostCliBridge 对齐，不使用参考项目前缀。
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('frameworkHostCli', {
  onCommand(cb) {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, command) => cb(command);
    ipcRenderer.on('framework:cli-command', listener);
    return () => ipcRenderer.removeListener('framework:cli-command', listener);
  },
  postResult(id, result) {
    ipcRenderer.send('framework:cli-result', { id, result });
  },
  postEvent(type, payload) {
    ipcRenderer.send('framework:cli-event', { type, payload });
  },
  onState(cb) {
    if (typeof cb !== 'function') return () => {};
    const listener = (_event, state) => cb(state);
    ipcRenderer.on('framework:cli-state', listener);
    return () => ipcRenderer.removeListener('framework:cli-state', listener);
  },
});
