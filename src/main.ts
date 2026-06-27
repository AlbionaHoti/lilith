import { ChildProcess, fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFile, chmod, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { basename, dirname, extname, join } from "node:path";
import { app, BrowserWindow, desktopCapturer, dialog, globalShortcut, ipcMain, Menu, nativeImage, session, shell, systemPreferences, Tray, type OpenDialogOptions, type OpenDialogReturnValue } from "electron";

const __dirname = dirname(fileURLToPath(import.meta.url));
const host = process.env.HOST ?? "127.0.0.1";
const port = process.env.PORT ?? "8791";
const baseUrl = `http://${host}:${port}`;
const preloadPath = join(__dirname, "preload.cjs");
const maxBackgroundImageBytes = 2 * 1024 * 1024;
const localServerToken = process.env.PRIVATE_COACH_LOCAL_TOKEN ?? randomBytes(32).toString("hex");
const openAiKeyPattern = /^sk-[A-Za-z0-9_-]{20,}$/;
const appSessionStartedAt = new Date().toISOString();
let userConfigDir = "";

let hudWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let traceWindow: BrowserWindow | null = null;
let researchWindow: BrowserWindow | null = null;
let serverProcess: ChildProcess | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let quitSaveStarted = false;

type EventLogPayload = {
  captureCategory?: string;
  captureReason?: string;
  createdAt?: string;
  id?: string;
  keywords?: string[];
  mode?: string;
  parentId?: string;
  prompt?: string;
  source?: string;
  speaker?: string;
  text?: string;
  topic?: string;
  turnId?: string;
};

type MindMapSavePayload = {
  content?: string;
  directory?: string;
  filenamePrefix?: string;
};

type MindMapSaveResult = {
  error?: string;
  ok: boolean;
  path?: string;
  reason?: string;
  skipped?: boolean;
};

app.setName("Lilith");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
if (process.platform === "darwin") {
  app.commandLine.appendSwitch("enable-features", "MacLoopbackAudioForScreenShare,MacSckSystemAudioLoopbackOverride");
}
registerIpcHandlers();

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    void activateHud();
  });

  void app.whenReady().then(async () => {
    userConfigDir = app.getPath("userData");
    await ensureServer();
    configureLocalPermissions();
    createApplicationMenu();
    createHudWindow();
    createTray();

    globalShortcut.register("CommandOrControl+Shift+Space", () => {
      toggleHud();
    });

    globalShortcut.register("CommandOrControl+Shift+R", () => {
      hudWindow?.reload();
    });

    registerWisprShortcut("F19");
    registerWisprShortcut("CommandOrControl+Shift+F");
    globalShortcut.register("CommandOrControl+,", () => {
      openSettingsWindow();
    });
  });
}

app.on("window-all-closed", () => undefined);
app.on("activate", () => {
  void activateHud();
});

app.on("before-quit", (event) => {
  if (quitSaveStarted) return;
  event.preventDefault();
  isQuitting = true;
  quitSaveStarted = true;
  globalShortcut.unregisterAll();
  void finalizeQuit();
});

async function finalizeQuit(): Promise<void> {
  try {
    await saveSessionMindMapOnQuit();
  } catch (error) {
    console.warn("[Lilith mind map] shutdown save failed", error);
  } finally {
    serverProcess?.kill();
    app.exit(0);
  }
}

async function ensureServer(): Promise<void> {
  if (await healthOk()) return;

  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill();
    serverProcess = null;
  }

  serverProcess = fork(join(__dirname, "server.js"), [], {
    env: {
      ...process.env,
      HOST: host,
      PORT: port,
      LILITH_CONFIG_DIR: userConfigDir,
      PRIVATE_COACH_LOCAL_TOKEN: localServerToken
    },
    stdio: "inherit"
  });
  serverProcess.once("exit", () => {
    serverProcess = null;
  });

  for (let index = 0; index < 30; index += 1) {
    if (await healthOk()) return;
    await delay(200);
  }

  throw new Error("Lilith server did not start.");
}

