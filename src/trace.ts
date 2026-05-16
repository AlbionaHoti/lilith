type TraceEvent = {
  createdAt?: string;
  id?: string;
  keywords?: string[];
  mode?: string;
  parentId?: string;
  prompt?: string;
  source?: string;
  speaker?: "coach" | "human";
  text?: string;
  topic?: string;
  turnId?: string;
};

type TraceSettings = {
  mindMapDirectory?: string;
};

type TaskContract = {
  currentTask?: string;
  doneWhen?: string;
  lastTask?: string;
  nextMove?: string;
  timerType?: string;
  tone?: string;
  updatedAt?: string;
};

type MapNode = {
  fullText: string;
  id: string;
  keywords: string[];
  kind: "coach" | "human" | "task";
  meta: string;
  parentId?: string;
  text: string;
  title: string;
};

type NodePosition = {
  x: number;
  y: number;
};

const traceKey = "private-coach:trace-events";
const settingsKey = "private-coach:settings";
const taskContractKey = "private-coach:task-contract";
const positionKey = "private-coach:mind-map-positions-v2";
const noteWidth = 270;
const taskNoteWidth = 250;
const noteMinHeight = 112;
const columnGap = 90;
const rowGap = 34;

const nodeLayer = document.querySelector<HTMLElement>("[data-map-nodes]");
const lineLayer = document.querySelector<SVGSVGElement>("[data-map-lines]");
const empty = document.querySelector<HTMLElement>("[data-empty-trace]");
const humanCount = document.querySelector<HTMLElement>("[data-human-count]");
const coachCount = document.querySelector<HTMLElement>("[data-coach-count]");
const saveFolder = document.querySelector<HTMLElement>("[data-save-folder]");
const saveState = document.querySelector<HTMLElement>("[data-save-state]");
const refreshTrace = document.querySelector<HTMLButtonElement>("[data-refresh-trace]");
const saveLocal = document.querySelector<HTMLButtonElement>("[data-save-local]");
const resetLayout = document.querySelector<HTMLButtonElement>("[data-reset-layout]");

let nodePositions = loadPositions();

refreshTrace?.addEventListener("click", render);
saveLocal?.addEventListener("click", () => {
  void saveCurrentCanvas("manual");
});
resetLayout?.addEventListener("click", () => {
  nodePositions = {};
  savePositions();
  render();
});

window.addEventListener("storage", (event) => {
  if (event.key === traceKey || event.key === settingsKey || event.key === taskContractKey) render();
});
window.addEventListener("resize", () => {
  drawLines(currentNodes());
});

render();

function render(): void {
  const events = loadTrace();
  const settings = loadSettings();
  const taskContract = loadTaskContract();
  const nodes = buildNodes(taskContract, events);
  const humans = nodes.filter((node) => node.kind === "human").length;
  const coaches = nodes.filter((node) => node.kind === "coach").length;

  if (humanCount) humanCount.textContent = String(humans);
  if (coachCount) coachCount.textContent = String(coaches);
  if (saveFolder) saveFolder.textContent = settings.mindMapDirectory || "No folder set";
  if (!nodeLayer || !empty) return;

  nodeLayer.innerHTML = "";
  empty.hidden = nodes.length > 0;

  nodes.forEach((node, index) => {
    const element = document.createElement("article");
    element.className = "mindmap-node";
    element.dataset.kind = node.kind;
    element.dataset.nodeId = node.id;

    const position = normalizedPosition(node, index, nodes);
    nodePositions[node.id] = position;
    element.style.left = `${position.x}px`;
    element.style.top = `${position.y}px`;

    const label = document.createElement("span");
    label.className = "mindmap-node-label";
    label.textContent = node.title;

    const body = document.createElement("p");
    body.textContent = node.text;

    element.title = [
      node.meta,
      node.keywords.length ? `Keywords: ${node.keywords.join(", ")}` : "",
      node.fullText
    ].filter(Boolean).join("\n\n");
    element.append(label, body);
    enableDrag(element, node.id);
    nodeLayer.append(element);
  });

  sizeCanvas(nodes);
  savePositions();
  requestAnimationFrame(() => drawLines(nodes));
}

