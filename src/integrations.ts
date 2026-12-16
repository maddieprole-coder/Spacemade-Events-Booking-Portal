// Integrations (GitHub, Notion, browsers, …) via MCP — the Model Context Protocol.
// Servers are listed in mcp.json, in the same format Claude Code uses for .mcp.json.
import Anthropic from "@anthropic-ai/sdk";
import { mcpTool, type MCPCallToolResultLike } from "@anthropic-ai/sdk/helpers/beta/mcp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface ServerConfig {
  type?: "stdio" | "http";
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
  disabled?: boolean;
  description?: string;
}

interface Entry {
  server: string;
  originalName: string;
  readOnly: boolean;
  definition: Anthropic.Beta.BetaTool;
  run: (input: Record<string, unknown>) => Promise<{ content: Anthropic.Beta.BetaToolResultBlockParam["content"]; isError: boolean }>;
}

export interface ServerStatus {
  name: string;
  ok: boolean;
  tools: number;
  message?: string;
}

const REPO_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const CONFIG_PATH = process.env.MINI_CLAUDE_MCP_CONFIG ?? path.join(REPO_DIR, "mcp.json");

class MissingVar extends Error {}

/** Replace ${VAR} / ${VAR:-default} with values from the environment (.env included). */
function expand(value: string): string {
  return value.replace(/\$\{([A-Z0-9_]+)(?::-([^}]*))?\}/gi, (_, name: string, fallback?: string) => {
    const v = process.env[name] ?? fallback;
    if (v === undefined || v === "") throw new MissingVar(name);
    return v;
  });
}
const expandAll = (o?: Record<string, string>) =>
  o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, expand(v)])) : undefined;

/** API tool names must match ^[a-zA-Z0-9_-]{1,64}$ */
const toolName = (server: string, tool: string) =>
  `mcp__${server}__${tool}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);

export class Integrations {
  private entries = new Map<string, Entry>();
  private clients: Client[] = [];
  status: ServerStatus[] = [];

  /** Connect to every server in mcp.json. Servers that fail are reported, not fatal. */
  static async load(configPath = CONFIG_PATH): Promise<Integrations> {
    const self = new Integrations();
    let config: { mcpServers?: Record<string, ServerConfig> };
    try {
      config = JSON.parse(await fs.readFile(configPath, "utf8"));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") {
        self.status.push({ name: path.basename(configPath), ok: false, tools: 0, message: `Couldn't read: ${(e as Error).message}` });
      }
      return self;
    }
    const servers = Object.entries(config.mcpServers ?? {}).filter(([, s]) => !s.disabled);
    await Promise.all(servers.map(([name, s]) => self.connect(name, s)));
    self.status.sort((a, b) => a.name.localeCompare(b.name));
    return self;
  }

  private async connect(name: string, cfg: ServerConfig): Promise<void> {
    let transport;
    try {
      if (cfg.url) {
        transport = new StreamableHTTPClientTransport(new URL(expand(cfg.url)), {
          requestInit: { headers: expandAll(cfg.headers) },
        });
      } else if (cfg.command) {
        transport = new StdioClientTransport({
          command: expand(cfg.command),
          args: (cfg.args ?? []).map(expand),
          env: { ...(process.env as Record<string, string>), ...expandAll(cfg.env) },
          stderr: "ignore",
        });
      } else {
        throw new Error('needs either "url" or "command"');
      }
    } catch (e) {
      const message = e instanceof MissingVar ? `set ${e.message} in .env to turn this on` : (e as Error).message;
      this.status.push({ name, ok: false, tools: 0, message });
      return;
    }

    const client = new Client({ name: "mini-claude", version: "1.0.0" });
    try {
      await withTimeout(client.connect(transport), 30_000, "timed out connecting");
      const { tools } = await withTimeout(client.listTools(), 30_000, "timed out listing tools");
      this.clients.push(client);
      for (const t of tools) {
        const prefixed = toolName(name, t.name);
        let lastError = false;
        // The SDK helper converts MCP results into Claude content blocks. The proxy
        // calls the server with the tool's real name and remembers if it failed.
        const proxy = {
          callTool: async (p: { name: string; arguments?: Record<string, unknown> }) => {
            const r = (await client.callTool({ name: t.name, arguments: p.arguments })) as MCPCallToolResultLike;
            lastError = !!r.isError;
            return r;
          },
        };
        const runnable = mcpTool({ ...t, name: prefixed, description: `[${name}] ${t.description ?? ""}` } as any, proxy);
        const { run, parse, ...definition } = runnable as any;
        this.entries.set(prefixed, {
          server: name,
          originalName: t.name,
          readOnly: t.annotations?.readOnlyHint === true,
          definition: definition as Anthropic.Beta.BetaTool,
          run: async (input) => {
            lastError = false;
            const content = await run(input);
            return { content, isError: lastError };
          },
        });
      }
      this.status.push({ name, ok: true, tools: tools.length });
    } catch (e) {
      this.status.push({ name, ok: false, tools: 0, message: (e as Error).message });
      client.close().catch(() => {});
    }
  }

  /** Tool definitions to send to Claude. readOnly=true keeps only tools that change nothing. */
  definitions(readOnly = false): Anthropic.Beta.BetaTool[] {
    return [...this.entries.values()].filter((e) => !readOnly || e.readOnly).map((e) => e.definition);
  }

  has(name: string): boolean {
    return this.entries.has(name);
  }

  isReadOnly(name: string): boolean {
    return this.entries.get(name)?.readOnly ?? false;
  }

  describe(name: string, input: unknown): string {
    const e = this.entries.get(name);
    if (!e) return name;
    const args = JSON.stringify(input ?? {});
    return `${e.server}: ${e.originalName} ${args.length > 160 ? args.slice(0, 157) + "…" : args}`;
  }

  async call(name: string, input: unknown) {
    const e = this.entries.get(name);
    if (!e) throw new Error(`Unknown integration tool ${name}`);
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return { content: `Tool input must be a JSON object, got: ${JSON.stringify(input)}`, isError: true };
    }
    return e.run(input as Record<string, unknown>);
  }

  async close(): Promise<void> {
    await Promise.all(this.clients.map((c) => c.close().catch(() => {})));
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([
    p.finally(() => clearTimeout(timer)),
    new Promise<T>((_, reject) => (timer = setTimeout(() => reject(new Error(message)), ms))),
  ]);
}