function configureLocalPermissions(): void {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestingUrl = details.requestingUrl || webContents.getURL();
    const allowed = isLocalOrigin(requestingUrl) && ["display-capture", "media", "microphone"].includes(permission);
    callback(allowed);
  });

  session.defaultSession.setDevicePermissionHandler((details) => {
    return isLocalOrigin(details.origin) && ["audioInput", "microphone"].includes(details.deviceType);
  });

  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    if (!isLocalOrigin(request.securityOrigin) || !request.audioRequested) {
      callback({});
      return;
    }

    if (!request.videoRequested) {
      callback({
        audio: "loopback"
      });
      return;
    }

    try {
      const sources = await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: {
          width: 0,
          height: 0
        }
      });
      const primaryScreen = sources[0];
      if (!primaryScreen) {
        callback({});
        return;
      }

      callback({
        video: request.videoRequested ? primaryScreen : undefined,
        audio: "loopback"
      });
    } catch (error) {
      console.error("[Lilith audio] system audio capture failed", error);
      callback({});
    }
  }, {
    useSystemPicker: false
  });
}

function isLocalOrigin(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.origin === baseUrl || parsed.origin === `http://localhost:${port}`;
  } catch {
    return false;
  }
}

async function healthOk(): Promise<boolean> {
  try {
    const response = await fetch(`${baseUrl}/api/health`, {
      headers: {
        "x-private-coach-token": localServerToken
      }
    });
    const payload = (await response.json().catch(() => ({}))) as { app?: string; ok?: boolean; tokenOk?: boolean };
    return response.ok && payload.ok === true && payload.app === "private-coach" && payload.tokenOk === true;
  } catch {
    return false;
  }
}

function createHudWindow(): void {
  hudWindow = new BrowserWindow({
    width: 400,
    height: 214,
    minWidth: 340,
    minHeight: 188,
    frame: true,
    transparent: true,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: {
      x: 18,
      y: 16
    },
    visualEffectState: "active",
    backgroundColor: "#00000000",
    alwaysOnTop: true,
    skipTaskbar: false,
    resizable: true,
    movable: true,
    fullscreenable: true,
    title: "Lilith",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: preloadPath,
      sandbox: true
    }
  });

  hudWindow.webContents.setWindowOpenHandler((details) => {
    if (isLocalPath(details.url, "/settings.html")) {
      openSettingsWindow();
      return { action: "deny" };
    }

    if (isLocalPath(details.url, "/trace.html")) {
      openTraceWindow();
      return { action: "deny" };
    }

    return { action: "deny" };
  });

  hudWindow.setAlwaysOnTop(true, "floating");
  hudWindow.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true
  });
  hudWindow.webContents.on("console-message", (_event, level, message) => {
    console.log(`[Lilith HUD:${level}] ${message}`);
  });
  hudWindow.webContents.on("did-fail-load", (_event, code, description, validatedUrl) => {
    console.error(`[Lilith HUD] failed to load ${validatedUrl}: ${code} ${description}`);
  });
  hudWindow.loadURL(`${baseUrl}/hud.html`);
  hudWindow.on("close", (event) => {
    if (isQuitting) return;
    event.preventDefault();
    hudWindow?.hide();
  });
}

function isLocalPath(url: string, pathname: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.origin === baseUrl && parsed.pathname === pathname;
  } catch {
    return false;
  }
}

