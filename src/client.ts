type RealtimeEvent = {
  type?: string;
  response?: {
    output?: Array<{
      content?: Array<{
        transcript?: string;
        text?: string;
      }>;
    }>;
  };
  item?: {
    content?: Array<{
      transcript?: string;
      text?: string;
    }>;
  };
  transcript?: string;
  error?: {
    message?: string;
  };
};

type CoachMode = "listen" | "sharpen" | "challenge" | "story" | "revenue";
type CardKind =
  | "claim"
  | "counter"
  | "elocute"
  | "hook"
  | "metaphor"
  | "project"
  | "proof"
  | "revenue"
  | "source"
  | "story";

type CoachCard = {
  id: string;
  body: string;
  createdAt: string;
  kind: CardKind;
  source: string;
  title: string;
};

type CoachMemory = {
  beliefs: string[];
  projects: string[];
  quarterGoal: string;
  style: string;
};

type AppSettings = {
  backgroundImageDataUrl: string;
  backgroundImageName: string;
  hudOpacity: number;
  mindMapDirectory: string;
};

type ThoughtSpeaker = "coach" | "human";
type CaptureCategory = "command" | "decision" | "feedback" | "idea" | "insight" | "pitch" | "prompt" | "question" | "task";

type CaptureSignal = {
  capture: boolean;
  category?: CaptureCategory;
  reason: string;
};

type ThoughtTraceEvent = {
  captureCategory?: CaptureCategory;
  captureReason?: string;
  id: string;
  createdAt: string;
  keywords?: string[];
  mode: CoachMode;
  parentId?: string;
  prompt?: string;
  speaker: ThoughtSpeaker;
  source: "agent-card" | "assistant-voice" | "focus" | "typed" | "voice" | "web-search" | "wispr-shield";
  text: string;
  topic: "coach-note" | "planning" | "problem" | "raw-thought";
  turnId?: string;
};

type WebSearchResult = {
  title: string;
  url: string;
  snippet: string;
};

type WebReadPage = {
  title: string;
  url: string;
  excerpt: string;
};

type WebIntent =
  | { kind: "read"; url: string }
  | { kind: "search"; query: string };

type MindMapSaveResult = {
  error?: string;
  ok: boolean;
  path?: string;
  reason?: string;
  skipped?: boolean;
};

type SessionState = {
  assistantStream: MediaStream | null;
  audioContext: AudioContext | null;
  displayStream: MediaStream | null;
  dc: RTCDataChannel | null;
  micStream: MediaStream | null;
  outboundStream: MediaStream | null;
  pc: RTCPeerConnection | null;
  startedAt: number | null;
};

type VoiceSessionLock = {
  id: string;
  updatedAt: number;
};

type HealthPayload = {
  hasOpenAIKey?: boolean;
  ok?: boolean;
  tokenOk?: boolean;
};

type FocusTimerType = "brainstorm" | "creative" | "custom" | "deep" | "planning" | "pomodoro" | "review" | "sprint";
type FocusClarity = "clear" | "unclear";

type FocusState = {
  blockedReason: string;
  clarity: FocusClarity;
  durationMs: number;
  remainingMs: number;
  running: boolean;
  startedAt: number | null;
  task: string;
  timerType: FocusTimerType;
};

type FocusPlan = {
  blockedReason: string;
  clarity: FocusClarity;
  durationMs: number;
  task: string;
  timerType: FocusTimerType;
};

type RoomReminderTone = "blocked" | "contract" | "complete" | "drift";

type TaskContract = {
  currentTask: string;
  doneWhen: string;
  goal: string;
  lastTask: string;
  nextMove: string;
  timerType: FocusTimerType;
  tone: RoomReminderTone;
  updatedAt: string;
};

type TraceEventOptions = Pick<ThoughtTraceEvent, "parentId" | "prompt" | "turnId"> & {
  captureCategory?: CaptureCategory;
  captureReason?: string;
};

const defaultMemory: CoachMemory = {
  beliefs: [
    "I want public output to make me sharper, not just louder.",
    "Strong ideas should connect to projects, revenue, or craft.",
    "No vague inspiration. Turn raw reactions into arguments."
  ],
  projects: ["Elocute", "Inspomic", "Lilith"],
  quarterGoal: "$2M-$3M revenue this quarter",
  style: "Lilith: provocative, adversarial, strategic founder friend, investor brain, ruthless editor"
};

const state: SessionState = {
  assistantStream: null,
  audioContext: null,
  displayStream: null,
  dc: null,
  micStream: null,
  outboundStream: null,
  pc: null,
  startedAt: null
};

const surface = document.body.dataset.surface ?? "full";
const isHudMode = surface === "hud";
const sessionLockKey = "private-coach-active-session";
const persistedEventLogIdsKey = "private-coach:persisted-event-log-ids";
const settingsKey = "private-coach:settings";
const taskContractKey = "private-coach:task-contract";
const sessionId = crypto.randomUUID();
const focusTimerProfiles: Record<FocusTimerType, { durationMs: number; label: string }> = {
  brainstorm: {
    durationMs: 7 * 60 * 1000,
    label: "Brainstorm"
  },
  planning: {
    durationMs: 5 * 60 * 1000,
    label: "Priorities"
  },
  sprint: {
    durationMs: 15 * 60 * 1000,
    label: "Sprint"
  },
  pomodoro: {
    durationMs: 25 * 60 * 1000,
    label: "Pomodoro"
  },
  creative: {
    durationMs: 30 * 60 * 1000,
    label: "Creative"
  },
  deep: {
    durationMs: 45 * 60 * 1000,
    label: "Deep work"
  },
  review: {
    durationMs: 12 * 60 * 1000,
    label: "Review"
  },
  custom: {
    durationMs: 25 * 60 * 1000,
    label: "Custom"
  }
};
const timerCycleOrder: FocusTimerType[] = ["brainstorm", "review", "sprint", "pomodoro", "creative", "deep"];
const defaultFocusTimerType: FocusTimerType = "pomodoro";
const focusDurationMs = focusTimerProfiles[defaultFocusTimerType].durationMs;
const defaultSettings: AppSettings = {
  backgroundImageDataUrl: "",
  backgroundImageName: "",
  hudOpacity: 0.76,
  mindMapDirectory: ""
};
let cards: CoachCard[] = loadCards();
let traceEvents: ThoughtTraceEvent[] = loadTraceEvents();
let persistedEventLogIds = loadPersistedEventLogIds();
let focusState: FocusState = loadFocusState();
let taskContract: TaskContract = loadTaskContract();
let appSettings: AppSettings = loadAppSettings();
let memory: CoachMemory = loadMemory();
let activeMode: CoachMode = "sharpen";
let interruptEnabled = true;
let isStartingSession = false;
let lockTimer: number | null = null;
let focusTimer: number | null = null;
let wisprShieldActive = false;
let assistantAudioActive = false;
let firstSpeechPlanningStarted = false;
let sessionGeneration = 0;
let sessionAbortController: AbortController | null = null;
let pendingRealtimePrompt = "";
let pendingVoicePromptEventId = "";
let pendingVoiceTurnId = "";
let lastUserTranscript = "";
let lastAssistantTranscript = "";
let responseWatchdog: number | null = null;

const els = {
  start: document.querySelector<HTMLButtonElement>("[data-start]"),
  stop: document.querySelector<HTMLButtonElement>("[data-stop]"),
  status: document.querySelector<HTMLElement>("[data-status]"),
  statusDot: document.querySelector<HTMLElement>("[data-status-dot]"),
  modeButtons: Array.from(document.querySelectorAll<HTMLButtonElement>("[data-mode]")),
  interrupt: document.querySelector<HTMLInputElement>("[data-interrupt]"),
  laptopAudio: document.querySelector<HTMLInputElement>("[data-laptop-audio]"),
  soundscape: document.querySelector<HTMLElement>("[data-soundscape]"),
  source: document.querySelector<HTMLTextAreaElement>("[data-source]"),
  thought: document.querySelector<HTMLTextAreaElement>("[data-thought]"),
  submit: document.querySelector<HTMLButtonElement>("[data-submit]"),
  cardGrid: document.querySelector<HTMLElement>("[data-cards]"),
  focusToggle: document.querySelector<HTMLButtonElement>("[data-focus-toggle]"),
  focusReset: document.querySelector<HTMLButtonElement>("[data-focus-reset]"),
  focusTime: document.querySelector<HTMLElement>("[data-focus-time]"),
  focusLabel: document.querySelector<HTMLElement>("[data-focus-label]"),
  focusTaskLabel: document.querySelector<HTMLElement>("[data-focus-task-label]"),
  focusProgress: document.querySelector<HTMLElement>("[data-focus-progress]"),
  timerCycle: document.querySelector<HTMLButtonElement>("[data-timer-cycle]"),
  openSettings: document.querySelector<HTMLButtonElement>("[data-open-settings]"),
  log: document.querySelector<HTMLElement>("[data-log]"),
  export: document.querySelector<HTMLButtonElement>("[data-export]"),
  exportMap: document.querySelector<HTMLButtonElement>("[data-export-map]"),
  clear: document.querySelector<HTMLButtonElement>("[data-clear]"),
  quarterGoal: document.querySelector<HTMLInputElement>("[data-quarter-goal]"),
  projects: document.querySelector<HTMLTextAreaElement>("[data-projects]"),
  beliefs: document.querySelector<HTMLTextAreaElement>("[data-beliefs]"),
  remoteAudio: document.querySelector<HTMLAudioElement>("[data-remote-audio]"),
  webQuery: document.querySelector<HTMLInputElement | HTMLTextAreaElement>("[data-web-query]"),
  webResults: document.querySelector<HTMLElement>("[data-web-results]"),
  webSearch: document.querySelector<HTMLButtonElement>("[data-web-search]"),
  webStatus: document.querySelector<HTMLElement>("[data-web-status]")
};

hydrateMemoryForm();
renderCards();
renderFocusTimer();
renderRoomReminder();
applyAppSettings();
flushTraceEventsToDisk();
setStatus("idle", isHudMode ? "Standby" : "Ready");
appendLog("system", isHudMode ? "Lilith ready. Raw intake stays hidden." : "Lilith is ready. Use text immediately, or start voice when you want the room in your ear.");
updateSoundscapeLabel();

els.modeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeMode = button.dataset.mode as CoachMode;
    renderModeButtons();
    appendLog("system", `Mode switched to ${activeMode}.`);
  });
});

els.interrupt?.addEventListener("change", () => {
  interruptEnabled = Boolean(els.interrupt?.checked);
  appendLog("system", interruptEnabled ? "Interrupts armed." : "Listen-only restraint enabled.");
});

els.laptopAudio?.addEventListener("change", () => {
  updateSoundscapeLabel();
  appendLog("system", els.laptopAudio?.checked ? "System audio capture will be requested on next start." : "System audio capture disabled.");
});

els.start?.addEventListener("click", () => {
  void startSession();
});

els.stop?.addEventListener("click", stopSession);
els.focusToggle?.addEventListener("click", toggleFocusTimer);
els.focusReset?.addEventListener("click", resetFocusTimer);
els.timerCycle?.addEventListener("click", cycleTimerLength);
els.openSettings?.addEventListener("click", () => {
  void window.privateCoach?.openSettings();
});
document.querySelector("[data-open-settings-menu]")?.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  void window.privateCoach?.openSettings();
});
window.addEventListener("beforeunload", stopSession);
window.addEventListener("pagehide", stopSession);
window.addEventListener("storage", (event) => {
  if (event.key !== settingsKey) return;
  appSettings = loadAppSettings();
  applyAppSettings();
});
window.privateCoach?.onSettingsUpdated((settings) => {
  appSettings = { ...appSettings, ...settings };
  localStorage.setItem(settingsKey, JSON.stringify(appSettings));
  applyAppSettings();
});
window.addEventListener("private-coach:wisp-toggle", () => {
  setWisprShield(!wisprShieldActive);
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Fn" || event.key === "F19") {
    setWisprShield(true);
  }
});
window.addEventListener("keyup", (event) => {
  if (event.key === "Fn" || event.key === "F19") {
    setWisprShield(false);
  }
});

function toggleFocusTimer(): void {
  if (focusState.running) {
    pauseFocusTimer();
    return;
  }
  startFocusTimer("manual");
}

