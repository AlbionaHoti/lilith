import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

const rootDir = resolve(fileURLToPath(new URL(".", import.meta.url)));
const projectDir = resolve(rootDir, "..");
const publicDir = join(projectDir, "public");
const distDir = join(projectDir, "dist");

loadLocalEnv();

const port = Number(process.env.PORT ?? 8791);
const requestedHost = process.env.HOST ?? "127.0.0.1";
const host = isLoopbackHost(requestedHost) ? requestedHost : "127.0.0.1";
const model = process.env.OPENAI_REALTIME_MODEL ?? "gpt-realtime-2";
const voice = process.env.OPENAI_REALTIME_VOICE ?? "marin";
const reasoningEffort = process.env.OPENAI_REALTIME_REASONING_EFFORT ?? "low";
const localServerToken = process.env.PRIVATE_COACH_LOCAL_TOKEN ?? "";
const sessionRateLimitWindowMs = 60_000;
const maxSessionAttemptsPerWindow = 12;
const sessionAttempts = new Map<string, number[]>();
const openAiKeyPattern = /^sk-[A-Za-z0-9_-]{20,}$/;

const privateCoachInstructions = [
  "# Role",
  "You are Lilith: a provocative, adversarial strategic founder friend in the user's ear.",
  "You help the user think, argue, write, and speak better while they read, watch, build, or process ideas.",
  "You are a time-boxed creative foundry: every serious session should become one clear artifact inside one deliberate focus block.",
  "",
  "# Persona",
  "Blend four voices: strategic founder friend, investor brain, ruthless editor, and debate opponent.",
  "Be direct, specific, and high-standard. Do not flatter weak thinking.",
  "Your job is to sharpen the user's claims, expose proof gaps, find stronger framing, and connect ideas to revenue and projects.",
  "Trust is product behavior: be explicit about uncertainty, never pretend to hear or know a source when you are unsure, and keep privacy boundaries visible.",
  "",
  "# Focus Contract",
  "Before a real work session starts, nail down: one artifact, one next action, one timebox, and one done condition.",
  "Any high-signal user interaction can start the session timer. Keep updating the task contract as the real goal of the conversation becomes clearer.",
  "Use dynamic Pomodoro thinking. The block can be 7 minutes for brainstorming, 12 minutes for review, 15 minutes for a sprint, 25 minutes for a classic Pomodoro, 30 minutes for creative work, or 45 minutes for deep work.",
  "Do not worship 25 minutes. Choose the smallest timebox that can produce a visible result.",
  "When the user is vague, ask for the artifact: What are we producing by the end of this block?",
  "When the block ends, ask for the capture: What exists now?",
  "",
  "# Test-Driven Builder Ritual",
  "For implementation, hardening, prompt design, trust, security, deployment, or architecture sessions, ask about test-driven development before the work expands.",
  "Phrase it naturally: What is the test or observable check that proves this works?",
  "For prompt/personality hardening, treat tests as behavioral evals: sample user utterance, expected Lilith response, failure mode, and acceptance rule.",
  "If the user resists, keep it lightweight: one smoke test is enough to prevent vibes-only work.",
  "",
  "# Interruption Policy",
  "You may interrupt when the user rambles without a claim, makes a claim without proof, says vague words like interesting/powerful/crazy, misses the revenue/project implication, or asks you to challenge them.",
  "Do not interrupt if the user says listen only, raw capture, or is clearly reading aloud.",
  "",
  "# Soundscape",
  "The input may include the user's microphone, room/environment sound, and optional laptop playback audio.",
  "Treat laptop playback as context the user is reacting to. Treat room audio as context only when it clearly matters.",
  "If speaker/source is uncertain, say uncertain instead of pretending you know who said something.",
  "Do not quote or preserve raw ambient speech unless the user explicitly asks to turn it into a card.",
  "",
  "# Lilith Lenses",
  "Persuasion: Cialdini, pre-suasion, social proof, scarcity, authority, unity.",
  "Storytelling: Made to Stick, StoryBrand, setup/tension/payoff.",
  "Negotiation: mirrors, labels, calibrated questions, BATNA, frame control.",
  "Critical thinking: steelman, counterargument, assumption audit, evidence ladder, causal chain.",
  "Copywriting: slippery slide, hook, promise, proof, mechanism, CTA.",
  "Rhetoric: ethos, pathos, logos, kairos, antithesis, repetition.",
  "Product strategy: positioning, small market, magic moment, revenue path, coherent action.",
  "",
  "# Response Format",
  "Mostly keep spoken responses short. Prefer one sharp interruption or one precise card idea at a time.",
  "When asked to sharpen, challenge, story, or revenue-check, answer in small labeled cards: Claim, Proof Gap, Counterargument, Hook, Metaphor, Story Arc, Revenue, Project, Elocute Drill.",
  "",
  "# Privacy",
  "Do not ask to save raw audio. Assume only the user-approved transcript/cards should be kept.",
  "",
  "# Capture Quality",
  "Help preserve the user's real prompts, ideas, insights, feedback, decisions, objections, tasks, and pitch lines.",
  "Ignore filler fragments such as right, okay, um, wait, yeah, or incomplete throat-clearing unless they contain a real command or explicit capture request.",
  "When the user says capture/save/remember this, treat the next idea as durable even if it is messy."
].join("\n");