function currentNodes(): MapNode[] {
  return buildNodes(loadTaskContract(), loadTrace());
}

function buildNodes(taskContract: TaskContract, events: TraceEvent[]): MapNode[] {
  const nodes: MapNode[] = [];
  if (taskContract.currentTask || taskContract.lastTask) {
    const fullText = [
      taskContract.currentTask || taskContract.lastTask || "No task captured.",
      taskContract.nextMove ? `Next: ${taskContract.nextMove}` : "",
      taskContract.doneWhen ? `Done: ${taskContract.doneWhen}` : ""
    ].filter(Boolean).join("\n");
    nodes.push({
      fullText,
      id: "task-contract",
      keywords: keywordsFor(fullText),
      kind: "task",
      meta: `${taskContract.tone || "contract"} · ${taskContract.timerType || "timer"}`,
      title: "Task contract",
      text: fullText
    });
  }

  events.slice(0, 32).reverse().forEach((event, index) => {
    const eventText = event.text ?? "";
    const fullText = event.prompt ? `Prompt sent:\n${event.prompt}\n\nOutput:\n${eventText}` : eventText;
    nodes.push({
      fullText,
      id: event.id || `event-${index}`,
      keywords: event.keywords?.length ? event.keywords : keywordsFor(fullText),
      kind: event.speaker === "coach" ? "coach" : "human",
      meta: [
        event.speaker ?? "human",
        event.source ?? "source",
        event.topic ?? "thought",
        formatDate(event.createdAt)
      ].join(" · "),
      parentId: event.parentId,
      title: nodeTitleForEvent(event),
      text: shortenForNode(eventText || fullText)
    });
  });

  return nodes;
}

function sizeCanvas(nodes: MapNode[]): void {
  if (!nodeLayer || !lineLayer) return;
  const max = nodes.reduce((acc, node, index) => {
    const position = nodePositions[node.id] ?? defaultPosition(index, node, nodes);
    const width = node.kind === "task" ? taskNoteWidth : noteWidth;
    const height = noteHeight(node.text);
    return {
      x: Math.max(acc.x, position.x + width + 80),
      y: Math.max(acc.y, position.y + height + 80)
    };
  }, { x: 1160, y: 680 });

  const width = `${max.x}px`;
  const height = `${max.y}px`;
  nodeLayer.style.width = width;
  nodeLayer.style.height = height;
  lineLayer.style.width = width;
  lineLayer.style.height = height;
}

function drawLines(nodes: MapNode[]): void {
  if (!lineLayer || !nodeLayer) return;
  lineLayer.innerHTML = "";
  const boardRect = nodeLayer.getBoundingClientRect();
  lineLayer.setAttribute("viewBox", `0 0 ${Math.max(1, boardRect.width)} ${Math.max(1, boardRect.height)}`);

  const elements = nodes
    .map((node) => nodeLayer.querySelector<HTMLElement>(`[data-node-id="${cssEscape(node.id)}"]`))
    .filter(Boolean);

  nodes.forEach((node, index) => {
    if (index === 0) return;
    const current = nodeLayer.querySelector<HTMLElement>(`[data-node-id="${cssEscape(node.id)}"]`);
    const parent = node.parentId
      ? nodeLayer.querySelector<HTMLElement>(`[data-node-id="${cssEscape(node.parentId)}"]`)
      : elements[index - 1];
    if (!current || !parent) return;
    const from = nodeCenter(parent, boardRect);
    const to = nodeCenter(current, boardRect);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const midX = (from.x + to.x) / 2;
    path.setAttribute("d", `M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`);
    path.setAttribute("class", "mindmap-line");
    lineLayer.append(path);
  });
}

function nodeCenter(element: HTMLElement, boardRect: DOMRect): { x: number; y: number } {
  const rect = element.getBoundingClientRect();
  return {
    x: rect.left - boardRect.left + rect.width / 2,
    y: rect.top - boardRect.top + rect.height / 2
  };
}