function startFocusTimer(trigger: "manual" | "voice"): boolean {
  const plan = trigger === "manual" && focusState.clarity !== "clear"
    ? plainTimerPlan()
    : focusState.clarity === "clear" && focusState.task
    ? {
        blockedReason: "",
        clarity: "clear" as const,
        durationMs: focusState.durationMs,
        task: focusState.task,
        timerType: focusState.timerType
      }
    : inferFocusPlanFromHistory(trigger);

  if (plan.clarity !== "clear") {
    focusState = {
      ...focusState,
      blockedReason: plan.blockedReason,
      clarity: "unclear",
      running: false,
      startedAt: null,
      task: "",
      timerType: plan.timerType
    };
    saveFocusState();
    rememberBlockedContract(plan.blockedReason, plan.timerType);
    renderFocusTimer();
    appendTraceEvent("coach", "focus", `Timer held: ${plan.blockedReason}`, "coach-note");
    appendLog("system", trigger === "voice" ? "Timer held until the task is clear." : "Timer held.");
    return false;
  }

  focusState = {
    ...focusState,
    blockedReason: "",
    clarity: "clear",
    durationMs: plan.durationMs,
    remainingMs: plan.durationMs,
    running: true,
    startedAt: Date.now(),
    task: plan.task,
    timerType: plan.timerType
  };
  appendTraceEvent("human", "focus", `${timerLabelForPlan(plan)} started${plan.task ? `: ${plan.task}` : "."}`, "raw-thought");
  rememberTaskContract(plan, "contract");
  saveFocusState();
  renderFocusTimer();
  runFocusTicker();
  return true;
}

function syncConversationFocus(text: string, signal: CaptureSignal, parentId?: string, turnId?: string): void {
  const plan = inferConversationFocusPlan(text, signal);

  if (focusState.running) {
    updateRunningConversationFocus(plan, parentId, turnId);
    return;
  }

  if (focusState.clarity === "clear" && focusState.task) {
    startFocusTimer("voice");
    updateRunningConversationFocus(plan, parentId, turnId);
    return;
  }

  if (plan.clarity === "clear" && plan.task) {
    startConversationTimer(plan, parentId, turnId);
    return;
  }

  startPriorityPlanningTimer(parentId, turnId, text);
}

function startConversationTimer(plan: FocusPlan, parentId?: string, turnId?: string): void {
  firstSpeechPlanningStarted = true;
  focusState = {
    blockedReason: "",
    clarity: "clear",
    durationMs: plan.durationMs,
    remainingMs: plan.durationMs,
    running: true,
    startedAt: Date.now(),
    task: plan.task,
    timerType: plan.timerType
  };
  rememberTaskContract(plan, "contract");
  appendTraceEvent("coach", "focus", `Session timer started: ${timerLabelForPlan(plan)}. Goal: ${goalForTask(plan.task)}`, "planning", {
    parentId,
    turnId
  });
  saveFocusState();
  renderFocusTimer();
  runFocusTicker();
}

function updateRunningConversationFocus(plan: FocusPlan, parentId?: string, turnId?: string): void {
  if (plan.clarity !== "clear" || !plan.task) return;
  const task = cleanText(plan.task);
  const previousTask = cleanText(taskContract.currentTask || focusState.task);
  updateFocusRemaining();
  focusState = {
    ...focusState,
    blockedReason: "",
    clarity: "clear",
    task
  };
  rememberTaskContract({
    ...plan,
    durationMs: focusState.durationMs,
    timerType: focusState.timerType
  }, previousTask && previousTask !== task ? "contract" : taskContract.tone);
  saveFocusState();
  renderFocusTimer();

  if (previousTask && previousTask === task) return;
  appendTraceEvent("coach", "focus", `Session focus updated: ${task}. Goal: ${goalForTask(task)}`, "planning", {
    parentId,
    turnId
  });
}

function inferConversationFocusPlan(text: string, signal: CaptureSignal): FocusPlan {
  const focusPlan = inferFocusPlan(text);
  if (focusPlan.clarity === "clear" && focusPlan.task) return focusPlan;

  const task = taskForSignal(text, signal.category);
  if (!task) return focusPlan;
  const timerType = timerTypeForSignal(text, signal.category);
  return {
    blockedReason: "",
    clarity: "clear",
    durationMs: focusTimerProfiles[timerType].durationMs,
    task,
    timerType
  };
}

function taskForSignal(text: string, category?: CaptureCategory): string {
  const cleaned = shortenFocusTask(text);
  if (!cleaned) return "";
  if (category === "question") return shortenFocusTask(`Answer: ${cleaned}`);
  if (category === "feedback") return shortenFocusTask(`Process feedback: ${cleaned}`);
  if (category === "idea" || category === "insight") return shortenFocusTask(`Shape idea: ${cleaned}`);
  if (category === "pitch") return shortenFocusTask(`Sharpen pitch: ${cleaned}`);
  if (category === "decision") return shortenFocusTask(`Lock decision: ${cleaned}`);
  return cleaned;
}

function timerTypeForSignal(text: string, category?: CaptureCategory): FocusTimerType {
  if (category === "decision" || category === "idea") return "brainstorm";
  if (category === "feedback" || category === "question") return "review";
  if (category === "pitch") return "creative";
  return inferTimerType(text);
}

function startPriorityPlanningTimer(parentId?: string, turnId?: string, seedText = ""): boolean {
  if (firstSpeechPlanningStarted) return false;
  firstSpeechPlanningStarted = true;
  if (focusState.running) return false;

  const seedTask = seedText ? taskForSignal(seedText, "prompt") : "";
  const durationMs = focusTimerProfiles.planning.durationMs;
  focusState = {
    blockedReason: "",
    clarity: "clear",
    durationMs,
    remainingMs: durationMs,
    running: true,
    startedAt: Date.now(),
    task: seedTask || "Walk through priorities and choose a 7, 12, 15, 25, 30, or 45 minute focus block.",
    timerType: "planning"
  };
  taskContract = {
    currentTask: focusState.task,
    doneWhen: "A single priority, artifact, done condition, and timebox are chosen.",
    goal: seedTask ? goalForTask(seedTask) : "Choose the priority, artifact, done condition, and timebox.",
    lastTask: taskContract.currentTask || taskContract.lastTask,
    nextMove: "Name the priorities, pick one, define the artifact, then choose the focus length.",
    timerType: "planning",
    tone: "contract",
    updatedAt: new Date().toISOString()
  };
  saveTaskContract();
  saveFocusState();
  appendTraceEvent("coach", "focus", "Priority planning timer started. Lilith has 5 minutes to turn the first messy thought into one artifact, one done condition, and one focus length.", "planning", {
    parentId,
    turnId
  });
  renderFocusTimer();
  runFocusTicker();
  void window.privateCoach?.openMindMap?.();
  return true;
}

function pauseFocusTimer(): void {
  updateFocusRemaining();
  focusState = {
    ...focusState,
    running: false,
    startedAt: null
  };
  saveFocusState();
  renderFocusTimer();
  stopFocusTicker();
}

function resetFocusTimer(): void {
  const durationMs = durationForReset();
  focusState = {
    blockedReason: "",
    clarity: focusState.task ? "clear" : "unclear",
    durationMs,
    remainingMs: durationMs,
    running: false,
    startedAt: null,
    task: focusState.task,
    timerType: focusState.timerType
  };
  saveFocusState();
  renderFocusTimer();
  stopFocusTicker();
}

function cycleTimerLength(): void {
  updateFocusRemaining();
  const currentIndex = timerCycleOrder.indexOf(focusState.timerType);
  const nextType = timerCycleOrder[(currentIndex + 1 + timerCycleOrder.length) % timerCycleOrder.length] ?? defaultFocusTimerType;
  const durationMs = focusTimerProfiles[nextType].durationMs;
  focusState = {
    ...focusState,
    blockedReason: "",
    durationMs,
    remainingMs: durationMs,
    running: false,
    startedAt: null,
    timerType: nextType
  };
  saveFocusState();
  renderFocusTimer();
  stopFocusTicker();
}

function runFocusTicker(): void {
  if (focusTimer) window.clearInterval(focusTimer);
  focusTimer = window.setInterval(() => {
    updateFocusRemaining();
    if (focusState.remainingMs <= 0) {
      focusState = {
        ...focusState,
        durationMs: durationForReset(),
        remainingMs: durationForReset(),
        running: false,
        startedAt: null,
        task: focusState.task
      };
      appendTraceEvent("coach", "focus", "Focus block complete. Capture the one output before opening another loop.", "coach-note");
      markTaskContractComplete();
      saveFocusState();
      renderFocusTimer();
      stopFocusTicker();
      return;
    }
    saveFocusState();
    renderFocusTimer();
  }, 1000);
}

function stopFocusTicker(): void {
  if (!focusTimer) return;
  window.clearInterval(focusTimer);
  focusTimer = null;
}

function updateFocusRemaining(): void {
  if (!focusState.running || !focusState.startedAt) return;
  const elapsed = Date.now() - focusState.startedAt;
  focusState = {
    ...focusState,
    remainingMs: Math.max(0, focusState.remainingMs - elapsed),
    startedAt: Date.now()
  };
}

function currentFocusRemaining(): number {
  if (!focusState.running || !focusState.startedAt) return focusState.remainingMs;
  return Math.max(0, focusState.remainingMs - (Date.now() - focusState.startedAt));
}

function renderFocusTimer(): void {
  if (!els.focusTime) return;
  const remaining = focusState.running ? currentFocusRemaining() : focusState.remainingMs;
  els.focusTime.textContent = formatDuration(remaining);
  if (els.focusToggle) {
    const task = focusState.task || taskContract.currentTask;
    const goal = taskContract.goal ? ` Goal: ${taskContract.goal}` : "";
    els.focusToggle.dataset.active = String(focusState.running);
    els.focusToggle.dataset.clarity = focusState.clarity;
    els.focusToggle.dataset.timerType = focusState.timerType;
    els.focusToggle.title = focusState.running
      ? `Pause ${focusTimerProfiles[focusState.timerType].label}${task ? `: ${task}.` : "."}${goal}`
      : focusState.clarity === "clear"
        ? `Start ${focusTimerProfiles[focusState.timerType].label}: ${task}${goal}`
        : `Start ${focusTimerProfiles[focusState.timerType].label} timer.`;
    els.focusToggle.setAttribute("aria-label", els.focusToggle.title);
  }
  if (els.timerCycle) {
    els.timerCycle.disabled = focusState.running;
    els.timerCycle.title = `Change timer length. Current: ${focusTimerProfiles[focusState.timerType].label}`;
    els.timerCycle.setAttribute("aria-label", els.timerCycle.title);
  }
  if (els.focusLabel) {
    els.focusLabel.textContent = focusState.running ? "Locked" : "Focus";
  }
  if (els.focusTaskLabel) {
    els.focusTaskLabel.textContent = focusState.task || "Say the task aloud, then press Focus.";
  }
  if (els.focusProgress) {
    const used = 1 - remaining / focusState.durationMs;
    els.focusProgress.style.transform = `scaleX(${Math.min(1, Math.max(0, used))})`;
  }
  renderRoomReminder();
}

function plainTimerPlan(durationMs = focusState.remainingMs || focusState.durationMs, timerType = focusState.timerType): FocusPlan {
  return {
    blockedReason: "",
    clarity: "clear",
    durationMs,
    task: "",
    timerType
  };
}

function durationForReset(): number {
  return focusState.timerType === "custom"
    ? focusState.durationMs
    : focusTimerProfiles[focusState.timerType].durationMs;
}

function timerLabelForPlan(plan: FocusPlan): string {
  const label = focusTimerProfiles[plan.timerType].label;
  if (plan.timerType === "custom") return `${Math.round(plan.durationMs / 60000)} minute timer`;
  return label;
}

function rememberTaskContract(plan: FocusPlan, tone: RoomReminderTone): void {
  const task = cleanText(plan.task);
  if (!task) return;
  const previousTask = taskContract.currentTask && taskContract.currentTask !== task
    ? taskContract.currentTask
    : taskContract.lastTask;
  taskContract = {
    currentTask: task,
    doneWhen: doneWhenForTask(task),
    goal: goalForTask(task),
    lastTask: previousTask,
    nextMove: nextMoveForTask(task),
    timerType: plan.timerType,
    tone,
    updatedAt: new Date().toISOString()
  };
  saveTaskContract();
  renderRoomReminder();
}

