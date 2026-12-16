// Claude chat in your browser.  Run:  npm run chat   then open http://localhost:3000
import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHAT_EFFORT, client, FALLBACK_BETA, FALLBACKS, MODEL } from "./config.js";

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1"; // local only by default
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

const SYSTEM = `You are Claude, a helpful, friendly assistant. Answer clearly and concisely. Use Markdown for code and lists.`;

// Conversations live in memory on the server, so Claude's full replies
// (including thinking blocks) are sent back unchanged on each turn.
const conversations = new Map<string, Anthropic.Beta.BetaMessageParam[]>();

function send(res: http.ServerResponse, data: object) {
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

async function readJson(req: http.IncomingMessage): Promise<any> {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error("Request too large");
  }
  return JSON.parse(body || "{}");
}

async function handleChat(req: http.IncomingMessage, res: http.ServerResponse) {
  const { conversationId, message } = await readJson(req);
  if (typeof message !== "string" || !message.trim()) {
    res.writeHead(400).end("message is required");
    return;
  }
  const id = typeof conversationId === "string" && conversations.has(conversationId) ? conversationId : randomUUID();
  const history = conversations.get(id) ?? [];
  conversations.set(id, history);

  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  send(res, { type: "start", conversationId: id });

  const start = history.length;
  history.push({ role: "user", content: message });

  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 64000,
    betas: [FALLBACK_BETA],
    fallbacks: FALLBACKS,
    system: SYSTEM,
    messages: history,
    thinking: { type: "adaptive", display: "summarized" },
    output_config: { effort: CHAT_EFFORT },
    cache_control: { type: "ephemeral" },
  });
  res.on("close", () => stream.abort()); // stop generating if the tab closes

  stream.on("streamEvent", (event) => {
    if (event.type === "content_block_start" && event.content_block.type === "thinking") send(res, { type: "thinking" });
  });
  stream.on("text", (text) => send(res, { type: "text", text }));

  try {
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal") {
      history.length = start;
      send(res, { type: "error", message: "Claude declined this request." });
    } else {
      history.push({ role: "assistant", content: final.content });
      send(res, { type: "done", truncated: final.stop_reason === "max_tokens" });
    }
  } catch (err) {
    history.length = start; // keep history valid for the next message
    let msg = (err as Error).message;
    if (err instanceof Anthropic.AuthenticationError) msg = "Not signed in. Run `ant auth login` or set ANTHROPIC_API_KEY in .env, then restart.";
    else if (err instanceof Anthropic.RateLimitError) msg = "Rate limited — wait a moment and try again.";
    else if (err instanceof Anthropic.APIError) msg = `API error ${err.status}: ${err.message}`;
    if (!res.writableEnded) send(res, { type: "error", message: msg });
  }
  res.end();
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "POST" && req.url === "/api/chat") return await handleChat(req, res);
    if (req.method === "POST" && req.url === "/api/reset") {
      const { conversationId } = await readJson(req);
      conversations.delete(conversationId);
      return res.writeHead(204).end();
    }
    if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
      const html = await fs.readFile(path.join(PUBLIC, "index.html"));
      return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html);
    }
    res.writeHead(404).end("Not found");
  } catch (err) {
    if (!res.headersSent) res.writeHead(500);
    res.end(String((err as Error).message));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n✻ Claude chat running at http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}  (model: ${MODEL})\n`);
});