function enableDrag(element: HTMLElement, nodeId: string): void {
  element.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    element.setPointerCapture(event.pointerId);
    element.dataset.dragging = "true";
    const startX = event.clientX;
    const startY = event.clientY;
    const start = nodePositions[nodeId] ?? { x: element.offsetLeft, y: element.offsetTop };

    const move = (moveEvent: PointerEvent): void => {
      const board = element.parentElement?.getBoundingClientRect();
      if (!board) return;
      const next = {
        x: clamp(start.x + moveEvent.clientX - startX, 14, Math.max(14, board.width - element.offsetWidth - 14)),
        y: clamp(start.y + moveEvent.clientY - startY, 14, Math.max(14, board.height - element.offsetHeight - 14))
      };
      nodePositions[nodeId] = next;
      element.style.left = `${next.x}px`;
      element.style.top = `${next.y}px`;
      drawLines(currentNodes());
    };

    const stop = (): void => {
      element.dataset.dragging = "false";
      savePositions();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop, { once: true });
  });
}

function normalizedPosition(node: MapNode, index: number, nodes: MapNode[]): NodePosition {
  const saved = nodePositions[node.id];
  if (saved && isReasonablePosition(saved)) {
    return saved;
  }
  return defaultPosition(index, node, nodes);
}

function isReasonablePosition(position: NodePosition): boolean {
  return Number.isFinite(position.x)
    && Number.isFinite(position.y)
    && position.x >= 0
    && position.y >= 0
    && position.x <= 2400
    && position.y <= 4000;
}

function defaultPosition(index: number, node: MapNode, nodes: MapNode[]): NodePosition {
  if (node.kind === "task") {
    return { x: 850, y: 52 };
  }

  const columnIndex = nodes.slice(0, index).filter((candidate) => candidate.kind === node.kind).length;
  const column = node.kind === "human" ? 56 : 56 + noteWidth + columnGap;
  return {
    x: column,
    y: 52 + columnIndex * (noteMinHeight + rowGap)
  };
}

async function saveCurrentCanvas(trigger: "manual"): Promise<void> {
  const settings = loadSettings();
  let directory = settings.mindMapDirectory;
  if (!directory && trigger === "manual") {
    directory = await window.privateCoach?.chooseMindMapDirectory?.() ?? "";
    if (directory) persistMindMapDirectory(directory);
  }

  const nodes = currentNodes();
  if (!nodes.length) {
    setSaveState("Nothing to save yet. Start the HUD and speak first.");
    return;
  }

  const content = JSON.stringify(exportExcalidraw(nodes), null, 2);
  if (!directory) {
    downloadCanvas(content);
    setSaveState("No folder set. Downloaded a local .excalidraw file.");
    return;
  }

  const result: { error?: string; ok: boolean; path?: string } | undefined = await window.privateCoach?.saveMindMap?.({
    content,
    directory
  }).catch((error: unknown) => ({
    ok: false,
    error: error instanceof Error ? error.message : "Save failed."
  }));

  if (result?.ok) {
    setSaveState(`Saved locally: ${result.path ?? directory}`);
    return;
  }

  setSaveState(result?.error ?? "Could not save the local canvas.");
}

function persistMindMapDirectory(directory: string): void {
  const rawSettings = loadRawSettings();
  const next = {
    ...rawSettings,
    mindMapDirectory: directory
  };
  localStorage.setItem(settingsKey, JSON.stringify(next));
  void window.privateCoach?.applySettings?.(next);
  if (saveFolder) saveFolder.textContent = directory;
}

function setSaveState(message: string): void {
  if (saveState) saveState.textContent = message;
}

