import type { IpcRendererEvent } from "electron";

const { contextBridge, ipcRenderer } = require("electron") as typeof import("electron");

type AppSettings = {
  backgroundImageDataUrl?: string;
  backgroundImageName?: string;
  hudOpacity?: number;
  mindMapDirectory?: string;
};

contextBridge.exposeInMainWorld("privateCoach", {
  appendEventLog: (payload: Record<string, unknown>) => ipcRenderer.invoke("private-coach:append-event-log", payload) as Promise<{ ok: boolean; path?: string }>,
  applySettings: (settings: AppSettings) => ipcRenderer.invoke("private-coach:apply-settings", settings),
  chooseBackgroundImage: () => ipcRenderer.invoke("private-coach:choose-background-image") as Promise<{ dataUrl: string; name: string; path: string } | null>,
  chooseMindMapDirectory: () => ipcRenderer.invoke("private-coach:choose-mind-map-directory") as Promise<string | null>,
  ensureServer: () => ipcRenderer.invoke("private-coach:ensure-server") as Promise<boolean>,
  getEventLogPath: () => ipcRenderer.invoke("private-coach:get-event-log-path") as Promise<{ directory: string; path: string }>,
  getOpenAIKeyStatus: () => ipcRenderer.invoke("private-coach:get-openai-key-status") as Promise<{ configured: boolean; path: string }>,
  getSessionHeaders: () => ipcRenderer.invoke("private-coach:get-session-headers") as Promise<Record<string, string>>,
  onSettingsUpdated: (callback: (settings: AppSettings) => void) => {
    const listener = (_event: IpcRendererEvent, settings: AppSettings) => callback(settings);
    ipcRenderer.on("private-coach:settings-updated", listener);
    return () => {
      ipcRenderer.removeListener("private-coach:settings-updated", listener);
    };
  },
  openExternal: (url: string) => ipcRenderer.invoke("private-coach:open-external", url),
  openEventLogFolder: () => ipcRenderer.invoke("private-coach:open-event-log-folder") as Promise<{ directory: string; path: string }>,
  openMindMap: () => ipcRenderer.invoke("private-coach:open-mind-map"),
  openResearch: () => ipcRenderer.invoke("private-coach:open-research"),
  openSettings: () => ipcRenderer.invoke("private-coach:open-settings"),
  requestMicrophoneAccess: () => ipcRenderer.invoke("private-coach:request-microphone-access") as Promise<boolean>,
  saveMindMap: (payload: { content: string; directory?: string; filenamePrefix?: string }) => ipcRenderer.invoke("private-coach:save-mind-map", payload) as Promise<{ error?: string; ok: boolean; path?: string; reason?: string; skipped?: boolean }>,
  saveOpenAIKey: (key: string) => ipcRenderer.invoke("private-coach:save-openai-key", key) as Promise<{ error?: string; ok: boolean; path?: string }>
});
