import Anthropic from "@anthropic-ai/sdk";
import { AGENT_EFFORT, client, FALLBACK_BETA, FALLBACKS, MODEL, ROOT, type Effort } from "./config.js";
import { describe, NEEDS_APPROVAL, runTool, ToolError, TOOLS, validate, type ToolName } from "./tools.js";

type MessageParam = Anthropic.Beta.BetaMessageParam;
type ToolResult = Anthropic.Beta.BetaToolResultBlockParam;

/** Callbacks the terminal UI (or any other UI) plugs into the agent loop. */
export interface AgentEvents {
  onText(delta: string): void;
  onThinking?(): void;
  onToolStart?(summary: string): void;
  onToolEnd?(summary: string, output: string, isError: boolean): void;
  /** Return true to allow a file change or command. */
  approve(tool: ToolName, input: any, summary: string): Promise<boolean>;
  onNotice?(message: string): void;
}

const SYSTEM_PROMPT = `You are Mini Claude, a coding assistant working inside the user's project at ${ROOT}.

You can explore the codebase, read and edit files, and run shell commands with the tools provided.
- Look before you change: list or search files and read the relevant code first.
- Make focused changes that match the existing code style. Prefer edit_file for small changes.
- After changing code, run the project's tests or type-checker when one exists, and fix what you broke.
- File edits and commands need the user's approval. If the user declines, ask what they want instead.
- Keep replies short. When you finish, say what you changed and anything the user should check.`;

const MAX_STEPS = 50; // model calls per user message, as a runaway guard

export class Agent {
  readonly messages: MessageParam[] = [];
  constructor(private effort: Effort = AGENT_EFFORT) {}

  reset(): void {
    this.messages.length = 0;
  }

  /** Send one user message and keep calling tools until Claude is done. */
  async send(userText: string, ev: AgentEvents): Promise<void> {
    const start = this.messages.length;
    this.messages.push({ role: "user", content: userText });
    try {
      await this.loop(ev, start);
    } catch (err) {
      this.messages.length = start; // roll back this turn so history stays valid
      throw err;
    }
  }

  private async loop(ev: AgentEvents, start: number): Promise<void> {
    let streamRetries = 0;

    for (let step = 0; step < MAX_STEPS; step++) {
      const stream = client.beta.messages.stream({
        model: MODEL,
        max_tokens: 64000,
        betas: [FALLBACK_BETA],
        fallbacks: FALLBACKS,
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages: this.messages,
        thinking: { type: "adaptive", display: "summarized" },
        output_config: { effort: this.effort },
        cache_control: { type: "ephemeral" }, // caches the growing conversation between steps
      });

      let thinkingShown = false;
      stream.on("streamEvent", (event) => {
        if (event.type === "content_block_start" && event.content_block.type === "thinking" && !thinkingShown) {
          thinkingShown = true;
          ev.onThinking?.();
        }
      });
      stream.on("text", (delta) => ev.onText(delta));

      let message: Anthropic.Beta.BetaMessage;
      try {
        message = await stream.finalMessage();
        streamRetries = 0;
      } catch (err) {
        // API errors (auth, rate limit, ...) go to the caller. A dropped connection
        // or unparseable streamed tool input is retried a couple of times.
        if (err instanceof Anthropic.APIError || streamRetries++ >= 2) throw err;
        ev.onNotice?.("Connection hiccup — retrying this step…");
        continue;
      }

      if (message.stop_reason === "refusal") {
        ev.onNotice?.("Claude declined this request.");
        this.messages.length = start; // drop this turn so the chat can continue
        return;
      }

      // Keep the full content (thinking + tool_use blocks) in history.
      this.messages.push({ role: "assistant", content: message.content });

      if (message.stop_reason === "pause_turn") continue;

      const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (toolUses.length === 0) return; // end_turn: Claude has answered

      if (message.stop_reason === "max_tokens") {
        // A tool call cut off mid-input may look valid; don't run it.
        this.messages.push({
          role: "user",
          content: toolUses.map((t) => ({
            type: "tool_result" as const,
            tool_use_id: t.id,
            is_error: true,
            content: "Output limit reached before this tool call finished. Try again with a smaller change.",
          })),
        });
        continue;
      }

      const results: ToolResult[] = [];
      for (const call of toolUses) {
        results.push(await this.runOne(call, ev));
      }
      // All results go back together in one user message.
      this.messages.push({ role: "user", content: results });
    }

    ev.onNotice?.(`Stopped after ${MAX_STEPS} steps. Send another message to continue.`);
  }

  private async runOne(call: Anthropic.Beta.BetaToolUseBlock, ev: AgentEvents): Promise<ToolResult> {
    const fail = (content: string): ToolResult => ({ type: "tool_result", tool_use_id: call.id, is_error: true, content });
    let name: ToolName, input: any;
    try {
      ({ name, input } = validate(call.name, call.input));
    } catch (e) {
      return fail((e as Error).message);
    }

    const summary = describe(name, input);
    if (NEEDS_APPROVAL.has(name) && !(await ev.approve(name, input, summary))) {
      ev.onToolEnd?.(summary, "declined", true);
      return fail("The user declined this action.");
    }

    ev.onToolStart?.(summary);
    try {
      const output = await runTool(name, input);
      ev.onToolEnd?.(summary, output, false);
      return { type: "tool_result", tool_use_id: call.id, content: output };
    } catch (e) {
      const msg = e instanceof ToolError ? e.message : `Error: ${(e as Error).message}`;
      ev.onToolEnd?.(summary, msg, true);
      return fail(msg);
    }
  }
}
