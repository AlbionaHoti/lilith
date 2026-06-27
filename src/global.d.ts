export {};

declare global {
  interface Window {
    privateCoach?: {
      appendEventLog: (payload: Record<string, unknown>) => Promise<{ ok: boolean; path?: string }>;
      applySettings: (settings: { backgroundImageDataUrl?: string; backgroundImageName?: string; hudOpacity?: number; mindMapDirectory?: string }) => Promise<void>;
      chooseBackgroundImage: () => Promise<{ dataUrl: string; name: string; path: string } | null>;
      chooseMindMapDirectory: () => Promise<string | null>;
      ensureServer: () => Promise<boolean>;
      getEventLogPath: () => Promise<{ directory: string; path: string }>;
      getOpenAIKeyStatus: () => Promise<{ configured: boolean; path: string }>;
      getSessionHeaders: () => Promise<Record<string, string>>;
      onSettingsUpdated: (callback: (settings: { backgroundImageDataUrl?: string; backgroundImageName?: string; hudOpacity?: number; mindMapDirectory?: string }) => void) => () => void;
      openExternal: (url: string) => Promise<void>;
      openEventLogFolder: () => Promise<{ directory: string; path: string }>;
      openMindMap: () => Promise<void>;
      openResearch: () => Promise<void>;
      openSettings: () => Promise<void>;
      requestMicrophoneAccess: () => Promise<boolean>;
      saveMindMap: (payload: { content: string; directory?: string; filenamePrefix?: string }) => Promise<{ error?: string; ok: boolean; path?: string; reason?: string; skipped?: boolean }>;
      saveOpenAIKey: (key: string) => Promise<{ error?: string; ok: boolean; path?: string }>;
    };
  }
}
