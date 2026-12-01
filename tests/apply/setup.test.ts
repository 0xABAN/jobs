import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { test } from "node:test";

import { SKILLS } from "../../src/agent/settings.ts";
import { setUpAgent } from "../../src/apply/setup.ts";
import { tempDir } from "../helpers.ts";

test("gives the agent this run's Chrome, read-only Gmail, and its skills", (t) => {
  const worker = tempDir(t);
  mkdirSync(join(worker, ".claude/skills/stale"), { recursive: true });

  const path = setUpAgent(worker, 9333, "/repo");

  const servers = JSON.parse(readFileSync(path, "utf8")).mcpServers;
  assert.deepEqual(Object.keys(servers), ["gmail", "playwright"]);
  assert.ok(servers.playwright.args.includes("http://127.0.0.1:9333"));
  assert.equal(servers.gmail.env.GMAIL_CREDENTIALS_PATH, "/repo/.mcp/gmail-token.json");
  assert.deepEqual(readdirSync(join(worker, ".claude/skills")), SKILLS.map((skill) => basename(skill)));
});
