import fs from "node:fs";

export type Agent =
  | "guardrail"
  | "router"
  | "selector"
  | "image-prompt"
  | "answer";

function replaceVariables(
  template: string,
  args: Record<string, string>,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    return args[key] ?? `{{${key}}}`;
  });
}

export function loadSystemPrompt(
  agent: Agent,
  args: Record<string, string>,
): string {
  const prompt = fs.readFileSync(
    `src/prompts/${agent.toUpperCase()}.md`,
    "utf8",
  );
  return replaceVariables(prompt, args);
}