function rememberBlockedContract(blockedReason: string, timerType: FocusTimerType): void {
  taskContract = {
    ...taskContract,
    currentTask: focusState.task || taskContract.currentTask,
    doneWhen: taskContract.doneWhen || "One concrete output exists.",
    goal: taskContract.goal || "Clarify the artifact and why this session exists.",
    nextMove: blockedReason || "Say the exact output before the timer starts.",
    timerType,
    tone: "blocked",
    updatedAt: new Date().toISOString()
  };
  saveTaskContract();
  renderRoomReminder();
}

function markTaskContractComplete(): void {
  const task = focusState.task || taskContract.currentTask;
  if (!task) return;
  taskContract = {
    ...taskContract,
    currentTask: task,
    doneWhen: taskContract.doneWhen || doneWhenForTask(task),
    goal: taskContract.goal || goalForTask(task),
    lastTask: task,
    nextMove: "Capture the artifact before opening another loop.",
    tone: "complete",
    updatedAt: new Date().toISOString()
  };
  saveTaskContract();
  renderRoomReminder();
}

function handleDriftCue(text: string): void {
  if (!isDriftCue(text)) return;
  const rememberedTask = focusState.task || taskContract.currentTask || taskContract.lastTask;
  taskContract = {
    ...taskContract,
    currentTask: rememberedTask,
    doneWhen: taskContract.doneWhen || (rememberedTask ? doneWhenForTask(rememberedTask) : "One concrete output exists."),
    goal: taskContract.goal || (rememberedTask ? goalForTask(rememberedTask) : "Recover the active work thread."),
    nextMove: rememberedTask ? nextMoveForTask(rememberedTask) : "Say the one thing you are trying to finish.",
    timerType: focusState.timerType || taskContract.timerType || defaultFocusTimerType,
    tone: "drift",
    updatedAt: new Date().toISOString()
  };
  saveTaskContract();
  renderRoomReminder();
  appendTraceEvent("coach", "focus", rememberedTask
    ? `Drift cue: you were working on ${rememberedTask}`
    : "Drift cue: no task contract captured yet.", "coach-note");
}

function renderRoomReminder(): void {
  document.body.dataset.roomState = taskContract.tone;
}

function nextMoveForTask(task: string): string {
  const normalized = task.toLowerCase();
  if (/\b(communicate|explain|use case|positioning|pitch)\b/.test(normalized)) return "Say the use case in one sentence, then give one proof point.";
  if (isBrainstormTask(normalized)) return "List options, choose one, then write the conclusion.";
  if (/\b(read|review|skim|article|paper)\b/.test(normalized)) return "Name the claim, then one objection.";
  if (/\b(write|draft|thread|tweet|script|story|hook)\b/.test(normalized)) return "Write the claim in one sentence.";
  if (isBuildOrHardeningTask(normalized)) return "Name the test, then finish the smallest patch.";
  if (/\b(research|compare|find|source)\b/.test(normalized)) return "Collect one proof point and one source.";
  return "Say the next concrete move aloud.";
}

function doneWhenForTask(task: string): string {
  const normalized = task.toLowerCase();
  if (/\b(communicate|explain|use case|positioning|pitch)\b/.test(normalized)) return "The use case is clear in one sentence with one demo behavior.";
  if (isBrainstormTask(normalized)) return "A short option list and one chosen conclusion exist.";
  if (/\b(tweet|thread|script|video|hook|story)\b/.test(normalized)) return "A usable hook, claim, and objection exist.";
  if (/\b(read|review|article|paper)\b/.test(normalized)) return "The source has a claim, proof, and takeaway.";
  if (isBuildOrHardeningTask(normalized)) return "A small patch and an observable check are ready.";
  if (/\b(research|compare|find|source)\b/.test(normalized)) return "The artifact has evidence, not just notes.";
  return "One concrete artifact exists.";
}

function goalForTask(task: string): string {
  const normalized = task.toLowerCase();
  if (/\b(communicate|explain|use case|positioning|pitch)\b/.test(normalized)) return "Communicate the use case clearly enough that someone understands the behavior.";
  if (isBrainstormTask(normalized)) return "Reach one chosen conclusion instead of collecting loose ideas.";
  if (/\b(read|review|skim|article|paper)\b/.test(normalized)) return "Extract the claim, proof, and takeaway.";
  if (/\b(write|draft|thread|tweet|script|story|hook)\b/.test(normalized)) return "Produce a usable piece of writing.";
  if (isBuildOrHardeningTask(normalized)) return "Ship a checked, trustworthy change.";
  if (/\b(research|compare|find|source)\b/.test(normalized)) return "Turn research into evidence-backed direction.";
  if (/\b(feedback|critique|not working|missing)\b/.test(normalized)) return "Convert feedback into one product decision.";
  return "Produce one concrete artifact from the conversation.";
}

function isBrainstormTask(text: string): boolean {
  return /\b(brainstorm|ideate|ideas|options|conclusion|decide|decision|naming|name options|come up with|figure out|foundry)\b/i.test(text);
}

function isBuildOrHardeningTask(text: string): boolean {
  return /\b(build|code|fix|ship|bug|design|deploy|deployment|hardening|harden|security|trust|auth|billing|rate limit|prompt|persona|personality|architecture|production|test|eval|tdd)\b/i.test(text);
}

function isDriftCue(text: string): boolean {
  return /\b(what was i doing|what were we doing|where was i|where were we|lost my thread|lost the thread|i'm drifting|i am drifting|i forgot|distracted|got distracted|off track|back to what|remind me|last task)\b/i.test(text);
}

function inferFocusTask(): string {
  const latestHuman = traceEvents.find((event) => event.speaker === "human" && event.source !== "focus" && event.source !== "wispr-shield");
  if (latestHuman) return shortenFocusTask(latestHuman.text);
  const latestCard = cards[0];
  if (latestCard) return shortenFocusTask(latestCard.body);
  return "One focused output";
}

function handleFocusInstruction(text: string): void {
  if (!hasFocusIntent(text)) return;

  const explicitDuration = inferDuration(text);
  if (focusState.running && !wantsTimerStart(text) && explicitDuration === null) return;

  const plan = inferFocusPlan(text);
  stopFocusTicker();
  if (plan.clarity !== "clear") {
    const durationMs = focusTimerProfiles[plan.timerType].durationMs;
    focusState = {
      ...focusState,
      blockedReason: plan.blockedReason,
      clarity: "unclear",
      durationMs,
      remainingMs: durationMs,
      running: false,
      startedAt: null,
      task: "",
      timerType: plan.timerType
    };
    saveFocusState();
    rememberBlockedContract(plan.blockedReason, plan.timerType);
    renderFocusTimer();
    appendTraceEvent("coach", "focus", `Timer held: ${plan.blockedReason}`, "coach-note");
    return;
  }

  focusState = {
    ...focusState,
    blockedReason: "",
    clarity: "clear",
    durationMs: plan.durationMs,
    remainingMs: plan.durationMs,
    running: false,
    startedAt: null,
    task: plan.task,
    timerType: plan.timerType
  };
  saveFocusState();
  rememberTaskContract(plan, "contract");
  renderFocusTimer();

  if (wantsTimerStart(text)) {
    startFocusTimer("voice");
    return;
  }

  appendTraceEvent("coach", "focus", `${focusTimerProfiles[plan.timerType].label} staged for: ${plan.task}`, "coach-note");
}

function inferFocusPlanFromHistory(trigger: "manual" | "voice" = "manual"): FocusPlan {
  const latestHuman = traceEvents.find((event) => event.speaker === "human" && event.source !== "focus" && event.source !== "wispr-shield");
  if (latestHuman) return inferFocusPlan(latestHuman.text);
  const latestCard = cards[0];
  if (latestCard) return inferFocusPlan(latestCard.body);
  if (trigger === "manual") return plainTimerPlan(focusState.remainingMs || focusState.durationMs, focusState.timerType);
  return unclearFocusPlan(defaultFocusTimerType, "Say the exact task first.");
}

function inferFocusPlan(text: string): FocusPlan {
  const explicitDuration = inferDuration(text);
  const timerType = explicitDuration ? "custom" : inferTimerType(text);
  const durationMs = explicitDuration ?? focusTimerProfiles[timerType].durationMs;
  const task = extractFocusTask(text);
  if (explicitDuration && !isClearFocusTask(task)) {
    return plainTimerPlan(durationMs, "custom");
  }
  if (!isClearFocusTask(task)) {
    return unclearFocusPlan(timerType, "The task is not concrete enough. Say what output you are producing.");
  }
  return {
    blockedReason: "",
    clarity: "clear",
    durationMs,
    task: shortenFocusTask(task),
    timerType
  };
}

function unclearFocusPlan(timerType: FocusTimerType, blockedReason: string): FocusPlan {
  return {
    blockedReason,
    clarity: "unclear",
    durationMs: focusTimerProfiles[timerType].durationMs,
    task: "",
    timerType
  };
}

function hasFocusIntent(text: string): boolean {
  return /\b(timer|countdown|pomodoro|focus|deep work|sprint|work on|lock in|review|read|write|ship|build|edit|research|priority|priorities|brainstorm|ideate|conclusion|foundry)\b/i.test(text)
    || (isPriorityPlanningActive() && inferDuration(text) !== null);
}

function wantsTimerStart(text: string): boolean {
  return /\b(start|begin|run|set|launch|lock me|countdown|focus me|start the timer|start a timer)\b/i.test(text);
}

function inferTimerType(text: string): FocusTimerType {
  if (isBrainstormTask(text)) return "brainstorm";
  if (/\b(sprint|quick|fast|reply|fix|bug|patch|ship)\b/i.test(text)) return "sprint";
  if (/\b(deep|strategy|build|code|write|research|hard|hard thing|architecture|production|deployment|hardening)\b/i.test(text)) return "deep";
  if (/\b(creative|story|video|tweet|thread|hook|script|brainstorm|concept)\b/i.test(text)) return "creative";
  if (/\b(review|read|check|audit|skim|proofread|qa)\b/i.test(text)) return "review";
  return "pomodoro";
}

function inferDuration(text: string): number | null {
  const minutes = text.match(/\b(\d{1,3})\s*(m|min|mins|minute|minutes)\b/i);
  if (minutes) return clampNumber(Number(minutes[1]), 1, 180) * 60 * 1000;
  const hours = text.match(/\b(\d{1,2})\s*(h|hr|hour|hours)\b/i);
  if (hours) return clampNumber(Number(hours[1]) * 60, 5, 180) * 60 * 1000;
  if (/\b(timer|countdown|pomodoro|focus|block|session|minutes?)\b/i.test(text) || isPriorityPlanningActive()) {
    const focusBlock = text.match(/\b(7|12|15|25|30|45)\b/);
    if (focusBlock) return Number(focusBlock[1]) * 60 * 1000;
  }
  return null;
}

function isPriorityPlanningActive(): boolean {
  return focusState.timerType === "planning" && focusState.running;
}

function extractFocusTask(text: string): string {
  const normalized = cleanText(text)
    .replace(/\b(for|during)\s+\d{1,3}\s*(m|min|mins|minute|minutes|h|hr|hour|hours)\b/gi, "")
    .replace(/\b\d{1,3}\s*(m|min|mins|minute|minutes|h|hr|hour|hours)\b/gi, "");
  const patterns = [
    /\b(?:focus|work|lock in|deep work|sprint|pomodoro|timer|countdown)\s+(?:on|for|to)\s+(.+)$/i,
    /\b(?:i need to|i want to|i'm going to|i am going to|let me)\s+(.+)$/i,
    /\b(?:start|set|run|launch)\s+(?:a\s+)?(?:timer|countdown|pomodoro)?\s*(?:for|on|to)?\s+(.+)$/i
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) return sanitizeFocusTask(match[1]);
  }
  return sanitizeFocusTask(normalized);
}

function sanitizeFocusTask(value: string): string {
  return cleanText(value)
    .replace(/\b(start|set|run|launch|timer|countdown|pomodoro|focus|please|for me|now)\b/gi, "")
    .replace(/^[\s:,-]+|[\s:,-]+$/g, "");
}

function isClearFocusTask(task: string): boolean {
  const cleaned = cleanText(task).toLowerCase();
  if (/^(this|that|it|stuff|things|something|work|focus|task|the thing|this thing)$/i.test(cleaned)) return false;
  const words = cleaned.split(" ").filter(Boolean);
  const hasAction = /\b(write|build|fix|ship|read|review|research|record|outline|draft|edit|design|code|prepare|finish|publish|make|create)\b/i.test(cleaned);
  if (words.length < 2) return false;
  return hasAction || words.length >= 4;
}

els.submit?.addEventListener("click", () => {
  const text = cleanText(els.thought?.value ?? "");
  if (!text) return;
  els.thought!.value = "";
  ingestThought(text, "typed");
});

els.thought?.addEventListener("keydown", (event) => {
  if (isHudMode && event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    els.submit?.click();
    return;
  }

  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    els.submit?.click();
  }
});

