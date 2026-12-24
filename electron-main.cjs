const { app, BrowserWindow, shell } = require('electron');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

let serverProcess;
let mainWindow;

function waitForServer(url, timeoutMs = 30000) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    const probe = () => {
      const request = http.get(url, (response) => {
        response.resume();
        resolve();
      });

      request.on('error', () => {
        if (Date.now() - startedAt >= timeoutMs) {
          reject(new Error('ViraCode server did not start in time.'));
          return;
        }
        setTimeout(probe, 250);
      });

      request.setTimeout(1000, () => request.destroy());
    };

    probe();
  });
}

function startServer() {
  if (app.isPackaged) {
    const resourcesPath = process.resourcesPath;
    process.chdir(resourcesPath);
    process.env.NODE_ENV = 'production';
    process.env.PORT = '3000';
    require(path.join(resourcesPath, 'dist-server', 'server.cjs'));
  } else {
    const tsxCli = path.join(app.getAppPath(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
    serverProcess = spawn(process.execPath, [
      tsxCli,
      path.join(app.getAppPath(), 'server.ts'),
      '--host',
      '127.0.0.1',
      '--port',
      '3000',
    ], {
      cwd: app.getAppPath(),
      env: {
        ...process.env,
        NODE_ENV: 'development',
        ELECTRON_RUN_AS_NODE: '1',
      },
      windowsHide: true,
      stdio: 'ignore',
    });
  }

  serverProcess.on('error', (error) => {
    console.error('Failed to start ViraCode server:', error);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#090b10',
    title: 'ViraCode IDE',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadURL('http://127.0.0.1:3000');

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    startServer();

    try {
      await waitForServer('http://127.0.0.1:3000/');
      createWindow();
    } catch (error) {
      console.error(error);
      app.quit();
    }
  });
}

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill();
  }
});
