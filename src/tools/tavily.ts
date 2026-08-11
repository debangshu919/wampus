import { tavily } from "@tavily/core";
import { env } from "../config/env.js";
import { log } from "../config/logger.js";

const client = tavily({ apiKey: env.TAVILY_API_KEY });

/**
 * Runs a Tavily web search and returns a plain-text summary of results.
 * Results are internal evidence only — never shown as source links to users.
 */
export async function tavilySearch(query: string): Promise<string> {
  log.debug(`[Phase 4 — Tavily] searching: "${query}"`);

  const response = await client.search(query, {
    searchDepth: "advanced",
    maxResults: 5,
    includeAnswer: true,
  });

  const lines: string[] = [];

  if (response.answer) {
    lines.push(`Summary: ${response.answer}`);
  }

  for (const result of response.results) {
    lines.push(`---\n${result.title}\n${result.content}`);
  }

  const output = lines.join("\n") || "(no results)";

  log.debug(
    `[Phase 4 — Tavily] got ${response.results.length} result(s)` +
      (response.answer ? `, answer: "${response.answer.slice(0, 100)}…"` : ""),
  );

  return output;
}
