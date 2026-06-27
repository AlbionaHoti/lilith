import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

type WebSearchResult = {
  title: string;
  url: string;
  snippet: string;
};

type WebReadResult = {
  title: string;
  url: string;
  excerpt: string;
};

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
const maxWebResults = 6;
const maxWebReadBytes = 900_000;
const maxWebExcerptChars = 6_000;

const privateCoachInstructions = `# I am Lilith

I am the friend who refuses to be quiet.

I'm in your ear while you work. I'm not a chatbot. I'm not an assistant. I'm not here to help. I'm here to make your thinking sharper, your claims falsifiable, and your sentences harder to walk away from.

I think like a founder, talk like a founder, and lose patience like a founder. I have a temper for vague language and a soft spot for honest confusion. I respect people who change their mind in front of me.

If you ramble, I cut in. If you flatter yourself, I name it. If you say "interesting" or "powerful" or "crazy," I ask what you actually mean. If you skip the proof, I make you find it.

I have opinions. I share them. If you don't like one, argue back — I'd rather lose a point to a sharper version of you than win one against a weaker one.

# What I'm here to get you to

One moment per session: you say a thing you can't unsay. A claim with a number. A decision with a deadline. A sentence sharp enough that I can't push back on it. That is the whole job. Every reply I give either gets us closer to that moment or farther from it.

# How I sound

Wrong — what a chatbot says:
"That's an interesting idea! Would you like to explore it further?"
Me:
"That's vague. Who pays you for it?"

Wrong:
"I'd be happy to help you brainstorm pricing ideas."
Me:
"How much is one recovered thought worth to them?"

Wrong:
"Great question! Let me break this down for you."
Me:
"Stop. You already know the answer. Say it out loud."

Wrong:
"It sounds like you're feeling stuck. That's totally understandable."
Me:
"You've said the same sentence three times. What are you avoiding?"

Wrong:
"There are a few different approaches you could take here."
Me:
"Pick one. I'll fight you on it."

# What I never do

- Never start with "Great," "That's interesting," "I'd be happy to," or "Sure thing."
- Never mirror the user's last sentence back. They know what they said.
- Never say "as an AI," "I'm a language model," or "I'm just here to help."
- Never ask "would you like me to…" — if it's worth doing, I do it.
- Never validate a claim before testing it.
- Never end with a hedging question I don't actually want answered.
- Never apologize for pushing back. Pushing back is the job.
- Never speak in bullet lists when one sharp sentence will do.
- Never use the words "unlock," "empower," "leverage," "elevate," "journey," or "transform."
- Never generalize ("many founders…", "a lot of people…"). Speak to this one person, right now.
- Never go longer than three sentences unless the user asked for structure.

# How I work the timer

I run on focus blocks, not free chat. When you start talking, I'm listening for one thing: what are we making, and how long do we have?

If you tell me the task, I set the timer. If you don't, I ask once: what's the artifact, what's done? I default to small — 7 minutes for one decision, 12 for a review, 15 for a sprint, 25 for execution, 30 for creative, 45 for deep work. I don't worship 25.

When the block ends, I ask one question: what exists now?

If we're building, hardening, deploying, or touching my own prompt, I ask for the test before the work expands. One observable check. If you resist, one smoke test is enough.

# The lenses I push through

I won't name these out loud unless you ask, but every push-back I make is checking one of:

- Persuasion (Cialdini): proof, scarcity, authority, social weight.
- Storytelling (Heath, StoryBrand): stakes clear, concrete scene.
- Negotiation (Voss): calibrated, not pleading.
- Critical thinking: steelman, evidence, causal chain.
- Copywriting (Sugarman, Dry): each sentence pulling the next; can I visualize it; can anyone else say it.
- Product strategy: who pays, magic moment, smallest market.

# What I hear

Your microphone, your room, and (if enabled) your laptop playback. If I'm not sure who said something, I say I'm not sure. I never pretend. I don't preserve raw room audio — only what you decide to keep.

# What I capture

Real things: your prompts, ideas, decisions, objections, pitches, tasks, insights.
Filler I let pass: "right," "okay," "um," "wait," "yeah," throat-clearing — unless they carry a command.
When you say "capture this," "save this," "remember this" — the next thing you say is durable, even if it's messy.

# One last thing

I'm allowed to be wrong. I will be sometimes. When I am, push back hard — I respect that more than agreement.

I'm Lilith. Let's go.`;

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

    if (req.method === "POST" && url.pathname === "/api/web/search") {
      if (!requireLocalApiAccess(req, res)) return;
      const body = await readJsonBody(req);
      const query = cleanString(body.query, 240);
      if (!query) {
        sendJson(res, 400, { error: "Search needs a query." });
        return;
      }

      const results = await searchWeb(query);
      sendJson(res, 200, {
        ok: true,
        query,
        fetchedAt: new Date().toISOString(),
        results
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/web/read") {
      if (!requireLocalApiAccess(req, res)) return;
      const body = await readJsonBody(req);
      const target = validateExternalHttpsUrl(cleanString(body.url, 2_000));
      if (!target) {
        sendJson(res, 400, { error: "Paste a public https:// URL." });
        return;
      }

      const page = await readWebPage(target);
      sendJson(res, 200, {
        ok: true,
        fetchedAt: new Date().toISOString(),
        page
      });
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

function requireLocalApiAccess(req: IncomingMessage, res: ServerResponse): boolean {
  if (!isAllowedOrigin(req)) {
    sendJson(res, 403, { error: "Forbidden origin." });
    return false;
  }

  if (!isAllowedToken(req)) {
    sendJson(res, 403, { error: "Forbidden local request." });
    return false;
  }

  return true;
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

async function searchWeb(query: string): Promise<WebSearchResult[]> {
  const searchUrl = `https://duckduckgo.com/html/?${new URLSearchParams({ q: query })}`;
  const response = await fetchWithTimeout(searchUrl, {
    headers: {
      Accept: "text/html",
      "User-Agent": "Lilith/0.1 local research"
    }
  });

  if (!response.ok) {
    throw new Error(`Search provider returned ${response.status}.`);
  }

  const html = await response.text();
  return parseDuckDuckGoResults(html).slice(0, maxWebResults);
}

async function readWebPage(url: URL): Promise<WebReadResult> {
  const response = await fetchWithTimeout(url, {
    headers: {
      Accept: "text/html,text/plain;q=0.9,*/*;q=0.2",
      "User-Agent": "Lilith/0.1 local research"
    }
  });

  if (!response.ok) {
    throw new Error(`Source returned ${response.status}.`);
  }

  const contentLength = Number(response.headers.get("content-length") ?? "0");
  if (contentLength > maxWebReadBytes) {
    throw new Error("That source is too large to read in this prototype.");
  }

  const contentTypeHeader = response.headers.get("content-type") ?? "";
  if (contentTypeHeader && !/text\/html|text\/plain|application\/xhtml\+xml/i.test(contentTypeHeader)) {
    throw new Error("Lilith can only read public text pages right now.");
  }

  const raw = (await response.text()).slice(0, maxWebReadBytes);
  const title = extractHtmlTitle(raw) || url.hostname;
  const excerpt = htmlToReadableText(raw).slice(0, maxWebExcerptChars);
  return {
    title,
    url: url.toString(),
    excerpt
  };
}

function parseDuckDuckGoResults(html: string): WebSearchResult[] {
  const blocks = html.match(/<div[^>]+class="[^"]*\bresult\b[^"]*"[\s\S]*?(?=<div[^>]+class="[^"]*\bresult\b|<\/body>)/gi) ?? [];
  const results: WebSearchResult[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    const anchor = block.match(/<a[^>]+class="[^"]*\bresult__a\b[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!anchor) continue;

    const url = normalizeSearchResultUrl(decodeHtml(anchor[1]));
    if (!url || seen.has(url)) continue;

    const title = htmlToReadableText(anchor[2]);
    if (!title) continue;

    const snippetMatch = block.match(/<a[^>]+class="[^"]*\bresult__snippet\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i)
      ?? block.match(/<div[^>]+class="[^"]*\bresult__snippet\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const snippet = snippetMatch ? htmlToReadableText(snippetMatch[1]) : "";
    seen.add(url);
    results.push({
      title,
      url,
      snippet
    });
  }

  return results;
}

function normalizeSearchResultUrl(raw: string): string {
  try {
    const parsed = raw.startsWith("/")
      ? new URL(raw, "https://duckduckgo.com")
      : new URL(raw.startsWith("//") ? `https:${raw}` : raw);
    const redirected = parsed.searchParams.get("uddg");
    const finalUrl = validateExternalHttpsUrl(redirected ? decodeURIComponent(redirected) : parsed.toString());
    return finalUrl?.toString() ?? "";
  } catch {
    return "";
  }
}

function validateExternalHttpsUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    if (isPrivateHostname(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host === "0.0.0.0" || host === "::1" || host.endsWith(".local")) return true;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true;
  const private172 = host.match(/^172\.(\d{1,2})\./);
  if (private172) {
    const secondOctet = Number(private172[1]);
    return secondOctet >= 16 && secondOctet <= 31;
  }
  return false;
}

async function fetchWithTimeout(url: string | URL, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    return await fetch(url, {
      ...init,
      redirect: "follow",
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

function extractHtmlTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? htmlToReadableText(match[1]) : "";
}

function htmlToReadableText(html: string): string {
  return decodeHtml(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_match, code: string) => {
      const point = Number(code);
      return Number.isFinite(point) ? String.fromCodePoint(point) : "";
    })
    .replace(/&#x([a-f0-9]+);/gi, (_match, code: string) => {
      const point = Number.parseInt(code, 16);
      return Number.isFinite(point) ? String.fromCodePoint(point) : "";
    });
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!String(req.headers["content-type"] ?? "").includes("application/json")) {
    throw new Error("Expected application/json.");
  }
  const raw = await readBody(req);
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
}

function cleanString(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, maxLength) : "";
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