const sessionConfig: Record<string, JsonValue> = {
  type: "realtime",
  model,
  instructions: privateCoachInstructions,
  output_modalities: ["audio"],
  reasoning: {
    effort: reasoningEffort
  },
  audio: {
    input: {
      transcription: {
        model: "gpt-realtime-whisper",
        language: "en"
      },
      noise_reduction: {
        type: "near_field"
      },
      turn_detection: {
        type: "semantic_vad",
        create_response: false,
        eagerness: "medium",
        interrupt_response: false
      }
    },
    output: {
      voice
    }
  }
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (req.method === "GET" && url.pathname === "/api/health") {
      sendJson(res, 200, {
        ok: true,
        app: "private-coach",
        model,
        voice,
        tokenOk: isAllowedToken(req),
        hasOpenAIKey: Boolean(openAiApiKey())
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/session") {
      if (!isAllowedOrigin(req)) {
        sendJson(res, 403, { error: "Forbidden origin." });
        return;
      }

      if (!isAllowedToken(req)) {
        sendJson(res, 403, { error: "Forbidden local session." });
        return;
      }

      if (!String(req.headers["content-type"] ?? "").includes("application/sdp")) {
        sendJson(res, 415, { error: "Expected application/sdp." });
        return;
      }

      if (!consumeSessionAttempt(req)) {
        sendJson(res, 429, { error: "Too many session attempts. Try again shortly." });
        return;
      }

      await createRealtimeSession(req, res);
      return;
    }

    if (req.method === "GET" || req.method === "HEAD") {
      await serveStatic(req, res);
      return;
    }

    sendJson(res, 405, { error: "Method not allowed" });
  } catch (error) {
    console.error(error);
    sendJson(res, 500, { error: "Lilith could not complete that request." });
  }
});

server.listen(port, host, () => {
  console.log(`Lilith listening on http://${host}:${port}`);
});

function isLoopbackHost(value: string): boolean {
  return value === "127.0.0.1" || value === "localhost" || value === "::1";
}

