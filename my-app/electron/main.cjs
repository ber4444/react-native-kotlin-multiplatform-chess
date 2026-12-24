// Electron main process for the desktop app: serves the web export (dist-web/), opens the
// window, and answers the preload bridge's best-move requests with the system Stockfish.

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

const { createStaticServer, listenOnLoopback } = require('./static-server.cjs');
const { StockfishBridge } = require('./stockfish-bridge.cjs');

const DIST_DIR = path.join(__dirname, '..', 'dist-web');
const PREFERRED_PORT = 8888;

function createWindow(url) {
  const win = new BrowserWindow({
    width: 1280,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  // The app is a single local page, so nothing should open or navigate anywhere else.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadURL(url);
}

app.whenReady().then(async () => {
  const port = await listenOnLoopback(createStaticServer(DIST_DIR), PREFERRED_PORT);
  const stockfish = new StockfishBridge();
  app.on('will-quit', () => stockfish.dispose());

  ipcMain.handle('stockfish:getBestMove', (_event, fen, thinkTimeMs) =>
    stockfish.getBestMove(fen, thinkTimeMs));

  createWindow(`http://localhost:${port}/`);
}).catch((error) => {
  console.error('[electron] could not start:', error);
  app.exit(1);
});

app.on('window-all-closed', () => app.quit());