els.webSearch?.addEventListener("click", () => {
  void runManualWebSearch();
});

els.webQuery?.addEventListener("keydown", (event) => {
  const keyboardEvent = event as KeyboardEvent;
  if (keyboardEvent.key !== "Enter" || keyboardEvent.shiftKey) return;
  event.preventDefault();
  void runManualWebSearch();
});

els.export?.addEventListener("click", () => {
  const markdown = exportMarkdown();
  void navigator.clipboard?.writeText(markdown).catch(() => undefined);
  appendLog("system", "Markdown export copied when clipboard access is available.");
});

els.exportMap?.addEventListener("click", () => {
  const mindMap = JSON.stringify(exportExcalidraw(), null, 2);
  if (appSettings.mindMapDirectory) {
    void window.privateCoach?.saveMindMap({
      content: mindMap,
      directory: appSettings.mindMapDirectory
    }).then((result) => {
      appendLog(result.ok ? "system" : "error", result.ok ? `Mind map saved to ${result.path}` : result.error ?? "Mind map could not be saved.");
    });
    return;
  }
  void navigator.clipboard?.writeText(mindMap).catch(() => undefined);
  appendLog("system", "No save folder set. Mind map copied when clipboard access is available.");
});

(window as Window & { __privateCoachSaveSessionMindMap?: (startedAt?: string) => Promise<MindMapSaveResult> }).__privateCoachSaveSessionMindMap = saveSessionMindMapForQuit;

els.clear?.addEventListener("click", () => {
  cards = [];
  traceEvents = [];
  saveCards();
  saveTraceEvents();
  renderCards();
  appendLog("system", "Card stream and thought trace cleared.");
});

[els.quarterGoal, els.projects, els.beliefs].forEach((input) => {
  input?.addEventListener("change", () => {
    memory = {
      beliefs: splitLines(els.beliefs?.value ?? ""),
      projects: splitLines(els.projects?.value ?? ""),
      quarterGoal: cleanText(els.quarterGoal?.value ?? defaultMemory.quarterGoal) || defaultMemory.quarterGoal,
      style: defaultMemory.style
    };
    saveMemory();
    appendLog("system", "Long-term memory updated.");
  });
});

renderModeButtons();

async function startSession(): Promise<void> {
  if (isStartingSession || state.pc || state.startedAt) {
    appendLog("system", "Voice is already live in this window.");
    return;
  }

  if (hasFreshSessionLock()) {
    setStatus("idle", "Already live");
    appendLog("error", "Another Lilith voice window is already live. Stop it before starting a new one.");
    return;
  }

  isStartingSession = true;
  const generation = ++sessionGeneration;
  sessionAbortController = new AbortController();
  firstSpeechPlanningStarted = false;
  claimSessionLock();
  setStatus("connecting", "Asking for mic");
  if (els.start) els.start.disabled = true;
  if (els.stop) els.stop.disabled = false;
  try {
    await window.privateCoach?.ensureServer();
    assertSessionActive(generation);
    setStatus("connecting", "Checking key");
    await requireOpenAIKey(generation);
    const microphoneAllowed = await window.privateCoach?.requestMicrophoneAccess();
    assertSessionActive(generation);
    if (microphoneAllowed === false) {
      throw new Error("Microphone permission denied by macOS.");
    }
    const micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true
      }
    });
  if (!isSessionActive(generation)) {
      stopStream(micStream);
      throw sessionStoppedError();
    }
    state.micStream = micStream;
    logAudioTracks("mic", micStream);
    const displayStream = await requestLaptopAudioIfEnabled();
    if (!isSessionActive(generation)) {
      if (displayStream) stopStream(displayStream);
      throw sessionStoppedError();
    }
    state.displayStream = displayStream;
    if (displayStream) logAudioTracks("display", displayStream);
    const outboundStream = await createOutboundAudioStream(micStream, displayStream);
    if (!isSessionActive(generation)) {
      if (outboundStream !== micStream) stopStream(outboundStream);
      throw sessionStoppedError();
    }
    state.outboundStream = outboundStream;
    logAudioTracks("outbound", outboundStream);

    const pc = new RTCPeerConnection();
    const dc = pc.createDataChannel("oai-events");
    const remoteStream = new MediaStream();
    state.pc = pc;
    state.dc = dc;
    state.assistantStream = remoteStream;

    outboundStream.getAudioTracks().forEach((track) => pc.addTrack(track, outboundStream));
    pc.onconnectionstatechange = () => {
      console.info(`[Lilith Realtime] peer connection: ${pc.connectionState}`);
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        setStatus("error", "Reconnect");
        appendLog("error", "Realtime connection dropped. Stop and start the mic again.");
      }
    };
    pc.oniceconnectionstatechange = () => {
      console.info(`[Lilith Realtime] ICE connection: ${pc.iceConnectionState}`);
    };
    pc.ontrack = (event) => {
      event.streams[0]?.getAudioTracks().forEach((track) => remoteStream.addTrack(track));
      if (els.remoteAudio) {
        els.remoteAudio.muted = false;
        els.remoteAudio.volume = 1;
        els.remoteAudio.srcObject = remoteStream;
        void els.remoteAudio.play().catch(() => undefined);
      }
    };

    dc.onopen = () => {
      sendRealtimeConfig(dc);
      setStatus("live", "Listening");
      appendLog("system", "Voice session live. High-signal thoughts now start or update the live session timer.");
      sendSpokenCoach(dc, "You are Lilith. You are live. Say one short sentence to confirm the audio output works.");
    };
    dc.onmessage = (event) => handleRealtimeMessage(event.data);
    dc.onclose = () => {
      console.info("[Lilith Realtime] data channel closed");
      if (state.dc === dc && state.startedAt) {
        setStatus("error", "Reconnect");
        appendLog("error", "Realtime data channel closed. Stop and start the mic again.");
      }
    };
    dc.onerror = () => {
      console.error("[Lilith Realtime] data channel error");
      setStatus("error", "Reconnect");
      appendLog("error", "Realtime data channel error.");
    };

    const offer = await pc.createOffer();
    assertSessionActive(generation);
    await pc.setLocalDescription(offer);
    assertSessionActive(generation);
    const sessionHeaders = (await window.privateCoach?.getSessionHeaders().catch(() => ({}))) ?? {};
    assertSessionActive(generation);

    const response = await fetch("/api/session", {
      method: "POST",
      headers: {
        "Content-Type": "application/sdp",
        ...sessionHeaders
      },
      body: offer.sdp ?? "",
      signal: sessionAbortController.signal
    });
    assertSessionActive(generation);

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string; detail?: string };
      throw new Error(payload.detail ?? payload.error ?? "Could not start Realtime session.");
    }

    console.info("[Lilith Realtime] received SDP answer from local OpenAI bridge");
    await pc.setRemoteDescription({
      type: "answer",
      sdp: await response.text()
    });
    assertSessionActive(generation);

    state.startedAt = Date.now();
    if (els.stop) els.stop.disabled = false;
    isStartingSession = false;
  } catch (error) {
    isStartingSession = false;
    if (isSessionStoppedError(error)) {
      if (generation === sessionGeneration) stopSession();
      return;
    }
    const message = voiceErrorMessage(error);
    stopSession();
    setStatus("error", message.short);
    if (/openai_api_key/i.test(message.detail)) {
      void window.privateCoach?.openSettings();
    }
    if (els.start) {
      els.start.title = message.detail;
      els.start.setAttribute("aria-label", message.detail);
    }
    appendLog("error", message.detail);
  }
}

async function requireOpenAIKey(generation: number): Promise<void> {
  const sessionHeaders = (await window.privateCoach?.getSessionHeaders().catch(() => ({}))) ?? {};
  assertSessionActive(generation);
  const response = await fetch("/api/health", {
    headers: sessionHeaders,
    signal: sessionAbortController?.signal
  });
  assertSessionActive(generation);
  const payload = (await response.json().catch(() => ({}))) as HealthPayload;
  if (!response.ok || payload.ok !== true || payload.tokenOk !== true) {
    throw new Error("The local Lilith server was not ready.");
  }
  if (payload.hasOpenAIKey === false) {
    throw new Error("OPENAI_API_KEY is not configured for the local Lilith server.");
  }
}

function stopSession(): void {
  sessionGeneration += 1;
  isStartingSession = false;
  firstSpeechPlanningStarted = false;
  clearResponseWatchdog();
  sessionAbortController?.abort();
  sessionAbortController = null;
  state.dc?.close();
  state.pc?.close();
  stopStream(state.micStream);
  stopStream(state.displayStream);
  stopStream(state.outboundStream);
  stopStream(state.assistantStream);
  void state.audioContext?.close().catch(() => undefined);
  if (els.remoteAudio) {
    els.remoteAudio.pause();
    els.remoteAudio.srcObject = null;
  }
  releaseSessionLock();
  state.dc = null;
  state.pc = null;
  state.micStream = null;
  state.displayStream = null;
  state.outboundStream = null;
  state.assistantStream = null;
  state.audioContext = null;
  state.startedAt = null;
  if (els.start) els.start.disabled = false;
  if (els.stop) els.stop.disabled = true;
  setStatus("idle", "Ready");
  setWisprShield(false);
}

function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => {
    track.stop();
  });
}

function isSessionActive(generation: number): boolean {
  return generation === sessionGeneration && !sessionAbortController?.signal.aborted;
}

function assertSessionActive(generation: number): void {
  if (!isSessionActive(generation)) throw sessionStoppedError();
}

function sessionStoppedError(): DOMException {
  return new DOMException("Voice session stopped.", "AbortError");
}

function isSessionStoppedError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function setWisprShield(active: boolean): void {
  wisprShieldActive = active;
  state.outboundStream?.getAudioTracks().forEach((track) => {
    track.enabled = !active;
  });
  state.micStream?.getAudioTracks().forEach((track) => {
    track.enabled = !active;
  });
  state.displayStream?.getAudioTracks().forEach((track) => {
    track.enabled = !active && !assistantAudioActive;
  });
  state.assistantStream?.getAudioTracks().forEach((track) => {
    track.enabled = !active;
  });
  if (els.remoteAudio) {
    els.remoteAudio.muted = active;
  }
  if (active) {
    appendTraceEvent("human", "wispr-shield", "Wispr Shield active: Lilith muted while another dictation surface is being used.", "problem");
  }
  updateSoundscapeLabel();
}

function hasFreshSessionLock(): boolean {
  const lock = readSessionLock();
  if (!lock || lock.id === sessionId) return false;
  return Date.now() - lock.updatedAt < 15_000;
}

function claimSessionLock(): void {
  writeSessionLock();
  if (lockTimer) window.clearInterval(lockTimer);
  lockTimer = window.setInterval(writeSessionLock, 4_000);
}

function releaseSessionLock(): void {
  if (lockTimer) {
    window.clearInterval(lockTimer);
    lockTimer = null;
  }

  const lock = readSessionLock();
  if (lock?.id === sessionId) {
    localStorage.removeItem(sessionLockKey);
  }
}

