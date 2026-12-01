import { spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { join } from "node:path";

import { killProcessGroup } from "../shared/process.ts";
import { ALLOWED_TOOLS, BUILTIN_TOOLS, EXCLUDED_TOOLS, MODEL } from "./settings.ts";
import { finalMessage, writeTimestamped } from "./transcript.ts";

export class AgentTimeout extends Error {}

export type RunOptions = { cwd: string; logDir: string; mcpConfig: string; timeoutMinutes: number; model?: string };

const runningGroups = new Set<number>();

export async function run(prompt: string, { cwd, logDir, mcpConfig, timeoutMinutes, model = MODEL }: RunOptions): Promise<string> {
  const transcriptPath = join(logDir, "transcript.jsonl");
  const transcript = openSync(transcriptPath, "w");
  const stderr = openSync(join(logDir, "stderr.log"), "w");
  const input = openSync(prompt, "r");

  const agent = spawn("claude", claudeArguments(mcpConfig, model), { cwd, stdio: [input, "pipe", stderr], detached: true });
  const launched = performance.now();
  const exited = new Promise<void>((resolve, reject) => {
    agent.once("error", reject);
    agent.once("close", () => resolve());
  });

  const group = agent.pid;
  if (group !== undefined) {
    runningGroups.add(group);
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    killProcessGroup(group!);
  }, timeoutMinutes * 60_000);

  try {
    await Promise.all([writeTimestamped(agent.stdout!, transcript, launched), exited]);
  } finally {
    clearTimeout(timer);
    runningGroups.delete(group!);
    closeSync(input);
    closeSync(transcript);
    closeSync(stderr);
  }

  if (timedOut) {
    throw new AgentTimeout(`The agent did not finish within ${timeoutMinutes} minutes.`);
  }
  return finalMessage(transcriptPath);
}

export function stopAgents(): void {
  runningGroups.forEach(killProcessGroup);
}

function claudeArguments(mcpConfig: string, model: string): string[] {
  const [name, effort] = model.split(":");

  return [
    "--print",
    "--output-format", "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--no-session-persistence",
    "--setting-sources", "project",
    "--strict-mcp-config", "--mcp-config", mcpConfig,
    "--tools", BUILTIN_TOOLS.join(","),
    "--allowedTools", ALLOWED_TOOLS.join(","),
    "--disallowedTools", EXCLUDED_TOOLS,
    "--permission-mode", "dontAsk",
    "--model", name,
    ...(effort ? ["--effort", effort] : []),
  ];
}
