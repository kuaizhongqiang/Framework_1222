// Electron 桌面壳主进程：单一前端加载目标、同一配置只读、CLI 生命周期与退出清理。
// 设计依据：docs/design/04-web-baseline.md §3.4；加载目标与打包目标实现默认见 #102（未拍板）。
const { readFileSync, existsSync } = require('node:fs');
const { dirname, join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { createStaticServer } = require('./static-server.cjs');
const { createCliProxy } = require('./cli-proxy.cjs');

// 加载目标收敛在单一配置点：local（本地打包 web/dist）或 remote（FRAMEWORK_REMOTE_URL）。
const LOAD_MODE = process.env.FRAMEWORK_LOAD_MODE || 'local';

function desktopPaths() {
  const packaged = Boolean(process.resourcesPath && existsSync(join(process.resourcesPath, 'web', 'dist')));
  const base = packaged ? process.resourcesPath : resolve(__dirname, '..');
  return {
    packaged,
    configFile: packaged
      ? join(base, 'StreamingAssets', 'Data', 'framework-config.json')
      : join(base, 'Assets', 'StreamingAssets', 'Data', 'framework-config.json'),
    parserFile: join(base, 'web', 'src', 'config', 'parser.mjs'),
    distRoot: packaged ? join(base, 'web', 'dist') : join(base, 'web', 'dist'),
    assetsRoot: packaged ? join(base, 'StreamingAssets') : join(base, 'Assets', 'StreamingAssets'),
    cliEntry: join(base, 'cli', 'src', 'server.mjs'),
  };
}

async function readDesktopConfig(paths = desktopPaths()) {
  const { parseFrameworkConfig, CONFIG_FILE_NAME } = await import(pathToFileURL(paths.parserFile).href);
  try {
    const raw = readFileSync(paths.configFile, 'utf8');
    return parseFrameworkConfig(CONFIG_FILE_NAME, raw);
  } catch (error) {
    return {
      ok: false,
      config: null,
      errorCode: 'NETWORK',
      message: `配置读取失败（${error.message}），CLI 按关闭处理`,
    };
  }
}

function registerCleanup(proxy, staticServer) {
  let cleaning = false;
  const cleanup = async () => {
    if (cleaning) return;
    cleaning = true;
    try { await proxy.stop(); } catch { /* ignore */ }
    try { await staticServer?.stop(); } catch { /* ignore */ }
  };
  process.on('before-quit', () => { void cleanup(); });
  process.on('will-quit', () => { void cleanup(); });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => { void cleanup().finally(() => process.exit(0)); });
  }
  process.on('uncaughtException', (error) => {
    console.error('[framework-desktop] uncaughtException:', error);
    void cleanup().finally(() => process.exit(1));
  });
  process.on('unhandledRejection', (reason) => {
    console.error('[framework-desktop] unhandledRejection:', reason);
  });
  process.on('exit', () => {
    const child = proxy.child;
    if (child && child.exitCode === null && !child.killed) child.kill();
  });
  return cleanup;
}

async function startApp() {
  const { app, BrowserWindow, ipcMain } = require('electron');
  const paths = desktopPaths();
  const configResult = await readDesktopConfig(paths);
  const cliEnabled = configResult.ok && configResult.config?.cliEnabled === true;
  if (!configResult.ok) console.warn('[framework-desktop]', configResult.message);

  let mainWindow = null;
  let staticServer = null;
  let targetUrl = process.env.FRAMEWORK_REMOTE_URL || '';
  if (LOAD_MODE !== 'remote') {
    staticServer = createStaticServer({ distRoot: paths.distRoot, assetsRoot: paths.assetsRoot });
    targetUrl = await staticServer.start();
  } else if (!/^https?:\/\//.test(targetUrl)) {
    throw new Error('LOAD_MODE=remote 时必须提供 FRAMEWORK_REMOTE_URL');
  }

  const proxy = createCliProxy({
    cliEnabled,
    cliEntry: paths.cliEntry,
    env: process.env,
    onState: (state) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('framework:cli-state', state);
      }
    },
    sendToRenderer: (command) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('framework:cli-command', command);
      }
    },
  });
  ipcMain.on('framework:cli-result', (_event, { id, result }) => { void proxy.postResult(id, result); });
  ipcMain.on('framework:cli-event', (_event, { type, payload }) => { void proxy.postEvent(type, payload); });
  registerCleanup(proxy, staticServer);

  if (!app.requestSingleInstanceLock()) {
    await proxy.stop();
    await staticServer?.stop();
    app.quit();
    return;
  }
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.on('window-all-closed', () => {
    void proxy.stop();
    app.quit();
  });

  await app.whenReady();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    show: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await mainWindow.loadURL(targetUrl);
  await proxy.start();
}

if (require.main === module) {
  startApp().catch((error) => {
    console.error('[framework-desktop] 启动失败：', error);
    process.exit(1);
  });
}

module.exports = { LOAD_MODE, desktopPaths, readDesktopConfig, registerCleanup };