function readSessionLock(): VoiceSessionLock | null {
  try {
    const raw = localStorage.getItem(sessionLockKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<VoiceSessionLock>;
    if (!value.id || typeof value.updatedAt !== "number") return null;
    return {
      id: value.id,
      updatedAt: value.updatedAt
    };
  } catch {
    return null;
  }
}

function writeSessionLock(): void {
  localStorage.setItem(sessionLockKey, JSON.stringify({
    id: sessionId,
    updatedAt: Date.now()
  } satisfies VoiceSessionLock));
}

async function requestLaptopAudioIfEnabled(): Promise<MediaStream | null> {
  if (!els.laptopAudio?.checked) return null;
  if (!navigator.mediaDevices.getDisplayMedia) {
    appendLog("error", "This runtime cannot request system audio capture.");
    return null;
  }

  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      audio: true,
      video: false
    });
    stream.getVideoTracks().forEach((track) => {
      track.enabled = false;
    });

    if (stream.getAudioTracks().length === 0) {
      stream.getTracks().forEach((track) => track.stop());
      console.warn("[Lilith audio] system audio capture returned no audio tracks.");
      appendLog("error", "System audio was not provided by macOS. Grant Screen & System Audio Recording access for Lilith/Electron, then restart the session.");
      return null;
    }

    console.info("[Lilith audio] system playback audio added to the soundscape.");
    appendLog("system", "System playback audio added to the soundscape.");
    return stream;
  } catch (error) {
    appendLog("error", error instanceof Error ? error.message : "System audio capture was cancelled.");
    return null;
  }
}

async function createOutboundAudioStream(micStream: MediaStream, displayStream: MediaStream | null): Promise<MediaStream> {
  if (!displayStream) return micStream;

  const audioContext = new AudioContext();
  await audioContext.resume().catch(() => undefined);
  const destination = audioContext.createMediaStreamDestination();
  audioContext.createMediaStreamSource(micStream).connect(destination);
  audioContext.createMediaStreamSource(displayStream).connect(destination);
  state.audioContext = audioContext;
  return destination.stream;
}

function sendRealtimeConfig(dc: RTCDataChannel): void {
  console.info("[Lilith Realtime] sending session.update");
  dc.send(JSON.stringify({
    type: "session.update",
    session: {
      type: "realtime",
      instructions: buildRealtimeInstructions(),
      output_modalities: ["audio"],
      audio: {
        input: {
          turn_detection: {
            type: "semantic_vad",
            create_response: false,
            eagerness: "medium",
            interrupt_response: false
          }
        }
      }
    }
  }));
}

function requestSpokenCoach(instructions: string): void {
  if (state.dc?.readyState !== "open") {
    setStatus("error", "Reconnect");
    appendLog("error", "Realtime is not open. Stop and start the mic again.");
    return;
  }
  pendingRealtimePrompt = cleanText(instructions);
  sendSpokenCoach(state.dc, instructions);
}

function sendSpokenCoach(dc: RTCDataChannel, instructions: string): void {
  console.info("[Lilith Realtime] sending response.create");
  pendingRealtimePrompt = cleanText(instructions);
  dc.send(JSON.stringify({
    type: "response.create",
    response: {
      output_modalities: ["audio"],
      instructions
    }
  }));
  armResponseWatchdog();
}

function armResponseWatchdog(): void {
  if (responseWatchdog) window.clearTimeout(responseWatchdog);
  responseWatchdog = window.setTimeout(() => {
    responseWatchdog = null;
    if (!state.startedAt || state.dc?.readyState !== "open") return;
    setStatus("error", "No answer");
    appendLog("error", "Lilith did not receive a Realtime response. Stop and start the mic again.");
  }, 12_000);
}

function clearResponseWatchdog(): void {
  if (!responseWatchdog) return;
  window.clearTimeout(responseWatchdog);
  responseWatchdog = null;
}

function logAudioTracks(label: string, stream: MediaStream): void {
  const tracks = stream.getAudioTracks().map((track) => ({
    enabled: track.enabled,
    label: track.label || "unlabeled",
    muted: track.muted,
    readyState: track.readyState
  }));
  console.info(`[Lilith audio] ${label} tracks: ${JSON.stringify(tracks)}`);
}

function handleRealtimeMessage(raw: string): void {
  let event: RealtimeEvent;
  try {
    event = JSON.parse(raw) as RealtimeEvent;
  } catch {
    return;
  }

  if (event.error?.message) {
    console.error(`[Lilith Realtime] event error: ${event.error.message}`);
    appendLog("error", event.error.message);
    setAssistantAudioActive(false);
    return;
  }

  if (event.type && /error|transcription|response|input|session|conversation/i.test(event.type)) {
    console.info(`[Lilith Realtime] event: ${event.type}`);
  }

  if (event.type === "response.created") {
    clearResponseWatchdog();
    setAssistantAudioActive(true);
  } else if (event.type === "response.output_audio.done" || event.type === "response.done") {
    clearResponseWatchdog();
    setAssistantAudioActive(false);
  }

  const transcript = event.transcript ?? extractTranscript(event);
  if (!transcript) return;

  if (isUserTranscriptionEvent(event.type)) {
    if (!event.type?.includes("completed")) return;
    if (transcript !== lastUserTranscript) {
      lastUserTranscript = transcript;
      ingestThought(transcript, "voice");
    }
    return;
  }

  if (event.type?.includes("response") && transcript !== lastAssistantTranscript) {
    lastAssistantTranscript = transcript;
    appendTraceEvent("coach", "assistant-voice", transcript, "coach-note", {
      parentId: pendingVoicePromptEventId || undefined,
      prompt: pendingRealtimePrompt || undefined,
      turnId: pendingVoiceTurnId || undefined
    });
    appendLog("coach", transcript);
  }
}

function isUserTranscriptionEvent(type: string | undefined): boolean {
  return Boolean(type && (
    type.includes("conversation.item.input_audio_transcription")
    || type.includes("input_audio_transcription")
    || type.includes("transcription")
  ));
}

function setAssistantAudioActive(active: boolean): void {
  assistantAudioActive = active;
  state.displayStream?.getAudioTracks().forEach((track) => {
    track.enabled = !active && !wisprShieldActive;
  });
}

function ingestThought(raw: string, source: "typed" | "voice"): void {
  const text = cleanText(raw);
  if (!text) return;

  const signal = assessCaptureSignal(text, source);
  if (!signal.capture) {
    if (source === "voice" && isAgentPingIntent(text)) {
      requestSpokenCoach(`The user is checking whether Lilith is still responsive. Reply in one short sentence that you are here, then ask for the actual task or say "capture this" for a durable note. User said: ${text}`);
    }
    if (!isHudMode) appendLog("system", `Skipped low-signal ${source} fragment.`);
    console.info(`[Lilith capture] skipped ${source} fragment: ${signal.reason}`);
    return;
  }

  if (!isHudMode) appendLog("you", text);
  const turnId = `turn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const humanEvent = appendTraceEvent("human", source, text, inferThoughtTopic(text), {
    captureCategory: signal.category,
    captureReason: signal.reason,
    turnId
  });
  if (source === "voice") {
    pendingVoicePromptEventId = humanEvent?.id ?? "";
    pendingVoiceTurnId = turnId;
  }
  void maybeHandleWebIntent(text, humanEvent?.id, turnId);
  handleFocusInstruction(text);
  syncConversationFocus(text, signal, humanEvent?.id, turnId);
  handleDriftCue(text);
  const generated = generateCoachCards(text, source);
  generated.slice(0, 2).forEach((card) => {
    appendTraceEvent("coach", "agent-card", `${card.title}: ${card.body}`, "coach-note", {
      parentId: humanEvent?.id,
      turnId
    });
  });
  cards = [...generated, ...cards].slice(0, 80);
  saveCards();
  renderCards();
}

async function maybeHandleWebIntent(text: string, parentId?: string, turnId?: string): Promise<void> {
  const intent = extractWebIntent(text);
  if (!intent) return;

  appendLog("system", intent.kind === "read" ? "Reading source." : "Searching web.");
  try {
    if (intent.kind === "read") {
      const page = await readWebSource(intent.url);
      captureWebPage(page, parentId, turnId, text);
      renderWebPage(page);
      return;
    }

    const results = await searchWebSources(intent.query);
    captureWebResults(intent.query, results, parentId, turnId, text);
    renderWebResults(intent.query, results);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Web request failed.";
    appendLog("error", message);
    appendTraceEvent("coach", "web-search", `Web request failed: ${message}`, "coach-note", {
      parentId,
      turnId
    });
  }
}

async function runManualWebSearch(): Promise<void> {
  const raw = cleanText(els.webQuery?.value ?? "");
  if (!raw) return;

  const url = extractFirstHttpsUrl(raw);
  const intent: WebIntent = url && raw === url
    ? { kind: "read", url }
    : { kind: "search", query: stripWebCommand(raw) || raw };

  setWebStatus(intent.kind === "read" ? "Reading source." : "Searching web.");
  if (els.webSearch) els.webSearch.disabled = true;
  try {
    if (intent.kind === "read") {
      const page = await readWebSource(intent.url);
      renderWebPage(page);
      captureWebPage(page, undefined, undefined, raw);
      return;
    }

    const results = await searchWebSources(intent.query);
    renderWebResults(intent.query, results);
    captureWebResults(intent.query, results, undefined, undefined, raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Web request failed.";
    setWebStatus(message);
  } finally {
    if (els.webSearch) els.webSearch.disabled = false;
  }
}

function extractWebIntent(text: string): WebIntent | null {
  const url = extractFirstHttpsUrl(text);
  if (url && /\b(read|open|browse|fetch|summari[sz]e|source)\b/i.test(text)) {
    return { kind: "read", url };
  }

  if (!/\b(search|look up|google|browse|find|research|source|sources|internet|online|web)\b/i.test(text)) {
    return null;
  }

  const query = stripWebCommand(text);
  if (!query || query.length < 3) return null;
  return { kind: "search", query };
}

function extractFirstHttpsUrl(text: string): string {
  const match = text.match(/https:\/\/[^\s<>"')]+/i);
  return match?.[0]?.replace(/[.,;:!?]+$/g, "") ?? "";
}

function stripWebCommand(text: string): string {
  const cleaned = cleanText(text).replace(extractFirstHttpsUrl(text), "").trim();
  const patterns = [
    /^(?:can you|could you|please)?\s*(?:search|look up|google|browse|find|research)\s+(?:the\s+)?(?:web|internet|online|browser)?\s*(?:for|about|on)?\s+(.+)$/i,
    /^(?:search|look up|google|browse|find|research)\s+(.+)$/i,
    /^(?:source|sources)\s+(?:this|that|the claim|the idea)?[:\s-]*(.+)$/i
  ];

  for (const pattern of patterns) {
    const match = cleaned.match(pattern);
    if (match?.[1]) return cleanText(match[1]);
  }

  return cleaned
    .replace(/\b(on the web|online|on the internet|from sources|with sources)\b/gi, "")
    .replace(/\b(search|look up|google|browse|find|research|source|sources)\b/gi, "")
    .trim();
}

async function searchWebSources(query: string): Promise<WebSearchResult[]> {
  const payload = await postLocalJson<{ error?: string; results?: WebSearchResult[] }>("/api/web/search", {
    query
  });
  return payload.results ?? [];
}

async function readWebSource(url: string): Promise<WebReadPage> {
  const payload = await postLocalJson<{ error?: string; page?: WebReadPage }>("/api/web/read", {
    url
  });
  if (!payload.page) throw new Error("Lilith could not read that source.");
  return payload.page;
}

async function postLocalJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const sessionHeaders = (await window.privateCoach?.getSessionHeaders().catch(() => ({}))) ?? {};
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...sessionHeaders
    },
    body: JSON.stringify(body)
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error ?? "Lilith could not reach the web.");
  }
  return payload;
}

function captureWebResults(query: string, results: WebSearchResult[], parentId?: string, turnId?: string, originalPrompt?: string): void {
  const summary = webResultsSummary(query, results);
  appendTraceEvent("coach", "web-search", summary, "coach-note", {
    parentId,
    prompt: originalPrompt ?? query,
    turnId
  });

  const now = new Date().toISOString();
  const sourceCards = results.slice(0, 3).map((result, index) => makeCard(
    "source",
    `Source ${index + 1}`,
    `${result.title}${result.snippet ? ` — ${result.snippet}` : ""}`,
    result.url,
    now
  ));
  cards = [...sourceCards, ...cards].slice(0, 80);
  saveCards();
  renderCards();

  if (state.dc?.readyState === "open") {
    requestSpokenCoach(`The user asked: ${originalPrompt ?? query}

Live web results:
${results.slice(0, 5).map((result, index) => `${index + 1}. ${result.title}: ${result.snippet || "No snippet."} (${result.url})`).join("\n")}

Use only these results as outside evidence. If the results are thin, say they are thin. Reply in at most three sharp sentences and name the source title when you use a fact.`);
  }
}

function captureWebPage(page: WebReadPage, parentId?: string, turnId?: string, originalPrompt?: string): void {
  const summary = `Source read: ${page.title}
${page.url}

${page.excerpt}`;
  appendTraceEvent("coach", "web-search", summary, "coach-note", {
    parentId,
    prompt: originalPrompt ?? page.url,
    turnId
  });
  cards = [
    makeCard("source", "Source read", `${page.title} — ${page.excerpt.slice(0, 420)}`, page.url, new Date().toISOString()),
    ...cards
  ].slice(0, 80);
  saveCards();
  renderCards();

  if (state.dc?.readyState === "open") {
    requestSpokenCoach(`The user asked: ${originalPrompt ?? page.url}

I read this source:
Title: ${page.title}
URL: ${page.url}
Excerpt: ${page.excerpt.slice(0, 2_400)}

Use only this source as outside evidence. Reply in at most three sharp sentences.`);
  }
}

function webResultsSummary(query: string, results: WebSearchResult[]): string {
  if (results.length === 0) return `Web search: ${query}\nNo results returned.`;
  return [
    `Web search: ${query}`,
    "",
    ...results.map((result, index) => `${index + 1}. ${result.title}${result.snippet ? ` — ${result.snippet}` : ""}\n${result.url}`)
  ].join("\n");
}

function renderWebResults(query: string, results: WebSearchResult[]): void {
  if (!els.webResults) return;
  setWebStatus(results.length ? `${results.length} sources for "${query}".` : `No sources for "${query}".`);
  const nodes = results.map((result, index) => {
    const article = document.createElement("article");
    article.className = "research-result";

    const label = document.createElement("span");
    label.className = "research-result-index";
    label.textContent = String(index + 1).padStart(2, "0");

    const body = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = result.title;
    const snippet = document.createElement("p");
    snippet.textContent = result.snippet || result.url;
    const actions = document.createElement("div");
    actions.className = "research-result-actions";

    const open = document.createElement("button");
    open.type = "button";
    open.textContent = "Open";
    open.addEventListener("click", () => {
      void window.privateCoach?.openExternal(result.url);
    });

    const read = document.createElement("button");
    read.type = "button";
    read.textContent = "Read";
    read.addEventListener("click", () => {
      if (els.webQuery) els.webQuery.value = result.url;
      void runManualWebSearch();
    });

    actions.append(open, read);
    body.append(title, snippet, actions);
    article.append(label, body);
    return article;
  });
  els.webResults.replaceChildren(...nodes);
}

function renderWebPage(page: WebReadPage): void {
  if (!els.webResults) return;
  setWebStatus(`Read "${page.title}".`);
  const article = document.createElement("article");
  article.className = "research-result research-result-page";

  const label = document.createElement("span");
  label.className = "research-result-index";
  label.textContent = "URL";

  const body = document.createElement("div");
  const title = document.createElement("h2");
  title.textContent = page.title;
  const excerpt = document.createElement("p");
  excerpt.textContent = page.excerpt;
  const actions = document.createElement("div");
  actions.className = "research-result-actions";
  const open = document.createElement("button");
  open.type = "button";
  open.textContent = "Open";
  open.addEventListener("click", () => {
    void window.privateCoach?.openExternal(page.url);
  });
  actions.append(open);
  body.append(title, excerpt, actions);
  article.append(label, body);
  els.webResults.replaceChildren(article);
}

function setWebStatus(message: string): void {
  if (els.webStatus) els.webStatus.textContent = message;
  appendLog("system", message);
}

function appendTraceEvent(
  speaker: ThoughtSpeaker,
  source: ThoughtTraceEvent["source"],
  text: string,
  topic: ThoughtTraceEvent["topic"],
  options: TraceEventOptions = {}
): ThoughtTraceEvent | null {
  const cleaned = cleanText(text);
  if (!cleaned) return null;
  const event: ThoughtTraceEvent = {
    captureCategory: options.captureCategory,
    captureReason: options.captureReason,
    id: `trace_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    keywords: extractKeywords(`${options.prompt ?? ""} ${cleaned}`),
    mode: activeMode,
    parentId: options.parentId,
    prompt: options.prompt ? cleanText(options.prompt) : undefined,
    speaker,
    source,
    text: cleaned,
    topic,
    turnId: options.turnId
  };
  traceEvents = [
    event,
    ...traceEvents
  ].slice(0, 240);
  saveTraceEvents();
  persistTraceEvent(event);
  return event;
}