function createTray(): void {
  const image = nativeImage.createEmpty();
  tray = new Tray(image);
  tray.setToolTip("Lilith");
  tray.setContextMenu(Menu.buildFromTemplate([
    {
      label: "Show HUD",
      click: () => {
        void activateHud();
      }
    },
    {
      label: "Hide HUD",
      click: () => hudWindow?.hide()
    },
    {
      label: "Open Mind Map",
      click: () => {
        openTraceWindow();
      }
    },
    {
      label: "Open Browser",
      click: () => {
        openResearchWindow();
      }
    },
    {
      label: "Open Debug Bench",
      click: () => {
        const fullWindow = new BrowserWindow({
          width: 1320,
          height: 880,
          title: "Lilith",
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            preload: preloadPath,
            sandbox: true
          }
        });
        fullWindow.loadURL(baseUrl);
      }
    },
    {
      label: "Preferences",
      click: () => {
        openSettingsWindow();
      }
    },
    {
      type: "separator"
    },
    {
      label: "Quit",
      click: () => {
        app.quit();
      }
    }
  ]));
}

function createApplicationMenu(): void {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: "Lilith",
      submenu: [
        {
          label: "Preferences...",
          accelerator: "CommandOrControl+,",
          click: () => {
            openSettingsWindow();
          }
        },
        {
          label: "Mind Map",
          accelerator: "CommandOrControl+Shift+T",
          click: () => {
            openTraceWindow();
          }
        },
        {
          label: "Browser",
          accelerator: "CommandOrControl+Shift+B",
          click: () => {
            openResearchWindow();
          }
        },
        {
          type: "separator"
        },
        {
          role: "quit"
        }
      ]
    },
    {
      label: "View",
      submenu: [
        {
          label: "Show HUD",
          accelerator: "CommandOrControl+Shift+Space",
          click: () => {
            void activateHud();
          }
        },
        {
          label: "Reload HUD",
          accelerator: "CommandOrControl+Shift+R",
          click: () => hudWindow?.reload()
        }
      ]
    }
  ]));
}

function openTraceWindow(): void {
  if (traceWindow && !traceWindow.isDestroyed()) {
    traceWindow.show();
    traceWindow.focus();
    return;
  }

  traceWindow = new BrowserWindow({
    width: 920,
    height: 700,
    minWidth: 720,
    minHeight: 540,
    title: "Lilith Mind Map",
    backgroundColor: "#f4f7f3",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: preloadPath,
      sandbox: true
    }
  });

  traceWindow.loadURL(`${baseUrl}/trace.html`);
  traceWindow.once("ready-to-show", () => {
    traceWindow?.show();
    traceWindow?.focus();
  });
  traceWindow.on("closed", () => {
    traceWindow = null;
  });
}

function openResearchWindow(): void {
  if (researchWindow && !researchWindow.isDestroyed()) {
    researchWindow.show();
    researchWindow.focus();
    return;
  }

  researchWindow = new BrowserWindow({
    width: 980,
    height: 760,
    minWidth: 760,
    minHeight: 560,
    title: "Lilith Browser",
    backgroundColor: "#11130d",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: preloadPath,
      sandbox: true
    }
  });

  researchWindow.webContents.setWindowOpenHandler((details) => {
    if (details.url.startsWith("https://")) {
      void shell.openExternal(details.url);
    }
    return { action: "deny" };
  });
  researchWindow.loadURL(`${baseUrl}/research.html`);
  researchWindow.once("ready-to-show", () => {
    researchWindow?.show();
    researchWindow?.focus();
  });
  researchWindow.on("closed", () => {
    researchWindow = null;
  });
}

function openSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 720,
    height: 560,
    minWidth: 620,
    minHeight: 480,
    title: "Lilith Preferences",
    backgroundColor: "#f6f3ed",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: preloadPath,
      sandbox: true
    }
  });

  settingsWindow.loadURL(`${baseUrl}/settings.html`);
  settingsWindow.once("ready-to-show", () => {
    settingsWindow?.show();
    settingsWindow?.focus();
  });
  settingsWindow.on("closed", () => {
    settingsWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle("private-coach:open-settings", () => {
    openSettingsWindow();
  });

  ipcMain.handle("private-coach:open-mind-map", () => {
    openTraceWindow();
  });

  ipcMain.handle("private-coach:open-research", () => {
    openResearchWindow();
  });

  ipcMain.handle("private-coach:get-session-headers", () => ({
    "x-private-coach-token": localServerToken
  }));

  ipcMain.handle("private-coach:ensure-server", async () => {
    await ensureServer();
    return true;
  });

  ipcMain.handle("private-coach:request-microphone-access", async () => {
    if (process.platform !== "darwin") return true;
    return systemPreferences.askForMediaAccess("microphone");
  });

  ipcMain.handle("private-coach:get-openai-key-status", async () => {
    const configPath = localEnvPath();
    try {
      const content = await readFile(configPath, "utf8");
      const savedKey = readOpenAiKeyFromEnv(content);
      return {
        configured: Boolean(savedKey),
        path: configPath
      };
    } catch {
      return {
        configured: openAiKeyPattern.test(process.env.OPENAI_API_KEY?.trim() ?? ""),
        path: configPath
      };
    }
  });

  ipcMain.handle("private-coach:save-openai-key", async (_event, key: string) => {
    const trimmed = key.trim();
    if (!openAiKeyPattern.test(trimmed)) {
      return {
        ok: false,
        error: "Paste a valid OpenAI API key."
      };
    }

    const configPath = localEnvPath();
    await mkdir(dirname(configPath), {
      recursive: true
    });
    await writeFile(configPath, `OPENAI_API_KEY=${trimmed}\n`, {
      encoding: "utf8",
      mode: 0o600
    });
    await chmod(configPath, 0o600).catch(() => undefined);
    process.env.OPENAI_API_KEY = trimmed;
    if (serverProcess && !serverProcess.killed) {
      serverProcess.kill();
      serverProcess = null;
    }
    await ensureServer();
    return {
      ok: true,
      path: configPath
    };
  });

  ipcMain.handle("private-coach:apply-settings", (event, settings: { backgroundImageDataUrl?: string; backgroundImageName?: string; hudOpacity?: number; mindMapDirectory?: string }) => {
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.setBackgroundColor("#00000000");
      void applySettingsToHud(settings);
    }
    [hudWindow, traceWindow].forEach((window) => {
      if (!window || window.isDestroyed() || window.webContents === event.sender) return;
      window.webContents.send("private-coach:settings-updated", settings);
    });
  });

  ipcMain.handle("private-coach:choose-background-image", async () => {
    const result = await showOpenDialog({
      title: "Choose Background Image",
      properties: ["openFile"],
      filters: [
        {
          name: "Images",
          extensions: ["jpg", "jpeg", "png", "webp"]
        }
      ]
    });

    const filePath = result.filePaths[0];
    if (result.canceled || !filePath) return null;

    const meta = await stat(filePath);
    if (meta.size > maxBackgroundImageBytes) {
      const parent = activeDialogParent();
      await (parent
        ? dialog.showMessageBox(parent, {
            type: "warning",
            message: "Choose a smaller background image",
            detail: "Background images are stored locally in app settings for this prototype. Pick an image under 2 MB."
          })
        : dialog.showMessageBox({
            type: "warning",
            message: "Choose a smaller background image",
            detail: "Background images are stored locally in app settings for this prototype. Pick an image under 2 MB."
          }));
      return null;
    }

    const ext = extname(filePath).slice(1).toLowerCase();
    const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "webp" ? "image/webp" : "image/png";
    const bytes = await readFile(filePath);
    return {
      dataUrl: `data:${mime};base64,${bytes.toString("base64")}`,
      name: basename(filePath),
      path: filePath
    };
  });

  ipcMain.handle("private-coach:choose-mind-map-directory", async () => {
    const result = await showOpenDialog({
      title: "Choose Mind Map Save Folder",
      properties: ["openDirectory", "createDirectory"]
    });

    if (result.canceled) return null;
    return result.filePaths[0] ?? null;
  });

  ipcMain.handle("private-coach:save-mind-map", async (_event, payload: MindMapSavePayload) => {
    if (!payload.content) {
      return {
        ok: false,
        error: "Missing mind map content."
      };
    }

    const directory = payload.directory || defaultMindMapDirectory();
    const filenamePrefix = sanitizeFilePrefix(payload.filenamePrefix || "lilith-canvas");
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filePath = join(directory, `${filenamePrefix}-${timestamp}.excalidraw`);
    await mkdir(directory, {
      recursive: true
    });
    await writeFile(filePath, payload.content, "utf8");
    return {
      ok: true,
      path: filePath
    };
  });

  ipcMain.handle("private-coach:append-event-log", async (_event, payload: EventLogPayload) => {
    const filePath = currentEventLogPath();
    await mkdir(dirname(filePath), {
      recursive: true
    });
    const entry = sanitizeEventLogPayload(payload);
    await appendFile(filePath, `${JSON.stringify(entry)}\n`, "utf8");
    return {
      ok: true,
      path: filePath
    };
  });

  ipcMain.handle("private-coach:get-event-log-path", async () => {
    const filePath = currentEventLogPath();
    await mkdir(dirname(filePath), {
      recursive: true
    });
    return {
      directory: dirname(filePath),
      path: filePath
    };
  });

  ipcMain.handle("private-coach:open-event-log-folder", async () => {
    const filePath = currentEventLogPath();
    await mkdir(dirname(filePath), {
      recursive: true
    });
    await shell.openPath(dirname(filePath));
    return {
      directory: dirname(filePath),
      path: filePath
    };
  });

  ipcMain.handle("private-coach:open-external", async (_event, url: string) => {
    if (!url.startsWith("https://")) return;
    await shell.openExternal(url);
  });
}