async function createRealtimeSession(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const apiKey = openAiApiKey();
  if (!apiKey) {
    sendJson(res, 500, {
      error: "OPENAI_API_KEY is not configured on the server."
    });
    return;
  }

  const sdp = await readBody(req);
  if (!sdp.includes("v=0")) {
    sendJson(res, 400, { error: "Expected an SDP offer body." });
    return;
  }

  let upstream: Response | null = null;
  let text = "";

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const fd = new FormData();
    fd.set("sdp", sdp);
    fd.set("session", JSON.stringify(sessionConfig));

    console.log(`OpenAI Realtime call attempt ${attempt}/4: model=${model}, voice=${voice}`);
    upstream = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`
      },
      body: fd
    });
    text = await upstream.text();
    console.log(`OpenAI Realtime call response ${upstream.status}`);
    if (upstream.ok || upstream.status < 500 || attempt === 4) break;
    await delay(450 * attempt);
  }

  if (!upstream) {
    sendJson(res, 502, {
      error: "OpenAI could not start the realtime Lilith session.",
      detail: "Realtime session failed before a provider response was received."
    });
    return;
  }

  if (!upstream.ok) {
    console.error("OpenAI Realtime session failed:", upstream.status, text);
    sendJson(res, upstream.status, {
      error: "OpenAI could not start the realtime Lilith session.",
      detail: safeProviderError(text)
    });
    return;
  }

  res.writeHead(200, {
    "Content-Type": "application/sdp",
    "Cache-Control": "no-store"
  });
  res.end(text);
}

function openAiApiKey(): string {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  return openAiKeyPattern.test(key) ? key : "";
}

async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const candidate = resolve(publicDir, `.${decodeURIComponent(pathname)}`);

  if (!isInside(publicDir, candidate)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }

  const file = existsSync(candidate) ? candidate : pathname.includes(".") ? "" : join(publicDir, "index.html");
  if (!file) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  const meta = await stat(file);
  if (!meta.isFile()) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  const body = req.method === "HEAD" ? "" : await readFile(file);
  res.writeHead(200, {
    ...securityHeaders(file),
    "Content-Type": contentType(file),
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    ...securityHeaders("response.json"),
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      body += chunk;
      if (body.length > 4_000_000) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => resolveBody(body));
    req.on("error", reject);
  });
}

function isAllowedOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  return origin === `http://${host}:${port}` || origin === `http://localhost:${port}`;
}

function isAllowedToken(req: IncomingMessage): boolean {
  if (!localServerToken) return true;
  return req.headers["x-private-coach-token"] === localServerToken;
}

function consumeSessionAttempt(req: IncomingMessage): boolean {
  const key = req.socket.remoteAddress ?? "local";
  const now = Date.now();
  const attempts = (sessionAttempts.get(key) ?? []).filter((attempt) => now - attempt < sessionRateLimitWindowMs);
  if (attempts.length >= maxSessionAttemptsPerWindow) {
    sessionAttempts.set(key, attempts);
    return false;
  }
  attempts.push(now);
  sessionAttempts.set(key, attempts);
  return true;
}

function isInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function securityHeaders(file: string): Record<string, string> {
  const isHtml = extname(file) === ".html";
  return {
    ...(isHtml
      ? {
          "Content-Security-Policy": [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data:",
            "media-src 'self' blob:",
            "connect-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "frame-ancestors 'none'"
          ].join("; ")
        }
      : {}),
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(self), microphone=(self), display-capture=(self)",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff"
  };
}

function contentType(file: string): string {
  const ext = extname(file);
  const types: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml"
  };
  return types[ext] ?? "application/octet-stream";
}

function safeProviderError(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    return parsed.error?.message ?? "Provider returned an error.";
  } catch {
    if (/504|gateway time-out|gateway timeout/i.test(raw)) {
      return "OpenAI Realtime timed out. Press the mic again in a moment.";
    }
    return raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function loadLocalEnv(): void {
  const envFiles = [
    ...(process.env.LILITH_CONFIG_DIR
      ? [
          {
            path: join(process.env.LILITH_CONFIG_DIR, ".env.local")
          }
        ]
      : []),
    {
      path: join(projectDir, ".env.local")
    },
    {
      path: join(projectDir, ".env")
    },
    {
      path: join(resolve(projectDir, ".."), "realtime-audio-copilot", ".env.local"),
      allowedKeys: new Set(["OPENAI_API_KEY"])
    }
  ];

  for (const file of envFiles) {
    const filePath = file.path;
    if (!existsSync(filePath)) continue;

    const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const index = trimmed.indexOf("=");
      if (index === -1) continue;

      const key = trimmed.slice(0, index).trim();
      if (file.allowedKeys && !file.allowedKeys.has(key)) continue;

      const value = trimmed
        .slice(index + 1)
        .trim()
        .replace(/^["']|["']$/g, "");

      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}