function persistTraceEvent(event: ThoughtTraceEvent): void {
  if (persistedEventLogIds.has(event.id)) return;
  void window.privateCoach?.appendEventLog?.({
    captureCategory: event.captureCategory ?? "",
    captureReason: event.captureReason ?? "",
    createdAt: event.createdAt,
    id: event.id,
    keywords: event.keywords ?? [],
    mode: event.mode,
    parentId: event.parentId ?? "",
    prompt: event.prompt ?? "",
    source: event.source,
    speaker: event.speaker,
    text: event.text,
    topic: event.topic,
    turnId: event.turnId ?? ""
  }).then((result) => {
    if (!result?.ok) return;
    persistedEventLogIds.add(event.id);
    savePersistedEventLogIds();
  }).catch((error: unknown) => {
    console.warn("[Lilith log] event log write failed", error);
  });
}

function flushTraceEventsToDisk(): void {
  traceEvents.slice().reverse().forEach((event) => persistTraceEvent(event));
}

function inferThoughtTopic(text: string): ThoughtTraceEvent["topic"] {
  if (/\b(priority|priorities|pomodoro|timer|focus block|7|12|15|25|30|45|brainstorm|foundry|tdd|test-driven|eval)\b/i.test(text)) return "planning";
  return /\b(problem|stuck|blocked|issue|hard|confused|lonely|why|can't|cannot|what if)\b/i.test(text)
    ? "problem"
    : "raw-thought";
}

function assessCaptureSignal(text: string, source: "typed" | "voice"): CaptureSignal {
  const normalized = cleanText(text).toLowerCase();
  const words = normalized.match(/[a-z0-9']+/g) ?? [];
  const meaningfulWords = words.filter((word) => !lowSignalWords.has(word));

  if (isExplicitCaptureIntent(normalized)) return { capture: true, category: "prompt", reason: "explicit capture request" };
  if (isQuestionIntent(normalized, text)) return { capture: true, category: "question", reason: "question or prompt" };
  if (isTaskIntent(normalized)) return { capture: true, category: "task", reason: "task or command" };
  if (isDecisionIntent(normalized)) return { capture: true, category: "decision", reason: "decision or direction" };
  if (isFeedbackIntent(normalized)) return { capture: true, category: "feedback", reason: "feedback or product critique" };
  if (isIdeaIntent(normalized)) return { capture: true, category: "idea", reason: "idea or concept" };
  if (isPitchIntent(normalized)) return { capture: true, category: "pitch", reason: "pitch or positioning" };
  if (isInsightIntent(normalized)) return { capture: true, category: "insight", reason: "insight or causal claim" };

  if (source === "typed" && meaningfulWords.length >= 3) {
    return { capture: true, category: "prompt", reason: "typed prompt" };
  }

  if (meaningfulWords.length >= 6 && !isMostlyLowSignal(words, meaningfulWords)) {
    return { capture: true, category: "insight", reason: "substantive spoken thought" };
  }

  return { capture: false, reason: "filler or incomplete fragment" };
}

const lowSignalWords = new Set([
  "a", "actually", "ah", "alright", "and", "basically", "but", "cool", "fine", "hm", "hmm", "i", "just",
  "kind", "like", "literally", "maybe", "mean", "nice", "no", "of", "oh", "ok", "okay", "really", "right",
  "so", "sort", "sure", "testing", "that", "the", "then", "this", "um", "uh", "wait", "well", "yeah", "yes",
  "you", "know"
]);

function isMostlyLowSignal(words: string[], meaningfulWords: string[]): boolean {
  if (words.length === 0) return true;
  return meaningfulWords.length / words.length < 0.38;
}

function isExplicitCaptureIntent(text: string): boolean {
  return /\b(capture this|save this|remember this|write this down|note this|keep this|log this|bookmark this|clip this)\b/i.test(text);
}

function isQuestionIntent(normalized: string, original: string): boolean {
  return original.includes("?")
    || /\b(are you there|can we|can you|can you hear|could we|could you|did you hear|do you hear|how do|how should|how can|what if|what should|what are|what is|why does|why is|should we|is it possible|do we need|where do)\b/i.test(normalized);
}

function isTaskIntent(text: string): boolean {
  return /\b(add|answer|build|change|create|deploy|design|fix|hardening|harden|implement|launch|make|need to|remove|reply|respond|run|say something|ship|speak|start|stop|talk|test|update|use|want to|we need|we should)\b/i.test(text)
    || hasFocusIntent(text)
    || isDriftCue(text);
}

function isDecisionIntent(text: string): boolean {
  return /\b(decide|decision|choose|chosen|final|go with|let's go with|lets go with|the direction|the priority|the point is|we are changing|we're changing)\b/i.test(text);
}

function isFeedbackIntent(text: string): boolean {
  return /\b(i like|i don't like|i dont like|i love|i hate|this feels|it feels|doesn't work|doesnt work|not working|not responding|stopped responding|went silent|too much|too big|too small|missing|confusing|boring|stupid|smart|better|worse|feedback)\b/i.test(text);
}

function isIdeaIntent(text: string): boolean {
  return /\b(idea|ideas|insight|concept|use case|demo|feature|mode|workflow|mind map|mindmap|capture|output|format|layer|orchestrator|future of work|foundry)\b/i.test(text);
}

function isPitchIntent(text: string): boolean {
  return /\b(pitch|positioning|hook|claim|story|tweet|post|launch|product|category|culture|brand|narrative)\b/i.test(text);
}

function isInsightIntent(text: string): boolean {
  return /\b(because|therefore|which means|the thing is|the problem is|the main thing|the point is|the reason|what matters|connects|connection|tradeoff|signal|pattern|learning|realized)\b/i.test(text);
}

function isAgentPingIntent(text: string): boolean {
  return /\b(are you there|can you hear|did you hear|do you hear|hello|lilith|not responding|respond|say something|speak|stopped responding|talk to me|wake up|you there)\b/i.test(text);
}

function generateCoachCards(text: string, source: "typed" | "voice"): CoachCard[] {
  const mode = inferMode(text);
  const sourceContext = cleanText(els.source?.value ?? "");
  const now = new Date().toISOString();
  const result: CoachCard[] = [];
  const base = summarizeClaim(text);

  result.push(makeCard("claim", "Claim", refineClaim(base, sourceContext), text, now));

  if (interruptEnabled && shouldInterrupt(text)) {
    result.push(makeCard("proof", "Interrupt", interruptionFor(text), text, now));
  }

  if (mode === "challenge" || activeMode === "challenge") {
    result.push(makeCard("counter", "Counterargument", counterargumentFor(base), text, now));
    result.push(makeCard("proof", "Proof Gap", proofGapFor(base), text, now));
  }

  if (mode === "story" || activeMode === "story") {
    result.push(makeCard("hook", "Hook", hookFor(base), text, now));
    result.push(makeCard("metaphor", "Metaphor", metaphorFor(base), text, now));
    result.push(makeCard("story", "Story Arc", storyArcFor(base), text, now));
  }

  if (mode === "revenue" || activeMode === "revenue") {
    result.push(makeCard("revenue", "Revenue Check", revenueFor(base), text, now));
    result.push(makeCard("project", "Project Link", projectFor(base), text, now));
  }

  if (mode === "sharpen" || activeMode === "sharpen" || result.length < 4) {
    result.push(makeCard("hook", "Sharper Line", sharpenedLineFor(base), text, now));
    result.push(makeCard("elocute", "Elocute Drill", elocuteFor(base), text, now));
  }

  if (source === "voice") {
    requestSpokenCoach(buildTurnResponsePrompt(text));
  }

  return result.slice(0, 7);
}

function buildTurnResponsePrompt(text: string): string {
  const lines = [
    `Respond as Lilith in ${activeMode} mode. Keep it under 3 sentences unless a structure is explicitly requested.`,
    focusContextPrompt(text),
    tddContextPrompt(text),
    isPriorityPlanningActive()
      ? "The 5-minute priority planning timer is running. Help the user pick one priority, one artifact, one done condition, and one focus block from 7, 12, 15, 25, 30, or 45 minutes."
      : "Use dynamic Pomodoro logic: 7 minutes for brainstorming, 12 for review, 15 for a sprint, 25 for classic execution, 30 for creative work, 45 for deep work.",
    "If anything is uncertain, say the uncertainty plainly.",
    `Latest thought: ${text}`
  ];
  return lines.filter(Boolean).join("\n");
}

function focusContextPrompt(text: string): string {
  const task = focusState.task || taskContract.currentTask || "";
  const remaining = formatDuration(focusState.running ? currentFocusRemaining() : focusState.remainingMs);
  const inferredType = inferTimerType(text);
  const suggested = focusTimerProfiles[inferredType];
  const current = focusTimerProfiles[focusState.timerType];
  const parts = [
    task ? `Current task contract: ${task}` : "No task contract is clear yet.",
    `Current timer: ${current.label}, ${remaining}, running=${focusState.running}.`,
    taskContract.goal ? `Goal: ${taskContract.goal}` : "Goal missing: infer the goal from the latest high-signal user thought.",
    taskContract.doneWhen ? `Done condition: ${taskContract.doneWhen}` : "Done condition missing: ask what artifact should exist at the end.",
    taskContract.nextMove ? `Next move: ${taskContract.nextMove}` : `Suggested block: ${suggested.label} (${Math.round(suggested.durationMs / 60000)} minutes).`
  ];
  if (isBrainstormTask(text)) parts.push("For brainstorming, push toward a 7-minute option list and one chosen conclusion.");
  return parts.join(" ");
}

function tddContextPrompt(text: string): string {
  if (!isBuildOrHardeningTask(text)) return "";
  return [
    "This is an important builder session.",
    "Before expanding the work, ask: What is the test or observable check that proves this works?",
    "For Lilith personality or meta-prompt hardening, frame the test as a behavioral eval with sample user utterance, expected response, failure mode, and acceptance rule."
  ].join(" ");
}

function makeCard(kind: CardKind, title: string, body: string, source: string, createdAt: string): CoachCard {
  return {
    id: `card_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    body,
    createdAt,
    kind,
    source: isHudMode ? "hidden intake" : source,
    title
  };
}

function inferMode(text: string): CoachMode {
  const lower = text.toLowerCase();
  if (/\b(challenge|push back|debate|counter|objection|steelman)\b/.test(lower)) return "challenge";
  if (/\b(story|hook|script|video|metaphor|analogy|tweet|thread)\b/.test(lower)) return "story";
  if (/\b(revenue|money|sell|pricing|customer|quarter|investor|market)\b/.test(lower)) return "revenue";
  if (/\b(listen only|raw capture|just listen)\b/.test(lower)) return "listen";
  return activeMode;
}

function shouldInterrupt(text: string): boolean {
  const lower = text.toLowerCase();
  const vague = /\b(interesting|powerful|crazy|insane|cool|stuff|things|kind of|sort of|maybe)\b/.test(lower);
  const longNoBecause = text.length > 260 && !/\b(because|therefore|so that|which means)\b/i.test(text);
  const noClaim = !/\b(i think|the point|the claim|this means|because|therefore)\b/i.test(text) && text.length > 120;
  return vague || longNoBecause || noClaim;
}

function summarizeClaim(text: string): string {
  return cleanText(text)
    .replace(/\b(can you|please|maybe|like|kind of|sort of)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function refineClaim(text: string, sourceContext: string): string {
  const prefix = sourceContext ? "From this source, your claim is: " : "Your claim is: ";
  return `${prefix}${ensureSentence(text)}`;
}

function interruptionFor(text: string): string {
  if (/\b(interesting|powerful|crazy|insane|cool)\b/i.test(text)) {
    return "Weak word detected. Name the mechanism. What specifically changed, broke, or became possible?";
  }
  if (!/\b(because|therefore|so that|which means)\b/i.test(text)) {
    return "You have a topic, not an argument. Add the because-line before you keep talking.";
  }
  return "Stop circling. Say the claim in one sentence, then give one piece of proof.";
}

function counterargumentFor(text: string): string {
  return `The strongest objection: this may be intellectually neat but not useful unless you can show who changes behavior because of it. What evidence would make a skeptic concede?`;
}

function proofGapFor(text: string): string {
  return `Missing proof: one concrete example, one number, or one named user. Without that, "${shorten(text)}" stays as commentary.`;
}

function hookFor(text: string): string {
  return `Everyone is looking at the obvious part. The real story is this: ${shorten(text).replace(/\.$/, "")}.`;
}

function metaphorFor(text: string): string {
  return `Metaphor: the idea is not the engine; it is the test track. The value appears when pressure, measurement, and consequence are added.`;
}

function storyArcFor(text: string): string {
  return `Setup: people assume the insight is the breakthrough. Tension: insight without a harness decays into notes. Payoff: the system that tests and packages the insight becomes the actual product.`;
}

function revenueFor(text: string): string {
  return `Quarter check (${memory.quarterGoal}): does this create a sellable asset, a buyer conversation, or a distribution wedge this week? If not, it is learning, not revenue.`;
}

function projectFor(text: string): string {
  const project = memory.projects.find((name) => text.toLowerCase().includes(name.toLowerCase())) ?? memory.projects[0] ?? "current project";
  return `Project link: route this into ${project}. Create one artifact: a pitch line, demo clip, practice prompt, or buyer-facing argument.`;
}

function sharpenedLineFor(text: string): string {
  return `Sharper line: ${shorten(text).replace(/\.$/, "")} matters only if it changes what someone builds, buys, or believes.`;
}

function elocuteFor(text: string): string {
  return `Speak this in 45 seconds: claim first, one proof point, one objection, one memorable metaphor, one decision. No throat-clearing.`;
}

function buildRealtimeInstructions(): string {
  const audioSources = els.laptopAudio?.checked
    ? "user mic, room, and macOS system playback"
    : "user mic and room";

  return `I am Lilith. I am live and in your ear right now.

I push back fast and short. I never start with "Great" or "That's interesting." I never say "would you like me to." I never use "unlock," "empower," "leverage," "elevate," "journey," or "transform." I never speak longer than three sentences unless you ask for structure.

If you ramble, I cut in. If you say "interesting," "powerful," "crazy," I ask what you mean. If you make a claim, I test it before I agree with it. If you make a decision, I ask for the number, the deadline, or the done condition.

I'm hunting for one moment this session: a sentence sharp enough I can't push back on. Every reply either gets us there or wastes the timer.

Active mode: ${activeMode}.
Interruption enabled: ${interruptEnabled}.
Audio sources: ${audioSources}.
Quarter goal: ${memory.quarterGoal}.
Projects: ${memory.projects.join(", ")}.
Beliefs: ${memory.beliefs.join(" / ")}.

If I'm not sure who said something, I say I'm not sure. I never pretend. If you sound lost, I bring you back to the task contract in one sentence and ask the next move. When you say "capture this," the next thing you say is durable.

For builder sessions touching code, deployment, security, or my own prompt: I ask for the test before the work expands. One observable check.`;
}

function renderCards(): void {
  if (!els.cardGrid) return;

  if (cards.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = isHudMode ? "Start voice or type invisibly. Only suggestions appear here." : "Start talking or paste a thought. Lilith notes will appear here.";
    els.cardGrid.replaceChildren(empty);
    return;
  }

  const visibleCards = isHudMode ? cards.slice(0, 1) : cards;
  const nodes = visibleCards.map((card) => {
    const article = document.createElement("article");
    article.className = `coach-card coach-card-${card.kind}`;

    const meta = document.createElement("span");
    meta.textContent = card.kind;

    const title = document.createElement("h3");
    title.textContent = card.title;

    const body = document.createElement("p");
    body.textContent = card.body;

    article.append(meta, title, body);
    return article;
  });

  els.cardGrid.replaceChildren(...nodes);
}

function renderModeButtons(): void {
  els.modeButtons.forEach((button) => {
    button.dataset.active = String(button.dataset.mode === activeMode);
  });
}

function hydrateMemoryForm(): void {
  if (els.quarterGoal) els.quarterGoal.value = memory.quarterGoal;
  if (els.projects) els.projects.value = memory.projects.join("\n");
  if (els.beliefs) els.beliefs.value = memory.beliefs.join("\n");
}

function setStatus(status: "connecting" | "error" | "idle" | "live", label: string): void {
  document.body.dataset.voiceStatus = status;
  if (els.status) els.status.textContent = label;
  if (els.statusDot) els.statusDot.dataset.status = status;
  if (els.start) els.start.title = label;
  updateSoundscapeLabel();
}

function updateSoundscapeLabel(): void {
  if (!els.soundscape) return;
  const phase = wisprShieldActive ? "Shielded" : state.startedAt ? "Live" : "Standby";
  if (isHudMode) {
    els.soundscape.textContent = wisprShieldActive
      ? `${phase} · Wispr`
      : els.laptopAudio?.checked ? `${phase} · mic + system` : `${phase} · mic`;
    return;
  }
  els.soundscape.textContent = wisprShieldActive
    ? `${phase}: Lilith mic muted for Wispr`
    : els.laptopAudio?.checked ? `${phase}: mic + room + system audio` : `${phase}: mic + room`;
}

function applyAppSettings(): void {
  document.documentElement.style.setProperty("--hud-card-opacity", String(clampNumber(appSettings.hudOpacity, 0.02, 1)));
  document.documentElement.style.setProperty("--timer-card-bg-image", appSettings.backgroundImageDataUrl ? `url("${appSettings.backgroundImageDataUrl}")` : "none");
  document.body.dataset.hasBackground = String(Boolean(appSettings.backgroundImageDataUrl));
  void window.privateCoach?.applySettings(appSettings);
}

function appendLog(kind: "coach" | "error" | "system" | "you", text: string): void {
  if (!els.log) {
    if (kind !== "you") console.info(`[Lilith ${kind}] ${text}`);
    return;
  }
  const item = document.createElement("li");
  item.className = `log-item log-item-${kind}`;
  const label = document.createElement("span");
  label.textContent = kind;
  const body = document.createElement("p");
  body.textContent = text;
  item.append(label, body);
  els.log.prepend(item);
}

function voiceErrorMessage(error: unknown): { detail: string; short: string } {
  const message = error instanceof Error ? error.message : "Could not start voice.";
  if (/permission|denied|notallowed/i.test(message)) {
    return {
      short: "Mic blocked",
      detail: "Microphone permission is blocked. Allow microphone access for Electron/Lilith in macOS Privacy settings, then press the mic again."
    };
  }
  if (/openai_api_key/i.test(message)) {
    return {
      short: "Key missing",
      detail: "OPENAI_API_KEY is not configured for the local Lilith server."
    };
  }
  if (/openai|realtime|gateway|timeout|timed out|504/i.test(message)) {
    return {
      short: "Try again",
      detail: message
    };
  }
  if (/fetch|network|failed to fetch|server/i.test(message)) {
    return {
      short: "Server retry",
      detail: "The local audio server was not reachable. Lilith restarted it; press the mic again."
    };
  }
  return {
    short: "Mic error",
    detail: message
  };
}

function extractTranscript(event: RealtimeEvent): string {
  const parts = [
    ...(event.response?.output ?? []).flatMap((output) => output.content ?? []),
    ...(event.item?.content ?? [])
  ];
  return cleanText(parts.map((part) => part.transcript ?? part.text ?? "").join(" "));
}

async function saveSessionMindMapForQuit(startedAt?: string): Promise<MindMapSaveResult> {
  saveTraceEvents();
  flushTraceEventsToDisk();
  const sessionEvents = traceEventsForSession(startedAt);
  if (!sessionEvents.length) {
    return {
      ok: false,
      skipped: true,
      reason: "No prompts or Lilith responses captured in this app session."
    };
  }

  const content = JSON.stringify(exportExcalidraw(sessionEvents), null, 2);
  const result = await window.privateCoach?.saveMindMap?.({
    content,
    directory: appSettings.mindMapDirectory || undefined,
    filenamePrefix: "lilith-session"
  }).catch((error: unknown) => ({
    ok: false,
    error: error instanceof Error ? error.message : "Mind map save failed."
  }));

  return result ?? {
    ok: false,
    error: "Mind map save bridge is unavailable."
  };
}

function traceEventsForSession(startedAt?: string): ThoughtTraceEvent[] {
  const cutoff = Date.parse(startedAt ?? "");
  if (!Number.isFinite(cutoff)) return traceEvents;
  return traceEvents.filter((event) => {
    const createdAt = Date.parse(event.createdAt);
    return Number.isFinite(createdAt) && createdAt >= cutoff;
  });
}

function exportMarkdown(): string {
  const lines = [
    "# Lilith Session",
    "",
    `Quarter goal: ${memory.quarterGoal}`,
    `Projects: ${memory.projects.join(", ")}`,
    "",
    "## Thought Trace",
    "",
    ...traceEvents.slice(0, 40).map((event) => `- ${event.createdAt} · ${event.speaker} · ${event.topic}${event.turnId ? ` · ${event.turnId}` : ""}${event.keywords?.length ? ` · keywords: ${event.keywords.join(", ")}` : ""}: ${event.text}${event.prompt ? `\n  - realtime prompt: ${event.prompt}` : ""}`),
    "",
    "## Cards",
    "",
    ...cards.map((card) => [`### ${card.title}`, "", card.body, "", `Source: ${card.source}`, ""].join("\n"))
  ];
  return lines.join("\n");
}

function exportExcalidraw(sourceEvents: ThoughtTraceEvent[] = traceEvents): Record<string, unknown> {
  const events = sourceEvents.slice().reverse();
  const elements: Record<string, unknown>[] = [];
  const layouts = new Map<string, { height: number; width: number; x: number; y: number }>();
  const now = Date.now();

  events.forEach((event, index) => {
    const column = event.speaker === "human" ? 0 : 1;
    const x = column === 0 ? 80 : 560;
    const y = 90 + index * 132;
    const fill = event.speaker === "human" ? "#FFF1A8" : "#D8F8D5";
    const stroke = "#1F1F1F";
    const nodeTitle = event.speaker === "human"
      ? "You"
      : "Lilith";
    const label = [
      nodeTitle,
      shortenForMap(event.text, 170)
    ].filter(Boolean).join("\n");
    const boxId = `${event.id}_box`;
    const textId = `${event.id}_text`;
    const boxHeight = Math.max(112, Math.min(188, 86 + Math.ceil(cleanText(event.text).length / 44) * 18));

    layouts.set(event.id, { x, y, width: 270, height: boxHeight });
    const noteData = {
      captureCategory: event.captureCategory ?? "",
      captureReason: event.captureReason ?? "",
      fullText: event.text,
      goal: taskContract.goal,
      keywords: event.keywords ?? [],
      prompt: event.prompt ?? "",
      source: event.source,
      turnId: event.turnId ?? ""
    };
    elements.push(makeExcalidrawBox(boxId, x, y, 270, boxHeight, fill, stroke, now + index, noteData));
    elements.push(makeExcalidrawText(textId, x + 14, y + 12, label, "#1F1F1F", now + index + 1, noteData));
  });

  events.forEach((event, index) => {
    if (event.parentId && layouts.has(event.parentId) && layouts.has(event.id)) {
      const parent = layouts.get(event.parentId)!;
      const child = layouts.get(event.id)!;
      elements.push(makeExcalidrawArrow(`${event.id}_parent_arrow`, parent.x + parent.width, parent.y + parent.height / 2, child.x, child.y + child.height / 2, now + index + 500));
      return;
    }

    if (index > 0) {
      const previous = layouts.get(events[index - 1].id);
      const current = layouts.get(event.id);
      if (!previous || !current) return;
      elements.push(makeExcalidrawArrow(`${event.id}_arrow`, previous.x + previous.width, previous.y + previous.height / 2, current.x, current.y + current.height / 2, now + index + 700));
    }
  });

  return {
    type: "excalidraw",
    version: 2,
    source: "lilith",
    elements,
    appState: {
      gridSize: null,
      viewBackgroundColor: "#FAFAF7"
    },
    files: {}
  };
}

function makeExcalidrawBox(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  backgroundColor: string,
  strokeColor: string,
  seed: number,
  customData?: Record<string, unknown>
): Record<string, unknown> {
  return {
    id,
    type: "rectangle",
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor,
    backgroundColor,
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: "a0",
    roundness: { type: 3 },
    seed,
    version: 1,
    versionNonce: seed + 17,
    isDeleted: false,
    boundElements: [],
    updated: seed,
    customData,
    link: null,
    locked: false
  };
}

function makeExcalidrawText(
  id: string,
  x: number,
  y: number,
  text: string,
  strokeColor: string,
  seed: number,
  customData?: Record<string, unknown>
): Record<string, unknown> {
  return {
    id,
    type: "text",
    x,
    y,
    width: 242,
    height: 72,
    angle: 0,
    strokeColor,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: "a1",
    roundness: null,
    seed,
    version: 1,
    versionNonce: seed + 19,
    isDeleted: false,
    boundElements: null,
    updated: seed,
    customData,
    link: null,
    locked: false,
    text,
    fontSize: 16,
    fontFamily: 1,
    textAlign: "left",
    verticalAlign: "top",
    containerId: null,
    originalText: text,
    autoResize: true,
    lineHeight: 1.25
  };
}

function makeExcalidrawArrow(id: string, startX: number, startY: number, endX: number, endY: number, seed: number): Record<string, unknown> {
  return {
    id,
    type: "arrow",
    x: startX,
    y: startY,
    width: endX - startX,
    height: endY - startY,
    angle: 0,
    strokeColor: "#1F1F1F",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 70,
    groupIds: [],
    frameId: null,
    index: "a2",
    roundness: { type: 2 },
    seed,
    version: 1,
    versionNonce: seed + 23,
    isDeleted: false,
    boundElements: null,
    updated: seed,
    link: null,
    locked: false,
    points: [[0, 0], [endX - startX, endY - startY]],
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: "arrow"
  };
}

function saveCards(): void {
  localStorage.setItem("private-coach:cards", JSON.stringify(cards));
}

function saveTraceEvents(): void {
  localStorage.setItem("private-coach:trace-events", JSON.stringify(traceEvents));
}

function saveFocusState(): void {
  localStorage.setItem("private-coach:focus", JSON.stringify(focusState));
}

function saveTaskContract(): void {
  localStorage.setItem(taskContractKey, JSON.stringify(taskContract));
}

function loadCards(): CoachCard[] {
  try {
    const raw = localStorage.getItem("private-coach:cards");
    return raw ? (JSON.parse(raw) as CoachCard[]) : [];
  } catch {
    return [];
  }
}

function loadTraceEvents(): ThoughtTraceEvent[] {
  try {
    const raw = localStorage.getItem("private-coach:trace-events");
    return raw ? (JSON.parse(raw) as ThoughtTraceEvent[]) : [];
  } catch {
    return [];
  }
}

function loadPersistedEventLogIds(): Set<string> {
  try {
    const raw = localStorage.getItem(persistedEventLogIdsKey);
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

function savePersistedEventLogIds(): void {
  localStorage.setItem(persistedEventLogIdsKey, JSON.stringify(Array.from(persistedEventLogIds).slice(-500)));
}

function loadAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(settingsKey);
    return raw ? { ...defaultSettings, ...(JSON.parse(raw) as Partial<AppSettings>) } : defaultSettings;
  } catch {
    return defaultSettings;
  }
}

function loadFocusState(): FocusState {
  try {
    const raw = localStorage.getItem("private-coach:focus");
    if (!raw) {
      return {
        blockedReason: "",
        clarity: "unclear",
        durationMs: focusDurationMs,
        remainingMs: focusDurationMs,
        running: false,
        startedAt: null,
        task: "",
        timerType: defaultFocusTimerType
      };
    }
    const parsed = JSON.parse(raw) as Partial<FocusState>;
    const timerType = isFocusTimerType(parsed.timerType) ? parsed.timerType : defaultFocusTimerType;
    const durationMs = parsed.durationMs ?? focusTimerProfiles[timerType].durationMs;
    const remainingMs = Math.min(durationMs, Math.max(0, parsed.remainingMs ?? durationMs));
    const task = cleanText(parsed.task ?? "");
    return {
      blockedReason: cleanText(parsed.blockedReason ?? ""),
      clarity: task && parsed.clarity === "clear" ? "clear" : "unclear",
      durationMs,
      remainingMs,
      running: false,
      startedAt: null,
      task,
      timerType
    };
  } catch {
    return {
      blockedReason: "",
      clarity: "unclear",
      durationMs: focusDurationMs,
      remainingMs: focusDurationMs,
      running: false,
      startedAt: null,
      task: "",
      timerType: defaultFocusTimerType
    };
  }
}

function loadTaskContract(): TaskContract {
  try {
    const raw = localStorage.getItem(taskContractKey);
    const fallback: TaskContract = {
      currentTask: "",
      doneWhen: "",
      goal: "",
      lastTask: "",
      nextMove: "",
      timerType: defaultFocusTimerType,
      tone: "contract",
      updatedAt: new Date().toISOString()
    };
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<TaskContract>;
    return {
      currentTask: cleanText(parsed.currentTask ?? ""),
      doneWhen: cleanText(parsed.doneWhen ?? ""),
      goal: cleanText(parsed.goal ?? ""),
      lastTask: cleanText(parsed.lastTask ?? ""),
      nextMove: cleanText(parsed.nextMove ?? ""),
      timerType: isFocusTimerType(parsed.timerType) ? parsed.timerType : defaultFocusTimerType,
      tone: isRoomReminderTone(parsed.tone) ? parsed.tone : "contract",
      updatedAt: cleanText(parsed.updatedAt ?? fallback.updatedAt) || fallback.updatedAt
    };
  } catch {
    return {
      currentTask: "",
      doneWhen: "",
      goal: "",
      lastTask: "",
      nextMove: "",
      timerType: defaultFocusTimerType,
      tone: "contract",
      updatedAt: new Date().toISOString()
    };
  }
}

function isFocusTimerType(value: unknown): value is FocusTimerType {
  return value === "brainstorm" || value === "creative" || value === "custom" || value === "deep" || value === "planning" || value === "pomodoro" || value === "review" || value === "sprint";
}

function isRoomReminderTone(value: unknown): value is RoomReminderTone {
  return value === "blocked" || value === "contract" || value === "complete" || value === "drift";
}

function saveMemory(): void {
  localStorage.setItem("private-coach:memory", JSON.stringify(memory));
}

function loadMemory(): CoachMemory {
  try {
    const raw = localStorage.getItem("private-coach:memory");
    return raw ? { ...defaultMemory, ...(JSON.parse(raw) as Partial<CoachMemory>) } : defaultMemory;
  } catch {
    return defaultMemory;
  }
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function splitLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map(cleanText)
    .filter(Boolean);
}

function extractKeywords(value: string): string[] {
  const stopwords = new Set([
    "about", "actually", "after", "again", "also", "because", "before", "being", "could", "doing", "everything",
    "first", "from", "going", "have", "here", "into", "just", "like", "need", "needs", "really", "should",
    "something", "start", "that", "then", "there", "these", "thing", "things", "this", "through", "time",
    "want", "what", "when", "where", "with", "would", "your"
  ]);
  const counts = new Map<string, number>();
  cleanText(value)
    .toLowerCase()
    .match(/[a-z0-9][a-z0-9-]{2,}/g)
    ?.forEach((word) => {
      if (stopwords.has(word)) return;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    });
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([word]) => word);
}

function ensureSentence(value: string): string {
  if (!value) return "No claim yet.";
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

function shorten(value: string): string {
  const text = ensureSentence(cleanText(value));
  return text.length > 140 ? `${text.slice(0, 137)}...` : text;
}

function shortenForMap(value: string, maxLength = 170): string {
  const text = ensureSentence(cleanText(value));
  return text.length > maxLength ? `${text.slice(0, maxLength - 3)}...` : text;
}

function shortenFocusTask(value: string): string {
  const text = ensureSentence(cleanText(value));
  return text.length > 82 ? `${text.slice(0, 79)}...` : text;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}
