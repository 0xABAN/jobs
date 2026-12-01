import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import { SKILLS } from "../agent/settings.ts";
import { REPO_ROOT } from "../shared/config.ts";

const PLAYWRIGHT_MCP = "@playwright/mcp@0.0.83";
const GMAIL_MCP = "@artymclabin/gmail-mcp@1.2.3";

export function setUpAgent(directory: string, devtoolsPort: number, repoRoot = REPO_ROOT): string {
  linkSkills(directory);

  const config = { mcpServers: { gmail: gmailServer(repoRoot), playwright: playwrightServer(devtoolsPort) } };
  const path = join(directory, "mcp.json");
  writeFileSync(path, JSON.stringify(config, null, 2));
  return path;
}

function linkSkills(directory: string): void {
  const skills = join(directory, ".claude/skills");
  rmSync(skills, { recursive: true, force: true });
  mkdirSync(skills, { recursive: true });

  for (const skill of SKILLS) {
    symlinkSync(skill, join(skills, basename(skill)));
  }
}

function gmailServer(repoRoot: string): object {
  return {
    command: "npx",
    args: ["--yes", "--ignore-scripts", GMAIL_MCP],
    env: {
      GMAIL_OAUTH_PATH: join(repoRoot, ".mcp/gmail-oauth.json"),
      GMAIL_CREDENTIALS_PATH: join(repoRoot, ".mcp/gmail-token.json"),
    },
  };
}

function playwrightServer(devtoolsPort: number): object {
  return {
    command: "npx",
    args: ["-y", "--prefer-offline", PLAYWRIGHT_MCP, "--cdp-endpoint", `http://127.0.0.1:${devtoolsPort}`, "--snapshot-mode", "none"],
  };
}
