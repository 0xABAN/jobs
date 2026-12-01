import assert from "node:assert/strict";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { run } from "../../src/agent/claude.ts";
import { replace, tempDir } from "../helpers.ts";

const FAKE_CLAUDE = `#!/bin/sh
echo "$@" > "$(dirname "$0")/arguments"
cat > "$(dirname "$0")/stdin"
echo '{"type":"system","subtype":"init"}'
sleep 0.5
echo '{"type":"result","subtype":"success","result":"done"}'
`;

test("run feeds Claude Code the prompt and stamps each event with its arrival time", async (t) => {
  const directory = tempDir(t);
  mkdirSync(join(directory, "bin"));
  writeFileSync(join(directory, "bin/claude"), FAKE_CLAUDE);
  chmodSync(join(directory, "bin/claude"), 0o755);
  writeFileSync(join(directory, "prompt.md"), "Apply to the job.");
  replace(t, process.env, "PATH", `${join(directory, "bin")}:/usr/bin:/bin`);

  const final = await run(join(directory, "prompt.md"), {
    cwd: directory, logDir: directory, mcpConfig: join(directory, "mcp.json"), timeoutMinutes: 1, model: "claude-haiku-5-5:low",
  });

  assert.equal(final, "done");
  assert.equal(readFileSync(join(directory, "bin/stdin"), "utf8"), "Apply to the job.");
  const argumentsLine = readFileSync(join(directory, "bin/arguments"), "utf8");
  assert.ok(argumentsLine.includes(`--mcp-config ${join(directory, "mcp.json")}`));
  assert.ok(argumentsLine.includes("--model claude-haiku-5-5 --effort low"));

  const transcript = readFileSync(join(directory, "transcript.jsonl"), "utf8").trim().split("\n");
  const [first, second] = transcript.map((line) => JSON.parse(line));
  assert.ok(first.type === "system" && first.t > 0);
  assert.ok(second.t - first.t >= 0.5 && second.t - first.t < 1.0, `gap ${second.t - first.t}`);
});
