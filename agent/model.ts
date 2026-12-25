// The only file that talks to Claude. Everything the model says goes through a schema and then through code that checks its quotes.
import Anthropic from "@anthropic-ai/sdk";

/** Dollars per million tokens, from Anthropic's price page, December 2026. */
const PRICE: Record<string, { in: number; out: number }> = {
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
  "claude-sonnet-5-6": { in: 2, out: 10 },
};

/** Tools a model may choose to use, and how many times. `run` is code; it is not part of what gets hashed. */
export interface Tools { specs: Anthropic.Tool[]; most: number; run: (name: string, input: any) => unknown }
export interface Ask { role: string; model: string; effort: "low" | "medium"; system: string; input: unknown; schema: Record<string, unknown>; tools?: Tools }
export interface Said<T> { data: T; model: string; ms: number; tokensIn: number; tokensOut: number; usd: number; used?: { tool: string; asked: string }[] }
export type Model = <T>(ask: Ask) => Promise<Said<T>>;

/** Try again later: a timeout, a rate limit, an overloaded server, an answer that broke the schema. */
export class TryAgain extends Error { readonly waitMs?: number; constructor(m: string, waitMs?: number) { super(m); this.waitMs = waitMs; } }
/** Never retry: a bad request, a refusal, a spent budget. */
export class GiveUp extends Error {}

export const dollars = (model: string, tokensIn: number, tokensOut: number): number => {
  const p = PRICE[model];
  if (!p) throw new GiveUp(`no price known for ${model}`);
  return (tokensIn * p.in + tokensOut * p.out) / 1e6;
};

function request(ask: Ask, messages: Anthropic.MessageParam[], mayUse: boolean): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model: ask.model, max_tokens: 4000, system: ask.system, messages,
    output_config: { effort: ask.effort, format: { type: "json_schema", schema: ask.schema } },
    ...(ask.tools ? { tools: ask.tools.specs, tool_choice: { type: mayUse ? "auto" : "none" } as const } : {}),
  };
}

function readReply<T>(reply: Anthropic.Message): T {
  if (reply.stop_reason === "refusal") throw new GiveUp("the model declined to answer");
  if (reply.stop_reason !== "end_turn") throw new TryAgain(`the model stopped early: ${reply.stop_reason}`);
  const text = reply.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  try { return JSON.parse(text) as T; } catch { throw new TryAgain("the model's answer was not valid JSON"); }
}

/** Real Claude. Retries are switched off here because the runner owns them and saves every attempt. */
export function claude(timeoutMs = 45_000): Model {
  const client = new Anthropic({ maxRetries: 0, timeout: timeoutMs });
  return async <T>(ask: Ask) => {
    const start = Date.now(), messages: Anthropic.MessageParam[] = [{ role: "user", content: JSON.stringify(ask.input) }], used: { tool: string; asked: string }[] = []; let tokensIn = 0, tokensOut = 0;
    try {
      for (;;) {
        const left = (ask.tools?.most ?? 0) - used.length, reply = await client.messages.create(request(ask, messages, left > 0));
        tokensIn += reply.usage.input_tokens + (reply.usage.cache_read_input_tokens ?? 0) + (reply.usage.cache_creation_input_tokens ?? 0); tokensOut += reply.usage.output_tokens;
        if (reply.stop_reason !== "tool_use") return { data: readReply<T>(reply), model: reply.model, tokensIn, tokensOut, usd: dollars(ask.model, tokensIn, tokensOut), ms: Date.now() - start, used };
        // The model chose to look further. Code does the looking, and stops it at the limit.
        const results: Anthropic.ToolResultBlockParam[] = []; let n = left;
        for (const b of reply.content) if (b.type === "tool_use") {
          if (n-- > 0) { used.push({ tool: b.name, asked: String(Object.values(b.input as object)[0] ?? "").slice(0, 120) }); results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(ask.tools!.run(b.name, b.input)) }); }
          else results.push({ type: "tool_result", tool_use_id: b.id, is_error: true, content: "No looks left. Answer with what you have." });
        }
        messages.push({ role: "assistant", content: reply.content }, { role: "user", content: results });
      }
    } catch (e) {
      if (e instanceof TryAgain || e instanceof GiveUp) throw e;
      if (e instanceof Anthropic.RateLimitError) throw new TryAgain("rate limited", 1000 * Number(e.headers?.get("retry-after") ?? 0) || undefined);
      if (e instanceof Anthropic.APIConnectionError) throw new TryAgain("no connection to the model");
      if (e instanceof Anthropic.APIError && (e.status ?? 0) >= 500) throw new TryAgain(`the model's server answered ${e.status}`);
      if (e instanceof Anthropic.APIError) throw new GiveUp(`the model rejected the request (${e.status})`);
      throw e;
    }
  };
}