function downloadCanvas(content: string): void {
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `lilith-canvas-${new Date().toISOString().replace(/[:.]/g, "-")}.excalidraw`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function exportExcalidraw(nodes: MapNode[]): Record<string, unknown> {
  const elements: Record<string, unknown>[] = [];
  const layouts = new Map<string, { height: number; width: number; x: number; y: number }>();
  const now = Date.now();

  nodes.forEach((node, index) => {
    const position = nodePositions[node.id] ?? defaultPosition(index, node, nodes);
    const width = node.kind === "task" ? taskNoteWidth : noteWidth;
    const height = noteHeight(node.text);
    const fill = node.kind === "coach" ? "#D8F8D5" : node.kind === "task" ? "#D7ECFF" : "#FFF1A8";
    const stroke = "#1F1F1F";
    const noteData = {
      fullText: node.fullText,
      keywords: node.keywords,
      meta: node.meta,
      parentId: node.parentId ?? "",
      title: node.title
    };
    const label = `${node.title}\n${node.text}`;

    layouts.set(node.id, { ...position, width, height });
    elements.push(makeExcalidrawBox(`${node.id}_note`, position.x, position.y, width, height, fill, stroke, now + index, noteData));
    elements.push(makeExcalidrawText(`${node.id}_text`, position.x + 14, position.y + 12, width - 28, label, "#1F1F1F", now + index + 1, noteData));
  });

  nodes.forEach((node, index) => {
    if (index === 0) return;
    const current = layouts.get(node.id);
    const parent = node.parentId ? layouts.get(node.parentId) : layouts.get(nodes[index - 1].id);
    if (!current || !parent) return;
    elements.push(makeExcalidrawArrow(
      `${node.id}_line`,
      parent.x + parent.width,
      parent.y + parent.height / 2,
      current.x,
      current.y + current.height / 2,
      now + index + 500
    ));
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
  width: number,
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
    width,
    height: 80,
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

function noteHeight(text: string): number {
  return clamp(88 + Math.ceil(text.length / 44) * 18, 112, 188);
}

function loadTrace(): TraceEvent[] {
  try {
    const raw = localStorage.getItem(traceKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isTraceEvent) : [];
  } catch {
    return [];
  }
}

function loadSettings(): TraceSettings {
  try {
    return loadRawSettings() as TraceSettings;
  } catch {
    return {};
  }
}

function loadRawSettings(): Record<string, string | number | boolean | undefined> {
  try {
    const raw = localStorage.getItem(settingsKey);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, string | number | boolean | undefined> : {};
  } catch {
    return {};
  }
}

function loadTaskContract(): TaskContract {
  try {
    const raw = localStorage.getItem(taskContractKey);
    return raw ? (JSON.parse(raw) as TaskContract) : {};
  } catch {
    return {};
  }
}

function loadPositions(): Record<string, NodePosition> {
  try {
    const raw = localStorage.getItem(positionKey);
    return raw ? (JSON.parse(raw) as Record<string, NodePosition>) : {};
  } catch {
    return {};
  }
}

function savePositions(): void {
  localStorage.setItem(positionKey, JSON.stringify(nodePositions));
}

function isTraceEvent(value: unknown): value is TraceEvent {
  return Boolean(value && typeof value === "object" && "text" in value);
}

function formatDate(value?: string): string {
  if (!value) return "now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function shortenForNode(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > 150 ? `${text.slice(0, 147)}...` : text;
}

function keywordsFor(value: string): string[] {
  const stopwords = new Set(["about", "after", "again", "because", "before", "being", "could", "doing", "first", "from", "going", "have", "into", "just", "like", "need", "really", "should", "that", "then", "there", "these", "thing", "things", "this", "through", "time", "want", "what", "when", "where", "with", "would", "your"]);
  const counts = new Map<string, number>();
  value.toLowerCase().match(/[a-z0-9][a-z0-9-]{2,}/g)?.forEach((word) => {
    if (stopwords.has(word)) return;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  });
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([word]) => word);
}

function nodeTitleForEvent(event: TraceEvent): string {
  if (event.speaker === "coach" && event.source === "assistant-voice") return "Response";
  if (event.speaker === "coach") return "Lilith note";
  if (event.source === "voice") return "Prompt";
  return "Prompt";
}

function cssEscape(value: string): string {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/["\\]/g, "\\$&");
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
