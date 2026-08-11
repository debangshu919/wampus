import type { Env } from "./env.js";

export type AgentName =
  | "guardrail"
  | "router"
  | "selector"
  | "answer"
  | "imgprompt";

export interface AgentModelConfig {
  model: string;
  baseURL: string;
  apiKey: string;
}

/**
 * Resolves the model config for a named agent.
 * Falls back to the global LLM_* vars if per-agent overrides are not set.
 */
export function resolveAgentConfig(
  agent: AgentName,
  env: Env,
): AgentModelConfig {
  const prefix = agent.toUpperCase() as Uppercase<AgentName>;

  return {
    model:
      (env[`${prefix}_MODEL` as keyof Env] as string | undefined) ??
      env.LLM_MODEL,
    baseURL:
      (env[`${prefix}_BASE_URL` as keyof Env] as string | undefined) ??
      env.LLM_BASE_URL,
    apiKey:
      (env[`${prefix}_API_KEY` as keyof Env] as string | undefined) ??
      env.LLM_API_KEY,
  };
}
