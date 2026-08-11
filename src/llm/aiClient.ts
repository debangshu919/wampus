import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { extractJsonMiddleware, wrapLanguageModel } from "ai";
import { botSlug } from "../config/bot.js";
import type { AgentModelConfig } from "../config/models.js";

/**
 * Base URLs that are known to support OpenAI-native structured outputs
 * (response_format: json_schema). Agents routed to these endpoints get
 * `supportsStructuredOutputs: true` automatically so the SDK uses the proper
 * schema-based mode rather than prompt injection.
 *
 * Everything else (Nebius, OpenRouter, vLLM, Together, etc.) defaults to false —
 * falling back to the prompt-embedded schema + JSON extraction middleware.
 */
const STRUCTURED_OUTPUT_HOSTS = new Set([
  "api.openai.com",
  "api.anthropic.com", // Anthropic also supports it natively
]);

function supportsNativeStructuredOutputs(baseURL: string): boolean {
  try {
    const { hostname } = new URL(baseURL);
    return STRUCTURED_OUTPUT_HOSTS.has(hostname);
  } catch {
    return false;
  }
}

/**
 * Creates an AI SDK language model instance for a given agent config.
 *
 * @param expectsJson - Set to `false` for agents that use `generateText` and
 *   return plain prose (e.g. the Answer agent). Skips the JSON extraction
 *   middleware that would otherwise destroy prose containing `[brackets]`.
 *   Defaults to `true` for all `generateObject` agents.
 *
 * Automatically adapts to the provider:
 *
 * • OpenAI / Anthropic → `supportsStructuredOutputs: true`
 *   Uses native JSON schema response_format. No middleware needed for JSON
 *   extraction, but the middleware is still applied as a harmless safety net.
 *
 * • Everything else (Nebius, vLLM, OpenRouter, Together …)
 *   → `supportsStructuredOutputs: false`
 *   SDK falls back to prompt-injected JSON mode. The `extractJsonMiddleware`
 *   with a smarter transform handles three failure modes:
 *     1. ` ```json { … } ``` ` → strip fences
 *     2. Prose surrounding a JSON block → extract the first `{…}` or `[…]`
 *     3. Already-clean JSON → pass through unchanged
 *
 * The returned model can be passed directly to `generateText` / `generateObject`.
 */
export function createAgentModel(
  config: AgentModelConfig,
  { expectsJson = true }: { expectsJson?: boolean } = {},
) {
  const nativeStructuredOutputs = supportsNativeStructuredOutputs(
    config.baseURL,
  );

  const provider = createOpenAICompatible({
    name: `${botSlug}-llm`,
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    supportsStructuredOutputs: nativeStructuredOutputs,
  });

  const baseModel = provider.chatModel(config.model);

  if (!expectsJson) {
    return baseModel;
  }

  // `extractJsonMiddleware` is applied for JSON-focused models. For OpenAI it's a no-op
  // (responses are clean JSON). For other providers it handles fences and prose.
  return wrapLanguageModel({
    model: baseModel,
    middleware: extractJsonMiddleware({
      transform: (text: string): string => {
        // Step 1: strip leading/trailing markdown code fences
        let s = text
          .replace(/^```(?:json)?\s*\n?/, "")
          .replace(/\n?```\s*$/, "")
          .trim();

        // Step 2: if still not JSON-shaped, extract the first {...} or [...] block
        if (!s.startsWith("{") && !s.startsWith("[")) {
          const objMatch = s.match(/\{[\s\S]*\}/);
          const arrMatch = s.match(/\[[\s\S]*\]/);
          if (objMatch && arrMatch) {
            s =
              (s.indexOf(objMatch[0]) <= s.indexOf(arrMatch[0])
                ? objMatch[0]
                : arrMatch[0]) ?? s;
          } else {
            s = (objMatch ?? arrMatch)?.[0] ?? s;
          }
        }

        return s;
      },
    }),
  });
}
