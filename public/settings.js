const settingsKey = "private-coach:settings";
const maxBackgroundImageBytes = 2 * 1024 * 1024;
const acceptedBackgroundImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const defaultSettings = {
    backgroundImageDataUrl: "",
    backgroundImageName: "",
    hudOpacity: 0.76,
    mindMapDirectory: ""
};
let settings = loadSettings();
const opacity = document.querySelector("[data-setting='hudOpacity']");
const opacityValue = document.querySelector("[data-opacity-value]");
const backgroundName = document.querySelector("[data-background-name]");
const backgroundFile = document.querySelector("[data-background-file]");
const openaiKey = document.querySelector("[data-openai-key]");
const openaiKeyStatus = document.querySelector("[data-openai-key-status]");
const mindMapDirectory = document.querySelector("[data-mind-map-directory]");
const pickBackground = document.querySelector("[data-pick-background]");
const clearBackground = document.querySelector("[data-clear-background]");
const pickMindMapDirectory = document.querySelector("[data-pick-mind-map-directory]");
const saveOpenAIKey = document.querySelector("[data-save-openai-key]");
const openResearch = document.querySelector("[data-open-research]");
const openTwitter = document.querySelector("[data-open-twitter]");
const tabs = Array.from(document.querySelectorAll("[data-settings-tab]"));
const panels = Array.from(document.querySelectorAll("[data-settings-panel]"));
hydrate();
apply();
void refreshOpenAIKeyStatus();
tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
        const target = tab.dataset.settingsTab;
        tabs.forEach((item) => {
            item.dataset.active = String(item === tab);
        });
        panels.forEach((panel) => {
            panel.hidden = panel.dataset.settingsPanel !== target;
        });
    });
});
opacity?.addEventListener("input", syncOpacityFromControl);
opacity?.addEventListener("change", syncOpacityFromControl);
function syncOpacityFromControl() {
    if (!opacity)
        return;
    settings.hudOpacity = clampNumber(Number(opacity.value), 0.02, 1);
    save();
}
pickBackground?.addEventListener("click", async () => {
    if (backgroundFile) {
        backgroundFile.click();
        return;
    }
    const picked = await window.privateCoach?.chooseBackgroundImage();
    if (!picked)
        return;
    settings.backgroundImageDataUrl = picked.dataUrl;
    settings.backgroundImageName = picked.name;
    save();
});
backgroundFile?.addEventListener("change", async () => {
    const file = backgroundFile.files?.[0];
    backgroundFile.value = "";
    if (!file)
        return;
    if (!acceptedBackgroundImageTypes.has(file.type)) {
        setBackgroundStatus("Choose a PNG, JPG, or WebP image.");
        return;
    }
    if (file.size > maxBackgroundImageBytes) {
        setBackgroundStatus("Image is too large. Pick one under 2 MB.");
        return;
    }
    try {
        settings.backgroundImageDataUrl = await readAsDataUrl(file);
        settings.backgroundImageName = file.name;
        save();
    }
    catch {
        setBackgroundStatus("Could not read that image. Try another file.");
    }
});
clearBackground?.addEventListener("click", () => {
    settings.backgroundImageDataUrl = "";
    settings.backgroundImageName = "";
    save();
});
pickMindMapDirectory?.addEventListener("click", async () => {
    const directory = await window.privateCoach?.chooseMindMapDirectory();
    if (!directory)
        return;
    settings.mindMapDirectory = directory;
    save();
});
saveOpenAIKey?.addEventListener("click", async () => {
    const key = openaiKey?.value.trim() ?? "";
    if (!key) {
        setOpenAIKeyStatus("Paste your OpenAI API key first.");
        return;
    }
    saveOpenAIKey.disabled = true;
    setOpenAIKeyStatus("Saving locally...");
    const result = await window.privateCoach?.saveOpenAIKey(key).catch((error) => ({
        ok: false,
        error: error instanceof Error ? error.message : "Could not save key."
    }));
    saveOpenAIKey.disabled = false;
    if (result?.ok) {
        if (openaiKey)
            openaiKey.value = "";
        setOpenAIKeyStatus("Key saved locally. Realtime is ready.");
        if (openaiKeyStatus && result.path)
            openaiKeyStatus.title = result.path;
        return;
    }
    setOpenAIKeyStatus(result?.error ?? "Could not save key.");
});
openTwitter?.addEventListener("click", () => {
    void window.privateCoach?.openExternal("https://x.com/albicodes");
});
openResearch?.addEventListener("click", () => {
    void window.privateCoach?.openResearch();
});
function hydrate() {
    if (opacity)
        opacity.value = String(settings.hudOpacity);
    if (opacityValue)
        opacityValue.textContent = `${Math.round(settings.hudOpacity * 100)}%`;
    if (backgroundName)
        backgroundName.textContent = settings.backgroundImageName || "No image selected";
    if (mindMapDirectory)
        mindMapDirectory.textContent = settings.mindMapDirectory || "No folder selected";
}
function apply() {
    void window.privateCoach?.applySettings(settings);
}
function save() {
    try {
        localStorage.setItem(settingsKey, JSON.stringify(settings));
        hydrate();
        apply();
    }
    catch {
        settings.backgroundImageDataUrl = "";
        settings.backgroundImageName = "";
        hydrate();
        apply();
        setBackgroundStatus("Image was too large for local settings. Pick an image under 2 MB.");
    }
}
function loadSettings() {
    try {
        const raw = localStorage.getItem(settingsKey);
        return raw ? { ...defaultSettings, ...JSON.parse(raw) } : defaultSettings;
    }
    catch {
        return defaultSettings;
    }
}
function clampNumber(value, min, max) {
    if (!Number.isFinite(value))
        return min;
    return Math.max(min, Math.min(max, value));
}
function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => {
            typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Missing file data."));
        });
        reader.addEventListener("error", () => reject(reader.error ?? new Error("File read failed.")));
        reader.readAsDataURL(file);
    });
}
function setBackgroundStatus(message) {
    if (backgroundName)
        backgroundName.textContent = message;
}
async function refreshOpenAIKeyStatus() {
    const status = await window.privateCoach?.getOpenAIKeyStatus().catch(() => null);
    if (!status) {
        setOpenAIKeyStatus("Key status unavailable in this browser window.");
        return;
    }
    if (openaiKeyStatus)
        openaiKeyStatus.title = status.path;
    setOpenAIKeyStatus(status.configured
        ? "Key saved locally. Realtime is ready."
        : "No local key yet. Paste one to start voice.");
}
function setOpenAIKeyStatus(message) {
    if (openaiKeyStatus)
        openaiKeyStatus.textContent = message;
}
export {};