function localEnvPath(): string {
  return join(userConfigDir || app.getPath("userData"), ".env.local");
}

function currentEventLogPath(): string {
  const date = new Date().toISOString().slice(0, 10);
  return join(userConfigDir || app.getPath("userData"), "logs", `lilith-events-${date}.jsonl`);
}

function defaultMindMapDirectory(): string {
  return join(userConfigDir || app.getPath("userData"), "mind-maps");
}

function sanitizeFilePrefix(value: string): string {
  const sanitized = value
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return sanitized || "lilith-canvas";
}

async function saveSessionMindMapOnQuit(): Promise<void> {
  if (!hudWindow || hudWindow.isDestroyed()) return;
  const result = await Promise.race([
    hudWindow.webContents.executeJavaScript(
      `window.__privateCoachSaveSessionMindMap?.(${JSON.stringify(appSessionStartedAt)})`,
      true
    ) as Promise<MindMapSaveResult | undefined>,
    delay(2500).then(() => ({
      ok: false,
      skipped: true,
      reason: "Timed out waiting for renderer export."
    } satisfies MindMapSaveResult))
  ]);

  if (result?.ok) {
    console.log(`[Lilith mind map] saved session canvas: ${result.path}`);
    return;
  }

  if (result?.skipped) {
    console.log(`[Lilith mind map] session canvas skipped: ${result.reason ?? "No session content."}`);
    return;
  }

  if (result?.error) {
    console.warn(`[Lilith mind map] session canvas failed: ${result.error}`);
  }
}

function sanitizeEventLogPayload(payload: EventLogPayload): EventLogPayload & { loggedAt: string } {
  return {
    captureCategory: sanitizeLogString(payload.captureCategory, 80),
    captureReason: sanitizeLogString(payload.captureReason, 160),
    createdAt: sanitizeLogString(payload.createdAt, 80),
    id: sanitizeLogString(payload.id, 120),
    keywords: Array.isArray(payload.keywords) ? payload.keywords.map((word) => sanitizeLogString(word, 80)).filter(Boolean).slice(0, 12) : [],
    loggedAt: new Date().toISOString(),
    mode: sanitizeLogString(payload.mode, 80),
    parentId: sanitizeLogString(payload.parentId, 120),
    prompt: sanitizeLogString(payload.prompt, 30_000),
    source: sanitizeLogString(payload.source, 80),
    speaker: sanitizeLogString(payload.speaker, 80),
    text: sanitizeLogString(payload.text, 30_000),
    topic: sanitizeLogString(payload.topic, 80),
    turnId: sanitizeLogString(payload.turnId, 120)
  };
}

function sanitizeLogString(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function readOpenAiKeyFromEnv(content: string): string {
  const line = content.split(/\r?\n/).find((entry) => /^\s*OPENAI_API_KEY\s*=/.test(entry));
  if (!line) return "";
  const value = line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
  return openAiKeyPattern.test(value) ? value : "";
}

async function applySettingsToHud(settings: { backgroundImageDataUrl?: string; backgroundImageName?: string; hudOpacity?: number; mindMapDirectory?: string }): Promise<void> {
  if (!hudWindow || hudWindow.isDestroyed()) return;
  const script = `
    (() => {
      const settings = ${JSON.stringify(settings)};
      const opacity = Number.isFinite(settings.hudOpacity) ? Math.max(0.02, Math.min(1, settings.hudOpacity)) : 0.76;
      document.documentElement.style.setProperty("--hud-card-opacity", String(opacity));
      document.documentElement.style.setProperty("--timer-card-bg-image", settings.backgroundImageDataUrl ? "url(" + JSON.stringify(settings.backgroundImageDataUrl) + ")" : "none");
      document.body.dataset.hasBackground = String(Boolean(settings.backgroundImageDataUrl));
      localStorage.setItem("private-coach:settings", JSON.stringify({
        backgroundImageDataUrl: settings.backgroundImageDataUrl || "",
        backgroundImageName: settings.backgroundImageName || "",
        hudOpacity: opacity,
        mindMapDirectory: settings.mindMapDirectory || ""
      }));
    })();
  `;
  await hudWindow.webContents.executeJavaScript(script).catch(() => undefined);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function activeDialogParent(): BrowserWindow | null {
  if (settingsWindow && !settingsWindow.isDestroyed()) return settingsWindow;
  if (hudWindow && !hudWindow.isDestroyed()) return hudWindow;
  return null;
}

async function showOpenDialog(options: OpenDialogOptions): Promise<OpenDialogReturnValue> {
  const parent = activeDialogParent();
  return parent ? dialog.showOpenDialog(parent, options) : dialog.showOpenDialog(options);
}

function toggleHud(): void {
  if (!hudWindow || hudWindow.isDestroyed()) {
    void activateHud();
    return;
  }
  if (hudWindow.isVisible()) {
    hudWindow.hide();
    return;
  }

  hudWindow.show();
  hudWindow.focus();
}

async function activateHud(): Promise<void> {
  if (!app.isReady()) return;

  await ensureServer().catch((error) => {
    console.error("[Lilith] server activation failed", error);
  });

  if (!hudWindow || hudWindow.isDestroyed()) {
    createHudWindow();
  }

  if (!hudWindow || hudWindow.isDestroyed()) return;
  if (hudWindow.isMinimized()) hudWindow.restore();
  const bounds = hudWindow.getBounds();
  if (bounds.width < 340 || bounds.height < 188) {
    hudWindow.setSize(400, 214);
  }
  hudWindow.show();
  hudWindow.focus();
}

function registerWisprShortcut(accelerator: string): void {
  globalShortcut.register(accelerator, () => {
    dispatchHudEvent("private-coach:wisp-toggle");
  });
}

function dispatchHudEvent(name: string): void {
  const script = `window.dispatchEvent(new CustomEvent(${JSON.stringify(name)}));`;
  hudWindow?.webContents.executeJavaScript(script).catch(() => undefined);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
